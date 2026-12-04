'use client';

import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export const SessionContext = createContext(null);

/** { user, workspaces, workspace, switchWorkspace } inside the /app shell. */
export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside the app shell');
  return ctx;
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api('/auth/me'), retry: false, staleTime: 60_000 });
}

/** Connected accounts of the active workspace. */
export function useAccounts() {
  const { workspace } = useSession();
  return useQuery({ queryKey: ['accounts', workspace.id], queryFn: () => api('/accounts'), select: (d) => d.accounts });
}
