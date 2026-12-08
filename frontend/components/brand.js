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

// Full-colour official logos (as each brand publishes them), for marketing pages
const IG_PATH = 'M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.72 3.72 0 0 1-1.38-.9 3.72 3.72 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16M12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.88 5.88 0 0 0-2.13 1.38A5.88 5.88 0 0 0 .63 4.14C.33 4.9.13 5.78.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.31.79.72 1.46 1.38 2.13a5.88 5.88 0 0 0 2.13 1.38c.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56a5.88 5.88 0 0 0 2.13-1.38 5.88 5.88 0 0 0 1.38-2.13c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.88 5.88 0 0 0-1.38-2.13A5.88 5.88 0 0 0 19.86.63C19.1.33 18.22.13 16.95.07 15.67.01 15.26 0 12 0zm0 5.84a6.16 6.16 0 1 0 0 12.32 6.16 6.16 0 0 0 0-12.32zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.85a1.44 1.44 0 1 0 0 2.88 1.44 1.44 0 0 0 0-2.88z';
const TT_PATH = 'M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.3 0 .59.04.86.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5.8 20.1a6.34 6.34 0 0 0 10.86-4.43V8.69a8.18 8.18 0 0 0 4.77 1.52V6.77a4.79 4.79 0 0 1-1.84-.08z';

const LOGOS = {
  instagram: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs><radialGradient id="pp-ig" cx="30%" cy="107%" r="150%"><stop offset="0" stopColor="#fdf497" /><stop offset=".05" stopColor="#fdf497" /><stop offset=".45" stopColor="#fd5949" /><stop offset=".6" stopColor="#d6249f" /><stop offset=".9" stopColor="#285AEB" /></radialGradient></defs>
      <path fill="url(#pp-ig)" d={IG_PATH} />
    </svg>
  ),
  facebook: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#0866FF" /><path fill="#fff" d="M15.12 15.47 15.65 12h-3.33V9.75c0-.95.47-1.87 1.95-1.87h1.51V4.92s-1.37-.23-2.68-.23c-2.74 0-4.53 1.66-4.53 4.66V12H5.52v3.47h3.05V24a12.1 12.1 0 0 0 3.75 0v-8.53h2.8z" /></svg>
  ),
  linkedin: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="4" fill="#0A66C2" /><path fill="#fff" d="M7.12 20.45H3.56V9h3.56v11.45zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28z" /></svg>
  ),
  youtube: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#FF0000" d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81z" /><path fill="#fff" d="M9.55 15.57 15.82 12 9.55 8.43z" /></svg>
  ),
  tiktok: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25F4EE" transform="translate(-0.9 -0.7)" d={TT_PATH} /><path fill="#FE2C55" transform="translate(0.9 0.7)" d={TT_PATH} /><path fill="#fff" d={TT_PATH} /></svg>
  ),
  gbp: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81z" /><path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" /><path fill="#FBBC05" d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z" /><path fill="#EA4335" d="M12 4.75c1.76 0 3.35.61 4.6 1.8l3.44-3.44A11.97 11.97 0 0 0 1.27 6.6l4.01 3.1C6.22 6.86 8.87 4.75 12 4.75z" /></svg>
  ),
  pinterest: () => <FaPinterestP color="#E60023" />,
  x: () => <FaXTwitter color="#fff" />,
  threads: () => <FaThreads color="#fff" />,
};
export const PLATFORM_NAMES = {
  instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', youtube: 'YouTube', threads: 'Threads',
  tiktok: 'TikTok', x: 'X', pinterest: 'Pinterest', gbp: 'Google Business',
};

export function BrandLogo({ platform, className }) {
  const L = LOGOS[platform];
  if (!L) return <PlatformIcon platform={platform} size="lg" className={className} />;
  return <span className={cn('inline-grid size-11 shrink-0 place-items-center [&_svg]:size-10', className)}><L /></span>;
}

export function PlatformIcon({ platform, className, size = 'md' }) {
  const Icon = ICONS[platform] || AtSign;
  const box = size === 'sm' ? 'size-4 rounded [&_svg]:size-2.5' : size === 'lg' ? 'size-11 rounded-xl [&_svg]:size-5' : 'size-7 rounded-lg [&_svg]:size-3.5';
  return <span className={cn('inline-grid shrink-0 place-items-center', box, COLORS[platform] || 'bg-muted', className)}><Icon /></span>;
}
