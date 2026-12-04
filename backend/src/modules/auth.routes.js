import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query, one, transaction } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { ah, parse, conflict, unauthorized, clientInfo } from '../utils/http.js';
import { logActivity } from '../services/activity.js';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.COOKIE_SECURE,
  domain: env.COOKIE_DOMAIN || undefined,
  path: '/',
  maxAge: env.SESSION_TTL_DAYS * 86_400_000,
});

async function startSession(req, res, userId) {
  const token = randomToken();
  const { ip, userAgent } = clientInfo(req);
  await query(
    'INSERT INTO sessions (id, user_id, ip, user_agent, expires_at) VALUES (?, ?, ?, ?, NOW(3) + INTERVAL ? DAY)',
    [sha256(token), userId, ip, userAgent, env.SESSION_TTL_DAYS]
  );
  await query('UPDATE users SET last_login_at = NOW(3) WHERE id = ?', [userId]);
  res.cookie(env.SESSION_COOKIE_NAME, token, cookieOptions());
}

export function listWorkspaces(userId) {
  return query(
    `SELECT w.id, w.name, w.timezone, w.plan, m.role,
            (SELECT COUNT(*) FROM social_accounts a WHERE a.workspace_id = w.id AND a.status <> 'revoked') AS accounts_count
       FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id
      WHERE m.user_id = ? ORDER BY w.created_at`,
    [userId]
  );
}

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
  workspaceName: z.string().trim().min(2).max(120).optional(),
  timezone: z.string().max(64).optional(),
});

router.post('/signup', authLimiter, ah(async (req, res) => {
  const body = parse(signupSchema, req.body);
  if (await one('SELECT id FROM users WHERE email = ?', [body.email])) throw conflict('An account with this email already exists');
  const tz = (body.timezone || 'Asia/Kolkata').replace('Asia/Calcutta', 'Asia/Kolkata');
  const hash = await bcrypt.hash(body.password, 12);

  const { userId, workspaceId } = await transaction(async (conn) => {
    const u = await query('INSERT INTO users (name, email, password_hash, timezone) VALUES (?, ?, ?, ?)', [body.name, body.email, hash, tz], conn);
    const w = await query('INSERT INTO workspaces (name, timezone, owner_id) VALUES (?, ?, ?)', [body.workspaceName || `${body.name.split(' ')[0]}'s brand`, tz, u.insertId], conn);
    await query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')", [w.insertId, u.insertId], conn);
    return { userId: u.insertId, workspaceId: w.insertId };
  });

  await startSession(req, res, userId);
  await logActivity({ workspaceId, userId, category: 'auth', action: 'auth.signup', entityType: 'user', entityId: userId, summary: `${body.name} created an account`, req });
  res.status(201).json({ user: await one('SELECT id, name, email, avatar_url, timezone FROM users WHERE id = ?', [userId]), workspaces: await listWorkspaces(userId) });
}));

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

router.post('/login', authLimiter, ah(async (req, res) => {
  const body = parse(loginSchema, req.body);
  const user = await one('SELECT * FROM users WHERE email = ? AND is_active = 1', [body.email]);
  if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
    await logActivity({ userId: user?.id ?? null, category: 'auth', action: 'auth.login_failed', summary: `Failed sign-in for ${body.email}`, req });
    throw unauthorized('Email or password is incorrect');
  }
  await startSession(req, res, user.id);
  const workspaces = await listWorkspaces(user.id);
  await logActivity({ workspaceId: workspaces[0]?.id ?? null, userId: user.id, category: 'auth', action: 'auth.login', summary: `${user.name} signed in`, req });
  res.json({ user: { id: user.id, name: user.name, email: user.email, avatar_url: user.avatar_url, timezone: user.timezone }, workspaces });
}));

router.post('/logout', requireAuth, ah(async (req, res) => {
  await query('DELETE FROM sessions WHERE id = ?', [req.sessionId]);
  await logActivity({ userId: req.user.id, category: 'auth', action: 'auth.logout', summary: `${req.user.name} signed out`, req });
  res.clearCookie(env.SESSION_COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
}));

router.get('/me', requireAuth, ah(async (req, res) => {
  res.json({ user: req.user, workspaces: await listWorkspaces(req.user.id) });
}));

export default router;
