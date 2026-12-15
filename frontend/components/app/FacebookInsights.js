'use client';

import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api } from '@/lib/api';
import { fmt } from '@/lib/time';
import { compact } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Skeleton } from '@/components/ui';

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' };

/** Page insights from Facebook (reach, views, engagement, visits, new followers) for one connected Page. */
export function FacebookInsights({ account, days }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['fb-insights', account.id, days],
    queryFn: () => api(`/meta/pages/${account.id}/insights?days=${days}`),
    retry: false, staleTime: 5 * 60_000,
  });
  const main = data?.metrics?.[0];
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Facebook Page insights</CardTitle>
        <CardDescription>Read from Facebook for {account.display_name || account.username}, last {days} days.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <Skeleton className="h-56" />}
        {error && <p className="break-words rounded-lg bg-warning/10 px-3 py-2 text-sm">{error.message}</p>}
        {data && !data.metrics.length && <p className="py-6 text-center text-sm text-muted-foreground">Facebook has no insights for this Page yet. New or small Pages can take a few days.</p>}
        {data?.metrics.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {data.metrics.map((m) => (
                <div key={m.metric} className="min-w-0 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">{m.label}</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums">{compact(m.total)}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 h-56 min-w-0">
              <ResponsiveContainer>
                <AreaChart data={main.values} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'short' })} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
                  <Tooltip formatter={(v) => [Number(v).toLocaleString('en-IN'), main.label]} labelFormatter={(d) => fmt(d, 'UTC', { day: 'numeric', month: 'long' })} />
                  <Area type="monotone" dataKey="value" name={main.label} stroke="#1877F2" strokeWidth={2} fill="#1877F2" fillOpacity={0.12} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Chart: {main.label} per day.</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
