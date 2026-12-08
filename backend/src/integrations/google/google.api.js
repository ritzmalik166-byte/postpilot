import { env } from '../../config/env.js';
import { query } from '../../config/db.js';
import { encrypt, decrypt } from '../../utils/crypto.js';

/**
 * One Google connection covers YouTube (upload + read) and Drive (read-only, to import videos).
 * Google access tokens last 1 hour; the refresh token is stored encrypted and used automatically.
 */
export const GOOGLE_SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
];

const RETRYABLE_REASONS = new Set(['backendError', 'internalError', 'rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded']);

export class GoogleError extends Error {
  constructor(message, { httpStatus = null, reason = null, response = null, retryable = false, tokenInvalid = false } = {}) {
    super(message);
    Object.assign(this, { httpStatus, reason, response, retryable, tokenInvalid });
  }
}

async function parseError(res) {
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  const e = json.error || {};
  const reason = e.errors?.[0]?.reason || e.status || (typeof json.error === 'string' ? json.error : null);
  const message = e.message || json.error_description || (typeof json.error === 'string' ? json.error : null) || `Google returned HTTP ${res.status}`;
  return new GoogleError(message, {
    httpStatus: res.status, reason, response: json,
    retryable: res.status >= 500 || res.status === 429 || RETRYABLE_REASONS.has(reason),
    tokenInvalid: res.status === 401 || reason === 'invalid_grant',
  });
}

export async function gfetch(url, { token, method = 'GET', params, json, headers = {}, body, raw = false } = {}) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params || {})) if (v != null) u.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(u, {
      method,
      headers: { ...(token && { authorization: `Bearer ${token}` }), ...(json && { 'content-type': 'application/json' }), ...headers },
      body: json ? JSON.stringify(json) : body,
      signal: AbortSignal.timeout(raw ? 600_000 : 60_000),
    });
  } catch (err) {
    throw new GoogleError(`Network error talking to Google: ${err.message}`, { retryable: true });
  }
  if (!res.ok && !(raw && res.status === 308)) throw await parseError(res);
  if (raw) return res;
  return { data: res.status === 204 ? {} : await res.json(), httpStatus: res.status };
}

// ---- OAuth -------------------------------------------------------------------

export function authorizeUrl(state) {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: env.GOOGLE_REDIRECT_URI, response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '), access_type: 'offline', prompt: 'select_account consent', include_granted_scopes: 'true', state,
  }).toString();
  return u.toString();
}

async function tokenRequest(form) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...form }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export const exchangeCode = (code) => tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: env.GOOGLE_REDIRECT_URI });

/** A valid access token for a stored Google account, refreshing (and saving) it when it is about to expire. */
export async function getAccessToken(account) {
  const fresh = account.token_expires_at && new Date(account.token_expires_at).getTime() - Date.now() > 120_000;
  if (fresh && account.access_token_enc) return decrypt(account.access_token_enc);
  if (!account.refresh_token_enc) throw new GoogleError('No refresh token stored. Reconnect the account.', { tokenInvalid: true });
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: decrypt(account.refresh_token_enc) });
  const enc = encrypt(t.access_token);
  await query('UPDATE social_accounts SET access_token_enc = ?, token_expires_at = NOW(3) + INTERVAL ? SECOND WHERE id = ?', [enc, t.expires_in, account.id]);
  account.access_token_enc = enc;
  account.token_expires_at = new Date(Date.now() + t.expires_in * 1000);
  return t.access_token;
}

// ---- YouTube -----------------------------------------------------------------

const YT = 'https://www.googleapis.com/youtube/v3';

export async function getMyChannel(token) {
  const { data } = await gfetch(`${YT}/channels`, { token, params: { part: 'snippet,statistics', mine: 'true' } });
  if (!data.items?.length) throw new GoogleError('This Google account has no YouTube channel. Create one at youtube.com first.');
  return data.items[0];
}

export async function getVideoStats(token, videoId) {
  const { data } = await gfetch(`${YT}/videos`, { token, params: { part: 'statistics,status', id: videoId } });
  return data.items?.[0] || null;
}

/** Start a resumable upload session; returns the session URL. */
export async function startResumableUpload(token, metadata, { size, mimeType }) {
  const res = await gfetch('https://www.googleapis.com/upload/youtube/v3/videos', {
    token, method: 'POST', raw: true, json: metadata,
    params: { uploadType: 'resumable', part: 'snippet,status' },
    headers: { 'x-upload-content-length': String(size), 'x-upload-content-type': mimeType },
  });
  const location = res.headers.get('location');
  if (!location) throw new GoogleError('YouTube did not return an upload session', { retryable: true });
  return location;
}

/** Upload one chunk. Returns { done, video } (video when the last chunk completes). */
export async function uploadChunk(sessionUrl, chunk, start, total) {
  const end = start + chunk.length - 1;
  const res = await gfetch(sessionUrl, {
    method: 'PUT', raw: true, body: chunk,
    headers: { 'content-length': String(chunk.length), 'content-range': `bytes ${start}-${end}/${total}` },
  });
  if (res.status === 308) return { done: false };
  return { done: true, video: await res.json() };
}

// ---- Drive -------------------------------------------------------------------

const DRIVE = 'https://www.googleapis.com/drive/v3';
const VIDEO_FIELDS = 'id,name,description,mimeType,size,createdTime,modifiedTime,thumbnailLink,webViewLink,videoMediaMetadata';

export async function getDriveFolder(token, folderId) {
  const { data } = await gfetch(`${DRIVE}/files/${folderId}`, { token, params: { fields: 'id,name,mimeType', supportsAllDrives: 'true' } });
  if (data.mimeType !== 'application/vnd.google-apps.folder') throw new GoogleError('That link is a file, not a folder.');
  return data;
}

export async function listDriveVideos(token, folderId) {
  const files = [];
  let pageToken;
  do {
    const { data } = await gfetch(`${DRIVE}/files`, {
      token,
      params: {
        q: `'${folderId}' in parents and mimeType contains 'video/' and trashed = false`,
        fields: `nextPageToken,files(${VIDEO_FIELDS})`, orderBy: 'createdTime', pageSize: '200', pageToken,
        supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
      },
    });
    files.push(...(data.files || []));
    pageToken = data.nextPageToken;
  } while (pageToken && files.length < 1000);
  return files;
}

export async function getDriveFile(token, fileId) {
  const { data } = await gfetch(`${DRIVE}/files/${fileId}`, { token, params: { fields: VIDEO_FIELDS, supportsAllDrives: 'true' } });
  return data;
}

/** Streaming download of a Drive file (returns the fetch Response). */
export const downloadDriveFile = (token, fileId) =>
  gfetch(`${DRIVE}/files/${fileId}`, { token, raw: true, params: { alt: 'media', supportsAllDrives: 'true' } });

/** Accepts a Drive folder URL or a bare id. */
export function parseFolderId(input) {
  const s = String(input).trim();
  const m = s.match(/\/folders\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/^([\w-]{10,})$/);
  return m ? m[1] : null;
}
