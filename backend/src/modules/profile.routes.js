import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query, one } from '../config/db.js';
import { randomToken } from '../utils/crypto.js';
import { ah, parse, badRequest, conflict } from '../utils/http.js';
import { startChallenge, findChallenge, verifyCode, normalizePhone } from '../services/otp.service.js';
import { logActivity } from '../services/activity.js';
import { storageRoot } from '../services/media.service.js';

/** The signed-in user's own profile: set up after sign-up, editable later under My profile. Mounted behind requireAuth. */
const router = Router();

export const PROFILE_FIELDS = 'id, name, email, phone, phone_verified_at, avatar_url, timezone, job_title, company, use_case, team_size, onboarded_at, is_superadmin, created_at';
const getProfile = (id) => one(`SELECT ${PROFILE_FIELDS} FROM users WHERE id = ?`, [id]);

const avatarUpload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(file.mimetype)
    ? cb(null, true) : cb(badRequest('Use a JPG, PNG or WEBP image'))),
});

const avatarDir = path.join(storageRoot, 'avatars');
const avatarUrl = (name) => `${env.PUBLIC_MEDIA_URL.replace(/\/$/, '')}/avatars/${name}`;

async function removeOldAvatar(url) {
  const prefix = avatarUrl('');
  if (url?.startsWith(prefix)) await fs.unlink(path.join(avatarDir, path.basename(url))).catch(() => {});
}

router.get('/', ah(async (req, res) => {
  res.json({ profile: await getProfile(req.user.id) });
}));

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(120).optional(),
  job_title: z.string().trim().max(120).nullable().optional(),
  company: z.string().trim().max(160).nullable().optional(),
  use_case: z.enum(['agency', 'brand', 'creator', 'freelancer', 'other']).nullable().optional(),
  team_size: z.enum(['1', '2-5', '6-20', '21-50', '50+']).nullable().optional(),
  timezone: z.string().max(64).refine((tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } }, 'Unknown time zone').optional(),
  completeSetup: z.boolean().optional(),
});

router.patch('/', ah(async (req, res) => {
  const body = parse(profileSchema, req.body);
  const sets = []; const vals = [];
  for (const k of ['name', 'job_title', 'company', 'use_case', 'team_size', 'timezone']) {
    if (body[k] !== undefined) { sets.push(`${k} = ?`); vals.push(body[k] === '' ? null : body[k]); }
  }
  if (body.completeSetup) sets.push('onboarded_at = COALESCE(onboarded_at, NOW(3))');
  if (!sets.length) throw badRequest('Nothing to change');
  await query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, req.user.id]);
  await logActivity({ userId: req.user.id, category: 'auth', action: body.completeSetup ? 'profile.setup_completed' : 'profile.updated', entityType: 'user', entityId: req.user.id, summary: `${body.name || req.user.name} ${body.completeSetup ? 'completed profile setup' : 'updated their profile'}`, req });
  res.json({ profile: await getProfile(req.user.id) });
}));

/** Square 256px WEBP, stored under {STORAGE_DIR}/avatars and served from /media/avatars. */
router.post('/avatar', avatarUpload.single('avatar'), ah(async (req, res) => {
  if (!req.file) throw badRequest('Choose an image');
  await fs.mkdir(avatarDir, { recursive: true });
  const name = `${req.user.id}-${randomToken(8)}.webp`;
  try {
    await sharp(req.file.path).rotate().resize(256, 256, { fit: 'cover' }).webp({ quality: 86 }).toFile(path.join(avatarDir, name));
  } catch {
    throw badRequest('That image could not be read. Try a JPG or PNG.');
  } finally {
    await fs.unlink(req.file.path).catch(() => {});
  }
  const old = await one('SELECT avatar_url FROM users WHERE id = ?', [req.user.id]);
  await query('UPDATE users SET avatar_url = ? WHERE id = ?', [avatarUrl(name), req.user.id]);
  await removeOldAvatar(old?.avatar_url);
  res.json({ profile: await getProfile(req.user.id) });
}));

router.delete('/avatar', ah(async (req, res) => {
  const old = await one('SELECT avatar_url FROM users WHERE id = ?', [req.user.id]);
  await query('UPDATE users SET avatar_url = NULL WHERE id = ?', [req.user.id]);
  await removeOldAvatar(old?.avatar_url);
  res.json({ profile: await getProfile(req.user.id) });
}));

/** Change password; every other session is signed out. */
router.post('/password', ah(async (req, res) => {
  const body = parse(z.object({
    current: z.string().min(1, 'Enter your current password'),
    next: z.string().min(8, 'Use at least 8 characters').max(200),
  }), req.body);
  const u = await one('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(body.current, u.password_hash))) throw badRequest('Current password is incorrect');
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(body.next, 12), req.user.id]);
  const r = await query('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [req.user.id, req.sessionId]);
  await logActivity({ userId: req.user.id, category: 'auth', action: 'auth.password_changed', entityType: 'user', entityId: req.user.id, summary: `${req.user.name} changed their password`, req });
  res.json({ ok: true, signedOut: r.affectedRows });
}));

/* ── Change mobile number / email: current password, then an SMS code ────────────────────────── */

const codeBody = z.object({ challenge: z.string().min(10), code: z.string().trim().regex(/^\d{4,8}$/, 'Enter the code from the SMS') });

async function assertPassword(userId, password) {
  const u = await one('SELECT password_hash FROM users WHERE id = ?', [userId]);
  if (!(await bcrypt.compare(password, u.password_hash))) throw badRequest('Current password is incorrect');
}

/** Check the code of a profile-change challenge that belongs to this user. */
async function confirmChange(req, purpose) {
  const body = parse(codeBody, req.body);
  const ch = await findChallenge(body.challenge);
  if (ch.purpose !== purpose || ch.user_id !== req.user.id) throw badRequest('Your verification session expired. Please start again.');
  return verifyCode(body.challenge, body.code);
}

/** New mobile number: the code is texted to the new number, which proves the user holds it. */
router.post('/phone/request', ah(async (req, res) => {
  const body = parse(z.object({ phone: z.string().trim(), currentPassword: z.string().min(1, 'Enter your current password') }), req.body);
  const phone = normalizePhone(body.phone);
  if (!phone) throw badRequest('Enter a valid 10-digit Indian mobile number');
  await assertPassword(req.user.id, body.currentPassword);
  if (phone === req.user.phone) throw badRequest('That is already your mobile number');
  if (await one('SELECT id FROM users WHERE phone = ? AND id <> ?', [phone, req.user.id])) throw conflict('This mobile number is already linked to another account');
  res.json(await startChallenge({ purpose: 'change_phone', userId: req.user.id, phone, req }));
}));

router.post('/phone/verify', ah(async (req, res) => {
  const ch = await confirmChange(req, 'change_phone');
  if (await one('SELECT id FROM users WHERE phone = ? AND id <> ?', [ch.phone, req.user.id])) throw conflict('This mobile number is already linked to another account');
  await query('UPDATE users SET phone = ?, phone_verified_at = NOW(3) WHERE id = ?', [ch.phone, req.user.id]);
  await logActivity({ userId: req.user.id, category: 'auth', action: 'profile.phone_changed', entityType: 'user', entityId: req.user.id, summary: `${req.user.name} changed their mobile number`, req });
  res.json({ profile: await getProfile(req.user.id) });
}));

/** New email: PostPilot sends no email, so the change is confirmed with a code texted to the verified mobile number. */
router.post('/email/request', ah(async (req, res) => {
  const body = parse(z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address').max(190), currentPassword: z.string().min(1, 'Enter your current password') }), req.body);
  await assertPassword(req.user.id, body.currentPassword);
  const me = await getProfile(req.user.id);
  if (body.email === String(me.email).toLowerCase()) throw badRequest('That is already your email address');
  if (!me.phone || !me.phone_verified_at) throw badRequest('Verify a mobile number first: the confirmation code is sent to it.');
  if (await one('SELECT id FROM users WHERE email = ? AND id <> ?', [body.email, req.user.id])) throw conflict('This email is already linked to another account');
  res.json(await startChallenge({ purpose: 'change_email', userId: req.user.id, phone: me.phone, payload: { email: body.email }, req }));
}));

router.post('/email/verify', ah(async (req, res) => {
  const ch = await confirmChange(req, 'change_email');
  const email = ch.payload?.email;
  if (!email) throw badRequest('Your verification session expired. Please start again.');
  if (await one('SELECT id FROM users WHERE email = ? AND id <> ?', [email, req.user.id])) throw conflict('This email is already linked to another account');
  await query('UPDATE users SET email = ? WHERE id = ?', [email, req.user.id]);
  await logActivity({ userId: req.user.id, category: 'auth', action: 'profile.email_changed', entityType: 'user', entityId: req.user.id, summary: `${req.user.name} changed their email address`, req });
  res.json({ profile: await getProfile(req.user.id) });
}));

export default router;
