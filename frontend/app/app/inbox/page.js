'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MessagesSquare, MessageCircle, Mail, RefreshCw, Send, ExternalLink, Clock, ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmtDateTime, relative } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, EmptyState, PageHeader, Segmented, Select, Skeleton, Textarea } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';

const KINDS = [
  { value: '', label: 'All', icon: <MessagesSquare /> },
  { value: 'comment', label: 'Comments', icon: <MessageCircle /> },
  { value: 'dm', label: 'Messages', icon: <Mail /> },
];
const accountName = (a) => (a.platform === 'instagram' ? `@${a.username}` : a.display_name || a.username);

function Conversation({ threadId, tz, canReply, onBack }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const end = useRef(null);
  const { data, isLoading } = useQuery({ queryKey: ['inbox-thread', threadId], queryFn: () => api(`/inbox/threads/${threadId}`), refetchInterval: 10_000 });
  useEffect(() => { setText(''); }, [threadId]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.messages.length, threadId]);
  // Opening a conversation marks it read, so refresh the list's unread dots.
  useEffect(() => { if (data) qc.invalidateQueries({ queryKey: ['inbox-threads'] }); }, [data?.thread.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useMutation({
    mutationFn: () => api(`/inbox/threads/${threadId}/reply`, { method: 'POST', body: { text } }),
    onSuccess: () => { setText(''); qc.invalidateQueries({ queryKey: ['inbox-thread', threadId] }); qc.invalidateQueries({ queryKey: ['inbox-threads'] }); toast.success('Reply sent'); },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading || !data) return <div className="p-5"><Skeleton className="h-72" /></div>;
  const t = data.thread;
  const dm = t.kind === 'dm';
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={onBack} aria-label="Back to conversations"><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{t.participant_name || (dm ? 'Message' : 'Comment')}</p>
          <p className="truncate text-xs text-muted-foreground">{dm ? 'Direct message' : `Comment on: ${t.post_snippet || 'a post'}`}</p>
        </div>
        {t.post_permalink && <a href={t.post_permalink} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline">Open post<ExternalLink className="size-3" /></a>}
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 scrollbar-thin">
        {data.messages.map((m) => (
          <div key={m.id} className={cn('flex', m.direction === 'out' && 'justify-end')}>
            <div className={cn('max-w-[80%] rounded-2xl px-3.5 py-2 text-sm', m.direction === 'out' ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
              <p className="whitespace-pre-wrap break-words">{m.body || <span className="italic opacity-70">No text</span>}</p>
              <p className={cn('mt-1 text-[10.5px]', m.direction === 'out' ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                {m.direction === 'out' ? (m.sent_by_name ? `${m.sent_by_name} · ` : 'You · ') : m.author_name ? `${m.author_name} · ` : ''}{fmtDateTime(m.sent_at, tz)}
              </p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      <div className="border-t p-3">
        {dm && (
          <p className={cn('mb-2 flex items-center gap-1.5 text-xs', t.can_reply ? 'text-muted-foreground' : 'font-medium text-warning')}>
            <Clock className="size-3.5" />
            {t.can_reply ? `You can reply until ${fmtDateTime(t.reply_until, tz)} (24 hours after their last message).`
              : 'The 24-hour reply window has closed. You can answer again when this person next writes.'}
          </p>
        )}
        {canReply ? (
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(); }} className="flex items-end gap-2">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} disabled={!t.can_reply}
              placeholder={dm ? 'Write a reply…' : 'Reply to this comment…'} className="min-h-[60px] flex-1"
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim() && t.can_reply) { e.preventDefault(); send.mutate(); } }} />
            <Button type="submit" variant="brand" loading={send.isPending} disabled={!text.trim() || !t.can_reply}><Send />Send</Button>
          </form>
        ) : <p className="text-xs text-muted-foreground">Your role can read the inbox. Editors and above can reply.</p>}
      </div>
    </div>
  );
}

export default function InboxPage() {
  const qc = useQueryClient();
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const { data: accounts } = useAccounts();
  const [kind, setKind] = useState('');
  const [accountId, setAccountId] = useState('');
  const [open, setOpen] = useState(null);
  const canReply = ['owner', 'admin', 'editor'].includes(workspace.role);
  const eligible = (accounts || []).filter((a) => ['facebook', 'instagram'].includes(a.platform) && !a.is_simulated);

  const { data, isLoading } = useQuery({
    queryKey: ['inbox-threads', workspace.id, kind, accountId],
    queryFn: () => api(`/inbox/threads?kind=${kind}&accountId=${accountId}`),
    refetchInterval: 10_000, // new comments and messages arrive through Meta webhooks
  });
  const sync = useMutation({
    mutationFn: () => api('/inbox/sync', { method: 'POST' }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['inbox-threads'] });
      const added = d.results.reduce((n, r) => n + r.added, 0);
      const errors = d.results.flatMap((r) => r.errors.map((e) => `${r.name}: ${e}`));
      if (errors.length) toast.warning(errors[0], { description: errors.length > 1 ? `and ${errors.length - 1} more` : undefined });
      else toast.success(added ? `${added} new ${added === 1 ? 'item' : 'items'}` : 'Inbox is up to date');
    },
    onError: (e) => toast.error(e.message),
  });

  if (accounts && !eligible.length) {
    return <EmptyState icon={MessagesSquare} title="Connect a Facebook Page or Instagram account" description="Comments and direct messages from your Facebook Pages and Instagram accounts show up here, and you reply from the same place." action={<Button asChild><Link href="/app/accounts">Open Connections</Link></Button>} />;
  }

  const threads = data?.threads || [];
  const unread = (data?.unread?.comment || 0) + (data?.unread?.dm || 0);
  return (
    <div className="min-w-0">
      <PageHeader title="Inbox" description="Comments and direct messages from your Facebook Pages and Instagram accounts. Replies are written and sent by your team; nothing is sent automatically."
        actions={<>
          {eligible.length > 1 && (
            <Select value={accountId} onChange={(e) => { setAccountId(e.target.value); setOpen(null); }} className="w-56">
              <option value="">All accounts</option>
              {eligible.map((a) => <option key={a.id} value={a.id}>{accountName(a)} · {a.platform === 'facebook' ? 'Facebook' : 'Instagram'}</option>)}
            </Select>
          )}
          {canReply && <Button variant="outline" onClick={() => sync.mutate()} loading={sync.isPending}><RefreshCw />Sync</Button>}
        </>} />

      <Card className="grid h-[calc(100vh-230px)] min-h-[480px] overflow-hidden lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={cn('flex min-h-0 flex-col border-r', open && 'max-lg:hidden')}>
          <div className="flex items-center justify-between gap-2 border-b p-3">
            <Segmented value={kind} onChange={(v) => { setKind(v); setOpen(null); }} options={KINDS} />
            {unread > 0 && <Badge tone="primary">{unread} unread</Badge>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
            {isLoading && <div className="space-y-2 p-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}
            {threads.map((t) => (
              <button key={t.id} type="button" onClick={() => setOpen(t.id)}
                className={cn('flex w-full items-start gap-3 border-b px-3 py-3 text-left transition hover:bg-muted/60', open === t.id && 'bg-accent')}>
                <span className="relative shrink-0">
                  <Avatar name={t.participant_name || '?'} className="size-10" />
                  <PlatformIcon platform={t.platform} size="sm" className="absolute -bottom-1 -right-1 size-4 rounded-full ring-2 ring-card" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn('truncate text-sm', t.unread ? 'font-bold' : 'font-medium')}>{t.participant_name || (t.kind === 'dm' ? 'Message' : 'Comment')}</span>
                    <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{relative(t.last_at)}</span>
                  </span>
                  <span className={cn('block truncate text-xs', t.unread ? 'text-foreground' : 'text-muted-foreground')}>{t.last_text || 'No text'}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {t.kind === 'dm' ? <Mail className="size-3" /> : <MessageCircle className="size-3" />}{t.kind === 'dm' ? 'Message' : 'Comment'} · {accountName(t)}
                    {t.unread ? <span className="ml-auto size-2 rounded-full bg-primary" /> : null}
                  </span>
                </span>
              </button>
            ))}
            {data && !threads.length && (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <MessagesSquare className="mx-auto mb-2 size-6" />
                <p>Nothing here yet.</p>
                <p className="mt-1">New comments and messages appear on their own. Click <b>Sync</b> to load recent ones now.</p>
              </div>
            )}
          </div>
        </div>
        <div className={cn('min-h-0', !open && 'max-lg:hidden')}>
          {open ? <Conversation threadId={open} tz={tz} canReply={canReply} onBack={() => setOpen(null)} />
            : <div className="grid h-full place-items-center p-8 text-center text-sm text-muted-foreground"><div><MessagesSquare className="mx-auto mb-2 size-6" />Choose a conversation to read and reply.</div></div>}
        </div>
      </Card>
    </div>
  );
}
