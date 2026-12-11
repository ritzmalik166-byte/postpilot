import { env } from '../config/env.js';
import { one } from '../config/db.js';
import { sha256 } from '../utils/crypto.js';
import { forbidden, unauthorized, badRequest } from '../utils/http.js';

/** Resolve the session cookie to req.user. */
export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[env.SESSION_COOKIE_NAME];
    if (!token) throw unauthorized();
    const row = await one(
      `SELECT s.id AS session_id, u.id, u.name, u.email, u.phone, u.avatar_url, u.timezone, u.is_superadmin, u.job_title, u.company, u.onboarded_at
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > NOW(3) AND u.is_active = 1`,
      [sha256(token)]
    );
    if (!row) throw unauthorized('Your session has expired. Please sign in again.');
    const { session_id: sessionId, ...user } = row;
    req.user = { ...user, is_superadmin: Boolean(user.is_superadmin) };
    req.sessionId = sessionId;
    next();
  } catch (err) {
    next(err);
  }
}

const RANK = { viewer: 1, editor: 2, admin: 3, owner: 4 };

/**
 * Resolve the active workspace from the X-Workspace-Id header and check membership.
 * minRole: the lowest role allowed (viewer < editor < admin < owner).
 */
export function requireWorkspace(minRole = 'viewer') {
  return async (req, _res, next) => {
    try {
      const id = parseInt(req.get('x-workspace-id') || req.query.workspaceId, 10);
      if (!id) throw badRequest('No workspace selected');
      const ws = await one(
        `SELECT w.id, w.name, w.logo_url, w.timezone, IF(w.plan_until IS NOT NULL AND w.plan_until < NOW(3), 'free', w.plan) AS plan, w.suspended_at, m.role
           FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id
          WHERE w.id = ? AND m.user_id = ?`,
        [id, req.user.id]
      );
      if (!ws) throw forbidden('You are not a member of this workspace');
      if (ws.suspended_at) throw forbidden('This workspace is suspended. Contact the PostPilot admin.');
      if (RANK[ws.role] < RANK[minRole]) throw forbidden(`This needs the ${minRole} role or higher`);
      req.workspace = ws;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Platform admins only (the /admin panel). Use after requireAuth. */
export function requireSuperadmin(req, _res, next) {
  next(req.user?.is_superadmin ? undefined : forbidden('Only PostPilot admins can open this'));
}
