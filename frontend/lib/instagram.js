// Client-side copy of the Instagram rules in backend/src/integrations/instagram/instagram.adapter.js,
// used for live hints while composing. The API re-checks everything.
export const IG_CAPTION_LIMIT = 2200;
export const IG_MAX_HASHTAGS = 30;

export const countHashtags = (t = '') => (t.match(/(^|\s)#[\p{L}\p{N}_]+/gu) || []).length;

export function igProblems({ postType, caption = '', firstComment = '', media = [] }) {
  const out = [];
  const videos = media.filter((m) => m.kind === 'video');
  if (!media.length) out.push('Add at least one image or video.');
  else if (postType === 'feed' && (media.length !== 1 || videos.length)) out.push('A post takes exactly one image. Use Reel for video or Carousel for several.');
  else if (postType === 'carousel' && (media.length < 2 || media.length > 10)) out.push('A carousel takes 2 to 10 items.');
  else if (postType === 'reel' && (media.length !== 1 || !videos.length)) out.push('A Reel takes exactly one video.');
  else if (postType === 'story' && media.length !== 1) out.push('A story takes exactly one image or video.');
  if (caption.length > IG_CAPTION_LIMIT) out.push(`Caption is over ${IG_CAPTION_LIMIT} characters.`);
  if (countHashtags(caption) + countHashtags(firstComment) > IG_MAX_HASHTAGS) out.push(`More than ${IG_MAX_HASHTAGS} hashtags.`);
  if (postType === 'feed' || postType === 'carousel') {
    for (const m of media) {
      if (m.kind !== 'image' || !m.width) continue;
      const r = m.width / m.height;
      if (r < 0.795 || r > 1.915) out.push(`${m.original_name} must be between 4:5 and 1.91:1 (it is ${m.width}×${m.height}).`);
    }
  }
  return out;
}
