'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Copy, Check, KeyRound, Trash2, FolderPlus, RefreshCw, CalendarClock, FileEdit, AlertTriangle,
  ChevronDown, ExternalLink, MessageSquareText, Search, ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { relative, fmtDateTime } from '@/lib/time';
import { cn } from '@/lib/utils';
import {
  Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, DialogContent, Field, Input, Select, Switch, PageHeader, Skeleton, Tabs, TabsList, TabsTrigger, TabsContent,
} from '@/components/ui';
import { PlatformIcon, AI_TOOLS, aiToolName } from '@/components/brand';
import { confirm } from '@/components/confirm';
import { DeveloperApiCard } from '@/components/app/DeveloperApiCard';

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

// ---- AI connector (ChatGPT, Claude, Lovable and any other MCP tool) -------------

const B = ({ children }) => <b className="text-foreground">{children}</b>;
const FIRST = 'Create a connector link here and copy it.';
// How to add the link in each tool. Menu names are the tools' own and can change; the link and "no authentication" stay the same.
const SETUP = {
  chatgpt: [
    FIRST,
    <>In ChatGPT open <B>Settings → Apps &amp; Connectors → Advanced</B> and turn on <B>Developer mode</B>.</>,
    <>Click <B>Create</B>, name it <B>PostPilot</B>, paste the link as the <B>MCP server URL</B>, and choose <B>No authentication</B>.</>,
    <>In a chat, pick PostPilot from the <B>+</B> menu → <B>Developer mode</B>.</>,
  ],
  claude: [
    FIRST,
    <>In Claude open <B>Settings → Connectors</B> and click <B>Add custom connector</B>.</>,
    <>Name it <B>PostPilot</B>, paste the link as the <B>Remote MCP server URL</B>, and click <B>Add</B>. Leave the OAuth fields empty.</>,
    <>In a chat, turn PostPilot on from the <B>+</B> menu → <B>Connectors</B>.</>,
    <>Claude Code: run <code className="rounded bg-muted px-1 py-0.5 text-xs">claude mcp add --transport http postpilot &lt;link&gt;</code>.</>,
  ],
  lovable: [
    FIRST,
    <>In Lovable open <B>Settings → Connectors</B> and add a <B>custom MCP server</B>.</>,
    <>Name it <B>PostPilot</B>, paste the link as the <B>server URL</B>, and choose <B>no authentication</B>.</>,
    <>Ask the Lovable agent to use PostPilot in your prompt.</>,
  ],
  cursor: [
    FIRST,
    <>In Cursor open <B>Settings → MCP</B> and click <B>Add new MCP server</B>.</>,
    <>Add <code className="rounded bg-muted px-1 py-0.5 text-xs">{'"postpilot": { "url": "<link>" }'}</code> under <B>mcpServers</B> and save.</>,
    <>Ask the agent to use PostPilot in your prompt.</>,
  ],
  other: [
    FIRST,
    <>In the tool, look for <B>Connectors</B>, <B>MCP servers</B> or <B>Custom tools</B> and add a new <B>remote MCP server</B>.</>,
    <>Paste the link as the <B>server URL</B>. Transport: <B>Streamable HTTP</B>. Authentication: <B>none</B> (the link is the key).</>,
    <>The tool's logo appears here the first time it connects.</>,
  ],
};
const SETUP_TABS = ['chatgpt', 'claude', 'lovable', 'cursor', 'other'];
const PICKABLE = ['chatgpt', 'claude', 'lovable', 'cursor', 'gemini', 'perplexity', 'copilot', 'windsurf', 'mistral', 'n8n', 'zapier', 'make', 'replit', 'manus', 'other'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BUILD_MS = 30_000; // the "building" screen stays up at least this long

/**
 * Tool dropdown with each tool's logo, and a search box.
 * The list opens in the page flow, not as a floating layer: a floating layer outside a modal cannot be scrolled with the wheel.
 */
function ToolPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef(null);
  const shown = PICKABLE.filter((c) => AI_TOOLS[c].toLowerCase().includes(q.trim().toLowerCase()));
  const close = () => { setOpen(false); setQ(''); };
  const pick = (c) => { onChange(c); close(); };
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) close(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    // Esc closes the list, not the whole dialog
    <div ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); e.preventDefault(); close(); } }}>
      <button type="button" role="combobox" aria-expanded={open} aria-controls="ai-tool-list" aria-label="AI tool" onClick={() => (open ? close() : setOpen(true))}
        className={cn('flex h-11 w-full items-center gap-2.5 rounded-lg border border-input bg-card px-2.5 text-left text-sm shadow-card transition-colors hover:border-muted-foreground/40 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/15', open && 'border-primary ring-[3px] ring-primary/15')}>
        <PlatformIcon platform={value} />
        <span className="min-w-0 flex-1 truncate font-medium">{AI_TOOLS[value]}</span>
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-1.5 animate-fade-up overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl">
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search AI tools" aria-label="Search AI tools"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (shown[0]) pick(shown[0]); } }}
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/80" />
          </div>
          <div id="ai-tool-list" role="listbox" aria-label="AI tools" className="max-h-56 overflow-y-auto p-1 scrollbar-thin">
            {shown.map((c) => (
              <button key={c} type="button" role="option" aria-selected={c === value} onClick={() => pick(c)}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors max-lg:py-2 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none', c === value && 'bg-primary/10 font-semibold text-primary')}>
                <PlatformIcon platform={c} />
                <span className="min-w-0 flex-1 truncate">{AI_TOOLS[c]}</span>
                {c === value && <Check className="size-4" />}
              </button>
            ))}
            {!shown.length && <p className="px-2 py-4 text-center text-sm text-muted-foreground">No match. Choose “Other AI tool”.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Shown while a connector link is being made: a glowing orb, the tool's logo, and what is happening. */
function BuildingConnector({ client }) {
  const tool = client === 'other' ? 'your AI tool' : AI_TOOLS[client];
  const steps = ['Creating a private key', 'Locking it to this workspace', `Preparing the PostPilot tools for ${tool}`, 'Setting permissions', 'Running safety checks', 'Almost ready'];
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((i) => Math.min(i + 1, steps.length - 1)), BUILD_MS / steps.length);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div className="flex flex-col items-center px-2 py-6 text-center" role="status" aria-live="polite">
      <div className="orb size-32">
        <div className="orb-core">
          <span className="orb-blob" style={{ background: '#22d3ee' }} />
          <span className="orb-blob" style={{ background: '#d946ef', animationDelay: '-1.7s', animationDuration: '6s' }} />
          <span className="orb-blob" style={{ background: '#6366f1', animationDelay: '-3.1s', animationDuration: '7s' }} />
          <span className="orb-ring" />
          <span className="orb-shine" />
        </div>
        <span className="absolute inset-0 grid place-items-center"><PlatformIcon platform={client} size="lg" className="shadow-lg ring-2 ring-white/30" /></span>
      </div>
      <h3 className="mt-7 font-semibold">Building your {client === 'other' ? 'AI' : AI_TOOLS[client]} connector</h3>
      <p key={step} className="mt-1 h-5 animate-fade-up text-sm text-muted-foreground">{steps[step]}…</p>
      <div className="mt-5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted">
        <div className="h-full origin-left rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500" style={{ animation: `build-progress ${BUILD_MS}ms linear both` }} />
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" />This takes about 30 seconds. Keep this window open.</p>
    </div>
  );
}

function AiConnectorCard() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const isAdmin = ['owner', 'admin'].includes(workspace.role);
  const [created, setCreated] = useState(null);
  const [client, setClient] = useState('chatgpt');
  const [name, setName] = useState('');
  const [canSchedule, setCanSchedule] = useState(true);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('chatgpt');
  // Refetch while the page is open, so a tool's logo shows up soon after it connects.
  const { data } = useQuery({ queryKey: ['keys', workspace.id], queryFn: () => api('/integrations/keys'), enabled: isAdmin, refetchInterval: 15_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ['keys', workspace.id] });
  const create = useMutation({
    // A failed request shows its error at once; a successful one keeps the building screen up for the full time.
    mutationFn: async () => {
      const started = Date.now();
      const d = await api('/integrations/keys', { method: 'POST', body: { client, canSchedule, ...(name.trim() && { name: name.trim() }) } });
      await sleep(Math.max(0, BUILD_MS - (Date.now() - started)));
      return d;
    },
    onSuccess: (d) => { setCreated({ ...d, client }); setOpen(false); setName(''); setTab(SETUP[client] ? client : 'other'); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const revoke = useMutation({ mutationFn: (id) => api(`/integrations/keys/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Link revoked'); }, onError: (e) => toast.error(e.message) });
  const live = data?.keys.filter((k) => !k.revoked_at) || [];
  // ChatGPT first, then every other tool that has connected through a live link.
  const logos = ['chatgpt', ...new Set(live.filter((k) => k.connected_at && k.client && k.client !== 'chatgpt').map((k) => k.client))];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 border-b bg-gradient-to-r from-emerald-500/10 to-transparent p-5 sm:flex-row sm:items-center">
        <div className="flex shrink-0 items-center gap-1.5">
          {logos.slice(0, 5).map((c) => <span key={c} title={AI_TOOLS[c] || 'AI tool'}><PlatformIcon platform={c} size="lg" /></span>)}
          {logos.length > 5 && <span className="text-sm font-semibold text-muted-foreground">+{logos.length - 5}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><h2 className="font-semibold">AI connector</h2><Badge tone="success">Live</Badge></div>
          <p className="text-sm text-muted-foreground">Write Instagram posts in ChatGPT, Claude, Lovable or any AI tool that supports MCP, and send them straight into PostPilot, with images, as drafts or scheduled.</p>
        </div>
        {isAdmin && <Button variant="brand" onClick={() => setOpen(true)}><KeyRound />Create connector link</Button>}
      </div>

      <CardContent className="grid gap-6 pt-5 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold">Set up (once per tool)</h3>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              {SETUP_TABS.map((c) => <TabsTrigger key={c} value={c}><PlatformIcon platform={c} size="sm" />{c === 'other' ? 'Other tools' : AI_TOOLS[c]}</TabsTrigger>)}
            </TabsList>
            {SETUP_TABS.map((c) => (
              <TabsContent key={c} value={c}>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  {SETUP[c].map((step, i) => <li key={i}>{step}</li>)}
                </ol>
              </TabsContent>
            ))}
          </Tabs>
          <h3 className="mb-2 mt-4 text-sm font-semibold">Then just ask</h3>
          <div className="space-y-2 text-sm">
            {[
              'Write 3 Instagram posts for our Diwali offer with images and send them to PostPilot as drafts.',
              'Schedule this caption and image on @ritzmediaworld for Friday 6:30 pm.',
              'What do we already have planned in PostPilot next week?',
            ].map((p) => <p key={p} className="flex gap-2 rounded-lg bg-muted/60 p-2.5 [overflow-wrap:anywhere]"><MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{p}</p>)}
          </div>
        </div>

        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold">Connector links</h3>
          {!isAdmin && <p className="text-sm text-muted-foreground">Only owners and admins can manage connector links.</p>}
          {isAdmin && !data && <Skeleton className="h-20" />}
          {isAdmin && data && !live.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No links yet. Create one for each AI tool you want to connect.</p>}
          <div className="space-y-2">
            {live.map((k) => (
              <div key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-3 text-sm">
                <PlatformIcon platform={k.client || 'other'} className={cn(!k.connected_at && 'opacity-40 grayscale')} />
                <div className="min-w-0 grow basis-40">
                  <p className="flex flex-wrap items-center gap-x-2 font-medium">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{k.name}</span> <span className="font-mono text-xs text-muted-foreground">{k.key_prefix}…</span>
                    {k.connected_at ? <Badge tone="success">{aiToolName(k)} connected</Badge> : <Badge tone="outline">Not connected yet</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">{k.can_schedule ? 'Drafts + scheduling' : 'Drafts only'} · {k.last_used_at ? `used ${relative(k.last_used_at)}` : 'never used'} · by {k.created_by_name}</p>
                </div>
                <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={async () => (await confirm({ title: `Revoke "${k.name}"?`, description: `${aiToolName(k)} will stop working with this link. This cannot be undone.`, confirmLabel: 'Revoke link', danger: true })) && revoke.mutate(k.id)}><Trash2 />Revoke</Button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">The tool must reach the API over the internet. Use one link per tool: posts are tagged with the tool's name and every one is in the activity log.</p>
        </div>
      </CardContent>

      {/* While the connector is building the dialog cannot be closed (Esc, outside click and the X do nothing). */}
      <Dialog open={open} onOpenChange={(o) => !create.isPending && setOpen(o)}>
        <DialogContent title={create.isPending ? 'Building connector' : 'Create a connector link'} description={create.isPending ? 'Your private link will appear here when it is ready.' : 'Anyone with this link can create posts in this workspace. Keep it private.'}>
          {create.isPending ? <BuildingConnector client={client} /> : (
          <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
            <Field label="AI tool" hint="If a different tool connects, the logo updates by itself.">
              <ToolPicker value={client} onChange={setClient} />
            </Field>
            <Field label="Name" hint="Optional, e.g. whose account uses it"><Input value={name} placeholder={AI_TOOLS[client]} onChange={(e) => setName(e.target.value)} /></Field>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span className="min-w-0"><span className="font-medium">Allow scheduling</span><span className="block text-xs text-muted-foreground">Off: the tool can only create drafts for review.</span></span>
              <Switch checked={canSchedule} onCheckedChange={setCanSchedule} />
            </label>
            <Button type="submit" className="w-full">Create link</Button>
          </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!created} onOpenChange={(o) => !o && setCreated(null)}>
        <DialogContent title="Your connector link" description="Copy it now. For security it is not shown again.">
          {created && (
            <div className="space-y-4">
              <CopyBox value={created.connectorUrl} />
              <p className="text-sm text-muted-foreground">Paste it in {created.client === 'other' ? 'your AI tool' : AI_TOOLS[created.client]} as the MCP server URL with <b>no authentication</b>. The steps are on this page.</p>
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
        <PlatformIcon platform="gdrive" className="size-10" />
        <div className="min-w-0 grow basis-[calc(100%-3.25rem)] sm:basis-56">
          <a href={`https://drive.google.com/drive/folders/${s.folder_id}`} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1 font-medium hover:underline"><span className="truncate">{s.folder_name}</span><ExternalLink className="size-3 shrink-0 text-muted-foreground" /></a>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><PlatformIcon platform="youtube" size="sm" />{s.channel_name}</span>
            <span>· {s.privacy}</span><span>· default time {s.default_time}</span>
            <span>· {s.imported_total} imported</span>
            <span>· checked {s.last_scanned_at ? relative(s.last_scanned_at) : 'never'}</span>
          </p>
          {last?.error && <p className="mt-1 text-xs text-destructive [overflow-wrap:anywhere]">{last.error}</p>}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground max-lg:min-h-10"><Switch checked={!!s.enabled} disabled={!isAdmin} onCheckedChange={(v) => update.mutate({ enabled: v })} />Auto</label>
        <Button size="sm" variant="outline" onClick={() => scan.mutate()} loading={scan.isPending}><RefreshCw />Check now</Button>
        <Button size="sm" variant="ghost" onClick={() => setExpanded((e) => !e)}><ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />History</Button>
        {isAdmin && <Button size="icon" variant="ghost" className="ml-auto text-destructive" aria-label="Remove folder" onClick={async () => (await confirm({ title: 'Stop watching this folder?', description: 'Posts already imported are kept.', confirmLabel: 'Stop watching', danger: true })) && remove.mutate()}><Trash2 /></Button>}
      </div>
      {expanded && (
        <div className="divide-y border-t text-sm">
          {!imports && <div className="p-4"><Skeleton className="h-10" /></div>}
          {imports?.map((i) => {
            const o = OUTCOME[i.outcome] || OUTCOME.draft;
            return (
              <div key={i.drive_file_id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
                <Badge tone={o.tone}><o.icon />{o.label}</Badge>
                <span className="min-w-0 grow basis-40 truncate font-medium">{i.file_name}</span>
                <span className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{i.reason}</span>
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
        <div className="flex -space-x-2"><PlatformIcon platform="gdrive" size="lg" /><PlatformIcon platform="youtube" size="lg" /></div>
        <div className="min-w-0 flex-1">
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
          <p className="mb-2 text-muted-foreground [overflow-wrap:anywhere]">Put the go-live date in the <b className="text-foreground">file name</b>, or add a line <code className="rounded bg-card px-1">Publish: 15-01-2027 6:30 pm</code> to the file&apos;s Drive <b className="text-foreground">description</b>. Times are {workspace.timezone.replace('_', ' ')}.</p>
          <div className="grid gap-1.5 font-mono text-xs sm:grid-cols-2">
            {['2027-01-15 18-30 Launch teaser.mp4', 'Launch teaser 15-01-2027 6pm.mp4', '15 Jan 2027 Client testimonial.mov', 'Office tour 15.01.2027.mp4'].map((n) => (
              <span key={n} className="rounded bg-card px-2 py-1 [overflow-wrap:anywhere]">{n}</span>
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
      <PageHeader title="Integrations" description="Bring content in from your AI tools and Google Drive, or connect your own apps with the API." />
      <AiConnectorCard />
      <DriveCard />
      <DeveloperApiCard />
    </div>
  );
}
