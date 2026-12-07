'use client';

import { useEffect, useState } from 'react';
import { Send, Image as ImageIcon, Film, GalleryHorizontal } from 'lucide-react';
import { FaInstagram, FaYoutube } from 'react-icons/fa6';
import { cn } from '@/lib/utils';

/**
 * The logo tile cycles: Instagram (1s) → YouTube (1s) → a rapid flick through post types → PostPilot send (hold), then loops.
 * Each frame brings its own tile colour. Users who prefer reduced motion see the static send mark.
 */
const FRAMES = [
  { key: 'ig', Icon: FaInstagram, ms: 2200, bg: 'bg-ig-gradient', fx: 'animate-in zoom-in-50 spin-in-12 duration-700' },
  { key: 'yt', Icon: FaYoutube, ms: 2200, bg: 'bg-[#FF0000]', fx: 'animate-in zoom-in-50 duration-700' },
  { key: 'p1', Icon: ImageIcon, ms: 110, bg: 'bg-brand-gradient', fx: 'animate-in zoom-in-75 duration-100' },
  { key: 'p2', Icon: Film, ms: 110, bg: 'bg-brand-gradient', fx: 'animate-in zoom-in-75 duration-100' },
  { key: 'p3', Icon: GalleryHorizontal, ms: 110, bg: 'bg-brand-gradient', fx: 'animate-in zoom-in-75 duration-100' },
  { key: 'p4', Icon: ImageIcon, ms: 90, bg: 'bg-brand-gradient', fx: 'animate-in zoom-in-75 duration-75' },
  { key: 'p5', Icon: Film, ms: 90, bg: 'bg-brand-gradient', fx: 'animate-in zoom-in-75 duration-75' },
  { key: 'send', Icon: Send, ms: 2400, bg: 'bg-brand-gradient', fx: 'animate-in zoom-in-50 slide-in-from-bottom-2 slide-in-from-left-2 duration-300', send: true },
];

export function LogoMark({ className, animate = true }) {
  const [i, setI] = useState(FRAMES.length - 1);
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    if (!animate) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotion(!mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, [animate]);

  useEffect(() => {
    if (!motion) return undefined;
    const t = setTimeout(() => setI((n) => (n + 1) % FRAMES.length), FRAMES[i].ms);
    return () => clearTimeout(t);
  }, [i, motion]);

  const f = motion ? FRAMES[i] : FRAMES[FRAMES.length - 1];
  return (
    <span className={cn('relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-[10px] text-white shadow-md shadow-fuchsia-600/30 transition-colors duration-500', f.bg, className)}>
      <f.Icon key={f.key} className={cn('size-[15px]', f.send && '-rotate-12', motion && f.fx)} strokeWidth={f.send ? 2.6 : 2.2} aria-hidden />
    </span>
  );
}
