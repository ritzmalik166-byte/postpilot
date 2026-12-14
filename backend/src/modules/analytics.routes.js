import { Router } from 'express';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, notFound } from '../utils/http.js';
import { decrypt } from '../utils/crypto.js';
import * as ig from '../integrations/instagram/instagram.api.js';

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

/**
 * Chart data for the dashboard: what PostPilot published in the period, grouped by day (in the workspace's
 * time zone), by network and by format, with the engagement those posts collected.
 */
router.get('/dashboard', requireWorkspace('viewer'), ah(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 90);
  const tz = req.workspace.timezone || 'UTC';
  const rows = await query(
    `SELECT t.published_at, t.metrics, p.post_type, a.platform
       FROM post_targets t JOIN posts p ON p.id = t.post_id JOIN social_accounts a ON a.id = t.social_account_id
      WHERE p.workspace_id = ? AND t.status = 'published' AND t.published_at > NOW(3) - INTERVAL ? DAY`, [req.workspace.id, days]);

  const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const daily = new Map();
  for (let i = days - 1; i >= 0; i -= 1) daily.set(dayOf.format(new Date(Date.now() - i * 86_400_000)), {});
  const byPlatform = {};
  const byType = {};
  for (const r of rows) {
    const m = parseMetrics(r.metrics);
    const day = daily.get(dayOf.format(new Date(r.published_at)));
    if (day) day[r.platform] = (day[r.platform] || 0) + 1;
    const p = (byPlatform[r.platform] ||= { platform: r.platform, posts: 0, reach: 0, likes: 0, comments: 0, saved: 0, shares: 0 });
    p.posts += 1;
    p.reach += m.reach || m.views || 0;
    for (const k of ['likes', 'comments', 'saved', 'shares']) p[k] += m[k] || 0;
    const t = (byType[r.post_type] ||= { type: r.post_type, posts: 0, engagement: 0 });
    t.posts += 1;
    t.engagement += engagement(m);
  }
  res.json({
    days,
    published: [...daily.entries()].map(([date, counts]) => ({ date, ...counts })),
    byPlatform: Object.values(byPlatform),
    byType: Object.values(byType),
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

/**
 * Live Instagram insights straight from the Graph API: profile totals, account insights for the period,
 * a daily reach series and the latest posts on the profile with their own metrics.
 * Each part is fetched independently so a missing permission degrades one section, not the whole page.
 * Cached for 10 minutes per account and range.
 */
const liveCache = new Map();
const LIVE_TTL_MS = 10 * 60 * 1000;

router.get('/instagram/:id/live', requireWorkspace('viewer'), ah(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 30); // Meta allows at most 30 days per request
  const account = await one(
    `SELECT * FROM social_accounts WHERE id = ? AND workspace_id = ? AND platform = 'instagram'`, [req.params.id, req.workspace.id]);
  if (!account) throw notFound('Instagram account not found');

  const key = `${account.id}:${days}`;
  const hit = liveCache.get(key);
  if (hit && Date.now() - hit.at < LIVE_TTL_MS && req.query.refresh !== '1') return res.json({ ...hit.data, cached: true });

  const profile = {
    id: account.id, username: account.username, display_name: account.display_name, avatar_url: account.avatar_url,
    followers_count: account.followers_count, following_count: account.following_count, media_count: account.media_count,
  };
  if (account.is_simulated || !account.access_token_enc) return res.json({ profile, unavailable: 'This account has no live Instagram token.' });

  const token = decrypt(account.access_token_enc);
  const igId = account.external_id;
  const until = Math.floor(Date.now() / 1000);
  const since = until - days * 86400;
  const errors = {};
  const attempt = async (name, fn) => { try { return await fn(); } catch (err) { errors[name] = err.message; return null; } };

  const [live, totalsRes, seriesRes, followerRes, mediaRes] = await Promise.all([
    attempt('profile', () => ig.getProfile(token, igId)),
    attempt('insights', () => ig.getAccountInsights(igId, token, {
      metrics: ['reach', 'views', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'shares', 'saves', 'profile_views', 'website_clicks'],
      since, until, metricType: 'total_value',
    })),
    attempt('reachSeries', () => ig.getAccountInsights(igId, token, { metrics: ['reach'], since, until, metricType: 'time_series' })),
    attempt('followerSeries', () => ig.getAccountInsights(igId, token, { metrics: ['follower_count'], since, until })),
    attempt('media', () => ig.getRecentMedia(igId, token, 24)),
  ]);

  if (live) Object.assign(profile, {
    username: live.username || profile.username, display_name: live.name || profile.display_name,
    avatar_url: live.profile_picture_url || profile.avatar_url, followers_count: live.followers_count ?? profile.followers_count,
    following_count: live.follows_count ?? profile.following_count, media_count: live.media_count ?? profile.media_count,
  });

  const totals = Object.fromEntries((totalsRes?.data?.data || []).map((m) => [m.name, m.total_value?.value ?? 0]));
  const series = (r, name) => (r?.data?.data || []).find((m) => m.name === name)?.values?.map((v) => ({ date: v.end_time?.slice(0, 10), value: v.value ?? 0 })) || [];
  const reachDaily = series(seriesRes, 'reach');
  const followersDaily = series(followerRes, 'follower_count'); // new followers per day (Meta only reports it for 100+ follower accounts)

  const mediaList = mediaRes?.data?.data || [];
  const posts = await Promise.all(mediaList.map(async (m) => {
    const isStory = m.media_product_type === 'STORY';
    const metrics = isStory ? ['reach', 'views', 'replies'] : ['reach', 'views', 'saved', 'shares', 'total_interactions'];
    const ins = await ig.getMediaInsights(m.id, token, metrics).then((r) => r.data, () => null);
    const mm = Object.fromEntries((ins?.data || []).map((x) => [x.name, x.values?.[0]?.value ?? x.total_value?.value ?? 0]));
    const likes = m.like_count ?? 0;
    const comments = m.comments_count ?? 0;
    const interactions = mm.total_interactions ?? likes + comments + (mm.saved || 0) + (mm.shares || 0);
    return {
      id: m.id, caption: m.caption || '', type: m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : m.media_type === 'VIDEO' ? 'video' : 'image',
      thumb: m.thumbnail_url || m.media_url, permalink: m.permalink, timestamp: m.timestamp,
      likes, comments, reach: mm.reach ?? null, views: mm.views ?? null, saved: mm.saved ?? null, shares: mm.shares ?? null,
      interactions, engagementRate: mm.reach ? interactions / mm.reach : null,
    };
  }));

  const inRange = posts.filter((p) => new Date(p.timestamp).getTime() / 1000 >= since);
  const byType = Object.values(posts.reduce((acc, p) => {
    acc[p.type] ||= { type: p.type, posts: 0, reach: 0, interactions: 0 };
    acc[p.type].posts += 1; acc[p.type].reach += p.reach || 0; acc[p.type].interactions += p.interactions;
    return acc;
  }, {})).map((t) => ({ ...t, avgReach: Math.round(t.reach / t.posts), avgInteractions: Math.round(t.interactions / t.posts) }));

  const data = {
    profile, days, totals, reachDaily, followersDaily, posts, byType,
    postsInRange: inRange.length,
    avgEngagementRate: (() => { const r = posts.filter((p) => p.engagementRate != null); return r.length ? r.reduce((s, p) => s + p.engagementRate, 0) / r.length : null; })(),
    errors, fetchedAt: new Date().toISOString(),
  };
  liveCache.set(key, { at: Date.now(), data });
  res.json(data);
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
