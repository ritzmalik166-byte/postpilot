import { AtSign } from 'lucide-react';
import {
  FaInstagram, FaFacebookF, FaLinkedinIn, FaYoutube, FaXTwitter, FaThreads, FaTiktok, FaPinterestP, FaGoogle,
} from 'react-icons/fa6';
import { SiOpenai, SiGoogledrive } from 'react-icons/si';
import Link from 'next/link';
import { LogoMark } from '@/components/LogoMark';
import { cn } from '@/lib/utils';

export function Logo({ className, href = '/', collapsed = false, inverted = false }) {
  return (
    <Link href={href} className={cn('flex items-center gap-2.5 font-display text-[17px] font-extrabold tracking-tight', inverted ? 'text-white' : 'text-foreground', className)}>
      <LogoMark />
      {!collapsed && <span>Post<span className={inverted ? 'text-fuchsia-300' : 'text-primary'}>Pilot</span></span>}
    </Link>
  );
}

// Official brand marks (react-icons) on each brand's own colour
const ICONS = {
  instagram: FaInstagram, facebook: FaFacebookF, linkedin: FaLinkedinIn, youtube: FaYoutube, x: FaXTwitter, threads: FaThreads,
  tiktok: FaTiktok, pinterest: FaPinterestP, gbp: FaGoogle, chatgpt: SiOpenai, gdrive: SiGoogledrive,
};
const COLORS = {
  instagram: 'bg-ig-gradient text-white', facebook: 'bg-[#1877F2] text-white', linkedin: 'bg-[#0A66C2] text-white',
  youtube: 'bg-[#FF0000] text-white', x: 'bg-black text-white', threads: 'bg-black text-white', tiktok: 'bg-black text-white',
  pinterest: 'bg-[#E60023] text-white', gbp: 'bg-[#4285F4] text-white', chatgpt: 'bg-black text-white', gdrive: 'bg-[#1FA463] text-white',
};

export function PlatformIcon({ platform, className, size = 'md' }) {
  const Icon = ICONS[platform] || AtSign;
  const box = size === 'sm' ? 'size-4 rounded [&_svg]:size-2.5' : size === 'lg' ? 'size-11 rounded-xl [&_svg]:size-5' : 'size-7 rounded-lg [&_svg]:size-3.5';
  return <span className={cn('inline-grid shrink-0 place-items-center', box, COLORS[platform] || 'bg-muted', className)}><Icon /></span>;
}
