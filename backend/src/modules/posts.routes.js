import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, parse, badRequest, conflict } from '../utils/http.js';
import { logActivity } from '../services/activity.js';
import { onPostScheduled } from '../services/scheduler.js';
import { dismissPosts } from '../services/inbox.service.js';
import {
  postSchema, EDITABLE, hydrate, getPost, checkPost, createPost, updatePost, duplicatePost, bodyFromPost, computeRunAt,
} from '../services/posts.service.js';

const router = Router();
const label = (p) => (p.title || p.caption || '').slice(0, 60);

router.get('/', requireWorkspace('viewer'), ah(async (req, res) => {
  const { status, from, to, accountId, q, type, source } = req.query;
  const limit = Math.min(parseInt(req.query.limit, 10) || 200, 500);
  const where = ['p.workspace_id = ?'];
  const params = [req.workspace.id];
  if (status) { where.push('p.status IN (?)'); params.push(String(status).split(',')); }
  if (type) { where.push('p.post_type = ?'); params.push(type); }
  if (source) { where.push('p.source = ?'); params.push(source); }
  if (from) { where.push('COALESCE(p.published_at, p.scheduled_at, p.created_at) >= ?'); params.push(new Date(from)); }
  if (to) { where.push('COALESCE(p.published_at, p.scheduled_at, p.created_at) < ?'); params.push(new Date(to)); }
  if (q) { where.push('(p.caption LIKE ? OR p.title LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (accountId) { where.push('EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.social_account_id = ?)'); params.push(accountId); }
  const rows = await query(
    `SELECT p.*, u.name AS created_by_name FROM posts p LEFT JOIN users u ON u.id = p.created_by
      WHERE ${where.join(' AND ')}
      ORDER BY COALESCE(p.published_at, p.scheduled_at, p.created_at) DESC LIMIT ?`, [...params, limit]);
  res.json({ posts: await hydrate(rows) });
}));

router.get('/:id', requireWorkspace('viewer'), ah(async (req, res) => {
  const post = await getPost(req.workspace.id, req.params.id);
  const logs = await query(
    `SELECT l.id, l.attempt, l.stage, l.status, l.http_status, l.message, l.duration_ms, l.created_at, a.username
       FROM publish_logs l LEFT JOIN social_accounts a ON a.id = l.social_account_id
      WHERE l.post_id = ? ORDER BY l.id DESC LIMIT 200`, [post.id]);
  res.json({ post, logs });
}));

router.post('/', requireWorkspace('editor'), ah(async (req, res) => {
  const body = parse(postSchema, req.body);
  res.status(201).json({ post: await createPost({ workspaceId: req.workspace.id, userId: req.user.id, body, req }) });
}));

router.put('/:id', requireWorkspace('editor'), ah(async (req, res) => {
  const body = parse(postSchema, req.body);
  res.json({ post: await updatePost({ workspaceId: req.workspace.id, userId: req.user.id, id: req.params.id, body, req }) });
}));

/** Drag-and-drop on the calendar. Keeps the status; scheduled posts must stay in the future. */
router.patch('/:id/schedule', requireWorkspace('editor'), ah(async (req, res) => {
  const { scheduledAt } = parse(z.object({ scheduledAt: z.string().datetime({ offset: true }) }), req.body);
  const current = await getPost(req.workspace.id, req.params.id);
  if (!['draft', 'scheduled'].includes(current.status)) throw conflict('Only drafts and scheduled posts can be moved.');
  if (current.status === 'scheduled' && new Date(scheduledAt).getTime() < Date.now()) throw badRequest('Scheduled posts can only move to a future time.');
  const runAt = computeRunAt(scheduledAt, current.targets.map((t) => t.platform), current.options);
  await query('UPDATE posts SET scheduled_at = ?, run_at = ? WHERE id = ?', [new Date(scheduledAt), runAt, current.id]);
  const post = await getPost(req.workspace.id, current.id);
  await logActivity({
    workspaceId: req.workspace.id, userId: req.user.id, category: 'post', action: 'post.rescheduled', entityType: 'post', entityId: post.id,
    summary: `Moved "${label(post)}" to ${post.scheduled_at.toISOString()}`, meta: { from: current.scheduled_at, to: post.scheduled_at }, req,
  });
  if (post.status === 'scheduled') await onPostScheduled(post);
  res.json({ post });
}));

router.post('/:id/publish-now', requireWorkspace('editor'), ah(async (req, res) => {
  const current = await getPost(req.workspace.id, req.params.id);
  if (!EDITABLE.has(current.status)) throw conflict(`A ${current.status} post cannot be published again.`);
  await checkPost(req.workspace.id, bodyFromPost(current, {
    action: 'publish_now', accountIds: current.targets.filter((t) => t.status !== 'published').map((t) => t.social_account_id),
  }), { strict: true });
  await query(
    `UPDATE post_targets SET status = 'pending', attempts = 0, next_attempt_at = NULL, last_error = NULL
      WHERE post_id = ? AND status IN ('failed','retrying','pending')`, [current.id]);
  await query("UPDATE posts SET status = 'scheduled', scheduled_at = NOW(3), run_at = NOW(3) WHERE id = ?", [current.id]);
  const post = await getPost(req.workspace.id, current.id);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'post', action: 'post.publish_now', entityType: 'post', entityId: post.id, summary: `Publish now: ${label(post)}`, req });
  await onPostScheduled(post);
  res.json({ post });
}));

router.post('/:id/unschedule', requireWorkspace('editor'), ah(async (req, res) => {
  const current = await getPost(req.workspace.id, req.params.id);
  if (current.status !== 'scheduled') throw conflict('Only scheduled posts can be moved back to drafts.');
  await query("UPDATE posts SET status = 'draft' WHERE id = ? AND status = 'scheduled'", [current.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'post', action: 'post.unscheduled', entityType: 'post', entityId: current.id, summary: `Moved to drafts: ${label(current)}`, req });
  res.json({ post: await getPost(req.workspace.id, current.id) });
}));

router.post('/:id/duplicate', requireWorkspace('editor'), ah(async (req, res) => {
  const id = await duplicatePost({ workspaceId: req.workspace.id, userId: req.user.id, id: req.params.id });
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'post', action: 'post.duplicated', entityType: 'post', entityId: id, summary: `Duplicated post #${req.params.id}`, req });
  res.status(201).json({ post: await getPost(req.workspace.id, id) });
}));

router.delete('/:id', requireWorkspace('editor'), ah(async (req, res) => {
  const current = await getPost(req.workspace.id, req.params.id);
  if (current.status === 'publishing') throw conflict('This post is publishing right now. Try again in a minute.');
  // Its comments leave the inbox too (Facebook / Instagram keep the post; PostPilot just stops showing them).
  const published = await query(
    `SELECT t.social_account_id, t.platform_post_id, a.page_id FROM post_targets t JOIN social_accounts a ON a.id = t.social_account_id
      WHERE t.post_id = ? AND t.platform_post_id IS NOT NULL AND a.platform IN ('facebook','instagram')`, [current.id]);
  await query('DELETE FROM posts WHERE id = ?', [current.id]);
  if (published.length) await dismissPosts(req.workspace.id, published).catch(() => 0);
  await logActivity({
    workspaceId: req.workspace.id, userId: req.user.id, category: 'post', action: 'post.deleted', entityType: 'post', entityId: current.id,
    summary: `Deleted ${current.status} post: ${label(current)}`, meta: { status: current.status, permalinks: current.targets.map((t) => t.permalink).filter(Boolean) }, req,
  });
  res.json({ ok: true });
}));

export default router;
