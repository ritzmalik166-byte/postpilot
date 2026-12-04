import { Router } from 'express';
import { z } from 'zod';
import { query, transaction } from '../config/db.js';
import { requireWorkspace } from '../middleware/auth.js';
import { ah, parse } from '../utils/http.js';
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

router.get('/current/members', requireWorkspace('viewer'), ah(async (req, res) => {
  const members = await query(
    `SELECT u.id, u.name, u.email, u.avatar_url, m.role, m.created_at
       FROM workspace_members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY m.created_at`,
    [req.workspace.id]
  );
  res.json({ members });
}));

export default router;
