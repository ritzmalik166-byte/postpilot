'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import {
  Users, Eye, PlayCircle, Heart, MessageCircle, Bookmark, Send, MousePointerClick, UserRound, RefreshCw, ExternalLink,
  Images, Film, Image as ImageIcon, AlertTriangle, Sparkles, Instagram, Trophy, Copy, Check, Activity, Percent, ChevronDown, UserPlus,
} from 'lucide-react';
import { api } from '@/lib/api';
import { compact, pct, cn } from '@/lib/utils';
import { fmt, relative } from '@/lib/time';
import {
  Avatar, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, DialogContent, Kpi, Popover, PopoverContent, PopoverTrigger, Segmented, Skeleton, Tip,
} from '@/components/ui';

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };
const TYPE = {
  reel: { label: 'Reel', icon: Film },
  carousel: { label: 'Carousel', icon: Images },
  image: { label: 'Photo', icon: ImageIcon },
  video: { label: 'Video', icon: PlayCircle },
};

const COLS = [
  { key: 'reach', label: 'Reach', icon: Eye },
  { key: 'views', label: 'Views', icon: PlayCircle },
  { key: 'likes', label: 'Likes', icon: Heart },
  { key: 'comments', label: 'Comments', icon: MessageCircle },
  { key: 'saved', label: 'Saves', icon: Bookmark },
  { key: 'shares', label: 'Shares', icon: Send },
  { key: 'interactions', label: 'Interactions', icon: Activity },
  { key: 'engagementRate', label: 'Eng. rate', icon: Percent, format: pct },
];

const num = (v, format) => (v == null ? '–' : format ? format(v) : v.toLocaleString('en-IN'));
const postDate = (p, tz) => fmt(p.timestamp, tz, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const title = (p) => p.caption?.split('\n')[0];

function PostThumb({ post, className, iconClass = 'size-4' }) {
  const T = TYPE[post.type] || TYPE.image;
  return (
    <span className={cn('relative block shrink-0 overflow-hidden bg-muted', className)}>
      {post.thumb && <img src={post.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}
      <span className="absolute bottom-1 right-1 grid place-items-center rounded bg-black/65 p-0.5 text-white"><T.icon className={iconClass} /></span>
    </span>
  );
}

/** Post table: one row per post, one sortable column per metric, best value per column highlighted, view + Instagram actions. */
function PostsTable({ posts, tz, sort, setSort, onView }) {
  const best = Object.fromEntries(COLS.map((c) => [c.key, Math.max(...posts.map((p) => p[c.key] ?? -1))]));
  const Th = ({ k, children, className }) => (
    <th className={cn('whitespace-nowrap px-3 py-2.5 font-semibold', className)}>
      <button type="button" onClick={() => setSort(k)} className={cn('inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground', sort === k && 'text-primary')}>
        {children}{sort === k && <span aria-hidden>↓</span>}
      </button>
    </th>
  );
  return (
    <div className="-mx-5 -mb-5 overflow-x-auto">
      <table className="w-full min-w-[1080px] text-sm">
        <thead className="border-y bg-muted/40 text-left text-[11px] text-muted-foreground">
          <tr>
            <Th k="recent" className="sticky left-0 z-10 bg-card bg-gradient-to-r from-muted/40 to-muted/40 pl-5">Post</Th>
            {COLS.map((c) => <Th key={c.key} k={c.key} className="text-right [&>button]:ml-auto [&>button]:flex">{c.label}</Th>)}
            <th className="px-3 py-2.5 pr-5 text-right font-semibold uppercase tracking-wide">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {posts.map((p) => {
            const T = TYPE[p.type] || TYPE.image;
            return (
              <tr key={p.id} onClick={() => onView(p)} className="group cursor-pointer transition hover:bg-primary/[0.04]">
                <td className="sticky left-0 z-10 bg-card py-2.5 pl-5 pr-3 shadow-[1px_0_0_hsl(var(--border))] group-hover:bg-gradient-to-r group-hover:from-primary/[0.04] group-hover:to-primary/[0.04]">
                  <div className="flex max-w-[160px] items-center gap-2 sm:max-w-[260px] sm:gap-3 xl:max-w-[340px]">
                    <PostThumb post={p} className="size-9 rounded-lg sm:size-12" iconClass="size-2.5" />
                    <span className="min-w-0">
                      <button type="button" className="block max-w-full truncate text-left font-medium group-hover:text-primary">{title(p) || <i className="text-muted-foreground">No caption</i>}</button>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                        <Badge tone="outline"><T.icon />{T.label}</Badge>{postDate(p, tz)}
                      </span>
                    </span>
                  </div>
                </td>
                {COLS.map((c) => {
                  const v = p[c.key];
                  const top = v != null && v > 0 && v === best[c.key];
                  return (
                    <td key={c.key} className="px-3 text-right tabular-nums">
                      <span className={cn('rounded-md px-1.5 py-0.5', top && 'bg-primary/15 font-semibold text-primary')}>{num(v, c.format)}</span>
                    </td>
                  );
                })}
                <td className="py-2.5 pl-3 pr-5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-1.5">
                    <Button type="button" variant="outline" size="sm" onClick={() => onView(p)}><Eye />View</Button>
                    {p.permalink && (
                      <Tip content="See live on Instagram">
                        <a href={p.permalink} target="_blank" rel="noreferrer" aria-label="See live on Instagram"
                          className="grid size-8 place-items-center rounded-lg bg-gradient-to-tr from-amber-500 via-pink-500 to-fuchsia-600 text-white shadow-sm transition hover:opacity-90">
                          <Instagram className="size-4" />
                        </a>
                      </Tip>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** One post in detail: preview, full caption, every metric against the profile average, and a link to the live post. */
function PostDialog({ post, posts, tz, username, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!post) return null;
  const T = TYPE[post.type] || TYPE.image;
  const avg = (k) => {
    const vals = posts.map((x) => x[k]).filter((v) => v != null);
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  };
  const copy = async () => {
    await navigator.clipboard.writeText(post.permalink);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl" title="Post performance" description={`${T.label} on @${username} · ${postDate(post, tz)}`}>
        <div className="grid gap-5 md:grid-cols-[280px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-3">
            <PostThumb post={post} className="mx-auto aspect-[4/5] w-full max-w-[180px] rounded-xl border md:max-w-[280px]" />
            {post.permalink && (
              <div className="flex gap-2">
                <Button asChild className="min-w-0 flex-1 border-0 px-3 bg-gradient-to-tr from-amber-500 via-pink-500 to-fuchsia-600 text-white hover:opacity-90">
                  <a href={post.permalink} target="_blank" rel="noreferrer"><Instagram /><span className="truncate">See live on Instagram</span><ExternalLink className="max-xs:hidden" /></a>
                </Button>
                <Tip content={copied ? 'Copied' : 'Copy link'}>
                  <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copy post link">{copied ? <Check className="text-success" /> : <Copy />}</Button>
                </Tip>
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Caption</p>
              <p className="max-h-36 overflow-y-auto whitespace-pre-line break-words rounded-lg bg-muted/50 p-3 text-sm scrollbar-thin">{post.caption || <i className="text-muted-foreground">No caption</i>}</p>
            </div>
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Performance · vs. your average post</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {COLS.map((c) => {
                  const v = post[c.key];
                  const a = avg(c.key);
                  const diff = v != null && a ? (v - a) / a : null;
                  return (
                    <div key={c.key} className="rounded-lg border p-3">
                      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><c.icon className="size-3.5" />{c.label}</p>
                      <p className="mt-1 font-display text-xl font-extrabold tabular-nums leading-none">{num(v, c.format)}</p>
                      <p className={cn('mt-1.5 text-[11px] font-semibold tabular-nums', diff == null ? 'text-muted-foreground' : diff >= 0 ? 'text-success' : 'text-destructive')}>
                        {diff == null ? 'No average yet' : `${diff >= 0 ? '+' : ''}${Math.round(diff * 100)}% vs avg`}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Gmail-style account switcher: avatar in the corner, current profile on top, the others one click away. */
function ProfileSwitcher({ accounts, current, onPick }) {
  const [open, setOpen] = useState(false);
  const others = accounts.filter((a) => a.id !== current.id);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip content={`Instagram profile: @${current.username}`} side="bottom">
        <PopoverTrigger asChild>
          <button type="button" aria-label="Switch Instagram profile" className="relative rounded-full outline-none transition hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-primary/30">
            <span className="block rounded-full bg-gradient-to-tr from-amber-500 via-pink-500 to-fuchsia-600 p-[2px]">
              <Avatar src={current.avatar_url} name={current.username} className="size-9 border-2 border-card" />
            </span>
            {accounts.length > 1 && <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full border bg-card text-muted-foreground shadow-sm"><ChevronDown className="size-3" /></span>}
          </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent className="w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-3xl bg-muted p-2">
        <div className="rounded-2xl bg-card px-4 pb-4 pt-5 text-center">
          <p className="truncate text-sm font-medium text-muted-foreground">@{current.username}</p>
          <span className="mx-auto mt-3 block w-fit rounded-full bg-gradient-to-tr from-amber-500 via-pink-500 to-fuchsia-600 p-[3px]">
            <Avatar src={current.avatar_url} name={current.username} className="size-16 border-[3px] border-card text-xl" />
          </span>
          <p className="mt-2 truncate font-display text-lg font-bold">{current.display_name || current.username}</p>
          <p className="text-xs text-muted-foreground">{compact(current.followers_count)} followers · {compact(current.media_count)} posts</p>
          <Button asChild variant="outline" size="sm" className="mt-3 rounded-full">
            <a href={`https://instagram.com/${current.username}`} target="_blank" rel="noreferrer"><Instagram />Open on Instagram</a>
          </Button>
        </div>
        <div className="mt-1 overflow-hidden rounded-2xl bg-card">
          {others.length > 0 && <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Switch profile</p>}
          <div className="max-h-56 overflow-y-auto scrollbar-thin">
            {others.map((a) => (
              <button key={a.id} type="button" onClick={() => { onPick(a.id); setOpen(false); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline-none">
                <Avatar src={a.avatar_url} name={a.username} className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{a.display_name || a.username}</span>
                  <span className="block truncate text-xs text-muted-foreground">@{a.username}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{compact(a.followers_count)}</span>
              </button>
            ))}
          </div>
          <Link href="/app/accounts" className={cn('flex items-center gap-3 px-4 py-3 text-sm font-semibold transition hover:bg-muted/70', others.length > 0 && 'border-t')}>
            <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary"><UserPlus className="size-4" /></span>
            Add another profile
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Live Instagram insights for one connected profile: totals, daily reach and every recent post with its numbers. */
export function InstagramInsights({ accounts, tz, initialAccountId }) {
  const ig = accounts.filter((a) => a.platform === 'instagram');
  const [accountId, setAccountId] = useState(String(initialAccountId || ''));
  const [days, setDays] = useState('30');
  const [sort, setSort] = useState('recent');
  const [viewing, setViewing] = useState(null);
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
  const SORTS = [{ value: 'recent', label: 'Latest' }, { value: 'reach', label: 'Reach' }, { value: 'interactions', label: 'Engagement' }];
  const top = [...(data?.posts || [])].sort((a, b) => b.interactions - a.interactions)[0];

  const reachDaily = data?.reachDaily || [];
  const peak = reachDaily.reduce((m, d) => (m && m.value >= d.value ? m : d), null);
  const avgDaily = reachDaily.length ? reachDaily.reduce((s, d) => s + d.value, 0) / reachDaily.length : null;
  const maxFormat = Math.max(...(data?.byType || []).map((x) => x.avgInteractions), 1);

  return (
    <section className="min-w-0 space-y-4">
      {/* Profile header */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <Avatar src={p.avatar_url} name={p.username} className="size-14 ring-2 ring-fuchsia-500/60 ring-offset-2 ring-offset-card" />
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <a href={`https://instagram.com/${p.username}`} target="_blank" rel="noreferrer" className="truncate text-lg font-bold hover:underline">@{p.username}</a>
                <Badge tone="success">Live</Badge>
              </div>
              {p.display_name && <p className="truncate text-sm text-muted-foreground">{p.display_name}</p>}
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
                <span><b className="tabular-nums">{compact(p.followers_count)}</b> <span className="text-muted-foreground">followers</span></span>
                <span><b className="tabular-nums">{compact(p.following_count)}</b> <span className="text-muted-foreground">following</span></span>
                <span><b className="tabular-nums">{compact(p.media_count)}</b> <span className="text-muted-foreground">posts</span></span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented value={days} onChange={setDays} options={[{ value: '7', label: '7d' }, { value: '14', label: '14d' }, { value: '30', label: '30d' }]} />
            <button type="button" onClick={refresh} disabled={isFetching} className="grid size-9 place-items-center rounded-lg border bg-card text-muted-foreground transition hover:text-foreground disabled:opacity-50" aria-label="Refresh from Instagram">
              <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />
            </button>
            <ProfileSwitcher accounts={ig} current={account} onPick={(id) => setAccountId(String(id))} />
          </div>
        </div>
        {data?.fetchedAt && <p className="mt-3 text-xs text-muted-foreground">Live from Instagram · updated {relative(data.fetchedAt)}</p>}
      </Card>

      {insightsMissing && (
        <Card className="flex items-start gap-3 border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <div className="min-w-0 break-words">
            <p className="font-semibold">Reach, views and other insights need the <code>instagram_manage_insights</code> permission.</p>
            <p className="text-muted-foreground">Likes and comments still show below. Add that permission to the Meta login configuration, then reconnect this profile. Instagram said: {insightsMissing}</p>
          </div>
        </Card>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <Kpi icon={Eye} color="sky" label={`Reach · ${days}d`} value={compact(t.reach)} loading={isLoading} hint="Unique accounts that saw your content" />
        <Kpi icon={PlayCircle} color="blue" label={`Views · ${days}d`} value={compact(t.views)} loading={isLoading} hint="Times your content was played or shown" />
        <Kpi icon={Heart} color="red" label={`Interactions · ${days}d`} value={compact(t.total_interactions)} loading={isLoading} hint={`${compact(t.accounts_engaged)} accounts engaged`} />
        <Kpi icon={Users} color="green" label={`New followers · ${days}d`} value={newFollowers != null && data?.followersDaily?.length ? `+${compact(newFollowers)}` : compact(p.followers_count)} loading={isLoading} hint={data?.followersDaily?.length ? `${compact(p.followers_count)} total` : 'Total followers'} />
      </div>

      {/* Engagement breakdown: one strip, six counts */}
      <Card className="grid grid-cols-2 gap-px overflow-hidden bg-border p-0 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { icon: Heart, label: 'Likes', v: t.likes, tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
          { icon: MessageCircle, label: 'Comments', v: t.comments, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
          { icon: Bookmark, label: 'Saves', v: t.saves, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
          { icon: Send, label: 'Shares', v: t.shares, tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-400' },
          { icon: UserRound, label: 'Profile visits', v: t.profile_views, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
          { icon: MousePointerClick, label: 'Link clicks', v: t.website_clicks, tone: 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400' },
        ].map(({ icon: I, label, v, tone }) => (
          <div key={label} className="flex items-center gap-2.5 bg-card p-3 sm:gap-3 sm:p-4">
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', tone)}><I className="size-4" /></span>
            <div className="min-w-0">
              {isLoading ? <Skeleton className="h-6 w-10" /> : <p className="font-display text-xl font-extrabold tabular-nums leading-none">{compact(v)}</p>}
              <p className="mt-1 text-xs leading-tight text-muted-foreground sm:truncate">{label}<span className="hidden sm:inline"> · {days}d</span></p>
            </div>
          </div>
        ))}
      </Card>

      {/* Reach chart + formats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="flex min-w-0 flex-col">
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0"><CardTitle>Daily reach</CardTitle><CardDescription>Accounts reached each day, last {days} days.</CardDescription></div>
            <div className="flex gap-4 sm:gap-6">
              {[
                { label: 'Total', value: compact(t.reach) },
                { label: 'Daily avg', value: avgDaily == null ? '–' : compact(Math.round(avgDaily)) },
                { label: peak ? `Best · ${fmt(peak.date, 'UTC', { day: 'numeric', month: 'short' })}` : 'Best day', value: peak ? compact(peak.value) : '–' },
              ].map((s) => (
                <div key={s.label} className="text-right">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{s.label}</p>
                  {isLoading ? <Skeleton className="ml-auto mt-1 h-5 w-10" /> : <p className="font-display text-lg font-extrabold tabular-nums leading-tight">{s.value}</p>}
                </div>
              ))}
            </div>
          </CardHeader>
          <CardContent className="h-60 min-w-0 flex-1 sm:h-72">
            {isLoading ? <Skeleton className="h-full" /> : reachDaily.length > 1 ? (
              <ResponsiveContainer>
                <AreaChart data={reachDaily} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ig-reach" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} tickMargin={8} tickFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'short' })} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} allowDecimals={false} tickFormatter={compact} />
                  <Tooltip
                    cursor={{ stroke: 'hsl(var(--primary))', strokeOpacity: 0.3, strokeDasharray: '4 4' }}
                    formatter={(v) => [Number(v).toLocaleString('en-IN'), 'Reach']}
                    labelFormatter={(d) => fmt(d, 'UTC', { weekday: 'short', day: 'numeric', month: 'long' })}
                    contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 10, fontSize: 12, boxShadow: '0 8px 24px rgb(0 0 0 / 0.12)' }}
                  />
                  <Area type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2.5} fill="url(#ig-reach)" dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--card))' }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <div className="grid h-full place-items-center text-center text-sm text-muted-foreground">{insightsMissing ? 'Needs the insights permission.' : 'Not enough data for this period yet.'}</div>}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="min-w-0"><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" />What works</CardTitle><CardDescription>Average per post, latest {data?.posts?.length || 0} posts.</CardDescription></div>
            {data?.avgEngagementRate != null && (
              <div className="shrink-0 rounded-lg bg-primary/10 px-3 py-1.5 text-right">
                <p className="font-display text-lg font-extrabold tabular-nums leading-tight text-primary">{pct(data.avgEngagementRate)}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-primary/80">Avg eng. rate</p>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading && <Skeleton className="h-40" />}
            {[...(data?.byType || [])].sort((a, b) => b.avgInteractions - a.avgInteractions).map((f, i) => {
              const T = TYPE[f.type] || TYPE.image;
              return (
                <div key={f.type} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">
                      <span className={cn('grid size-7 shrink-0 place-items-center rounded-md', i === 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}><T.icon className="size-3.5" /></span>
                      {T.label}
                      <span className="text-xs font-normal text-muted-foreground">{f.posts} {f.posts === 1 ? 'post' : 'posts'}</span>
                      {i === 0 && <Badge tone="primary">Best</Badge>}
                    </span>
                    <span className="ml-auto shrink-0 text-right text-xs tabular-nums text-muted-foreground"><b className="text-sm text-foreground">{compact(f.avgInteractions)}</b> eng · {compact(f.avgReach)} reach</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className={cn('h-full rounded-full transition-all', i === 0 ? 'bg-gradient-to-r from-primary to-fuchsia-500' : 'bg-primary/50')} style={{ width: `${Math.max((f.avgInteractions / maxFormat) * 100, 2)}%` }} />
                  </div>
                </div>
              );
            })}
            {top && (
              <div className="rounded-xl border bg-muted/30 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Trophy className="size-3.5 text-amber-500" />Top post</p>
                <div className="flex items-center gap-3">
                  <PostThumb post={top} className="size-14 rounded-lg" iconClass="size-2.5" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{title(top) || 'No caption'}</p>
                    <p className="text-xs tabular-nums text-muted-foreground"><b className="text-foreground">{compact(top.interactions)}</b> interactions · <b className="text-foreground">{compact(top.reach)}</b> reach</p>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button type="button" variant="outline" size="sm" className="flex-1" onClick={() => setViewing(top)}><Eye />View</Button>
                  {top.permalink && <Button asChild variant="outline" size="sm" className="flex-1"><a href={top.permalink} target="_blank" rel="noreferrer"><Instagram />Instagram</a></Button>}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Posts */}
      <Card className="overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div className="min-w-0"><CardTitle>Posts</CardTitle><CardDescription>Latest {posts.length} posts on @{p.username}. Click a post to view its numbers, or open it live on Instagram.</CardDescription></div>
          <Segmented value={sort} onChange={setSort} options={SORTS} />
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-72" /> : posts.length
            ? <PostsTable posts={posts} tz={tz} sort={sort} setSort={setSort} onView={setViewing} />
            : <p className="py-8 text-center text-sm text-muted-foreground">{data?.errors?.media ? `Could not load posts: ${data.errors.media}` : 'No posts on this profile yet.'}</p>}
        </CardContent>
      </Card>

      <PostDialog post={viewing} posts={data?.posts || []} tz={tz} username={p.username} onClose={() => setViewing(null)} />
    </section>
  );
}
