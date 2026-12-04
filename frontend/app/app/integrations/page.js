'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Sparkles, Copy, Check, KeyRound, Trash2, HardDrive, FolderPlus, RefreshCw, CalendarClock, FileEdit, AlertTriangle,
  ChevronDown, ExternalLink, MessageSquareText,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { relative, fmtDateTime } from '@/lib/time';
import { cn } from '@/lib/utils';
import {
  Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, DialogContent, Field, Input, Select, Switch, PageHeader, Skeleton,
} from '@/components/ui';
import { PlatformIcon } from '@/components/brand';

function CopyBox({ value }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-muted/50 p-1.5 pl-3">
      <code className="min-w-0 flex-1 truncate text-xs">{value}</code>
      <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

// ---- ChatGPT ------------------------------------------------------------------

function ChatGptCard() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const isAdmin = ['owner', 'admin'].includes(workspace.role);
  const [created, setCreated] = useState(null);
  const [name, setName] = useState('ChatGPT');
  const [canSchedule, setCanSchedule] = useState(true);
  const [open, setOpen] = useState(false);
  const { data } = useQuery({ queryKey: ['keys', workspace.id], queryFn: () => api('/integrations/keys'), enabled: isAdmin });
  const refresh = () => qc.invalidateQueries({ queryKey: ['keys', workspace.id] });
  const create = useMutation({
    mutationFn: () => api('/integrations/keys', { method: 'POST', body: { name, canSchedule } }),
    onSuccess: (d) => { setCreated(d); setOpen(false); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const revoke = useMutation({ mutationFn: (id) => api(`/integrations/keys/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Link revoked'); }, onError: (e) => toast.error(e.message) });
  const live = data?.keys.filter((k) => !k.revoked_at) || [];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 border-b bg-gradient-to-r from-emerald-500/10 to-transparent p-5 sm:flex-row sm:items-center">
        <span className="grid size-11 place-items-center rounded-xl bg-[#10a37f] text-white"><Sparkles className="size-5" /></span>
        <div className="flex-1">
          <div className="flex items-center gap-2"><h2 className="font-semibold">ChatGPT connector</h2><Badge tone="success">Live</Badge></div>
          <p className="text-sm text-muted-foreground">Write Instagram posts in ChatGPT and send them straight into PostPilot, with images, as drafts or scheduled.</p>
        </div>
        {isAdmin && <Button variant="brand" onClick={() => setOpen(true)}><KeyRound />Create connector link</Button>}
      </div>

      <CardContent className="grid gap-6 pt-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Set up in ChatGPT (once)</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Create a connector link here and copy it.</li>
            <li>In ChatGPT open <b className="text-foreground">Settings → Apps &amp; Connectors → Advanced</b> and turn on <b className="text-foreground">Developer mode</b>.</li>
            <li>Click <b className="text-foreground">Create</b>, name it <b className="text-foreground">PostPilot</b>, paste the link as the <b className="text-foreground">MCP server URL</b>, and choose <b className="text-foreground">No authentication</b>.</li>
            <li>In a chat, pick PostPilot from the <b className="text-foreground">+</b> menu → <b className="text-foreground">Developer mode</b>.</li>
          </ol>
          <h3 className="mb-2 mt-4 text-sm font-semibold">Then just ask</h3>
          <div className="space-y-2 text-sm">
            {[
              'Write 3 Instagram posts for our Diwali offer with images and send them to PostPilot as drafts.',
              'Schedule this caption and image on @ritzmediaworld for Friday 6:30 pm.',
              'What do we already have planned in PostPilot next week?',
            ].map((p) => <p key={p} className="flex gap-2 rounded-lg bg-muted/60 p-2.5"><MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{p}</p>)}
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold">Connector links</h3>
          {!isAdmin && <p className="text-sm text-muted-foreground">Only owners and admins can manage connector links.</p>}
          {isAdmin && !data && <Skeleton className="h-20" />}
          {isAdmin && data && !live.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No links yet. Create one to connect ChatGPT.</p>}
          <div className="space-y-2">
            {live.map((k) => (
              <div key={k.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                <KeyRound className="size-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{k.name} <span className="font-mono text-xs text-muted-foreground">{k.key_prefix}…</span></p>
                  <p className="text-xs text-muted-foreground">{k.can_schedule ? 'Drafts + scheduling' : 'Drafts only'} · {k.last_used_at ? `used ${relative(k.last_used_at)}` : 'never used'} · by {k.created_by_name}</p>
                </div>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => window.confirm(`Revoke "${k.name}"? ChatGPT will stop working with this link.`) && revoke.mutate(k.id)}><Trash2 />Revoke</Button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">ChatGPT must reach the API over the internet. Posts it creates are tagged “ChatGPT” and every one is in the activity log.</p>
        </div>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Create a connector link" description="Anyone with this link can create posts in this workspace. Keep it private.">
          <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
            <Field label="Name" hint="e.g. whose ChatGPT uses it"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span><span className="font-medium">Allow scheduling</span><span className="block text-xs text-muted-foreground">Off: ChatGPT can only create drafts for review.</span></span>
              <Switch checked={canSchedule} onCheckedChange={setCanSchedule} />
            </label>
            <Button type="submit" className="w-full" loading={create.isPending}>Create link</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!created} onOpenChange={(o) => !o && setCreated(null)}>
        <DialogContent title="Your connector link" description="Copy it now. For security it is not shown again.">
          {created && (
            <div className="space-y-4">
              <CopyBox value={created.connectorUrl} />
              <p className="text-sm text-muted-foreground">Paste it in ChatGPT as the MCP server URL with <b>No authentication</b>.</p>
              <Button className="w-full" onClick={() => setCreated(null)}>Done</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// ---- Google Drive -> YouTube ---------------------------------------------------

const OUTCOME = {
  scheduled: { tone: 'primary', icon: CalendarClock, label: 'Scheduled' },
  draft: { tone: 'warning', icon: FileEdit, label: 'Draft' },
  error: { tone: 'destructive', icon: AlertTriangle, label: 'Error' },
};

function SourceRow({ s, tz, isAdmin }) {
  const qc = useQueryClient();
  const { workspace } = useSession();
  const [expanded, setExpanded] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['drive-sources', workspace.id] }); qc.invalidateQueries({ queryKey: ['drive-imports', s.id] }); qc.invalidateQueries({ queryKey: ['posts'] }); };
  const scan = useMutation({
    mutationFn: () => api(`/integrations/drive-sources/${s.id}/scan`, { method: 'POST' }),
    onSuccess: (d) => { refresh(); toast.success(d.result.imported ? `${d.result.imported} new video(s): ${d.result.scheduled} scheduled, ${d.result.drafts} draft(s)` : d.result.error || 'No new videos'); },
    onError: (e) => toast.error(e.message),
  });
  const update = useMutation({ mutationFn: (body) => api(`/integrations/drive-sources/${s.id}`, { method: 'PATCH', body }), onSuccess: refresh, onError: (e) => toast.error(e.message) });
  const remove = useMutation({ mutationFn: () => api(`/integrations/drive-sources/${s.id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Folder removed'); }, onError: (e) => toast.error(e.message) });
  const { data: imports } = useQuery({ queryKey: ['drive-imports', s.id], queryFn: () => api(`/integrations/drive-sources/${s.id}/imports`), enabled: expanded, select: (d) => d.imports });
  const last = s.last_result;

  return (
    <div className="rounded-xl border">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <span className="grid size-10 place-items-center rounded-lg bg-[#1fa463]/10 text-[#1fa463]"><HardDrive className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <a href={`https://drive.google.com/drive/folders/${s.folder_id}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-medium hover:underline">{s.folder_name}<ExternalLink className="size-3 text-muted-foreground" /></a>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><PlatformIcon platform="youtube" size="sm" />{s.channel_name}</span>
            <span>· {s.privacy}</span><span>· default time {s.default_time}</span>
            <span>· {s.imported_total} imported</span>
            <span>· checked {s.last_scanned_at ? relative(s.last_scanned_at) : 'never'}</span>
          </p>
          {last?.error && <p className="mt-1 text-xs text-destructive">{last.error}</p>}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={!!s.enabled} disabled={!isAdmin} onCheckedChange={(v) => update.mutate({ enabled: v })} />Auto</label>
        <Button size="sm" variant="outline" onClick={() => scan.mutate()} loading={scan.isPending}><RefreshCw />Check now</Button>
        <Button size="sm" variant="ghost" onClick={() => setExpanded((e) => !e)}><ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />History</Button>
        {isAdmin && <Button size="icon" variant="ghost" className="text-destructive" aria-label="Remove folder" onClick={() => window.confirm('Stop watching this folder? Posts already imported are kept.') && remove.mutate()}><Trash2 /></Button>}
      </div>
      {expanded && (
        <div className="divide-y border-t text-sm">
          {!imports && <div className="p-4"><Skeleton className="h-10" /></div>}
          {imports?.map((i) => {
            const o = OUTCOME[i.outcome] || OUTCOME.draft;
            return (
              <div key={i.drive_file_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <Badge tone={o.tone}><o.icon />{o.label}</Badge>
                <span className="min-w-0 flex-1 truncate font-medium">{i.file_name}</span>
                <span className="text-xs text-muted-foreground">{i.reason}</span>
                {i.scheduled_at && <span className="text-xs tabular-nums">{fmtDateTime(i.scheduled_at, tz)}</span>}
                {i.post_id ? <Link href={`/app/posts?open=${i.post_id}`} className="text-xs text-primary hover:underline">Open post</Link> : <span className="text-xs text-muted-foreground">post deleted</span>}
              </div>
            );
          })}
          {imports && !imports.length && <p className="p-4 text-muted-foreground">Nothing imported yet.</p>}
        </div>
      )}
    </div>
  );
}

function DriveCard() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const isAdmin = ['owner', 'admin'].includes(workspace.role);
  const { data: accounts } = useAccounts();
  const channels = accounts?.filter((a) => a.platform === 'youtube' && a.status === 'active') || [];
  const { data } = useQuery({ queryKey: ['drive-sources', workspace.id], queryFn: () => api('/integrations/drive-sources'), refetchInterval: 60_000 });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ accountId: '', folder: '', defaultTime: '18:00', privacy: 'public' });
  const add = useMutation({
    mutationFn: () => api('/integrations/drive-sources', { method: 'POST', body: { ...form, accountId: Number(form.accountId || channels[0]?.id) } }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['drive-sources', workspace.id] });
      qc.invalidateQueries({ queryKey: ['posts'] });
      setOpen(false);
      setForm((f) => ({ ...f, folder: '' }));
      toast.success(`Folder added. Found ${d.result.found} video(s): ${d.result.scheduled} scheduled, ${d.result.drafts} draft(s).`);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 border-b bg-gradient-to-r from-red-500/10 via-amber-400/5 to-transparent p-5 sm:flex-row sm:items-center">
        <div className="flex -space-x-2"><span className="grid size-11 place-items-center rounded-xl bg-[#1fa463] text-white ring-2 ring-card"><HardDrive className="size-5" /></span><PlatformIcon platform="youtube" size="lg" className="ring-2 ring-card" /></div>
        <div className="flex-1">
          <div className="flex items-center gap-2"><h2 className="font-semibold">Google Drive → YouTube</h2><Badge tone="success">Live</Badge></div>
          <p className="text-sm text-muted-foreground">Drop videos in a Drive folder. PostPilot picks them up every {data?.scanMinutes ?? 10} minutes and schedules them on YouTube for the date in the file name.</p>
        </div>
        {isAdmin && <Button variant="brand" onClick={() => setOpen(true)} disabled={!channels.length}><FolderPlus />Watch a folder</Button>}
      </div>
      <CardContent className="space-y-5 pt-5">
        {!channels.length && (
          <p className="rounded-lg bg-warning/10 p-3 text-sm">Connect a YouTube channel first under <Link href="/app/accounts" className="font-medium text-primary hover:underline">Accounts</Link>. The same Google sign-in gives access to Drive.</p>
        )}
        <div className="space-y-3">
          {data?.sources.map((s) => <SourceRow key={s.id} s={s} tz={workspace.timezone} isAdmin={isAdmin} />)}
          {data && !data.sources.length && channels.length > 0 && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No folders watched yet.</p>}
        </div>

        <div className="rounded-xl bg-muted/50 p-4 text-sm">
          <h3 className="mb-2 font-semibold">How to name the files</h3>
          <p className="mb-2 text-muted-foreground">Put the go-live date in the <b className="text-foreground">file name</b>, or add a line <code className="rounded bg-card px-1">Publish: 15-01-2027 6:30 pm</code> to the file&apos;s Drive <b className="text-foreground">description</b>. Times are {workspace.timezone.replace('_', ' ')}.</p>
          <div className="grid gap-1.5 font-mono text-xs sm:grid-cols-2">
            {['2027-01-15 18-30 Launch teaser.mp4', 'Launch teaser 15-01-2027 6pm.mp4', '15 Jan 2027 Client testimonial.mov', 'Office tour 15.01.2027.mp4'].map((n) => (
              <span key={n} className="rounded bg-card px-2 py-1">{n}</span>
            ))}
          </div>
          <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            <li>The title is the file name without the date. The description and #hashtags come from the Drive description.</li>
            <li>No time → the folder&apos;s default time. No date, or a date that has passed → saved as a <b>draft</b> for you to date.</li>
            <li>Public videos upload about an hour early as private, and YouTube makes them public at exactly that time.</li>
          </ul>
        </div>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Watch a Google Drive folder" description="The folder must be visible to the Google account of the chosen channel.">
          <form onSubmit={(e) => { e.preventDefault(); add.mutate(); }} className="space-y-4">
            <Field label="YouTube channel">
              <Select value={form.accountId || channels[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.display_name || c.username}</option>)}
              </Select>
            </Field>
            <Field label="Drive folder link" hint="Open the folder in Google Drive and copy the address bar">
              <Input value={form.folder} onChange={(e) => setForm((f) => ({ ...f, folder: e.target.value }))} placeholder="https://drive.google.com/drive/folders/…" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Default time" hint="When a file has a date but no time"><Input type="time" value={form.defaultTime} onChange={(e) => setForm((f) => ({ ...f, defaultTime: e.target.value }))} /></Field>
              <Field label="Visibility">
                <Select value={form.privacy} onChange={(e) => setForm((f) => ({ ...f, privacy: e.target.value }))}>
                  <option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option>
                </Select>
              </Field>
            </div>
            <Button type="submit" className="w-full" loading={add.isPending}>Watch folder and import now</Button>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export default function IntegrationsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Integrations" description="Bring content in from ChatGPT and Google Drive." />
      <ChatGptCard />
      <DriveCard />
    </div>
  );
}
