import { query, one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { decrypt } from '../utils/crypto.js';
import { badRequest, notFound, HttpError } from '../utils/http.js';
import * as fb from '../integrations/facebook/facebook.api.js';
import { getRecentMedia } from '../integrations/instagram/instagram.api.js';
import { pageToken } from '../integrations/facebook/facebook.adapter.js';
import { logActivity } from './activity.js';
import { emitInbox } from './realtime.js';

/** Meta only accepts a reply to a direct message within 24 hours of the person's last message. */
export const DM_WINDOW_MS = 24 * 60 * 60 * 1000;

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));
const toDate = (v) => {
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v || Date.now());
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

/** True when the stored token is a Facebook Login token (Instagram-login "IG…" tokens cannot use these endpoints). */
const hasFacebookToken = (a) => {
  try { return Boolean(a.access_token_enc) && !decrypt(a.access_token_enc).startsWith('IG'); } catch { return false; }
};

/** Find or create a thread. Later calls fill in details that were unknown at first (name, post). */
/** True when this post was deleted in PostPilot, so its comments stay out of the inbox. */
async function isDismissed(accountId, postExternalId) {
  if (!postExternalId) return false;
  return Boolean(await one('SELECT 1 AS x FROM inbox_dismissed_posts WHERE social_account_id = ? AND post_external_id = ?', [accountId, String(postExternalId)]));
}

/** Returns the thread id, or null for comments on a post deleted in PostPilot. */
export async function upsertThread(account, { kind, externalId, participantId = null, participantName = null, participantAvatar = null, postExternalId = null, postSnippet = null, postPermalink = null }) {
  if (kind === 'comment' && await isDismissed(account.id, postExternalId)) return null;
  const r = await query(
    `INSERT INTO inbox_threads (workspace_id, social_account_id, kind, external_id, participant_id, participant_name, participant_avatar, post_external_id, post_snippet, post_permalink)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id),
        participant_id = COALESCE(VALUES(participant_id), participant_id), participant_name = COALESCE(VALUES(participant_name), participant_name),
        participant_avatar = COALESCE(VALUES(participant_avatar), participant_avatar),
        post_external_id = COALESCE(VALUES(post_external_id), post_external_id), post_snippet = COALESCE(VALUES(post_snippet), post_snippet),
        post_permalink = COALESCE(VALUES(post_permalink), post_permalink)`,
    [account.workspace_id, account.id, kind, String(externalId), participantId ? String(participantId) : null, clip(participantName, 190), clip(participantAvatar, 1000),
      postExternalId ? String(postExternalId) : null, clip(postSnippet, 300), clip(postPermalink, 500)]
  );
  return r.insertId;
}

/**
 * Store one comment or message. Returns true if it was new.
 * The thread summary only moves forward, so an older item found during a sync never replaces the latest one.
 */
export async function addMessage(threadId, { externalId, direction, authorName = null, authorAvatar = null, body = '', sentAt, sentBy = null }) {
  if (!threadId) return false;
  const at = toDate(sentAt);
  const r = await query(
    `INSERT INTO inbox_messages (thread_id, external_id, direction, author_name, author_avatar, body, sent_at, sent_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE author_avatar = COALESCE(VALUES(author_avatar), author_avatar)`,
    [threadId, clip(externalId, 255), direction, clip(authorName, 190), clip(authorAvatar, 1000), body || '', at, sentBy]
  );
  // 1 = inserted, 2 = existing row's photo updated, 0 = unchanged
  if (r.affectedRows !== 1) return false;
  await query(
    `UPDATE inbox_threads SET
        last_text = IF(last_at IS NULL OR last_at <= ?, ?, last_text),
        unread = IF(? = 'in' AND (last_at IS NULL OR last_at <= ?), 1, unread),
        last_inbound_at = IF(? = 'in', GREATEST(COALESCE(last_inbound_at, ?), ?), last_inbound_at),
        last_at = GREATEST(COALESCE(last_at, ?), ?)
      WHERE id = ?`,
    [at, clip(body, 500), direction, at, direction, at, at, at, at, threadId]
  );
  return true;
}

// ---- Removal: posts or comments deleted on Facebook / Instagram ----------------------------

const MAX_EXISTS_CHECKS = 20; // per account per pass, to stay well inside Meta's rate limits

async function deleteThreads(ids) {
  if (!ids.length) return 0;
  const r = await query('DELETE FROM inbox_threads WHERE id IN (?)', [ids]);
  return r.affectedRows || 0;
}

/**
 * Remove comment threads whose post or top-level comment no longer exists.
 * seen: Map of post id -> Set of top-level comment ids, or null when the comment list was cut short
 * (then only the post itself is trusted, not the absence of a comment).
 * Posts not in this pass's recent list are asked about one by one (objectExists).
 */
async function pruneComments(account, token, seen) {
  const rows = await query(
    "SELECT id, external_id, post_external_id FROM inbox_threads WHERE social_account_id = ? AND kind = 'comment'",
    [account.id]);
  const gone = [];
  const checks = []; // what Meta answered, returned with the sync result for troubleshooting
  const unknown = new Map(); // post id (or "" when unknown) -> threads
  for (const t of rows) {
    const post = t.post_external_id ? String(t.post_external_id) : '';
    if (post && seen.has(post)) {
      const tops = seen.get(post);
      if (tops && !tops.has(String(t.external_id))) gone.push(t.id); // comment deleted
    } else {
      if (!unknown.has(post)) unknown.set(post, []);
      unknown.get(post).push(t);
    }
  }

  // Ask Meta about each post that was not in this pass's recent list. If the post check is
  // inconclusive (an error other than "does not exist"), ask about each top-level comment instead:
  // a comment on a deleted post is gone too.
  const exists = async (id) => {
    try { return await fb.objectExists(id, token); } catch (err) { return { error: err.message, code: err.code, subcode: err.subcode }; }
  };
  let calls = 0;
  for (const [postId, threads] of unknown) {
    if (calls >= MAX_EXISTS_CHECKS) break;
    let postAnswer = null;
    if (postId) {
      calls += 1;
      postAnswer = await exists(postId);
      checks.push({ post: postId, answer: postAnswer === true ? 'exists' : postAnswer === false ? 'deleted' : postAnswer });
      if (postAnswer === false) { gone.push(...threads.map((t) => t.id)); continue; }
      if (postAnswer === true) continue;
    }
    for (const t of threads) {
      if (calls >= MAX_EXISTS_CHECKS) break;
      calls += 1;
      const c = await exists(t.external_id);
      checks.push({ comment: String(t.external_id), answer: c === true ? 'exists' : c === false ? 'deleted' : c });
      if (c === false) gone.push(t.id);
    }
  }
  const removed = await deleteThreads(gone);
  logger.info({ accountId: account.id, removed, checks }, 'Inbox: removal check');
  return { removed, checks };
}

/**
 * A post was deleted in PostPilot: remove its comment threads and keep them out from now on.
 * targets: [{ social_account_id, platform_post_id, page_id }]
 */
export async function dismissPosts(workspaceId, targets) {
  let removed = 0;
  for (const t of targets) {
    if (!t.platform_post_id) continue;
    const id = String(t.platform_post_id);
    // Facebook feed ids are "<page id>_<post id>"; a photo publish may have stored only the post id.
    const ids = [...new Set([id, t.page_id && !id.includes('_') ? `${t.page_id}_${id}` : null].filter(Boolean))];
    for (const pid of ids) {
      await query('INSERT IGNORE INTO inbox_dismissed_posts (social_account_id, post_external_id) VALUES (?, ?)', [t.social_account_id, pid]);
    }
    const r = await query("DELETE FROM inbox_threads WHERE social_account_id = ? AND kind = 'comment' AND post_external_id IN (?)", [t.social_account_id, ids]);
    removed += r.affectedRows || 0;
  }
  if (removed) emitInbox(workspaceId, { removed, source: 'post-deleted' });
  return removed;
}

// ---- Pull: used by "Sync" in the inbox and as a safety net behind the webhooks ---------------

async function syncPageComments(account, token) {
  const pageId = account.external_id;
  const { data } = await fb.getPagePosts(pageId, token, 10);
  let added = 0;
  const seen = new Map();
  for (const p of data.data || []) {
    let c;
    try {
      ({ data: c } = await fb.getComments(p.id, token));
    } catch (err) {
      // One post failing must not stop the rest, or the removal pass below.
      logger.warn({ err: err.message, postId: p.id }, 'Inbox: could not read comments');
      seen.set(String(p.id), null);
      continue;
    }
    const tops = c.paging?.next ? null : new Set();
    seen.set(String(p.id), tops);
    const topOf = new Map(); // comment id -> top-level comment id
    for (const cm of c.data || []) {
      const top = cm.parent?.id ? (topOf.get(cm.parent.id) || cm.parent.id) : cm.id;
      topOf.set(cm.id, top);
      tops?.add(String(top));
      const own = String(cm.from?.id || '') === String(pageId);
      const pic = cm.from?.picture?.data?.url || null;
      const isTop = !cm.parent?.id && !own;
      const threadId = await upsertThread(account, {
        kind: 'comment', externalId: top,
        participantId: isTop ? cm.from?.id : null, participantName: isTop ? cm.from?.name || 'Facebook user' : null, participantAvatar: isTop ? pic : null,
        postExternalId: p.id, postSnippet: p.message || 'Page post', postPermalink: p.permalink_url,
      });
      if (await addMessage(threadId, { externalId: cm.id, direction: own ? 'out' : 'in', authorName: own ? account.display_name : cm.from?.name || 'Facebook user', authorAvatar: own ? account.avatar_url : pic, body: cm.message, sentAt: cm.created_time })) added += 1;
    }
  }
  const pr = await pruneComments(account, token, seen);
  return { added, removed: pr.removed, checks: pr.checks };
}

async function syncConversations(account, token, platform) {
  const pageId = account.page_id || account.external_id;
  const { data } = await fb.getConversations(pageId, token, platform);
  const isUs = (who) => String(who?.id || '') === String(account.external_id) || String(who?.id || '') === String(pageId)
    || (who?.username && who.username === account.username);
  let added = 0;
  let lookups = 0; // profile photo lookups per pass
  for (const conv of data.data || []) {
    const other = (conv.participants?.data || []).find((p) => !isUs(p));
    if (!other?.id) continue;
    let avatar = null;
    const known = await one("SELECT participant_avatar FROM inbox_threads WHERE social_account_id = ? AND kind = 'dm' AND external_id = ?", [account.id, String(other.id)]);
    if (!known?.participant_avatar && lookups++ < 15) {
      avatar = (await fb.getProfile(other.id, token)).avatar;
      if (!avatar && platform === 'instagram' && other.username) avatar = await fb.getIgProfilePhoto(account.external_id, other.username, decrypt(account.access_token_enc));
    }
    const threadId = await upsertThread(account, { kind: 'dm', externalId: other.id, participantId: other.id, participantName: other.name || other.username || null, participantAvatar: avatar });
    for (const m of conv.messages?.data || []) {
      const own = isUs(m.from);
      if (await addMessage(threadId, { externalId: m.id, direction: own ? 'out' : 'in', authorName: own ? account.display_name || account.username : other.name || other.username, authorAvatar: own ? account.avatar_url : null, body: m.message || '[attachment]', sentAt: m.created_time })) added += 1;
    }
  }
  return added;
}

async function syncIgComments(account) {
  const token = decrypt(account.access_token_enc);
  const { data } = await getRecentMedia(account.external_id, token, 10);
  let added = 0;
  let lookups = 0; // profile photo lookups per pass
  const photoOf = new Map(); // username -> photo url (or null)
  const photo = async (username) => {
    if (!username || username === account.username) return username === account.username ? account.avatar_url : null;
    if (photoOf.has(username)) return photoOf.get(username);
    const known = await one(
      "SELECT participant_avatar FROM inbox_threads WHERE social_account_id = ? AND participant_name = ? AND participant_avatar IS NOT NULL LIMIT 1",
      [account.id, `@${username}`]);
    let url = known?.participant_avatar || null;
    if (!url && lookups++ < 15) url = await fb.getIgProfilePhoto(account.external_id, username, token);
    photoOf.set(username, url);
    return url;
  };
  const seen = new Map();
  for (const m of data.data || []) {
    if (!m.comments_count) { seen.set(String(m.id), new Set()); continue; }
    const { data: c } = await fb.getIgComments(m.id, token);
    const tops = c.paging?.next ? null : new Set();
    seen.set(String(m.id), tops);
    for (const cm of c.data || []) {
      tops?.add(String(cm.id));
      const name = cm.from?.username || cm.username || 'Instagram user';
      const pic = await photo(cm.from?.username || cm.username);
      const threadId = await upsertThread(account, {
        kind: 'comment', externalId: cm.id, participantId: cm.from?.id || null, participantName: `@${name}`, participantAvatar: pic,
        postExternalId: m.id, postSnippet: m.caption || 'Instagram post', postPermalink: m.permalink,
      });
      if (await addMessage(threadId, { externalId: cm.id, direction: 'in', authorName: `@${name}`, authorAvatar: pic, body: cm.text, sentAt: cm.timestamp })) added += 1;
      for (const rp of cm.replies?.data || []) {
        const rn = rp.from?.username || rp.username || '';
        const own = rn === account.username;
        if (await addMessage(threadId, { externalId: rp.id, direction: own ? 'out' : 'in', authorName: `@${rn}`, authorAvatar: await photo(rn), body: rp.text, sentAt: rp.timestamp })) added += 1;
      }
    }
  }
  const pr = await pruneComments(account, token, seen);
  return { added, removed: pr.removed, checks: pr.checks };
}

// Threads whose photo lookup found nothing, so they are not asked about again for a while.
const photoMissAt = new Map(); // thread id -> time of the last failed lookup
const PHOTO_RETRY_MS = 12 * 60 * 60 * 1000;

/**
 * Catch-up for photos the regular pass never reaches (older conversations, comments from earlier syncs).
 * Up to 20 lookups per account per pass. DMs: profile API, then business discovery by username.
 * Comments (Instagram): business discovery by username. Personal Instagram accounts stay as initials.
 */
async function backfillPhotos(account, pageTok) {
  const rows = await query(
    `SELECT id, kind, participant_id, participant_name FROM inbox_threads
      WHERE social_account_id = ? AND participant_avatar IS NULL AND participant_name IS NOT NULL
      ORDER BY last_at DESC LIMIT 80`, [account.id]);
  const igToken = account.platform === 'instagram' ? decrypt(account.access_token_enc) : null;
  let tries = 0;
  let found = 0;
  for (const t of rows) {
    if (tries >= 20) break;
    const missed = photoMissAt.get(t.id);
    if (missed && Date.now() - missed < PHOTO_RETRY_MS) continue;
    const username = String(t.participant_name).replace(/^@/, '');
    let url = null;
    tries += 1;
    if (t.kind === 'dm' && t.participant_id && pageTok) url = (await fb.getProfile(t.participant_id, pageTok)).avatar;
    if (!url && igToken) url = await fb.getIgProfilePhoto(account.external_id, username, igToken);
    if (url) {
      await query('UPDATE inbox_threads SET participant_avatar = ? WHERE id = ?', [clip(url, 1000), t.id]);
      photoMissAt.delete(t.id);
      found += 1;
    } else {
      photoMissAt.set(t.id, Date.now());
    }
  }
  return found;
}

/** Pull recent comments and conversations for one account. Each part reports its own error, so one missing permission does not hide the rest. */
export async function syncAccountInbox(account) {
  const result = { accountId: account.id, name: account.display_name || account.username, added: 0, removed: 0, errors: [] };
  const part = async (label, fn) => {
    try {
      const r = await fn();
      if (typeof r === 'number') result.added += r;
      else {
        result.added += r.added || 0; result.removed += r.removed || 0; result.photos = (result.photos || 0) + (r.photos || 0);
        if (r.checks?.length) result.checks = [...(result.checks || []), ...r.checks];
      }
    } catch (err) { result.errors.push(`${label}: ${err.message}`); }
  };
  if (account.platform === 'facebook') {
    const token = await pageToken(account).catch((err) => { result.errors.push(err.message); return null; });
    if (!token) return result;
    await part('Comments', () => syncPageComments(account, token));
    await part('Messenger', () => syncConversations(account, token, 'messenger'));
    await part('Photos', async () => ({ added: 0, photos: await backfillPhotos(account, token) }));
  } else if (account.platform === 'instagram' && hasFacebookToken(account)) {
    await part('Comments', () => syncIgComments(account));
    if (account.page_id) {
      const token = await pageToken(account).catch((err) => { result.errors.push(err.message); return null; });
      if (token) await part('Direct messages', () => syncConversations(account, token, 'instagram'));
      await part('Photos', async () => ({ added: 0, photos: await backfillPhotos(account, token) }));
    } else {
      result.errors.push('Direct messages: reconnect this Instagram account through Facebook and tick its Page to read messages.');
    }
  }
  return result;
}

export const inboxAccounts = (workspaceId) => query(
  "SELECT * FROM social_accounts WHERE workspace_id = ? AND platform IN ('facebook','instagram') AND status = 'active' AND is_simulated = 0", [workspaceId]);

export async function syncWorkspace(workspaceId) {
  const out = [];
  for (const a of await inboxAccounts(workspaceId)) {
    if (a.platform === 'instagram' && !hasFacebookToken(a)) continue;
    out.push(await syncAccountInbox(a));
  }
  return out;
}

// ---- Reply: always written by a person, one thread at a time ------------------------------

export async function loadThread(workspaceId, id) {
  const t = await one('SELECT * FROM inbox_threads WHERE id = ? AND workspace_id = ?', [id, workspaceId]);
  if (!t) throw notFound('Conversation not found');
  return t;
}

export async function reply({ workspaceId, user, threadId, text, req }) {
  const thread = await loadThread(workspaceId, threadId);
  const account = await one("SELECT * FROM social_accounts WHERE id = ? AND status = 'active'", [thread.social_account_id]);
  if (!account) throw badRequest('This account is disconnected. Reconnect it under Connections.');

  let externalId;
  try {
    if (thread.kind === 'dm') {
      if (!thread.last_inbound_at || Date.now() - new Date(thread.last_inbound_at).getTime() > DM_WINDOW_MS) {
        throw new HttpError(409, 'Meta only allows a reply within 24 hours of the person\'s last message. You can answer again when they next write.');
      }
      const { data } = await fb.sendMessage(account.page_id || account.external_id, await pageToken(account), thread.participant_id, text);
      externalId = data.message_id;
    } else if (account.platform === 'facebook') {
      const { data } = await fb.replyToComment(thread.external_id, await pageToken(account), text);
      externalId = data.id;
    } else {
      const { data } = await fb.replyToIgComment(thread.external_id, decrypt(account.access_token_enc), text);
      externalId = data.id;
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    // Show Meta's own wording and codes, so the person replying (and we) can see exactly why it was refused.
    const e = err.response?.error || {};
    const raw = e.message || err.message;
    const codes = [err.code ?? e.code, err.subcode ?? e.error_subcode].filter((v) => v != null);
    const where = thread.kind === 'dm' ? (account.platform === 'facebook' ? 'Messenger' : 'Instagram') : (account.platform === 'facebook' ? 'Facebook' : 'Instagram');
    let hint = '';
    if (thread.kind === 'dm' && account.platform === 'facebook' && [10, 200, 230, 551].includes(Number(codes[0]))) {
      hint = ' Until Meta approves pages_messaging, Messenger replies only reach people who have a role on the app.';
    }
    logger.warn({ err: raw, code: codes[0], subcode: codes[1], userMsg: e.error_user_msg, threadId, kind: thread.kind }, 'Inbox reply failed');
    throw badRequest(`${where} did not accept the reply. Meta says: "${raw}"${codes.length ? ` (code ${codes.join(', subcode ')})` : ''}.${hint}`);
  }

  await addMessage(thread.id, { externalId: externalId || `local_${Date.now()}`, direction: 'out', authorName: user.name, body: text, sentAt: new Date(), sentBy: user.id });
  await query('UPDATE inbox_threads SET unread = 0 WHERE id = ?', [thread.id]);
  emitInbox(workspaceId, { threadId: thread.id, source: 'reply' });
  await logActivity({
    workspaceId, userId: user.id, category: 'inbox', action: thread.kind === 'dm' ? 'inbox.message_sent' : 'inbox.comment_replied',
    entityType: 'inbox_thread', entityId: thread.id, summary: `Replied to ${thread.participant_name || 'a person'} on ${account.platform === 'facebook' ? 'Facebook' : 'Instagram'}`, req,
  });
}

/** Hide or show a comment thread's top-level comment on Facebook or Instagram. Done by a person from the inbox. */
export async function setHidden({ workspaceId, user, threadId, hidden, req }) {
  const thread = await loadThread(workspaceId, threadId);
  if (thread.kind !== 'comment') throw badRequest('Only comments can be hidden.');
  const account = await one("SELECT * FROM social_accounts WHERE id = ? AND status = 'active'", [thread.social_account_id]);
  if (!account) throw badRequest('This account is disconnected. Reconnect it under Connections.');
  const where = account.platform === 'facebook' ? 'Facebook' : 'Instagram';
  try {
    if (account.platform === 'facebook') await fb.hideComment(thread.external_id, await pageToken(account), hidden);
    else await fb.hideIgComment(thread.external_id, decrypt(account.access_token_enc), hidden);
  } catch (err) {
    logger.warn({ err: err.message, threadId }, 'Inbox hide failed');
    throw badRequest(`${where} did not accept the change: ${err.message}`);
  }
  await query('UPDATE inbox_threads SET is_hidden = ? WHERE id = ?', [hidden ? 1 : 0, thread.id]);
  emitInbox(workspaceId, { threadId: thread.id, source: 'hide' });
  await logActivity({
    workspaceId, userId: user.id, category: 'inbox', action: hidden ? 'inbox.comment_hidden' : 'inbox.comment_unhidden',
    entityType: 'inbox_thread', entityId: thread.id, summary: `${hidden ? 'Hid' : 'Unhid'} a comment from ${thread.participant_name || 'a person'} on ${where}`, req,
  });
}

// ---- Push: Meta webhooks ---------------------------------------------------------------------

const accountsFor = (platform, externalId) => query(
  "SELECT * FROM social_accounts WHERE platform = ? AND external_id = ? AND status = 'active' AND is_simulated = 0", [platform, String(externalId)]);

async function onDirectMessage(account, ev) {
  const m = ev.message;
  if (!m?.mid) return; // read receipts, reactions, postbacks
  const echo = Boolean(m.is_echo);
  const personId = echo ? ev.recipient?.id : ev.sender?.id;
  if (!personId) return;
  const existing = await one("SELECT id, participant_name FROM inbox_threads WHERE social_account_id = ? AND kind = 'dm' AND external_id = ?", [account.id, String(personId)]);
  let name = existing?.participant_name || null;
  let avatar = null;
  if (!name || !existing?.participant_avatar) {
    const prof = await pageToken(account).then((t) => fb.getProfile(personId, t)).catch(() => ({}));
    name = name || prof.name || null;
    avatar = prof.avatar || null;
  }
  const threadId = await upsertThread(account, { kind: 'dm', externalId: personId, participantId: personId, participantName: name, participantAvatar: avatar });
  await addMessage(threadId, {
    externalId: m.mid, direction: echo ? 'out' : 'in', authorName: echo ? account.display_name || account.username : name,
    body: m.text || (m.attachments?.length ? '[attachment]' : ''), sentAt: ev.timestamp,
  });
}

/** A post or comment was deleted on the Page: drop it from the inbox. */
async function onPageRemove(account, v) {
  if (v.item === 'post' || v.item === 'status' || v.item === 'photo' || v.item === 'video') {
    const postId = v.post_id || v.photo_id || v.video_id;
    if (!postId) return;
    await query("DELETE FROM inbox_threads WHERE social_account_id = ? AND kind = 'comment' AND post_external_id = ?", [account.id, String(postId)]);
  } else if (v.item === 'comment' && v.comment_id) {
    const id = String(v.comment_id);
    const r = await query("DELETE FROM inbox_threads WHERE social_account_id = ? AND kind = 'comment' AND external_id = ?", [account.id, id]);
    if (!r.affectedRows) {
      await query(
        `DELETE m FROM inbox_messages m JOIN inbox_threads t ON t.id = m.thread_id
          WHERE t.social_account_id = ? AND t.kind = 'comment' AND m.external_id = ?`, [account.id, id]);
    }
  }
}

async function onPageComment(account, v) {
  if (v.verb === 'remove') return onPageRemove(account, v);
  if (v.item !== 'comment' || v.verb !== 'add' || !v.comment_id) return;
  const own = String(v.from?.id || '') === String(account.external_id);
  const top = !v.parent_id || v.parent_id === v.post_id;
  let threadExternal = v.comment_id;
  if (!top) {
    // A reply: file it under the top-level comment it belongs to.
    const parent = await one(
      `SELECT t.external_id FROM inbox_messages m JOIN inbox_threads t ON t.id = m.thread_id
        WHERE t.social_account_id = ? AND t.kind = 'comment' AND m.external_id = ? LIMIT 1`, [account.id, String(v.parent_id)]);
    threadExternal = parent?.external_id || v.parent_id;
  }
  const threadId = await upsertThread(account, {
    kind: 'comment', externalId: threadExternal,
    participantId: top && !own ? v.from?.id : null, participantName: top && !own ? v.from?.name || 'Facebook user' : null,
    postExternalId: v.post_id, postPermalink: v.post?.permalink_url || null,
  });
  await addMessage(threadId, { externalId: v.comment_id, direction: own ? 'out' : 'in', authorName: own ? account.display_name : v.from?.name || 'Facebook user', body: v.message || '', sentAt: v.created_time });
}

async function onIgComment(account, v) {
  if (!v?.id) return;
  const name = v.from?.username || '';
  const own = name === account.username || String(v.from?.id || '') === String(account.external_id);
  const threadId = await upsertThread(account, {
    kind: 'comment', externalId: v.parent_id || v.id,
    participantId: !v.parent_id && !own ? v.from?.id : null, participantName: !v.parent_id && !own ? `@${name || 'instagram user'}` : null,
    postExternalId: v.media?.id || null,
  });
  await addMessage(threadId, { externalId: v.id, direction: own ? 'out' : 'in', authorName: `@${name}`, body: v.text || '', sentAt: new Date() });
}

/** Handle one verified webhook delivery. Nothing is ever sent in response to a webhook: replies are written by people in the inbox. */
export async function handleWebhook(payload) {
  const platform = payload.object === 'instagram' ? 'instagram' : payload.object === 'page' ? 'facebook' : null;
  if (!platform) return;
  const touched = new Set();
  for (const entry of payload.entry || []) {
    for (const account of await accountsFor(platform, entry.id)) {
      touched.add(account.workspace_id);
      for (const ev of entry.messaging || []) {
        await onDirectMessage(account, ev).catch((err) => logger.warn({ err: err.message }, 'Webhook message failed'));
      }
      for (const ch of entry.changes || []) {
        const run = platform === 'facebook' && ch.field === 'feed' ? onPageComment(account, ch.value || {})
          : platform === 'instagram' && ch.field === 'comments' ? onIgComment(account, ch.value || {}) : null;
        if (run) await run.catch((err) => logger.warn({ err: err.message }, 'Webhook comment failed'));
      }
    }
  }
  for (const workspaceId of touched) emitInbox(workspaceId, { source: 'webhook' });
}
