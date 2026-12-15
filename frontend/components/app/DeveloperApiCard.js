'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Braces, BookOpen, Copy, Check, KeyRound, Trash2, AlertTriangle, Lock } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { relative } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Badge, Button, Card, CardContent, Dialog, DialogContent, Field, Input, Skeleton, Switch } from '@/components/ui';
import { confirm } from '@/components/confirm';

function CopyBox({ value }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-muted/50 p-1.5 pl-3">
      <code className="min-w-0 flex-1 break-all text-xs">{value}</code>
      <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

/** Developer API: create and revoke keys for the public REST API, and see this month's usage against the plan. */
export function DeveloperApiCard() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const isAdmin = ['owner', 'admin'].includes(workspace.role);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [canWrite, setCanWrite] = useState(false);
  const [created, setCreated] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ['api-keys', workspace.id], queryFn: () => api('/integrations/api-keys'), enabled: isAdmin });
  const refresh = () => qc.invalidateQueries({ queryKey: ['api-keys', workspace.id] });
  const create = useMutation({
    mutationFn: () => api('/integrations/api-keys', { method: 'POST', body: { name: name.trim(), canWrite } }),
    onSuccess: (d) => { setCreated(d); setOpen(false); setName(''); setCanWrite(false); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const revoke = useMutation({ mutationFn: (id) => api(`/integrations/keys/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('API key revoked'); }, onError: (e) => toast.error(e.message) });

  const u = data?.usage;
  const share = u ? Math.min(100, (u.used / u.perMonth) * 100) : 0;
  const n = (v) => Number(v).toLocaleString('en-IN');

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 border-b bg-gradient-to-r from-violet-500/10 to-transparent p-5 sm:flex-row sm:items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Braces className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><h2 className="font-semibold">Developer API</h2><Badge tone="primary">v1</Badge></div>
          <p className="text-sm text-muted-foreground">Connect your own website, CRM or app to PostPilot: read profiles, posts and results, and create drafts or scheduled posts.</p>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1">
          <Button asChild variant="outline"><Link href="/docs/api" target="_blank"><BookOpen />API docs</Link></Button>
          {isAdmin && data?.hasAccess && <Button variant="brand" onClick={() => setOpen(true)}><KeyRound />Create API key</Button>}
        </div>
      </div>

      <CardContent className="space-y-5 pt-5">
        {!isAdmin ? <p className="text-sm text-muted-foreground">Only owners and admins of this brand can manage API keys.</p> : isLoading ? <Skeleton className="h-28" /> : !data ? <p className="text-sm text-muted-foreground">Could not load the API details. Reload the page.</p> : !data.hasAccess ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground"><Lock className="size-4" /></span>
            <div>
              <p className="font-semibold">The Developer API comes with a paid plan</p>
              <p className="text-sm text-muted-foreground">This brand is on the Free plan. Upgrade to create API keys and connect your own apps.{data.keys.some((k) => !k.revoked_at) && ' Your existing keys are kept and will work again once you upgrade.'}</p>
            </div>
            <Button asChild variant="brand"><Link href="/app/billing">See plans</Link></Button>
          </div>
        ) : (
          <>
            {created && (
              <div className="space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-4">
                <p className="flex items-start gap-2 text-sm font-semibold"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />Copy this key now. It is shown only once.</p>
                <CopyBox value={created.key} />
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Send it as <code>Authorization: Bearer &lt;key&gt;</code>. Keep it on your server, never in a web page or mobile app.</p>
                <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>I have saved it</Button>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className="rounded-xl border p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Requests this month · <span className="capitalize">{data.plan}</span> plan</p>
                <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">{n(u.used)} <span className="text-sm font-medium text-muted-foreground">of {n(u.perMonth)}</span></p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full', share >= 90 ? 'bg-destructive' : 'bg-primary')} style={{ width: `${Math.max(share, 1)}%` }} /></div>
                <p className="mt-2 text-xs text-muted-foreground">Up to {n(u.perMinute)} requests a minute. Resets on {new Date(u.resetsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}.</p>
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Base URL</p>
                <CopyBox value={data.baseUrl} />
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">API keys</p>
              {data.keys.length ? (
                <div className="divide-y rounded-xl border">
                  {data.keys.map((k) => (
                    <div key={k.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm', k.revoked_at && 'opacity-50')}>
                      <div className="min-w-0 grow basis-48">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold"><span className="min-w-0 [overflow-wrap:anywhere]">{k.name}</span><Badge tone={k.revoked_at ? 'muted' : k.can_write ? 'warning' : 'outline'}>{k.revoked_at ? 'Revoked' : k.can_write ? 'Read and write' : 'Read only'}</Badge></p>
                        <p className="text-xs text-muted-foreground"><code>{k.key_prefix}…</code> · by {k.created_by_name || 'someone'} · {k.last_used_at ? `last used ${relative(k.last_used_at)}` : 'never used'} · {n(k.used_this_month)} requests this month</p>
                      </div>
                      {!k.revoked_at && (
                        <Button size="sm" variant="ghost" className="ml-auto text-destructive hover:text-destructive"
                          onClick={async () => { if (await confirm({ title: `Revoke "${k.name}"?`, description: 'Anything using this key stops working at once. This cannot be undone.', confirmLabel: 'Revoke', danger: true })) revoke.mutate(k.id); }}>
                          <Trash2 />Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No API keys yet. Create one to start using the API.</p>}
            </div>
          </>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Create API key" description="One key per app or website, so you can revoke one without breaking the others.">
          <div className="space-y-4">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Company website" maxLength={80} autoFocus /></Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
              <Switch checked={canWrite} onCheckedChange={setCanWrite} className="mt-0.5" />
              <span className="min-w-0 text-sm">
                <span className="font-semibold">Allow creating posts</span>
                <span className="block text-xs text-muted-foreground">Off: the key can only read profiles, posts and results. On: it can also add media and create drafts or scheduled posts.</span>
              </span>
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="brand" disabled={name.trim().length < 2} loading={create.isPending} onClick={() => create.mutate()}>Create key</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
