/**
 * Creates (or resets the password of) the Meta App Review account: the one account that signs in with the
 * fixed code in REVIEW_LOGIN_CODE instead of an SMS. It gets an empty workspace on the top plan, so the
 * reviewer connects their own Facebook Page and Instagram account.
 *
 *   npm run review-user                 # generates a password
 *   npm run review-user -- 'MyPassw0rd' # or set your own (8+ characters)
 *
 * Needs REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_CODE in .env.
 */
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../src/config/env.js';
import { query, one, transaction } from '../src/config/db.js';

const email = (env.REVIEW_LOGIN_EMAIL || '').trim().toLowerCase();
if (!email || !env.REVIEW_LOGIN_CODE) {
  console.error('Set REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_CODE (6 digits) in backend/.env first.');
  process.exit(1);
}
const password = process.argv[2] || `PP-Review-${crypto.randomBytes(6).toString('base64url')}`;
if (password.length < 8) { console.error('The password needs at least 8 characters.'); process.exit(1); }

const hash = await bcrypt.hash(password, 12);
const existing = await one('SELECT id FROM users WHERE email = ?', [email]);
if (existing) {
  await query('UPDATE users SET password_hash = ?, is_active = 1, onboarded_at = COALESCE(onboarded_at, NOW(3)) WHERE id = ?', [hash, existing.id]);
} else {
  await transaction(async (conn) => {
    const u = await query("INSERT INTO users (name, email, password_hash, timezone, is_active, onboarded_at) VALUES ('Meta App Review', ?, ?, 'Asia/Kolkata', 1, NOW(3))", [email, hash], conn);
    const w = await query("INSERT INTO workspaces (name, timezone, plan, owner_id) VALUES ('Meta Review', 'Asia/Kolkata', 'enterprise', ?)", [u.insertId], conn);
    await query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')", [w.insertId, u.insertId], conn);
  });
}

console.log(`\n${existing ? 'Password reset for' : 'Created'} the App Review account.\n`);
console.log(`  Sign-in page:  ${env.APP_URL}/login`);
console.log(`  Email:         ${email}`);
console.log(`  Password:      ${password}`);
console.log(`  Code:          ${env.REVIEW_LOGIN_CODE}   (asked after the password; no SMS is sent)`);
console.log(env.REVIEW_LOGIN_UNTIL ? `  Works until:   ${env.REVIEW_LOGIN_UNTIL}\n` : '  Works until:   REVIEW_LOGIN_EMAIL / REVIEW_LOGIN_CODE are removed from .env\n');
process.exit(0);
