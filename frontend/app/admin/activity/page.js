'use client';

import { useState } from 'react';
import { Badge, Select } from '@/components/ui';
import { PageHeader, DataTable, Pager, SearchBox, Toolbar, useAdminList, useDebounced, when } from '@/components/admin/kit';

const CATEGORIES = ['auth', 'post', 'account', 'media', 'workspace', 'integration', 'system', 'admin'];
const TONE = { auth: 'outline', post: 'primary', account: 'warning', admin: 'destructive', system: 'destructive' };

export default function AdminActivity() {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, isLoading } = useAdminList('activity', { q: dq, category }, page);

  const columns = [
    { key: 'created_at', label: 'When', className: 'whitespace-nowrap', render: (l) => when(l.created_at) },
    { key: 'category', label: 'Type', render: (l) => <Badge tone={TONE[l.category] || 'muted'} className="capitalize">{l.category}</Badge> },
    { key: 'summary', label: 'What happened', render: (l) => <><div>{l.summary || l.action}</div><div className="text-xs text-muted-foreground">{l.action}</div></> },
    { key: 'user', label: 'By', render: (l) => (l.user_name ? <><div>{l.user_name}</div><div className="text-xs text-muted-foreground">{l.user_email}</div></> : <span className="text-muted-foreground">System</span>) },
    { key: 'workspace_name', label: 'Workspace', render: (l) => l.workspace_name || '—' },
    { key: 'ip', label: 'IP', className: 'whitespace-nowrap text-xs text-muted-foreground' },
  ];

  return (
    <div>
      <PageHeader title="Activity log" description="Every action in every workspace, including admin actions." />
      <Toolbar>
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search actions" />
        <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="w-full capitalize sm:w-44 sm:shrink-0">
          <option value="">All types</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </Toolbar>
      <DataTable columns={columns} rows={data?.logs} loading={isLoading} empty="No activity matches." />
      <Pager data={data} page={page} setPage={setPage} />
    </div>
  );
}
