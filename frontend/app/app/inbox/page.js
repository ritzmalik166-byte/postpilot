'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveConnected } from '@/lib/realtime';
import { toast } from 'sonner';
import { AlertCircle, MessagesSquare, MessageCircle, Mail, RefreshCw, Send, ExternalLink, Clock, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession, useAccounts } from '@/lib/session';
import { fmt, fmtDateTime, fmtTime, relative } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Avatar, Badge, Button, Card, EmptyState, PageHeader, Segmented, Select, Skeleton } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';

const KINDS = [
  { value: '', label: 'All', icon: <MessagesSquare /> },
  { value: 'comment', label: 'Comments', icon: <MessageCircle /> },
  { value: 'dm', label: 'Messages', icon: <Mail /> },
];
const accountName = (a) => (a.platform === 'instagram' ? `@${a.username}` : a.display_name || a.username);

/** Profile photo with an initials fallback, also when a Meta photo link has expired. */
function PersonAvatar({ src, name, platform, className, badge = true }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar src={!broken && src ? src : undefined} name={name || '?'} className={className} />
      {!broken && src && <img src={src} alt="" className="hidden" onError={() => setBroken(true)} />}
      {badge && platform && <PlatformIcon platform={platform} size="sm" className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full ring-2 ring-card" />}
    </span>
  );
}

const dayKey = (d, tz) => fmt(d, tz, { year: 'numeric', month: 'short', day: 'numeric' });
function dayLabel(d, tz) {
  const k = dayKey(d, tz);
  if (k === dayKey(new Date(), tz)) return 'Today';
  if (k === dayKey(new Date(Date.now() - 864e5), tz)) return 'Yesterday';
  return fmt(d, tz, { weekday: 'short', day: 'numeric', month: 'short' });
}

function Conversation({ threadId, tz, canReply, onBack }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const end = useRef(null);
  const box = useRef(null);
  const live = useLiveConnected();
  // Live socket pushes changes; polling is only the fallback while it is disconnected.
  const { data, isLoading } = useQuery({ queryKey: ['inbox-thread', threadId], queryFn: () => api(`/inbox/threads/${threadId}`), refetchInterval: live ? false : 15_000 });
  useEffect(() => { setText(''); }, [threadId]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.messages.length, threadId]);
  // Opening a conversation marks it read, so refresh the list's unread dots.
  useEffect(() => { if (data) qc.invalidateQueries({ queryKey: ['inbox-threads'] }); }, [data?.thread.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Composer grows with its text, up to a few lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const send = useMutation({
    mutationFn: () => api(`/inbox/threads/${threadId}/reply`, { method: 'POST', body: { text } }),
    onSuccess: () => { setText(''); qc.invalidateQueries({ queryKey: ['inbox-thread', threadId] }); qc.invalidateQueries({ queryKey: ['inbox-threads'] }); toast.success('Reply sent'); },
    onError: (e) => toast.error(e.message),
  });
  // A refused reply stays on screen (not only in a toast) until the next try or another conversation.
  const sendReset = send.reset;
  useEffect(() => { sendReset(); }, [threadId, sendReset]);

  const hide = useMutation({
    mutationFn: (hidden) => api(`/inbox/threads/${threadId}/hide`, { method: 'POST', body: { hidden } }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['inbox-thread', threadId] }); qc.invalidateQueries({ queryKey: ['inbox-threads'] });
      toast.success(d.hidden ? 'Comment hidden. Only its author and their friends can still see it.' : 'Comment is visible again');
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading || !data) return <div className="space-y-3 p-5"><Skeleton className="h-12" /><Skeleton className="h-60" /></div>;
  const t = data.thread;
  const dm = t.kind === 'dm';
  const canSend = canReply && t.can_reply && text.trim() && !send.isPending;
  const submit = () => { if (canSend) send.mutate(); };

  // Group consecutive messages by the same author, with a date line between days.
  const rows = [];
  data.messages.forEach((m, i) => {
    const prev = data.messages[i - 1];
    const next = data.messages[i + 1];
    const day = dayKey(m.sent_at, tz);
    if (!prev || dayKey(prev.sent_at, tz) !== day) rows.push({ type: 'day', key: `d${m.id}`, label: dayLabel(m.sent_at, tz) });
    const same = (a) => a && a.direction === m.direction && a.author_name === m.author_name && dayKey(a.sent_at, tz) === day;
    rows.push({ type: 'msg', key: m.id, m, first: !same(prev), last: !same(next) });
  });
  const inAvatar = (m) => m.author_avatar || (m.author_name === t.participant_name ? t.participant_avatar : null);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b bg-card px-3 py-2.5 sm:px-4">
        <Button variant="ghost" size="icon" className="-ml-1 shrink-0 lg:hidden" onClick={onBack} aria-label="Back to conversations"><ArrowLeft /></Button>
        <PersonAvatar src={t.participant_avatar} name={t.participant_name} platform={t.platform} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold leading-tight">
            <span className="truncate">{t.participant_name || (dm ? 'Message' : 'Comment')}</span>
            {t.is_hidden && <Badge tone="muted" className="shrink-0">Hidden</Badge>}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            {dm ? <Mail className="size-3 shrink-0" /> : <MessageCircle className="size-3 shrink-0" />}
            <span className="truncate">{dm ? 'Direct message' : 'Comment'}{t.account_name ? ` · ${t.account_name}` : ''}</span>
          </p>
        </div>
        {!dm && canReply && (
          <Button variant="outline" size="sm" className="shrink-0 max-sm:px-2.5" loading={hide.isPending} onClick={() => hide.mutate(!t.is_hidden)} aria-label={t.is_hidden ? 'Unhide comment' : 'Hide comment'}>
            {t.is_hidden ? <Eye /> : <EyeOff />}<span className="max-sm:hidden">{t.is_hidden ? 'Unhide' : 'Hide'}</span>
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-muted/30 px-3 py-4 scrollbar-thin sm:px-5">
        {!dm && (
          <div className="mx-auto mb-4 max-w-xl rounded-xl border bg-card p-3 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Commented on your post</p>
            <p className="mt-1 line-clamp-3 text-sm">{t.post_snippet || 'A post'}</p>
            {t.post_permalink && (
              <a href={t.post_permalink} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                Open post<ExternalLink className="size-3" />
              </a>
            )}
          </div>
        )}
        {rows.map((r) => r.type === 'day' ? (
          <div key={r.key} className="my-3 flex items-center gap-3 text-[11px] font-medium text-muted-foreground">
            <span className="h-px flex-1 bg-border" />{r.label}<span className="h-px flex-1 bg-border" />
          </div>
        ) : (() => {
          const { m, first, last } = r;
          const out = m.direction === 'out';
          return (
            <div key={r.key} className={cn('flex items-end gap-2', out ? 'justify-end' : 'justify-start', first ? 'mt-3' : 'mt-0.5')}>
              {!out && (
                <span className="w-8 shrink-0">
                  {last && <PersonAvatar src={inAvatar(m)} name={m.author_name || t.participant_name} className="size-8" badge={false} />}
                </span>
              )}
              <div className={cn('flex min-w-0 max-w-[82%] flex-col sm:max-w-[70%]', out ? 'items-end' : 'items-start')}>
                {first && !out && m.author_name && m.author_name !== t.participant_name && (
                  <span className="mb-1 px-1 text-[11px] font-medium text-muted-foreground">{m.author_name}</span>
                )}
                <div className={cn('rounded-2xl px-3.5 py-2 text-sm shadow-sm',
                  out ? 'bg-primary text-primary-foreground' : 'border bg-card',
                  out ? (last ? 'rounded-br-md' : '') : (last ? 'rounded-bl-md' : ''))}>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body || <span className="italic opacity-70">No text</span>}</p>
                </div>
                {last && (
                  <span className="mt-1 px-1 text-[10.5px] text-muted-foreground">
                    {out ? `${m.sent_by_name || 'You'} · ` : ''}{fmtTime(m.sent_at, tz)}
                  </span>
                )}
              </div>
              {out && (
                <span className="w-8 shrink-0">
                  {last && <PersonAvatar src={t.account_avatar} name={t.account_name || 'You'} className="size-8" badge={false} />}
                </span>
              )}
            </div>
          );
        })())}
        <div ref={end} />
      </div>

      <div className="border-t bg-card p-3">
        {dm && (
          <p className={cn('mb-2 flex items-start gap-1.5 text-xs', t.can_reply ? 'text-muted-foreground' : 'font-medium text-warning')}>
            <Clock className="mt-0.5 size-3.5 shrink-0" />
            {t.can_reply ? `You can reply until ${fmtDateTime(t.reply_until, tz)} (24 hours after their last message).`
              : 'The 24-hour reply window has closed. You can answer again when this person next writes.'}
          </p>
        )}
        {canReply ? (
          <form onSubmit={(e) => { e.preventDefault(); submit(); }}
            className={cn('flex items-end gap-2 rounded-2xl border bg-background p-1.5 pl-3 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20', !t.can_reply && 'opacity-60')}>
            <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} disabled={!t.can_reply}
              placeholder={dm ? 'Write a reply…' : `Reply to ${t.participant_name || 'this comment'}…`}
              aria-label="Reply"
              className="max-h-40 min-h-[36px] min-w-0 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
            <Button type="submit" variant="brand" size="icon" className="size-9 shrink-0 rounded-full" loading={send.isPending} disabled={!canSend} aria-label="Send reply"><Send /></Button>
          </form>
        ) : <p className="text-xs text-muted-foreground">Your role can read the inbox. Editors and above can reply.</p>}
        {send.isError && (
          <div role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertCircle className="mt-px size-3.5 shrink-0" />
            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words"><span className="font-semibold">Reply not sent. </span>{send.error?.message}</p>
            <button type="button" onClick={sendReset} className="shrink-0 font-medium underline-offset-2 hover:underline">Dismiss</button>
          </div>
        )}
        {canReply && t.can_reply && (
          <p className="mt-1.5 flex justify-between px-1 text-[10.5px] text-muted-foreground">
            <span className="max-sm:hidden">Enter to send · Shift + Enter for a new line</span>
            <span className={cn(text.length > 900 && 'text-warning')}>{text.length}/1000</span>
          </p>
        )}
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
  const live = useLiveConnected();
  const eligible = (accounts || []).filter((a) => ['facebook', 'instagram'].includes(a.platform) && !a.is_simulated);

  const { data, isLoading } = useQuery({
    queryKey: ['inbox-threads', workspace.id, kind, accountId],
    queryFn: () => api(`/inbox/threads?kind=${kind}&accountId=${accountId}`),
    refetchInterval: live ? false : 15_000, // pushed live over the socket; poll only while it is down
  });
  const sync = useMutation({
    mutationFn: () => api('/inbox/sync', { method: 'POST' }),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['inbox-threads'] });
      const added = d.results.reduce((n, r) => n + r.added, 0);
      const errors = d.results.flatMap((r) => r.errors.map((e) => `${r.name}: ${e}`));
      if (errors.length) toast.warning(errors[0], { description: errors.length > 1 ? `and ${errors.length - 1} more` : undefined });
      else {
        const removed = d.results.reduce((n, r) => n + (r.removed || 0), 0);
        const parts = [added && `${added} new`, removed && `${removed} removed (deleted on the platform)`].filter(Boolean);
        toast.success(parts.length ? parts.join(', ') : 'Inbox is up to date');
      }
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
      {/* On phones an open conversation takes the whole screen, so the reply box stays in view. */}
      <div className={cn(open && 'max-lg:hidden')}>
      <PageHeader title="Inbox" description={<span className="max-sm:hidden">Comments and direct messages from your Facebook Pages and Instagram accounts. Replies are written and sent by your team; nothing is sent automatically.</span>}
        actions={<>
          {eligible.length > 1 && (
            <Select value={accountId} onChange={(e) => { setAccountId(e.target.value); setOpen(null); }} className="min-w-0 max-sm:flex-1 sm:w-56">
              <option value="">All accounts</option>
              {eligible.map((a) => <option key={a.id} value={a.id}>{accountName(a)} · {a.platform === 'facebook' ? 'Facebook' : 'Instagram'}</option>)}
            </Select>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={live ? 'New comments and messages appear on their own' : 'Reconnecting… refreshing every 15 seconds meanwhile'}>
            <span className={live ? 'size-2 rounded-full bg-emerald-500' : 'size-2 rounded-full bg-amber-500'} />
            {live ? 'Live' : 'Reconnecting'}
          </span>
          {canReply && <Button variant="outline" onClick={() => sync.mutate()} loading={sync.isPending}><RefreshCw />Sync</Button>}
        </>} />
      </div>

      <Card className={cn('grid h-[calc(100dvh-230px-var(--tabbar-h,0px))] min-h-[460px] max-sm:h-[calc(100dvh-190px-var(--tabbar-h,0px))] grid-cols-1 grid-rows-1 overflow-hidden lg:min-h-[480px] lg:grid-cols-[370px_minmax(0,1fr)]', open && 'max-lg:h-[calc(100dvh-var(--header-h,3.5rem)-var(--tabbar-h,0px)-3rem)] max-lg:min-h-[360px]')}>
        <div className={cn('flex min-h-0 min-w-0 flex-col lg:border-r', open && 'max-lg:hidden')}>
          <div className="flex items-center justify-between gap-2 border-b p-3">
            <Segmented value={kind} onChange={(v) => { setKind(v); setOpen(null); }} options={KINDS} className="min-w-0" />
            {unread > 0 && <Badge tone="primary" className="shrink-0">{unread} unread</Badge>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
            {isLoading && <div className="space-y-2 p-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}
            {threads.map((t) => (
              <button key={t.id} type="button" onClick={() => setOpen(t.id)}
                className={cn('relative flex w-full items-center gap-3 border-b px-3 py-3 text-left transition hover:bg-muted/60',
                  open === t.id && 'bg-accent before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary')}>
                <PersonAvatar src={t.participant_avatar} name={t.participant_name} platform={t.platform} className="size-11" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className={cn('truncate text-sm', t.unread ? 'font-bold' : 'font-semibold')}>{t.participant_name || (t.kind === 'dm' ? 'Message' : 'Comment')}</span>
                    <span className={cn('ml-auto shrink-0 text-[11px]', t.unread ? 'font-semibold text-primary' : 'text-muted-foreground')}>{relative(t.last_at)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={cn('min-w-0 flex-1 truncate text-[13px]', t.unread ? 'font-medium text-foreground' : 'text-muted-foreground')}>{t.last_text || 'No text'}</span>
                    {t.unread ? <span className="size-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-1.5 py-0.5', t.kind === 'dm' ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300')}>
                      {t.kind === 'dm' ? <Mail className="size-3" /> : <MessageCircle className="size-3" />}{t.kind === 'dm' ? 'Message' : 'Comment'}
                    </span>
                    <span className="min-w-0 truncate">{accountName(t)}</span>
                    {t.is_hidden ? <span className="shrink-0">· Hidden</span> : null}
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
        <div className={cn('min-h-0 min-w-0', !open && 'max-lg:hidden')}>
          {open ? <Conversation threadId={open} tz={tz} canReply={canReply} onBack={() => setOpen(null)} />
            : <div className="grid h-full place-items-center bg-muted/30 p-8 text-center text-sm text-muted-foreground"><div><span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-accent text-primary"><MessagesSquare className="size-6" /></span><p className="font-medium text-foreground">Your conversations</p><p className="mt-1">Choose a comment or message to read and reply.</p></div></div>}
        </div>
      </Card>
    </div>
  );
}
