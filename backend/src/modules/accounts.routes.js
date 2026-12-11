import { Router } from 'express';
import { z } from 'zod';
import { env, instagramConfigured, instagramLoginConfigured, googleConfigured, linkedinConfigured } from '../config/env.js';
import { query, one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { requireWorkspace } from '../middleware/auth.js';
import { encrypt, decrypt, randomToken } from '../utils/crypto.js';
import { ah, parse, badRequest, notFound } from '../utils/http.js';
import { PLATFORMS } from '../platforms/index.js';
import { logActivity } from '../services/activity.js';
import { syncAccount } from '../services/maintenance.js';
import * as ig from '../integrations/instagram/instagram.api.js';
import * as fb from '../integrations/facebook/facebook.api.js';
import * as google from '../integrations/google/google.api.js';
import * as linkedin from '../integrations/linkedin/linkedin.api.js';

const router = Router();

const PUBLIC_FIELDS = `id, platform, external_id, page_id, username, display_name, avatar_url, account_type, token_expires_at,
  status, status_message, is_simulated, followers_count, following_count, media_count, last_synced_at, created_at`;

router.get('/platforms', (_req, res) => {
  res.json({
    platforms: PLATFORMS.map((p) => (p.id === 'instagram'
      ? { ...p, configured: instagramConfigured || instagramLoginConfigured, facebookLogin: instagramConfigured, instagramLogin: instagramLoginConfigured, simulator: env.INSTAGRAM_SIMULATOR }
      : p.id === 'facebook' ? { ...p, configured: instagramConfigured }
      : p.id === 'youtube' ? { ...p, configured: googleConfigured, simulator: env.YOUTUBE_SIMULATOR }
        : p.id === 'linkedin' ? { ...p, configured: linkedinConfigured, simulator: env.LINKEDIN_SIMULATOR } : p)),
  });
});

router.get('/accounts', requireWorkspace('viewer'), ah(async (req, res) => {
  const accounts = await query(
    `SELECT ${PUBLIC_FIELDS} FROM social_accounts WHERE workspace_id = ? AND status <> 'revoked' ORDER BY platform, username`,
    [req.workspace.id]
  );
  res.json({ accounts });
}));

// ---- Instagram OAuth -------------------------------------------------------

router.post('/accounts/instagram/connect', requireWorkspace('admin'), ah(async (req, res) => {
  // method 'instagram' = sign in with Instagram username/password; default = Facebook Login for Business
  const viaInstagram = req.body?.method === 'instagram';
  if (viaInstagram && !instagramLoginConfigured) {
    throw badRequest('Login with Instagram is not set up on this server yet. Add INSTAGRAM_LOGIN_APP_ID and INSTAGRAM_LOGIN_APP_SECRET to the API .env.');
  }
  if (!viaInstagram && !instagramConfigured) {
    throw badRequest('Instagram is not set up on this server yet. Add INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET and INSTAGRAM_CONFIG_ID to the API .env.');
  }
  // The state column is 43 chars: Instagram-login states carry an "igl_" prefix so the callback knows which exchange to use.
  const state = viaInstagram ? `igl_${randomToken(29)}` : randomToken(32);
  await query(
    "INSERT INTO oauth_states (state, workspace_id, user_id, platform, expires_at) VALUES (?, ?, ?, 'instagram', NOW(3) + INTERVAL 15 MINUTE)",
    [state, req.workspace.id, req.user.id]
  );
  res.json({ url: viaInstagram ? ig.instagramLoginUrl(state) : ig.authorizeUrl(state) });
}));

/**
 * Facebook Pages use the same Facebook Login for Business sign-in (and the same callback) as Instagram.
 * Whatever the person ticks on Meta's screen is added: Pages, and the Instagram accounts linked to them.
 */
router.post('/accounts/facebook/connect', requireWorkspace('admin'), ah(async (req, res) => {
  if (!instagramConfigured) throw badRequest('Facebook is not set up on this server yet. Add INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET and INSTAGRAM_CONFIG_ID to the API .env.');
  const state = randomToken(32);
  await query(
    "INSERT INTO oauth_states (state, workspace_id, user_id, platform, expires_at) VALUES (?, ?, ?, 'instagram', NOW(3) + INTERVAL 15 MINUTE)",
    [state, req.workspace.id, req.user.id]
  );
  res.json({ url: ig.authorizeUrl(state) });
}));

/** Instagram redirects the browser here (through the web origin, so the session cookie is present). */
router.get('/accounts/instagram/callback', ah(async (req, res) => {
  const back = (params) => res.redirect(`${env.APP_URL}/app/accounts?${new URLSearchParams(params)}`);
  const { code, state, error_description: denied } = req.query;

  const st = state ? await one("SELECT * FROM oauth_states WHERE state = ? AND platform = 'instagram' AND expires_at > NOW(3)", [state]) : null;
  if (!st || st.user_id !== req.user.id) return back({ error: 'The connection link expired. Please try again.' });
  await query('DELETE FROM oauth_states WHERE state = ?', [state]);
  if (denied || !code) return back({ error: denied || 'Instagram did not grant access.' });

  try {
    const cleanCode = String(code).replace(/#_$/, '');
    const { accessToken, expiresIn, scopes } = state.startsWith('igl_') ? await ig.exchangeInstagramCode(cleanCode) : await ig.exchangeCode(cleanCode);
    const viaFacebook = !state.startsWith('igl_');
    const profiles = await ig.getProfiles(accessToken);
    // Facebook Login also grants Pages. Each Page has its own token, used to publish, reply and send messages.
    let pages = [];
    if (viaFacebook) {
      try { pages = await fb.getPages(accessToken); } catch (err) { logger.warn({ err: err.message }, 'Could not list Facebook Pages'); }
    }
    if (!profiles.length && !pages.length) {
      return back({ error: 'No Facebook Page or Instagram Business/Creator account was shared. Tick the Page and the Instagram account on the Facebook screen and try again.' });
    }
    const pageOf = new Map(pages.filter((pg) => pg.instagram_business_account?.id).map((pg) => [String(pg.instagram_business_account.id), pg]));
    const scopeText = Array.isArray(scopes) ? scopes.join(',') : scopes || null;

    for (const p of profiles) {
      const pg = pageOf.get(String(p.user_id || p.id));
      const r = await query(
        `INSERT INTO social_accounts (workspace_id, platform, external_id, page_id, username, display_name, avatar_url, account_type,
            access_token_enc, page_token_enc, token_expires_at, scopes, status, followers_count, following_count, media_count, last_synced_at, connected_by)
         VALUES (?, 'instagram', ?, ?, ?, ?, ?, ?, ?, ?, NOW(3) + INTERVAL ? SECOND, ?, 'active', ?, ?, ?, NOW(3), ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), username = VALUES(username), display_name = VALUES(display_name),
            avatar_url = VALUES(avatar_url), account_type = VALUES(account_type), access_token_enc = VALUES(access_token_enc),
            page_id = COALESCE(VALUES(page_id), page_id), page_token_enc = COALESCE(VALUES(page_token_enc), page_token_enc),
            token_expires_at = VALUES(token_expires_at), scopes = VALUES(scopes), status = 'active', status_message = NULL,
            followers_count = VALUES(followers_count), following_count = VALUES(following_count), media_count = VALUES(media_count),
            last_synced_at = NOW(3), connected_by = VALUES(connected_by)`,
        [st.workspace_id, String(p.user_id || p.id), pg?.id || null, p.username, p.name || p.username, p.profile_picture_url || null, p.account_type || null,
          encrypt(accessToken), pg ? encrypt(pg.access_token) : null, expiresIn, scopeText,
          p.followers_count ?? null, p.follows_count ?? null, p.media_count ?? null, req.user.id]
      );
      await logActivity({ workspaceId: st.workspace_id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected Instagram @${p.username}`, meta: { account_type: p.account_type }, req });
    }

    for (const pg of pages) {
      const r = await query(
        `INSERT INTO social_accounts (workspace_id, platform, external_id, page_id, username, display_name, avatar_url, account_type,
            access_token_enc, page_token_enc, token_expires_at, scopes, status, followers_count, last_synced_at, connected_by)
         VALUES (?, 'facebook', ?, ?, ?, ?, ?, 'PAGE', ?, ?, NOW(3) + INTERVAL ? SECOND, ?, 'active', ?, NOW(3), ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), username = VALUES(username), display_name = VALUES(display_name),
            avatar_url = VALUES(avatar_url), access_token_enc = VALUES(access_token_enc), page_id = VALUES(page_id),
            page_token_enc = VALUES(page_token_enc), token_expires_at = VALUES(token_expires_at), scopes = VALUES(scopes),
            status = 'active', status_message = NULL, followers_count = VALUES(followers_count), last_synced_at = NOW(3), connected_by = VALUES(connected_by)`,
        [st.workspace_id, String(pg.id), String(pg.id), String(pg.username || pg.name).slice(0, 120), String(pg.name).slice(0, 190), pg.picture?.data?.url || null,
          encrypt(accessToken), encrypt(pg.access_token), expiresIn, scopeText, pg.followers_count ?? pg.fan_count ?? null, req.user.id]
      );
      // New comments and messages reach the inbox through the app's webhook. Connecting still succeeds if this fails.
      let subscribed = true;
      try { await fb.subscribeApp(pg.id, pg.access_token); } catch (err) { subscribed = false; logger.warn({ err: err.message, pageId: pg.id }, 'Could not subscribe the Page to webhooks'); }
      await logActivity({ workspaceId: st.workspace_id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected Facebook Page ${pg.name}`, meta: { webhookSubscribed: subscribed }, req });
    }
    const names = [...pages.map((pg) => pg.name), ...profiles.map((p) => `@${p.username}`)];
    return back({ connected: pages.length ? 'facebook' : 'instagram', username: names.join(', ') });
  } catch (err) {
    logger.warn({ err: err.message }, 'Instagram connect failed');
    await logActivity({ workspaceId: st.workspace_id, userId: req.user.id, category: 'account', action: 'account.connect_failed', summary: `Instagram connection failed: ${err.message}`, req });
    return back({ error: err.message });
  }
}));

/** Demo mode: a fake account that publishes through the simulator. */
router.post('/accounts/instagram/simulate', requireWorkspace('admin'), ah(async (req, res) => {
  if (!env.INSTAGRAM_SIMULATOR) throw badRequest('The simulator is turned off on this server.');
  const { username } = parse(z.object({ username: z.string().trim().regex(/^[\w.]{2,30}$/, 'Letters, numbers, _ and . only').default('demo.brand') }), req.body);
  const r = await query(
    `INSERT INTO social_accounts (workspace_id, platform, external_id, username, display_name, account_type, status, is_simulated,
        followers_count, following_count, media_count, token_expires_at, last_synced_at, connected_by)
     VALUES (?, 'instagram', ?, ?, ?, 'BUSINESS', 'active', 1, ?, ?, 0, NOW(3) + INTERVAL 60 DAY, NOW(3), ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), status = 'active'`,
    [req.workspace.id, `sim_${username}`, username, username.replace(/[._]/g, ' '), 1200 + Math.floor(Math.random() * 800), 180, req.user.id]
  );
  await syncAccount(await one('SELECT * FROM social_accounts WHERE id = ?', [r.insertId]));
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected demo Instagram @${username}`, meta: { simulated: true }, req });
  res.status(201).json({ account: await one(`SELECT ${PUBLIC_FIELDS} FROM social_accounts WHERE id = ?`, [r.insertId]) });
}));

// ---- YouTube (Google OAuth: YouTube upload + Drive read) -------------------

router.post('/accounts/youtube/connect', requireWorkspace('admin'), ah(async (req, res) => {
  if (!googleConfigured) throw badRequest('YouTube is not set up on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the API .env.');
  const state = randomToken(32);
  await query(
    "INSERT INTO oauth_states (state, workspace_id, user_id, platform, expires_at) VALUES (?, ?, ?, 'youtube', NOW(3) + INTERVAL 15 MINUTE)",
    [state, req.workspace.id, req.user.id]
  );
  res.json({ url: google.authorizeUrl(state) });
}));

router.get('/accounts/youtube/callback', ah(async (req, res) => {
  const back = (params) => res.redirect(`${env.APP_URL}/app/accounts?${new URLSearchParams(params)}`);
  const { code, state, error } = req.query;
  const st = state ? await one("SELECT * FROM oauth_states WHERE state = ? AND platform = 'youtube' AND expires_at > NOW(3)", [state]) : null;
  if (!st || st.user_id !== req.user.id) return back({ error: 'The connection link expired. Please try again.' });
  await query('DELETE FROM oauth_states WHERE state = ?', [state]);
  if (error || !code) return back({ error: error === 'access_denied' ? 'Google access was not granted.' : String(error || 'Google did not grant access.') });

  try {
    const t = await google.exchangeCode(String(code));
    const missing = google.GOOGLE_SCOPES.filter((sc) => sc.startsWith('https://') && !String(t.scope || '').includes(sc));
    if (missing.length) return back({ error: 'Please tick every permission on the Google screen (YouTube and Drive) and try again.' });
    const ch = await google.getMyChannel(t.access_token);
    const r = await query(
      `INSERT INTO social_accounts (workspace_id, platform, external_id, username, display_name, avatar_url, account_type,
          access_token_enc, refresh_token_enc, token_expires_at, scopes, status, followers_count, media_count, last_synced_at, connected_by)
       VALUES (?, 'youtube', ?, ?, ?, ?, 'CHANNEL', ?, ?, NOW(3) + INTERVAL ? SECOND, ?, 'active', ?, ?, NOW(3), ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), username = VALUES(username), display_name = VALUES(display_name),
          avatar_url = VALUES(avatar_url), access_token_enc = VALUES(access_token_enc),
          refresh_token_enc = COALESCE(VALUES(refresh_token_enc), refresh_token_enc), token_expires_at = VALUES(token_expires_at),
          scopes = VALUES(scopes), status = 'active', status_message = NULL, followers_count = VALUES(followers_count),
          media_count = VALUES(media_count), last_synced_at = NOW(3), connected_by = VALUES(connected_by)`,
      [st.workspace_id, ch.id, ch.snippet.customUrl || ch.snippet.title, ch.snippet.title, ch.snippet.thumbnails?.default?.url || null,
        encrypt(t.access_token), t.refresh_token ? encrypt(t.refresh_token) : null, t.expires_in, t.scope || null,
        Number(ch.statistics?.subscriberCount) || 0, Number(ch.statistics?.videoCount) || 0, req.user.id]
    );
    await logActivity({ workspaceId: st.workspace_id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected YouTube channel ${ch.snippet.title}`, req });
    return back({ connected: 'youtube', username: ch.snippet.title });
  } catch (err) {
    logger.warn({ err: err.message }, 'YouTube connect failed');
    await logActivity({ workspaceId: st.workspace_id, userId: req.user.id, category: 'account', action: 'account.connect_failed', summary: `YouTube connection failed: ${err.message}`, req });
    return back({ error: err.message });
  }
}));

router.post('/accounts/youtube/simulate', requireWorkspace('admin'), ah(async (req, res) => {
  if (!env.YOUTUBE_SIMULATOR) throw badRequest('The YouTube simulator is turned off on this server.');
  const { name } = parse(z.object({ name: z.string().trim().min(2).max(60).default('Demo Channel') }), req.body);
  const r = await query(
    `INSERT INTO social_accounts (workspace_id, platform, external_id, username, display_name, account_type, status, is_simulated,
        followers_count, media_count, token_expires_at, last_synced_at, connected_by)
     VALUES (?, 'youtube', ?, ?, ?, 'CHANNEL', 'active', 1, ?, 42, NOW(3) + INTERVAL 3650 DAY, NOW(3), ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), status = 'active'`,
    [req.workspace.id, `sim_yt_${name.toLowerCase().replace(/W+/g, '_')}`, name, name, 5400 + Math.floor(Math.random() * 900), req.user.id]
  );
  await syncAccount(await one('SELECT * FROM social_accounts WHERE id = ?', [r.insertId]));
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected demo YouTube channel ${name}`, meta: { simulated: true }, req });
  res.status(201).json({ account: await one(`SELECT ${PUBLIC_FIELDS} FROM social_accounts WHERE id = ?`, [r.insertId]) });
}));

// ---- LinkedIn (profile + Company Pages) -------------------------------------
// One sign-in can cover several Pages. After LinkedIn redirects back, the person picks which to add.

router.post('/accounts/linkedin/connect', requireWorkspace('admin'), ah(async (req, res) => {
  if (!linkedinConfigured) throw badRequest('LinkedIn is not set up on this server yet. Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET to the API .env.');
  const state = randomToken(32);
  await query(
    "INSERT INTO oauth_states (state, workspace_id, user_id, platform, expires_at) VALUES (?, ?, ?, 'linkedin', NOW(3) + INTERVAL 15 MINUTE)",
    [state, req.workspace.id, req.user.id]
  );
  res.json({ url: linkedin.authorizeUrl(state) });
}));

router.get('/accounts/linkedin/callback', ah(async (req, res) => {
  const back = (params) => res.redirect(`${env.APP_URL}/app/accounts?${new URLSearchParams(params)}`);
  const { code, state, error, error_description: desc } = req.query;
  const st = state ? await one("SELECT * FROM oauth_states WHERE state = ? AND platform = 'linkedin' AND expires_at > NOW(3)", [state]) : null;
  if (!st || st.user_id !== req.user.id) return back({ error: 'The connection link expired. Please try again.' });
  await query('DELETE FROM oauth_states WHERE state = ?', [state]);
  if (error || !code) {
    // LinkedIn HTML-escapes its message (&quot;scope&quot;); decode it and explain the usual cause in plain words.
    const said = String(desc || error || 'LinkedIn did not grant access.').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
    const scope = /scope "?([a-z_]+)"? is not authorized/i.exec(said)?.[1];
    return back({
      error: error === 'user_cancelled_authorize' ? 'LinkedIn access was not granted.'
        : scope ? `The LinkedIn app is not approved for "${scope}" yet. ${/organization|basicprofile/.test(scope) ? 'Company Pages need the Community Management API product on the LinkedIn app. Until it is approved, set LINKEDIN_SCOPES="openid profile w_member_social" on the server to connect personal profiles.' : 'Add the matching product to the LinkedIn app, or remove this scope from LINKEDIN_SCOPES.'}`
          : said,
    });
  }

  try {
    const t = await linkedin.exchangeCode(String(code));
    const scopes = t.scope || linkedin.linkedinScopes().join(' ');
    const { choices } = await linkedin.getChoices(t.access_token, scopes);
    if (!choices.length) {
      return back({ error: 'No LinkedIn Page or profile could be added. You must be an admin of the Company Page, and the LinkedIn app needs the Community Management API (for Pages) or Share on LinkedIn (for your profile).' });
    }
    const id = randomToken(32);
    const payload = { token: t.access_token, expiresIn: t.expires_in, refreshToken: t.refresh_token || null, scopes, choices };
    await query(
      "INSERT INTO oauth_pending (id, workspace_id, user_id, platform, payload_enc, expires_at) VALUES (?, ?, ?, 'linkedin', ?, NOW(3) + INTERVAL 30 MINUTE)",
      [id, st.workspace_id, req.user.id, encrypt(JSON.stringify(payload))]
    );
    return back({ linkedin_pick: id });
  } catch (err) {
    logger.warn({ err: err.message }, 'LinkedIn connect failed');
    await logActivity({ workspaceId: st.workspace_id, userId: req.user.id, category: 'account', action: 'account.connect_failed', summary: `LinkedIn connection failed: ${err.message}`, req });
    return back({ error: err.message });
  }
}));

async function loadPending(req) {
  const row = await one("SELECT * FROM oauth_pending WHERE id = ? AND platform = 'linkedin' AND workspace_id = ? AND user_id = ? AND expires_at > NOW(3)",
    [req.params.key, req.workspace.id, req.user.id]);
  if (!row) throw notFound('This LinkedIn sign-in has expired. Click Connect LinkedIn again.');
  return { row, payload: JSON.parse(decrypt(row.payload_enc)) };
}

/** The Pages / profile from a finished sign-in, for the picker. Tokens are never sent to the browser. */
router.get('/accounts/linkedin/pending/:key', requireWorkspace('admin'), ah(async (req, res) => {
  const { payload } = await loadPending(req);
  const existing = await query("SELECT external_id FROM social_accounts WHERE workspace_id = ? AND platform = 'linkedin' AND status <> 'revoked'", [req.workspace.id]);
  const have = new Set(existing.map((e) => e.external_id));
  res.json({ choices: payload.choices.map((c) => ({ key: c.key, type: c.type, name: c.name, avatar: c.avatar, followers: c.followers, connected: have.has(c.externalId) })) });
}));

router.post('/accounts/linkedin/pending/:key', requireWorkspace('admin'), ah(async (req, res) => {
  const { keys } = parse(z.object({ keys: z.array(z.string().max(100)).min(1, 'Pick at least one Page or profile').max(100) }), req.body);
  const { row, payload } = await loadPending(req);
  const picked = payload.choices.filter((c) => keys.includes(c.key));
  if (!picked.length) throw badRequest('Pick at least one Page or profile');
  for (const c of picked) {
    const r = await query(
      `INSERT INTO social_accounts (workspace_id, platform, external_id, username, display_name, avatar_url, account_type,
          access_token_enc, refresh_token_enc, token_expires_at, scopes, status, followers_count, last_synced_at, connected_by)
       VALUES (?, 'linkedin', ?, ?, ?, ?, ?, ?, ?, NOW(3) + INTERVAL ? SECOND, ?, 'active', ?, NOW(3), ?)
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), username = VALUES(username), display_name = VALUES(display_name),
          avatar_url = COALESCE(VALUES(avatar_url), avatar_url), account_type = VALUES(account_type), access_token_enc = VALUES(access_token_enc),
          refresh_token_enc = COALESCE(VALUES(refresh_token_enc), refresh_token_enc), token_expires_at = VALUES(token_expires_at),
          scopes = VALUES(scopes), status = 'active', status_message = NULL,
          followers_count = COALESCE(VALUES(followers_count), followers_count), last_synced_at = NOW(3), connected_by = VALUES(connected_by)`,
      [req.workspace.id, c.externalId, String(c.username).slice(0, 120), String(c.name).slice(0, 190), c.avatar, c.type,
        encrypt(payload.token), payload.refreshToken ? encrypt(payload.refreshToken) : null, payload.expiresIn || 5184000,
        String(payload.scopes).slice(0, 500), c.followers, req.user.id]
    );
    await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected LinkedIn ${c.type === 'PAGE' ? 'Page' : 'profile'} ${c.name}`, req });
  }
  await query('DELETE FROM oauth_pending WHERE id = ?', [row.id]);
  res.json({ added: picked.map((c) => c.name) });
}));

router.post('/accounts/linkedin/simulate', requireWorkspace('admin'), ah(async (req, res) => {
  if (!env.LINKEDIN_SIMULATOR) throw badRequest('The LinkedIn simulator is turned off on this server.');
  const { name } = parse(z.object({ name: z.string().trim().min(2).max(60).default('Demo Company') }), req.body);
  const r = await query(
    `INSERT INTO social_accounts (workspace_id, platform, external_id, username, display_name, account_type, status, is_simulated,
        followers_count, media_count, token_expires_at, last_synced_at, connected_by)
     VALUES (?, 'linkedin', ?, ?, ?, 'PAGE', 'active', 1, ?, 0, NOW(3) + INTERVAL 3650 DAY, NOW(3), ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), status = 'active'`,
    [req.workspace.id, `org:sim_${name.toLowerCase().replace(/\W+/g, '_')}`, name, name, 800 + Math.floor(Math.random() * 400), req.user.id]
  );
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'account', action: 'account.connected', entityType: 'social_account', entityId: r.insertId, summary: `Connected demo LinkedIn Page ${name}`, meta: { simulated: true }, req });
  res.status(201).json({ account: await one(`SELECT ${PUBLIC_FIELDS} FROM social_accounts WHERE id = ?`, [r.insertId]) });
}));

// ---- Any platform ---------------------------------------------------------

async function loadAccount(req) {
  const a = await one('SELECT * FROM social_accounts WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!a) throw notFound('Account not found');
  return a;
}

router.post('/accounts/:id/sync', requireWorkspace('editor'), ah(async (req, res) => {
  const a = await loadAccount(req);
  try {
    await syncAccount(a);
  } catch (err) {
    if (err.tokenInvalid) await query(`UPDATE social_accounts SET status = 'expired', status_message = ? WHERE id = ?`, [err.message.slice(0, 500), a.id]);
    throw badRequest(`Could not refresh @${a.username}: ${err.message}`);
  }
  res.json({ account: await one(`SELECT ${PUBLIC_FIELDS} FROM social_accounts WHERE id = ?`, [a.id]) });
}));

router.get('/accounts/:id/limits', requireWorkspace('viewer'), ah(async (req, res) => {
  const a = await loadAccount(req);
  if (a.is_simulated || a.platform !== 'instagram') return res.json({ used: 0, total: 100 });
  const { data } = await ig.getPublishingLimit(a.external_id, decrypt(a.access_token_enc));
  const row = data.data?.[0] || {};
  res.json({ used: row.quota_usage ?? 0, total: row.config?.quota_total ?? 100 });
}));

/** Disconnect: the tokens and the stored comments and messages are deleted; posts and logs are kept. Reconnecting restores the same account. */
router.delete('/accounts/:id', requireWorkspace('admin'), ah(async (req, res) => {
  const a = await loadAccount(req);
  await query(
    `UPDATE post_targets t SET t.status = 'failed', t.last_error = 'Account disconnected'
      WHERE t.social_account_id = ? AND t.status IN ('pending','retrying')`,
    [a.id]
  );
  await query("UPDATE social_accounts SET status = 'revoked', access_token_enc = NULL, refresh_token_enc = NULL, page_token_enc = NULL, status_message = 'Disconnected by user' WHERE id = ?", [a.id]);
  await query('DELETE FROM inbox_threads WHERE social_account_id = ?', [a.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'account', action: 'account.disconnected', entityType: 'social_account', entityId: a.id, summary: `Disconnected ${a.platform} ${a.username}`, req });
  res.json({ ok: true });
}));

export default router;
