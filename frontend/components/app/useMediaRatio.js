'use client';

import { useEffect, useState } from 'react';

/**
 * Width / height of an image or video, read from the file itself, clamped to what the platform allows.
 * Instagram feed: 4:5 (portrait) to 1.91:1 (landscape). Facebook: 4:5 to 1.91:1 for a single photo.
 * Returns `fallback` until the size is known.
 */
export function useMediaRatio(item, { min = 4 / 5, max = 1.91, fallback = 1 } = {}) {
  const [ratio, setRatio] = useState(null);
  useEffect(() => {
    setRatio(null);
    if (!item?.url) return;
    let off = false;
    const done = (w, h) => { if (!off && w && h) setRatio(w / h); };
    if (item.kind === 'video') {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight);
      v.src = item.url;
    } else {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.src = item.url;
    }
    return () => { off = true; };
  }, [item?.url, item?.kind]);
  const r = ratio ?? fallback;
  return Math.min(max, Math.max(min, r));
}
