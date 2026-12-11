import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query, one } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { ah, parse, badRequest, notFound } from '../utils/http.js';
import { logActivity } from '../services/activity.js';
import { AI_CLIENTS } from '../services/aiClients.js';
import { apiLimits, hasApiAccess, monthUsage, quotaResetsAt } from '../services/apiPlans.js';
import { forbidden } from '../utils/http.js';
import { scanSource } from '../services/driveImport.service.js';
import { getAccessToken, getDriveFolder, parseFolderId } from '../integrations/google/google.api.js';
import { simulatedDriveFolder } from '../integrations/google/drive.simulator.js';

const router = Router();
const connectorUrl = (key) => `${env.PUBLIC_API_URL.replace(/\/$/, '')}/mcp/${key}`;

// ---- AI connector keys (ChatGPT, Claude, Lovable and any other MCP client) ---------------------------------------------------

router.get('/keys', requireWorkspace('admin'), ah(async (req, res) => {
  const keys = await query(
    `SELECT k.id, k.name, k.key_prefix, k.client, k.client_name, k.connected_at, k.can_schedule, k.last_used_at, k.revoked_at, k.created_at, u.name AS created_by_name
       FROM api_keys k LEFT JOIN users u ON u.id = k.created_by WHERE k.workspace_id = ? AND k.kind = 'connector' ORDER BY k.revoked_at IS NULL DESC, k.id DESC`,
    [req.workspace.id]);
  res.json({ keys, mcpBase: `${env.PUBLIC_API_URL.replace(/\/$/, '')}/mcp/` });
}));

/** The full key is shown once. Only its hash is stored. */
router.post('/keys', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({
    name: z.string().trim().min(2).max(80).optional(),
    client: z.enum(Object.keys(AI_CLIENTS)).default('chatgpt'), // which tool the link is for; corrected when the tool connects
    canSchedule: z.boolean().default(true),
  }), req.body);
  body.name ||= AI_CLIENTS[body.client];
  const key = `pp_${randomToken(24)}`;
  const r = await query(
    'INSERT INTO api_keys (workspace_id, created_by, name, client, key_hash, key_prefix, can_schedule) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.workspace.id, req.user.id, body.name, body.client, sha256(key), key.slice(0, 10), body.canSchedule ? 1 : 0]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'integration', action: 'connector.created', entityType: 'api_key', entityId: r.insertId, summary: `Created connector link "${body.name}"`, meta: { canSchedule: body.canSchedule, client: body.client }, req });
  res.status(201).json({ id: r.insertId, key, connectorUrl: connectorUrl(key) });
}));

router.delete('/keys/:id', requireWorkspace('admin'), ah(async (req, res) => {
  const k = await one('SELECT * FROM api_keys WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!k) throw notFound('Key not found');
  await query('UPDATE api_keys SET revoked_at = NOW(3) WHERE id = ? AND revoked_at IS NULL', [k.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'integration', action: 'connector.revoked', entityType: 'api_key', entityId: k.id, summary: `Revoked connector link "${k.name}"`, req });
  res.json({ ok: true });
}));

// ---- Developer API keys (public REST API at /api/v1) ---------------------------

const apiBase = () => `${env.PUBLIC_API_URL.replace(/\/$/, '')}/api/v1`;

router.get('/api-keys', requireWorkspace('admin'), ah(async (req, res) => {
  const keys = await query(
    `SELECT k.id, k.name, k.key_prefix, k.can_schedule AS can_write, k.last_used_at, k.revoked_at, k.created_at, u.name AS created_by_name,
            (SELECT COALESCE(SUM(g.requests), 0) FROM api_usage g WHERE g.api_key_id = k.id AND g.day >= DATE_FORMAT(UTC_DATE(), '%Y-%m-01')) AS used_this_month
       FROM api_keys k LEFT JOIN users u ON u.id = k.created_by WHERE k.workspace_id = ? AND k.kind = 'api' ORDER BY k.revoked_at IS NULL DESC, k.id DESC`,
    [req.workspace.id]);
  const limits = apiLimits(req.workspace.plan);
  res.json({
    keys: keys.map((k) => ({ ...k, can_write: Boolean(k.can_write), used_this_month: Number(k.used_this_month) })),
    baseUrl: apiBase(), plan: req.workspace.plan, hasAccess: hasApiAccess(req.workspace.plan),
    usage: { used: await monthUsage(req.workspace.id), perMonth: limits.perMonth, perMinute: limits.perMinute, resetsAt: quotaResetsAt() },
  });
}));

/** The full key is shown once. Only its hash is stored. */
router.post('/api-keys', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({ name: z.string().trim().min(2).max(80), canWrite: z.boolean().default(false) }), req.body);
  if (!hasApiAccess(req.workspace.plan)) throw forbidden('The Developer API comes with a paid plan. Upgrade under Plans & billing to create API keys.');
  const key = `pp_api_${randomToken(30)}`;
  const r = await query(
    "INSERT INTO api_keys (workspace_id, created_by, name, kind, key_hash, key_prefix, can_schedule) VALUES (?, ?, ?, 'api', ?, ?, ?)",
    [req.workspace.id, req.user.id, body.name, sha256(key), key.slice(0, 14), body.canWrite ? 1 : 0]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'integration', action: 'api_key.created', entityType: 'api_key', entityId: r.insertId, summary: `Created API key "${body.name}" (${body.canWrite ? 'read and write' : 'read only'})`, req });
  res.status(201).json({ id: r.insertId, key, baseUrl: apiBase() });
}));

// ---- Google Drive folders -> YouTube ------------------------------------------

const SOURCE_FIELDS = `d.id, d.social_account_id, d.folder_id, d.folder_name, d.default_time, d.privacy, d.enabled, d.last_scanned_at, d.last_result,
  d.created_at, a.username AS channel_name, a.avatar_url AS channel_avatar, a.status AS channel_status, a.is_simulated`;

router.get('/drive-sources', requireWorkspace('viewer'), ah(async (req, res) => {
  const sources = await query(
    `SELECT ${SOURCE_FIELDS}, (SELECT COUNT(*) FROM drive_imports i WHERE i.drive_source_id = d.id) AS imported_total
       FROM drive_sources d JOIN social_accounts a ON a.id = d.social_account_id WHERE d.workspace_id = ? ORDER BY d.id`, [req.workspace.id]);
  res.json({ sources: sources.map((s) => ({ ...s, last_result: typeof s.last_result === 'string' ? JSON.parse(s.last_result) : s.last_result })), scanMinutes: env.DRIVE_SCAN_MINUTES });
}));

router.get('/drive-sources/:id/imports', requireWorkspace('viewer'), ah(async (req, res) => {
  const src = await one('SELECT id FROM drive_sources WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!src) throw notFound('Folder not found');
  const imports = await query(
    `SELECT i.drive_file_id, i.file_name, i.outcome, i.reason, i.imported_at, i.post_id, p.status AS post_status, p.scheduled_at
       FROM drive_imports i LEFT JOIN posts p ON p.id = i.post_id WHERE i.drive_source_id = ? ORDER BY i.imported_at DESC LIMIT 100`, [src.id]);
  res.json({ imports });
}));

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, e.g. 18:00');

router.post('/drive-sources', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({
    accountId: z.number().int().positive(),
    folder: z.string().trim().min(5, 'Paste the Drive folder link'),
    defaultTime: time.default('18:00'),
    privacy: z.enum(['public', 'unlisted', 'private']).default('public'),
  }), req.body);
  const account = await one("SELECT * FROM social_accounts WHERE id = ? AND workspace_id = ? AND platform = 'youtube' AND status = 'active'", [body.accountId, req.workspace.id]);
  if (!account) throw badRequest('Choose a connected YouTube channel');
  const folderId = parseFolderId(body.folder);
  if (!folderId) throw badRequest('That does not look like a Google Drive folder link');

  let folder;
  try {
    folder = account.is_simulated ? simulatedDriveFolder(folderId) : await getDriveFolder(await getAccessToken(account), folderId);
  } catch (err) {
    throw badRequest(`Could not open that folder with ${account.username}'s Google account: ${err.message}. Share the folder with that account and try again.`);
  }
  const r = await query(
    `INSERT INTO drive_sources (workspace_id, social_account_id, folder_id, folder_name, default_time, privacy, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [req.workspace.id, account.id, folderId, folder.name.slice(0, 255), body.defaultTime, body.privacy, req.user.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'integration', action: 'drive.folder_added', entityType: 'drive_source', entityId: r.insertId, summary: `Watching Drive folder "${folder.name}" for ${account.username}`, req });
  const result = await scanSource(r.insertId, { userId: req.user.id, req });
  res.status(201).json({ id: r.insertId, result });
}));

router.patch('/drive-sources/:id', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({ enabled: z.boolean().optional(), defaultTime: time.optional(), privacy: z.enum(['public', 'unlisted', 'private']).optional() }), req.body);
  const src = await one('SELECT * FROM drive_sources WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!src) throw notFound('Folder not found');
  await query('UPDATE drive_sources SET enabled = COALESCE(?, enabled), default_time = COALESCE(?, default_time), privacy = COALESCE(?, privacy) WHERE id = ?',
    [body.enabled == null ? null : Number(body.enabled), body.defaultTime ?? null, body.privacy ?? null, src.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'integration', action: 'drive.folder_updated', entityType: 'drive_source', entityId: src.id, summary: `Updated Drive folder "${src.folder_name}"`, meta: { before: { enabled: !!src.enabled, defaultTime: src.default_time, privacy: src.privacy }, after: body }, req });
  res.json({ ok: true });
}));

router.post('/drive-sources/:id/scan', requireWorkspace('editor'), ah(async (req, res) => {
  const src = await one('SELECT id FROM drive_sources WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!src) throw notFound('Folder not found');
  res.json({ result: await scanSource(src.id, { userId: req.user.id, req }) });
}));

router.delete('/drive-sources/:id', requireWorkspace('admin'), ah(async (req, res) => {
  const src = await one('SELECT * FROM drive_sources WHERE id = ? AND workspace_id = ?', [req.params.id, req.workspace.id]);
  if (!src) throw notFound('Folder not found');
  await query('DELETE FROM drive_sources WHERE id = ?', [src.id]);
  await logActivity({ workspaceId: req.workspace.id, userId: req.user.id, category: 'integration', action: 'drive.folder_removed', entityType: 'drive_source', entityId: src.id, summary: `Stopped watching Drive folder "${src.folder_name}". Already imported posts are kept.`, req });
  res.json({ ok: true });
}));

export default router;
