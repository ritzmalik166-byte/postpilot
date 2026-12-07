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
                <Plus />{id === 'instagram' && platform?.instagramLogin ? 'Via Facebook' : accounts?.length ? `Add another ${n.title} profile` : `Connect ${n.title}`}
              </Button>
            )}
          </div>
        )}
      </div>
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
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {compact(a.followers_count)} {n.followers} · {compact(a.media_count)} {n.items} · synced {a.last_synced_at ? relative(a.last_synced_at) : 'never'}
              </p>
              {a.status !== 'active' && a.status_message && <p className="mt-1 text-xs text-destructive">{a.status_message}</p>}
            </div>
            <div className="flex gap-2">
              {a.status !== 'active' && canManage && <Button size="sm" onClick={() => connect.mutate()}>Reconnect</Button>}
              <Button size="sm" variant="outline" onClick={() => sync.mutate(a.id)} loading={sync.isPending && sync.variables === a.id}><RefreshCw />Refresh</Button>
              {canManage && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => window.confirm(`Disconnect ${name(a)}? Queued posts for it will be marked failed. History is kept.`) && disconnect.mutate(a.id)}><Unplug />Disconnect</Button>}
            </div>
          </div>
        ))}
        {accounts && !accounts.length && <p className="p-5 text-sm text-muted-foreground">No {n.title} accounts yet.</p>}
      </div>
      <div className="bg-muted/40 px-5 py-3 text-xs text-muted-foreground">{n.footer}</div>
    </Card>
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
  const canManage = ['owner', 'admin'].includes(workspace.role);

  useEffect(() => {
    if (params.get('connected')) { toast.success(`Connected ${params.get('username')}`); router.replace('/app/accounts'); }
    if (params.get('error')) { toast.error(params.get('error')); router.replace('/app/accounts'); }
  }, [params, router]);

  const simulate = useMutation({
    mutationFn: () => api(`/accounts/${demo}/simulate`, { method: 'POST', body: { [NETWORKS[demo].demoField]: demoName } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['accounts', workspace.id] }); setDemo(null); toast.success('Demo account added'); },
    onError: (e) => toast.error(e.message),
  });
  const openDemo = (id) => { setDemoName(NETWORKS[id].demoDefault); setDemo(id); };

  return (
    <div>
      <PageHeader title="Connections" description="Connect the social profiles this brand publishes to. Add as many Instagram and YouTube profiles as you need." />
      {['instagram', 'youtube'].map((id) => (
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

      <Dialog open={!!demo} onOpenChange={(o) => !o && setDemo(null)}>
        <DialogContent title={`Add a demo ${demo ? NETWORKS[demo].title : ''} account`}
          description={demo === 'youtube'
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
