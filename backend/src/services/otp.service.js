import crypto from 'node:crypto';
import { env, isProd, smsConfigured } from '../config/env.js';
import { query, one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { badRequest, HttpError } from '../utils/http.js';

export const OTP_LENGTH = 6;
export const RESEND_SECONDS = 45;
const CODE_TTL_MIN = 10;
const FLOW_TTL_MIN = 30;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_CHALLENGE = 5;
const MAX_SENDS_PER_PHONE_PER_HOUR = 6;
const MAX_SENDS_PER_IP_PER_HOUR = 20;

const tooMany = (msg) => new HttpError(429, msg);

/** Indian mobile number as 10 digits (accepts +91, 91, 0 prefixes and spaces). Returns null if invalid. */
export function normalizePhone(input) {
  let d = String(input || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export const maskPhone = (p) => (p ? `+91 ••••• •${p.slice(-4)}` : null);

function secret() {
  if (env.OTP_SECRET && env.OTP_SECRET.length >= 16) return env.OTP_SECRET;
  if (isProd) throw new Error('OTP_SECRET is not configured');
  return env.APP_ENCRYPTION_KEY; // development fallback
}

const codeHash = (challengeId, code) => crypto.createHmac('sha256', secret()).update(`${challengeId}:${code}`).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Send through the same SMS gateway as the RMW website. */
async function sendSms(phone, code) {
  if (!smsConfigured) {
    if (env.OTP_DEV_LOG && !isProd) {
      logger.warn({ phone: maskPhone(phone), otp: code }, 'OTP_DEV_LOG: SMS gateway not configured, OTP printed here instead');
      return 'dev-log';
    }
    throw new HttpError(503, 'SMS verification is not set up on this server yet. Add SMS_API_URL, SMS_API_KEY and SMS_SENDER_ID to the API .env.');
  }
  const params = new URLSearchParams({
    apikey: env.SMS_API_KEY,
    senderid: env.SMS_SENDER_ID,
    number: phone,
    message: env.SMS_OTP_TEMPLATE.replace(/\{otp\}|\{#\w+#\}/gi, code),
  });
  if (env.SMS_TEMPLATE_ID) params.set('templateid', env.SMS_TEMPLATE_ID);

  let res; let text = '';
  try {
    res = await fetch(`${env.SMS_API_URL}?${params}`, { signal: AbortSignal.timeout(12_000) });
    text = await res.text();
  } catch (err) {
    logger.error({ err: err.message }, 'SMS gateway unreachable');
    throw new HttpError(502, 'Could not send the SMS right now. Please try again in a minute.');
  }
  let status = '';
  try { status = String(JSON.parse(text).status ?? '').toLowerCase(); } catch { status = res.ok ? 'unknown' : 'false'; }
  if (!res.ok || status === 'false' || status === 'error') {
    logger.error({ httpStatus: res.status, body: text.slice(0, 200) }, 'SMS gateway rejected the request');
    const e = new HttpError(502, 'The SMS could not be sent. Check the number and try again.');
    e.gatewayResponse = text.slice(0, 300);
    throw e;
  }
  return text.slice(0, 300);
}

async function checkRateLimits(phone, ip) {
  const r = await one(
    `SELECT
       (SELECT COUNT(*) FROM sms_logs WHERE phone = ? AND created_at > NOW(3) - INTERVAL 1 HOUR) AS phone_hour,
       (SELECT COUNT(*) FROM otp_challenges WHERE ip = ? AND last_sent_at > NOW(3) - INTERVAL 1 HOUR) AS ip_hour`,
    [phone, ip]
  );
  if (r.phone_hour >= MAX_SENDS_PER_PHONE_PER_HOUR || r.ip_hour >= MAX_SENDS_PER_IP_PER_HOUR) {
    throw tooMany('Too many verification codes requested. Please try again in an hour.');
  }
}

/** Generate a fresh code for the challenge and send it. */
async function deliver(ch, ip) {
  if (ch.last_sent_at) {
    const wait = RESEND_SECONDS - Math.floor((Date.now() - new Date(ch.last_sent_at).getTime()) / 1000);
    if (wait > 0) throw tooMany(`Please wait ${wait}s before requesting another code.`);
  }
  if (ch.sends >= MAX_SENDS_PER_CHALLENGE) throw tooMany('Too many codes sent. Please start again.');
  await checkRateLimits(ch.phone, ip);

  const code = String(crypto.randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
  let ok = false; let response = null;
  try {
    response = await sendSms(ch.phone, code);
    ok = true;
  } catch (err) {
    response = err.gatewayResponse || err.message;
    throw err;
  } finally {
    await query('INSERT INTO sms_logs (challenge_id, phone, purpose, ok, response) VALUES (?, ?, ?, ?, ?)',
      [ch.id, ch.phone, ch.purpose, ok ? 1 : 0, String(response ?? '').slice(0, 300)]).catch(() => {});
  }
  await query(
    `UPDATE otp_challenges SET code_hash = ?, sends = sends + 1, attempts = 0, last_sent_at = NOW(3),
        code_expires_at = NOW(3) + INTERVAL ? MINUTE WHERE id = ?`,
    [codeHash(ch.id, code), CODE_TTL_MIN, ch.id]
  );
}

const REVIEW_PHONE = 'review';
const isFixed = (ch) => ch.phone === REVIEW_PHONE;

const publicView = (ch, token) => (isFixed(ch) ? {
  otpRequired: true, challenge: token, purpose: ch.purpose, phone: null, needsPhone: false, fixedCode: true,
  resendIn: 0, length: OTP_LENGTH,
} : {
  otpRequired: true,
  challenge: token,
  purpose: ch.purpose,
  phone: maskPhone(ch.phone),
  needsPhone: !ch.phone,
  resendIn: RESEND_SECONDS,
  length: OTP_LENGTH,
});

/**
 * Sign-in for the App Review account: no SMS is sent, the fixed code from the server settings is the code.
 * Wrong attempts are limited the same way as SMS codes.
 */
export async function startFixedChallenge({ userId, code, req }) {
  const token = randomToken(32);
  const r = await query(
    `INSERT INTO otp_challenges (token_hash, purpose, user_id, phone, expires_at, ip, sends, last_sent_at, code_expires_at)
     VALUES (?, 'login', ?, ?, NOW(3) + INTERVAL ? MINUTE, ?, 1, NOW(3), NOW(3) + INTERVAL ? MINUTE)`,
    [sha256(token), userId, REVIEW_PHONE, FLOW_TTL_MIN, req.ip || null, FLOW_TTL_MIN]
  );
  await query('UPDATE otp_challenges SET code_hash = ? WHERE id = ?', [codeHash(r.insertId, code), r.insertId]);
  return publicView({ purpose: 'login', phone: REVIEW_PHONE }, token);
}

/**
 * Start an OTP flow. For 'add_phone' pass no phone: the code is sent once the user gives a number.
 * Returns what the browser needs (the challenge token is shown once; only its hash is stored).
 */
export async function startChallenge({ purpose, userId = null, phone = null, payload = null, req }) {
  const token = randomToken(32);
  const r = await query(
    `INSERT INTO otp_challenges (token_hash, purpose, user_id, phone, payload, expires_at, ip)
     VALUES (?, ?, ?, ?, ?, NOW(3) + INTERVAL ? MINUTE, ?)`,
    [sha256(token), purpose, userId, phone, payload ? JSON.stringify(payload) : null, FLOW_TTL_MIN, req.ip || null]
  );
  const ch = await one('SELECT * FROM otp_challenges WHERE id = ?', [r.insertId]);
  if (phone) await deliver(ch, req.ip || null);
  return publicView(ch, token);
}

export async function findChallenge(token) {
  if (!token || typeof token !== 'string') throw badRequest('Your verification session expired. Please start again.');
  const ch = await one('SELECT * FROM otp_challenges WHERE token_hash = ? AND verified_at IS NULL AND expires_at > NOW(3)', [sha256(token)]);
  if (!ch) throw badRequest('Your verification session expired. Please start again.');
  if (typeof ch.payload === 'string') ch.payload = JSON.parse(ch.payload);
  return ch;
}

/** add_phone flow: attach the number and send the first code. */
export async function setPhoneAndSend(token, phone, req) {
  const ch = await findChallenge(token);
  if (ch.purpose !== 'add_phone') throw badRequest('This verification does not take a new number.');
  await query('UPDATE otp_challenges SET phone = ?, last_sent_at = NULL, sends = 0 WHERE id = ?', [phone, ch.id]);
  await deliver({ ...ch, phone, last_sent_at: null, sends: 0 }, req.ip || null);
  return publicView({ ...ch, phone }, token);
}

export async function resend(token, req) {
  const ch = await findChallenge(token);
  if (!ch.phone) throw badRequest('Enter your mobile number first.');
  if (isFixed(ch)) return publicView(ch, token); // no SMS for the review account
  await deliver(ch, req.ip || null);
  return publicView(ch, token);
}

/** Check the code. On success marks the challenge used and returns it; otherwise throws. */
export async function verifyCode(token, code) {
  const ch = await findChallenge(token);
  if (!ch.code_hash) throw badRequest('Request a code first.');
  if (new Date(ch.code_expires_at) < new Date()) throw badRequest('This code has expired. Tap “Resend code”.');
  if (ch.attempts >= MAX_ATTEMPTS) throw tooMany(isFixed(ch) ? 'Too many wrong attempts. Sign in again.' : 'Too many wrong attempts. Tap “Resend code” for a new one.');

  if (!safeEqual(ch.code_hash, codeHash(ch.id, String(code || '').trim()))) {
    await query('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?', [ch.id]);
    const left = MAX_ATTEMPTS - ch.attempts - 1;
    throw badRequest(left > 0 ? `That code is not right. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong attempts. Tap “Resend code” for a new one.');
  }
  // Single use: only one concurrent request can flip verified_at.
  const used = await query('UPDATE otp_challenges SET verified_at = NOW(3) WHERE id = ? AND verified_at IS NULL', [ch.id]);
  if (!used.affectedRows) throw badRequest('This code was already used. Please sign in again.');
  return ch;
}
