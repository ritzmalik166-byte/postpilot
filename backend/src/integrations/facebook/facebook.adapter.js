import { query } from '../../config/db.js';
import { decrypt, encrypt } from '../../utils/crypto.js';
import * as fb from './facebook.api.js';
import { MetaError } from './facebook.api.js';

export const FB_TEXT_LIMIT = 5000;

/**
 * Facebook Page rules. "feed" = text only or one image, "carousel" = 2 to 10 images, "reel" = one video.
 */
function validate({ postType, caption = '', media = [] }) {
  const errors = [];
  const videos = media.filter((m) => m.kind === 'video');
  if (postType === 'story') return ['Facebook Page stories are not supported yet. Use Post, Carousel or Reel.'];
  if (postType === 'video') return ['"Video" is the YouTube post type. Use Post, Carousel or Reel for a Facebook Page.'];
  if (!caption.trim() && !media.length) errors.push('Write some text or add an image or video.');
  if (caption.length > FB_TEXT_LIMIT) errors.push(`Text is ${caption.length} characters; PostPilot allows ${FB_TEXT_LIMIT}.`);
  if (postType === 'feed' && (media.length > 1 || videos.length)) errors.push('A Facebook post takes text, or text with one image. Use Reel for video or Carousel for several images.');
  if (postType === 'carousel' && (media.length < 2 || media.length > 10 || videos.length)) errors.push('A multi-photo Facebook post takes 2 to 10 images.');
  if (postType === 'reel' && (media.length !== 1 || !videos.length)) errors.push('A Facebook video post takes exactly one video.');
  return errors;
}

/**
 * The Page access token for an account row. Pages publish, reply and message with their own token.
 * If none is stored yet (connected before Page tokens were saved), it is fetched with the user token and saved.
 */
export async function pageToken(account) {
  if (account.page_token_enc) return decrypt(account.page_token_enc);
  const pageId = account.page_id || (account.platform === 'facebook' ? account.external_id : null);
  if (!pageId || !account.access_token_enc) {
    throw new MetaError('This account has no Facebook Page access. Reconnect it under Connections and tick the Page.', { retryable: false });
  }
  const token = await fb.getPageToken(pageId, decrypt(account.access_token_enc));
  if (!token) throw new MetaError('Facebook did not give access to this Page. Reconnect it under Connections.', { retryable: false });
  if (account.id) await query('UPDATE social_accounts SET page_token_enc = ?, page_id = ? WHERE id = ?', [encrypt(token), pageId, account.id]);
  return token;
}

async function publish({ account, post, target, media, step }) {
  const token = await pageToken(account);
  const pageId = account.external_id;
  const message = target.caption_override ?? post.caption ?? '';
  let postId;
  let permalink = null;

  if (post.post_type === 'reel') {
    const { data } = await step('facebook_video', () => fb.publishVideo(pageId, token, { file_url: media[0].url, description: message, title: (post.title || '').slice(0, 250) || undefined }));
    postId = data.id;
    permalink = `https://www.facebook.com/${pageId}/videos/${data.id}`;
  } else if (media.length > 1) {
    const ids = [];
    for (const [i, m] of media.entries()) {
      const { data } = await step(`facebook_photo_${i + 1}`, () => fb.publishPhoto(pageId, token, { url: m.url, published: 'false' }));
      ids.push(data.id);
    }
    const attached = Object.fromEntries(ids.map((id, i) => [`attached_media[${i}]`, JSON.stringify({ media_fbid: id })]));
    const { data } = await step('facebook_post', () => fb.publishFeed(pageId, token, { message, ...attached }));
    postId = data.id;
  } else if (media.length === 1) {
    const { data } = await step('facebook_photo', () => fb.publishPhoto(pageId, token, { url: media[0].url, message }));
    postId = data.post_id || data.id;
  } else {
    const { data } = await step('facebook_post', () => fb.publishFeed(pageId, token, { message }));
    postId = data.id;
  }

  if (!permalink) {
    try {
      const { data } = await fb.getPost(postId, token);
      permalink = data.permalink_url || null;
    } catch { /* the permalink is optional */ }
  }
  if (post.first_comment) {
    try {
      await step('first_comment', () => fb.replyToComment(postId, token, post.first_comment));
    } catch { /* the post is live; a failed first comment is logged but does not fail the publish */ }
  }
  return { platformPostId: postId, permalink };
}

async function syncAccount(account) {
  const { data: p } = await fb.getPage(account.external_id, await pageToken(account));
  return {
    username: p.username || p.name, display_name: p.name, avatar_url: p.picture?.data?.url || null,
    followers_count: p.followers_count ?? p.fan_count ?? null,
  };
}

async function syncPostMetrics(account, target) {
  const token = await pageToken(account);
  const out = {};
  try {
    const { data } = await fb.getPost(target.platform_post_id, token, 'likes.summary(true).limit(0),comments.summary(true).limit(0),shares');
    out.likes = data.likes?.summary?.total_count ?? 0;
    out.comments = data.comments?.summary?.total_count ?? 0;
    out.shares = data.shares?.count ?? 0;
  } catch { /* videos don't expose every field */ }
  try {
    const { data } = await fb.getPostInsights(target.platform_post_id, token, ['post_impressions_unique']);
    const reach = data.data?.[0]?.values?.[0]?.value;
    if (reach != null) out.reach = reach;
  } catch { /* insights need 100+ Page likes and are not available for every post type */ }
  return out;
}

export const facebookAdapter = { validate, publish, syncAccount, syncPostMetrics };
