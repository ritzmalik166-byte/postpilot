'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Users, FileText, Eye, Heart, ExternalLink, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import { fmt, fmtDateTime } from '@/lib/time';
import { compact, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, CardContent, CardHeader, CardTitle, CardDescription, Segmented, Skeleton } from '@/components/ui';
import { PlatformIcon, PLATFORM_NAMES } from '@/components/brand';
import { Thumb } from '@/components/app/bits';
import { PostDetail } from '@/components/app/PostDetail';
import { FacebookInsights } from '@/components/app/FacebookInsights';

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };
const COLOR = { facebook: '#1877F2', youtube: '#FF0000', linkedin: '#0A66C2' };
const RANGES = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }];

/** One network's page on the dashboard (Facebook, YouTube, LinkedIn): pick a profile, see its numbers and the posts PostPilot published there. */
export function NetworkInsights({ platform, accounts, tz, initialAccountId = null }) {
  const list = accounts.filter((a) => a.platform === platform);
  const [accountId, setAccountId] = useState(initialAccountId);
  const [days, setDays] = useState('30');
  const [openId, setOpenId] = useState(null);
  const account = list.find((a) => a.id === accountId) || list[0];
  const name = PLATFORM_NAMES[platform] || platform;
  const color = COLOR[platform] || 'hsl(var(--primary))';

  const { data, isLoading, error } = useQuery({
    queryKey: ['account-analytics', account?.id, days],
    queryFn: () => api(`/analytics/accounts/${account.id}?days=${days}`),
    enabled: !!account, staleTime: 5 * 60_000,
  });
  if (!account) return null;

  const t = data?.totals || {};
  const seen = platform === 'youtube' ? t.views : (t.reach || t.views);
  const tiles = [
    { icon: Users, label: platform === 'youtube' ? 'Subscribers' : 'Followers', value: compact(data?.account.followers_count ?? account.followers_count) },
    { icon: FileText, label: 'Posts published', value: t.posts ?? 0, hint: `Through PostPilot, last ${days} days` },
    { icon: Eye, label: platform === 'youtube' ? 'Views' : 'Reach', value: compact(seen || 0) },
    { icon: Heart, label: 'Likes and comments', value: compact((t.likes || 0) + (t.comments || 0)), hint: t.engagementRate != null ? `${(t.engagementRate * 100).toFixed(1)}% engagement rate` : undefined },
  ];

  return (
    <div className="min-w-0 space-y-6">
      <Card className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="relative shrink-0"><Avatar src={account.avatar_url} name={account.username} className="size-12" /><PlatformIcon platform={platform} size="sm" className="absolute -bottom-1 -right-1 size-[18px] rounded-[5px] bg-card p-px ring-1 ring-card" /></span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-extrabold">{account.display_name || account.username}</p>
            <p className="text-sm text-muted-foreground">{name} · <Badge tone={account.status === 'active' ? 'success' : 'destructive'}>{account.status === 'active' ? 'Healthy' : 'Reconnect'}</Badge></p>
          </div>
        </div>
        <Segmented value={days} onChange={setDays} options={RANGES} />
      </Card>

      {list.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {list.map((a) => (
            <button key={a.id} type="button" onClick={() => setAccountId(a.id)}
              className={cn('flex max-w-full items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-sm font-medium transition hover:border-primary/50', a.id === account.id && 'border-primary bg-primary/5 text-primary')}>
              <Avatar src={a.avatar_url} name={a.username} className="size-6" /><span className="truncate">{a.display_name || a.username}</span>
            </button>
          ))}
        </div>
      )}

      {error && <p className="break-words rounded-lg bg-warning/10 px-3 py-2 text-sm">{error.message}</p>}

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {tiles.map((k) => (
          <Card key={k.label} className="min-w-0 p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: `${color}1A`, color }}><k.icon className="size-4" /></span>
              <span className="min-w-0 text-sm font-semibold leading-tight">{k.label}</span>
            </div>
            {isLoading ? <Skeleton className="mt-4 h-9 w-20" /> : <div className="mt-3 font-display text-2xl font-extrabold tabular-nums leading-none sm:text-3xl">{k.value}</div>}
            {k.hint && <p className="mt-2 text-xs text-muted-foreground">{k.hint}</p>}
          </Card>
        ))}
      </div>

      {platform === 'facebook' && !account.is_simulated && <FacebookInsights account={account} days={days} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card className="min-w-0">
          <CardHeader><CardTitle>{platform === 'youtube' ? 'Subscribers' : 'Followers'} over time</CardTitle><CardDescription>One point per day PostPilot checked the profile.</CardDescription></CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-56" /> : data?.followers.length > 1 ? (
              <div className="h-56">
                <ResponsiveContainer>
                  <AreaChart data={data.followers} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'short' })} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={compact} domain={['auto', 'auto']} />
                    <Tooltip formatter={(v) => [Number(v).toLocaleString('en-IN'), 'Followers']} labelFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'long' })} />
                    <Area type="monotone" dataKey="followers" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-16 text-center text-sm text-muted-foreground">Not enough history yet. The chart fills in as PostPilot checks this profile each day.</p>}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div className="min-w-0"><CardTitle>Posts</CardTitle><CardDescription>Published to this profile through PostPilot, last {days} days.</CardDescription></div>
            <Link href="/app/analytics" className="shrink-0 whitespace-nowrap text-sm font-semibold text-primary hover:underline">Full analytics</Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-40" />}
            {data?.posts.slice(0, 8).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card p-2.5 sm:flex-nowrap">
                <Thumb url={p.thumb} kind={p.thumb_kind} type={p.post_type} className="size-12" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.caption || <span className="italic text-muted-foreground">No caption</span>}</p>
                  <p className="text-xs text-muted-foreground">{fmtDateTime(p.published_at, tz)} · {compact(p.metrics.reach || p.metrics.views || 0)} {platform === 'youtube' ? 'views' : 'reach'} · {compact(p.metrics.likes || 0)} likes · {compact(p.metrics.comments || 0)} comments</p>
                </div>
                <div className="flex w-full shrink-0 items-center justify-end gap-3 sm:w-auto">
                  <Button size="sm" variant="outline" onClick={() => setOpenId(p.id)}><Eye />View</Button>
                  {p.permalink && <Button asChild size="sm" variant="ghost" title={`See live on ${name}`}><a href={p.permalink} target="_blank" rel="noreferrer" aria-label={`See live on ${name}`}><ExternalLink /></a></Button>}
                </div>
              </div>
            ))}
            {data && !data.posts.length && (
              <div className="rounded-lg border border-dashed p-8 text-center">
                <p className="text-sm text-muted-foreground">Nothing published to this profile in the last {days} days.</p>
                <Button asChild variant="link"><Link href="/app/compose">Create a post<ArrowRight /></Link></Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <PostDetail postId={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </div>
  );
}
