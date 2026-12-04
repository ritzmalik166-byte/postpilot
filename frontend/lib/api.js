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

/** Call the API through the same-origin /api proxy. Pass `form` (FormData) for uploads. */
export async function api(path, { method = 'GET', body, form, raw = false } = {}) {
  const headers = {};
  const ws = getWorkspaceId();
  if (ws) headers['x-workspace-id'] = String(ws);
  if (body !== undefined) headers['content-type'] = 'application/json';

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
