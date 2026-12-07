'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, Eye, AlertTriangle, PenSquare, ArrowRight, Link2, Rocket } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmtDateTime, relative } from '@/lib/time';
import { compact, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton, Kpi } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { Thumb, Countdown } from '@/components/app/bits';
import { PostDetail } from '@/components/app/PostDetail';
import { InstagramInsights } from '@/components/app/InstagramInsights';

const ROADMAP = [
  { label: 'Instagram scheduling, timer, logs', status: 'Live' },
  { label: 'YouTube + Google Drive auto-import', status: 'Live' },
  { label: 'ChatGPT connector', status: 'Live' },
  { label: 'Team invites and approval links', status: 'Phase 2' },
  { label: 'Facebook, LinkedIn, Threads', status: 'Phase 2' },
  { label: 'Billing (Razorpay + GST invoices)', status: 'Phase 2' },
  { label: 'TikTok, X, Pinterest, Google Business', status: 'Phase 3' },
  { label: 'White-label reports and client portal', status: 'Phase 3' },
];

export default function Dashboard() {
  const { user, workspace } = useSession();
  const tz = workspace.timezone;
  const [openId, setOpenId] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ['overview', workspace.id], queryFn: () => api('/analytics/overview'), refetchInterval: 20_000 });
  const { data: accounts } = useAccounts();
  const hour = Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-navy-gradient px-6 py-6 text-white shadow-lift sm:px-8">
        <div className="absolute -right-16 -top-24 size-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="absolute inset-0 grid-bg opacity-[0.07]" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-fuchsia-200">{workspace.name}</p>
            <h1 className="mt-1 text-2xl font-extrabold sm:text-[26px]">{greeting}, {user.name.split(' ')[0]}</h1>
            <p className="mt-1 text-sm text-white/70">{accounts?.length ? `${accounts.length} connected profile${accounts.length === 1 ? '' : 's'} · ${data?.scheduledNext7Days ?? '…'} posts lined up this week` : 'Connect a profile to start planning.'}</p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" className="border-white/20 bg-white/10 text-white shadow-none hover:bg-white/20"><Link href="/app/calendar">Open planner</Link></Button>
            <Button asChild className="bg-white text-navy-900 shadow-none hover:bg-white/90"><Link href="/app/compose"><PenSquare />Create post</Link></Button>
          </div>
        </div>
      </div>

      {accounts && !accounts.length && (
        <Card className="flex flex-col items-start gap-4 border-primary/30 bg-accent/60 p-5 sm:flex-row sm:items-center">
          <div className="rounded-xl bg-primary p-3 text-primary-foreground"><Link2 className="size-5" /></div>
          <div className="flex-1">
            <h2 className="font-bold">Connect Instagram or YouTube to get started</h2>
            <p className="text-sm text-muted-foreground">Instagram Business/Creator accounts or a YouTube channel. It takes about a minute.</p>
          </div>
          <Button asChild variant="brand"><Link href="/app/accounts">Connect a profile<ArrowRight /></Link></Button>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/app/posts"><Kpi icon={CalendarClock} color="blue" label="Scheduled · next 7 days" value={data?.scheduledNext7Days} loading={isLoading} hint="Posts waiting on the timer" className="transition hover:border-primary/40" /></Link>
        <Link href="/app/posts?status=published,partially_published"><Kpi icon={CheckCircle2} color="green" label="Published · last 30 days" value={data?.publishedLast30Days} loading={isLoading} hint="Across every profile" className="transition hover:border-primary/40" /></Link>
        <Link href="/app/analytics"><Kpi icon={Eye} color="sky" label="Reach · last 30 days" value={data ? compact(data.reachLast30Days) : null} loading={isLoading} hint="Accounts reached by your posts" className="transition hover:border-primary/40" /></Link>
        <Link href="/app/posts?status=failed"><Kpi icon={AlertTriangle} color={data?.failedLast7Days ? 'red' : 'slate'} label="Failed · last 7 days" value={data?.failedLast7Days} loading={isLoading} hint={data?.failedLast7Days ? 'Open to see why and retry' : 'Everything went out'} className="transition hover:border-primary/40" /></Link>
      </div>

      {accounts?.some((a) => a.platform === 'instagram') && <InstagramInsights accounts={accounts} tz={tz} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
                <span className={r.status === 'Live' ? 'font-medium' : 'text-muted-foreground'}>{r.label}</span>
                <Badge tone={r.status === 'Live' ? 'success' : 'outline'}>{r.status === 'Live' ? 'Live' : `Coming · ${r.status}`}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <PostDetail postId={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </div>
  );
}
