import { query } from '../config/db.js';
import { logger } from '../config/logger.js';
import { clientInfo } from '../utils/http.js';

/**
 * Append one entry to the audit trail. Never throws: a logging failure must not break the action.
 * Tokens and passwords must never be passed in meta.
 */
export async function logActivity({ workspaceId = null, userId = null, category, action, entityType = null, entityId = null, summary = null, meta = null, req = null }) {
  const { ip, userAgent } = clientInfo(req);
  try {
    await query(
      `INSERT INTO activity_logs (workspace_id, user_id, category, action, entity_type, entity_id, summary, meta, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [workspaceId, userId, category, action, entityType, entityId == null ? null : String(entityId), summary?.slice(0, 500) ?? null, meta ? JSON.stringify(meta) : null, ip, userAgent]
    );
  } catch (err) {
    logger.error({ err: err.message, action }, 'Could not write activity log');
  }
}

export async function notify(workspaceId, { level = 'info', title, body = null, link = null }) {
  try {
    await query('INSERT INTO notifications (workspace_id, level, title, body, link) VALUES (?, ?, ?, ?, ?)',
      [workspaceId, level, title.slice(0, 190), body?.slice(0, 1000) ?? null, link]);
  } catch (err) {
    logger.error({ err: err.message }, 'Could not write notification');
  }
}
