import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { sha256 } from '../utils/crypto.js';

/**
 * Live updates over one long-lived socket per browser tab.
 *
 * The browser connects once (the session cookie authenticates it) and joins its workspace room.
 * The server then pushes `inbox:changed` whenever comments or messages arrive or are removed,
 * from Meta webhooks, replies, or the live sync loop below. While at least one person has a
 * workspace open, its inbox is pulled from Meta every INBOX_LIVE_SYNC_SECONDS, so the inbox
 * stays current even where webhooks are not set up.
 */
let io = null;
const room = (workspaceId) => `ws:${workspaceId}`;

/** Tell everyone viewing a workspace that its inbox changed. Safe to call when sockets are off. */
export function emitInbox(workspaceId, detail = {}) {
  if (!io || !workspaceId) return;
  io.to(room(workspaceId)).emit('inbox:changed', { workspaceId, at: Date.now(), ...detail });
}

const cookieValue = (header, name) => {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
};

export function initRealtime(httpServer, { syncWorkspace } = {}) {
  io = new Server(httpServer, {
    path: '/socket.io',
    cors: { origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()), credentials: true },
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  // Same session check as requireAuth, done once when the socket connects.
  io.use(async (socket, next) => {
    try {
      const token = cookieValue(socket.handshake.headers.cookie, env.SESSION_COOKIE_NAME);
      if (!token) return next(new Error('unauthorized'));
      const user = await one(
        `SELECT u.id FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = ? AND s.expires_at > NOW(3) AND u.is_active = 1`, [sha256(token)]);
      if (!user) return next(new Error('unauthorized'));
      socket.data.userId = user.id;
      return next();
    } catch (err) {
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    // The client says which workspace it has open; it may switch without reconnecting.
    socket.on('workspace:join', async (workspaceId, ack) => {
      const id = parseInt(workspaceId, 10);
      const member = id && await one(
        `SELECT 1 AS ok FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id
          WHERE m.workspace_id = ? AND m.user_id = ? AND w.suspended_at IS NULL`, [id, socket.data.userId]).catch(() => null);
      for (const r of socket.rooms) if (r.startsWith('ws:')) socket.leave(r);
      if (!member) return typeof ack === 'function' && ack({ ok: false });
      socket.join(room(id));
      if (typeof ack === 'function') ack({ ok: true });
      return undefined;
    });
  });

  if (syncWorkspace) startLiveSync(syncWorkspace);
  logger.info('Realtime sockets ready on /socket.io');
  return io;
}

/** Pull from Meta for workspaces someone is looking at right now. One pass at a time, never overlapping. */
function startLiveSync(syncWorkspace) {
  const everyMs = Math.max(10, env.INBOX_LIVE_SYNC_SECONDS) * 1000;
  let running = false;
  const tick = async () => {
    if (running || !io) return;
    running = true;
    try {
      const open = [...io.of('/').adapter.rooms.keys()].filter((r) => r.startsWith('ws:')).map((r) => Number(r.slice(3)));
      for (const workspaceId of open) {
        const results = await syncWorkspace(workspaceId).catch((err) => {
          logger.warn({ err: err.message, workspaceId }, 'Live inbox sync failed');
          return [];
        });
        const added = results.reduce((n, r) => n + (r.added || 0), 0);
        const removed = results.reduce((n, r) => n + (r.removed || 0), 0);
        const photos = results.reduce((n, r) => n + (r.photos || 0), 0);
        if (added || removed || photos) emitInbox(workspaceId, { added, removed, photos, source: 'sync' });
      }
    } finally {
      running = false;
    }
  };
  setInterval(tick, everyMs).unref();
}
