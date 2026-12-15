'use client';

import { useState } from 'react';
import { ThumbsUp, MessageSquareText, Repeat2, Send, Globe2, MoreHorizontal, X, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { MediaView } from './bits';

// LinkedIn's own colours, so the preview reads like the real feed in both themes.
const INK = 'text-[rgba(0,0,0,0.9)] dark:text-[rgba(255,255,255,0.9)]';
const SOFT = 'text-[rgba(0,0,0,0.6)] dark:text-[rgba(255,255,255,0.6)]';
const BLUE = 'text-[#0a66c2] dark:text-[#71b7fb]';

/** Hashtags, @mentions and links in LinkedIn blue. */
function RichText({ text }) {
  return text.split(/(#[\p{L}\p{M}\p{N}_]+|@[\p{L}\p{N}_.-]+|https?:\/\/\S+)/gu).map((part, i) => (
    i % 2 ? <span key={i} className={`font-semibold ${BLUE}`}>{part}</span> : part
  ));
}

/** LinkedIn's photo layouts: 1 full width, 2 side by side, 3 and 4 with one large on top, 5+ as 2 over 3 with "+N". */
function MediaGrid({ media }) {
  const n = media.length;
  if (!n) return null;
  if (n === 1) {
    const m = media[0];
    // Natural shape, within the range LinkedIn shows without cropping (1.91:1 wide to 4:5 tall)
    const ratio = m.kind === 'video' ? 16 / 9 : Math.min(Math.max(m.width && m.height ? m.width / m.height : 1, 0.8), 1.91);
    return <div className="relative w-full bg-black" style={{ aspectRatio: ratio }}><MediaView item={m} className="absolute inset-0 size-full" /></div>;
  }
  const shown = media.slice(0, 5);
  const top = n === 2 ? 2 : n >= 5 ? 2 : 1;
  const Cell = ({ m, last, className }) => (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      <MediaView item={m} className="absolute inset-0 size-full" />
      {last && n > 5 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-semibold text-white">+{n - 5}</span>}
    </div>
  );
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex gap-0.5">{shown.slice(0, top).map((m) => <Cell key={m.id} m={m} className={top === 1 ? 'aspect-[16/10] w-full' : 'aspect-square flex-1'} />)}</div>
      {shown.length > top && (
        <div className="flex gap-0.5">{shown.slice(top).map((m, i, rest) => <Cell key={m.id} m={m} last={i === rest.length - 1} className="aspect-square flex-1" />)}</div>
      )}
    </div>
  );
}

/** LinkedIn's document viewer: title bar, one slide at a time in the shape of the first image, arrows and a page count. */
function DocumentCarousel({ media, title }) {
  const [at, setAt] = useState(0);
  const i = Math.min(at, media.length - 1);
  const first = media[0];
  const ratio = first.width && first.height ? first.width / first.height : 1;
  const Arrow = ({ dir, Icon }) => (
    <button type="button" onClick={() => setAt(i + dir)} aria-label={dir < 0 ? 'Previous slide' : 'Next slide'}
      className={`absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white transition hover:bg-black/80 ${dir < 0 ? 'left-2' : 'right-2'}`}>
      <Icon className="size-5" />
    </button>
  );
  return (
    <div className="border-y border-black/10 dark:border-white/10">
      <div className="flex items-center justify-between gap-3 bg-[#38434f] px-3 py-2 text-xs text-white">
        <span className="truncate font-semibold">{title}</span>
        <span className="shrink-0 text-white/80">{media.length} pages</span>
      </div>
      <div className="relative w-full bg-white" style={{ aspectRatio: ratio }}>
        <MediaView item={media[i]} className="absolute inset-0 size-full !object-contain" />
        {i > 0 && <Arrow dir={-1} Icon={ChevronLeft} />}
        {i < media.length - 1 && <Arrow dir={1} Icon={ChevronRight} />}
      </div>
      <div className="flex items-center gap-3 bg-[#38434f] px-3 py-2 text-xs text-white">
        <span className="shrink-0 tabular-nums">{i + 1} / {media.length}</span>
        <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"><span className="block h-full rounded-full bg-white transition-all" style={{ width: `${((i + 1) / media.length) * 100}%` }} /></span>
        <Maximize2 className="size-3.5 shrink-0" />
      </div>
    </div>
  );
}

/** LinkedIn feed post preview: same header, "…more" fold, photo layouts and action bar as the real feed. */
export function LinkedInPreview({ account, media = [], caption, asDocument = false, title = '' }) {
  const [expanded, setExpanded] = useState(false);
  const person = account?.account_type === 'PERSON';
  const name = account?.display_name || account?.username || 'Your Page';
  const text = caption || '';
  const long = text.length > 210 || text.split('\n').length > 3;

  return (
    <div className={`mx-auto w-full max-w-[400px] overflow-hidden rounded-lg border border-black/10 bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,sans-serif] shadow-sm dark:border-white/10 dark:bg-[#1b1f23] ${INK}`}>
      {/* Author */}
      <div className="flex items-start gap-2 px-4 pt-3">
        <Avatar src={account?.avatar_url} name={name} className={`size-12 ${person ? 'rounded-full' : 'rounded-none'}`} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="flex items-center gap-1 text-sm">
            <span className="truncate font-semibold">{name}</span>
            {person && <span className={`shrink-0 font-normal ${SOFT}`}>• You</span>}
          </p>
          <p className={`truncate text-xs ${SOFT}`}>
            {person ? 'Your LinkedIn headline shows here' : `${account?.followers_count?.toLocaleString('en-IN') ?? '–'} followers`}
          </p>
          <p className={`mt-0.5 flex items-center gap-1 text-xs ${SOFT}`}>Now • <Globe2 className="size-3" /></p>
        </div>
        <div className={`flex shrink-0 items-center gap-3 pt-0.5 ${SOFT}`}><MoreHorizontal className="size-5" /><X className="size-5" /></div>
      </div>

      {/* Text, folded after three lines like the feed */}
      <div className="px-4 pb-2 pt-3 text-sm leading-5">
        {text ? (
          <div className="relative">
            <p className={`whitespace-pre-wrap break-words ${!expanded && long ? 'line-clamp-3' : ''}`}><RichText text={text} /></p>
            {long && !expanded && (
              <button type="button" onClick={() => setExpanded(true)} className={`absolute bottom-0 right-0 bg-white pl-1 hover:underline dark:bg-[#1b1f23] ${SOFT}`}>
                <span className={INK}>… </span>more
              </button>
            )}
            {long && expanded && <button type="button" onClick={() => setExpanded(false)} className={`mt-1 text-xs hover:underline ${SOFT}`}>Show less</button>}
          </div>
        ) : <p className={SOFT}>Your post text</p>}
      </div>

      {asDocument && media.length > 1
        ? <DocumentCarousel media={media} title={title.trim() || text.split('\n')[0].slice(0, 100) || 'Carousel'} />
        : <MediaGrid media={media} />}

      {/* Reactions summary, as a fresh post shows it */}
      <div className={`mx-4 flex items-center justify-between border-b border-black/10 py-2 text-xs dark:border-white/10 ${SOFT}`}>
        <span className="flex min-w-0 items-center gap-1">
          <span className="grid size-4 shrink-0 place-items-center rounded-full bg-[#378fe9]"><ThumbsUp className="size-2.5 fill-white text-white" /></span>
          Be the first to react
        </span>
        <span className="shrink-0">0 comments</span>
      </div>

      {/* Actions */}
      <div className={`grid grid-cols-4 px-2 py-1 text-[11px] font-semibold xs:text-[13px] ${SOFT}`}>
        {[[ThumbsUp, 'Like'], [MessageSquareText, 'Comment'], [Repeat2, 'Repost'], [Send, 'Send']].map(([Icon, label]) => (
          <span key={label} className="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md py-2 transition-colors xs:flex-row xs:gap-1.5 xs:py-2.5 hover:bg-black/[0.06] dark:hover:bg-white/10">
            <Icon className="size-[18px]" strokeWidth={1.75} />{label}
          </span>
        ))}
      </div>
    </div>
  );
}
