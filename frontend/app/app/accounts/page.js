'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RefreshCw, Plus, AlertTriangle, FlaskConical, Info, ExternalLink, X, SlidersHorizontal } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { relative } from '@/lib/time';
import { compact, cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, Input, Skeleton, PageHeader, Dialog, DialogContent, Field, Popover, PopoverTrigger, PopoverContent, Tip } from '@/components/ui';
import { BrandAvatar } from '@/components/app/BrandParts';
import { PlatformIcon } from '@/components/brand';
import { confirm } from '@/components/confirm';

const NETWORKS = {
  instagram: {
    title: 'Instagram',
    blurb: 'Business and Creator accounts. Posts, carousels, Reels and stories, with insights.',
    tint: 'from-fuchsia-500/10 via-rose-500/5 to-amber-400/10',
    envVars: ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET'],
    demoLabel: 'Username', demoDefault: 'demo.brand', demoField: 'username',
    followers: 'followers', items: 'posts',
    profileUrl: (a) => `https://instagram.com/${a.username}`,
    footer: <>Needs an Instagram <b>Business</b> or <b>Creator</b> account. Personal accounts can switch for free in the Instagram app. <a className="inline-flex items-center gap-1 text-primary hover:underline" href="https://help.instagram.com/502981923235522" target="_blank" rel="noreferrer">How to switch<ExternalLink className="size-3" /></a></>,
  },
  facebook: {
    title: 'Facebook',
    blurb: 'Facebook Pages you manage. Publish and schedule posts, photos and videos, answer comments and Messenger messages in the inbox, and see Page insights.',
    tint: 'from-blue-600/10 via-blue-500/5 to-transparent',
    envVars: ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET', 'INSTAGRAM_CONFIG_ID'],
    followers: 'followers', items: 'posts',
    profileUrl: (a) => `https://www.facebook.com/${a.external_id}`,
    footer: <>Sign in with a Facebook profile that has full control of the Page, and tick the Page on the Facebook screen. Tick the Instagram account linked to the Page too, and it is added at the same time. PostPilot only gets the access you allow there.</>,
  },
  youtube: {
    title: 'YouTube',
    blurb: 'Upload and schedule videos. Connecting also lets PostPilot read the Google Drive folders you choose, so videos can be imported automatically.',
    tint: 'from-red-500/10 via-red-500/5 to-transparent',
    envVars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    demoLabel: 'Channel name', demoDefault: 'Demo Channel', demoField: 'name',
    followers: 'subscribers', items: 'videos',
    profileUrl: (a) => (a.is_simulated ? null : `https://www.youtube.com/channel/${a.external_id}`),
    footer: <>On the Google screen, allow both <b>YouTube</b> and <b>Google Drive</b> access. Then add a Drive folder under <Link href="/app/integrations" className="text-primary hover:underline">Integrations</Link>.</>,
  },
  linkedin: {
    title: 'LinkedIn',
    blurb: 'Company Pages you manage, and your own profile. Text, image, multi-image and video posts, with analytics for Pages.',
    tint: 'from-sky-600/10 via-sky-500/5 to-transparent',
    envVars: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'],
    demoLabel: 'Page name', demoDefault: 'Demo Company', demoField: 'name',
    followers: 'followers', items: 'posts',
    profileUrl: (a) => (a.is_simulated || a.account_type !== 'PAGE' ? null : `https://www.linkedin.com/company/${/^[\w-]+$/.test(a.username || '') ? a.username : a.external_id.slice(4)}`),
    footer: <>Sign in with a LinkedIn profile that is an <b>admin</b> of the Company Page. One sign-in lists every Page you manage, so you can add several at once. To post for a client, ask them to add you as a Page admin.</>,
  },
};

/** What kind of profile a connected account is, in plain words. */
function kindOf(id, a) {
  if (id === 'instagram') return a.account_type === 'MEDIA_CREATOR' ? 'Creator account' : a.account_type === 'BUSINESS' ? 'Business account' : 'Professional account';
  if (id === 'facebook') return 'Page';
  if (id === 'youtube') return 'Channel';
  return a.account_type === 'PERSON' ? 'Personal profile' : 'Company Page';
}

/** One network as a tile: who is connected, and the way to connect more. */
function NetworkCard({ id, platform, accounts, canManage, onDemo, highlight }) {
  const qc = useQueryClient();
  const { workspace } = useSession();
  const n = NETWORKS[id];
  const ref = useRef(null);
  useEffect(() => { if (highlight) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [highlight]);
  const refresh = () => qc.invalidateQueries({ queryKey: ['accounts', workspace.id] });
  const connect = useMutation({ mutationFn: (method) => api(`/accounts/${id}/connect`, { method: 'POST', body: method ? { method } : {} }), onSuccess: (d) => { window.location.href = d.url; }, onError: (e) => toast.error(e.message) });
  const sync = useMutation({ mutationFn: (aid) => api(`/accounts/${aid}/sync`, { method: 'POST' }), onSuccess: () => { refresh(); toast.success('Account refreshed'); }, onError: (e) => toast.error(e.message) });
  const disconnect = useMutation({ mutationFn: (aid) => api(`/accounts/${aid}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Disconnected'); }, onError: (e) => toast.error(e.message) });
  const name = (a) => (id === 'instagram' ? `@${a.username}` : a.display_name || a.username);
  const stats = (a) => (id === 'linkedin' && a.account_type === 'PERSON' ? null
    : id === 'facebook' || id === 'linkedin' ? `${compact(a.followers_count)} followers`
      : `${compact(a.followers_count)} ${n.followers} · ${compact(a.media_count)} ${n.items}`);
  const has = accounts?.length > 0;
  const noun = id === 'facebook' ? 'Page' : id === 'youtube' ? 'channel' : 'profile';
  const connectLabel = has ? `Add another ${noun}` : `Connect ${n.title}`;
  const igLogin = id === 'instagram' && platform?.instagramLogin;
  const viaFacebook = id !== 'instagram' || platform?.facebookLogin !== false;
  const unconfigured = platform && !platform.configured;

  return (
    <Card ref={ref} className={cn('flex flex-col overflow-hidden transition-shadow', highlight && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}>
      <div className={`flex items-center gap-3 bg-gradient-to-r ${n.tint} px-4 py-3.5`}>
        <PlatformIcon platform={id} size="lg" className="size-9" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold leading-tight">{n.title}</h2>
          <p className="text-xs text-muted-foreground">{!accounts ? 'Checking…' : has ? `${accounts.length} connected` : 'Not connected yet'}</p>
        </div>
        <Popover>
          <PopoverTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`About connecting ${n.title}`}><Info /></Button></PopoverTrigger>
          <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] space-y-2.5 p-4 text-sm">
            <p className="font-semibold">What you get</p>
            <p className="text-muted-foreground">{n.blurb}</p>
            <p className="font-semibold">Before you connect</p>
            <p className="text-muted-foreground">{n.footer}</p>
            {has && id === 'linkedin' && <p className="text-muted-foreground"><b>More Pages:</b> click <b>Add another profile</b>, sign in, and tick the Pages to add. For Pages under another LinkedIn login, sign out of LinkedIn in this browser first.</p>}
            {has && id === 'instagram' && <p className="text-muted-foreground"><b>More profiles:</b> {igLogin ? <>use <b>Login with Instagram</b> with the username and password of the profile to add. No Facebook Page needed.</> : <>click <b>Add another profile</b> and pick the Business Portfolio and the new Instagram account on the Facebook screen.</>}</p>}
          </PopoverContent>
        </Popover>
      </div>

      {unconfigured && (
        <div className="flex gap-2.5 border-y bg-warning/10 px-4 py-2.5 text-xs">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <p className="min-w-0 [overflow-wrap:anywhere]">Sign-in isn&apos;t set up on this server yet. Add {n.envVars.map((v, i) => <span key={v}>{i ? ', ' : ''}<code className="rounded bg-muted px-1">{v}</code></span>)} to the API settings.{platform.simulator && ' You can add a demo account meanwhile.'}</p>
        </div>
      )}

      <div className="flex-1 space-y-2 p-4 pb-2">
        {!accounts && <Skeleton className="h-[58px]" />}
        {accounts?.map((a) => (
          <div key={a.id} className={cn('rounded-lg border bg-card p-2.5', a.status !== 'active' && 'border-destructive/40 bg-destructive/5')}>
            <div className="flex items-center gap-3">
              <span className="relative shrink-0">
                <Avatar src={a.avatar_url} name={a.display_name || a.username || '?'} className="size-10" />
                <span className={cn('absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-card', a.status === 'active' ? 'bg-success' : 'bg-destructive')} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">{kindOf(id, a)}{a.is_simulated ? <Badge tone="outline" className="px-1.5 py-0 text-[10px]">Demo</Badge> : null}</p>
                {n.profileUrl(a)
                  ? <a href={n.profileUrl(a)} target="_blank" rel="noreferrer" className="block truncate text-sm font-bold hover:underline">{name(a)}</a>
                  : <p className="truncate text-sm font-bold">{name(a)}</p>}
                <p className="text-[11px] text-muted-foreground sm:truncate">{[stats(a), `synced ${a.last_synced_at ? relative(a.last_synced_at) : 'never'}`].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex shrink-0 items-center">
                <Tip content="Refresh numbers"><Button size="icon" variant="ghost" className="size-8" aria-label={`Refresh ${name(a)}`} onClick={() => sync.mutate(a.id)} loading={sync.isPending && sync.variables === a.id}>{!(sync.isPending && sync.variables === a.id) && <RefreshCw />}</Button></Tip>
                {canManage && (
                  <Tip content="Disconnect"><Button size="icon" variant="ghost" className="size-8 hover:bg-destructive/10 hover:text-destructive" aria-label={`Disconnect ${name(a)}`}
                    onClick={async () => (await confirm({ title: `Disconnect ${name(a)}?`, description: 'Queued posts for it will be marked failed. History is kept.', confirmLabel: 'Disconnect', danger: true })) && disconnect.mutate(a.id)}><X /></Button></Tip>
                )}
              </div>
            </div>
            {a.status !== 'active' && (
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-destructive/20 pt-2">
                <p className="min-w-0 grow basis-40 text-xs text-destructive [overflow-wrap:anywhere]">{a.status_message || 'This connection has expired.'}</p>
                {canManage && <Button size="sm" onClick={() => connect.mutate()} loading={connect.isPending && !connect.variables}>Reconnect</Button>}
              </div>
            )}
          </div>
        ))}
        {accounts && !has && (
          <div className="grid min-h-[58px] place-items-center rounded-lg border border-dashed px-3 py-2 text-center text-xs text-muted-foreground">No {n.title} {noun} connected to this brand</div>
        )}
      </div>

      {canManage ? (
        <div className="space-y-2 p-4 pt-2">
          {igLogin && (
            <Button variant={has ? 'outline' : 'brand'} className="w-full" onClick={() => connect.mutate('instagram')} loading={connect.isPending && connect.variables === 'instagram'}><Plus />{has ? 'Add another profile' : 'Login with Instagram'}</Button>
          )}
          {viaFacebook && (
            <Button variant={igLogin || has ? 'outline' : 'brand'} className="w-full" onClick={() => connect.mutate()} loading={connect.isPending && !connect.variables} disabled={unconfigured}>
              <Plus />{igLogin ? 'Connect via Facebook' : connectLabel}
            </Button>
          )}
          {platform?.simulator && <Button variant="ghost" size="sm" className="w-full" onClick={() => onDemo(id)}><FlaskConical />Add a demo account</Button>}
        </div>
      ) : <p className="px-4 pb-4 pt-2 text-xs text-muted-foreground">Ask a brand admin to change these connections.</p>}
    </Card>
  );
}

function SoonCard({ platform }) {
  return (
    <Card className="flex flex-col border-dashed bg-card/60 shadow-none">
      <div className="flex items-center gap-3 px-4 py-3.5">
        <PlatformIcon platform={platform.id} size="lg" className="size-9 opacity-70 grayscale-[35%]" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-bold leading-tight text-muted-foreground">{platform.name}</h2>
          <p className="text-xs text-muted-foreground">On the roadmap</p>
        </div>
        <Badge tone="outline">{platform.eta}</Badge>
      </div>
    </Card>
  );
}

/** After LinkedIn sign-in: choose which Pages (and/or the personal profile) to add. */
function LinkedInPicker({ pickKey, onClose, onDone }) {
  const [picked, setPicked] = useState([]);
  const { data, isLoading, error } = useQuery({ queryKey: ['li-pending', pickKey], queryFn: () => api(`/accounts/linkedin/pending/${pickKey}`), enabled: !!pickKey, retry: false });
  useEffect(() => { if (data) setPicked(data.choices.filter((c) => c.type === 'PAGE' && !c.connected).map((c) => c.key)); }, [data]);
  const save = useMutation({
    mutationFn: () => api(`/accounts/linkedin/pending/${pickKey}`, { method: 'POST', body: { keys: picked } }),
    onSuccess: (d) => { toast.success(`Connected ${d.added.join(', ')}`); onDone(); onClose(); },
    onError: (e) => toast.error(e.message),
  });
  const toggle = (k) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  return (
    <Dialog open={!!pickKey} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Choose LinkedIn Pages" description="Tick every Page or profile this brand should publish to. You can add more later.">
        {isLoading && <Skeleton className="h-24" />}
        {error && <p className="text-sm text-destructive">{error.message}</p>}
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {data?.choices.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted/50">
              <input type="checkbox" className="size-4 accent-[#0A66C2]" checked={picked.includes(c.key)} onChange={() => toggle(c.key)} />
              <Avatar src={c.avatar} name={c.name} className="size-9 rounded-md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground">{c.type === 'PAGE' ? `Company Page${c.followers != null ? ` · ${compact(c.followers)} followers` : ''}` : 'Your personal profile'}</p>
              </div>
              {c.connected && <Badge tone="success">Connected</Badge>}
            </label>
          ))}
        </div>
        <Button className="mt-4 w-full" disabled={!picked.length} loading={save.isPending} onClick={() => save.mutate()}>
          <Plus />Add {picked.length || ''} {picked.length === 1 ? 'account' : 'accounts'}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Accounts() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const { workspace } = useSession();
  const { data: accounts } = useAccounts();
  const { data: platforms } = useQuery({ queryKey: ['platforms'], queryFn: () => api('/platforms'), select: (d) => d.platforms, staleTime: Infinity });
  const [demo, setDemo] = useState(null);
  const [demoName, setDemoName] = useState('');
  const [pickKey, setPickKey] = useState(null);
  const [highlight, setHighlight] = useState(null);
  const canManage = ['owner', 'admin'].includes(workspace.role);

  useEffect(() => {
    if (params.get('connected')) { toast.success(`Connected ${params.get('username')}`); router.replace('/app/accounts'); }
    if (params.get('error')) { toast.error(params.get('error')); router.replace('/app/accounts'); }
    if (params.get('linkedin_pick')) { setPickKey(params.get('linkedin_pick')); router.replace('/app/accounts'); }
    // Arriving from a "+" in the sidebar: point at that network's tile for a moment.
    if (params.get('connect')) { setHighlight(params.get('connect')); router.replace('/app/accounts'); }
  }, [params, router]);
  useEffect(() => {
    if (!highlight) return undefined;
    const t = setTimeout(() => setHighlight(null), 3500);
    return () => clearTimeout(t);
  }, [highlight]);
  const live = ['instagram', 'facebook', 'linkedin', 'youtube'];
  const networksUsed = new Set((accounts || []).map((a) => a.platform)).size;

  const simulate = useMutation({
    mutationFn: () => api(`/accounts/${demo}/simulate`, { method: 'POST', body: { [NETWORKS[demo].demoField]: demoName } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['accounts', workspace.id] }); setDemo(null); toast.success('Demo account added'); },
    onError: (e) => toast.error(e.message),
  });
  const openDemo = (id) => { setDemoName(NETWORKS[id].demoDefault); setDemo(id); };

  return (
    <div>
      <PageHeader title="Connections" description="The social profiles this brand publishes to. Connect as many as you need on each network."
        actions={<Button asChild variant="outline"><Link href="/app/settings"><SlidersHorizontal />Brand settings</Link></Button>} />

      <Card className="mb-5 flex flex-wrap items-center gap-3 p-4">
        <BrandAvatar brand={workspace} className="size-11 rounded-xl" />
        <div className="min-w-0 grow basis-40">
          <p className="truncate font-bold">{workspace.name}</p>
          <p className="text-sm text-muted-foreground">{!accounts ? 'Loading connections…' : accounts.length
            ? `${accounts.length} profile${accounts.length === 1 ? '' : 's'} connected across ${networksUsed} network${networksUsed === 1 ? '' : 's'}`
            : 'No profiles connected yet. Pick a network below to start.'}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {live.map((id) => <PlatformIcon key={id} platform={id} size="sm" className={cn('size-6', accounts && !accounts.some((a) => a.platform === id) && 'opacity-30 grayscale')} />)}
        </div>
      </Card>

      <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {live.map((id) => (
          <NetworkCard key={id} id={id} platform={platforms?.find((p) => p.id === id)} canManage={canManage} onDemo={openDemo} highlight={highlight === id}
            accounts={accounts?.filter((a) => a.platform === id)} />
        ))}
      </div>

      <h2 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wider text-muted-foreground">Coming soon</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {platforms?.filter((p) => !p.available).map((p) => <SoonCard key={p.id} platform={p} />)}
      </div>

      <LinkedInPicker pickKey={pickKey} onClose={() => setPickKey(null)} onDone={() => qc.invalidateQueries({ queryKey: ['accounts', workspace.id] })} />

      <Dialog open={!!demo} onOpenChange={(o) => !o && setDemo(null)}>
        <DialogContent title={`Add a demo ${demo ? NETWORKS[demo].title : ''} account`}
          description={demo === 'linkedin' ? 'Publishing is simulated. Put #fail in the text to see a failure and retries.' : demo === 'youtube'
            ? 'Publishing is simulated, and any Drive folder link you add shows sample videos with dates in their names.'
            : 'Publishing is simulated. Put #fail in a caption to see a failure and retries.'}>
          <form onSubmit={(e) => { e.preventDefault(); simulate.mutate(); }} className="space-y-4">
            <Field label={demo ? NETWORKS[demo].demoLabel : ''}><Input value={demoName} onChange={(e) => setDemoName(e.target.value)} /></Field>
            <Button type="submit" className="w-full" loading={simulate.isPending}>Add demo account</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function Page() {
  return <Suspense><Accounts /></Suspense>;
}
