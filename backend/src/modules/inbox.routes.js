import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, parse } from '../utils/http.js';
import { emitInbox } from '../services/realtime.js';
import { DM_WINDOW_MS, loadThread, reply, setHidden, syncWorkspace } from '../services/inbox.service.js';

const router = Router();

/** Conversations, newest first. kind = comment | dm, accountId and unread=1 narrow the list. */
router.get('/threads', requireWorkspace('viewer'), ah(async (req, res) => {
  const where = ['t.workspace_id = ?', "a.status <> 'revoked'"];
  const params = [req.workspace.id];
  if (['comment', 'dm'].includes(req.query.kind)) { where.push('t.kind = ?'); params.push(req.query.kind); }
  if (parseInt(req.query.accountId, 10)) { where.push('t.social_account_id = ?'); params.push(parseInt(req.query.accountId, 10)); }
  if (req.query.unread === '1') where.push('t.unread = 1');
  const threads = await query(
    `SELECT t.id, t.kind, t.participant_name, t.participant_avatar, t.post_snippet, t.post_permalink, t.last_text, t.last_at, t.last_inbound_at, t.unread, t.is_hidden,
            a.id AS account_id, a.platform, a.username, a.display_name, a.avatar_url
       FROM inbox_threads t JOIN social_accounts a ON a.id = t.social_account_id
      WHERE ${where.join(' AND ')} AND t.last_at IS NOT NULL ORDER BY t.last_at DESC LIMIT 200`, params);
  const counts = await query(
    `SELECT t.kind, COUNT(*) AS n FROM inbox_threads t JOIN social_accounts a ON a.id = t.social_account_id
      WHERE t.workspace_id = ? AND t.unread = 1 AND a.status <> 'revoked' GROUP BY t.kind`, [req.workspace.id]);
  res.json({ threads, unread: Object.fromEntries(counts.map((c) => [c.kind, Number(c.n)])) });
}));

router.get('/threads/:id', requireWorkspace('viewer'), ah(async (req, res) => {
  const t = await loadThread(req.workspace.id, req.params.id);
  const acc = await one('SELECT platform, username, display_name, avatar_url FROM social_accounts WHERE id = ?', [t.social_account_id]);
  const messages = await query(
    `SELECT m.id, m.direction, m.author_name, m.author_avatar, m.body, m.sent_at, u.name AS sent_by_name
       FROM inbox_messages m LEFT JOIN users u ON u.id = m.sent_by WHERE m.thread_id = ? ORDER BY m.sent_at, m.id LIMIT 500`, [t.id]);
  if (t.unread) await query('UPDATE inbox_threads SET unread = 0 WHERE id = ?', [t.id]);
  const replyUntil = t.kind === 'dm' && t.last_inbound_at ? new Date(new Date(t.last_inbound_at).getTime() + DM_WINDOW_MS) : null;
  res.json({
    thread: {
      id: t.id, kind: t.kind, participant_name: t.participant_name, participant_avatar: t.participant_avatar, platform: acc?.platform, account_name: acc ? (acc.platform === 'instagram' ? `@${acc.username}` : acc.display_name || acc.username) : null, account_avatar: acc?.avatar_url || null, post_snippet: t.post_snippet, post_permalink: t.post_permalink,
      account_id: t.social_account_id, is_hidden: Boolean(t.is_hidden), reply_until: replyUntil, can_reply: t.kind === 'comment' || (replyUntil && replyUntil > new Date()),
    },
    messages,
  });
}));

router.post('/threads/:id/reply', requireWorkspace('editor'), ah(async (req, res) => {
  const { text } = parse(z.object({ text: z.string().trim().min(1, 'Write a reply').max(1000, 'Keep replies under 1,000 characters') }), req.body);
  await reply({ workspaceId: req.workspace.id, user: req.user, threadId: req.params.id, text, req });
  res.status(201).json({ ok: true });
}));

/** Hide or show a comment on Facebook / Instagram. */
router.post('/threads/:id/hide', requireWorkspace('editor'), ah(async (req, res) => {
  const { hidden } = parse(z.object({ hidden: z.boolean() }), req.body);
  await setHidden({ workspaceId: req.workspace.id, user: req.user, threadId: req.params.id, hidden, req });
  res.json({ ok: true, hidden });
}));

/** Pull recent comments and conversations now. New ones also arrive on their own through Meta webhooks. */
router.post('/sync', requireWorkspace('editor'), ah(async (req, res) => {
  const results = await syncWorkspace(req.workspace.id);
  if (results.some((r) => r.added || r.removed || r.photos)) emitInbox(req.workspace.id, { source: 'sync' });
  res.json({ results });
}));

export default router;
