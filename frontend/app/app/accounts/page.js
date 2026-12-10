'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RefreshCw, Unplug, Plus, CheckCircle2, AlertTriangle, FlaskConical, Info, ExternalLink, HardDrive } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { relative } from '@/lib/time';
import { compact } from '@/lib/utils';
import { Avatar, Badge, Button, Card, Input, Skeleton, PageHeader, Dialog, DialogContent, Field } from '@/components/ui';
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

function NetworkCard({ id, platform, accounts, canManage, onDemo }) {
  const qc = useQueryClient();
  const { workspace } = useSession();
  const n = NETWORKS[id];
  const refresh = () => qc.invalidateQueries({ queryKey: ['accounts', workspace.id] });
  const connect = useMutation({ mutationFn: (method) => api(`/accounts/${id}/connect`, { method: 'POST', body: method ? { method } : {} }), onSuccess: (d) => { window.location.href = d.url; }, onError: (e) => toast.error(e.message) });
  const sync = useMutation({ mutationFn: (aid) => api(`/accounts/${aid}/sync`, { method: 'POST' }), onSuccess: () => { refresh(); toast.success('Account refreshed'); }, onError: (e) => toast.error(e.message) });
  const disconnect = useMutation({ mutationFn: (aid) => api(`/accounts/${aid}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Disconnected'); }, onError: (e) => toast.error(e.message) });
  const name = (a) => (id === 'instagram' ? `@${a.username}` : a.display_name || a.username);
  const connectLabel = id === 'facebook' ? (accounts?.length ? 'Add another Facebook Page' : 'Connect Facebook Page') : accounts?.length ? `Add another ${n.title} profile` : `Connect ${n.title}`;
  const liType = (a) => (a.account_type === 'PERSON' ? 'Profile' : 'Page');

  return (
    <Card className="mb-6 overflow-hidden">
      <div className={`flex flex-col gap-4 border-b bg-gradient-to-r ${n.tint} p-5 sm:flex-row sm:items-center`}>
        <PlatformIcon platform={id} size="lg" />
        <div className="flex-1">
          <div className="flex items-center gap-2"><h2 className="font-semibold">{n.title}</h2><Badge tone="success">Live</Badge></div>
          <p className="text-sm text-muted-foreground">{n.blurb}</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {platform?.simulator && <Button variant="outline" onClick={() => onDemo(id)}><FlaskConical />Add demo</Button>}
            {id === 'instagram' && platform?.instagramLogin && (
              <Button variant="brand" onClick={() => connect.mutate('instagram')} loading={connect.isPending && connect.variables === 'instagram'}><Plus />Login with Instagram</Button>
            )}
            {(id !== 'instagram' || platform?.facebookLogin !== false) && (
              <Button variant={id === 'instagram' && platform?.instagramLogin ? 'outline' : 'brand'} onClick={() => connect.mutate()} loading={connect.isPending && !connect.variables} disabled={platform && !platform.configured}>
                <Plus />{id === 'instagram' && platform?.instagramLogin ? 'Via Facebook' : connectLabel}
              </Button>
            )}
          </div>
        )}
      </div>
      {id === 'linkedin' && accounts?.length > 0 && canManage && (
        <div className="flex gap-3 border-b bg-primary/5 px-5 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p><b>Adding more LinkedIn Pages:</b> click <b>Add another LinkedIn profile</b>, sign in, and tick the Pages to add. To add Pages from another LinkedIn login, sign out of LinkedIn in this browser first. Pages already connected stay connected.</p>
        </div>
      )}
      {id === 'instagram' && accounts?.length > 0 && canManage && (
        <div className="flex gap-3 border-b bg-primary/5 px-5 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p><b>Adding more Instagram profiles:</b> {platform?.instagramLogin ? <>click <b>Login with Instagram</b> and sign in with the username and password of the profile you want to add (any Business or Creator account, no Facebook Page needed). Repeat for each profile.</> : <>click <b>Add another Instagram profile</b>. On the Facebook screen, pick the Business Portfolio and the <b>new</b> Instagram account. Repeat for each profile.</>} Profiles already connected stay connected.</p>
        </div>
      )}
      {platform && !platform.configured && (
        <div className="flex gap-3 border-b bg-warning/10 px-5 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>{n.title} sign-in isn&apos;t set up on this server yet. Add {n.envVars.map((v, i) => <span key={v}>{i ? ' and ' : ''}<code className="rounded bg-muted px-1">{v}</code></span>)} to the API settings.{platform.simulator && ' Meanwhile, add a demo account to try everything.'}</p>
        </div>
      )}
      <div className="divide-y">
        {!accounts && <div className="p-5"><Skeleton className="h-14" /></div>}
        {accounts?.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-4 p-5">
            <Avatar src={a.avatar_url} name={a.username} className="size-11" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {n.profileUrl(a) ? <a href={n.profileUrl(a)} target="_blank" rel="noreferrer" className="font-semibold hover:underline">{name(a)}</a> : <span className="font-semibold">{name(a)}</span>}
                {a.status === 'active' ? <Badge tone="success"><CheckCircle2 />Connected</Badge> : <Badge tone="destructive"><AlertTriangle />Reconnect needed</Badge>}
                {a.is_simulated ? <Badge tone="outline">Demo</Badge> : null}
                {id === 'instagram' && a.account_type && <Badge tone="outline" className="capitalize">{a.account_type.toLowerCase().replace('_', ' ')}</Badge>}
                {id === 'youtube' && <Badge tone="outline"><HardDrive />Drive access</Badge>}
                {id === 'linkedin' && <Badge tone="outline">{liType(a)}</Badge>}
                {id === 'facebook' && <Badge tone="outline">Page</Badge>}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {id === 'facebook' ? `${compact(a.followers_count)} followers` : id === 'linkedin' ? (a.account_type === 'PERSON' ? 'Personal profile' : `${compact(a.followers_count)} followers`) : `${compact(a.followers_count)} ${n.followers} · ${compact(a.media_count)} ${n.items}`} · synced {a.last_synced_at ? relative(a.last_synced_at) : 'never'}
              </p>
              {a.status !== 'active' && a.status_message && <p className="mt-1 text-xs text-destructive">{a.status_message}</p>}
            </div>
            <div className="flex gap-2">
              {a.status !== 'active' && canManage && <Button size="sm" onClick={() => connect.mutate()}>Reconnect</Button>}
              <Button size="sm" variant="outline" onClick={() => sync.mutate(a.id)} loading={sync.isPending && sync.variables === a.id}><RefreshCw />Refresh</Button>
              {canManage && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => (await confirm({ title: `Disconnect ${name(a)}?`, description: 'Queued posts for it will be marked failed. History is kept.', confirmLabel: 'Disconnect', danger: true })) && disconnect.mutate(a.id)}><Unplug />Disconnect</Button>}
            </div>
          </div>
        ))}
        {accounts && !accounts.length && <p className="p-5 text-sm text-muted-foreground">No {n.title} accounts yet.</p>}
      </div>
      <div className="bg-muted/40 px-5 py-3 text-xs text-muted-foreground">{n.footer}</div>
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
  const canManage = ['owner', 'admin'].includes(workspace.role);

  useEffect(() => {
    if (params.get('connected')) { toast.success(`Connected ${params.get('username')}`); router.replace('/app/accounts'); }
    if (params.get('error')) { toast.error(params.get('error')); router.replace('/app/accounts'); }
    if (params.get('linkedin_pick')) { setPickKey(params.get('linkedin_pick')); router.replace('/app/accounts'); }
  }, [params, router]);

  const simulate = useMutation({
    mutationFn: () => api(`/accounts/${demo}/simulate`, { method: 'POST', body: { [NETWORKS[demo].demoField]: demoName } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['accounts', workspace.id] }); setDemo(null); toast.success('Demo account added'); },
    onError: (e) => toast.error(e.message),
  });
  const openDemo = (id) => { setDemoName(NETWORKS[id].demoDefault); setDemo(id); };

  return (
    <div>
      <PageHeader title="Connections" description="Connect the social profiles this brand publishes to. Add as many Instagram, Facebook, YouTube and LinkedIn profiles as you need." />
      {['instagram', 'facebook', 'youtube', 'linkedin'].map((id) => (
        <NetworkCard key={id} id={id} platform={platforms?.find((p) => p.id === id)} canManage={canManage} onDemo={openDemo}
          accounts={accounts?.filter((a) => a.platform === id)} />
      ))}

      <h2 className="mb-3 mt-8 font-semibold">Coming soon</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {platforms?.filter((p) => !p.available).map((p) => (
          <Card key={p.id} className="flex items-center gap-3 p-4">
            <PlatformIcon platform={p.id} size="lg" className="opacity-80 grayscale-[30%]" />
            <div className="min-w-0"><p className="truncate text-sm font-medium">{p.name}</p><Badge tone="outline">{p.eta}</Badge></div>
          </Card>
        ))}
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
