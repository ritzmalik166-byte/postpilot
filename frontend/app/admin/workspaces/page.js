'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Avatar, Badge, Button, Dialog, DialogContent, Select, Skeleton } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { StatusBadge } from '@/components/app/bits';
import { PageHeader, DataTable, Pager, SearchBox, Section, Toolbar, useAdminList, useDebounced, when } from '@/components/admin/kit';
import { confirm } from '@/components/confirm';

const PLANS = ['free', 'starter', 'pro', 'agency', 'enterprise'];
const ACCOUNT_TONE = { active: 'success', expired: 'warning', error: 'destructive' };

function WorkspaceDetail({ id, onClose }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin', 'workspace', id], queryFn: () => api(`/admin/workspaces/${id}`), enabled: !!id });
  const update = useMutation({
    mutationFn: (body) => api(`/admin/workspaces/${id}`, { method: 'PATCH', body }),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast.error(e.message),
  });
  const w = data?.workspace;

  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent side="right" title={w?.name || 'Workspace'} description={w ? `Owner: ${w.owner_name} (${w.owner_email})` : undefined}>
        {!w ? <Skeleton className="h-40" /> : (
          <>
            <div className="mb-6 flex flex-wrap items-end gap-3">
              <label className="w-full text-sm xs:w-auto">
                <span className="mb-1 block text-muted-foreground">Plan</span>
                <Select value={w.plan} onChange={(e) => update.mutate({ plan: e.target.value })} className="w-full capitalize xs:w-40">
                  {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
                </Select>
              </label>
              {w.suspended_at
                ? <Button variant="outline" onClick={() => update.mutate({ suspended: false })}><CheckCircle2 />Reactivate</Button>
                : <Button variant="outline" onClick={async () => { if (await confirm({ title: `Suspend "${w.name}"?`, description: 'Members lose access and its scheduled posts are held until you reactivate it.', confirmLabel: 'Suspend', danger: true })) update.mutate({ suspended: true }); }}><Ban />Suspend</Button>}
              {w.suspended_at && <Badge tone="destructive">Suspended {when(w.suspended_at)}</Badge>}
            </div>
            <dl className="mb-6 grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3 text-sm [&_dd]:font-medium [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-xs">
              <div><dt className="text-muted-foreground">Created</dt><dd>{when(w.created_at)}</dd></div>
              <div><dt className="text-muted-foreground">Time zone</dt><dd>{w.timezone}</dd></div>
            </dl>

            <Section title={`Social accounts (${data.accounts.length})`}>
              <div className="divide-y overflow-hidden rounded-xl border text-sm">
                {data.accounts.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <PlatformIcon platform={a.platform} size="sm" />
                    <span className="min-w-0 flex-1 truncate">@{a.username}{a.is_simulated ? <span className="text-muted-foreground"> (demo)</span> : null}</span>
                    {a.followers_count != null && <span className="text-xs text-muted-foreground">{a.followers_count.toLocaleString('en-IN')} followers</span>}
                    <Badge tone={ACCOUNT_TONE[a.status]}>{a.status}</Badge>
                  </div>
                ))}
                {!data.accounts.length && <p className="px-3 py-4 text-muted-foreground">No accounts connected.</p>}
              </div>
            </Section>

            <Section title={`Members (${data.members.length})`}>
              <div className="divide-y overflow-hidden rounded-xl border text-sm">
                {data.members.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 px-3 py-2">
                    <Avatar name={m.name} className="size-7 text-[10px]" />
                    <span className="min-w-0 flex-1 truncate">{m.name}<span className="block text-xs text-muted-foreground">{m.email}</span></span>
                    {!m.is_active && <Badge tone="destructive">Blocked</Badge>}
                    <Badge tone="outline" className="capitalize">{m.role}</Badge>
                  </div>
                ))}
              </div>
            </Section>

            <Section title="Latest posts">
              <div className="divide-y overflow-hidden rounded-xl border text-sm">
                {data.posts.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate">{p.title || p.caption || <span className="text-muted-foreground">No caption</span>}</span>
                    <span className="hidden whitespace-nowrap text-xs text-muted-foreground xs:inline">{when(p.published_at || p.scheduled_at)}</span>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
                {!data.posts.length && <p className="px-3 py-4 text-muted-foreground">No posts yet.</p>}
              </div>
            </Section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminWorkspaces() {
  const [q, setQ] = useState('');
  const [plan, setPlan] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const dq = useDebounced(q);
  const { data, isLoading } = useAdminList('workspaces', { q: dq, plan, status }, page);
  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };

  const columns = [
    { key: 'name', label: 'Workspace', render: (w) => (
      <div className="flex items-center gap-3">
        <Avatar name={w.name} className="rounded-lg" />
        <div className="min-w-0"><div className="truncate font-medium">{w.name}</div><div className="truncate text-xs text-muted-foreground">{w.owner_email}</div></div>
      </div>
    ) },
    { key: 'plan', label: 'Plan', render: (w) => <Badge tone="outline" className="capitalize">{w.plan}</Badge> },
    { key: 'status', label: 'Status', render: (w) => (w.suspended_at ? <Badge tone="destructive">Suspended</Badge> : <Badge tone="success">Active</Badge>) },
    { key: 'accounts', label: 'Accounts', className: 'text-center' },
    { key: 'members', label: 'Members', className: 'text-center' },
    { key: 'posts', label: 'Posts', className: 'text-center', render: (w) => <>{w.posts}{w.scheduled ? <span className="block text-xs text-muted-foreground">{w.scheduled} scheduled</span> : null}</> },
    { key: 'created_at', label: 'Created', className: 'whitespace-nowrap', render: (w) => when(w.created_at) },
  ];

  return (
    <div>
      <PageHeader title="Workspaces" description="Every brand / client workspace. Click one to change its plan, suspend it, or see its accounts and members." />
      <Toolbar>
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Workspace name or owner email" />
        <Select value={plan} onChange={reset(setPlan)} className="w-full capitalize sm:w-40 sm:shrink-0">
          <option value="">All plans</option>
          {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
        <Select value={status} onChange={reset(setStatus)} className="w-full sm:w-40 sm:shrink-0">
          <option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option>
        </Select>
      </Toolbar>
      <DataTable columns={columns} rows={data?.workspaces} loading={isLoading} onRowClick={(w) => setOpenId(w.id)} empty="No workspaces match." />
      <Pager data={data} page={page} setPage={setPage} />
      <WorkspaceDetail id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
