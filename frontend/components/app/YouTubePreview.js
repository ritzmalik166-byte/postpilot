'use client';

import { ThumbsUp, ThumbsDown, Share2, Lock, Globe, Link2, CalendarClock } from 'lucide-react';
import { Avatar, Badge } from '@/components/ui';
import { MediaView } from './bits';
import { fmtDateTime } from '@/lib/time';

const PRIVACY = { public: { icon: Globe, label: 'Public' }, unlisted: { icon: Link2, label: 'Unlisted' }, private: { icon: Lock, label: 'Private' } };

/** Desktop-style preview of the YouTube watch page. */
export function YouTubePreview({ account, media = [], title, caption, options, scheduledAt, tz }) {
  const p = PRIVACY[options?.privacy || 'public'];
  return (
    <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xl">
      <div className="relative aspect-video bg-black">
        <MediaView item={media[0]} className="absolute inset-0 size-full" />
        {media[0]?.duration_ms ? (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
            {Math.floor(media[0].duration_ms / 60000)}:{String(Math.floor(media[0].duration_ms / 1000) % 60).padStart(2, '0')}
          </span>
        ) : null}
      </div>
      <div className="space-y-3 p-3">
        <p className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{title || <span className="text-muted-foreground">Video title</span>}</p>
        <div className="flex items-center gap-2">
          <Avatar src={account?.avatar_url} name={account?.username || 'Channel'} className="size-8" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{account?.display_name || account?.username || 'Your channel'}</p>
            <p className="text-[11px] text-muted-foreground">{account?.followers_count?.toLocaleString('en-IN') ?? '–'} subscribers</p>
          </div>
          <span className="shrink-0 rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background">Subscribe</span>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="flex items-center gap-2 rounded-full bg-muted px-3 py-1.5"><ThumbsUp className="size-3.5" /> | <ThumbsDown className="size-3.5" /></span>
          <span className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5"><Share2 className="size-3.5" />Share</span>
        </div>
        <div className="rounded-xl bg-muted p-2.5 text-[12px]">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge tone="outline"><p.icon />{p.label}</Badge>
            {scheduledAt && <span className="flex items-center gap-1 text-muted-foreground"><CalendarClock className="size-3" />Premieres {fmtDateTime(scheduledAt, tz)}</span>}
          </div>
          <p className="line-clamp-4 whitespace-pre-wrap break-words">{caption || <span className="text-muted-foreground">Description</span>}</p>
          {options?.tags?.length > 0 && <p className="mt-1 break-words text-sky-600 dark:text-sky-400">{options.tags.slice(0, 5).map((t) => `#${t}`).join(' ')}</p>}
        </div>
      </div>
    </div>
  );
}
