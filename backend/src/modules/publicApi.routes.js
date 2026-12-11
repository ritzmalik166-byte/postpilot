import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { sha256 } from '../utils/crypto.js';
import { ah, HttpError } from '../utils/http.js';
import { createPost, getPost, hydrate } from '../services/posts.service.js';
import { importFromUrl } from '../services/media.service.js';
import { apiLimits, hasApiAccess, monthUsage, recordRequest, quotaResetsAt } from '../services/apiPlans.js';

/**
 * Public REST API, version 1. Mounted at /api/v1.
 * Auth: "Authorization: Bearer pp_api_..." (a key made under Integrations → Developer API).
 * Every response is { data } or { error: { code, message, details? } }. Field names are snake_case.
 * Each request is counted in api_usage; limits per plan are in services/apiPlans.js.
 */

class ApiError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}

// ---- Limits (in-process; with several API processes each keeps its own minute counter) -----------------------------

const minute = new Map(); // keyId -> { start, count }
const usageCache = new Map(); // workspaceId -> { at, used }
const USAGE_TTL_MS = 30_000;

async function usedThisMonth(workspaceId) {
  const hit = usageCache.get(workspaceId);
  if (hit && Date.now() - hit.at < USAGE_TTL_MS) return hit.used;
  const used = await monthUsage(workspaceId);
  usageCache.set(workspaceId, { at: Date.now(), used });
  return used;
}

const authenticate = ah(async (req, res, next) => {
  const m = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
  if (!m) throw new ApiError(401, 'missing_key', 'Send your API key in the Authorization header: "Authorization: Bearer <key>".');
  const key = await one(
    `SELECT k.id, k.name, k.workspace_id, k.created_by, k.can_schedule, w.name AS workspace_name, w.timezone, w.suspended_at,
            IF(w.plan_until IS NOT NULL AND w.plan_until < NOW(3), 'free', w.plan) AS plan
       FROM api_keys k JOIN workspaces w ON w.id = k.workspace_id
      WHERE k.key_hash = ? AND k.kind = 'api' AND k.revoked_at IS NULL`, [sha256(m[1])]);
  if (!key) throw new ApiError(401, 'invalid_key', 'This API key is not valid or was revoked.');
  if (key.suspended_at) throw new ApiError(403, 'workspace_suspended', 'This workspace is suspended.');

  if (!hasApiAccess(key.plan)) throw new ApiError(402, 'plan_required', 'The API needs a paid plan. This workspace is on the Free plan, or its paid period has ended. Upgrade under Plans & billing in PostPilot.');

  const limits = apiLimits(key.plan);
  const now = Date.now();
  let win = minute.get(key.id);
  if (!win || now - win.start >= 60_000) { win = { start: now, count: 0 }; minute.set(key.id, win); }
  win.count += 1;
  res.set({ 'X-RateLimit-Limit': String(limits.perMinute), 'X-RateLimit-Remaining': String(Math.max(0, limits.perMinute - win.count)) });
  if (win.count > limits.perMinute) {
    res.set('Retry-After', String(Math.ceil((win.start + 60_000 - now) / 1000)));
    throw new ApiError(429, 'rate_limited', `Too many requests. This plan allows ${limits.perMinute} per minute.`);
  }

  const used = await usedThisMonth(key.workspace_id);
  res.set({ 'X-Quota-Limit': String(limits.perMonth), 'X-Quota-Remaining': String(Math.max(0, limits.perMonth - used - 1)) });
  if (used >= limits.perMonth) {
    throw new ApiError(429, 'quota_exceeded', `This workspace has used its ${limits.perMonth.toLocaleString('en-IN')} API requests for the month on the ${key.plan} plan. The quota resets on ${quotaResetsAt().toISOString().slice(0, 10)}, or upgrade the plan.`);
  }
  const cached = usageCache.get(key.workspace_id);
  if (cached) cached.used += 1;
  recordRequest(key.id, key.workspace_id).catch((err) => logger.error({ err: err.message }, 'Could not record API usage'));
  query('UPDATE api_keys SET last_used_at = NOW(3) WHERE id = ?', [key.id]).catch(() => {});

  req.apiKey = key;
  req.limits = limits;
  next();
});

const needWrite = (req, _res, next) => next(req.apiKey.can_schedule ? undefined : new ApiError(403, 'read_only_key', 'This API key is read-only. Create a key with write access to do this.'));

function input(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) throw new ApiError(400, 'invalid_request', 'Some fields are missing or wrong.', r.error.flatten().fieldErrors);
  return r.data;
}

// ---- Shapes ------------------------------------------------------------------------------------------------------

const accountOut = (a) => ({
  id: a.id, platform: a.platform, username: a.username, name: a.display_name, avatar_url: a.avatar_url, type: a.account_type,
  status: a.status, followers: a.followers_count, following: a.following_count, posts: a.media_count, last_synced_at: a.last_synced_at,
});
const mediaOut = (m) => ({ id: m.id, kind: m.kind, url: m.url, width: m.width ?? null, height: m.height ?? null, name: m.original_name });
const postOut = (p) => ({
  id: p.id, status: p.status, type: p.post_type, title: p.title, caption: p.caption, first_comment: p.first_comment, source: p.source,
  scheduled_at: p.scheduled_at, published_at: p.published_at, created_at: p.created_at, created_by: p.created_by_name ?? null,
  media: p.media.map(mediaOut),
  targets: p.targets.map((t) => ({
    account_id: t.social_account_id, platform: t.platform, username: t.username, status: t.status, permalink: t.permalink,
    published_at: t.published_at, error: t.last_error, metrics: typeof t.metrics === 'string' ? JSON.parse(t.metrics) : t.metrics,
  })),
});

// ---- Routes ------------------------------------------------------------------------------------------------------

export function publicApiRouter() {
  const router = Router();
  router.use(authenticate);

  router.get('/workspace', ah(async (req, res) => {
    const k = req.apiKey;
    const used = await monthUsage(k.workspace_id);
    res.json({ data: {
      id: k.workspace_id, name: k.workspace_name, timezone: k.timezone, plan: k.plan,
      api: { key_name: k.name, access: k.can_schedule ? 'read_write' : 'read', requests_per_minute: req.limits.perMinute, requests_per_month: req.limits.perMonth, used_this_month: used, quota_resets_at: quotaResetsAt() },
    } });
  }));

  router.get('/accounts', ah(async (req, res) => {
    const rows = await query(
      `SELECT id, platform, username, display_name, avatar_url, account_type, status, followers_count, following_count, media_count, last_synced_at
         FROM social_accounts WHERE workspace_id = ? AND status <> 'revoked' ORDER BY platform, username`, [req.apiKey.workspace_id]);
    res.json({ data: rows.map(accountOut) });
  }));

  router.get('/posts', ah(async (req, res) => {
    const q = input(z.object({
      status: z.string().regex(/^[a-z_,]+$/).optional(),
      account_id: z.coerce.number().int().positive().optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(25),
      offset: z.coerce.number().int().min(0).default(0),
    }), req.query);
    const where = ['p.workspace_id = ?'];
    const params = [req.apiKey.workspace_id];
    if (q.status) { where.push('p.status IN (?)'); params.push(q.status.split(',')); }
    if (q.from) { where.push('COALESCE(p.published_at, p.scheduled_at, p.created_at) >= ?'); params.push(q.from); }
    if (q.to) { where.push('COALESCE(p.published_at, p.scheduled_at, p.created_at) < ?'); params.push(q.to); }
    if (q.account_id) { where.push('EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.social_account_id = ?)'); params.push(q.account_id); }
    const rows = await query(
      `SELECT p.*, u.name AS created_by_name FROM posts p LEFT JOIN users u ON u.id = p.created_by
        WHERE ${where.join(' AND ')} ORDER BY COALESCE(p.published_at, p.scheduled_at, p.created_at) DESC, p.id DESC LIMIT ? OFFSET ?`,
      [...params, q.limit + 1, q.offset]);
    const page = rows.slice(0, q.limit);
    res.json({ data: (await hydrate(page)).map(postOut), paging: { limit: q.limit, offset: q.offset, has_more: rows.length > q.limit } });
  }));

  router.get('/posts/:id', ah(async (req, res) => {
    const id = input(z.coerce.number().int().positive(), req.params.id);
    res.json({ data: postOut(await getPost(req.apiKey.workspace_id, id)) });
  }));

  router.post('/posts', needWrite, ah(async (req, res) => {
    const k = req.apiKey;
    const body = input(z.object({
      account_ids: z.array(z.number().int().positive()).min(1).max(20),
      caption: z.string().max(5000).default(''),
      title: z.string().max(100).optional(),
      first_comment: z.string().max(2200).optional(),
      type: z.enum(['feed', 'carousel', 'reel', 'story', 'video']).optional(),
      media_urls: z.array(z.string().url()).max(10).default([]),
      media_ids: z.array(z.number().int().positive()).max(10).default([]),
      status: z.enum(['draft', 'scheduled']).default('draft'),
      scheduled_at: z.string().datetime({ offset: true }).optional(),
    }), req.body);
    if (body.media_urls.length + body.media_ids.length > 10) throw new ApiError(400, 'invalid_request', 'A post takes at most 10 media files.');
    if (body.status === 'scheduled' && !body.scheduled_at) throw new ApiError(400, 'invalid_request', 'Give scheduled_at (ISO 8601 with a time zone, e.g. 2027-01-15T18:30:00+05:30) to schedule a post.');

    const accounts = await query("SELECT id, platform FROM social_accounts WHERE workspace_id = ? AND id IN (?) AND status <> 'revoked'", [k.workspace_id, body.account_ids]);
    const missing = body.account_ids.filter((id) => !accounts.some((a) => a.id === id));
    if (missing.length) throw new ApiError(404, 'account_not_found', `No connected account with id ${missing.join(', ')} in this workspace. List them with GET /accounts.`);

    const media = [];
    if (body.media_ids.length) {
      const rows = await query('SELECT id, kind FROM media_assets WHERE workspace_id = ? AND id IN (?)', [k.workspace_id, body.media_ids]);
      for (const id of body.media_ids) {
        const m = rows.find((r) => r.id === id);
        if (!m) throw new ApiError(404, 'media_not_found', `No media file with id ${id} in this workspace.`);
        media.push(m);
      }
    }
    for (const [i, url] of body.media_urls.entries()) {
      try { media.push(await importFromUrl(k.workspace_id, k.created_by, url, `api-${Date.now()}-${i + 1}`)); } catch (err) {
        throw new ApiError(400, 'media_import_failed', `Could not import media_urls[${i}]: ${err.message}`);
      }
    }

    const platforms = new Set(accounts.map((a) => a.platform));
    const images = media.every((m) => m.kind === 'image');
    const type = body.type
      || (platforms.has('youtube') ? 'video'
        : platforms.has('linkedin') ? (media.length > 1 && images ? 'carousel' : 'feed')
          : media.length > 1 ? 'carousel' : media[0]?.kind === 'video' ? 'reel' : 'feed');

    const post = await createPost({
      workspaceId: k.workspace_id, userId: k.created_by, source: 'api', logMeta: { apiKey: k.name }, req,
      body: {
        postType: type, caption: body.caption, title: body.title || null, firstComment: body.first_comment || null, options: null,
        mediaIds: media.map((m) => m.id), accountIds: body.account_ids, action: body.status === 'scheduled' ? 'schedule' : 'draft',
        scheduledAt: body.scheduled_at ? new Date(body.scheduled_at).toISOString() : null, timezone: k.timezone, label: 'API', color: null,
      },
    });
    res.status(201).json({ data: postOut(post) });
  }));

  router.get('/media', ah(async (req, res) => {
    const q = input(z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), offset: z.coerce.number().int().min(0).default(0) }), req.query);
    const rows = await query('SELECT id, kind, url, width, height, original_name FROM media_assets WHERE workspace_id = ? ORDER BY id DESC LIMIT ? OFFSET ?', [req.apiKey.workspace_id, q.limit + 1, q.offset]);
    res.json({ data: rows.slice(0, q.limit).map(mediaOut), paging: { limit: q.limit, offset: q.offset, has_more: rows.length > q.limit } });
  }));

  router.post('/media', needWrite, ah(async (req, res) => {
    const body = input(z.object({ url: z.string().url(), name: z.string().max(200).optional() }), req.body);
    let m;
    try { m = await importFromUrl(req.apiKey.workspace_id, req.apiKey.created_by, body.url, body.name); } catch (err) {
      throw new ApiError(400, 'media_import_failed', err.message);
    }
    res.status(201).json({ data: mediaOut(m) });
  }));

  // Totals for published posts in a period, from the numbers last synced from each platform.
  router.get('/analytics/summary', ah(async (req, res) => {
    const q = input(z.object({ days: z.coerce.number().int().min(1).max(365).default(30), account_id: z.coerce.number().int().positive().optional() }), req.query);
    const rows = await query(
      `SELECT a.platform, t.metrics FROM post_targets t
         JOIN posts p ON p.id = t.post_id JOIN social_accounts a ON a.id = t.social_account_id
        WHERE p.workspace_id = ? AND t.status = 'published' AND t.published_at >= NOW(3) - INTERVAL ? DAY ${q.account_id ? 'AND t.social_account_id = ?' : ''}`,
      [req.apiKey.workspace_id, q.days, ...(q.account_id ? [q.account_id] : [])]);
    const blank = () => ({ posts: 0, reach: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0 });
    const totals = blank();
    const byPlatform = {};
    for (const r of rows) {
      const m = (typeof r.metrics === 'string' ? JSON.parse(r.metrics) : r.metrics) || {};
      const add = { posts: 1, reach: m.reach || 0, views: m.views || m.impressions || 0, likes: m.likes || 0, comments: m.comments || 0, shares: m.shares || 0, saves: m.saved || m.saves || 0 };
      byPlatform[r.platform] ||= blank();
      for (const [key, v] of Object.entries(add)) { totals[key] += v; byPlatform[r.platform][key] += v; }
    }
    res.json({ data: { days: q.days, totals, by_platform: byPlatform } });
  }));

  router.use((req, _res, next) => next(new ApiError(404, 'not_found', `No endpoint ${req.method} /api/v1${req.path}. See the API docs.`)));

  // eslint-disable-next-line no-unused-vars
  router.use((err, req, res, _next) => {
    if (err instanceof ApiError) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    if (err instanceof HttpError) {
      const code = { 400: 'invalid_request', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 422: 'validation_failed' }[err.status] || 'error';
      return res.status(err.status).json({ error: { code, message: err.message, details: err.details } });
    }
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } });
    logger.error({ err, path: req.path }, 'Public API error');
    res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong on our side. Please try again.' } });
  });

  return router;
}
