'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CalendarClock, CheckCircle2, Eye, AlertTriangle, PenSquare, ArrowRight, Link2, Rocket, LayoutGrid, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmtDateTime, relative } from '@/lib/time';
import { compact, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { NetworkInsights } from '@/components/app/NetworkInsights';
import { Thumb, Countdown } from '@/components/app/bits';
import { PostDetail } from '@/components/app/PostDetail';
import { InstagramInsights } from '@/components/app/InstagramInsights';

const ROADMAP = [
  { label: 'Instagram scheduling, timer, logs', status: 'Live', icons: ['instagram'] },
  { label: 'Facebook Pages, inbox and Meta ads reporting', status: 'Live', icons: ['facebook'] },
  { label: 'LinkedIn Pages and profiles', status: 'Live', icons: ['linkedin'] },
  { label: 'YouTube + Google Drive auto-import', status: 'Live', icons: ['youtube', 'gdrive'] },
  { label: 'AI connector: ChatGPT, Claude and other MCP tools', status: 'Live', icons: ['chatgpt', 'claude'] },
  { label: 'Team invites and approval links', status: 'Phase 2' },
  { label: 'Threads', status: 'Phase 2', icons: ['threads'] },
  { label: 'Billing (Razorpay + GST invoices)', status: 'Phase 2' },
  { label: 'TikTok, X, Pinterest, Google Business', status: 'Phase 3', icons: ['tiktok', 'x', 'pinterest', 'gbp'] },
  { label: 'White-label reports and client portal', status: 'Phase 3' },
];
const NETWORKS = ['instagram', 'facebook', 'youtube', 'linkedin'];
const STACK = ['instagram', 'facebook', 'youtube', 'linkedin', 'gdrive', 'chatgpt'];
const STACK_NAMES = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn', gdrive: 'Google Drive', chatgpt: 'ChatGPT' };

export default function Dashboard() {
  const { user, workspace } = useSession();
  const tz = workspace.timezone;
  const [openId, setOpenId] = useState(null);
  const [network, setNetwork] = useState('overview');
  const { data, isLoading } = useQuery({ queryKey: ['overview', workspace.id], queryFn: () => api('/analytics/overview'), refetchInterval: 20_000 });
  const { data: accounts } = useAccounts();
  const hour = Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  const of = (p) => (accounts || []).filter((a) => a.platform === p);
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="mx-auto min-w-0 max-w-[1400px] space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{workspace.name} · {fmtDateTime(new Date().toISOString(), tz).split(',')[0]}</p>
          <h1 className="mt-1 truncate text-2xl font-extrabold tracking-tight">{greeting}, {user.name.split(' ')[0]}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{accounts?.length ? `${accounts.length} connected profile${accounts.length === 1 ? '' : 's'} · ${data?.scheduledNext7Days ?? '…'} posts lined up this week` : 'Connect a profile to start planning.'}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border bg-card py-1 pl-3 pr-1.5 shadow-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Your stack</span>
            <span className="flex -space-x-1">
              {STACK.map((p) => {
                const on = p === 'gdrive' || p === 'chatgpt' || accounts?.some((a) => a.platform === p);
                return <span key={p} title={`${STACK_NAMES[p]}${on ? '' : ' · not connected'}`}><PlatformIcon platform={p} className={cn('size-6 rounded-full bg-card ring-2 ring-card', !on && 'opacity-35 grayscale')} /></span>;
              })}
            </span>
          </div>
          <Button asChild variant="outline"><Link href="/app/calendar"><CalendarDays />Planner</Link></Button>
          <Button asChild variant="brand"><Link href="/app/compose"><PenSquare />Create post</Link></Button>
        </div>
      </div>

      {accounts && !accounts.length && (
        <Card className="flex flex-col items-start gap-4 border-primary/30 bg-accent/60 p-5 sm:flex-row sm:items-center">
          <div className="rounded-xl bg-primary p-3 text-primary-foreground"><Link2 className="size-5" /></div>
          <div className="flex-1">
            <h2 className="font-bold">Connect a profile to get started</h2>
            <p className="text-sm text-muted-foreground">An Instagram Business/Creator account, a Facebook Page, a YouTube channel or LinkedIn. It takes about a minute.</p>
          </div>
          <Button asChild variant="brand"><Link href="/app/accounts">Connect a profile<ArrowRight /></Link></Button>
        </Card>
      )}

      <div className="sticky top-0 z-10 -mx-1 flex gap-2 overflow-x-auto rounded-2xl border bg-card/95 p-1.5 shadow-sm backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Networks">
        <button type="button" role="tab" aria-selected={network === 'overview'} onClick={() => setNetwork('overview')}
          className={cn('flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition', network === 'overview' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
          <LayoutGrid className="size-4" />Overview
        </button>
        {NETWORKS.map((p) => {
          const n = of(p).length;
          return (
            <button key={p} type="button" role="tab" aria-selected={network === p} onClick={() => setNetwork(p)}
              className={cn('flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition', network === p ? 'bg-foreground text-background shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
              <PlatformIcon platform={p} className={cn('size-5 rounded-full', !n && network !== p && 'opacity-50 grayscale')} />{STACK_NAMES[p]}
              {n ? <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', network === p ? 'bg-background/20' : 'bg-muted')}>{n}</span> : <Plus className="size-3.5 opacity-60" />}
            </button>
          );
        })}
      </div>

      {network !== 'overview' && accounts && !of(network).length && (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <PlatformIcon platform={network} className="size-12 rounded-full" />
          <h2 className="text-lg font-bold">{STACK_NAMES[network]} is not connected yet</h2>
          <p className="max-w-md text-sm text-muted-foreground">Connect a {STACK_NAMES[network]} profile to this brand to see its numbers and posts here.</p>
          <Button asChild variant="brand"><Link href="/app/accounts">Connect {STACK_NAMES[network]}<ArrowRight /></Link></Button>
        </Card>
      )}
      {network === 'instagram' && of('instagram').length > 0 && <InstagramInsights accounts={accounts} tz={tz} />}
      {network !== 'overview' && network !== 'instagram' && of(network).length > 0 && <NetworkInsights key={network} platform={network} accounts={accounts} tz={tz} />}

      {network === 'overview' && (<>
      <Card className="grid grid-cols-2 divide-border overflow-hidden p-0 xl:grid-cols-4 xl:divide-x [&>*]:border-border max-xl:[&>*:nth-child(odd)]:border-r max-xl:[&>*:nth-child(-n+2)]:border-b">
        {[
          { href: '/app/posts', icon: CalendarClock, tone: 'text-violet-600 bg-violet-500/10', bar: 'bg-violet-500', label: 'Scheduled', period: 'Next 7 days', value: data?.scheduledNext7Days, hint: 'Posts waiting on the timer' },
          { href: '/app/posts?status=published,partially_published', icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-500/10', bar: 'bg-emerald-500', label: 'Published', period: 'Last 30 days', value: data?.publishedLast30Days, hint: 'Across every profile' },
          { href: '/app/analytics', icon: Eye, tone: 'text-sky-600 bg-sky-500/10', bar: 'bg-sky-500', label: 'Reach', period: 'Last 30 days', value: data ? compact(data.reachLast30Days) : null, hint: 'Accounts reached by your posts' },
          { href: '/app/posts?status=failed', icon: AlertTriangle, tone: data?.failedLast7Days ? 'text-rose-600 bg-rose-500/10' : 'text-slate-500 bg-slate-500/10', bar: data?.failedLast7Days ? 'bg-rose-500' : 'bg-slate-300', label: 'Failed', period: 'Last 7 days', value: data?.failedLast7Days, hint: data?.failedLast7Days ? 'Open to see why and retry' : 'Everything went out' },
        ].map((k) => (
          <Link key={k.label} href={k.href} className="group relative p-5 transition hover:bg-muted/40">
            <span className={cn('absolute inset-x-0 top-0 h-0.5 opacity-0 transition group-hover:opacity-100', k.bar)} />
            <div className="flex items-center gap-2.5">
              <span className={cn('grid size-8 place-items-center rounded-lg [&_svg]:size-4', k.tone)}><k.icon /></span>
              <span className="text-sm font-semibold">{k.label}</span>
              <span className="ml-auto text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{k.period}</span>
            </div>
            {isLoading ? <Skeleton className="mt-4 h-9 w-20" /> : <div className="mt-3 font-display text-4xl font-extrabold tabular-nums leading-none">{k.value ?? 0}</div>}
            <p className="mt-2 text-xs text-muted-foreground">{k.hint}</p>
          </Link>
        ))}
      </Card>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {NETWORKS.map((p) => {
          const list = of(p);
          return (
            <button key={p} type="button" onClick={() => { setNetwork(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="group rounded-2xl border bg-card p-5 text-left shadow-sm transition hover:border-primary/40 hover:shadow-card">
              <div className="flex items-center gap-2.5">
                <PlatformIcon platform={p} className={cn('size-8 rounded-full', !list.length && 'opacity-50 grayscale')} />
                <span className="text-sm font-semibold">{STACK_NAMES[p]}</span>
                <ArrowRight className="ml-auto size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              {list.length ? (
                <>
                  <div className="mt-3 font-display text-3xl font-extrabold tabular-nums leading-none">{compact(list.reduce((s, a) => s + (a.followers_count || 0), 0))}</div>
                  <p className="mt-2 text-xs text-muted-foreground">{p === 'youtube' ? 'subscribers' : 'followers'} · {list.length} profile{list.length === 1 ? '' : 's'}</p>
                </>
              ) : (
                <>
                  <div className="mt-3 text-sm font-semibold text-muted-foreground">Not connected</div>
                  <p className="mt-2 text-xs text-primary">Connect to see its numbers</p>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div><CardTitle>Up next</CardTitle><p className="mt-0.5 text-xs text-muted-foreground">The next posts on the timer</p></div>
            <Link href="/app/calendar" className="text-sm font-semibold text-primary hover:underline">Open planner</Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-40" />}
            {data?.upcoming.map((p) => (
              <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="flex w-full items-center gap-3 rounded-xl border bg-card p-2.5 text-left transition hover:border-primary/40 hover:shadow-card">
                <Thumb url={p.thumb} kind={p.thumb_kind} type={p.post_type} className="size-12" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.title || p.caption || <span className="italic text-muted-foreground">No caption</span>}</p>
                  <p className="text-xs text-muted-foreground">{fmtDateTime(p.scheduled_at, tz)}</p>
                </div>
                <Countdown at={p.scheduled_at} status={p.status} className="rounded-md bg-primary/10 px-2 py-1" />
              </button>
            ))}
            {data && !data.upcoming.length && (
              <div className="rounded-lg border border-dashed p-8 text-center">
                <p className="text-sm text-muted-foreground">Nothing scheduled yet.</p>
                <Button asChild variant="link"><Link href="/app/compose">Schedule your first post</Link></Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent activity</CardTitle>
            <Link href="/app/logs" className="text-sm font-semibold text-primary hover:underline">All activity</Link>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {data?.activity.map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-accent"><span className="size-1.5 rounded-full bg-primary" /></span>
                  <span className="min-w-0">
                    <span className="block">{a.summary}</span>
                    <span className="text-xs text-muted-foreground">{a.user_name || 'System'} · {relative(a.created_at)}</span>
                  </span>
                </li>
              ))}
              {data && !data.activity.length && <p className="text-sm text-muted-foreground">No activity yet.</p>}
            </ol>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between"><CardTitle>Connected profiles</CardTitle><Link href="/app/accounts" className="text-sm font-semibold text-primary hover:underline">Manage</Link></CardHeader>
          <CardContent className="space-y-3">
            {accounts?.map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-lg p-1.5 transition hover:bg-muted/60">
                <span className="relative"><Avatar src={a.avatar_url} name={a.username} /><PlatformIcon platform={a.platform} size="sm" className="absolute -bottom-1 -right-1 size-3.5 rounded-full ring-2 ring-card" /></span>
                <span className="flex-1 text-sm font-medium">{a.platform === 'instagram' ? '@' : ''}{a.username}</span>
                <span className="text-xs text-muted-foreground">{compact(a.followers_count)} followers</span>
                <Badge tone={a.status === 'active' ? 'success' : 'destructive'}>{a.status === 'active' ? 'Healthy' : 'Reconnect'}</Badge>
              </div>
            ))}
            {accounts && !accounts.length && <p className="text-sm text-muted-foreground">No accounts connected.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Rocket className="size-4 text-primary" />Roadmap</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {ROADMAP.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={cn('flex w-[76px] shrink-0 -space-x-1.5', r.status !== 'Live' && 'opacity-60')}>{(r.icons || []).map((ic) => <PlatformIcon key={ic} platform={ic} className="size-5 rounded-full bg-card ring-2 ring-card" />)}</span>
                  <span className={r.status === 'Live' ? 'font-medium' : 'text-muted-foreground'}>{r.label}</span>
                </span>
                <Badge tone={r.status === 'Live' ? 'success' : 'outline'}>{r.status === 'Live' ? 'Live' : `Coming · ${r.status}`}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      </>)}

      <PostDetail postId={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </div>
  );
}
