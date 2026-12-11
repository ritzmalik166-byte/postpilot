import { query, one } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { getAdapter } from '../platforms/index.js';
import { logActivity, notify } from './activity.js';

// Minutes to wait before attempt 2, 3, 4, ...
const BACKOFF_MINUTES = [1, 5, 15, 30];

export function loadPostMedia(postId) {
  return query(
    `SELECT m.* FROM post_media pm JOIN media_assets m ON m.id = pm.media_id
      WHERE pm.post_id = ? ORDER BY pm.position`,
    [postId]
  );
}

/**
 * Claim a due post and publish all of its targets.
 * The UPDATE ... WHERE status='scheduled' AND scheduled_at <= NOW(3) is the lock: if the
 * BullMQ timer and the sweep both fire, only one of them gets affectedRows = 1.
 * "Due" is judged on this server's clock (not the database's), so clock drift on a
 * managed database cannot hold a post back until the next sweep.
 */
export async function runPost(postId) {
  const claim = await query(
    `UPDATE posts SET status = 'publishing' WHERE id = ? AND status = 'scheduled' AND COALESCE(run_at, scheduled_at) <= ?
        AND workspace_id NOT IN (SELECT id FROM workspaces WHERE suspended_at IS NOT NULL)`,
    [postId, new Date(Date.now() + 500)]
  );
  if (!claim.affectedRows) return false;
  await processTargets(postId);
  return true;
}

/** Publish every target that is pending, or retrying and due. */
export async function processTargets(postId) {
  const post = await one('SELECT * FROM posts WHERE id = ?', [postId]);
  if (!post) return;
  const media = await loadPostMedia(postId);
  const targets = await query(
    `SELECT t.*, a.platform, a.external_id, a.access_token_enc, a.refresh_token_enc, a.page_id, a.page_token_enc, a.token_expires_at, a.is_simulated, a.status AS account_status, a.username
       FROM post_targets t JOIN social_accounts a ON a.id = t.social_account_id
      WHERE t.post_id = ? AND (t.status = 'pending' OR (t.status = 'retrying' AND t.next_attempt_at <= NOW(3)))`,
    [postId]
  );
  for (const t of targets) {
    try {
      await publishTarget(post, t, media);
    } catch (err) {
      logger.error({ err, targetId: t.id }, 'publishTarget crashed');
    }
  }
  await finalizePost(postId);
}

async function publishTarget(post, t, media) {
  const claim = await query(
    `UPDATE post_targets SET status = 'publishing', attempts = attempts + 1, started_at = NOW(3)
      WHERE id = ? AND status IN ('pending','retrying')`,
    [t.id]
  );
  if (!claim.affectedRows) return;

  const attempt = t.attempts + 1;
  const target = { ...t, attempts: attempt };
  const account = {
    id: t.social_account_id, platform: t.platform, external_id: t.external_id,
    access_token_enc: t.access_token_enc, refresh_token_enc: t.refresh_token_enc, token_expires_at: t.token_expires_at,
    page_id: t.page_id, page_token_enc: t.page_token_enc,
    is_simulated: Boolean(t.is_simulated), username: t.username,
  };

  const log = ({ stage, status, httpStatus = null, message = null, response = null, durationMs = null }) =>
    query(
      `INSERT INTO publish_logs (workspace_id, post_id, post_target_id, social_account_id, platform, attempt, stage, status, http_status, message, response, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [post.workspace_id, post.id, t.id, t.social_account_id, t.platform, attempt, stage, status, httpStatus,
        message ? String(message).slice(0, 1000) : null, response ? JSON.stringify(response) : null, durationMs]
    ).catch((err) => logger.error({ err: err.message }, 'Could not write publish log'));

  // Runs one API call and records it, whether it succeeds or fails.
  const step = async (stage, fn, level = 'success') => {
    const started = Date.now();
    try {
      const r = await fn();
      await log({ stage, status: level, httpStatus: r?.httpStatus, message: r?.message, response: r?.data, durationMs: Date.now() - started });
      return r;
    } catch (err) {
      await log({ stage, status: 'error', httpStatus: err.httpStatus, message: err.message, response: err.response, durationMs: Date.now() - started });
      err.logged = true;
      throw err;
    }
  };

  await log({ stage: 'start', status: 'info', message: `Attempt ${attempt} of ${env.PUBLISH_MAX_ATTEMPTS} for @${t.username}` });

  try {
    if (t.account_status !== 'active') {
      throw Object.assign(new Error(`@${t.username} is disconnected. Reconnect it under Accounts, then retry.`), { retryable: false });
    }
    const result = await getAdapter(t.platform).publish({
      account, post, target, media, step,
      saveContainer: (id) => query('UPDATE post_targets SET container_id = ? WHERE id = ?', [id, t.id]),
    });
    await query(
      `UPDATE post_targets SET status = 'published', platform_post_id = ?, permalink = ?, published_at = COALESCE(?, NOW(3)),
              last_error = NULL, next_attempt_at = NULL WHERE id = ?`,
      [result.platformPostId, result.permalink, result.publishedAt || null, t.id]
    );
    await log({ stage: 'done', status: 'success', message: result.message || (result.permalink ? `Live: ${result.permalink}` : 'Published') });
  } catch (err) {
    if (!err.logged) await log({ stage: 'error', status: 'error', message: err.message });

    if (err.tokenInvalid) {
      await query(`UPDATE social_accounts SET status = 'expired', status_message = ? WHERE id = ?`, [err.message.slice(0, 500), t.social_account_id]);
      await notify(post.workspace_id, { level: 'error', title: `@${t.username} was disconnected`, body: `${{ instagram: 'Instagram', facebook: 'Facebook', youtube: 'Google', linkedin: 'LinkedIn' }[t.platform] || 'The network'} rejected the access token. Reconnect the account.`, link: '/app/accounts' });
    }

    const retry = err.retryable && attempt < env.PUBLISH_MAX_ATTEMPTS;
    if (retry) {
      const minutes = BACKOFF_MINUTES[Math.min(attempt - 1, BACKOFF_MINUTES.length - 1)];
      await query(
        `UPDATE post_targets SET status = 'retrying', last_error = ?, next_attempt_at = NOW(3) + INTERVAL ? MINUTE WHERE id = ?`,
        [err.message.slice(0, 1000), minutes, t.id]
      );
      await log({ stage: 'retry_scheduled', status: 'info', message: `Will retry in ${minutes} min` });
    } else {
      await query(`UPDATE post_targets SET status = 'failed', last_error = ?, next_attempt_at = NULL WHERE id = ?`, [err.message.slice(0, 1000), t.id]);
    }
  }
}

/** Set the post status from its targets once none of them is still in flight. */
export async function finalizePost(postId) {
  const rows = await query('SELECT status, COUNT(*) AS n FROM post_targets WHERE post_id = ? GROUP BY status', [postId]);
  const c = Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
  if ((c.pending || 0) + (c.publishing || 0) + (c.retrying || 0) > 0) return;

  const published = c.published || 0;
  const failed = c.failed || 0;
  const status = failed === 0 ? 'published' : published === 0 ? 'failed' : 'partially_published';
  const res = await query(
    // A YouTube video scheduled with publishAt goes live at scheduled_at, not when the upload finished.
    `UPDATE posts SET status = ?, published_at = IF(? > 0, GREATEST(NOW(3), COALESCE(scheduled_at, NOW(3))), published_at)
      WHERE id = ? AND status = 'publishing'`,
    [status, published, postId]
  );
  if (!res.affectedRows) return;

  const post = await one('SELECT p.workspace_id, p.title, p.caption, p.source, p.label, u.name AS author FROM posts p LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?', [postId]);
  const viaAi = post.source === 'chatgpt' || post.source === 'ai';
  const tool = post.label || (post.source === 'chatgpt' ? 'ChatGPT' : 'an AI tool');
  const snippet = (post.title || post.caption || '').slice(0, 60) || `Post #${postId}`;
  await logActivity({
    workspaceId: post.workspace_id, category: 'post', action: `post.${status}`, entityType: 'post', entityId: postId,
    summary: `${status === 'published' ? 'Published' : status === 'failed' ? 'Failed to publish' : 'Partly published'}: ${snippet}`,
    meta: { published, failed },
  });
  if (status !== 'published') {
    await notify(post.workspace_id, { level: 'error', title: `${viaAi ? `${post.author || 'Someone'}'s post from ${tool}` : 'A post'} ${status === 'failed' ? 'failed to publish' : 'was only partly published'}`, body: snippet, link: `/app/posts?open=${postId}` });
  } else {
    await notify(post.workspace_id, { level: 'success', title: viaAi ? `Published: ${post.author || 'Someone'}'s post from ${tool}` : 'Post published', body: snippet, link: `/app/posts?open=${postId}` });
  }
}
