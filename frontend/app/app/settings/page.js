'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CreditCard, Link2, Plus, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Select, PageHeader, Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui';
import { PlatformIcon, PLATFORM_NAMES } from '@/components/brand';
import { AddBrandDialog, BrandAvatar, LogoPicker, withZone } from '@/components/app/BrandParts';
import { confirm } from '@/components/confirm';

const CHANNELS = ['instagram', 'facebook', 'linkedin', 'youtube'];

function Settings() {
  const { workspace, workspaces, switchWorkspace } = useSession();
  const qc = useQueryClient();
  const [name, setName] = useState(workspace.name);
  const [timezone, setTimezone] = useState(workspace.timezone);
  const [adding, setAdding] = useState(false);
  const zones = useMemo(() => withZone(Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [], workspace.timezone), [workspace.timezone]);
  const isAdmin = ['owner', 'admin'].includes(workspace.role);
  const { data: accounts } = useAccounts();

  const { data: members } = useQuery({ queryKey: ['members', workspace.id], queryFn: () => api('/workspaces/current/members'), select: (d) => d.members });
  const store = (d) => qc.setQueryData(['me'], (old) => ({ ...old, workspaces: d.workspaces }));
  const save = useMutation({
    mutationFn: () => api('/workspaces/current', { method: 'PATCH', body: { name, timezone } }),
    onSuccess: (d) => { store(d); toast.success('Brand saved'); },
    onError: (e) => toast.error(e.message),
  });
  const uploadLogo = useMutation({
    mutationFn: (file) => { const form = new FormData(); form.append('logo', file); return api('/workspaces/current/logo', { method: 'POST', form }); },
    onSuccess: (d) => { store(d); toast.success('Brand image updated'); },
    onError: (e) => toast.error(e.message),
  });
  const removeLogo = useMutation({
    mutationFn: () => api('/workspaces/current/logo', { method: 'DELETE' }),
    onSuccess: (d) => { store(d); toast.success('Brand image removed'); },
    onError: (e) => toast.error(e.message),
  });
  const dirty = name.trim() !== workspace.name || timezone !== workspace.timezone;

  return (
    <div className="max-w-4xl">
      <PageHeader title="Brand settings" description="How this brand looks in PostPilot, where it publishes, and who works on it."
        actions={<Button variant="outline" onClick={() => setAdding(true)}><Plus />Add a brand</Button>} />

      <Tabs defaultValue="brand">
        <TabsList>
          <TabsTrigger value="brand">Brand</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="all">All brands ({workspaces.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="brand" className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Identity</CardTitle><CardDescription>A brand is one company or client, with its own profiles, posts, inbox and reports.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
                <LogoPicker src={workspace.logo_url} name={workspace.name} disabled={!isAdmin} busy={uploadLogo.isPending}
                  onPick={(file) => uploadLogo.mutate(file)}
                  onRemove={async () => (await confirm({ title: 'Remove the brand image?', description: 'The brand will show its initials instead.', confirmLabel: 'Remove', danger: true })) && removeLogo.mutate()} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Brand name"><Input value={name} onChange={(e) => setName(e.target.value)} disabled={!isAdmin} maxLength={120} /></Field>
                  <Field label="Time zone" hint="The planner and scheduler use this zone">
                    <Select value={timezone} onChange={(e) => setTimezone(e.target.value)} disabled={!isAdmin}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>
                  </Field>
                </div>
                {isAdmin
                  ? <Button type="submit" loading={save.isPending} disabled={!dirty || name.trim().length < 2}>Save changes</Button>
                  : <p className="text-xs text-muted-foreground">Only brand admins can change these details.</p>}
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <CardTitle className="flex items-center gap-2"><Link2 className="size-4" />Channels</CardTitle>
                <Button asChild size="sm" variant="outline"><Link href="/app/accounts">Manage connections</Link></Button>
              </div>
              <CardDescription>The networks this brand publishes to.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              {CHANNELS.map((id) => {
                const mine = (accounts || []).filter((a) => a.platform === id);
                return (
                  <Link key={id} href={mine.length ? '/app/accounts' : `/app/accounts?connect=${id}`}
                    className="flex items-center gap-3 rounded-lg border p-3 transition hover:border-primary/40 hover:bg-muted/40">
                    <PlatformIcon platform={id} className={cn(!mine.length && accounts && 'opacity-40 grayscale')} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{PLATFORM_NAMES[id]}</span>
                      <span className="block truncate text-xs text-muted-foreground">{!accounts ? '…' : mine.length ? mine.map((a) => a.display_name || a.username).join(', ') : 'Not connected'}</span>
                    </span>
                    {accounts && (mine.length ? <Badge tone="success">{mine.length}</Badge> : <Badge tone="outline">Connect</Badge>)}
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <CardTitle className="flex items-center gap-2"><Users className="size-4" />Team</CardTitle>
                <Badge tone="outline">Invites coming in Phase 2</Badge>
              </div>
              <CardDescription>Roles: Owner, Admin (connections and settings), Editor (create and schedule), Viewer (read only).</CardDescription>
            </CardHeader>
            <CardContent className="divide-y">
              {members?.map((m) => (
                <div key={m.id} className="flex items-center gap-3 py-3">
                  <Avatar src={m.avatar_url} name={m.name} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.name}</p><p className="truncate text-xs text-muted-foreground">{m.email}</p></div>
                  <Badge tone="primary" className="capitalize">{m.role}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="plan">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <CardTitle className="flex items-center gap-2"><CreditCard className="size-4" />Plan</CardTitle>
                <Badge tone="success" className="capitalize">{workspace.plan}</Badge>
              </div>
              <CardDescription>Compare plans, upgrade and see invoices for this brand.</CardDescription>
            </CardHeader>
            <CardContent><Button asChild variant="outline"><Link href="/app/billing">Open plans &amp; billing</Link></Button></CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="all">
          <div className="grid gap-3 sm:grid-cols-2">
            {workspaces.map((w) => (
              <Card key={w.id} className={cn('flex items-center gap-3 p-4', w.id === workspace.id && 'border-primary/50 bg-accent/40')}>
                <BrandAvatar brand={w} className="size-11 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{w.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{w.accounts_count} profile{w.accounts_count === 1 ? '' : 's'} · <span className="capitalize">{w.role}</span>{w.suspended_at ? ' · suspended' : ''}</p>
                </div>
                {w.id === workspace.id ? <Badge tone="primary">Current</Badge> : <Button size="sm" variant="outline" onClick={() => switchWorkspace(w.id)}>Switch</Button>}
              </Card>
            ))}
            <button type="button" onClick={() => setAdding(true)} className="flex min-h-[78px] items-center justify-center gap-2 rounded-xl border border-dashed text-sm font-semibold text-muted-foreground transition hover:border-primary/50 hover:bg-accent hover:text-primary">
              <Plus className="size-4" />Add a brand
            </button>
          </div>
        </TabsContent>
      </Tabs>

      <AddBrandDialog open={adding} onOpenChange={setAdding} defaultTimezone={workspace.timezone} onCreated={(id) => switchWorkspace(id)} />
    </div>
  );
}

/** Remounts per brand so the form never shows the previous brand's name. */
export default function SettingsPage() {
  const { workspace } = useSession();
  return <Settings key={workspace.id} />;
}
