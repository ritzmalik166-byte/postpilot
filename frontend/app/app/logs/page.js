'use client';

import { Fragment, Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, ChevronRight, ChevronLeft, Search, ScrollText, Send } from 'lucide-react';
import { api, downloadCsv } from '@/lib/api';
import { useSession } from '@/lib/session';
import { fmt, zonedToUtc, addDays } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Badge, Button, Card, Input, Select, Skeleton, Tabs, TabsList, TabsTrigger, PageHeader } from '@/components/ui';

const CATEGORY_TONE = { auth: 'outline', post: 'primary', account: 'warning', media: 'muted', workspace: 'muted', system: 'destructive' };
const STATUS_TONE = { success: 'success', error: 'destructive', info: 'muted' };

function Json({ value }) {
  if (!value) return null;
  const v = typeof value === 'string' ? JSON.parse(value) : value;
  return <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-3 text-[11px] leading-relaxed scrollbar-thin">{JSON.stringify(v, null, 2)}</pre>;
}

function Logs() {
  const params = useSearchParams();
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const [tab, setTab] = useState(params.get('tab') || 'activity');
  const [filters, setFilters] = useState({ category: '', status: '', q: '', from: '', to: '', postId: params.get('postId') || '' });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };

  const qs = new URLSearchParams(Object.entries({
    page, limit: 50,
    ...(tab === 'activity' ? { category: filters.category, q: filters.q } : { status: filters.status, postId: filters.postId }),
    from: filters.from && zonedToUtc(filters.from, '00:00', tz).toISOString(),
    to: filters.to && zonedToUtc(addDays(filters.to, 1), '00:00', tz).toISOString(),
  }).filter(([, v]) => v));

  const { data, isLoading } = useQuery({
    queryKey: ['logs', workspace.id, tab, qs.toString()],
    queryFn: () => api(`/logs/${tab}?${qs}`),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  const exportCsv = async () => {
    const q = new URLSearchParams(qs); q.delete('page'); q.delete('limit'); q.set('format', 'csv');
    try { await downloadCsv(`/logs/${tab}?${q}`, `${tab}-log.csv`); } catch (e) { toast.error(e.message); }
  };

  return (
    <div>
      <PageHeader title="Activity logs" description="Append-only record of every action in this workspace and every call made while publishing."
        actions={<Button variant="outline" onClick={exportCsv}><Download />Export CSV</Button>} />

      <Tabs value={tab} onValueChange={(v) => { setTab(v); setPage(1); setOpen(null); }}>
        <TabsList>
          <TabsTrigger value="activity"><ScrollText />Activity</TabsTrigger>
          <TabsTrigger value="publish"><Send />Publishing</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="my-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_180px_160px_160px]">
        {tab === 'activity' ? (
          <>
            <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={filters.q} onChange={set('q')} placeholder="Search actions" className="pl-9" /></div>
            <Select value={filters.category} onChange={set('category')}>
              <option value="">All categories</option>
              {['post', 'account', 'media', 'auth', 'workspace', 'system'].map((c) => <option key={c} value={c} className="capitalize">{c}</option>)}
            </Select>
          </>
        ) : (
          <>
            <Input value={filters.postId} onChange={set('postId')} placeholder="Post ID" inputMode="numeric" />
            <Select value={filters.status} onChange={set('status')}>
              <option value="">All results</option><option value="success">Success</option><option value="error">Error</option><option value="info">Info</option>
            </Select>
          </>
        )}
        <Input type="date" value={filters.from} onChange={set('from')} aria-label="From date" />
        <Input type="date" value={filters.to} onChange={set('to')} aria-label="To date" />
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              {tab === 'activity' ? (
                <tr><th className="w-8" /><th className="px-3 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">Category</th><th className="px-3 py-2.5 font-medium">What happened</th><th className="px-3 py-2.5 font-medium">Who</th><th className="px-3 py-2.5 font-medium">IP</th></tr>
              ) : (
                <tr><th className="w-8" /><th className="px-3 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">Post</th><th className="px-3 py-2.5 font-medium">Account</th><th className="px-3 py-2.5 font-medium">Step</th><th className="px-3 py-2.5 font-medium">Result</th><th className="px-3 py-2.5 font-medium">Message</th><th className="px-3 py-2.5 text-right font-medium">Time</th></tr>
              )}
            </thead>
            <tbody className="divide-y">
              {isLoading && Array.from({ length: 8 }).map((_, i) => <tr key={i}><td colSpan={8} className="p-3"><Skeleton className="h-5" /></td></tr>)}
              {data?.logs.map((l) => {
                const expanded = open === l.id;
                const detail = tab === 'activity' ? l.meta || l.user_agent : l.response;
                return (
                  <Fragment key={l.id}>
                    <tr className={cn('align-top transition-colors', detail && 'cursor-pointer hover:bg-muted/40', expanded && 'bg-muted/40')} onClick={() => detail && setOpen(expanded ? null : l.id)}>
                      <td className="pl-3 pt-3">{detail && <ChevronRight className={cn('size-4 text-muted-foreground transition-transform', expanded && 'rotate-90')} />}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-muted-foreground">{fmt(l.created_at, tz, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
                      {tab === 'activity' ? (
                        <>
                          <td className="px-3 py-2.5"><Badge tone={CATEGORY_TONE[l.category]} className="capitalize">{l.category}</Badge></td>
                          <td className="px-3 py-2.5"><div>{l.summary}</div><div className="font-mono text-[11px] text-muted-foreground">{l.action}</div></td>
                          <td className="whitespace-nowrap px-3 py-2.5">{l.user_name || <span className="text-muted-foreground">System</span>}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-muted-foreground">{l.ip || '–'}</td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2.5"><span className="font-medium">#{l.post_id}</span> <span className="block max-w-[180px] truncate text-xs text-muted-foreground">{l.caption}</span></td>
                          <td className="whitespace-nowrap px-3 py-2.5">@{l.username}</td>
                          <td className="whitespace-nowrap px-3 py-2.5"><span className="capitalize">{l.stage.replace(/_/g, ' ')}</span><span className="block text-[11px] text-muted-foreground">attempt {l.attempt}</span></td>
                          <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[l.status]}>{l.status}{l.http_status ? ` · ${l.http_status}` : ''}</Badge></td>
                          <td className={cn('max-w-sm px-3 py-2.5 text-xs', l.status === 'error' && 'text-destructive')}>{l.message}</td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-xs text-muted-foreground">{l.duration_ms != null ? `${l.duration_ms} ms` : ''}</td>
                        </>
                      )}
                    </tr>
                    {expanded && (
                      <tr className="bg-muted/20"><td /><td colSpan={7} className="px-3 pb-4">
                        {tab === 'activity' && l.user_agent && <p className="mb-2 text-xs text-muted-foreground">Device: {l.user_agent}</p>}
                        <Json value={tab === 'activity' ? l.meta : l.response} />
                      </td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {data && !data.logs.length && <p className="p-10 text-center text-sm text-muted-foreground">No log entries match these filters.</p>}
        <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
          <span>{data ? `${data.total.toLocaleString('en-IN')} entries` : ''}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft /></Button>
            <span className="tabular-nums">Page {page} of {pages}</span>
            <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight /></Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function Page() {
  return <Suspense><Logs /></Suspense>;
}
