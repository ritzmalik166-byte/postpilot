'use client';

import { ThumbsUp, MessageSquare, Repeat2, Send, Globe } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { MediaView } from './bits';

/** LinkedIn feed card preview. Hashtags show in LinkedIn blue. */
export function LinkedInPreview({ account, media = [], caption }) {
  const parts = (caption || '').split(/((?:^|\s)#[\p{L}\p{M}\p{N}_]+)/u);
  const grid = media.length > 1;
  return (
    <div className="mx-auto w-full max-w-[380px] overflow-hidden rounded-xl border bg-card text-[13px] shadow-xl">
      <div className="flex items-start gap-2 p-3">
        <Avatar src={account?.avatar_url} name={account?.display_name || account?.username || 'Page'} className="size-10 rounded-md" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{account?.display_name || account?.username || 'Your Page'}</p>
          <p className="text-[11px] text-muted-foreground">{account?.account_type === 'PERSON' ? 'Your profile' : `${account?.followers_count?.toLocaleString('en-IN') ?? '–'} followers`}</p>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">Now · <Globe className="size-3" /></p>
        </div>
      </div>
      {caption ? (
        <p className="line-clamp-6 whitespace-pre-wrap break-words px-3 pb-2">
          {parts.map((p, i) => (/#/.test(p) && i % 2 ? <span key={i} className="font-semibold text-[#0A66C2]">{p}</span> : p))}
        </p>
      ) : <p className="px-3 pb-2 text-muted-foreground">Your post text</p>}
      {media.length > 0 && (
        <div className={grid ? 'grid grid-cols-2 gap-0.5' : ''}>
          {media.slice(0, grid ? 4 : 1).map((m, i) => (
            <div key={m.id} className={`relative bg-black ${grid ? 'aspect-square' : 'aspect-[4/3]'}`}>
              <MediaView item={m} className="absolute inset-0 size-full" />
              {grid && i === 3 && media.length > 4 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-lg font-semibold text-white">+{media.length - 4}</span>}
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-4 border-t text-[11px] font-medium text-muted-foreground">
        {[[ThumbsUp, 'Like'], [MessageSquare, 'Comment'], [Repeat2, 'Repost'], [Send, 'Send']].map(([I, l]) => (
          <span key={l} className="flex items-center justify-center gap-1 py-2.5"><I className="size-4" />{l}</span>
        ))}
      </div>
    </div>
  );
}
