// Client-side copy of the Facebook Page rules in backend/src/integrations/facebook/facebook.adapter.js.
export const FB_TEXT_LIMIT = 5000;

/** feed = text or one image; carousel = 2 to 10 images; reel = one video. Pages have no story type here. */
export function fbProblems({ postType, caption = '', media = [] }) {
  const out = [];
  const videos = media.filter((m) => m.kind === 'video');
  if (postType === 'story') return ['Facebook Pages take a Post, Carousel or Reel. Stories are Instagram only.'];
  if (!caption.trim() && !media.length) out.push('Write some text or add an image or video.');
  if (caption.length > FB_TEXT_LIMIT) out.push(`Text is over ${FB_TEXT_LIMIT} characters.`);
  if (postType === 'feed' && (media.length > 1 || videos.length)) out.push('A Facebook post takes text, or text with one image. Use Reel for video or Carousel for several images.');
  if (postType === 'carousel' && (media.length < 2 || media.length > 10 || videos.length)) out.push('A multi-photo post takes 2 to 10 images.');
  if (postType === 'reel' && (media.length !== 1 || !videos.length)) out.push('A video post takes exactly one video.');
  return out;
}
