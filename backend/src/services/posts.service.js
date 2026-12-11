import { z } from 'zod';
import { query, one, transaction } from '../config/db.js';
import { badRequest, notFound, HttpError } from '../utils/http.js';
import { getAdapter } from '../platforms/index.js';
import { logActivity } from './activity.js';
import { onPostScheduled } from './scheduler.js';

export const EDITABLE = new Set(['draft', 'scheduled', 'failed', 'partially_published', 'cancelled']);

export const youtubeOptionsSchema = z.object({
  privacy: z.enum(['public', 'unlisted', 'private']).default('public'),
  tags: z.array(z.string().max(100)).max(30).default([]),
  categoryId: z.string().max(4).default('22'),
  madeForKids: z.boolean().default(false),
});

/** LinkedIn: post 2+ images as a swipeable document (PDF) instead of an image grid. */
export const linkedinOptionsSchema = z.object({ linkedinDocument: z.literal(true) }).strict();

export const postSchema = z.object({
  postType: z.enum(['feed', 'carousel', 'reel', 'story', 'video']),
  title: z.string().max(100).nullable().optional(),
  caption: z.string().max(5000).default(''),
  firstComment: z.string().max(2200).nullable().optional(),
  options: z.union([linkedinOptionsSchema, youtubeOptionsSchema]).nullable().optional(),
  mediaIds: z.array(z.number().int().positive()).max(10).default([]),
  accountIds: z.array(z.number().int().positive()).default([]),
  captionOverrides: z.record(z.string().max(5000)).optional(),
  action: z.enum(['draft', 'schedule', 'publish_now']),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
  timezone: z.string().max(64).default('Asia/Kolkata'),
  label: z.string().max(60).nullable().optional(),
  color: z.string().max(16).nullable().optional(),
});

// YouTube videos upload this long before the go-live time and use YouTube's own scheduled
// publishing (publishAt), so a big file is never still uploading when it should be live.
const LEAD_MINUTES = { youtube: 60 };

/** When the worker should start: the scheduled time minus the platform's upload lead. */
export function computeRunAt(scheduledAt, platforms, options) {
  if (!scheduledAt) return null;
  const at = new Date(scheduledAt);
  const leads = platforms.map((p) => (p === 'youtube' && (options?.privacy ?? 'public') !== 'public' ? 0 : LEAD_MINUTES[p] || 0));
  const lead = Math.max(0, ...leads);
  if (!lead) return at;
  return new Date(Math.max(Date.now(), at.getTime() - lead * 60_000));
}

const parseJson = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

/** Attach media and targets to a list of post rows (two queries, not N+1). */
export async function hydrate(posts) {
  if (!posts.length) return [];
  const ids = posts.map((p) => p.id);
  const media = await query(
    `SELECT pm.post_id, pm.position, m.id, m.url, m.thumbnail_url, m.kind, m.width, m.height, m.duration_ms, m.original_name, m.source
       FROM post_media pm JOIN media_assets m ON m.id = pm.media_id WHERE pm.post_id IN (?) ORDER BY pm.position`, [ids]);
  const targets = await query(
    `SELECT t.id, t.post_id, t.social_account_id, t.status, t.caption_override, t.platform_post_id, t.permalink, t.attempts,
            t.next_attempt_at, t.last_error, t.metrics, t.published_at, a.platform, a.username, a.avatar_url, a.display_name
       FROM post_targets t JOIN social_accounts a ON a.id = t.social_account_id WHERE t.post_id IN (?)`, [ids]);
  return posts.map((p) => ({
    ...p,
    options: parseJson(p.options),
    media: media.filter((m) => m.post_id === p.id),
    targets: targets.filter((t) => t.post_id === p.id),
  }));
}

export async function getPost(wsId, id) {
  const p = await one(
    `SELECT p.*, u.name AS created_by_name FROM posts p LEFT JOIN users u ON u.id = p.created_by
      WHERE p.id = ? AND p.workspace_id = ?`, [id, wsId]);
  if (!p) throw notFound('Post not found');
  return (await hydrate([p]))[0];
}

/** Check ownership and platform rules. Throws 422 with a list of problems. Returns the accounts. */
export async function checkPost(wsId, body, { strict }) {
  const media = body.mediaIds.length
    ? await query('SELECT * FROM media_assets WHERE workspace_id = ? AND id IN (?)', [wsId, body.mediaIds])
    : [];
  if (media.length !== body.mediaIds.length) throw badRequest('Some media files were not found');
  const ordered = body.mediaIds.map((id) => media.find((m) => m.id === id));

  const accounts = body.accountIds.length
    ? await query("SELECT * FROM social_accounts WHERE workspace_id = ? AND id IN (?) AND status <> 'revoked'", [wsId, body.accountIds])
    : [];
  if (accounts.length !== body.accountIds.length) throw badRequest('Some accounts were not found');
  const platforms = [...new Set(accounts.map((a) => a.platform))];
  if (platforms.includes('youtube') && platforms.length > 1) throw new HttpError(422, 'YouTube videos are posted on their own. Create a separate post for Instagram.', { problems: ['YouTube videos are posted on their own. Create a separate post for Instagram.'] });
  if (platforms.includes('linkedin') && platforms.length > 1) throw new HttpError(422, 'LinkedIn posts are created on their own. Create a separate post for the other network.', { problems: ['LinkedIn posts are created on their own. Create a separate post for the other network.'] });
  if (!strict) return { accounts, platforms };

  const problems = [];
  if (!accounts.length) problems.push('Choose at least one account to post to.');
  for (const a of accounts) {
    if (a.status !== 'active') problems.push(`${a.username} needs to be reconnected before it can publish.`);
    const caption = body.captionOverrides?.[a.id] ?? body.caption;
    const errs = getAdapter(a.platform).validate({
      postType: body.postType, caption, title: body.title || '', options: body.options, firstComment: body.firstComment || '', media: ordered,
    });
    for (const e of errs) problems.push(accounts.length > 1 ? `${a.username}: ${e}` : e);
  }
  if (body.action === 'schedule') {
    if (!body.scheduledAt) problems.push('Pick a date and time to schedule.');
    else if (new Date(body.scheduledAt).getTime() < Date.now() - 30_000) problems.push('That time has already passed. Pick a future time or use Publish now.');
  }
  if (problems.length) throw new HttpError(422, problems[0], { problems });
  return { accounts, platforms };
}

async function savePost(conn, wsId, userId, body, platforms, existingId = null, meta = {}) {
  const status = body.action === 'draft' ? 'draft' : 'scheduled';
  const scheduledAt = body.action === 'publish_now' ? new Date() : body.scheduledAt ? new Date(body.scheduledAt) : null;
  const runAt = body.action === 'publish_now' ? scheduledAt : computeRunAt(scheduledAt, platforms, body.options);
  const fields = [status, body.postType, body.title || null, body.caption, body.firstComment || null, body.options ? JSON.stringify(body.options) : null,
    scheduledAt, runAt, body.timezone, body.label || null, body.color || null];

  let id = existingId;
  if (id) {
    await query(
      `UPDATE posts SET status = ?, post_type = ?, title = ?, caption = ?, first_comment = ?, options = ?, scheduled_at = ?, run_at = ?,
              timezone = ?, label = ?, color = ? WHERE id = ?`, [...fields, id], conn);
    await query('DELETE FROM post_media WHERE post_id = ?', [id], conn);
    await query(
      `DELETE FROM post_targets WHERE post_id = ? AND status <> 'published' ${body.accountIds.length ? 'AND social_account_id NOT IN (?)' : ''}`,
      body.accountIds.length ? [id, body.accountIds] : [id], conn);
    await query(
      `UPDATE post_targets SET status = 'pending', attempts = 0, next_attempt_at = NULL, last_error = NULL, container_id = NULL
        WHERE post_id = ? AND status <> 'published'`, [id], conn);
  } else {
    const r = await query(
      `INSERT INTO posts (status, post_type, title, caption, first_comment, options, scheduled_at, run_at, timezone, label, color,
                          workspace_id, created_by, source, external_ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...fields, wsId, userId, meta.source || 'app', meta.externalRef || null], conn);
    id = r.insertId;
  }
  for (const [i, mediaId] of body.mediaIds.entries()) {
    await query('INSERT INTO post_media (post_id, media_id, position) VALUES (?, ?, ?)', [id, mediaId, i], conn);
  }
  for (const accountId of body.accountIds) {
    await query(
      `INSERT INTO post_targets (post_id, social_account_id, caption_override) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE caption_override = VALUES(caption_override)`,
      [id, accountId, body.captionOverrides?.[accountId] ?? null], conn);
  }
  return id;
}

const ACTION = { draft: 'drafted', schedule: 'scheduled', publish_now: 'publish_now' };
const VERB = { draft: 'Saved draft', schedule: 'Scheduled', publish_now: 'Publishing now' };
const SOURCE = { chatgpt: ' (via ChatGPT)', ai: ' (via AI connector)', drive: ' (from Google Drive)', api: ' (via API)' };

const snippet = (body) => (body.title || body.caption || '').slice(0, 60) || `${body.postType} post`;

/** Create a post from the app, an AI connector or the Drive importer. */
export async function createPost({ workspaceId, userId, body, req = null, source = 'app', externalRef = null, logMeta = {} }) {
  const { platforms } = await checkPost(workspaceId, body, { strict: body.action !== 'draft' });
  const id = await transaction((conn) => savePost(conn, workspaceId, userId, body, platforms, null, { source, externalRef }));
  const post = await getPost(workspaceId, id);
  await logActivity({
    workspaceId, userId, category: source === 'app' ? 'post' : 'integration', action: `post.${ACTION[body.action]}`,
    entityType: 'post', entityId: id, summary: `${VERB[body.action]}${SOURCE[source] || ''}: ${snippet(body)}`,
    meta: { source, postType: body.postType, scheduledAt: post.scheduled_at, accounts: body.accountIds, ...logMeta }, req,
  });
  if (post.status === 'scheduled') await onPostScheduled(post);
  return post;
}

export async function updatePost({ workspaceId, userId, id, body, req }) {
  const current = await getPost(workspaceId, id);
  if (!EDITABLE.has(current.status)) throw new HttpError(409, `A ${current.status} post cannot be edited.`);
  const { platforms } = await checkPost(workspaceId, body, { strict: body.action !== 'draft' });
  await transaction((conn) => savePost(conn, workspaceId, userId, body, platforms, current.id));
  const post = await getPost(workspaceId, current.id);
  await logActivity({
    workspaceId, userId, category: 'post', action: 'post.updated', entityType: 'post', entityId: post.id,
    summary: `Edited post: ${snippet(body)}`,
    meta: { before: { status: current.status, scheduled_at: current.scheduled_at, title: current.title, caption: current.caption }, after: { status: post.status, scheduled_at: post.scheduled_at, title: post.title, caption: post.caption } }, req,
  });
  if (post.status === 'scheduled') await onPostScheduled(post);
  return post;
}

/** Rebuild the request body of an existing post (for duplicate / publish-now checks). */
export function bodyFromPost(p, overrides = {}) {
  return {
    postType: p.post_type, title: p.title, caption: p.caption || '', firstComment: p.first_comment, options: p.options,
    scheduledAt: null, timezone: p.timezone, label: p.label, color: p.color, mediaIds: p.media.map((m) => m.id),
    accountIds: p.targets.map((t) => t.social_account_id),
    captionOverrides: Object.fromEntries(p.targets.filter((t) => t.caption_override).map((t) => [t.social_account_id, t.caption_override])),
    ...overrides,
  };
}

export async function duplicatePost({ workspaceId, userId, id }) {
  const src = await getPost(workspaceId, id);
  const body = bodyFromPost(src, { action: 'draft' });
  const platforms = [...new Set(src.targets.map((t) => t.platform))];
  return transaction((conn) => savePost(conn, workspaceId, userId, body, platforms));
}
