'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { BarChart3, Users, Eye, Heart, Send, Sparkles, ExternalLink, MessageCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmt, WEEKDAY_NAMES } from '@/lib/time';
import { compact, pct, POST_TYPES, cn } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Select, Segmented, Skeleton, EmptyState, Button, PageHeader, Badge } from '@/components/ui';
import { Thumb } from '@/components/app/bits';
import { PlatformIcon, PLATFORM_NAMES } from '@/components/brand';
import { FacebookInsights } from '@/components/app/FacebookInsights';

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };

function ChartTooltip({ active, payload, label, format = (v) => v, labelFormat = (l) => l }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 text-muted-foreground">{labelFormat(label)}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 font-medium text-foreground">
          <span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}: {format(p.value)}
        </p>
      ))}
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4" />{label}</div>
      <div className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}

function Analytics() {
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const { data: allAccounts } = useAccounts();
  const [accountId, setAccountId] = useState('');
  const [days, setDays] = useState('30');
  // ?network=facebook narrows the page to one channel of the brand (the sidebar's Channels links land here).
  const router = useRouter();
  const param = useSearchParams().get('network');
  const used = [...new Set((allAccounts || []).map((a) => a.platform))];
  const network = param && PLATFORM_NAMES[param] ? param : null;
  const accounts = network ? allAccounts?.filter((a) => a.platform === network) : allAccounts;
  const account = accounts?.find((a) => String(a.id) === accountId) || accounts?.[0];
  const go = (n) => { setAccountId(''); router.replace(n ? `/app/analytics?network=${n}` : '/app/analytics'); };

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', workspace.id, account?.id, days],
    queryFn: () => api(`/analytics/accounts/${account.id}?days=${days}`),
    enabled: !!account,
  });
  const { data: best } = useQuery({
    queryKey: ['best-times', workspace.id, account?.id],
    queryFn: () => api(`/analytics/best-times?accountId=${account.id}`),
    enabled: !!account,
  });

  if (network && accounts && !accounts.length) {
    return <EmptyState icon={BarChart3} title={`${PLATFORM_NAMES[network]} isn't connected to this brand`} description={`Connect a ${PLATFORM_NAMES[network]} profile to see its followers, reach and engagement here.`}
      action={<div className="flex flex-wrap justify-center gap-2"><Button asChild><Link href={`/app/accounts?connect=${network}`}>Connect {PLATFORM_NAMES[network]}</Link></Button>{used.length > 0 && <Button variant="outline" onClick={() => go(null)}>See all channels</Button>}</div>} />;
  }
  if (accounts && !accounts.length) {
    return <EmptyState icon={BarChart3} title="No accounts yet" description="Connect an Instagram account or Facebook Page to see followers, reach and engagement." action={<Button asChild><Link href="/app/accounts">Connect account</Link></Button>} />;
  }

  const followers = data?.followers.map((f) => ({ date: f.date, followers: f.followers })) || [];
  const first = followers[0]?.followers;
  const last = followers[followers.length - 1]?.followers ?? account?.followers_count;
  const growth = first != null && last != null ? last - first : null;
  const byType = data?.byType.map((t) => ({ type: POST_TYPES[t.type]?.label || t.type, rate: t.reach ? t.engagement / t.reach : 0, posts: t.posts })) || [];

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title={network ? `${PLATFORM_NAMES[network]} analytics` : 'Analytics'} description="Performance of posts published through PostPilot. Updated every 6 hours."
        actions={<>
          {accounts?.length > 1 && <Select value={account?.id} onChange={(e) => setAccountId(e.target.value)} className="w-full sm:w-64">{accounts.map((a) => <option key={a.id} value={a.id}>{a.platform === 'instagram' ? '@' : ''}{['linkedin', 'facebook'].includes(a.platform) ? a.display_name || a.username : a.username} · {{ youtube: 'YouTube', linkedin: 'LinkedIn', facebook: 'Facebook' }[a.platform] || 'Instagram'}</option>)}</Select>}
          <Segmented value={days} onChange={setDays} options={[{ value: '7', label: '7d' }, { value: '30', label: '30d' }, { value: '90', label: '90d' }]} />
        </>} />

      {used.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Channel">
          {[null, ...used].map((n) => (
            <button key={n || 'all'} type="button" role="tab" aria-selected={network === n} onClick={() => go(n)}
              className={cn('inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
                network === n ? 'border-primary bg-accent text-primary' : 'bg-card text-muted-foreground hover:border-input hover:text-foreground')}>
              {n ? <PlatformIcon platform={n} size="sm" /> : <BarChart3 className="size-4" />}{n ? PLATFORM_NAMES[n] : 'All channels'}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[118px]" />) : (
          <>
            <Stat icon={Users} label={account?.platform === 'youtube' ? 'Subscribers' : 'Followers'} value={compact(last)} sub={growth != null ? `${growth >= 0 ? '+' : ''}${growth.toLocaleString('en-IN')} in ${days} days` : 'Tracking starts today'} />
            <Stat icon={Eye} label="Reach" value={compact(data?.totals.reach || 0)} sub={`Across ${data?.totals.posts || 0} posts`} />
            <Stat icon={Heart} label="Engagement rate" value={pct(data?.totals.engagementRate)} sub="(likes + comments + saves + shares) ÷ reach" />
            <Stat icon={Send} label="Posts published" value={data?.totals.posts ?? 0} sub={`Last ${days} days`} />
          </>
        )}
      </div>

      {account?.platform === 'facebook' && !account.is_simulated && <FacebookInsights account={account} days={days} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>Followers</CardTitle><CardDescription>Daily snapshot. History builds up from the day the account was connected.</CardDescription></CardHeader>
          <CardContent className="h-60 min-w-0 sm:h-72">
            {followers.length > 1 ? (
              <ResponsiveContainer>
                <AreaChart data={followers} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fill-followers" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'short' })} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} domain={['auto', 'auto']} tickFormatter={compact} />
                  <Tooltip content={<ChartTooltip format={(v) => v.toLocaleString('en-IN')} labelFormat={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'long', year: 'numeric' })} />} cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeDasharray: '3 3' }} />
                  <Area type="monotone" dataKey="followers" name="Followers" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#fill-followers)" activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <div className="grid h-full place-items-center text-sm text-muted-foreground">Come back tomorrow: the chart appears after two daily snapshots.</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Engagement rate by format</CardTitle><CardDescription>Which post type works best for this audience.</CardDescription></CardHeader>
          <CardContent className="h-60 min-w-0 sm:h-72">
            {byType.length ? (
              <ResponsiveContainer>
                <BarChart data={byType} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="30%">
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="type" tick={AXIS} tickLine={false} axisLine={false} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
                  <Tooltip content={<ChartTooltip format={pct} />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} />
                  <Bar dataKey="rate" name="Engagement rate" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            ) : <div className="grid h-full place-items-center text-sm text-muted-foreground">No published posts in this period.</div>}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>Top posts</CardTitle><CardDescription>Ranked by total engagement.</CardDescription></CardHeader>
          <CardContent className="divide-y">
            {data?.topPosts.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5 py-3 sm:gap-3">
                <Thumb url={p.thumb} kind={p.thumb_kind} type={p.post_type} className="size-12 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 break-all text-sm font-medium">{p.caption || <span className="italic text-muted-foreground">No caption</span>}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:gap-x-4">
                    <span>{fmt(p.published_at, tz, { day: 'numeric', month: 'short' })}</span>
                    <span className="flex items-center gap-1"><Eye className="size-3.5" />{p.metrics.reach != null ? compact(p.metrics.reach) : '–'}</span>
                    <span className="flex items-center gap-1"><Heart className="size-3.5" />{p.metrics.likes != null ? compact(p.metrics.likes) : '–'}</span>
                    <span className="flex items-center gap-1"><MessageCircle className="size-3.5" />{p.metrics.comments != null ? compact(p.metrics.comments) : '–'}</span>
                    {p.engagementRate != null && <span className="font-semibold tabular-nums text-primary sm:hidden">{pct(p.engagementRate)}</span>}
                  </div>
                </div>
                {p.engagementRate != null && <Badge tone="primary" className="hidden shrink-0 tabular-nums sm:inline-flex">{pct(p.engagementRate)}</Badge>}
                {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Open post"><ExternalLink className="size-4" /></a>}
              </div>
            ))}
            {data && !data.topPosts.length && <p className="py-6 text-center text-sm text-muted-foreground">Publish a few posts to see what performs best.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" />Best times to post</CardTitle>
            <CardDescription>{best?.source === 'your-data' ? `Learned from ${best.sampleSize} of your posts` : 'Industry averages until you have 8+ published posts'} · {tz.replace('_', ' ')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="divide-y">
              {best?.slots.map((s, i) => (
                <li key={`${s.weekday}-${s.hour}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{i + 1}</span>
                  <span className="w-10 shrink-0 font-medium">{WEEKDAY_NAMES[s.weekday]}</span>
                  <span className="whitespace-nowrap rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums">{new Date(Date.UTC(2000, 0, 1, s.hour)).toLocaleTimeString('en-IN', { hour: 'numeric', timeZone: 'UTC' })}</span>
                  {s.score != null && <span className="ml-auto whitespace-nowrap text-xs text-muted-foreground">{pct(s.score)} avg · {s.posts} posts</span>}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return <Suspense><Analytics /></Suspense>;
}
