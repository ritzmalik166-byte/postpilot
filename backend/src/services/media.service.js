import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { query, one } from '../config/db.js';
import { randomToken } from '../utils/crypto.js';
import { badRequest } from '../utils/http.js';

export const storageRoot = path.resolve(process.cwd(), env.STORAGE_DIR);
export const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime']);
export const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

async function moveFile(from, to) {
  try { await fs.rename(from, to); } catch { await fs.copyFile(from, to); await fs.unlink(from); }
}

/**
 * Store a temp file in the library. Instagram's API accepts JPEG images only, max 1440px
 * wide, so every image is converted. Videos are stored as-is (MP4/MOV).
 */
export async function storeFile(workspaceId, file) {
  const month = new Date().toISOString().slice(0, 7);
  const dir = path.join(storageRoot, String(workspaceId), month);
  await fs.mkdir(dir, { recursive: true });

  if (IMAGE_TYPES.has(file.mimetype)) {
    const name = `${randomToken(12)}.jpg`;
    const info = await sharp(file.path).rotate().resize({ width: 1440, withoutEnlargement: true }).flatten({ background: '#ffffff' })
      .jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(dir, name));
    await fs.unlink(file.path).catch(() => {});
    return { key: `${workspaceId}/${month}/${name}`, kind: 'image', mime: 'image/jpeg', size: info.size, width: info.width, height: info.height };
  }
  const ext = file.mimetype === 'video/quicktime' ? 'mov' : 'mp4';
  const name = `${randomToken(12)}.${ext}`;
  await moveFile(file.path, path.join(dir, name));
  return { key: `${workspaceId}/${month}/${name}`, kind: 'video', mime: file.mimetype, size: file.size, width: null, height: null };
}

export async function insertMedia(workspaceId, userId, originalName, stored, source = 'upload') {
  const url = `${env.PUBLIC_MEDIA_URL.replace(/\/$/, '')}/${stored.key}`;
  const r = await query(
    `INSERT INTO media_assets (workspace_id, uploaded_by, source, original_name, storage_key, url, kind, mime_type, size_bytes, width, height)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [workspaceId, userId, source, originalName.slice(0, 255), stored.key, url, stored.kind, stored.mime, stored.size, stored.width, stored.height]
  );
  return one('SELECT * FROM media_assets WHERE id = ?', [r.insertId]);
}

const sniff = (buf) => {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(4, 8).toString() === 'ftyp') return buf.subarray(8, 12).toString().startsWith('qt') ? 'video/quicktime' : 'video/mp4';
  return null;
};

/** Download an image/video from a URL (e.g. a file ChatGPT shared) into the library. */
export async function importFromUrl(workspaceId, userId, url, nameHint) {
  let u;
  try { u = new URL(url); } catch { throw badRequest(`Not a valid URL: ${String(url).slice(0, 80)}`); }
  if (!['https:', 'http:'].includes(u.protocol)) throw badRequest('Only http(s) URLs can be imported');
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname) && env.NODE_ENV === 'production') throw badRequest('That address is not allowed');

  const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw badRequest(`Could not download ${u.hostname}${u.pathname.slice(0, 40)} (HTTP ${res.status})`);
  const max = env.MCP_MAX_DOWNLOAD_MB * 1024 * 1024;
  if (Number(res.headers.get('content-length')) > max) throw badRequest(`File is larger than ${env.MCP_MAX_DOWNLOAD_MB} MB`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > max) throw badRequest(`File is larger than ${env.MCP_MAX_DOWNLOAD_MB} MB`);

  const declared = (res.headers.get('content-type') || '').split(';')[0].trim();
  const mimetype = IMAGE_TYPES.has(declared) || VIDEO_TYPES.has(declared) ? declared : sniff(buf);
  if (!mimetype) throw badRequest('Only JPG, PNG, WEBP images and MP4/MOV videos can be imported');

  const tmp = path.join(os.tmpdir(), `pp-${randomToken(8)}`);
  await fs.writeFile(tmp, buf);
  const stored = await storeFile(workspaceId, { path: tmp, mimetype, size: buf.length });
  const name = nameHint || decodeURIComponent(u.pathname.split('/').pop() || '') || `import.${stored.kind === 'image' ? 'jpg' : 'mp4'}`;
  return insertMedia(workspaceId, userId, name, stored, 'url');
}

/** Register a Google Drive video in the library without copying it (it streams to YouTube at publish time). */
export async function upsertDriveMedia(workspaceId, userId, accountId, f) {
  const meta = f.videoMediaMetadata || {};
  await query(
    `INSERT INTO media_assets (workspace_id, uploaded_by, source, drive_file_id, drive_account_id, original_name, storage_key, url, thumbnail_url,
                               kind, mime_type, size_bytes, width, height, duration_ms)
     VALUES (?, ?, 'drive', ?, ?, ?, NULL, ?, ?, 'video', ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE original_name = VALUES(original_name), thumbnail_url = VALUES(thumbnail_url), size_bytes = VALUES(size_bytes),
                             drive_account_id = VALUES(drive_account_id)`,
    [workspaceId, userId, f.id, accountId, f.name.slice(0, 255), f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
      f.thumbnailLink || null, f.mimeType, Number(f.size) || 0, meta.width || null, meta.height || null, Number(meta.durationMillis) || null]
  );
  return one('SELECT * FROM media_assets WHERE workspace_id = ? AND drive_file_id = ?', [workspaceId, f.id]);
}
