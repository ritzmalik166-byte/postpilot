import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query, one, transaction } from '../config/db.js';
import { randomToken } from '../utils/crypto.js';
import { storageRoot } from '../services/media.service.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, parse, badRequest } from '../utils/http.js';
import { logActivity } from '../services/activity.js';
import { listWorkspaces } from './auth.routes.js';

const router = Router();

const tz = z.string().max(64).refine((v) => {
  try { Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; }
}, 'Unknown time zone');

router.get('/', ah(async (req, res) => {
  res.json({ workspaces: await listWorkspaces(req.user.id) });
}));

router.post('/', ah(async (req, res) => {
  const body = parse(z.object({ name: z.string().trim().min(2).max(120), timezone: tz.default('Asia/Kolkata') }), req.body);
  const id = await transaction(async (conn) => {
    const w = await query('INSERT INTO workspaces (name, timezone, owner_id) VALUES (?, ?, ?)', [body.name, body.timezone, req.user.id], conn);
    await query("INSERT INTO workspace_members (workspace_id, user_id, role) VALUES (?, ?, 'owner')", [w.insertId, req.user.id], conn);
    return w.insertId;
  });
  await logActivity({ workspaceId: id, userId: req.user.id, category: 'workspace', action: 'workspace.created', entityType: 'workspace', entityId: id, summary: `Created workspace "${body.name}"`, req });
  res.status(201).json({ workspaces: await listWorkspaces(req.user.id), id });
}));

router.patch('/current', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({ name: z.string().trim().min(2).max(120).optional(), timezone: tz.optional() }), req.body);
  const before = { name: req.workspace.name, timezone: req.workspace.timezone };
  await query('UPDATE workspaces SET name = COALESCE(?, name), timezone = COALESCE(?, timezone) WHERE id = ?', [body.name ?? null, body.timezone ?? null, req.workspace.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'workspace', action: 'workspace.updated', entityType: 'workspace', entityId: req.workspace.id, summary: 'Updated workspace settings', meta: { before, after: body }, req });
  res.json({ workspaces: await listWorkspaces(req.user.id) });
}));

const logoUpload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(file.mimetype)
    ? cb(null, true) : cb(badRequest('Use a JPG, PNG or WEBP image'))),
});
const logoDir = path.join(storageRoot, 'brands');
const logoUrl = (name) => `${env.PUBLIC_MEDIA_URL.replace(/\/$/, '')}/brands/${name}`;
async function removeOldLogo(url) {
  if (url?.startsWith(logoUrl(''))) await fs.unlink(path.join(logoDir, path.basename(url))).catch(() => {});
}

/** Brand logo: square 256px WEBP (transparency kept), stored under {STORAGE_DIR}/brands and served from /media/brands. */
router.post('/current/logo', requireWorkspace('admin'), logoUpload.single('logo'), ah(async (req, res) => {
  if (!req.file) throw badRequest('Choose an image');
  await fs.mkdir(logoDir, { recursive: true });
  const name = `${req.workspace.id}-${randomToken(8)}.webp`;
  try {
    await sharp(req.file.path).rotate().resize(256, 256, { fit: 'cover' }).webp({ quality: 88 }).toFile(path.join(logoDir, name));
  } catch {
    throw badRequest('That image could not be read. Try a JPG or PNG.');
  } finally {
    await fs.unlink(req.file.path).catch(() => {});
  }
  await query('UPDATE workspaces SET logo_url = ? WHERE id = ?', [logoUrl(name), req.workspace.id]);
  await removeOldLogo(req.workspace.logo_url);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'workspace', action: 'workspace.logo_updated', entityType: 'workspace', entityId: req.workspace.id, summary: 'Updated the brand logo', req });
  res.json({ workspaces: await listWorkspaces(req.user.id) });
}));

router.delete('/current/logo', requireWorkspace('admin'), ah(async (req, res) => {
  const old = await one('SELECT logo_url FROM workspaces WHERE id = ?', [req.workspace.id]);
  await query('UPDATE workspaces SET logo_url = NULL WHERE id = ?', [req.workspace.id]);
  await removeOldLogo(old?.logo_url);
  res.json({ workspaces: await listWorkspaces(req.user.id) });
}));

router.get('/current/members', requireWorkspace('viewer'), ah(async (req, res) => {
  const members = await query(
    `SELECT u.id, u.name, u.email, u.avatar_url, m.role, m.created_at
       FROM workspace_members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY m.created_at`,
    [req.workspace.id]
  );
  res.json({ members });
}));

export default router;
