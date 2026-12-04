import { Instagram, Facebook, Linkedin, Youtube, Twitter, AtSign, Music2, Pin, MapPin, Send } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export function Logo({ className, href = '/' }) {
  return (
    <Link href={href} className={cn('flex items-center gap-2 font-display text-lg font-extrabold tracking-tight', className)}>
      <span className="grid size-8 place-items-center rounded-xl bg-brand-gradient text-white shadow-md shadow-fuchsia-500/25">
        <Send className="size-4 -rotate-12" strokeWidth={2.5} />
      </span>
      PostPilot
    </Link>
  );
}

const ICONS = { instagram: Instagram, facebook: Facebook, linkedin: Linkedin, youtube: Youtube, x: Twitter, threads: AtSign, tiktok: Music2, pinterest: Pin, gbp: MapPin };
const COLORS = {
  instagram: 'bg-ig-gradient text-white', facebook: 'bg-[#1877F2] text-white', linkedin: 'bg-[#0A66C2] text-white',
  youtube: 'bg-[#FF0000] text-white', x: 'bg-black text-white', threads: 'bg-black text-white', tiktok: 'bg-black text-white',
  pinterest: 'bg-[#E60023] text-white', gbp: 'bg-[#4285F4] text-white',
};

export function PlatformIcon({ platform, className, size = 'md' }) {
  const Icon = ICONS[platform] || AtSign;
  const box = size === 'sm' ? 'size-4 rounded [&_svg]:size-2.5' : size === 'lg' ? 'size-11 rounded-xl [&_svg]:size-5' : 'size-7 rounded-lg [&_svg]:size-3.5';
  return <span className={cn('inline-grid shrink-0 place-items-center', box, COLORS[platform] || 'bg-muted', className)}><Icon /></span>;
}
