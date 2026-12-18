'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';

/**
 * One socket per browser tab, opened once when the app loads and kept open across pages.
 * It reconnects on its own after network drops or an API restart, and rejoins the open workspace.
 *
 * Development: the socket goes straight to the API (NEXT_PUBLIC_SOCKET_ORIGIN, default the upload
 * origin), because the Next.js /api proxy does not carry WebSockets. Cookies ignore ports, so the
 * session cookie set on localhost:3100 is sent to localhost:4100 too.
 * Production: leave it empty and route /socket.io to the API in Nginx (with Upgrade headers).
 */
const ORIGIN = (process.env.NEXT_PUBLIC_SOCKET_ORIGIN ?? process.env.NEXT_PUBLIC_UPLOAD_ORIGIN ?? '').replace(/\/$/, '');

let socket = null;
let connected = false;
const listeners = new Set();
const setConnected = (v) => { connected = v; listeners.forEach((fn) => fn()); };

function getSocket() {
  if (socket || typeof window === 'undefined') return socket;
  socket = io(ORIGIN || undefined, {
    path: '/socket.io',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  });
  socket.on('connect', () => setConnected(true));
  socket.on('disconnect', () => setConnected(false));
  socket.on('connect_error', () => setConnected(false));
  return socket;
}

/** True while the live socket is up. Pages use it to switch their polling off. */
export function useLiveConnected() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => connected,
    () => false,
  );
}

/** Mount once in the app shell: keeps the socket on this workspace and refreshes the inbox when it changes. */
export function useLiveInbox(workspaceId) {
  const qc = useQueryClient();
  useEffect(() => {
    const s = getSocket();
    if (!s || !workspaceId) return undefined;
    const join = () => s.emit('workspace:join', workspaceId);
    const onChange = (e) => {
      if (e?.workspaceId && e.workspaceId !== workspaceId) return;
      qc.invalidateQueries({ queryKey: ['inbox-threads'] });
      qc.invalidateQueries({ queryKey: ['inbox-thread'] });
    };
    if (s.connected) join();
    s.on('connect', join); // first connect and every reconnect
    s.on('inbox:changed', onChange);
    return () => {
      s.off('connect', join);
      s.off('inbox:changed', onChange);
    };
  }, [workspaceId, qc]);
}

export function LiveInbox({ workspaceId }) {
  useLiveInbox(workspaceId);
  return null;
}
