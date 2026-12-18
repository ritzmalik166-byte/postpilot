import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env, adminEmails, isReviewLogin } from '../config/env.js';
import { query, one, transaction } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { ah, parse, badRequest, conflict, unauthorized, clientInfo } from '../utils/http.js';
import { logActivity } from '../services/activity.js';
import { startChallenge, findChallenge, setPhoneAndSend, resend, verifyCode, normalizePhone } from '../services/otp.service.js';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });
const phoneField = z.string().trim().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid 10-digit Indian mobile number' });
  return p ?? '';
});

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
  const u = await one('SELECT email, is_superadmin FROM users WHERE id = ?', [userId]);
  if (u && !u.is_superadmin && adminEmails.has(u.email.toLowerCase())) await query('UPDATE users SET is_superadmin = 1 WHERE id = ?', [userId]);
  res.cookie(env.SESSION_COOKIE_NAME, token, cookieOptions());
}

export function listWorkspaces(userId) {
  return query(
    `SELECT w.id, w.name, w.logo_url, w.timezone, w.plan, w.suspended_at, m.role,
            (SELECT COUNT(*) FROM social_accounts a WHERE a.workspace_id = w.id AND a.status <> 'revoked') AS accounts_count
       FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id
      WHERE m.user_id = ? ORDER BY w.created_at`,
    [userId]
  );
}

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  phone: phoneField,
  password: z.string().min(8, 'Use at least 8 characters').max(200),
  workspaceName: z.string().trim().min(2).max(120).optional(),
  timezone: z.string().max(64).optional(),
});

const USER_FIELDS = 'id, name, email, phone, avatar_url, timezone, is_superadmin, job_title, company, onboarded_at';

/** Step 1 of sign-up: check the details and text a code to the phone. The account is created after the code is verified. */
router.post('/signup', authLimiter, ah(async (req, res) => {
  const body = parse(signupSchema, req.body);
  if (await one('SELECT id FROM users WHERE email = ?', [body.email])) throw conflict('An account with this email already exists');
  if (await one('SELECT id FROM users WHERE phone = ?', [body.phone])) throw conflict('This mobile number is already linked to another account');
  const tz = (body.timezone || 'Asia/Kolkata').replace('Asia/Calcutta', 'Asia/Kolkata');
  const passwordHash = await bcrypt.hash(body.password, 12);
  const challenge = await startChallenge({
    purpose: 'signup', phone: body.phone, req,
    payload: { name: body.name, email: body.email, passwordHash, workspaceName: body.workspaceName || null, timezone: tz },
  });
  res.status(202).json(challenge);
}));

async function completeSignup(ch, req, res) {
  const p = ch.payload;
  if (await one('SELECT id FROM users WHERE email = ? OR phone = ?', [p.email, ch.phone])) throw conflict('An account with this email or mobile number already exists');
  const { userId, workspaceId } = await transaction(async (conn) => {
    const u = await query('INSERT INTO users (name, email, phone, phone_verified_at, password_hash, timezone) VALUES (?, ?, ?, NOW(3), ?, ?)',
      [p.name, p.email, ch.phone, p.passwordHash, p.timezone], conn);
    const w = await query('INSERT INTO workspaces (name, timezone, owner_id) VALUES (?, ?, ?)', [p.workspaceName || `${p.name.split(' ')[0]}'s brand`, p.timezone, u.insertId], conn);
    await query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')", [w.insertId, u.insertId], conn);
    return { userId: u.insertId, workspaceId: w.insertId };
  });
  await startSession(req, res, userId);
  await logActivity({ workspaceId, userId, category: 'auth', action: 'auth.signup', entityType: 'user', entityId: userId, summary: `${p.name} created an account (mobile verified)`, req });
  return userId;
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

/** Step 1 of sign-in: password. Step 2 is always an SMS code (or, for older accounts, adding a mobile number first). */
router.post('/login', authLimiter, ah(async (req, res) => {
  const body = parse(loginSchema, req.body);
  const user = await one('SELECT * FROM users WHERE email = ? AND is_active = 1', [body.email]);
  if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
    await logActivity({ userId: user?.id ?? null, category: 'auth', action: 'auth.login_failed', summary: `Failed sign-in for ${body.email}`, req });
    throw unauthorized('Email or password is incorrect');
  }
  // Meta App Review account: email and password only, no code step (the reviewer cannot receive an SMS).
  if (isReviewLogin(user.email)) {
    await startSession(req, res, user.id);
    const ws = await listWorkspaces(user.id);
    await logActivity({ workspaceId: ws[0]?.id ?? null, userId: user.id, category: 'auth', action: 'auth.login', summary: `${user.name} signed in (App Review account, no code)`, req });
    res.json({ user: await one(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [user.id]), workspaces: ws });
    return;
  }
  const verified = user.phone && user.phone_verified_at;
  const challenge = await startChallenge({ purpose: verified ? 'login' : 'add_phone', userId: user.id, phone: verified ? user.phone : null, req });
  res.status(202).json(challenge);
}));

/** add_phone: a signed-in-by-password user without a verified number gives one. */
router.post('/otp/phone', otpLimiter, ah(async (req, res) => {
  const body = parse(z.object({ challenge: z.string().min(10), phone: phoneField }), req.body);
  const taken = await one('SELECT id FROM users WHERE phone = ?', [body.phone]);
  const ch = await findChallenge(body.challenge);
  if (taken && taken.id !== ch.user_id) throw conflict('This mobile number is already linked to another account');
  res.json(await setPhoneAndSend(body.challenge, body.phone, req));
}));

router.post('/otp/resend', otpLimiter, ah(async (req, res) => {
  const body = parse(z.object({ challenge: z.string().min(10) }), req.body);
  res.json(await resend(body.challenge, req));
}));

router.post('/otp/verify', otpLimiter, ah(async (req, res) => {
  const body = parse(z.object({ challenge: z.string().min(10), code: z.string().trim().regex(/^\d{4,8}$/, 'Enter the code from the SMS') }), req.body);
  // Profile changes (change_phone / change_email) are confirmed under /profile, never here: this route signs a user in.
  if (!['signup', 'login', 'add_phone'].includes((await findChallenge(body.challenge)).purpose)) throw badRequest('Enter this code on your profile page.');
  const ch = await verifyCode(body.challenge, body.code);

  let userId;
  if (ch.purpose === 'signup') {
    userId = await completeSignup(ch, req, res);
  } else {
    const user = await one('SELECT * FROM users WHERE id = ? AND is_active = 1', [ch.user_id]);
    if (!user) throw unauthorized('This account is not active');
    if (ch.purpose === 'add_phone') {
      await query('UPDATE users SET phone = ?, phone_verified_at = NOW(3) WHERE id = ?', [ch.phone, user.id]);
      await logActivity({ userId: user.id, category: 'auth', action: 'auth.phone_verified', entityType: 'user', entityId: user.id, summary: `${user.name} verified mobile number`, req });
    }
    await startSession(req, res, user.id);
    const ws = await listWorkspaces(user.id);
    await logActivity({ workspaceId: ws[0]?.id ?? null, userId: user.id, category: 'auth', action: 'auth.login', summary: `${user.name} signed in (${isReviewLogin(user.email) ? 'review access code' : 'OTP verified'})`, req });
    userId = user.id;
  }
  res.json({ user: await one(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [userId]), workspaces: await listWorkspaces(userId) });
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
