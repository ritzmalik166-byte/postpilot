// Client-side copy of the YouTube rules in backend/src/integrations/google/youtube.adapter.js.
export const YT_TITLE_LIMIT = 100;
export const YT_DESCRIPTION_LIMIT = 5000;

export function ytProblems({ title = '', caption = '', media = [] }) {
  const out = [];
  if (media.length !== 1 || media[0]?.kind !== 'video') out.push('Add exactly one video.');
  if (!title.trim()) out.push('Add a video title.');
  if (title.length > YT_TITLE_LIMIT) out.push(`Title is over ${YT_TITLE_LIMIT} characters.`);
  if (/[<>]/.test(title + caption)) out.push('YouTube does not allow < or > in the title or description.');
  if (new TextEncoder().encode(caption).length > YT_DESCRIPTION_LIMIT) out.push('Description is over 5,000 bytes.');
  return out;
}
