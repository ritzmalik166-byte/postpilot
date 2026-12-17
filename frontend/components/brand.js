import { AtSign, Bot } from 'lucide-react';
import {
  FaInstagram, FaFacebookF, FaLinkedinIn, FaYoutube, FaXTwitter, FaThreads, FaTiktok, FaPinterestP, FaGoogle,
} from 'react-icons/fa6';
import {
  SiOpenai, SiGoogledrive, SiClaude, SiPerplexity, SiGooglegemini, SiGithubcopilot, SiN8N, SiZapier, SiMake, SiReplit, SiFreepik,
} from 'react-icons/si';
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

// Single-path brand marks that react-icons does not ship yet (paths from simple-icons)
function mark(d) {
  return function Mark() { return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>; };
}
function letter(ch) {
  return function Letter() { return <span className="text-[0.62em] font-extrabold leading-none" aria-hidden="true">{ch}</span>; };
}

// Official brand marks (react-icons) on each brand's own colour
const ICONS = {
  instagram: FaInstagram, facebook: FaFacebookF, linkedin: FaLinkedinIn, youtube: FaYoutube, x: FaXTwitter, threads: FaThreads,
  tiktok: FaTiktok, pinterest: FaPinterestP, gbp: FaGoogle, chatgpt: SiOpenai, gdrive: SiGoogledrive,
  claude: SiClaude, perplexity: SiPerplexity, gemini: SiGooglegemini, copilot: SiGithubcopilot, n8n: SiN8N, zapier: SiZapier,
  make: SiMake, replit: SiReplit, freepik: SiFreepik,
  cursor: mark('M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23'),
  mistral: mark('M17.143 3.429v3.428h-3.429v3.429h-3.428V6.857H6.857V3.43H3.43v13.714H0v3.428h10.286v-3.428H6.857v-3.429h3.429v3.429h3.429v-3.429h3.428v3.429h-3.428v3.428H24v-3.428h-3.43V3.429z'),
  windsurf: mark('M23.55 5.067c-1.2038-.002-2.1806.973-2.1806 2.1765v4.8676c0 .972-.8035 1.7594-1.7597 1.7594-.568 0-1.1352-.286-1.4718-.7659l-4.9713-7.1003c-.4125-.5896-1.0837-.941-1.8103-.941-1.1334 0-2.1533.9635-2.1533 2.153v4.8957c0 .972-.7969 1.7594-1.7596 1.7594-.57 0-1.1363-.286-1.4728-.7658L.4076 5.1598C.2822 4.9798 0 5.0688 0 5.2882v4.2452c0 .2147.0656.4228.1884.599l5.4748 7.8183c.3234.462.8006.8052 1.3509.9298 1.3771.313 2.6446-.747 2.6446-2.0977v-4.893c0-.972.7875-1.7593 1.7596-1.7593h.003a1.798 1.798 0 0 1 1.4718.7658l4.9723 7.0994c.4135.5905 1.05.941 1.8093.941 1.1587 0 2.1515-.9645 2.1515-2.153v-4.8948c0-.972.7875-1.7594 1.7596-1.7594h.194a.22.22 0 0 0 .2204-.2202v-4.622a.22.22 0 0 0-.2203-.2203Z'),
  // No published single-colour mark to hand: the first letter on the brand colour
  lovable: letter('L'), kling: letter('K'), manus: letter('M'), other: Bot,
};
const COLORS = {
  instagram: 'bg-ig-gradient text-white', facebook: 'bg-[#1877F2] text-white', linkedin: 'bg-[#0A66C2] text-white',
  youtube: 'bg-[#FF0000] text-white', x: 'bg-black text-white', threads: 'bg-black text-white', tiktok: 'bg-black text-white',
  pinterest: 'bg-[#E60023] text-white', gbp: 'bg-[#4285F4] text-white', chatgpt: 'bg-black text-white', gdrive: 'bg-[#1FA463] text-white',
  claude: 'bg-[#D97757] text-white', perplexity: 'bg-[#1FB8CD] text-white', gemini: 'bg-[#4285F4] text-white', copilot: 'bg-[#24292F] text-white',
  n8n: 'bg-[#EA4B71] text-white', zapier: 'bg-[#FF4F00] text-white', make: 'bg-[#6D00CC] text-white', replit: 'bg-[#F26207] text-white',
  freepik: 'bg-[#1273EB] text-white', cursor: 'bg-black text-white', mistral: 'bg-[#FA520F] text-white', windsurf: 'bg-[#0B100F] text-white',
  lovable: 'bg-gradient-to-br from-[#FE7B02] via-[#FF4D8D] to-[#4B73FF] text-white', kling: 'bg-black text-white', manus: 'bg-[#34322D] text-white',
  other: 'bg-primary text-primary-foreground',
};

/** AI tools that can use a connector link. Slugs match AI_CLIENTS in backend/src/services/aiClients.js. */
export const AI_TOOLS = {
  chatgpt: 'ChatGPT', claude: 'Claude', lovable: 'Lovable', cursor: 'Cursor', gemini: 'Gemini', perplexity: 'Perplexity',
  copilot: 'GitHub Copilot', windsurf: 'Windsurf', mistral: 'Mistral', n8n: 'n8n', zapier: 'Zapier', make: 'Make', replit: 'Replit',
  manus: 'Manus', freepik: 'Freepik', kling: 'Kling', other: 'Other AI tool',
};
/** Name to show for a connector link: the known tool, else what the tool called itself. */
export const aiToolName = (k) => (k.client && k.client !== 'other' && AI_TOOLS[k.client]) || k.client_name || 'AI tool';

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
  pinterest: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#E60023" /><path fill="#fff" d="M12.3 5.2c-3.9 0-5.9 2.8-5.9 5.1 0 1.4.5 2.7 1.7 3.1.2.1.4 0 .4-.2l.2-.7c.1-.2 0-.3-.1-.5-.3-.4-.6-1-.6-1.7 0-2.2 1.7-4.2 4.3-4.2 2.4 0 3.7 1.4 3.7 3.4 0 2.6-1.1 4.7-2.8 4.7-.9 0-1.6-.8-1.4-1.7.3-1.1.8-2.3.8-3.1 0-.7-.4-1.3-1.2-1.3-1 0-1.7 1-1.7 2.3 0 .8.3 1.4.3 1.4l-1.1 4.7c-.3 1.4 0 3.1 0 3.3 0 .1.1.1.2 0 .1-.1 1-1.3 1.4-2.5l.5-2.1c.3.5 1.1 1 2 1 2.6 0 4.4-2.4 4.4-5.6 0-2.4-2-4.6-5.1-4.6z" /></svg>
  ),
  x: () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#000" /><g transform="translate(5 5) scale(.583)"><path fill="#fff" d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5L9 13 0 1.2h7.6l5.2 6.9 6.1-6.9zm-1.3 19.4h2L6.5 3.2H4.3l13.3 17.4z" /></g></svg>,
  threads: () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#000" /><g transform="translate(5 5) scale(.583)"><path fill="#fff" d="M17.7 11.1l-.4-.2c-.2-3.6-2.2-5.7-5.5-5.7-2 0-3.6.8-4.6 2.3l1.8 1.2c.8-1.1 1.9-1.4 2.8-1.4 1.1 0 2 .3 2.5 1 .4.5.7 1.1.8 1.9-.9-.2-1.9-.2-2.9-.2-2.9.2-4.8 1.9-4.7 4.2.1 1.2.7 2.2 1.7 2.9.9.6 2 .8 3.2.8 1.6-.1 2.8-.7 3.6-1.8.6-.8 1-1.9 1.2-3.2.8.5 1.3 1.1 1.6 1.8.5 1.2.5 3.2-1.1 4.8-1.4 1.4-3.1 2-5.6 2-2.8 0-4.9-.9-6.3-2.7C4.6 15.1 4 12.8 4 10s.6-5.1 1.9-6.7C7.3 1.5 9.4.6 12.2.6s5 .9 6.4 2.7c.7.9 1.2 2 1.6 3.3l2.1-.6c-.4-1.6-1.1-3-2-4.1C18.4-.5 15.7-1.6 12.2-1.6h0C8.7-1.6 6 .5 4.3 2.6 2.7 4.6 1.9 7.3 1.9 10s.8 5.4 2.4 7.4c1.7 2.2 4.4 3.3 7.9 3.4h0c3.1 0 5.3-.8 7.1-2.6 2.4-2.4 2.3-5.4 1.5-7.2-.6-1.3-1.6-2.3-3.1-3zm-5.4 5.1c-1.3.1-2.6-.5-2.7-1.7 0-.9.6-1.9 2.8-2 .2 0 .5 0 .7 0 .8 0 1.5.1 2.2.2-.3 3.1-1.8 3.4-3 3.5z" /></g></svg>,
  chatgpt: () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#000" /><g transform="translate(4.5 4.5) scale(.625)"><path fill="#fff" d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.52 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07zm-9.02 12.61a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5zm-9.66-4.13a4.47 4.47 0 0 1-.53-3.01l.14.09 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65zM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.87zm16.6 3.86-5.83-3.39 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.41-.66zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66zM8.31 12.86 6.29 11.7a.08.08 0 0 1-.04-.06V6.08a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.8.8 0 0 0-.39.68zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5z" /></g></svg>,
  gdrive: () => <svg viewBox="0 0 87.3 78" aria-hidden="true"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" /><path fill="#00ac47" d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5A9.06 9.06 0 0 0 0 53h27.5z" /><path fill="#ea4335" d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z" /><path fill="#00832d" d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" /><path fill="#2684fc" d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" /><path fill="#ffba00" d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" /></svg>,
};
export const PLATFORM_NAMES = {
  instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', youtube: 'YouTube', threads: 'Threads',
  tiktok: 'TikTok', x: 'X', pinterest: 'Pinterest', gbp: 'Google Business',
};

export function BrandLogo({ platform, className }) {
  const L = LOGOS[platform];
  if (!L) return <PlatformIcon platform={platform} size="lg" className={className} />;
  return <span className={cn('inline-grid size-11 shrink-0 place-items-center [&_svg]:size-full', className)}><L /></span>;
}

export function PlatformIcon({ platform, className, size = 'md', variant }) {
  // variant="app": Instagram as its app icon (white camera on the gradient tile), easier to read at small sizes.
  if (variant === 'app' && platform === 'instagram') {
    const sz = size === 'sm' ? 'size-[18px] rounded-[5px] [&_svg]:size-[11px]' : size === 'lg' ? 'size-11 rounded-xl [&_svg]:size-6' : 'size-7 rounded-lg [&_svg]:size-4';
    return <span className={cn('inline-grid shrink-0 place-items-center bg-ig-gradient text-white shadow-sm', sz, className)}><FaInstagram /></span>;
  }
  const L = LOGOS[platform];
  if (L) {
    const sz = size === 'sm' ? 'size-4' : size === 'lg' ? 'size-11' : 'size-7';
    return <span className={cn('inline-grid shrink-0 place-items-center overflow-hidden [&_svg]:size-full', sz, className)}><L /></span>;
  }
  const Icon = ICONS[platform] || AtSign;
  const box = size === 'sm' ? 'size-4 rounded text-[16px] [&_svg]:size-2.5' : size === 'lg' ? 'size-11 rounded-xl text-[44px] [&_svg]:size-5' : 'size-7 rounded-lg text-[28px] [&_svg]:size-3.5';
  return <span className={cn('inline-grid shrink-0 place-items-center', box, COLORS[platform] || 'bg-muted', className)}><Icon /></span>;
}
