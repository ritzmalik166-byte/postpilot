// Client-side copy of the LinkedIn rules in backend/src/integrations/linkedin/linkedin.adapter.js.
export const LI_TEXT_LIMIT = 3000;

/** feed = text only, one image or one video; carousel = 2+ images. */
export const liPostType = (media = []) => (media.length > 1 && media.every((m) => m.kind === 'image') ? 'carousel' : 'feed');

export function liProblems({ caption = '', media = [], asDocument = false }) {
  const out = [];
  const videos = media.filter((m) => m.kind === 'video');
  if (!caption.trim() && !media.length) out.push('Write some text or add an image or video.');
  if (caption.length > LI_TEXT_LIMIT) out.push(`Text is over ${LI_TEXT_LIMIT} characters.`);
  if (videos.length && media.length > 1) out.push('Use one video on its own, or images only.');
  if (asDocument && (media.length < 2 || videos.length)) out.push('A swipeable carousel needs 2 or more images, and no video.');
  for (const m of media) {
    if (m.kind === 'video' && m.duration_ms && (m.duration_ms < 3000 || m.duration_ms > 30 * 60_000)) out.push('LinkedIn videos must be 3 seconds to 30 minutes long.');
  }
  return out;
}
