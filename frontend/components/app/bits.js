'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Timer, Film, Images, Image as ImageIcon, CircleDashed, Play, Youtube, HardDrive, Sparkles } from 'lucide-react';
import { Badge, Tip } from '@/components/ui';
import { PlatformIcon } from '@/components/brand';
import { STATUS, SOURCES, cn } from '@/lib/utils';
import { countdown, fmtDateTime } from '@/lib/time';

// One shared 1-second clock for every countdown on the page.
let now = Date.now();
const listeners = new Set();
let timer = null;
function subscribe(cb) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => { now = Date.now(); listeners.forEach((l) => l()); }, 1000);
  return () => { listeners.delete(cb); if (!listeners.size) { clearInterval(timer); timer = null; } };
}
export const useNow = () => useSyncExternalStore(subscribe, () => now, () => now);

/** Live "Publishes in 2h 14m 05s" timer. */
export function Countdown({ at, status, className }) {
  const t = useNow();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !at) return null;
  const left = countdown(new Date(at).getTime() - t);
  if (status === 'publishing' || (status === 'scheduled' && !left)) {
    return <span className={cn('inline-flex items-center gap-1 text-xs font-medium text-warning', className)}><CircleDashed className="size-3.5 animate-spin" />Publishing…</span>;
  }
  if (status !== 'scheduled') return null;
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums text-primary', className)}>
      <Timer className="size-3.5" />{left}
    </span>
  );
}

export function StatusBadge({ status, className }) {
  const s = STATUS[status] || { label: status, tone: 'muted' };
  return <Badge tone={s.tone} className={className}>{status === 'publishing' && <CircleDashed className="animate-spin" />}{s.label}</Badge>;
}

const TYPE_ICON = { feed: ImageIcon, carousel: Images, reel: Film, story: CircleDashed, video: Youtube };
export function PostTypeIcon({ type, className }) {
  const Icon = TYPE_ICON[type] || ImageIcon;
  return <Icon className={className} />;
}

/**
 * One media item. Library files play inline; Google Drive videos are not copied here,
 * so they show Drive's thumbnail (or a placeholder when Drive won't serve it).
 */
export function MediaView({ item, className, controls = false, autoPlay = false }) {
  const [broken, setBroken] = useState(false);
  if (!item) return <div className={cn('grid place-items-center bg-muted text-muted-foreground', className)}><ImageIcon className="size-5" /></div>;
  if (item.source === 'drive') {
    return item.thumbnail_url && !broken
      ? <img src={item.thumbnail_url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={cn('object-cover', className)} />
      : (
        <div className={cn('grid place-items-center bg-gradient-to-br from-slate-700 to-slate-900 text-white/80', className)}>
          <span className="flex flex-col items-center gap-1 text-[10px] font-medium"><HardDrive className="size-5" />Drive video</span>
        </div>
      );
  }
  return item.kind === 'video'
    ? <video src={controls || autoPlay ? item.url : `${item.url}#t=0.5`} muted playsInline preload="metadata" controls={controls} autoPlay={autoPlay} loop={autoPlay} className={cn('object-cover', className)} />
    : <img src={item.url} alt="" loading="lazy" className={cn('object-cover', className)} />;
}

/** First media item of a post, square. */
export function Thumb({ media, url, kind, type, className }) {
  const item = media?.[0] || (url ? { url, kind } : null);
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-lg bg-muted', className)}>
      <MediaView item={item} className="size-full" />
      {type && type !== 'feed' && (
        <span className="absolute right-1 top-1 rounded bg-black/55 p-0.5 text-white"><PostTypeIcon type={type} className="size-3" /></span>
      )}
      {item?.kind === 'video' && !type && <Play className="absolute inset-0 m-auto size-5 fill-white text-white drop-shadow" />}
    </div>
  );
}

export function AccountChips({ targets = [], max = 3 }) {
  return (
    <div className="flex -space-x-1.5">
      {targets.slice(0, max).map((t) => (
        <Tip key={t.id} content={`@${t.username} · ${STATUS[t.status]?.label || t.status}${t.last_error ? ` · ${t.last_error}` : ''}`}>
          <span className="relative">
            {t.avatar_url
              ? <img src={t.avatar_url} alt="" className="size-6 rounded-full border-2 border-card object-cover" />
              : <PlatformIcon platform={t.platform} size="sm" className="size-6 rounded-full border-2 border-card" />}
            {t.status === 'failed' && <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-destructive" />}
          </span>
        </Tip>
      ))}
      {targets.length > max && <span className="grid size-6 place-items-center rounded-full border-2 border-card bg-muted text-[10px]">+{targets.length - max}</span>}
    </div>
  );
}

export function WhenLabel({ post, tz }) {
  const date = post.published_at || post.scheduled_at;
  if (!date) return <span className="text-xs text-muted-foreground">No date</span>;
  return <span className="text-xs text-muted-foreground">{post.published_at ? 'Published ' : post.status === 'draft' ? 'Planned ' : ''}{fmtDateTime(date, tz)}</span>;
}

/** Where a post came from, when it wasn't made in the app. */
export function SourceBadge({ source }) {
  const s = SOURCES[source];
  if (!s) return null;
  return <Badge tone="outline">{source === 'chatgpt' ? <Sparkles /> : <HardDrive />}{s.label}</Badge>;
}
