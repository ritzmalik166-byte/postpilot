'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Server, Plug } from 'lucide-react';
import { Badge, Skeleton } from '@/components/ui';
import { PageHeader, Panel, when } from '@/components/admin/kit';

function Row({ label, children }) {
  return <div className="flex flex-col gap-1 border-b py-2.5 text-sm first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><span className="shrink-0 text-muted-foreground">{label}</span><span className="min-w-0 break-all font-medium sm:text-right">{children}</span></div>;
}

const ok = (v) => (String(v).startsWith('configured') ? <Badge tone="success">{v}</Badge> : <Badge tone="warning">{v}</Badge>);
const flag = (on) => (on ? <Badge tone="warning">ON (demo)</Badge> : <Badge tone="success">off</Badge>);

export default function AdminSystem() {
  const { data } = useQuery({ queryKey: ['admin', 'system'], queryFn: () => api('/admin/system'), refetchInterval: 30_000 });
  if (!data) return <div><PageHeader title="System health" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div></div>;
  return (
    <div>
      <PageHeader title="System health" description="Server configuration and health. Values come from the API .env; change them there and restart the API." />
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <Panel title="Server" icon={Server}>
            <Row label="Environment">{data.nodeEnv}</Row>
            <Row label="Database">{data.dbMs != null ? <Badge tone="success">up · {data.dbMs} ms</Badge> : <Badge tone="destructive">down</Badge>}</Row>
            <Row label="Migrations">{data.migrations.n} applied · latest {data.migrations.latest}</Row>
            <Row label="Scheduler">{data.scheduler}</Row>
            <Row label="Public media URL">{data.publicMediaUrl}</Row>
            <Row label="Public API URL">{data.publicApiUrl}</Row>
        </Panel>
        <Panel title="Integrations" icon={Plug}>
            <Row label="Instagram app">{ok(data.integrations.instagram)}</Row>
            <Row label="Instagram simulator">{flag(data.integrations.instagramSimulator)}</Row>
            <Row label="Google (YouTube + Drive)">{ok(data.integrations.google)}</Row>
            <Row label="YouTube simulator">{flag(data.integrations.youtubeSimulator)}</Row>
            <Row label="SMS OTP gateway">{ok(data.integrations.sms)}</Row>
            <Row label="Last SMS">{data.lastSms ? <>{data.lastSms.ok ? <Badge tone="success">sent</Badge> : <Badge tone="destructive">failed</Badge>} {when(data.lastSms.created_at)}</> : 'none yet'}</Row>
            <Row label="ADMIN_EMAILS">{data.adminEmails.length ? data.adminEmails.join(', ') : <span className="text-muted-foreground">empty</span>}</Row>
        </Panel>
      </div>
    </div>
  );
}
