import { Router } from 'express';
import { query } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, toCsv } from '../utils/http.js';

const router = Router();

function paging(req) {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, req.query.format === 'csv' ? 10_000 : 200);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  return { limit, offset: (page - 1) * limit, page };
}

function sendCsv(res, name, rows, columns) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(toCsv(rows, columns));
}

/** Audit trail: who did what, when and from where. */
router.get('/activity', requireWorkspace('viewer'), ah(async (req, res) => {
  const { category, q, from, to, userId } = req.query;
  const { limit, offset, page } = paging(req);
  const where = ['l.workspace_id = ?'];
  const params = [req.workspace.id];
  if (category) { where.push('l.category = ?'); params.push(category); }
  if (userId) { where.push('l.user_id = ?'); params.push(userId); }
  if (q) { where.push('(l.summary LIKE ? OR l.action LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (from) { where.push('l.created_at >= ?'); params.push(new Date(from)); }
  if (to) { where.push('l.created_at < ?'); params.push(new Date(to)); }

  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM activity_logs l WHERE ${where.join(' AND ')}`, params);
  const rows = await query(
    `SELECT l.id, l.created_at, l.category, l.action, l.summary, l.entity_type, l.entity_id, l.meta, l.ip, l.user_agent,
            u.name AS user_name, u.email AS user_email
       FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id
      WHERE ${where.join(' AND ')} ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  if (req.query.format === 'csv') {
    return sendCsv(res, 'activity-log', rows, ['created_at', 'category', 'action', 'summary', 'user_name', 'user_email', 'entity_type', 'entity_id', 'ip', 'user_agent', 'meta']);
  }
  res.json({ logs: rows, total: Number(total), page, limit });
}));

/** Every API call made while publishing, with the platform's response. */
router.get('/publish', requireWorkspace('viewer'), ah(async (req, res) => {
  const { status, postId, accountId, from, to } = req.query;
  const { limit, offset, page } = paging(req);
  const where = ['l.workspace_id = ?'];
  const params = [req.workspace.id];
  if (status) { where.push('l.status = ?'); params.push(status); }
  if (postId) { where.push('l.post_id = ?'); params.push(postId); }
  if (accountId) { where.push('l.social_account_id = ?'); params.push(accountId); }
  if (from) { where.push('l.created_at >= ?'); params.push(new Date(from)); }
  if (to) { where.push('l.created_at < ?'); params.push(new Date(to)); }

  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM publish_logs l WHERE ${where.join(' AND ')}`, params);
  const rows = await query(
    `SELECT l.id, l.created_at, l.post_id, l.platform, l.attempt, l.stage, l.status, l.http_status, l.message, l.response, l.duration_ms,
            a.username, LEFT(p.caption, 80) AS caption
       FROM publish_logs l
       LEFT JOIN social_accounts a ON a.id = l.social_account_id
       LEFT JOIN posts p ON p.id = l.post_id
      WHERE ${where.join(' AND ')} ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  if (req.query.format === 'csv') {
    return sendCsv(res, 'publish-log', rows, ['created_at', 'post_id', 'platform', 'username', 'attempt', 'stage', 'status', 'http_status', 'message', 'duration_ms', 'caption']);
  }
  res.json({ logs: rows, total: Number(total), page, limit });
}));

export default router;
