'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, Users, Building2, Link2, CalendarClock, CheckCircle2, AlertTriangle, MessageSquareText, KeyRound } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui';
import { PageHeader, Panel, Stat } from '@/components/admin/kit';

function Breakdown({ title, rows, labelKey }) {
  const total = rows?.reduce((s, r) => s + r.n, 0) || 0;
  return (
    <Panel title={title} bodyClassName="space-y-3">
        {rows?.length ? rows.map((r, i) => (
          <div key={i}>
            <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate capitalize">{labelKey(r)}</span><span className="tabular font-medium text-muted-foreground">{r.n.toLocaleString('en-IN')}</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-primary to-sky-400" style={{ width: `${total ? (r.n / total) * 100 : 0}%` }} /></div>
          </div>
        )) : <p className="text-sm text-muted-foreground">No data yet.</p>}
    </Panel>
  );
}

export default function AdminOverview() {
  const { data } = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api('/admin/stats'), refetchInterval: 60_000 });
  const t = data?.totals || {};
  const daily = data?.daily?.map((d) => ({ ...d, day: new Date(d.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }));

  return (
    <div>
      <PageHeader title="Admin dashboard" description="Everything happening across PostPilot, all workspaces." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Users" color="blue" icon={Users} value={t.users} hint={t.users != null ? `${t.active_users} active · ${t.verified_users} mobile verified · ${t.new_users_7d} new this week` : null} />
        <Stat label="Brands" color="sky" icon={Building2} value={t.workspaces} hint={t.suspended_workspaces ? `${t.suspended_workspaces} suspended` : 'none suspended'} />
        <Stat label="Connected profiles" color="slate" icon={Link2} value={t.accounts} hint={t.accounts_attention ? `${t.accounts_attention} need reconnecting` : 'all healthy'} />
        <Stat label="Scheduled posts" icon={CalendarClock} value={t.scheduled_posts} />
        <Stat label="Published (7 days)" color="green" icon={CheckCircle2} value={t.published_7d} />
        <Stat label="Failed publishes (7 days)" icon={AlertTriangle} value={t.failed_7d} tone="bad" />
        <Stat label="SMS sent (24h)" icon={MessageSquareText} value={t.sms_24h} hint={t.sms_failed_24h ? `${t.sms_failed_24h} failed` : 'no failures'} />
        <Stat label="Live sessions" color="slate" icon={KeyRound} value={t.live_sessions} />
      </div>

      <Panel title="Last 14 days" icon={BarChart3} className="mt-5 sm:mt-6" bodyClassName="h-64 min-w-0 px-2 sm:h-72 sm:px-5">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily || []}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} minTickGap={16} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={30} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} contentStyle={{ fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="published" name="Published" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="failed" name="Failed" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="signups" name="Sign-ups" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
      </Panel>

      <div className="mt-5 grid gap-4 sm:mt-6 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Breakdown title="Accounts by platform" rows={data?.byPlatform} labelKey={(r) => <>{r.platform} {r.status !== 'active' && <Badge tone="warning">{r.status}</Badge>}</>} />
        <Breakdown title="Posts by status" rows={data?.postsByStatus} labelKey={(r) => r.status.replace('_', ' ')} />
        <Breakdown title="Workspaces by plan" rows={data?.plans} labelKey={(r) => r.plan} />
      </div>
    </div>
  );
}
