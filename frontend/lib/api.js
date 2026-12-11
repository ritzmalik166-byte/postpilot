'use client';

const WS_KEY = 'pp_ws';
let workspaceId = null;

export function getWorkspaceId() {
  if (workspaceId == null && typeof window !== 'undefined') {
    try { workspaceId = Number(localStorage.getItem(WS_KEY)) || null; } catch { /* storage blocked */ }
  }
  return workspaceId;
}

export function setWorkspaceId(id) {
  workspaceId = id;
  try { localStorage.setItem(WS_KEY, String(id)); } catch { /* storage blocked */ }
}

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Uploads skip the Next.js /api proxy: it buffers the body (so progress jumps to 100% at once) and times out
// after 30s. In development this is the API origin; in production leave it empty and route /api/media to the
// API in Nginx, so uploads stay same-origin.
const UPLOAD_ORIGIN = (process.env.NEXT_PUBLIC_UPLOAD_ORIGIN || '').replace(/\/$/, '');

/**
 * Upload FormData with XMLHttpRequest, because fetch cannot report upload progress.
 * onProgress receives { loaded, total } as bytes are sent.
 */
function uploadWithProgress(path, { method, headers, form, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${UPLOAD_ORIGIN}/api${path}`);
    xhr.withCredentials = true;
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress({ loaded: e.loaded, total: e.total }); };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new ApiError(data.error || `Request failed (${xhr.status})`, xhr.status, data.details));
    };
    xhr.onerror = () => reject(new ApiError('Upload failed. Check your connection and try again.', 0));
    xhr.onabort = () => reject(new ApiError('Upload was cancelled.', 0));
    xhr.send(form);
  });
}

/** Call the API through the same-origin /api proxy. Pass `form` (FormData) for uploads, plus `onUploadProgress` to track them.
 *  `workspaceId` targets a brand other than the active one (used right after creating a brand). */
export async function api(path, { method = 'GET', body, form, raw = false, onUploadProgress, workspaceId: wsOverride } = {}) {
  const headers = {};
  const ws = wsOverride || getWorkspaceId();
  if (ws) headers['x-workspace-id'] = String(ws);
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (form && onUploadProgress) return uploadWithProgress(path, { method, headers, form, onProgress: onUploadProgress });

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'include',
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  if (raw) {
    if (!res.ok) throw new ApiError('Download failed', res.status);
    return res;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.details);
  return data;
}

/** Download a CSV export from the API with the workspace header attached. */
export async function downloadCsv(path, filename) {
  const res = await api(path, { raw: true });
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
