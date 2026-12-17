/**
 * Shows what each saved Facebook login token is allowed to do, without printing the token itself:
 * debug_token (app, validity, granted permissions, the ad accounts and Pages ticked on the Facebook screen)
 * and /me/permissions read with the token.
 *
 *   npm run check-meta-tokens
 */
import { env } from '../src/config/env.js';
import { query, pool } from '../src/config/db.js';
import { decrypt } from '../src/utils/crypto.js';

const G = `https://graph.facebook.com/${env.INSTAGRAM_API_VERSION}`;
const call = async (url) => (await fetch(url)).json();

const rows = await query(
  "SELECT id, workspace_id, platform, username, status, last_synced_at, access_token_enc FROM social_accounts WHERE platform IN ('facebook','instagram') AND is_simulated = 0 AND access_token_enc IS NOT NULL ORDER BY workspace_id, last_synced_at DESC");
const seen = new Set();
console.log(`Login config_id in .env: ${env.INSTAGRAM_CONFIG_ID}; app id: ${env.INSTAGRAM_APP_ID}\n`);
for (const r of rows) {
  let t;
  try { t = decrypt(r.access_token_enc); } catch { console.log(`#${r.id} ${r.platform} ${r.username}: cannot decrypt token`); continue; }
  const head = `#${r.id} workspace ${r.workspace_id} ${r.platform} ${r.username} (${r.status}, synced ${r.last_synced_at?.toISOString?.() || r.last_synced_at})`;
  if (t.startsWith('IG')) { console.log(`${head}\n  Instagram-login token: cannot carry ads_read\n`); continue; }
  if (seen.has(t)) { console.log(`${head}\n  same token as an account above\n`); continue; }
  seen.add(t);
  const dbg = await call(`${G}/debug_token?input_token=${encodeURIComponent(t)}&access_token=${encodeURIComponent(`${env.INSTAGRAM_APP_ID}|${env.INSTAGRAM_APP_SECRET}`)}`);
  const d = dbg.data || {};
  const perms = await call(`${G}/me/permissions?access_token=${encodeURIComponent(t)}`);
  console.log(head);
  if (dbg.error || d.error) console.log(`  debug_token error: ${(dbg.error || d.error).message}`);
  else {
    console.log(`  app ${d.app_id}, valid ${d.is_valid}, type ${d.type}, expires ${d.expires_at ? new Date(d.expires_at * 1000).toISOString() : 'never'}`);
    console.log(`  scopes: ${(d.scopes || []).join(', ')}`);
    for (const g of d.granular_scopes || []) if (g.target_ids) console.log(`  ${g.scope} → ${g.target_ids.join(', ')}`);
  }
  if (perms.error) console.log(`  /me/permissions error: ${perms.error.message}`);
  else console.log(`  /me/permissions granted: ${perms.data.filter((p) => p.status === 'granted').map((p) => p.permission).join(', ')}; declined: ${perms.data.filter((p) => p.status !== 'granted').map((p) => p.permission).join(', ') || 'none'}`);
  console.log('');
}
await pool.end();
