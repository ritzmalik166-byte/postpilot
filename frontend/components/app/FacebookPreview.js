'use client';

import { ThumbsUp, MessageCircle, Share2, Globe } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { MediaView } from './bits';
import { useMediaRatio } from './useMediaRatio';

/** Facebook Page post preview. */
export function FacebookPreview({ account, media = [], caption }) {
  const grid = media.length > 1;
  // A single photo keeps its own shape, as on Facebook (between 4:5 and 1.91:1).
  const ratio = useMediaRatio(media[0]);
  return (
    <div className="mx-auto w-full max-w-[380px] overflow-hidden rounded-xl border bg-card text-[13px] text-card-foreground shadow-xl">
      <div className="flex items-center gap-2 p-3">
        <Avatar src={account?.avatar_url} name={account?.display_name || account?.username || 'Page'} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{account?.display_name || account?.username || 'Your Page'}</p>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">Just now · <Globe className="size-3" /></p>
        </div>
      </div>
      {caption ? <p className="line-clamp-6 whitespace-pre-wrap break-words px-3 pb-2">{caption}</p>
        : !media.length && <p className="px-3 pb-2 text-muted-foreground">Your post text</p>}
      {media.length > 0 && (
        <div className={grid ? 'grid grid-cols-2 gap-0.5' : ''}>
          {media.slice(0, grid ? 4 : 1).map((m, i) => (
            <div key={m.id} className={`relative bg-black ${grid ? 'aspect-square' : ''}`} style={grid ? undefined : { aspectRatio: ratio }}>
              <MediaView item={m} className="absolute inset-0 size-full" />
              {grid && i === 3 && media.length > 4 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-lg font-semibold text-white">+{media.length - 4}</span>}
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 border-t text-[11px] font-medium text-muted-foreground">
        {[[ThumbsUp, 'Like'], [MessageCircle, 'Comment'], [Share2, 'Share']].map(([I, l]) => (
          <span key={l} className="flex items-center justify-center gap-1 py-2.5"><I className="size-4" />{l}</span>
        ))}
      </div>
    </div>
  );
}
