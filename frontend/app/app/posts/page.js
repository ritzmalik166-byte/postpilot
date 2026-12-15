'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { PenSquare, Search, ListChecks } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { POST_TYPES, postLabel } from '@/lib/utils';
import { Button, Card, Input, Skeleton, Tabs, TabsList, TabsTrigger, EmptyState, PageHeader } from '@/components/ui';
import { Thumb, StatusBadge, Countdown, AccountChips, WhenLabel, SourceBadge } from '@/components/app/bits';
import { PostDetail, PostMenu } from '@/components/app/PostDetail';

const TABS = [
  { value: 'scheduled,publishing', label: 'Queue' },
  { value: 'draft', label: 'Drafts' },
  { value: 'published,partially_published', label: 'Published' },
  { value: 'failed', label: 'Failed' },
  { value: '', label: 'All' },
];

function Posts() {
  const router = useRouter();
  const params = useSearchParams();
  const { workspace } = useSession();
  const [tab, setTab] = useState(params.get('status') ?? 'scheduled,publishing');
  const [q, setQ] = useState('');
  const openId = params.get('open');

  const { data, isLoading } = useQuery({
    queryKey: ['posts', workspace.id, 'list', tab, q],
    queryFn: () => api(`/posts?${new URLSearchParams({ ...(tab && { status: tab }), ...(q && { q }) })}`),
    select: (d) => (tab.startsWith('scheduled') ? [...d.posts].sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at)) : d.posts),
    refetchInterval: (query) => (query.state.data?.posts?.some((p) => ['publishing', 'scheduled'].includes(p.status)) ? 10_000 : false),
  });
  const setOpen = (id) => router.replace(id ? `/app/posts?open=${id}` : '/app/posts', { scroll: false });

  return (
    <div>
      <PageHeader title="Posts" description="Your publishing queue, drafts and history."
        actions={<Button asChild variant="brand"><Link href="/app/compose"><PenSquare />Create post</Link></Button>} />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="max-w-full overflow-x-auto">{TABS.map((t) => <TabsTrigger key={t.label} value={t.value}>{t.label}</TabsTrigger>)}</TabsList>
        </Tabs>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles and captions" className="pl-9" />
        </div>
      </div>

      <Card className="divide-y overflow-hidden">
        {isLoading && Array.from({ length: 5 }).map((_, i) => <div key={i} className="flex gap-4 p-4"><Skeleton className="size-16" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>)}
        {data?.map((p) => (
          <div key={p.id} className="flex cursor-pointer items-center gap-3 p-3 transition-colors hover:bg-muted/40 sm:gap-4 sm:p-4" onClick={() => setOpen(p.id)}>
            <Thumb media={p.media} type={p.post_type} className="size-14 sm:size-16" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{postLabel(p) || <span className="italic text-muted-foreground">No caption · {POST_TYPES[p.post_type].label}</span>}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3">
                <StatusBadge status={p.status} />
                <SourceBadge source={p.source} />
                <WhenLabel post={p} tz={workspace.timezone} />
                <Countdown at={p.scheduled_at} status={p.status} />
                {p.targets.some((t) => t.status === 'retrying') && <span className="text-xs text-warning">Retrying…</span>}
                <span className="sm:hidden"><AccountChips targets={p.targets} max={2} /></span>
              </div>
            </div>
            <div className="hidden sm:block"><AccountChips targets={p.targets} /></div>
            <div className="-mr-1 shrink-0 sm:mr-0" onClick={(e) => e.stopPropagation()}><PostMenu post={p} /></div>
          </div>
        ))}
        {data && !data.length && (
          <EmptyState className="m-4 border-0" icon={ListChecks} title={tab === 'draft' ? 'No drafts' : tab === 'failed' ? 'Nothing failed. Nice.' : 'Nothing here yet'}
            description="Create a post and schedule it. It will show up here with a live countdown."
            action={<Button asChild><Link href="/app/compose"><PenSquare />Create post</Link></Button>} />
        )}
      </Card>

      <PostDetail postId={openId} onOpenChange={(o) => !o && setOpen(null)} />
    </div>
  );
}

export default function Page() {
  return <Suspense><Posts /></Suspense>;
}
