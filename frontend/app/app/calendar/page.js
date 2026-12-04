'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, PenSquare, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inTz, zonedToUtc, addDays, fmt, fmtTime, WEEKDAY_NAMES } from '@/lib/time';
import { STATUS, cn } from '@/lib/utils';
import { Button, Segmented, PageHeader } from '@/components/ui';
import { Thumb, PostTypeIcon } from '@/components/app/bits';
import { PostDetail, usePostActions } from '@/components/app/PostDetail';

const DOT = { muted: 'bg-muted-foreground', primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', destructive: 'bg-destructive' };
const MOVABLE = ['draft', 'scheduled'];

function monthGrid(anchor) {
  const first = `${anchor.slice(0, 7)}-01`;
  const start = addDays(first, -new Date(`${first}T12:00:00Z`).getUTCDay());
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
function weekGrid(anchor) {
  const start = addDays(anchor, -new Date(`${anchor}T12:00:00Z`).getUTCDay());
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

function PostChip({ post, tz, large, onOpen }) {
  const tone = DOT[STATUS[post.status]?.tone || 'muted'];
  const at = post.published_at || post.scheduled_at;
  return (
    <div
      draggable={MOVABLE.includes(post.status)}
      onDragStart={(e) => { e.dataTransfer.setData('text/post', JSON.stringify({ id: post.id, at, status: post.status })); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={(e) => { e.stopPropagation(); onOpen(post.id); }}
      className={cn('group flex w-full cursor-pointer items-center gap-1.5 rounded-md border bg-card text-left text-[11px] shadow-sm transition hover:border-primary/50 hover:shadow',
        MOVABLE.includes(post.status) && 'cursor-grab active:cursor-grabbing', large ? 'p-1.5' : 'px-1.5 py-1')}
    >
      {large && <Thumb media={post.media} className="size-10" />}
      <span className={cn('size-1.5 shrink-0 rounded-full', tone)} />
      <span className="shrink-0 font-medium tabular-nums">{fmtTime(at, tz)}</span>
      <PostTypeIcon type={post.post_type} className="size-3 shrink-0 text-muted-foreground" />
      <span className="truncate text-muted-foreground">{post.title || post.caption || 'No caption'}</span>
    </div>
  );
}

export default function CalendarPage() {
  const { workspace } = useSession();
  const tz = workspace.timezone;
  const today = inTz(new Date(), tz).dateStr;
  const [view, setView] = useState('month');
  const [anchor, setAnchor] = useState(today);
  const [openId, setOpenId] = useState(null);
  const [over, setOver] = useState(null);
  const { reschedule } = usePostActions();

  const days = view === 'month' ? monthGrid(anchor) : weekGrid(anchor);
  const from = zonedToUtc(days[0], '00:00', tz).toISOString();
  const to = zonedToUtc(addDays(days[days.length - 1], 1), '00:00', tz).toISOString();

  const { data } = useQuery({
    queryKey: ['posts', workspace.id, 'calendar', from, to],
    queryFn: () => api(`/posts?from=${from}&to=${to}&limit=500`),
    refetchInterval: 20_000,
  });

  const byDay = useMemo(() => {
    const map = {};
    for (const p of data?.posts || []) {
      const at = p.published_at || p.scheduled_at;
      if (!at) continue;
      (map[inTz(at, tz).dateStr] ||= []).push(p);
    }
    Object.values(map).forEach((list) => list.sort((a, b) => new Date(a.published_at || a.scheduled_at) - new Date(b.published_at || b.scheduled_at)));
    return map;
  }, [data, tz]);

  function onDrop(e, day) {
    e.preventDefault();
    setOver(null);
    const raw = e.dataTransfer.getData('text/post');
    if (!raw) return;
    const { id, at, status } = JSON.parse(raw);
    const { timeStr, dateStr } = inTz(at, tz);
    if (dateStr === day) return;
    const next = zonedToUtc(day, timeStr, tz);
    if (status === 'scheduled' && next < new Date()) return toast.error('Scheduled posts can only move to a future time.');
    reschedule.mutate({ id, scheduledAt: next.toISOString() });
  }

  const step = (n) => setAnchor((a) => (view === 'month'
    ? (() => { const d = new Date(`${a.slice(0, 7)}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); })()
    : addDays(a, 7 * n)));
  const title = view === 'month'
    ? fmt(zonedToUtc(`${anchor.slice(0, 7)}-15`, '12:00', tz), tz, { month: 'long', year: 'numeric' })
    : `${fmt(zonedToUtc(days[0], '12:00', tz), tz, { day: 'numeric', month: 'short' })} – ${fmt(zonedToUtc(days[6], '12:00', tz), tz, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <div>
      <PageHeader title="Calendar" description="Drag a draft or scheduled post to another day to move it. The time stays the same."
        actions={<Button asChild variant="brand"><Link href="/app/compose"><PenSquare />Create post</Link></Button>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft /></Button>
          <Button variant="outline" size="icon" onClick={() => step(1)} aria-label="Next"><ChevronRight /></Button>
        </div>
        <Button variant="outline" size="sm" onClick={() => setAnchor(today)}>Today</Button>
        <h2 className="ml-2 text-lg font-semibold">{title}</h2>
        <Segmented className="ml-auto" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]} />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground">
          {WEEKDAY_NAMES.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className={cn('grid grid-cols-7', view === 'month' ? 'auto-rows-[minmax(118px,1fr)]' : 'min-h-[520px]')}>
          {days.map((day) => {
            const posts = byDay[day] || [];
            const outside = view === 'month' && day.slice(0, 7) !== anchor.slice(0, 7);
            const past = day < today;
            const limit = view === 'month' ? 3 : 50;
            return (
              <div key={day}
                onDragOver={(e) => { e.preventDefault(); setOver(day); }} onDragLeave={() => setOver(null)} onDrop={(e) => onDrop(e, day)}
                className={cn('group relative space-y-1 border-b border-r p-1.5 transition-colors [&:nth-child(7n)]:border-r-0', outside && 'bg-muted/30', over === day && 'bg-primary/10 ring-2 ring-inset ring-primary/40')}>
                <div className="flex items-center justify-between">
                  <span className={cn('grid size-6 place-items-center rounded-full text-xs', day === today ? 'bg-primary font-semibold text-primary-foreground' : outside ? 'text-muted-foreground/60' : 'text-muted-foreground')}>
                    {Number(day.slice(8))}
                  </span>
                  {!past && (
                    <Link href={`/app/compose?date=${day}`} className="rounded p-0.5 text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground group-hover:opacity-100" aria-label="Add post">
                      <Plus className="size-3.5" />
                    </Link>
                  )}
                </div>
                {posts.slice(0, limit).map((p) => <PostChip key={p.id} post={p} tz={tz} large={view === 'week'} onOpen={setOpenId} />)}
                {posts.length > limit && <button type="button" onClick={() => { setAnchor(day); setView('week'); }} className="w-full text-left text-[11px] font-medium text-primary">+{posts.length - limit} more</button>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        {['draft', 'scheduled', 'published', 'failed'].map((s) => <span key={s} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', DOT[STATUS[s].tone])} />{STATUS[s].label}</span>)}
      </div>

      <PostDetail postId={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </div>
  );
}
