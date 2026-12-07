'use client';

import { useQuery } from '@tanstack/react-query';
import { Users, Building2, Link2, CalendarClock, CheckCircle2, AlertTriangle, MessageSquareText, KeyRound } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from '@/components/ui';
import { Stat } from '@/components/admin/kit';

function Breakdown({ title, rows, labelKey }) {
  const total = rows?.reduce((s, r) => s + r.n, 0) || 0;
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {rows?.length ? rows.map((r, i) => (
          <div key={i}>
            <div className="flex justify-between text-sm"><span className="capitalize">{labelKey(r)}</span><span className="font-medium">{r.n}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${total ? (r.n / total) * 100 : 0}%` }} /></div>
          </div>
        )) : <p className="text-sm text-muted-foreground">No data yet.</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminOverview() {
  const { data } = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api('/admin/stats'), refetchInterval: 60_000 });
  const t = data?.totals || {};
  const daily = data?.daily?.map((d) => ({ ...d, day: new Date(d.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }));

  return (
    <div>
      <PageHeader title="Overview" description="Everything happening across PostPilot, all workspaces." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" color="blue" icon={Users} value={t.users} hint={t.users != null ? `${t.active_users} active · ${t.verified_users} mobile verified · ${t.new_users_7d} new this week` : null} />
        <Stat label="Brands" color="sky" icon={Building2} value={t.workspaces} hint={t.suspended_workspaces ? `${t.suspended_workspaces} suspended` : 'none suspended'} />
        <Stat label="Connected profiles" color="slate" icon={Link2} value={t.accounts} hint={t.accounts_attention ? `${t.accounts_attention} need reconnecting` : 'all healthy'} />
        <Stat label="Scheduled posts" icon={CalendarClock} value={t.scheduled_posts} />
        <Stat label="Published (7 days)" color="green" icon={CheckCircle2} value={t.published_7d} />
        <Stat label="Failed publishes (7 days)" icon={AlertTriangle} value={t.failed_7d} tone="bad" />
        <Stat label="SMS sent (24h)" icon={MessageSquareText} value={t.sms_24h} hint={t.sms_failed_24h ? `${t.sms_failed_24h} failed` : 'no failures'} />
        <Stat label="Live sessions" color="slate" icon={KeyRound} value={t.live_sessions} />
      </div>

      <Card className="mt-6">
        <CardHeader><CardTitle className="text-sm">Last 14 days</CardTitle></CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily || []}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={30} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="published" name="Published" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="failed" name="Failed" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="signups" name="Sign-ups" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Breakdown title="Accounts by platform" rows={data?.byPlatform} labelKey={(r) => <>{r.platform} {r.status !== 'active' && <Badge tone="warning">{r.status}</Badge>}</>} />
        <Breakdown title="Posts by status" rows={data?.postsByStatus} labelKey={(r) => r.status.replace('_', ' ')} />
        <Breakdown title="Workspaces by plan" rows={data?.plans} labelKey={(r) => r.plan} />
      </div>
    </div>
  );
}
