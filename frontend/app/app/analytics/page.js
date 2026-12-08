'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { BarChart3, Users, Eye, Heart, Send, Sparkles, ExternalLink } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmt, WEEKDAY_NAMES } from '@/lib/time';
import { compact, pct, POST_TYPES } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Select, Segmented, Skeleton, EmptyState, Button, PageHeader, Badge } from '@/components/ui';
import { Thumb } from '@/components/app/bits';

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

export default function AnalyticsPage() {
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const { data: accounts } = useAccounts();
  const [accountId, setAccountId] = useState('');
  const [days, setDays] = useState('30');
  const account = accounts?.find((a) => String(a.id) === accountId) || accounts?.[0];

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

  if (accounts && !accounts.length) {
    return <EmptyState icon={BarChart3} title="No accounts yet" description="Connect Instagram to see followers, reach and engagement." action={<Button asChild><Link href="/app/accounts">Connect account</Link></Button>} />;
  }

  const followers = data?.followers.map((f) => ({ date: f.date, followers: f.followers })) || [];
  const first = followers[0]?.followers;
  const last = followers[followers.length - 1]?.followers ?? account?.followers_count;
  const growth = first != null && last != null ? last - first : null;
  const byType = data?.byType.map((t) => ({ type: POST_TYPES[t.type]?.label || t.type, rate: t.reach ? t.engagement / t.reach : 0, posts: t.posts })) || [];

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="Performance of posts published through PostPilot. Updated every 6 hours."
        actions={<>
          {accounts?.length > 1 && <Select value={account?.id} onChange={(e) => setAccountId(e.target.value)} className="w-64">{accounts.map((a) => <option key={a.id} value={a.id}>{a.platform === 'instagram' ? '@' : ''}{a.platform === 'linkedin' ? a.display_name || a.username : a.username} · {{ youtube: 'YouTube', linkedin: 'LinkedIn' }[a.platform] || 'Instagram'}</option>)}</Select>}
          <Segmented value={days} onChange={setDays} options={[{ value: '7', label: '7d' }, { value: '30', label: '30d' }, { value: '90', label: '90d' }]} />
        </>} />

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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Followers</CardTitle><CardDescription>Daily snapshot. History builds up from the day the account was connected.</CardDescription></CardHeader>
          <CardContent className="h-72">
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
          <CardContent className="h-72">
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Top posts</CardTitle><CardDescription>Ranked by total engagement.</CardDescription></CardHeader>
          <CardContent className="divide-y">
            {data?.topPosts.map((p) => (
              <div key={p.id} className="flex items-center gap-3 py-3">
                <Thumb url={p.thumb} kind={p.thumb_kind} type={p.post_type} className="size-12" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{p.caption || <span className="italic text-muted-foreground">No caption</span>}</p>
                  <p className="text-xs text-muted-foreground">{fmt(p.published_at, tz, { day: 'numeric', month: 'short' })} · {compact(p.metrics.reach)} reach · {compact(p.metrics.likes)} likes · {compact(p.metrics.comments)} comments</p>
                </div>
                <Badge tone="primary" className="tabular-nums">{pct(p.engagementRate)}</Badge>
                {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground" aria-label="Open on Instagram"><ExternalLink className="size-4" /></a>}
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
            <ol className="space-y-2">
              {best?.slots.map((s, i) => (
                <li key={`${s.weekday}-${s.hour}`} className="flex items-center gap-3 text-sm">
                  <span className="grid size-6 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{i + 1}</span>
                  <span className="w-12 font-medium">{WEEKDAY_NAMES[s.weekday]}</span>
                  <span className="tabular-nums">{new Date(Date.UTC(2000, 0, 1, s.hour)).toLocaleTimeString('en-IN', { hour: 'numeric', timeZone: 'UTC' })}</span>
                  {s.score != null && <span className="ml-auto text-xs text-muted-foreground">{pct(s.score)} avg · {s.posts} posts</span>}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
