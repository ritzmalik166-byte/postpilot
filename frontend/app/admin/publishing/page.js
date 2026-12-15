'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge, Button, Segmented } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { PageHeader, DataTable, Pager, useAdminList, when } from '@/components/admin/kit';

const TABS = [
  { value: 'failed', label: 'Failed' },
  { value: 'retrying', label: 'Retrying' },
  { value: 'pending', label: 'Pending' },
  { value: 'publishing', label: 'Publishing' },
  { value: 'published', label: 'Published' },
];

export default function AdminPublishing() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('failed');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useAdminList('publishing', { status }, page);
  const retry = useMutation({
    mutationFn: (id) => api(`/admin/publishing/${id}/retry`, { method: 'POST' }),
    onSuccess: () => { toast.success('Queued. It will publish on the next scheduler run.'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast.error(e.message),
  });

  const columns = [
    { key: 'post', label: 'Post', render: (t) => (
      <div className="min-w-0 max-w-xs">
        <div className="truncate font-medium">{t.title || t.caption || 'No caption'}</div>
        <div className="text-xs text-muted-foreground">#{t.post_id} · {t.post_type} · {t.source}</div>
      </div>
    ) },
    { key: 'account', label: 'Account', render: (t) => <span className="flex min-w-0 items-center gap-1.5 md:whitespace-nowrap"><PlatformIcon platform={t.platform} size="sm" className="size-4" />@{t.username}</span> },
    { key: 'workspace_name', label: 'Workspace' },
    { key: 'when', label: status === 'published' ? 'Published' : 'Scheduled for', className: 'whitespace-nowrap', render: (t) => when(t.published_at || t.scheduled_at) },
    { key: 'detail', label: status === 'published' ? 'Link' : 'Last error', render: (t) => (status === 'published'
      ? (t.permalink ? <a href={t.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Open<ExternalLink className="size-3" /></a> : '—')
      : (
        <div className="max-w-sm">
          {t.last_error ? <p className="line-clamp-3 text-xs text-destructive [overflow-wrap:anywhere]">{t.last_error}</p> : <span className="text-muted-foreground">—</span>}
          <div className="mt-1 text-[11px] text-muted-foreground">Attempt {t.attempts}{t.next_attempt_at ? ` · next ${when(t.next_attempt_at)}` : ''}</div>
        </div>
      )) },
    ...(status === 'failed' ? [{ key: 'actions', label: '', render: (t) => <Button size="sm" variant="outline" loading={retry.isPending && retry.variables === t.id} onClick={() => retry.mutate(t.id)}><RotateCcw />Retry</Button> }] : []),
  ];

  return (
    <div>
      <PageHeader title="Publishing" description="Every post sent to every account, across all workspaces. Retry failed ones after the cause (expired token, bad media) is fixed." />
      <Segmented value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={TABS} className="mb-4" />
      <DataTable columns={columns} rows={data?.targets} loading={isLoading} empty={status === 'failed' ? <><Badge tone="success">All clear</Badge> No failed publishes.</> : 'Nothing here.'} />
      <Pager data={data} page={page} setPage={setPage} />
    </div>
  );
}
