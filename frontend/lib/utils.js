import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs) => twMerge(clsx(inputs));

export function compact(n) {
  if (n == null) return '–';
  return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export const pct = (v) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`);

export const POST_TYPES = {
  feed: { label: 'Post', hint: 'One image' },
  carousel: { label: 'Carousel', hint: '2–10 images or videos' },
  reel: { label: 'Reel', hint: 'One video' },
  story: { label: 'Story', hint: 'One image or video, 24h' },
  video: { label: 'Video', hint: 'YouTube video' },
};

export const SOURCES = {
  chatgpt: { label: 'ChatGPT', tone: 'success' },
  api: { label: 'API', tone: 'primary' },
  ai: { label: 'AI connector', tone: 'success' },
  drive: { label: 'Google Drive', tone: 'primary' },
};

export const postLabel = (p) => p.title || p.caption || '';

export const STATUS = {
  draft: { label: 'Draft', tone: 'muted' },
  scheduled: { label: 'Scheduled', tone: 'primary' },
  publishing: { label: 'Publishing', tone: 'warning' },
  published: { label: 'Published', tone: 'success' },
  partially_published: { label: 'Partly published', tone: 'warning' },
  failed: { label: 'Failed', tone: 'destructive' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
  pending: { label: 'Pending', tone: 'muted' },
  retrying: { label: 'Retrying', tone: 'warning' },
};
