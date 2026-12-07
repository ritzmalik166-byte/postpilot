'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader, Skeleton } from '@/components/ui';
import { when } from '@/components/admin/kit';

function Row({ label, children }) {
  return <div className="flex flex-col gap-1 border-b py-2.5 text-sm last:border-0 sm:flex-row sm:items-center sm:justify-between"><span className="text-muted-foreground">{label}</span><span className="break-all font-medium sm:text-right">{children}</span></div>;
}

const ok = (v) => (String(v).startsWith('configured') ? <Badge tone="success">{v}</Badge> : <Badge tone="warning">{v}</Badge>);
const flag = (on) => (on ? <Badge tone="warning">ON (demo)</Badge> : <Badge tone="success">off</Badge>);

export default function AdminSystem() {
  const { data } = useQuery({ queryKey: ['admin', 'system'], queryFn: () => api('/admin/system'), refetchInterval: 30_000 });
  if (!data) return <div><PageHeader title="System" /><Skeleton className="h-64" /></div>;
  return (
    <div>
      <PageHeader title="System" description="Server configuration and health. Values come from the API .env; change them there and restart the API." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm">Server</CardTitle></CardHeader>
          <CardContent>
            <Row label="Environment">{data.nodeEnv}</Row>
            <Row label="Database">{data.dbMs != null ? <Badge tone="success">up · {data.dbMs} ms</Badge> : <Badge tone="destructive">down</Badge>}</Row>
            <Row label="Migrations">{data.migrations.n} applied · latest {data.migrations.latest}</Row>
            <Row label="Scheduler">{data.scheduler}</Row>
            <Row label="Public media URL">{data.publicMediaUrl}</Row>
            <Row label="Public API URL">{data.publicApiUrl}</Row>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Integrations</CardTitle></CardHeader>
          <CardContent>
            <Row label="Instagram app">{ok(data.integrations.instagram)}</Row>
            <Row label="Instagram simulator">{flag(data.integrations.instagramSimulator)}</Row>
            <Row label="Google (YouTube + Drive)">{ok(data.integrations.google)}</Row>
            <Row label="YouTube simulator">{flag(data.integrations.youtubeSimulator)}</Row>
            <Row label="SMS OTP gateway">{ok(data.integrations.sms)}</Row>
            <Row label="Last SMS">{data.lastSms ? <>{data.lastSms.ok ? <Badge tone="success">sent</Badge> : <Badge tone="destructive">failed</Badge>} {when(data.lastSms.created_at)}</> : 'none yet'}</Row>
            <Row label="ADMIN_EMAILS">{data.adminEmails.length ? data.adminEmails.join(', ') : <span className="text-muted-foreground">empty</span>}</Row>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
