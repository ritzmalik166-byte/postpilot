'use client';

import { useState } from 'react';
import { Badge, Select } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { PageHeader, DataTable, Pager, SearchBox, Toolbar, useAdminList, useDebounced, when } from '@/components/admin/kit';

const TONE = { active: 'success', expired: 'warning', error: 'destructive' };

export default function AdminAccounts() {
  const [q, setQ] = useState('');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, isLoading } = useAdminList('accounts', { q: dq, platform, status }, page);
  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };

  const columns = [
    { key: 'username', label: 'Account', render: (a) => (
      <div className="flex items-center gap-3">
        {a.avatar_url ? <img src={a.avatar_url} alt="" className="size-8 rounded-full object-cover" /> : <PlatformIcon platform={a.platform} />}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-medium"><PlatformIcon platform={a.platform} size="sm" className="size-4" /><span className="truncate">@{a.username}</span></div>
          <div className="truncate text-xs text-muted-foreground">{a.display_name}{a.account_type ? ` · ${a.account_type}` : ''}</div>
        </div>
      </div>
    ) },
    { key: 'workspace_name', label: 'Workspace' },
    { key: 'status', label: 'Status', render: (a) => (
      <div className="max-w-xs">
        <div className="flex flex-wrap gap-1"><Badge tone={TONE[a.status]}>{a.status}</Badge>{a.is_simulated ? <Badge>demo</Badge> : null}</div>
        {a.status_message && <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{a.status_message}</div>}
      </div>
    ) },
    { key: 'followers_count', label: 'Followers', className: 'text-right', render: (a) => a.followers_count?.toLocaleString('en-IN') ?? '—' },
    { key: 'token_expires_at', label: 'Token expires', className: 'whitespace-nowrap', render: (a) => when(a.token_expires_at) },
    { key: 'last_synced_at', label: 'Last synced', className: 'whitespace-nowrap', render: (a) => when(a.last_synced_at) },
  ];

  return (
    <div>
      <PageHeader title="Social accounts" description="Every connected social account across all workspaces. Expired accounts must be reconnected by the workspace from its Accounts page." />
      <Toolbar>
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Username or workspace" />
        <Select value={platform} onChange={reset(setPlatform)} className="w-full sm:w-40 sm:shrink-0">
          <option value="">All platforms</option><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="linkedin">LinkedIn</option><option value="youtube">YouTube</option>
        </Select>
        <Select value={status} onChange={reset(setStatus)} className="w-full sm:w-40 sm:shrink-0">
          <option value="">Any status</option><option value="active">Active</option><option value="expired">Expired</option><option value="error">Error</option>
        </Select>
      </Toolbar>
      <DataTable columns={columns} rows={data?.accounts} loading={isLoading} empty="No accounts match." />
      <Pager data={data} page={page} setPage={setPage} />
    </div>
  );
}
