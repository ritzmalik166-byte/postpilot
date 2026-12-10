import { instagramAdapter } from '../integrations/instagram/instagram.adapter.js';
import { youtubeAdapter } from '../integrations/google/youtube.adapter.js';
import { linkedinAdapter } from '../integrations/linkedin/linkedin.adapter.js';
import { facebookAdapter } from '../integrations/facebook/facebook.adapter.js';

/**
 * Every network the product will support. Instagram, Facebook Pages, YouTube and LinkedIn are live; the rest show as "coming soon".
 * To add a network: write an adapter with { validate, publish, syncAccount, syncPostMetrics }
 * and register it in ADAPTERS. No database change is needed.
 */
export const PLATFORMS = [
  { id: 'instagram', name: 'Instagram', available: true, postTypes: ['feed', 'carousel', 'reel', 'story'], captionLimit: 2200 },
  { id: 'facebook', name: 'Facebook Pages', available: true, postTypes: ['feed', 'carousel', 'reel'], captionLimit: 5000 },
  { id: 'youtube', name: 'YouTube', available: true, postTypes: ['video'], captionLimit: 5000, driveImport: true },
  { id: 'linkedin', name: 'LinkedIn', available: true, postTypes: ['feed', 'carousel'], captionLimit: 3000 },
  { id: 'threads', name: 'Threads', available: false, eta: 'Phase 2' },
  { id: 'x', name: 'X (Twitter)', available: false, eta: 'Phase 3' },
  { id: 'tiktok', name: 'TikTok', available: false, eta: 'Phase 3' },
  { id: 'pinterest', name: 'Pinterest', available: false, eta: 'Phase 3' },
  { id: 'gbp', name: 'Google Business Profile', available: false, eta: 'Phase 3' },
];

const ADAPTERS = { instagram: instagramAdapter, youtube: youtubeAdapter, linkedin: linkedinAdapter, facebook: facebookAdapter };

export function getAdapter(platform) {
  const adapter = ADAPTERS[platform];
  if (!adapter) throw new Error(`${platform} is not supported yet`);
  return adapter;
}
