import { Router } from 'express';
import { one, query } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, badRequest, notFound } from '../utils/http.js';
import { decrypt } from '../utils/crypto.js';
import { logger } from '../config/logger.js';
import * as fb from '../integrations/facebook/facebook.api.js';
import { pageToken } from '../integrations/facebook/facebook.adapter.js';

const router = Router();

// Meta has renamed Page metrics several times. Each one is requested on its own, and the ones this API version
// no longer serves are left out instead of failing the whole report.
const PAGE_METRICS = [
  ['page_impressions_unique', 'Reach'],
  ['page_media_view', 'Views'],
  ['page_post_engagements', 'Post engagements'],
  ['page_views_total', 'Page visits'],
  ['page_daily_follows_unique', 'New followers'],
];

/** Facebook Page insights (read_insights): daily series and totals. */
router.get('/pages/:id/insights', requireWorkspace('viewer'), ah(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 28, 1), 90);
  const account = await one("SELECT * FROM social_accounts WHERE id = ? AND workspace_id = ? AND platform = 'facebook' AND status = 'active'", [req.params.id, req.workspace.id]);
  if (!account) throw notFound('Facebook Page not found');
  const token = await pageToken(account);
  const until = Math.floor(Date.now() / 1000);
  const since = until - days * 86_400;

  const metrics = [];
  let lastError = null;
  for (const [metric, label] of PAGE_METRICS) {
    try {
      const { data } = await fb.getPageInsight(account.external_id, token, metric, { since, until });
      const values = (data.data?.[0]?.values || []).map((v) => ({ date: String(v.end_time).slice(0, 10), value: Number(v.value) || 0 }));
      if (data.data?.length) metrics.push({ metric, label, total: values.reduce((n, v) => n + v.value, 0), values });
    } catch (err) {
      lastError = err.message;
      if (err.tokenInvalid) throw badRequest('Facebook rejected the access token. Reconnect the Page under Connections.');
    }
  }
  if (!metrics.length && lastError) throw badRequest(`Facebook did not return insights for this Page: ${lastError}`);
  res.json({ days, metrics });
}));

/**
 * The Facebook user token to read ads with (ads_read only). Newest connection first, so reconnecting takes effect.
 * Tokens that still carry ads_management (from an older login configuration) are never used: reconnect to replace them.
 * With an ad account id, only a token whose ads_read grant covers that account is chosen.
 */
async function adsToken(workspaceId, adAccountId = null) {
  const rows = await query(
    "SELECT id, username, access_token_enc FROM social_accounts WHERE workspace_id = ? AND platform IN ('facebook','instagram') AND status = 'active' AND is_simulated = 0 AND access_token_enc IS NOT NULL ORDER BY last_synced_at DESC, id DESC",
    [workspaceId]);
  const seen = new Set();
  const reasons = [];
  let sawManagement = false;
  for (const r of rows) {
    let t;
    try { t = decrypt(r.access_token_enc); } catch { reasons.push(`${r.username}: saved token could not be decrypted`); continue; }
    if (t.startsWith('IG') || seen.has(t)) continue;
    seen.add(t);
    let perms;
    try { perms = await fb.tokenPermissions(t); } catch (err) { reasons.push(`${r.username}: permission check failed (${err.message})`); continue; }
    const tag = `${r.username} [${perms.source}${perms.debugError ? `; debug_token: ${perms.debugError}` : ''}]`;
    if (!perms.valid) { reasons.push(`${tag}: token is no longer valid`); continue; }
    if (!perms.scopes.has('ads_read')) { reasons.push(`${tag}: ads_read not granted (granted: ${[...perms.scopes].join(', ') || 'none'})`); continue; }
    if (perms.scopes.has('ads_management')) { sawManagement = true; reasons.push(`${tag}: still carries ads_management`); continue; }
    if (adAccountId && perms.adAccounts && !perms.adAccounts.includes(String(adAccountId))) { reasons.push(`${tag}: ad account ${adAccountId} not ticked (ticked: ${perms.adAccounts.join(', ')})`); continue; }
    return { token: t, adAccounts: perms.adAccounts };
  }
  logger.warn({ workspaceId, adAccountId, tokens: rows.length, reasons }, 'No Facebook token can read ads');
  if (sawManagement) throw badRequest('This Facebook login still carries the old ads_management permission. Remove the app in Facebook → Settings → Business integrations, then reconnect Facebook here and pick the ad account again.');
  if (!rows.length) throw badRequest('Connect a Facebook Page first (Connections → Facebook) and allow ads reporting on the Facebook screen.');
  const why = reasons.length ? ` Details: ${reasons.join(' | ')}` : ' All connected tokens are Instagram-only logins.';
  throw badRequest(adAccountId
    ? `No Facebook connection has ads_read access to this ad account.${why}`
    : `The Facebook connection cannot read ads.${why}`);
}

const adsError = (err) => badRequest(`Meta did not return ads data: ${err.message}`);

/** Ad accounts this login can read (ads_read). */
router.get('/ads/accounts', requireWorkspace('viewer'), ah(async (req, res) => {
  const { token, adAccounts } = await adsToken(req.workspace.id);
  try {
    const { data } = await fb.getAdAccounts(token, adAccounts);
    res.json({ accounts: (data.data || []).map((a) => ({ id: a.account_id, name: a.name, currency: a.currency, active: a.account_status === 1, timezone: a.timezone_name })) });
  } catch (err) { throw adsError(err); }
}));

const PRESETS = new Set(['today', 'yesterday', 'last_7d', 'last_14d', 'last_30d', 'last_90d', 'this_month', 'last_month']);
const num = (v) => (v == null ? null : Number(v));
const row = (r = {}) => ({ spend: num(r.spend) ?? 0, impressions: num(r.impressions) ?? 0, reach: num(r.reach) ?? 0, clicks: num(r.clicks) ?? 0, ctr: num(r.ctr), cpc: num(r.cpc), cpm: num(r.cpm) });

/**
 * What counts as a "result" for each campaign objective, as in Ads Manager: the first action type found is used.
 * Awareness campaigns count people reached, priced per 1,000 people as in Ads Manager. Objectives not listed here report no result.
 */
const RESULTS = [
  [['OUTCOME_LEADS', 'LEAD_GENERATION'], 'Leads', ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead']],
  [['OUTCOME_SALES', 'CONVERSIONS', 'PRODUCT_CATALOG_SALES'], 'Purchases', ['omni_purchase', 'purchase', 'offsite_conversion.fb_pixel_purchase']],
  [['OUTCOME_TRAFFIC', 'LINK_CLICKS'], 'Link clicks', ['link_click']],
  [['MESSAGES'], 'Conversations', ['onsite_conversion.messaging_conversation_started_7d']],
  [['OUTCOME_ENGAGEMENT', 'POST_ENGAGEMENT', 'PAGE_LIKES', 'EVENT_RESPONSES'], 'Engagements', ['onsite_conversion.messaging_conversation_started_7d', 'post_engagement', 'page_engagement']],
  [['OUTCOME_APP_PROMOTION', 'APP_INSTALLS'], 'App installs', ['mobile_app_install', 'app_install', 'omni_app_install']],
  [['VIDEO_VIEWS'], 'Video views', ['video_view']],
];
function result(objective, insight = {}, stats = row()) {
  if (['OUTCOME_AWARENESS', 'BRAND_AWARENESS', 'REACH'].includes(objective)) {
    return { resultLabel: 'People reached', costNote: 'per 1,000 people', results: stats.reach, costPerResult: stats.reach ? (stats.spend / stats.reach) * 1000 : null };
  }
  const rule = RESULTS.find(([objectives]) => objectives.includes(objective));
  if (!rule) return { resultLabel: null, results: null, costPerResult: null };
  const actions = new Map((insight.actions || []).map((a) => [a.action_type, Number(a.value) || 0]));
  const type = rule[2].find((t) => actions.has(t));
  const results = type ? actions.get(type) : 0;
  return { resultLabel: rule[1], results, costPerResult: results ? stats.spend / results : null };
}

/** Read-only report: account totals and one row per campaign. PostPilot never creates or edits ads. */
router.get('/ads/accounts/:id/report', requireWorkspace('viewer'), ah(async (req, res) => {
  if (!/^\d{1,30}$/.test(req.params.id)) throw badRequest('Invalid ad account');
  const preset = PRESETS.has(req.query.preset) ? req.query.preset : 'last_30d';
  const { token } = await adsToken(req.workspace.id, req.params.id);
  try {
    const [{ data: campaigns }, { data: perCampaign }, { data: total }] = await Promise.all([
      fb.getCampaigns(req.params.id, token),
      fb.getInsights(req.params.id, token, { datePreset: preset, level: 'campaign' }),
      fb.getInsights(req.params.id, token, { datePreset: preset, level: 'account' }),
    ]);
    const raw = new Map((perCampaign.data || []).map((r) => [r.campaign_id, r]));
    res.json({
      preset,
      summary: row(total.data?.[0]),
      campaigns: (campaigns.data || [])
        .map((c) => {
          const stats = row(raw.get(c.id));
          return { id: c.id, name: c.name, status: c.effective_status || c.status, objective: c.objective, ...stats, ...result(c.objective, raw.get(c.id), stats) };
        })
        .sort((a, b) => b.spend - a.spend),
    });
  } catch (err) { throw adsError(err); }
}));

export default router;
