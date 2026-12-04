'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, Eye, AlertTriangle, PenSquare, ArrowRight, Link2, Rocket } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmtDateTime, relative } from '@/lib/time';
import { compact, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { Thumb, Countdown } from '@/components/app/bits';
import { PostDetail } from '@/components/app/PostDetail';

function Tile({ icon: Icon, label, value, tone, href }) {
  return (
    <Link href={href}>
      <Card className="group p-5 transition hover:-translate-y-0.5 hover:shadow-md">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{label}</span>
          <span className={cn('rounded-lg p-2', tone)}><Icon className="size-4" /></span>
        </div>
        <div className="mt-3 font-display text-3xl font-bold tabular-nums">{value}</div>
      </Card>
    </Link>
  );
}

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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{greeting}, {user.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Here&apos;s what&apos;s happening in {workspace.name}.</p>
        </div>
        <Button asChild variant="brand"><Link href="/app/compose"><PenSquare />Create post</Link></Button>
      </div>

      {accounts && !accounts.length && (
        <Card className="flex flex-col items-start gap-4 overflow-hidden border-0 bg-brand-gradient p-6 text-white sm:flex-row sm:items-center">
          <div className="rounded-2xl bg-white/15 p-3"><Link2 className="size-6" /></div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Connect Instagram or YouTube to get started</h2>
            <p className="text-sm text-white/80">Instagram Business/Creator accounts or a YouTube channel. It takes about a minute.</p>
          </div>
          <Button asChild variant="secondary"><Link href="/app/accounts">Connect an account<ArrowRight /></Link></Button>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[110px]" />) : (
          <>
            <Tile icon={CalendarClock} label="Scheduled, next 7 days" value={data.scheduledNext7Days} tone="bg-primary/10 text-primary" href="/app/posts" />
            <Tile icon={CheckCircle2} label="Published, last 30 days" value={data.publishedLast30Days} tone="bg-success/10 text-success" href="/app/posts?status=published,partially_published" />
            <Tile icon={Eye} label="Reach, last 30 days" value={compact(data.reachLast30Days)} tone="bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400" href="/app/analytics" />
            <Tile icon={AlertTriangle} label="Failed, last 7 days" value={data.failedLast7Days} tone={data.failedLast7Days ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'} href="/app/posts?status=failed" />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Up next</CardTitle>
            <Link href="/app/calendar" className="text-sm text-primary hover:underline">Open calendar</Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-40" />}
            {data?.upcoming.map((p) => (
              <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition hover:bg-muted/50">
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
            <Link href="/app/logs" className="text-sm text-primary hover:underline">All logs</Link>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {data?.activity.map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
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
          <CardHeader className="flex-row items-center justify-between"><CardTitle>Accounts</CardTitle><Link href="/app/accounts" className="text-sm text-primary hover:underline">Manage</Link></CardHeader>
          <CardContent className="space-y-3">
            {accounts?.map((a) => (
              <div key={a.id} className="flex items-center gap-3">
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
