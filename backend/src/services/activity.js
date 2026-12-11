import { EventEmitter } from 'node:events';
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

/**
 * Live notifications: every notify() also fires `ws:<workspaceId>` here, and /api/notifications/stream forwards
 * it to open browsers. In-process only: a notification written by the separate worker shows on the next poll.
 */
export const notificationBus = new EventEmitter();
notificationBus.setMaxListeners(0);

export async function notify(workspaceId, { level = 'info', title, body = null, link = null }) {
  try {
    const row = { level, title: title.slice(0, 190), body: body?.slice(0, 1000) ?? null, link };
    const result = await query('INSERT INTO notifications (workspace_id, level, title, body, link) VALUES (?, ?, ?, ?, ?)',
      [workspaceId, row.level, row.title, row.body, row.link]);
    notificationBus.emit(`ws:${workspaceId}`, { id: result?.insertId ?? null, ...row });
  } catch (err) {
    logger.error({ err: err.message }, 'Could not write notification');
  }
}
