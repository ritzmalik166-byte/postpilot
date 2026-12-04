import { Router } from 'express';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, notFound } from '../utils/http.js';

const router = Router();

const parseMetrics = (m) => (typeof m === 'string' ? JSON.parse(m) : m) || {};
const engagement = (m) => (m.likes || 0) + (m.comments || 0) + (m.saved || 0) + (m.shares || 0);

router.get('/overview', requireWorkspace('viewer'), ah(async (req, res) => {
  const ws = req.workspace.id;
  const counts = await query('SELECT status, COUNT(*) AS n FROM posts WHERE workspace_id = ? GROUP BY status', [ws]);
  const next7 = await one(
    "SELECT COUNT(*) AS n FROM posts WHERE workspace_id = ? AND status = 'scheduled' AND scheduled_at BETWEEN NOW(3) AND NOW(3) + INTERVAL 7 DAY", [ws]);
  const last30 = await one(
    "SELECT COUNT(*) AS n FROM posts WHERE workspace_id = ? AND status IN ('published','partially_published') AND published_at > NOW(3) - INTERVAL 30 DAY", [ws]);
  const failed7 = await one(
    "SELECT COUNT(*) AS n FROM posts WHERE workspace_id = ? AND status IN ('failed','partially_published') AND updated_at > NOW(3) - INTERVAL 7 DAY", [ws]);
  const upcoming = await query(
    `SELECT p.id, p.caption, p.post_type, p.scheduled_at, p.status,
            (SELECT m.url FROM post_media pm JOIN media_assets m ON m.id = pm.media_id WHERE pm.post_id = p.id ORDER BY pm.position LIMIT 1) AS thumb,
            (SELECT m.kind FROM post_media pm JOIN media_assets m ON m.id = pm.media_id WHERE pm.post_id = p.id ORDER BY pm.position LIMIT 1) AS thumb_kind
       FROM posts p WHERE p.workspace_id = ? AND p.status IN ('scheduled','publishing') ORDER BY p.scheduled_at LIMIT 6`, [ws]);
  const activity = await query(
    `SELECT l.id, l.created_at, l.category, l.action, l.summary, u.name AS user_name
       FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id WHERE l.workspace_id = ? ORDER BY l.id DESC LIMIT 8`, [ws]);
  const reach = await one(
    `SELECT COALESCE(SUM(JSON_EXTRACT(t.metrics, '$.reach')), 0) AS reach,
            COALESCE(SUM(JSON_EXTRACT(t.metrics, '$.likes')) + SUM(JSON_EXTRACT(t.metrics, '$.comments')), 0) AS interactions
       FROM post_targets t JOIN posts p ON p.id = t.post_id
      WHERE p.workspace_id = ? AND t.status = 'published' AND t.published_at > NOW(3) - INTERVAL 30 DAY`, [ws]);
  res.json({
    counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])),
    scheduledNext7Days: Number(next7.n),
    publishedLast30Days: Number(last30.n),
    failedLast7Days: Number(failed7.n),
    reachLast30Days: Number(reach.reach),
    interactionsLast30Days: Number(reach.interactions),
    upcoming,
    activity,
  });
}));

/** Followers over time + per-post performance for one account. */
router.get('/accounts/:id', requireWorkspace('viewer'), ah(async (req, res) => {
  const days = Math.min(parseInt(req.query.days, 10) || 30, 365);
  const account = await one(
    `SELECT id, platform, username, display_name, avatar_url, followers_count, following_count, media_count, last_synced_at
       FROM social_accounts WHERE id = ? AND workspace_id = ?`, [req.params.id, req.workspace.id]);
  if (!account) throw notFound('Account not found');

  const followers = await query(
    `SELECT snapshot_date AS date, followers_count AS followers FROM account_snapshots
      WHERE social_account_id = ? AND snapshot_date >= UTC_DATE() - INTERVAL ? DAY ORDER BY snapshot_date`, [account.id, days]);
  const rows = await query(
    `SELECT p.id, p.post_type, LEFT(p.caption, 140) AS caption, t.published_at, t.permalink, t.metrics,
            (SELECT m.url FROM post_media pm JOIN media_assets m ON m.id = pm.media_id WHERE pm.post_id = p.id ORDER BY pm.position LIMIT 1) AS thumb,
            (SELECT m.kind FROM post_media pm JOIN media_assets m ON m.id = pm.media_id WHERE pm.post_id = p.id ORDER BY pm.position LIMIT 1) AS thumb_kind
       FROM post_targets t JOIN posts p ON p.id = t.post_id
      WHERE t.social_account_id = ? AND t.status = 'published' AND t.published_at > NOW(3) - INTERVAL ? DAY
      ORDER BY t.published_at DESC`, [account.id, days]);

  const posts = rows.map((r) => {
    const m = parseMetrics(r.metrics);
    return { ...r, metrics: m, engagement: engagement(m), engagementRate: m.reach ? engagement(m) / m.reach : null };
  });
  const totals = posts.reduce((acc, p) => {
    for (const k of ['reach', 'views', 'likes', 'comments', 'saved', 'shares']) acc[k] = (acc[k] || 0) + (p.metrics[k] || 0);
    return acc;
  }, {});
  const byType = Object.values(posts.reduce((acc, p) => {
    acc[p.post_type] ||= { type: p.post_type, posts: 0, reach: 0, engagement: 0 };
    acc[p.post_type].posts += 1;
    acc[p.post_type].reach += p.metrics.reach || 0;
    acc[p.post_type].engagement += p.engagement;
    return acc;
  }, {}));

  res.json({
    account, followers, posts, byType,
    totals: { ...totals, posts: posts.length, engagementRate: totals.reach ? engagement(totals) / totals.reach : null },
    topPosts: [...posts].sort((a, b) => b.engagement - a.engagement).slice(0, 5),
  });
}));

// Common Instagram guidance for India-based audiences, used until an account has enough history.
const DEFAULT_SLOTS = [
  { weekday: 1, hour: 11 }, { weekday: 2, hour: 13 }, { weekday: 3, hour: 19 },
  { weekday: 4, hour: 12 }, { weekday: 5, hour: 18 }, { weekday: 6, hour: 10 }, { weekday: 0, hour: 20 },
];

/** Best hours to post, learned from this workspace's own published posts when there are enough of them. */
router.get('/best-times', requireWorkspace('viewer'), ah(async (req, res) => {
  const tz = req.workspace.timezone;
  const rows = await query(
    `SELECT t.published_at, t.metrics FROM post_targets t JOIN posts p ON p.id = t.post_id
      WHERE p.workspace_id = ? AND t.status = 'published' AND t.metrics IS NOT NULL ${req.query.accountId ? 'AND t.social_account_id = ?' : ''}
      ORDER BY t.published_at DESC LIMIT 500`,
    req.query.accountId ? [req.workspace.id, req.query.accountId] : [req.workspace.id]);

  if (rows.length < 8) return res.json({ source: 'industry', timezone: tz, slots: DEFAULT_SLOTS, sampleSize: rows.length });

  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hour12: false });
  const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const buckets = new Map();
  for (const r of rows) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(r.published_at)).map((p) => [p.type, p.value]));
    const key = `${WD[parts.weekday]}-${parseInt(parts.hour, 10) % 24}`;
    const m = parseMetrics(r.metrics);
    const rate = m.reach ? engagement(m) / m.reach : 0;
    const b = buckets.get(key) || { sum: 0, n: 0 };
    b.sum += rate; b.n += 1;
    buckets.set(key, b);
  }
  const slots = [...buckets.entries()]
    .map(([k, b]) => { const [weekday, hour] = k.split('-').map(Number); return { weekday, hour, score: b.sum / b.n, posts: b.n }; })
    .sort((a, b) => b.score - a.score).slice(0, 7);
  res.json({ source: 'your-data', timezone: tz, slots, sampleSize: rows.length });
}));

export default router;
