'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CreditCard, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Avatar, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Select, PageHeader } from '@/components/ui';

export default function SettingsPage() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const [name, setName] = useState(workspace.name);
  const [timezone, setTimezone] = useState(workspace.timezone);
  const zones = useMemo(() => (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [workspace.timezone]), [workspace.timezone]);
  const isAdmin = ['owner', 'admin'].includes(workspace.role);

  const { data: members } = useQuery({ queryKey: ['members', workspace.id], queryFn: () => api('/workspaces/current/members'), select: (d) => d.members });
  const save = useMutation({
    mutationFn: () => api('/workspaces/current', { method: 'PATCH', body: { name, timezone } }),
    onSuccess: (d) => { qc.setQueryData(['me'], (old) => ({ ...old, workspaces: d.workspaces })); toast.success('Settings saved'); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Workspace details, team and plan." />

      <Card>
        <CardHeader><CardTitle>Workspace</CardTitle><CardDescription>A workspace is one brand or client, with its own accounts, posts and logs.</CardDescription></CardHeader>
        <CardContent>
          <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} disabled={!isAdmin} /></Field>
            <Field label="Time zone" hint="The calendar and scheduler use this zone">
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)} disabled={!isAdmin}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>
            </Field>
            {isAdmin && <div className="sm:col-span-2"><Button type="submit" loading={save.isPending}>Save changes</Button></div>}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Users className="size-4" />Team</CardTitle>
            <Badge tone="outline">Invites coming in Phase 2</Badge>
          </div>
          <CardDescription>Roles: Owner, Admin (accounts and settings), Editor (create and schedule), Viewer (read only).</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {members?.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-3">
              <Avatar src={m.avatar_url} name={m.name} />
              <div className="flex-1"><p className="text-sm font-medium">{m.name}</p><p className="text-xs text-muted-foreground">{m.email}</p></div>
              <Badge tone="primary" className="capitalize">{m.role}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><CreditCard className="size-4" />Plan</CardTitle>
            <Badge tone="success" className="capitalize">{workspace.plan}</Badge>
          </div>
          <CardDescription>Paid plans (Starter, Pro, Agency) with Razorpay and GST invoices arrive with billing in Phase 2.</CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
