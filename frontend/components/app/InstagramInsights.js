'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import {
  Users, Eye, PlayCircle, Heart, MessageCircle, Bookmark, Send, MousePointerClick, UserRound, RefreshCw, ExternalLink,
  Images, Film, Image as ImageIcon, AlertTriangle, Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import { compact, pct, cn } from '@/lib/utils';
import { fmt, relative } from '@/lib/time';
import { Avatar, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Kpi, Segmented, Select, Skeleton } from '@/components/ui';

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };
const TYPE = {
  reel: { label: 'Reel', icon: Film },
  carousel: { label: 'Carousel', icon: Images },
  image: { label: 'Photo', icon: ImageIcon },
  video: { label: 'Video', icon: PlayCircle },
};
const SORTS = [
  { value: 'recent', label: 'Latest' },
  { value: 'reach', label: 'Reach' },
  { value: 'interactions', label: 'Engagement' },
];

function PostCard({ p, tz }) {
  const T = TYPE[p.type] || TYPE.image;
  return (
    <a href={p.permalink} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-xl border bg-card transition hover:border-primary/40 hover:shadow-card">
      <div className="relative aspect-square bg-muted">
        {p.thumb
          ? <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover transition group-hover:scale-[1.02]" />
          : <div className="grid size-full place-items-center text-muted-foreground"><T.icon className="size-6" /></div>}
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white"><T.icon className="size-3" />{T.label}</span>
        {p.engagementRate != null && <span className="absolute right-2 top-2 rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">{pct(p.engagementRate)}</span>}
        <ExternalLink className="absolute bottom-2 right-2 size-4 text-white opacity-0 drop-shadow transition group-hover:opacity-100" />
      </div>
      <div className="space-y-2 p-3">
        <p className="line-clamp-2 min-h-[2.5em] text-xs text-muted-foreground">{p.caption || <span className="italic">No caption</span>}</p>
        <div className="grid grid-cols-3 gap-1 text-center text-[11px]">
          <span title="Reach"><Eye className="mx-auto mb-0.5 size-3.5 text-muted-foreground" /><b className="tabular-nums">{compact(p.reach)}</b></span>
          <span title="Likes"><Heart className="mx-auto mb-0.5 size-3.5 text-muted-foreground" /><b className="tabular-nums">{compact(p.likes)}</b></span>
          <span title="Comments"><MessageCircle className="mx-auto mb-0.5 size-3.5 text-muted-foreground" /><b className="tabular-nums">{compact(p.comments)}</b></span>
          <span title="Views"><PlayCircle className="mx-auto mb-0.5 size-3.5 text-muted-foreground" /><b className="tabular-nums">{compact(p.views)}</b></span>
          <span title="Saves"><Bookmark className="mx-auto mb-0.5 size-3.5 text-muted-foreground" /><b className="tabular-nums">{compact(p.saved)}</b></span>
          <span title="Shares"><Send className="mx-auto mb-0.5 size-3.5 text-muted-foreground" /><b className="tabular-nums">{compact(p.shares)}</b></span>
        </div>
        <p className="text-[11px] text-muted-foreground">{fmt(p.timestamp, tz, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      </div>
    </a>
  );
}

/** Live Instagram insights for one connected profile: totals, daily reach and every recent post with its numbers. */
export function InstagramInsights({ accounts, tz }) {
  const ig = accounts.filter((a) => a.platform === 'instagram');
  const [accountId, setAccountId] = useState('');
  const [days, setDays] = useState('30');
  const [sort, setSort] = useState('recent');
  const qc = useQueryClient();
  const account = ig.find((a) => String(a.id) === accountId) || ig[0];

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['ig-live', account?.id, days],
    queryFn: () => api(`/analytics/instagram/${account.id}/live?days=${days}`),
    enabled: !!account,
    staleTime: 5 * 60_000,
  });
  if (!account) return null;

  const refresh = async () => {
    const fresh = await api(`/analytics/instagram/${account.id}/live?days=${days}&refresh=1`);
    qc.setQueryData(['ig-live', account.id, days], fresh);
  };

  const t = data?.totals || {};
  const p = data?.profile || account;
  const newFollowers = data?.followersDaily?.reduce((s, d) => s + d.value, 0);
  const insightsMissing = data?.errors?.insights;
  const posts = [...(data?.posts || [])].sort((a, b) => (sort === 'recent' ? new Date(b.timestamp) - new Date(a.timestamp) : (b[sort] ?? -1) - (a[sort] ?? -1)));
  const top = [...(data?.posts || [])].sort((a, b) => b.interactions - a.interactions)[0];

  return (
    <section className="space-y-4">
      {/* Profile header */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <Avatar src={p.avatar_url} name={p.username} className="size-14 ring-2 ring-fuchsia-500/60 ring-offset-2 ring-offset-card" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <a href={`https://instagram.com/${p.username}`} target="_blank" rel="noreferrer" className="truncate text-lg font-bold hover:underline">@{p.username}</a>
                <Badge tone="success">Live</Badge>
              </div>
              {p.display_name && <p className="truncate text-sm text-muted-foreground">{p.display_name}</p>}
              <div className="mt-1 flex gap-4 text-sm">
                <span><b className="tabular-nums">{compact(p.followers_count)}</b> <span className="text-muted-foreground">followers</span></span>
                <span><b className="tabular-nums">{compact(p.following_count)}</b> <span className="text-muted-foreground">following</span></span>
                <span><b className="tabular-nums">{compact(p.media_count)}</b> <span className="text-muted-foreground">posts</span></span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ig.length > 1 && (
              <Select value={account.id} onChange={(e) => setAccountId(e.target.value)} className="w-52">
                {ig.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}
              </Select>
            )}
            <Segmented value={days} onChange={setDays} options={[{ value: '7', label: '7d' }, { value: '14', label: '14d' }, { value: '30', label: '30d' }]} />
            <button type="button" onClick={refresh} disabled={isFetching} className="grid size-9 place-items-center rounded-lg border bg-card text-muted-foreground transition hover:text-foreground disabled:opacity-50" aria-label="Refresh from Instagram">
              <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />
            </button>
          </div>
        </div>
        {data?.fetchedAt && <p className="mt-3 text-xs text-muted-foreground">Live from Instagram · updated {relative(data.fetchedAt)}</p>}
      </Card>

      {insightsMissing && (
        <Card className="flex items-start gap-3 border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-semibold">Reach, views and other insights need the <code>instagram_manage_insights</code> permission.</p>
            <p className="text-muted-foreground">Likes and comments still show below. Add that permission to the Meta login configuration, then reconnect this profile. Instagram said: {insightsMissing}</p>
          </div>
        </Card>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi icon={Eye} color="sky" label={`Reach · ${days}d`} value={compact(t.reach)} loading={isLoading} hint="Unique accounts that saw your content" />
        <Kpi icon={PlayCircle} color="blue" label={`Views · ${days}d`} value={compact(t.views)} loading={isLoading} hint="Times your content was played or shown" />
        <Kpi icon={Heart} color="red" label={`Interactions · ${days}d`} value={compact(t.total_interactions)} loading={isLoading} hint={`${compact(t.accounts_engaged)} accounts engaged`} />
        <Kpi icon={Users} color="green" label={`New followers · ${days}d`} value={newFollowers != null && data?.followersDaily?.length ? `+${compact(newFollowers)}` : compact(p.followers_count)} loading={isLoading} hint={data?.followersDaily?.length ? `${compact(p.followers_count)} total` : 'Total followers'} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { icon: Heart, label: 'Likes', v: t.likes }, { icon: MessageCircle, label: 'Comments', v: t.comments },
          { icon: Bookmark, label: 'Saves', v: t.saves }, { icon: Send, label: 'Shares', v: t.shares },
          { icon: UserRound, label: 'Profile visits', v: t.profile_views }, { icon: MousePointerClick, label: 'Link clicks', v: t.website_clicks },
        ].map(({ icon: I, label, v }) => (
          <Card key={label} className="flex items-center gap-3 p-3">
            <I className="size-4 text-muted-foreground" />
            <div><p className="text-[11px] text-muted-foreground">{label}</p>{isLoading ? <Skeleton className="h-5 w-10" /> : <p className="font-bold tabular-nums">{compact(v)}</p>}</div>
          </Card>
        ))}
      </div>

      {/* Reach chart + formats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Daily reach</CardTitle><CardDescription>Accounts reached each day, last {days} days.</CardDescription></CardHeader>
          <CardContent className="h-64">
            {isLoading ? <Skeleton className="h-full" /> : data?.reachDaily?.length > 1 ? (
              <ResponsiveContainer>
                <AreaChart data={data.reachDaily} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ig-reach" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'short' })} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} tickFormatter={compact} />
                  <Tooltip
                    formatter={(v) => [Number(v).toLocaleString('en-IN'), 'Reach']}
                    labelFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'long' })}
                    contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#ig-reach)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">{insightsMissing ? 'Needs the insights permission.' : 'Not enough data for this period yet.'}</div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" />What works</CardTitle><CardDescription>Average per post, from the latest {data?.posts?.length || 0} posts.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {isLoading && <Skeleton className="h-32" />}
            {[...(data?.byType || [])].sort((a, b) => b.avgInteractions - a.avgInteractions).map((f) => {
              const T = TYPE[f.type] || TYPE.image;
              const max = Math.max(...data.byType.map((x) => x.avgInteractions), 1);
              return (
                <div key={f.type} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium"><T.icon className="size-4 text-muted-foreground" />{T.label} <span className="text-xs font-normal text-muted-foreground">· {f.posts} posts</span></span>
                    <span className="tabular-nums text-xs text-muted-foreground">{compact(f.avgInteractions)} eng · {compact(f.avgReach)} reach</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(f.avgInteractions / max) * 100}%` }} /></div>
                </div>
              );
            })}
            {top && (
              <a href={top.permalink} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-3 rounded-lg border p-2 transition hover:border-primary/40">
                {top.thumb && <img src={top.thumb} alt="" referrerPolicy="no-referrer" className="size-12 rounded-md object-cover" />}
                <div className="min-w-0 text-xs">
                  <p className="font-semibold">Top post</p>
                  <p className="truncate text-muted-foreground">{top.caption || 'No caption'}</p>
                  <p className="tabular-nums">{compact(top.interactions)} interactions · {compact(top.reach)} reach</p>
                </div>
              </a>
            )}
            {data?.avgEngagementRate != null && <p className="text-xs text-muted-foreground">Average engagement rate: <b className="text-foreground">{pct(data.avgEngagementRate)}</b> of reach</p>}
          </CardContent>
        </Card>
      </div>

      {/* Posts */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div><CardTitle>Posts</CardTitle><CardDescription>Latest posts on @{p.username} with their own numbers. Click one to open it on Instagram.</CardDescription></div>
          <Segmented value={sort} onChange={setSort} options={SORTS} />
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4]" />)}</div>
          ) : posts.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{posts.map((x) => <PostCard key={x.id} p={x} tz={tz} />)}</div>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">{data?.errors?.media ? `Could not load posts: ${data.errors.media}` : 'No posts on this profile yet.'}</p>}
        </CardContent>
      </Card>
    </section>
  );
}
