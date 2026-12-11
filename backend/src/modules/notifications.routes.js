import { Router } from 'express';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah } from '../utils/http.js';
import { notificationBus } from '../services/activity.js';

const router = Router();

router.get('/', requireWorkspace('viewer'), ah(async (req, res) => {
  const items = await query('SELECT * FROM notifications WHERE workspace_id = ? ORDER BY id DESC LIMIT 30', [req.workspace.id]);
  const { n } = await one('SELECT COUNT(*) AS n FROM notifications WHERE workspace_id = ? AND read_at IS NULL', [req.workspace.id]);
  res.json({ notifications: items, unread: Number(n) });
}));

// Server-Sent Events: pushes each new notification to the browser the moment it is written.
router.get('/stream', requireWorkspace('viewer'), (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform', // no-transform also keeps the compression middleware off this response
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // Nginx: do not buffer
  });
  res.flushHeaders();
  res.write('retry: 5000\n\n');
  const channel = `ws:${req.workspace.id}`;
  const send = (n) => res.write(`data: ${JSON.stringify(n)}\n\n`);
  const beat = setInterval(() => res.write(': ping\n\n'), 25_000);
  notificationBus.on(channel, send);
  req.on('close', () => { clearInterval(beat); notificationBus.off(channel, send); });
});

router.post('/read-all', requireWorkspace('viewer'), ah(async (req, res) => {
  await query('UPDATE notifications SET read_at = NOW(3) WHERE workspace_id = ? AND read_at IS NULL', [req.workspace.id]);
  res.json({ ok: true });
}));

export default router;
