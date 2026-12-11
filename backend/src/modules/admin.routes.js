import { Router } from 'express';
import { z } from 'zod';
import { env, instagramConfigured, googleConfigured, smsConfigured, adminEmails } from '../config/env.js';
import bcrypt from 'bcryptjs';
import { query, one, pingDb, transaction } from '../config/db.js';
import { ah, parse, badRequest, notFound, conflict } from '../utils/http.js';
import { logActivity } from '../services/activity.js';
import { maskPhone, normalizePhone } from '../services/otp.service.js';

/** Platform admin panel (/admin). Mounted behind requireAuth + requireSuperadmin. Sees every workspace. */
const router = Router();

const page = (q) => {
  const p = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 25));
  return { page: p, limit, offset: (p - 1) * limit };
};
const like = (s) => `%${String(s).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const audit = (req, action, entityType, entityId, summary, meta, workspaceId = null) =>
  logActivity({ workspaceId, userId: req.user.id, category: 'admin', action, entityType, entityId, summary, meta, req });

// ---- Overview ----------------------------------------------------------------

router.get('/stats', ah(async (_req, res) => {
  const [totals] = await query(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE is_active = 1) AS active_users,
      (SELECT COUNT(*) FROM users WHERE phone_verified_at IS NOT NULL) AS verified_users,
      (SELECT COUNT(*) FROM users WHERE created_at > NOW(3) - INTERVAL 7 DAY) AS new_users_7d,
      (SELECT COUNT(*) FROM workspaces) AS workspaces,
      (SELECT COUNT(*) FROM workspaces WHERE suspended_at IS NOT NULL) AS suspended_workspaces,
      (SELECT COUNT(*) FROM social_accounts WHERE status <> 'revoked') AS accounts,
      (SELECT COUNT(*) FROM social_accounts WHERE status IN ('expired','error')) AS accounts_attention,
      (SELECT COUNT(*) FROM posts WHERE status = 'scheduled') AS scheduled_posts,
      (SELECT COUNT(*) FROM post_targets WHERE status = 'published' AND published_at > NOW(3) - INTERVAL 7 DAY) AS published_7d,
      (SELECT COUNT(*) FROM post_targets WHERE status = 'failed' AND updated_at > NOW(3) - INTERVAL 7 DAY) AS failed_7d,
      (SELECT COUNT(*) FROM sessions WHERE expires_at > NOW(3)) AS live_sessions,
      (SELECT COUNT(*) FROM sms_logs WHERE created_at > NOW(3) - INTERVAL 1 DAY) AS sms_24h,
      (SELECT COUNT(*) FROM sms_logs WHERE ok = 0 AND created_at > NOW(3) - INTERVAL 1 DAY) AS sms_failed_24h`);
  const byPlatform = await query("SELECT platform, status, COUNT(*) AS n FROM social_accounts WHERE status <> 'revoked' GROUP BY platform, status");
  const postsByStatus = await query('SELECT status, COUNT(*) AS n FROM posts GROUP BY status');
  const plans = await query('SELECT plan, COUNT(*) AS n FROM workspaces GROUP BY plan');
  const daily = await query(`
    SELECT d.day,
      (SELECT COUNT(*) FROM users u WHERE DATE(u.created_at) = d.day) AS signups,
      (SELECT COUNT(*) FROM post_targets t WHERE t.status = 'published' AND DATE(t.published_at) = d.day) AS published,
      (SELECT COUNT(*) FROM post_targets t WHERE t.status = 'failed' AND DATE(t.updated_at) = d.day) AS failed
    FROM (SELECT CURDATE() - INTERVAL n DAY AS day FROM
           (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7
            UNION SELECT 8 UNION SELECT 9 UNION SELECT 10 UNION SELECT 11 UNION SELECT 12 UNION SELECT 13) x) d
    ORDER BY d.day`);
  res.json({ totals, byPlatform, postsByStatus, plans, daily });
}));

router.get('/system', ah(async (_req, res) => {
  let dbMs = null;
  try { dbMs = await pingDb(); } catch { /* reported as null */ }
  const [migrations] = await query('SELECT COUNT(*) AS n, MAX(name) AS latest FROM schema_migrations');
  const sms = await query('SELECT ok, response, created_at FROM sms_logs ORDER BY id DESC LIMIT 1');
  res.json({
    nodeEnv: env.NODE_ENV,
    dbMs,
    migrations,
    scheduler: env.REDIS_URL ? 'BullMQ (Redis) + sweep' : `In-process sweep every ${env.SCHEDULER_SWEEP_SECONDS}s`,
    integrations: {
      instagram: instagramConfigured ? 'configured' : 'not configured',
      instagramSimulator: env.INSTAGRAM_SIMULATOR,
      google: googleConfigured ? 'configured' : 'not configured',
      youtubeSimulator: env.YOUTUBE_SIMULATOR,
      sms: smsConfigured ? `configured (sender ${env.SMS_SENDER_ID})` : env.OTP_DEV_LOG ? 'dev log only' : 'not configured',
    },
    lastSms: sms[0] || null,
    adminEmails: [...adminEmails],
    publicMediaUrl: env.PUBLIC_MEDIA_URL,
    publicApiUrl: env.PUBLIC_API_URL,
  });
}));

// ---- Users -------------------------------------------------------------------

router.get('/users', ah(async (req, res) => {
  const { page: p, limit, offset } = page(req.query);
  const where = []; const params = [];
  if (req.query.q) { where.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)'); params.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  if (req.query.status === 'active') where.push('u.is_active = 1');
  if (req.query.status === 'blocked') where.push('u.is_active = 0');
  if (req.query.status === 'admin') where.push('u.is_superadmin = 1');
  if (req.query.status === 'unverified') where.push('u.phone_verified_at IS NULL');
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM users u ${w}`, params);
  const users = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.phone_verified_at, u.is_active, u.is_superadmin, u.last_login_at, u.created_at,
        (SELECT COUNT(*) FROM workspace_members m WHERE m.user_id = u.id) AS workspaces,
        (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > NOW(3)) AS sessions
       FROM users u ${w} ORDER BY u.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json({ users, total, page: p, limit });
}));

/** Create a login from the panel: a regular user (with their own brand) or a platform admin. */
router.post('/users', ah(async (req, res) => {
  const body = parse(z.object({
    name: z.string().trim().min(2, 'Enter a name').max(120),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    password: z.string().min(8, 'Use at least 8 characters').max(200),
    phone: z.string().trim().optional().transform((v, ctx) => {
      if (!v) return null;
      const p = normalizePhone(v);
      if (!p) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid 10-digit Indian mobile number' });
      return p;
    }),
    role: z.enum(['user', 'admin']),
    workspaceName: z.string().trim().max(120).optional(),
  }), req.body);
  if (await one('SELECT id FROM users WHERE email = ?', [body.email])) throw conflict('An account with this email already exists');
  if (body.phone && await one('SELECT id FROM users WHERE phone = ?', [body.phone])) throw conflict('This mobile number is already linked to another account');

  const hash = await bcrypt.hash(body.password, 12);
  const isAdmin = body.role === 'admin';
  const userId = await transaction(async (conn) => {
    // Phone is stored unverified: the user confirms it by SMS at their first sign-in.
    const u = await query(
      'INSERT INTO users (name, email, phone, password_hash, timezone, is_superadmin, onboarded_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [body.name, body.email, body.phone, hash, 'Asia/Kolkata', isAdmin ? 1 : 0, isAdmin ? new Date() : null], conn);
    if (!isAdmin || body.workspaceName) {
      const w = await query('INSERT INTO workspaces (name, timezone, owner_id) VALUES (?, ?, ?)',
        [body.workspaceName || `${body.name.split(' ')[0]}'s brand`, 'Asia/Kolkata', u.insertId], conn);
      await query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')", [w.insertId, u.insertId], conn);
    }
    return u.insertId;
  });
  await audit(req, 'admin.user_created', 'user', userId, `${req.user.name} created ${isAdmin ? 'admin' : 'user'} ${body.email}`, { role: body.role });
  res.status(201).json({ id: userId });
}));

router.get('/users/:id', ah(async (req, res) => {
  const user = await one(
    `SELECT id, name, email, phone, phone_verified_at, timezone, is_active, is_superadmin, last_login_at, created_at FROM users WHERE id = ?`, [req.params.id]);
  if (!user) throw notFound('User not found');
  const workspaces = await query(
    `SELECT w.id, w.name, w.plan, w.suspended_at, m.role FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id WHERE m.user_id = ? ORDER BY w.name`, [user.id]);
  const sessions = await query('SELECT ip, user_agent, created_at, expires_at FROM sessions WHERE user_id = ? AND expires_at > NOW(3) ORDER BY created_at DESC', [user.id]);
  const activity = await query('SELECT id, category, action, summary, ip, created_at FROM activity_logs WHERE user_id = ? ORDER BY id DESC LIMIT 30', [user.id]);
  res.json({ user, workspaces, sessions, activity });
}));

router.patch('/users/:id', ah(async (req, res) => {
  const body = parse(z.object({
    is_active: z.boolean().optional(),
    is_superadmin: z.boolean().optional(),
    name: z.string().trim().min(2).max(120).optional(),
    resetPhone: z.boolean().optional(),
  }), req.body);
  const user = await one('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!user) throw notFound('User not found');
  if (user.id === req.user.id && (body.is_active === false || body.is_superadmin === false)) throw badRequest('You cannot block yourself or remove your own admin role.');
  if (body.is_superadmin === false && adminEmails.has(user.email.toLowerCase())) throw badRequest('This email is listed in ADMIN_EMAILS. Remove it there first.');

  const sets = []; const vals = [];
  if (body.is_active !== undefined) { sets.push('is_active = ?'); vals.push(body.is_active ? 1 : 0); }
  if (body.is_superadmin !== undefined) { sets.push('is_superadmin = ?'); vals.push(body.is_superadmin ? 1 : 0); }
  if (body.name) { sets.push('name = ?'); vals.push(body.name); }
  // Clearing the number makes the user add and verify a new one at the next sign-in.
  if (body.resetPhone) sets.push('phone = NULL, phone_verified_at = NULL');
  if (!sets.length) throw badRequest('Nothing to change');
  await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, user.id]);
  if (body.is_active === false || body.resetPhone) await query('DELETE FROM sessions WHERE user_id = ?', [user.id]);

  const what = [
    body.is_active !== undefined && (body.is_active ? 'unblocked' : 'blocked'),
    body.is_superadmin !== undefined && (body.is_superadmin ? 'made admin' : 'removed admin'),
    body.name && 'renamed',
    body.resetPhone && 'reset mobile number',
  ].filter(Boolean).join(', ');
  await audit(req, 'admin.user_updated', 'user', user.id, `${req.user.name} ${what}: ${user.email}`, body);
  res.json({ ok: true });
}));

router.post('/users/:id/logout', ah(async (req, res) => {
  const user = await one('SELECT id, email FROM users WHERE id = ?', [req.params.id]);
  if (!user) throw notFound('User not found');
  const r = await query('DELETE FROM sessions WHERE user_id = ?', [user.id]);
  await audit(req, 'admin.user_signed_out', 'user', user.id, `${req.user.name} signed out ${user.email} everywhere (${r.affectedRows} session${r.affectedRows === 1 ? '' : 's'})`);
  res.json({ ok: true, ended: r.affectedRows });
}));

// ---- Workspaces --------------------------------------------------------------

router.get('/workspaces', ah(async (req, res) => {
  const { page: p, limit, offset } = page(req.query);
  const where = []; const params = [];
  if (req.query.q) { where.push('(w.name LIKE ? OR o.email LIKE ?)'); params.push(like(req.query.q), like(req.query.q)); }
  if (req.query.plan) { where.push('w.plan = ?'); params.push(req.query.plan); }
  if (req.query.status === 'suspended') where.push('w.suspended_at IS NOT NULL');
  if (req.query.status === 'active') where.push('w.suspended_at IS NULL');
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM workspaces w JOIN users o ON o.id = w.owner_id ${w}`, params);
  const workspaces = await query(
    `SELECT w.id, w.name, w.plan, w.timezone, w.suspended_at, w.created_at, o.id AS owner_id, o.name AS owner_name, o.email AS owner_email,
        (SELECT COUNT(*) FROM workspace_members m WHERE m.workspace_id = w.id) AS members,
        (SELECT COUNT(*) FROM social_accounts a WHERE a.workspace_id = w.id AND a.status <> 'revoked') AS accounts,
        (SELECT COUNT(*) FROM posts p WHERE p.workspace_id = w.id) AS posts,
        (SELECT COUNT(*) FROM posts p WHERE p.workspace_id = w.id AND p.status = 'scheduled') AS scheduled
       FROM workspaces w JOIN users o ON o.id = w.owner_id ${w} ORDER BY w.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json({ workspaces, total, page: p, limit });
}));

router.get('/workspaces/:id', ah(async (req, res) => {
  const workspace = await one(
    `SELECT w.*, o.name AS owner_name, o.email AS owner_email FROM workspaces w JOIN users o ON o.id = w.owner_id WHERE w.id = ?`, [req.params.id]);
  if (!workspace) throw notFound('Workspace not found');
  const members = await query(
    `SELECT u.id, u.name, u.email, u.is_active, m.role, m.created_at FROM workspace_members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY FIELD(m.role,'owner','admin','editor','viewer'), u.name`, [workspace.id]);
  const accounts = await query(
    `SELECT id, platform, username, display_name, avatar_url, status, status_message, is_simulated, followers_count, token_expires_at, last_synced_at
       FROM social_accounts WHERE workspace_id = ? AND status <> 'revoked' ORDER BY platform, username`, [workspace.id]);
  const posts = await query(
    `SELECT id, status, post_type, title, LEFT(caption, 120) AS caption, scheduled_at, published_at, source FROM posts WHERE workspace_id = ? ORDER BY id DESC LIMIT 20`, [workspace.id]);
  res.json({ workspace, members, accounts, posts });
}));

router.patch('/workspaces/:id', ah(async (req, res) => {
  const body = parse(z.object({
    plan: z.enum(['free', 'starter', 'pro', 'agency', 'enterprise']).optional(),
    suspended: z.boolean().optional(),
    name: z.string().trim().min(2).max(120).optional(),
  }), req.body);
  const ws = await one('SELECT * FROM workspaces WHERE id = ?', [req.params.id]);
  if (!ws) throw notFound('Workspace not found');
  const sets = []; const vals = [];
  if (body.plan) { sets.push('plan = ?', 'plan_until = NULL'); vals.push(body.plan); } // set by hand: no end date
  if (body.name) { sets.push('name = ?'); vals.push(body.name); }
  if (body.suspended !== undefined) sets.push(body.suspended ? 'suspended_at = COALESCE(suspended_at, NOW(3))' : 'suspended_at = NULL');
  if (!sets.length) throw badRequest('Nothing to change');
  await query(`UPDATE workspaces SET ${sets.join(', ')} WHERE id = ?`, [...vals, ws.id]);
  const what = [body.plan && `plan → ${body.plan}`, body.name && `renamed to ${body.name}`, body.suspended !== undefined && (body.suspended ? 'suspended' : 'reactivated')].filter(Boolean).join(', ');
  await audit(req, 'admin.workspace_updated', 'workspace', ws.id, `${req.user.name} updated workspace "${ws.name}": ${what}`, body, ws.id);
  res.json({ ok: true });
}));

// ---- Social accounts ---------------------------------------------------------

router.get('/accounts', ah(async (req, res) => {
  const { page: p, limit, offset } = page(req.query);
  const where = ["a.status <> 'revoked'"]; const params = [];
  if (req.query.q) { where.push('(a.username LIKE ? OR a.display_name LIKE ? OR w.name LIKE ?)'); params.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  if (req.query.platform) { where.push('a.platform = ?'); params.push(req.query.platform); }
  if (req.query.status) { where.push('a.status = ?'); params.push(req.query.status); }
  const w = `WHERE ${where.join(' AND ')}`;
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM social_accounts a JOIN workspaces w ON w.id = a.workspace_id ${w}`, params);
  const accounts = await query(
    `SELECT a.id, a.platform, a.username, a.display_name, a.avatar_url, a.account_type, a.status, a.status_message, a.is_simulated,
        a.followers_count, a.token_expires_at, a.last_synced_at, a.created_at, w.id AS workspace_id, w.name AS workspace_name
       FROM social_accounts a JOIN workspaces w ON w.id = a.workspace_id ${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json({ accounts, total, page: p, limit });
}));

// ---- Publishing --------------------------------------------------------------

router.get('/publishing', ah(async (req, res) => {
  const { page: p, limit, offset } = page(req.query);
  const status = ['failed', 'retrying', 'published', 'pending', 'publishing'].includes(req.query.status) ? req.query.status : 'failed';
  const [{ total }] = await query('SELECT COUNT(*) AS total FROM post_targets WHERE status = ?', [status]);
  const targets = await query(
    `SELECT t.id, t.post_id, t.status, t.attempts, t.last_error, t.permalink, t.published_at, t.updated_at, t.next_attempt_at,
        p.post_type, p.title, LEFT(p.caption, 100) AS caption, p.scheduled_at, p.source,
        a.platform, a.username, w.id AS workspace_id, w.name AS workspace_name
       FROM post_targets t JOIN posts p ON p.id = t.post_id JOIN social_accounts a ON a.id = t.social_account_id JOIN workspaces w ON w.id = p.workspace_id
      WHERE t.status = ? ORDER BY t.updated_at DESC LIMIT ? OFFSET ?`, [status, limit, offset]);
  res.json({ targets, total, page: p, limit });
}));

/** Put a failed target back in the retry queue (the scheduler picks it up within one sweep). */
router.post('/publishing/:id/retry', ah(async (req, res) => {
  const t = await one(
    `SELECT t.id, t.post_id, p.workspace_id FROM post_targets t JOIN posts p ON p.id = t.post_id WHERE t.id = ? AND t.status = 'failed'`, [req.params.id]);
  if (!t) throw notFound('Only failed publishes can be retried');
  await query(`UPDATE post_targets SET status = 'retrying', next_attempt_at = NOW(3), attempts = 0 WHERE id = ?`, [t.id]);
  await query(`UPDATE posts SET status = 'publishing' WHERE id = ? AND status IN ('failed','partially_published')`, [t.post_id]);
  await audit(req, 'admin.publish_retry', 'post', t.post_id, `${req.user.name} retried publish target #${t.id}`, null, t.workspace_id);
  res.json({ ok: true });
}));

// ---- Logs --------------------------------------------------------------------

router.get('/activity', ah(async (req, res) => {
  const { page: p, limit, offset } = page(req.query);
  const where = []; const params = [];
  if (req.query.q) { where.push('(l.summary LIKE ? OR l.action LIKE ?)'); params.push(like(req.query.q), like(req.query.q)); }
  if (req.query.category) { where.push('l.category = ?'); params.push(req.query.category); }
  if (req.query.workspaceId) { where.push('l.workspace_id = ?'); params.push(req.query.workspaceId); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM activity_logs l ${w}`, params);
  const logs = await query(
    `SELECT l.id, l.category, l.action, l.summary, l.ip, l.created_at, l.workspace_id, w.name AS workspace_name, u.name AS user_name, u.email AS user_email
       FROM activity_logs l LEFT JOIN workspaces w ON w.id = l.workspace_id LEFT JOIN users u ON u.id = l.user_id
       ${w} ORDER BY l.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json({ logs, total, page: p, limit });
}));

router.get('/sms', ah(async (req, res) => {
  const { page: p, limit, offset } = page(req.query);
  const where = []; const params = [];
  if (req.query.result === 'ok') where.push('ok = 1');
  if (req.query.result === 'failed') where.push('ok = 0');
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM sms_logs ${w}`, params);
  const rows = await query(`SELECT id, phone, purpose, ok, response, created_at FROM sms_logs ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
  res.json({ sms: rows.map((r) => ({ ...r, phone: maskPhone(r.phone) })), total, page: p, limit });
}));

export default router;
