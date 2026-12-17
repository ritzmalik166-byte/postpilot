import { redirect } from 'next/navigation';

// Ads reporting is switched off until ads_read is approved by Meta. The full page is in git history (app/app/ads/page.js).
export default function AdsPage() {
  redirect('/app');
}
