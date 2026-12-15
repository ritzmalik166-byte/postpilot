'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, Pencil, Send, Copy, Trash2, Undo2, CheckCircle2, XCircle, Info, MoreHorizontal, RotateCcw, Ban } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { fmtDateTime, relative } from '@/lib/time';
import { POST_TYPES, compact, cn } from '@/lib/utils';
import { Button, Dialog, DialogContent, Skeleton, Badge, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { Countdown, StatusBadge, PostTypeIcon, SourceBadge, MediaView } from './bits';
import { confirm } from '@/components/confirm';

/** Mutations shared by every place that lists posts. */
export function usePostActions() {
  const qc = useQueryClient();
  const router = useRouter();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['posts'] });
    qc.invalidateQueries({ queryKey: ['post'] });
    qc.invalidateQueries({ queryKey: ['overview'] });
  };
  const m = (fn, ok) => useMutation({ mutationFn: fn, onSuccess: (d) => { refresh(); toast.success(typeof ok === 'function' ? ok(d) : ok); }, onError: (e) => toast.error(e.message) });

  const publishNow = m((id) => api(`/posts/${id}/publish-now`, { method: 'POST' }), 'Publishing now. Watch the status update live.');
  const unschedule = m((id) => api(`/posts/${id}/unschedule`, { method: 'POST' }), 'Moved back to drafts');
  const stop = m((id) => api(`/posts/${id}/stop`, { method: 'POST' }), 'Stopped. Nothing more will be published for this post.');
  const duplicate = m((id) => api(`/posts/${id}/duplicate`, { method: 'POST' }), 'Copied as a new draft');
  const remove = m((id) => api(`/posts/${id}`, { method: 'DELETE' }), 'Post deleted');
  const reschedule = m(({ id, scheduledAt }) => api(`/posts/${id}/schedule`, { method: 'PATCH', body: { scheduledAt } }), 'Rescheduled');

  return {
    publishNow, unschedule, stop, duplicate, remove, reschedule,
    edit: (id) => router.push(`/app/compose?edit=${id}`),
    confirmRemove: async (post, after) => {
      const live = post.targets?.some((t) => t.status === 'published');
      if (await confirm({ title: live ? 'Delete this post from PostPilot?' : 'Delete this post?', description: live ? 'It stays live on Instagram; delete it there separately.' : 'This cannot be undone.', confirmLabel: 'Delete post', danger: true })) {
        remove.mutate(post.id, { onSuccess: after });
      }
    },
  };
}

const EDITABLE = ['draft', 'scheduled', 'failed', 'partially_published', 'cancelled'];

export function PostMenu({ post, onDeleted, trigger }) {
  const a = usePostActions();
  const permalink = post.targets?.find((t) => t.permalink)?.permalink;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger || <Button variant="ghost" size="icon" aria-label="Post actions"><MoreHorizontal /></Button>}</DropdownMenuTrigger>
      <DropdownMenuContent>
        {EDITABLE.includes(post.status) && <DropdownMenuItem onSelect={() => a.edit(post.id)}><Pencil />Edit</DropdownMenuItem>}
        {EDITABLE.includes(post.status) && (
          <DropdownMenuItem onSelect={() => a.publishNow.mutate(post.id)}>
            {post.status === 'failed' || post.status === 'partially_published' ? <><RotateCcw />Retry now</> : <><Send />Publish now</>}
          </DropdownMenuItem>
        )}
        {post.status === 'scheduled' && <DropdownMenuItem onSelect={() => a.unschedule.mutate(post.id)}><Undo2 />Move to drafts</DropdownMenuItem>}
        {(post.status === 'scheduled' || post.status === 'publishing') && (
          <DropdownMenuItem destructive onSelect={() => {
            confirm({ title: 'Stop this post?', description: 'Scheduled and retrying uploads are cancelled. Anything already live stays live.', confirmLabel: 'Stop publishing', danger: true }).then((ok) => { if (ok) a.stop.mutate(post.id); });
          }}><Ban />Stop publishing</DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => a.duplicate.mutate(post.id)}><Copy />Duplicate</DropdownMenuItem>
        {permalink && <DropdownMenuItem onSelect={() => window.open(permalink, '_blank', 'noopener')}><ExternalLink />View on Instagram</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive disabled={post.status === 'publishing'} onSelect={() => a.confirmRemove(post, onDeleted)}><Trash2 />Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const LOG_ICON = { success: CheckCircle2, error: XCircle, info: Info };
const LOG_TONE = { success: 'text-success', error: 'text-destructive', info: 'text-muted-foreground' };

/** Side drawer with the full post, per-account status and the publish log. */
export function PostDetail({ postId, onOpenChange }) {
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const { data, isLoading } = useQuery({
    queryKey: ['post', workspace.id, postId],
    queryFn: () => api(`/posts/${postId}`),
    enabled: !!postId,
    refetchInterval: (q) => (['publishing', 'scheduled'].includes(q.state.data?.post?.status) ? 4000 : false),
  });
  const post = data?.post;

  return (
    <Dialog open={!!postId} onOpenChange={onOpenChange}>
      <DialogContent side="right" title={post ? `${POST_TYPES[post.post_type].label} #${post.id}` : 'Post'} description={post && `Created by ${post.created_by_name || 'someone'} · ${relative(post.created_at)}`}>
        {isLoading || !post ? (
          <div className="space-y-3"><Skeleton className="h-48" /><Skeleton className="h-20" /><Skeleton className="h-40" /></div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={post.status} />
              <Badge tone="outline"><PostTypeIcon type={post.post_type} />{POST_TYPES[post.post_type].label}</Badge>
              <SourceBadge source={post.source} />
              <Countdown at={post.scheduled_at} status={post.status} />
              <div className="ml-auto"><PostMenu post={post} onDeleted={() => onOpenChange(false)} /></div>
            </div>

            {post.media.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                {post.media.map((m) => (
                  <div key={m.id} className="relative h-40 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {m.source === 'drive'
                      ? <a href={m.url} target="_blank" rel="noreferrer" title="Open in Google Drive"><MediaView item={m} className="h-40 w-56 sm:w-64" /><span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">{m.original_name}</span></a>
                      : <MediaView item={m} controls className="h-full" />}
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg bg-muted/60 p-3"><div className="text-xs text-muted-foreground">{post.published_at ? 'Published' : 'Scheduled for'}</div><div className="font-medium">{fmtDateTime(post.published_at || post.scheduled_at, tz) || 'Not set'}</div></div>
              <div className="rounded-lg bg-muted/60 p-3"><div className="text-xs text-muted-foreground">Time zone</div><div className="font-medium">{post.timezone}</div></div>
            </div>

            {post.title && <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">{post.title}</h3>}
            {post.caption && <p className="whitespace-pre-wrap rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">{post.caption}</p>}
            {post.options && (
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone="outline" className="capitalize">{post.options.privacy}</Badge>
                {post.options.madeForKids && <Badge tone="outline">Made for kids</Badge>}
                {post.options.tags?.map((t) => <Badge key={t} tone="muted">#{t}</Badge>)}
              </div>
            )}
            {post.source === 'drive' && post.external_ref && <p className="text-xs text-muted-foreground">Imported from Google Drive. Edit the title, description or date here; changes to the Drive file later are not picked up.</p>}
            {post.first_comment && <p className="whitespace-pre-wrap rounded-lg border border-dashed p-3 text-sm text-muted-foreground [overflow-wrap:anywhere]"><span className="font-medium text-foreground">First comment: </span>{post.first_comment}</p>}

            <section>
              <h4 className="mb-2 text-sm font-semibold">Accounts</h4>
              <div className="divide-y rounded-lg border">
                {post.targets.map((t) => {
                  const metrics = typeof t.metrics === 'string' ? JSON.parse(t.metrics) : t.metrics;
                  return (
                    <div key={t.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                      <PlatformIcon platform={t.platform} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{t.platform === 'instagram' ? '@' : ''}{t.username}</div>
                        {t.last_error && <div className="text-xs text-destructive [overflow-wrap:anywhere]">{t.last_error}</div>}
                        {t.status === 'retrying' && t.next_attempt_at && <div className="text-xs text-warning">Retrying {relative(t.next_attempt_at)} · attempt {t.attempts}</div>}
                        {metrics && <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">{['views', 'reach', 'likes', 'comments', 'saved'].map((k) => metrics[k] != null && <span key={k}>{compact(metrics[k])} {k}</span>)}</div>}
                      </div>
                      <StatusBadge status={t.status} />
                      {t.permalink && <Button asChild variant="outline" size="sm"><a href={t.permalink} target="_blank" rel="noreferrer"><ExternalLink />Open</a></Button>}
                    </div>
                  );
                })}
                {!post.targets.length && <p className="p-3 text-sm text-muted-foreground">No accounts chosen yet.</p>}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-sm font-semibold">Publish log</h4>
                <Link href={`/app/logs?tab=publish&postId=${post.id}`} className="text-xs text-primary hover:underline">Open in logs</Link>
              </div>
              {data.logs.length ? (
                <ol className="relative space-y-3 border-l pl-5">
                  {data.logs.map((l) => {
                    const Icon = LOG_ICON[l.status];
                    return (
                      <li key={l.id} className="text-sm">
                        <Icon className={cn('absolute -left-[9px] size-[18px] rounded-full bg-card', LOG_TONE[l.status])} />
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-medium">{l.stage.replace(/_/g, ' ')}</span>
                          <span className="text-xs text-muted-foreground">@{l.username} · try {l.attempt} · {fmtDateTime(l.created_at, tz)}{l.duration_ms != null && ` · ${l.duration_ms} ms`}</span>
                        </div>
                        {l.message && <p className={cn('text-xs [overflow-wrap:anywhere]', l.status === 'error' ? 'text-destructive' : 'text-muted-foreground')}>{l.message}</p>}
                      </li>
                    );
                  })}
                </ol>
              ) : <p className="text-sm text-muted-foreground">Nothing yet. Entries appear here when publishing starts.</p>}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
