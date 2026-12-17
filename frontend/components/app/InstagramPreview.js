'use client';

import { useState } from 'react';
import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal, ChevronLeft, ChevronRight, Music2, Image as ImageIcon } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { cn } from '@/lib/utils';
import { useMediaRatio } from './useMediaRatio';

function Media({ item, className }) {
  if (!item) return <div className={cn('grid place-items-center bg-muted text-muted-foreground', className)}><ImageIcon className="size-8" /></div>;
  return item.kind === 'video'
    ? <video src={item.url} className={cn('object-cover', className)} muted loop autoPlay playsInline />
    : <img src={item.url} alt="" className={cn('object-cover', className)} />;
}

function Caption({ username, text }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 120;
  const shown = open || !long ? text : `${text.slice(0, 120)}…`;
  return (
    <p className="whitespace-pre-wrap break-words text-[13px] leading-snug">
      <span className="font-semibold">{username} </span>
      {shown.split(/(\s+)/).map((w, i) => (/^[#@][\p{L}\p{N}_.]+/u.test(w) ? <span key={i} className="text-[#00376b] dark:text-sky-300">{w}</span> : w))}
      {long && !open && <button type="button" onClick={() => setOpen(true)} className="ml-1 text-muted-foreground">more</button>}
    </p>
  );
}

/** Phone-style preview of how the post will look on Instagram. */
export function InstagramPreview({ account, postType, media = [], caption, firstComment }) {
  const [idx, setIdx] = useState(0);
  const username = account?.username || 'your.brand';
  const i = Math.min(idx, Math.max(media.length - 1, 0));
  // Instagram shows the feed post in the first photo's shape (4:5 to 1.91:1); later carousel slides follow it.
  const feedRatio = useMediaRatio(media[0]);

  if (postType === 'reel' || postType === 'story') {
    return (
      <div className="mx-auto w-full max-w-[290px] overflow-hidden rounded-[2rem] border-[6px] border-neutral-900 bg-black shadow-2xl dark:border-neutral-700">
        <div className="relative aspect-[9/16] text-white">
          <Media item={media[0]} className="absolute inset-0 size-full bg-neutral-900 text-neutral-500" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60" />
          {postType === 'story' ? (
            <div className="absolute inset-x-3 top-3">
              <div className="h-0.5 rounded bg-white/40"><div className="h-full w-1/3 rounded bg-white" /></div>
              <div className="mt-2 flex min-w-0 items-center gap-2 text-xs font-semibold"><Avatar src={account?.avatar_url} name={username} className="size-7" /><span className="truncate">{username}</span><span className="shrink-0 font-normal opacity-70">now</span></div>
            </div>
          ) : (
            <>
              <div className="absolute right-2 bottom-20 flex flex-col items-center gap-4 [&_svg]:size-6">
                <Heart /><MessageCircle /><Send /><MoreHorizontal />
              </div>
              <div className="absolute inset-x-3 bottom-3 space-y-2 pr-10 text-xs">
                <div className="flex min-w-0 items-center gap-2 font-semibold"><Avatar src={account?.avatar_url} name={username} className="size-7" /><span className="truncate">{username}</span><span className="shrink-0 rounded border border-white/60 px-1.5 py-0.5 text-[10px]">Follow</span></div>
                <p className="line-clamp-2 break-words opacity-95">{caption}</p>
                <div className="flex items-center gap-1 opacity-80"><Music2 className="size-3" />Original audio</div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xl">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="shrink-0 rounded-full bg-ig-gradient p-[2px]"><Avatar src={account?.avatar_url} name={username} className="size-7 border-2 border-card" /></span>
        <span className="min-w-0 truncate text-[13px] font-semibold">{username}</span>
        <MoreHorizontal className="ml-auto size-4 shrink-0" />
      </div>
      <div className="relative bg-muted" style={{ aspectRatio: feedRatio }}>
        <Media item={media[i]} className="absolute inset-0 size-full" />
        {media.length > 1 && (
          <>
            <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">{i + 1}/{media.length}</span>
            {i > 0 && <button type="button" onClick={() => setIdx(i - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1 shadow"><ChevronLeft className="size-4 text-black" /></button>}
            {i < media.length - 1 && <button type="button" onClick={() => setIdx(i + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1 shadow"><ChevronRight className="size-4 text-black" /></button>}
          </>
        )}
      </div>
      <div className="space-y-1.5 px-3 py-2.5">
        <div className="flex items-center gap-3.5 [&_svg]:size-[22px]">
          <Heart /><MessageCircle /><Send />
          {media.length > 1 && (
            <div className="mx-auto flex gap-1">{media.map((_, k) => <span key={k} className={cn('size-1.5 rounded-full', k === i ? 'bg-sky-500' : 'bg-muted-foreground/30')} />)}</div>
          )}
          <Bookmark className="ml-auto" />
        </div>
        <p className="text-[13px] font-semibold">1,024 likes</p>
        <Caption username={username} text={caption} />
        {firstComment && <p className="break-words text-[13px] text-muted-foreground"><span className="font-semibold text-foreground">{username} </span>{firstComment.slice(0, 80)}{firstComment.length > 80 ? '…' : ''}</p>}
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Just now</p>
      </div>
    </div>
  );
}
