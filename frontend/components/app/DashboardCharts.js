'use client';

import { useState } from 'react';
import { useQuery, useQueries } from '@tanstack/react-query';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api } from '@/lib/api';
import { fmt } from '@/lib/time';
import { compact, POST_TYPES, STATUS, cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Segmented, Skeleton } from '@/components/ui';
import { PLATFORM_NAMES } from '@/components/brand';

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };
const GRID = { vertical: false, stroke: 'hsl(var(--border))', strokeDasharray: '3 3' };
// Categorical series colours, assigned in this fixed order (colour-blind-safe set).
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const NETWORK_COLOR = { instagram: '#ee7fac', facebook: '#257de0', youtube: '#ec4647', linkedin: '#00b894' };
const STATUS_COLOR = { published: 'hsl(var(--success))', partially_published: 'hsl(var(--warning))', scheduled: 'hsl(var(--primary))', draft: '#94a3b8', failed: 'hsl(var(--destructive))' };
const RANGES = [{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '30', label: '30 days' }];
const IG_FORMAT = { reel: 'Reel', carousel: 'Carousel', image: 'Photo', video: 'Video' };
const shortDay = (d) => fmt(d, 'UTC', { day: 'numeric', month: 'short' });
const longDay = (d) => fmt(d, 'UTC', { weekday: 'short', day: 'numeric', month: 'long' });
const profileName = (a) => (a.platform === 'instagram' ? `@${a.username}` : a.display_name || a.username);

function ChartTip({ active, payload, label, labelFormat = (l) => l }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value != null);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg">
      {label != null && <p className="mb-1 text-muted-foreground">{labelFormat(label)}</p>}
      {rows.map((p) => (
        <p key={p.dataKey || p.name} className="flex items-center gap-2 font-medium text-foreground">
          <span className="size-2 rounded-full" style={{ background: p.color || p.payload?.color }} />
          {p.name}<span className="ml-auto pl-3 tabular-nums">{Number(p.value).toLocaleString('en-IN')}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items, className }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground', className)}>
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: i.color }} />{i.name}
          {i.value != null && <b className="font-semibold tabular-nums text-foreground">{compact(i.value)}</b>}
        </li>
      ))}
    </ul>
  );
}

const Empty = ({ children }) => <div className="grid h-full place-items-center px-6 text-center text-sm text-muted-foreground">{children}</div>;

function ChartCard({ title, description, total, totalLabel, loading, className, children }) {
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="min-w-0"><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></div>
        {totalLabel && (
          <div className="shrink-0 text-right">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{totalLabel}</p>
            {loading ? <Skeleton className="ml-auto mt-1 h-6 w-12" /> : <p className="font-display text-2xl font-extrabold tabular-nums leading-tight">{total}</p>}
          </div>
        )}
      </CardHeader>
      <CardContent className="flex min-w-0 flex-1 flex-col">{loading ? <Skeleton className="h-64" /> : children}</CardContent>
    </Card>
  );
}

/** Donut with the total in the middle and a legend that carries the numbers. */
function Donut({ data, centerLabel }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <>
      <div className="relative h-52">
        <ResponsiveContainer>
          <PieChart>
            <Tooltip content={<ChartTip />} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={data.length > 1 ? 2 : 0} stroke="hsl(var(--card))" strokeWidth={2}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-display text-2xl font-extrabold tabular-nums leading-none">{compact(total)}</p>
            <p className="mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">{centerLabel}</p>
          </div>
        </div>
      </div>
      <Legend className="mt-4 justify-center" items={data} />
    </>
  );
}

/** The dashboard's overview: reach, engagement, publishing and format charts across every connected profile. */
export function DashboardCharts({ accounts = [], counts = {}, workspaceId }) {
  const [days, setDays] = useState('30');
  const live = accounts.filter((a) => !a.is_simulated && a.status === 'active');
  const igAccounts = live.filter((a) => a.platform === 'instagram');
  const fbAccounts = live.filter((a) => a.platform === 'facebook');

  const { data: dash, isLoading: dashLoading } = useQuery({
    queryKey: ['dashboard-charts', workspaceId, days],
    queryFn: () => api(`/analytics/dashboard?days=${days}`),
    staleTime: 60_000,
  });
  // Same keys as the Instagram and Facebook tabs, so opening a tab afterwards is instant.
  const ig = useQueries({ queries: igAccounts.map((a) => ({ queryKey: ['ig-live', a.id, days], queryFn: () => api(`/analytics/instagram/${a.id}/live?days=${days}`), staleTime: 5 * 60_000, retry: false })) });
  const fb = useQueries({ queries: fbAccounts.map((a) => ({ queryKey: ['fb-insights', a.id, days], queryFn: () => api(`/meta/pages/${a.id}/insights?days=${days}`), staleTime: 5 * 60_000, retry: false })) });
  const liveLoading = [...ig, ...fb].some((q) => q.isLoading);

  // Reach per day, one line per profile.
  const reachSeries = [
    ...igAccounts.map((a, i) => ({ account: a, values: ig[i]?.data?.reachDaily || [], total: ig[i]?.data?.totals?.reach })),
    ...fbAccounts.map((a, i) => { const m = fb[i]?.data?.metrics?.find((x) => x.metric === 'page_impressions_unique'); return { account: a, values: m?.values || [], total: m?.total }; }),
  ].map((s, i) => ({ ...s, key: `a${s.account.id}`, name: profileName(s.account), color: SERIES[i % SERIES.length] })).filter((s) => s.values.length > 1);
  const reachByDate = {};
  reachSeries.forEach((s) => s.values.forEach((v) => { if (v.date) (reachByDate[v.date] ||= { date: v.date })[s.key] = v.value; }));
  const reachData = Object.values(reachByDate).sort((a, b) => a.date.localeCompare(b.date));
  const reachTotal = reachSeries.reduce((n, s) => n + (s.total ?? s.values.reduce((x, v) => x + v.value, 0)), 0);

  // Engagement mix: Instagram live totals, plus what PostPilot's own posts collected on the other networks.
  const mix = { Likes: 0, Comments: 0, Saves: 0, Shares: 0 };
  ig.forEach((q) => { const t = q.data?.totals || {}; mix.Likes += t.likes || 0; mix.Comments += t.comments || 0; mix.Saves += t.saves || 0; mix.Shares += t.shares || 0; });
  (dash?.byPlatform || []).filter((p) => p.platform !== 'instagram' || !igAccounts.length).forEach((p) => { mix.Likes += p.likes; mix.Comments += p.comments; mix.Saves += p.saved; mix.Shares += p.shares; });
  const mixData = Object.entries(mix).map(([name, value], i) => ({ name, value, color: SERIES[i] })).filter((d) => d.value > 0);

  // Posts published per day, stacked by network.
  const networks = Object.keys(NETWORK_COLOR).filter((p) => dash?.published.some((d) => d[p]));
  const publishedTotal = (dash?.byPlatform || []).reduce((n, p) => n + p.posts, 0);

  // Average interactions per post, by format.
  const formats = {};
  ig.forEach((q) => (q.data?.byType || []).forEach((t) => { const f = (formats[IG_FORMAT[t.type] || t.type] ||= { posts: 0, sum: 0 }); f.posts += t.posts; f.sum += t.interactions; }));
  if (!Object.keys(formats).length) (dash?.byType || []).forEach((t) => { formats[POST_TYPES[t.type]?.label || t.type] = { posts: t.posts, sum: t.engagement }; });
  const formatData = Object.entries(formats).map(([name, f]) => ({ name, avg: Math.round(f.sum / f.posts), posts: f.posts })).sort((a, b) => b.avg - a.avg);

  const statusData = Object.keys(STATUS_COLOR).map((s) => ({ name: STATUS[s]?.label || s, value: counts[s] || 0, color: STATUS_COLOR[s] })).filter((d) => d.value > 0);

  return (
    <section className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight">Performance</h2>
          <p className="text-sm text-muted-foreground">Every connected profile, last {days} days.</p>
        </div>
        <Segmented value={days} onChange={setDays} options={RANGES} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <ChartCard title="Reach over time" description="Accounts reached each day, one line per profile." totalLabel="Total reach" total={compact(reachTotal)} loading={liveLoading}>
          <div className="h-64">
            {reachData.length > 1 ? (
              <ResponsiveContainer>
                <LineChart data={reachData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} tickMargin={8} tickFormatter={shortDay} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} allowDecimals={false} tickFormatter={compact} />
                  <Tooltip content={<ChartTip labelFormat={longDay} />} cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeOpacity: 0.4, strokeDasharray: '4 4' }} />
                  {reachSeries.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} connectNulls activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} />)}
                </LineChart>
              </ResponsiveContainer>
            ) : <Empty>No daily reach yet. It appears once an Instagram or Facebook profile with insights access is connected.</Empty>}
          </div>
          {reachSeries.length > 0 && <Legend className="mt-4" items={reachSeries.map((s) => ({ name: s.name, color: s.color, value: s.total }))} />}
        </ChartCard>

        <ChartCard title="Engagement mix" description="How people interacted with your content." loading={liveLoading || dashLoading}>
          {mixData.length ? <Donut data={mixData} centerLabel="Interactions" /> : <div className="h-64"><Empty>No likes, comments, saves or shares in this period yet.</Empty></div>}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ChartCard title="Posts published" description="Per day through PostPilot, by network." totalLabel="Posts" total={publishedTotal} loading={dashLoading}>
          <div className="h-52">
            {publishedTotal ? (
              <ResponsiveContainer>
                <BarChart data={dash.published} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={28} tickMargin={8} tickFormatter={shortDay} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
                  <Tooltip content={<ChartTip labelFormat={longDay} />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} />
                  {networks.map((p, i) => <Bar key={p} dataKey={p} name={PLATFORM_NAMES[p] || p} stackId="n" fill={NETWORK_COLOR[p]} stroke="hsl(var(--card))" strokeWidth={1} maxBarSize={28} radius={i === networks.length - 1 ? [4, 4, 0, 0] : 0} />)}
                </BarChart>
              </ResponsiveContainer>
            ) : <Empty>Nothing published through PostPilot in this period.</Empty>}
          </div>
          {networks.length > 0 && <Legend className="mt-4" items={networks.map((p) => ({ name: PLATFORM_NAMES[p] || p, color: NETWORK_COLOR[p], value: dash.byPlatform.find((x) => x.platform === p)?.posts }))} />}
        </ChartCard>

        <ChartCard title="Best format" description="Average interactions per post, by format." loading={liveLoading || dashLoading}>
          <div className="h-64">
            {formatData.length ? (
              <ResponsiveContainer>
                <BarChart data={formatData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="30%">
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} allowDecimals={false} tickFormatter={compact} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} />
                  <Bar dataKey="avg" name="Avg interactions" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            ) : <Empty>Publish a few posts to see which format works best.</Empty>}
          </div>
        </ChartCard>

        <ChartCard title="Post pipeline" description="Where every post in this brand stands.">
          {statusData.length ? <Donut data={statusData} centerLabel="Posts" /> : <div className="h-64"><Empty>No posts yet.</Empty></div>}
        </ChartCard>
      </div>
    </section>
  );
}
