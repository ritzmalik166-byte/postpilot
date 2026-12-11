import { env } from '../../config/env.js';
import { query } from '../../config/db.js';
import { encrypt, decrypt } from '../../utils/crypto.js';

/**
 * LinkedIn REST API (api.linkedin.com/rest, versioned with the LinkedIn-Version header).
 * Company Pages need the Community Management API product; a member's own profile needs w_member_social.
 */
const REST = 'https://api.linkedin.com/rest';
const OAUTH = 'https://www.linkedin.com/oauth/v2';

export const linkedinScopes = () => env.LINKEDIN_SCOPES.split(/[\s,]+/).filter(Boolean);
const hasScope = (granted, s) => String(granted || '').split(/[\s,]+/).includes(s);

export class LinkedInError extends Error {
  constructor(message, { httpStatus = null, code = null, response = null, retryable = false, tokenInvalid = false } = {}) {
    super(message);
    Object.assign(this, { httpStatus, code, response, retryable, tokenInvalid });
  }
}

const headers = (token, extra = {}) => ({
  authorization: `Bearer ${token}`,
  'linkedin-version': env.LINKEDIN_API_VERSION,
  'x-restli-protocol-version': '2.0.0',
  ...extra,
});

async function toError(res) {
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  const msg = json.message || json.error_description || json.error || `LinkedIn returned HTTP ${res.status}`;
  return new LinkedInError(msg, {
    httpStatus: res.status, code: json.serviceErrorCode ?? json.code ?? null, response: json,
    retryable: res.status === 429 || res.status >= 500,
    tokenInvalid: res.status === 401,
  });
}

/** JSON call to the REST API. Returns { data, headers, httpStatus }. */
export async function li(token, method, path, { params, json } = {}) {
  const u = new URL(path.startsWith('http') ? path : `${REST}${path}`);
  for (const [k, v] of Object.entries(params || {})) if (v != null) u.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(u, {
      method,
      headers: headers(token, json ? { 'content-type': 'application/json' } : {}),
      body: json ? JSON.stringify(json) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    throw new LinkedInError(`Network error talking to LinkedIn: ${err.message}`, { retryable: true });
  }
  if (!res.ok) throw await toError(res);
  const text = await res.text();
  return { data: text ? JSON.parse(text) : {}, headers: res.headers, httpStatus: res.status };
}

// ---- OAuth -------------------------------------------------------------------

export function authorizeUrl(state) {
  const u = new URL(`${OAUTH}/authorization`);
  u.search = new URLSearchParams({
    response_type: 'code', client_id: env.LINKEDIN_CLIENT_ID, redirect_uri: env.LINKEDIN_REDIRECT_URI,
    state, scope: linkedinScopes().join(' '),
  }).toString();
  return u.toString();
}

async function tokenRequest(form) {
  let res;
  try {
    res = await fetch(`${OAUTH}/accessToken`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env.LINKEDIN_CLIENT_ID, client_secret: env.LINKEDIN_CLIENT_SECRET, ...form }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new LinkedInError(`Network error talking to LinkedIn: ${err.message}`, { retryable: true });
  }
  if (!res.ok) {
    const e = await toError(res);
    if (res.status === 400 || res.status === 401) e.tokenInvalid = true;
    throw e;
  }
  return res.json(); // { access_token, expires_in, refresh_token?, refresh_token_expires_in?, scope }
}

export const exchangeCode = (code) => tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: env.LINKEDIN_REDIRECT_URI });
export const refreshAccessToken = (refreshToken) => tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });

/** A valid access token for a stored account, refreshing (and saving) it when it is close to expiry. */
export async function getAccessToken(account) {
  const msLeft = account.token_expires_at ? new Date(account.token_expires_at).getTime() - Date.now() : 0;
  if (account.access_token_enc && msLeft > 24 * 3600_000) return decrypt(account.access_token_enc);
  if (!account.refresh_token_enc) {
    if (account.access_token_enc && msLeft > 0) return decrypt(account.access_token_enc);
    throw new LinkedInError('The LinkedIn sign-in has expired. Reconnect the account.', { tokenInvalid: true });
  }
  const t = await refreshAccessToken(decrypt(account.refresh_token_enc));
  const enc = encrypt(t.access_token);
  await query(
    `UPDATE social_accounts SET access_token_enc = ?, refresh_token_enc = COALESCE(?, refresh_token_enc),
            token_expires_at = NOW(3) + INTERVAL ? SECOND WHERE id = ?`,
    [enc, t.refresh_token ? encrypt(t.refresh_token) : null, t.expires_in, account.id]
  );
  account.access_token_enc = enc;
  account.token_expires_at = new Date(Date.now() + t.expires_in * 1000);
  return t.access_token;
}

// ---- Profiles and Pages --------------------------------------------------------

const idOf = (urn) => String(urn).split(':').pop();

/** The signed-in member: { id, name, avatar }. Works with OpenID Connect or r_basicprofile. */
export async function getMember(token, grantedScopes) {
  if (hasScope(grantedScopes, 'openid')) {
    const { data } = await li(token, 'GET', 'https://api.linkedin.com/v2/userinfo');
    return { id: data.sub, name: data.name || [data.given_name, data.family_name].filter(Boolean).join(' '), avatar: data.picture || null };
  }
  const { data } = await li(token, 'GET', '/me');
  const name = [data.localizedFirstName, data.localizedLastName].filter(Boolean).join(' ');
  return { id: data.id, name: name || 'LinkedIn member', avatar: null };
}

/** Company Pages the member can post to (Administrator or Content admin). */
export async function getAdminPages(token) {
  const { data } = await li(token, 'GET', '/organizationAcls', { params: { q: 'roleAssignee', state: 'APPROVED', count: 100 } });
  const ids = [...new Set((data.elements || [])
    .filter((e) => ['ADMINISTRATOR', 'CONTENT_ADMINISTRATOR'].includes(e.role))
    .map((e) => idOf(e.organization || e.organizationTarget)))];
  const pages = [];
  for (const id of ids) {
    try { pages.push(await getPage(token, id)); } catch { pages.push({ id, name: `Page ${id}`, vanity: null, avatar: null, followers: null }); }
  }
  return pages;
}

export async function getPage(token, id) {
  const { data } = await li(token, 'GET', `/organizations/${id}`);
  let followers = null;
  try {
    const { data: n } = await li(token, 'GET', `/networkSizes/${encodeURIComponent(`urn:li:organization:${id}`)}`, { params: { edgeType: 'COMPANY_FOLLOWED_BY_MEMBER' } });
    followers = n.firstDegreeSize ?? null;
  } catch { /* follower count needs extra access on some apps */ }
  return { id: String(id), name: data.localizedName || data.name?.localized?.en_US || `Page ${id}`, vanity: data.vanityName || null, avatar: null, followers };
}

/** Everything one sign-in can post as: the member's profile (if allowed) and their Pages. */
export async function getChoices(token, grantedScopes) {
  const choices = [];
  let member = null;
  try { member = await getMember(token, grantedScopes); } catch { /* profile read not granted */ }
  if (member && hasScope(grantedScopes, 'w_member_social')) {
    choices.push({ key: `person:${member.id}`, type: 'PERSON', externalId: `person:${member.id}`, name: member.name, username: member.name, avatar: member.avatar, followers: null });
  }
  if (hasScope(grantedScopes, 'w_organization_social') || hasScope(grantedScopes, 'rw_organization_admin')) {
    for (const p of await getAdminPages(token)) {
      choices.push({ key: `org:${p.id}`, type: 'PAGE', externalId: `org:${p.id}`, name: p.name, username: p.vanity || p.name, avatar: p.avatar, followers: p.followers });
    }
  }
  return { member, choices };
}

/** external_id is "org:123" or "person:abc" -> the author URN used in posts. */
export const authorUrn = (externalId) => {
  const [kind, id] = String(externalId).split(':');
  return kind === 'org' ? `urn:li:organization:${id}` : `urn:li:person:${id}`;
};

// ---- Media upload ----------------------------------------------------------------

export async function readBytes(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(600_000) });
  if (!res.ok) throw new LinkedInError(`Could not read the media file (HTTP ${res.status})`, { retryable: true });
  return Buffer.from(await res.arrayBuffer());
}

async function putBytes(uploadUrl, body, token) {
  let res;
  try {
    res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'content-type': 'application/octet-stream', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body, signal: AbortSignal.timeout(600_000),
    });
  } catch (err) {
    throw new LinkedInError(`Network error uploading to LinkedIn: ${err.message}`, { retryable: true });
  }
  if (!res.ok) throw await toError(res);
  return res.headers.get('etag');
}

/** Upload one image and return its URN (urn:li:image:...). */
export async function uploadImage(token, owner, mediaUrl) {
  const { data } = await li(token, 'POST', '/images', { params: { action: 'initializeUpload' }, json: { initializeUploadRequest: { owner } } });
  const { uploadUrl, image } = data.value;
  await putBytes(uploadUrl, await readBytes(mediaUrl), token);
  return image;
}

/** Upload a PDF as a LinkedIn document and return its URN (urn:li:document:...). */
export async function uploadDocument(token, owner, pdf) {
  const { data } = await li(token, 'POST', '/documents', { params: { action: 'initializeUpload' }, json: { initializeUploadRequest: { owner } } });
  const { uploadUrl, document } = data.value;
  await putBytes(uploadUrl, pdf, token);
  return document;
}

/** Document status: WAITING_UPLOAD | PROCESSING | AVAILABLE | PROCESSING_FAILED */
export async function documentStatus(token, documentUrn) {
  const { data } = await li(token, 'GET', `/documents/${encodeURIComponent(documentUrn)}`);
  return data.status;
}

/** Upload one video in the parts LinkedIn asks for, finalize, and return its URN (urn:li:video:...). */
export async function uploadVideo(token, owner, mediaUrl) {
  const bytes = await readBytes(mediaUrl);
  const { data } = await li(token, 'POST', '/videos', {
    params: { action: 'initializeUpload' },
    json: { initializeUploadRequest: { owner, fileSizeBytes: bytes.length, uploadCaptions: false, uploadThumbnail: false } },
  });
  const { video, uploadToken = '', uploadInstructions = [] } = data.value;
  const etags = [];
  for (const ins of uploadInstructions) {
    etags.push(await putBytes(ins.uploadUrl, bytes.subarray(ins.firstByte, ins.lastByte + 1)));
  }
  await li(token, 'POST', '/videos', { params: { action: 'finalizeUpload' }, json: { finalizeUploadRequest: { video, uploadToken, uploadedPartIds: etags } } });
  return { video, size: bytes.length };
}

/** Video status: PROCESSING | AVAILABLE | PROCESSING_FAILED | WAITING_UPLOAD */
export async function videoStatus(token, videoUrn) {
  const { data } = await li(token, 'GET', `/videos/${encodeURIComponent(videoUrn)}`);
  return data.status;
}

// ---- Posts -------------------------------------------------------------------------

/**
 * Plain text -> LinkedIn "little text". Reserved characters must be escaped, and
 * #hashtags become hashtag entities so they stay clickable.
 */
export function toCommentary(text = '') {
  const escaped = String(text).replace(/[\\|{}@[\]()<>*_~#]/g, (c) => `\\${c}`);
  return escaped.replace(/(^|\s)\\#([\p{L}\p{M}\p{N}_]+)/gu, (_m, pre, tag) => `${pre}{hashtag|\\#|${tag}}`);
}

/** Create the post. Returns its URN (urn:li:share:... or urn:li:ugcPost:...). */
export async function createPost(token, { author, text, content }) {
  const r = await li(token, 'POST', '/posts', {
    json: {
      author, commentary: toCommentary(text), visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(content ? { content } : {}),
      lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false,
    },
  });
  return { urn: r.headers.get('x-restli-id') || r.headers.get('x-linkedin-id'), httpStatus: r.httpStatus };
}

export const permalink = (urn) => `https://www.linkedin.com/feed/update/${urn}/`;

/** Likes / comments / impressions for one post. Page posts get full statistics. */
export async function postStats(token, externalId, postUrn) {
  const out = {};
  if (String(externalId).startsWith('org:')) {
    try {
      const param = postUrn.includes(':ugcPost:') ? 'ugcPosts' : 'shares';
      const { data } = await li(token, 'GET', `/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${encodeURIComponent(authorUrn(externalId))}&${param}=List(${encodeURIComponent(postUrn)})`);
      const s = data.elements?.[0]?.totalShareStatistics || {};
      Object.assign(out, {
        impressions: s.impressionCount ?? 0, reach: s.uniqueImpressionsCount ?? 0, clicks: s.clickCount ?? 0,
        likes: s.likeCount ?? 0, comments: s.commentCount ?? 0, shares: s.shareCount ?? 0,
      });
      return out;
    } catch { /* fall back to social actions */ }
  }
  const { data } = await li(token, 'GET', `/socialActions/${encodeURIComponent(postUrn)}`);
  return { likes: data.likesSummary?.totalLikes ?? 0, comments: data.commentsSummary?.aggregatedTotalComments ?? data.commentsSummary?.totalFirstLevelComments ?? 0 };
}
