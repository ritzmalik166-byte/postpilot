import { decrypt } from '../../utils/crypto.js';
import * as ig from './instagram.api.js';
import { InstagramError } from './instagram.api.js';

const CAPTION_LIMIT = 2200;
const MAX_HASHTAGS = 30;
const MAX_MENTIONS = 20;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const countHashtags = (t = '') => (t.match(/(^|\s)#[\p{L}\p{N}_]+/gu) || []).length;
const countMentions = (t = '') => (t.match(/(^|\s)@[\w.]+/g) || []).length;

/** Instagram content rules. Returns a list of human-readable problems (empty = OK). */
function validate({ postType, caption = '', firstComment = '', media = [] }) {
  const errors = [];
  const images = media.filter((m) => m.kind === 'image');
  const videos = media.filter((m) => m.kind === 'video');

  if (postType === 'video') return ['"Video" is the YouTube post type. Use Post, Carousel, Reel or Story for Instagram.'];
  if (!media.length) errors.push('Instagram needs at least one image or video.');
  if (postType === 'feed' && (media.length !== 1 || videos.length)) errors.push('A feed post takes exactly one image. Use Reel for video or Carousel for several items.');
  if (postType === 'carousel' && (media.length < 2 || media.length > 10)) errors.push('A carousel takes 2 to 10 images or videos.');
  if (postType === 'reel' && (media.length !== 1 || !videos.length)) errors.push('A Reel takes exactly one video.');
  if (postType === 'story' && media.length !== 1) errors.push('A story takes exactly one image or video.');

  if (caption.length > CAPTION_LIMIT) errors.push(`Caption is ${caption.length} characters; Instagram allows ${CAPTION_LIMIT}.`);
  const tags = countHashtags(caption) + countHashtags(firstComment);
  if (tags > MAX_HASHTAGS) errors.push(`${tags} hashtags used; Instagram allows ${MAX_HASHTAGS} per post (caption + first comment).`);
  if (countMentions(caption) > MAX_MENTIONS) errors.push(`Instagram allows at most ${MAX_MENTIONS} @mentions.`);

  if (postType === 'feed' || postType === 'carousel') {
    for (const m of images) {
      if (!m.width || !m.height) continue;
      const ratio = m.width / m.height;
      if (ratio < 0.8 - 0.005 || ratio > 1.91 + 0.005) {
        errors.push(`"${m.original_name}" is ${m.width}x${m.height}. Feed images must be between 4:5 (portrait) and 1.91:1 (landscape).`);
      }
    }
  }
  return errors;
}

/** Wait until a media container has finished processing (videos can take a minute or more). */
async function waitForContainer(containerId, token, step, { timeoutMs = 150_000 } = {}) {
  const started = Date.now();
  let delay = 3000;
  for (;;) {
    const { data } = await ig.getContainerStatus(containerId, token);
    if (data.status_code === 'FINISHED' || data.status_code === 'PUBLISHED') return;
    if (data.status_code === 'ERROR' || data.status_code === 'EXPIRED') {
      throw new InstagramError(`Instagram could not process the media (${data.status_code}): ${data.status || 'no details'}`, {
        response: data, retryable: data.status_code === 'EXPIRED', expired: data.status_code === 'EXPIRED',
      });
    }
    if (Date.now() - started > timeoutMs) {
      await step('container_status', async () => ({ data, message: 'Media is still processing; will check again on the next attempt' }), 'info');
      throw new InstagramError('Instagram is still processing the media', { retryable: true });
    }
    await sleep(delay);
    delay = Math.min(delay * 1.5, 10_000);
  }
}

function itemFields(m, extra = {}) {
  return m.kind === 'video' ? { media_type: 'VIDEO', video_url: m.url, ...extra } : { image_url: m.url, ...extra };
}

/**
 * Publish one post to one Instagram account.
 * step(stage, fn) runs fn and writes a publish_logs row for it.
 * saveContainer(id) persists the container so a retry does not re-upload.
 */
async function publish({ account, post, target, media, step, saveContainer }) {
  if (account.is_simulated) return simulatePublish({ post, target, step });

  const token = decrypt(account.access_token_enc);
  const igId = account.external_id;
  const caption = target.caption_override ?? post.caption ?? '';
  let containerId = target.container_id;

  if (!containerId) {
    let fields;
    if (post.post_type === 'carousel') {
      const children = [];
      for (const [i, m] of media.entries()) {
        const { data } = await step(`carousel_item_${i + 1}`, () => ig.createContainer(igId, token, itemFields(m, { is_carousel_item: 'true' })));
        children.push(data.id);
      }
      for (const id of children) await waitForContainer(id, token, step);
      fields = { media_type: 'CAROUSEL', children: children.join(','), caption };
    } else if (post.post_type === 'reel') {
      fields = { media_type: 'REELS', video_url: media[0].url, caption, share_to_feed: 'true' };
    } else if (post.post_type === 'story') {
      fields = media[0].kind === 'video' ? { media_type: 'STORIES', video_url: media[0].url } : { media_type: 'STORIES', image_url: media[0].url };
    } else {
      fields = { image_url: media[0].url, caption };
    }
    const { data } = await step('create_container', () => ig.createContainer(igId, token, fields));
    containerId = data.id;
    await saveContainer(containerId);
  }

  try {
    await waitForContainer(containerId, token, step);
  } catch (err) {
    if (err.expired) await saveContainer(null); // build a fresh container next attempt
    throw err;
  }

  const { data: published } = await step('publish', () => ig.publishContainer(igId, token, containerId));
  const mediaId = published.id;

  let permalink = null;
  try {
    const { data } = await ig.getMedia(mediaId, token, 'permalink');
    permalink = data.permalink || null;
  } catch { /* permalink is optional */ }

  if (post.first_comment && post.post_type !== 'story') {
    try {
      await step('first_comment', () => ig.postComment(mediaId, token, post.first_comment));
    } catch { /* the post is live; a failed first comment is logged but does not fail the publish */ }
  }
  return { platformPostId: mediaId, permalink };
}

async function simulatePublish({ post, target, step }) {
  await step('create_container', async () => { await sleep(400); return { data: { id: `sim_c_${target.id}` }, message: 'Simulated container' }; });
  await step('container_status', async () => { await sleep(400); return { data: { status_code: 'FINISHED' }, message: 'Simulated: FINISHED' }; });
  if (/#fail\b/i.test(post.caption || '')) {
    throw new InstagramError('Simulated failure (caption contains #fail)', { httpStatus: 400, code: 100, retryable: target.attempts < 2 });
  }
  const id = `sim_${Date.now()}`;
  await step('publish', async () => { await sleep(300); return { data: { id }, message: 'Simulated publish' }; });
  if (post.first_comment) await step('first_comment', async () => ({ data: { id: `${id}_c` }, message: 'Simulated first comment' }));
  // No permalink: a made-up instagram.com link opens "Post isn't available"
  return { platformPostId: id, permalink: null, message: 'Published (demo account: simulated, nothing was posted to Instagram)' };
}

/** Refresh profile counts. Returns the fields to store on social_accounts. */
async function syncAccount(account) {
  if (account.is_simulated) {
    const base = account.followers_count || 1200;
    return { followers_count: base + Math.floor(Math.random() * 25), following_count: account.following_count, media_count: account.media_count };
  }
  const p = await ig.getProfile(decrypt(account.access_token_enc), account.external_id);
  return {
    username: p.username, display_name: p.name || p.username, avatar_url: p.profile_picture_url || null,
    account_type: p.account_type || null, followers_count: p.followers_count ?? null,
    following_count: p.follows_count ?? null, media_count: p.media_count ?? null,
  };
}

async function syncPostMetrics(account, target, post) {
  if (account.is_simulated) {
    const hoursLive = Math.max(1, (Date.now() - new Date(target.published_at).getTime()) / 3.6e6);
    const reach = Math.round(300 * Math.log2(hoursLive + 1) + (target.id % 7) * 40);
    return { reach, views: Math.round(reach * 1.4), likes: Math.round(reach * 0.08), comments: Math.round(reach * 0.01), saved: Math.round(reach * 0.015), shares: Math.round(reach * 0.01) };
  }
  const token = decrypt(account.access_token_enc);
  const metrics = post.post_type === 'story' ? ['reach', 'replies', 'views'] : ['reach', 'likes', 'comments', 'saved', 'shares', 'views'];
  try {
    const { data } = await ig.getMediaInsights(target.platform_post_id, token, metrics);
    return Object.fromEntries((data.data || []).map((m) => [m.name, m.values?.[0]?.value ?? m.total_value?.value ?? 0]));
  } catch {
    const { data } = await ig.getMedia(target.platform_post_id, token, 'like_count,comments_count');
    return { likes: data.like_count ?? 0, comments: data.comments_count ?? 0 };
  }
}

export const instagramAdapter = { validate, publish, syncAccount, syncPostMetrics };
