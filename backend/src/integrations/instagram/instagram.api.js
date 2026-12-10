import { env } from '../../config/env.js';

/**
 * Instagram API with Instagram Login (graph.instagram.com).
 * Scopes: instagram_business_basic, instagram_business_content_publish,
 *         instagram_business_manage_insights, instagram_business_manage_comments
 */
export const IG_SCOPES = [
  'instagram_business_basic',
  'instagram_business_content_publish',
  'instagram_business_manage_insights',
  'instagram_business_manage_comments',
];

/**
 * Unified login (Facebook Login for Business + config_id) gives Facebook user tokens ("EAA…"),
 * which talk to graph.facebook.com. Older Instagram-login tokens ("IG…") use graph.instagram.com.
 */
const isFbToken = (token) => !String(token || '').startsWith('IG');
const GRAPH = (token) => `https://graph.${isFbToken(token) ? 'facebook' : 'instagram'}.com/${env.INSTAGRAM_API_VERSION}`;

// Error codes Meta documents as temporary (rate limits, service unavailable, media not ready).
const RETRYABLE_CODES = new Set([1, 2, 4, 17, 32, 341, 368, 613, 9004, 9007, 2207001, 2207003, 2207020, 2207032]);

export class InstagramError extends Error {
  constructor(message, { httpStatus = null, code = null, subcode = null, response = null, retryable = false, tokenInvalid = false, expired = false } = {}) {
    super(message);
    Object.assign(this, { httpStatus, code, subcode, response, retryable, tokenInvalid, expired });
  }
}

export async function request(url, { method = 'GET', params = {}, form = null } = {}) {
  const u = new URL(url);
  if (method === 'GET') for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
  const body = method === 'GET' ? undefined : new URLSearchParams(Object.entries(form || params).filter(([, v]) => v != null));

  let res;
  try {
    res = await fetch(u, { method, body, signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new InstagramError(`Network error talking to Instagram: ${err.message}`, { retryable: true });
  }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }

  if (!res.ok || json.error) {
    const e = json.error || {};
    const code = e.code ?? null;
    const msg = e.error_user_msg || e.message || json.error_message || `Instagram returned HTTP ${res.status}`;
    throw new InstagramError(msg, {
      httpStatus: res.status, code, subcode: e.error_subcode ?? null, response: json,
      retryable: res.status >= 500 || RETRYABLE_CODES.has(code) || RETRYABLE_CODES.has(e.error_subcode),
      tokenInvalid: code === 190,
    });
  }
  return { data: json, httpStatus: res.status };
}

export function authorizeUrl(state) {
  const u = new URL(`https://www.facebook.com/${env.INSTAGRAM_API_VERSION}/dialog/oauth`);
  u.searchParams.set('client_id', env.INSTAGRAM_APP_ID);
  u.searchParams.set('config_id', env.INSTAGRAM_CONFIG_ID);
  u.searchParams.set('redirect_uri', env.INSTAGRAM_REDIRECT_URI);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('override_default_response_type', 'true');
  u.searchParams.set('display', 'popup');
  // Always show the asset picker again, so another Instagram profile can be chosen on each connect.
  u.searchParams.set('auth_type', 'rerequest');
  u.searchParams.set('state', state);
  return u.toString();
}

/** "Login with Instagram": the person signs in with their Instagram username and password. No Facebook Page needed. */
export function instagramLoginUrl(state) {
  const u = new URL('https://www.instagram.com/oauth/authorize');
  u.searchParams.set('client_id', env.INSTAGRAM_LOGIN_APP_ID);
  u.searchParams.set('redirect_uri', env.INSTAGRAM_REDIRECT_URI);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', IG_SCOPES.join(','));
  u.searchParams.set('force_reauth', 'true'); // always show the login screen, so a different account can be added each time
  u.searchParams.set('state', state);
  return u.toString();
}

/** Instagram-login code -> short-lived token -> long-lived (60 day) "IG…" token */
export async function exchangeInstagramCode(code) {
  const { data: short } = await request('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    form: {
      client_id: env.INSTAGRAM_LOGIN_APP_ID,
      client_secret: env.INSTAGRAM_LOGIN_APP_SECRET,
      grant_type: 'authorization_code',
      redirect_uri: env.INSTAGRAM_REDIRECT_URI,
      code,
    },
  });
  const { data: long } = await request('https://graph.instagram.com/access_token', {
    params: { grant_type: 'ig_exchange_token', client_secret: env.INSTAGRAM_LOGIN_APP_SECRET, access_token: short.access_token },
  });
  return { accessToken: long.access_token, expiresIn: long.expires_in || SIXTY_DAYS, scopes: short.permissions || null };
}

const FB_OAUTH = () => `https://graph.facebook.com/${env.INSTAGRAM_API_VERSION}/oauth/access_token`;
const SIXTY_DAYS = 60 * 24 * 3600;

/** code -> short-lived Facebook user token -> long-lived (~60 day) token */
export async function exchangeCode(code) {
  const { data: short } = await request(FB_OAUTH(), {
    params: {
      client_id: env.INSTAGRAM_APP_ID,
      client_secret: env.INSTAGRAM_APP_SECRET,
      redirect_uri: env.INSTAGRAM_REDIRECT_URI,
      code,
    },
  });
  const { data: long } = await request(FB_OAUTH(), {
    params: {
      grant_type: 'fb_exchange_token',
      client_id: env.INSTAGRAM_APP_ID,
      client_secret: env.INSTAGRAM_APP_SECRET,
      fb_exchange_token: short.access_token,
    },
  });
  return { accessToken: long.access_token, expiresIn: long.expires_in || SIXTY_DAYS, scopes: null };
}

export async function refreshToken(token) {
  if (isFbToken(token)) {
    const { data } = await request(FB_OAUTH(), {
      params: { grant_type: 'fb_exchange_token', client_id: env.INSTAGRAM_APP_ID, client_secret: env.INSTAGRAM_APP_SECRET, fb_exchange_token: token },
    });
    return { accessToken: data.access_token, expiresIn: data.expires_in || SIXTY_DAYS };
  }
  const { data } = await request('https://graph.instagram.com/refresh_access_token', {
    params: { grant_type: 'ig_refresh_token', access_token: token },
  });
  return { accessToken: data.access_token, expiresIn: data.expires_in };
}

const IG_FIELDS = 'id,username,name,profile_picture_url,followers_count,follows_count,media_count';

/** Every Instagram professional account the login granted (one per linked Page, or the Instagram-login account). */
export async function getProfiles(token) {
  if (!isFbToken(token)) return [await getProfile(token)];
  const { data } = await request(`${GRAPH(token)}/me/accounts`, {
    params: { fields: `instagram_business_account{${IG_FIELDS}}`, limit: 100, access_token: token },
  });
  const accounts = (data.data || []).map((pg) => pg.instagram_business_account).filter(Boolean);
  if (accounts.length) return accounts.map((a) => ({ ...a, user_id: a.id, account_type: 'BUSINESS' }));
  // Pages owned by a Business Portfolio often don't appear in /me/accounts. The token's granular scopes
  // list exactly which Pages and Instagram accounts this login granted, so load those directly.
  const granted = await grantedProfiles(token);
  if (granted.length) return granted;
  // Logged in with Instagram (no Facebook Page): the token itself belongs to the IG account.
  try {
    const { data: me } = await request(`${GRAPH(token)}/me`, { params: { fields: IG_FIELDS, access_token: token } });
    if (me?.username) return [{ ...me, user_id: me.id, account_type: 'BUSINESS' }];
  } catch { /* fall through */ }
  return [];
}

async function grantedProfiles(token) {
  let scopes = [];
  try {
    const { data } = await request(`https://graph.facebook.com/${env.INSTAGRAM_API_VERSION}/debug_token`, {
      params: { input_token: token, access_token: `${env.INSTAGRAM_APP_ID}|${env.INSTAGRAM_APP_SECRET}` },
    });
    scopes = data?.data?.granular_scopes || [];
  } catch { return []; }
  const idsFor = (names) => [...new Set(scopes.filter((s) => names.includes(s.scope)).flatMap((s) => s.target_ids || []))];
  const igIds = new Set(scopes.filter((s) => s.scope.startsWith('instagram_')).flatMap((s) => s.target_ids || []));
  for (const pageId of idsFor(['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'])) {
    try {
      const { data: pg } = await request(`${GRAPH(token)}/${pageId}`, { params: { fields: 'instagram_business_account', access_token: token } });
      if (pg?.instagram_business_account?.id) igIds.add(pg.instagram_business_account.id);
    } catch { /* page not readable with this token */ }
  }
  const out = [];
  for (const id of igIds) {
    try {
      const { data: a } = await request(`${GRAPH(token)}/${id}`, { params: { fields: IG_FIELDS, access_token: token } });
      if (a?.id) out.push({ ...a, user_id: a.id, account_type: 'BUSINESS' });
    } catch { /* not an IG professional account or not readable */ }
  }
  if (!out.length) console.warn('[instagram] login granted no Instagram accounts', JSON.stringify(scopes));
  return out;
}

export async function getProfile(token, igUserId = null) {
  if (isFbToken(token)) {
    if (!igUserId) return (await getProfiles(token))[0];
    const { data } = await request(`${GRAPH(token)}/${igUserId}`, { params: { fields: IG_FIELDS, access_token: token } });
    return { ...data, user_id: data.id, account_type: 'BUSINESS' };
  }
  const { data } = await request(`${GRAPH(token)}/me`, {
    params: {
      fields: 'user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count',
      access_token: token,
    },
  });
  return data;
}

export const createContainer = (igUserId, token, fields) =>
  request(`${GRAPH(token)}/${igUserId}/media`, { method: 'POST', params: { ...fields, access_token: token } });

export const getContainerStatus = (containerId, token) =>
  request(`${GRAPH(token)}/${containerId}`, { params: { fields: 'status_code,status', access_token: token } });

export const publishContainer = (igUserId, token, creationId) =>
  request(`${GRAPH(token)}/${igUserId}/media_publish`, { method: 'POST', params: { creation_id: creationId, access_token: token } });

export const getMedia = (mediaId, token, fields = 'id,permalink,media_type,timestamp,like_count,comments_count') =>
  request(`${GRAPH(token)}/${mediaId}`, { params: { fields, access_token: token } });

export const postComment = (mediaId, token, message) =>
  request(`${GRAPH(token)}/${mediaId}/comments`, { method: 'POST', params: { message, access_token: token } });

export const getPublishingLimit = (igUserId, token) =>
  request(`${GRAPH(token)}/${igUserId}/content_publishing_limit`, { params: { fields: 'config,quota_usage', access_token: token } });

export const getMediaInsights = (mediaId, token, metrics) =>
  request(`${GRAPH(token)}/${mediaId}/insights`, { params: { metric: metrics.join(','), access_token: token } });

const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count';

/** The account's most recent posts (everything on the profile, not only what PostPilot published). */
export const getRecentMedia = (igUserId, token, limit = 24) =>
  request(`${GRAPH(token)}/${igUserId}/media`, { params: { fields: MEDIA_FIELDS, limit, access_token: token } });

/** Account-level insights. period=day; pass metric_type 'total_value' for totals or 'time_series' for a daily series. */
export const getAccountInsights = (igUserId, token, { metrics, since, until, metricType, breakdown }) =>
  request(`${GRAPH(token)}/${igUserId}/insights`, {
    params: { metric: metrics.join(','), period: 'day', since, until, metric_type: metricType, breakdown, access_token: token },
  });
