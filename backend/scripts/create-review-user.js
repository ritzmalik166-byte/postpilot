/**
 * Creates (or resets the password of) the Meta App Review account: the one account that signs in with the
 * fixed code in REVIEW_LOGIN_CODE instead of an SMS.
 *
 * The account is made an admin of ONE existing brand (default: the one named CONTENAISSANCE), where the
 * Facebook Page and Instagram account are already connected, and is removed from every other brand, so the
 * reviewer sees only that brand. Admin is the lowest role that can open Connections; it can also create
 * posts, reply in the Inbox and read Analytics. It is not the owner, so it cannot delete the brand or bill it.
 *
 *   npm run review-user                              # generates a password, joins CONTENAISSANCE
 *   npm run review-user -- 'MyPassw0rd'              # or set your own (8+ characters)
 *   npm run review-user -- 'MyPassw0rd' 'Other brand' # join a different brand (name or id)
 *
 * Needs REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_CODE in .env. Running it again only resets the password and
 * re-checks the brand membership; it never touches the brand's connected accounts.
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
const brand = (process.argv[3] || 'CONTENAISSANCE').trim();

// Find the brand: by id, else by exact name (case ignored), else by name containing the text.
let matches = /^\d+$/.test(brand) ? await query('SELECT id, name FROM workspaces WHERE id = ?', [brand]) : [];
if (!matches.length) matches = await query('SELECT id, name FROM workspaces WHERE LOWER(name) = LOWER(?)', [brand]);
if (!matches.length) matches = await query('SELECT id, name FROM workspaces WHERE LOWER(name) LIKE LOWER(?)', [`%${brand}%`]);
if (matches.length !== 1) {
  console.error(matches.length ? `"${brand}" matches more than one brand. Pass its id instead:` : `No brand named "${brand}".`);
  for (const w of matches) console.error(`  ${w.id}  ${w.name}`);
  process.exit(1);
}
const ws = matches[0];
const accounts = await query("SELECT platform, display_name, username, status FROM social_accounts WHERE workspace_id = ? AND is_simulated = 0", [ws.id]);

const hash = await bcrypt.hash(password, 12);
const existing = await one('SELECT id FROM users WHERE email = ?', [email]);
await transaction(async (conn) => {
  let userId = existing?.id;
  if (userId) {
    await query('UPDATE users SET password_hash = ?, is_active = 1, onboarded_at = COALESCE(onboarded_at, NOW(3)) WHERE id = ?', [hash, userId], conn);
  } else {
    const u = await query("INSERT INTO users (name, email, password_hash, timezone, is_active, onboarded_at) VALUES ('Meta App Review', ?, ?, 'Asia/Kolkata', 1, NOW(3))", [email, hash], conn);
    userId = u.insertId;
  }
  // Only this brand: leave every other brand the review account belongs to.
  await query('DELETE FROM workspace_members WHERE user_id = ? AND workspace_id <> ?', [userId, ws.id], conn);
  await query(
    "INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'admin') ON DUPLICATE KEY UPDATE role = IF(role = 'owner', role, 'admin')",
    [ws.id, userId], conn);
});

console.log(`\n${existing ? 'Password reset for' : 'Created'} the App Review account.\n`);
console.log(`  Sign-in page:  ${env.APP_URL}/login`);
console.log(`  Email:         ${email}`);
console.log(`  Password:      ${password}`);
console.log(`  Code:          ${env.REVIEW_LOGIN_CODE}   (asked after the password; no SMS is sent)`);
console.log(env.REVIEW_LOGIN_UNTIL ? `  Works until:   ${env.REVIEW_LOGIN_UNTIL}` : '  Works until:   REVIEW_LOGIN_EMAIL / REVIEW_LOGIN_CODE are removed from .env');
console.log(`  Brand:         ${ws.name} (id ${ws.id}), role admin, no other brands`);
console.log('  Connected:     ' + (accounts.length ? accounts.map((a) => `${a.platform} ${a.display_name || a.username} [${a.status}]`).join(', ') : 'NOTHING — connect the Page and Instagram first'));
console.log('');
process.exit(0);
