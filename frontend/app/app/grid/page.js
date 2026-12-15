'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Clock, FileEdit, LayoutGrid } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmtDateTime } from '@/lib/time';
import { compact, cn } from '@/lib/utils';
import { Avatar, Switch, Select, PageHeader, EmptyState, Button, Skeleton } from '@/components/ui';
import { PostTypeIcon } from '@/components/app/bits';
import { PostDetail } from '@/components/app/PostDetail';

/** Preview of the profile grid: what is live plus what is queued, newest first. */
export default function GridPage() {
  const { workspace } = useSession();
  const { data: allAccounts } = useAccounts();
  const accounts = allAccounts?.filter((a) => a.platform === 'instagram');
  const [accountId, setAccountId] = useState('');
  const [showDrafts, setShowDrafts] = useState(true);
  const [openId, setOpenId] = useState(null);
  const account = accounts?.find((a) => String(a.id) === accountId) || accounts?.[0];

  const statuses = ['published', 'partially_published', 'scheduled', 'publishing', ...(showDrafts ? ['draft'] : [])].join(',');
  const { data, isLoading } = useQuery({
    queryKey: ['posts', workspace.id, 'grid', account?.id, statuses],
    queryFn: () => api(`/posts?status=${statuses}&accountId=${account.id}&limit=60`),
    enabled: !!account,
    select: (d) => d.posts
      .filter((p) => p.post_type !== 'story')
      .sort((a, b) => new Date(b.published_at || b.scheduled_at || b.created_at) - new Date(a.published_at || a.scheduled_at || a.created_at)),
  });

  if (accounts && !accounts.length) {
    return <EmptyState icon={LayoutGrid} title="Connect Instagram first" description="The grid planner shows how your profile will look once queued posts go live." action={<Button asChild><Link href="/app/accounts">Connect account</Link></Button>} />;
  }

  return (
    <div>
      <PageHeader title="Grid planner" description="See how your profile grid will look before posts go live."
        actions={<>
          <label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={showDrafts} onCheckedChange={setShowDrafts} />Include drafts</label>
          {accounts?.length > 1 && <Select value={account?.id} onChange={(e) => setAccountId(e.target.value)} className="w-full sm:w-48">{accounts.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}</Select>}
        </>} />

      <div className="mx-auto max-w-[480px] overflow-hidden rounded-3xl border bg-card shadow-xl">
        {account && (
          <div className="flex items-center gap-3 p-4 xs:gap-5 xs:p-5">
            <span className="rounded-full bg-ig-gradient p-[3px]"><Avatar src={account.avatar_url} name={account.username} className="size-16 border-4 border-card xs:size-20" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{account.username}</p>
              <div className="mt-2 grid grid-cols-3 text-center text-sm">
                <div><div className="font-semibold">{compact(account.media_count)}</div><div className="text-xs text-muted-foreground">posts</div></div>
                <div><div className="font-semibold">{compact(account.followers_count)}</div><div className="text-xs text-muted-foreground">followers</div></div>
                <div><div className="font-semibold">{compact(account.following_count)}</div><div className="text-xs text-muted-foreground">following</div></div>
              </div>
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-0.5 border-t">
          {isLoading && Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-none" />)}
          {data?.map((p) => {
            const m = p.media[0];
            const queued = !['published', 'partially_published'].includes(p.status);
            return (
              <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="group relative aspect-[4/5] overflow-hidden bg-muted">
                {m && (m.kind === 'video' ? <video src={`${m.url}#t=0.5`} muted preload="metadata" className="size-full object-cover" /> : <img src={m.url} alt="" loading="lazy" className="size-full object-cover" />)}
                {p.post_type !== 'feed' && <PostTypeIcon type={p.post_type} className="absolute right-1.5 top-1.5 size-4 text-white drop-shadow" />}
                {queued && (
                  <span className={cn('absolute inset-x-0 bottom-0 flex items-center gap-1 truncate px-1.5 py-1 text-[10px] font-medium text-white', p.status === 'draft' ? 'bg-black/55' : 'bg-primary/85')}>
                    {p.status === 'draft' ? <FileEdit className="size-3" /> : <Clock className="size-3" />}
                    {p.scheduled_at ? fmtDateTime(p.scheduled_at, workspace.timezone) : 'Draft'}
                  </span>
                )}
                {queued && <span className="absolute inset-0 ring-2 ring-inset ring-primary/60" />}
                <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/15" />
              </button>
            );
          })}
        </div>
        {data && !data.length && <p className="p-10 text-center text-sm text-muted-foreground">No posts yet for this account.</p>}
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">Shows posts made with PostPilot. Highlighted tiles are queued or drafts.</p>
      <PostDetail postId={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </div>
  );
}
