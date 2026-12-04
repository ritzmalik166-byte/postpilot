import { Router } from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, badRequest, conflict, notFound } from '../utils/http.js';
import { logActivity } from '../services/activity.js';
import { storageRoot, storeFile, insertMedia, IMAGE_TYPES, VIDEO_TYPES } from '../services/media.service.js';

const router = Router();
export { storageRoot };

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES.has(file.mimetype) || VIDEO_TYPES.has(file.mimetype)) return cb(null, true);
    cb(badRequest(`${file.originalname}: only JPG, PNG, WEBP, HEIC images and MP4/MOV videos are supported`));
  },
});

router.get('/', requireWorkspace('viewer'), ah(async (req, res) => {
  const kind = ['image', 'video'].includes(req.query.kind) ? req.query.kind : null;
  const media = await query(
    `SELECT m.*, (SELECT COUNT(*) FROM post_media pm WHERE pm.media_id = m.id) AS used_in
       FROM media_assets m WHERE m.workspace_id = ? ${kind ? 'AND m.kind = ?' : ''} ORDER BY m.created_at DESC LIMIT 300`,
    kind ? [req.workspace.id, kind] : [req.workspace.id]
  );
  res.json({ media });
}));

router.post('/', requireWorkspace('editor'), upload.array('files', 10), ah(async (req, res) => {
  if (!req.files?.length) throw badRequest('Choose at least one file');
  const created = [];
  for (const file of req.files) {
    created.push(await insertMedia(req.workspace.id, req.user.id, file.originalname, await storeFile(req.workspace.id, file)));
  }
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'media', action: 'media.uploaded', summary: `Uploaded ${created.length} file(s)`, meta: { ids: created.map((m) => m.id) }, req });
  res.status(201).json({ media: created });
}));

router.delete('/:id', requireWorkspace('editor'), ah(async (req, res) => {
  const m = await one('SELECT * FROM media_assets WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!m) throw notFound('File not found');
  const used = await one('SELECT COUNT(*) AS n FROM post_media WHERE media_id = ?', [m.id]);
  if (used.n > 0) throw conflict('This file is used in a post. Remove it from the post first.');
  await query('DELETE FROM media_assets WHERE id = ?', [m.id]);
  if (m.storage_key) await fs.unlink(path.join(storageRoot, m.storage_key)).catch(() => {});
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'media', action: 'media.deleted', entityType: 'media', entityId: m.id, summary: `Deleted ${m.original_name}`, req });
  res.json({ ok: true });
}));

export default router;
