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

const GRAPH = () => `https://graph.instagram.com/${env.INSTAGRAM_API_VERSION}`;

// Error codes Meta documents as temporary (rate limits, service unavailable, media not ready).
const RETRYABLE_CODES = new Set([1, 2, 4, 17, 32, 341, 368, 613, 9004, 9007, 2207001, 2207003, 2207020, 2207032]);

export class InstagramError extends Error {
  constructor(message, { httpStatus = null, code = null, subcode = null, response = null, retryable = false, tokenInvalid = false, expired = false } = {}) {
    super(message);
    Object.assign(this, { httpStatus, code, subcode, response, retryable, tokenInvalid, expired });
  }
}

async function request(url, { method = 'GET', params = {}, form = null } = {}) {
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
  const u = new URL('https://www.instagram.com/oauth/authorize');
  u.searchParams.set('client_id', env.INSTAGRAM_APP_ID);
  u.searchParams.set('redirect_uri', env.INSTAGRAM_REDIRECT_URI);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', IG_SCOPES.join(','));
  u.searchParams.set('state', state);
  u.searchParams.set('enable_fb_login', '0');
  return u.toString();
}

/** code -> short-lived token -> 60-day long-lived token */
export async function exchangeCode(code) {
  const { data: short } = await request('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    form: {
      client_id: env.INSTAGRAM_APP_ID,
      client_secret: env.INSTAGRAM_APP_SECRET,
      grant_type: 'authorization_code',
      redirect_uri: env.INSTAGRAM_REDIRECT_URI,
      code,
    },
  });
  const { data: long } = await request('https://graph.instagram.com/access_token', {
    params: { grant_type: 'ig_exchange_token', client_secret: env.INSTAGRAM_APP_SECRET, access_token: short.access_token },
  });
  return { accessToken: long.access_token, expiresIn: long.expires_in, scopes: short.permissions };
}

export async function refreshToken(token) {
  const { data } = await request('https://graph.instagram.com/refresh_access_token', {
    params: { grant_type: 'ig_refresh_token', access_token: token },
  });
  return { accessToken: data.access_token, expiresIn: data.expires_in };
}

export async function getProfile(token) {
  const { data } = await request(`${GRAPH()}/me`, {
    params: {
      fields: 'user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count',
      access_token: token,
    },
  });
  return data;
}

export const createContainer = (igUserId, token, fields) =>
  request(`${GRAPH()}/${igUserId}/media`, { method: 'POST', params: { ...fields, access_token: token } });

export const getContainerStatus = (containerId, token) =>
  request(`${GRAPH()}/${containerId}`, { params: { fields: 'status_code,status', access_token: token } });

export const publishContainer = (igUserId, token, creationId) =>
  request(`${GRAPH()}/${igUserId}/media_publish`, { method: 'POST', params: { creation_id: creationId, access_token: token } });

export const getMedia = (mediaId, token, fields = 'id,permalink,media_type,timestamp,like_count,comments_count') =>
  request(`${GRAPH()}/${mediaId}`, { params: { fields, access_token: token } });

export const postComment = (mediaId, token, message) =>
  request(`${GRAPH()}/${mediaId}/comments`, { method: 'POST', params: { message, access_token: token } });

export const getPublishingLimit = (igUserId, token) =>
  request(`${GRAPH()}/${igUserId}/content_publishing_limit`, { params: { fields: 'config,quota_usage', access_token: token } });

export const getMediaInsights = (mediaId, token, metrics) =>
  request(`${GRAPH()}/${mediaId}/insights`, { params: { metric: metrics.join(','), access_token: token } });
