import { Router } from 'express';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah } from '../utils/http.js';

const router = Router();

router.get('/', requireWorkspace('viewer'), ah(async (req, res) => {
  const items = await query('SELECT * FROM notifications WHERE workspace_id = ? ORDER BY id DESC LIMIT 30', [req.workspace.id]);
  const { n } = await one('SELECT COUNT(*) AS n FROM notifications WHERE workspace_id = ? AND read_at IS NULL', [req.workspace.id]);
  res.json({ notifications: items, unread: Number(n) });
}));

router.post('/read-all', requireWorkspace('viewer'), ah(async (req, res) => {
  await query('UPDATE notifications SET read_at = NOW(3) WHERE workspace_id = ? AND read_at IS NULL', [req.workspace.id]);
  res.json({ ok: true });
}));

export default router;
