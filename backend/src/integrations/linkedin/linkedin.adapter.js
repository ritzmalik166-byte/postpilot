import * as L from './linkedin.api.js';
import { LinkedInError } from './linkedin.api.js';
import { imagesToPdf } from '../../utils/imagesToPdf.js';

export const LI_TEXT_LIMIT = 3000;
export const LI_MAX_IMAGES = 10; // PostPilot attaches at most 10 media to a post
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * LinkedIn rules. "feed" = text only, one image or one video. "carousel" = 2+ images (multi-image post).
 * With options.linkedinDocument the images are joined into a PDF and posted as a document: the swipeable carousel.
 */
function validate({ postType, caption = '', media = [], options = null }) {
  const errors = [];
  const videos = media.filter((m) => m.kind === 'video');
  if (!['feed', 'carousel'].includes(postType)) errors.push('LinkedIn takes a normal post: text, images or one video.');
  if (!caption.trim() && !media.length) errors.push('Write some text or add an image or video.');
  if (caption.length > LI_TEXT_LIMIT) errors.push(`LinkedIn posts can be at most ${LI_TEXT_LIMIT} characters.`);
  if (videos.length && media.length > 1) errors.push('A LinkedIn post takes one video on its own, or images only.');
  if (postType === 'carousel' && (media.length < 2 || videos.length)) errors.push('A multi-image post takes 2 or more images.');
  if (options?.linkedinDocument && (media.length < 2 || videos.length)) errors.push('A swipeable carousel takes 2 or more images, and no video.');
  if (media.length > LI_MAX_IMAGES) errors.push(`At most ${LI_MAX_IMAGES} images.`);
  for (const m of media) {
    if (m.kind === 'image' && !/^image\/(jpeg|png|gif)$/.test(m.mime_type || '')) errors.push(`${m.original_name}: LinkedIn takes JPG, PNG or GIF images.`);
    if (m.kind === 'video' && m.duration_ms && (m.duration_ms < 3000 || m.duration_ms > 30 * 60_000)) errors.push('LinkedIn videos must be 3 seconds to 30 minutes long.');
  }
  return errors;
}

/** Wait until LinkedIn has processed the video (usually under a minute). */
async function waitForVideo(token, videoUrn, step) {
  const deadline = Date.now() + 8 * 60_000;
  for (let i = 0; Date.now() < deadline; i += 1) {
    const status = await L.videoStatus(token, videoUrn);
    if (status === 'AVAILABLE') return step('linkedin_video_ready', async () => ({ message: 'LinkedIn finished processing the video' }));
    if (status === 'PROCESSING_FAILED') throw new LinkedInError('LinkedIn could not process this video. Try MP4 (H.264 + AAC).', { retryable: false });
    await sleep(Math.min(5000 + i * 2000, 20_000));
  }
  throw new LinkedInError('LinkedIn is still processing the video. Will try again shortly.', { retryable: true });
}

/** Wait until LinkedIn has turned the PDF into slides (usually a few seconds). A status read that fails is not fatal. */
async function waitForDocument(token, documentUrn) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    let status = null;
    try { status = await L.documentStatus(token, documentUrn); } catch { return; }
    if (status === 'AVAILABLE') return;
    if (status === 'PROCESSING_FAILED') throw new LinkedInError('LinkedIn could not process the carousel PDF.', { retryable: false });
    await sleep(3000);
  }
  throw new LinkedInError('LinkedIn is still processing the carousel. Will try again shortly.', { retryable: true });
}

async function publish({ account, post, target, media, step, saveContainer }) {
  const text = target.caption_override ?? post.caption ?? '';
  const author = L.authorUrn(account.external_id);
  const options = typeof post.options === 'string' ? JSON.parse(post.options) : post.options;

  if (account.is_simulated) {
    if (media.length) await step('linkedin_upload', async () => { await sleep(400); return { message: options?.linkedinDocument && media.length > 1 ? `Simulated carousel PDF of ${media.length} slides` : `Simulated upload of ${media.length} file(s)` }; });
    await step('linkedin_post', async () => { await sleep(300); return { message: 'Simulated post created', data: { author, text: L.toCommentary(text) } }; });
    if (/#fail\b/i.test(text)) throw new LinkedInError('Simulated failure (text contains #fail)', { httpStatus: 400, retryable: target.attempts < 2 });
    const urn = `urn:li:share:sim${Date.now()}`;
    return { platformPostId: urn, permalink: null, message: 'Published (demo)' };
  }

  const token = await L.getAccessToken(account);
  let content = null;
  const video = media.find((m) => m.kind === 'video');
  const asDocument = Boolean(options?.linkedinDocument) && !video && media.length > 1;

  if (video) {
    // A video uploaded on an earlier attempt is reused, so a retry does not upload it again.
    let videoUrn = String(target.container_id || '').startsWith('urn:li:video:') ? target.container_id : null;
    if (!videoUrn) {
      const up = await step('linkedin_video_upload', async () => {
        const r = await L.uploadVideo(token, author, video.url);
        return { message: `Uploaded ${(r.size / 1e6).toFixed(1)} MB`, data: { video: r.video }, video: r.video };
      });
      videoUrn = up.video;
      await saveContainer(videoUrn);
    }
    await waitForVideo(token, videoUrn, step);
    content = { media: { id: videoUrn, title: (post.title || text.split('\n')[0] || 'Video').slice(0, 200) } };
  } else if (asDocument) {
    // A PDF uploaded on an earlier attempt is reused, so a retry does not upload it again.
    let documentUrn = String(target.container_id || '').startsWith('urn:li:document:') ? target.container_id : null;
    if (!documentUrn) {
      const up = await step('linkedin_document_upload', async () => {
        const images = [];
        for (const m of media) images.push(await L.readBytes(m.url));
        const pdf = await imagesToPdf(images);
        const document = await L.uploadDocument(token, author, pdf);
        return { message: `Carousel PDF uploaded: ${media.length} slides, ${(pdf.length / 1e6).toFixed(1)} MB`, data: { document }, document };
      });
      documentUrn = up.document;
      await saveContainer(documentUrn);
    }
    await waitForDocument(token, documentUrn);
    content = { media: { id: documentUrn, title: (post.title || text.split('\n')[0] || 'Carousel').trim().slice(0, 100) || 'Carousel' } };
  } else if (media.length) {
    const ids = [];
    for (const [i, m] of media.entries()) {
      const r = await step('linkedin_image_upload', async () => {
        const image = await L.uploadImage(token, author, m.url);
        return { message: `Image ${i + 1} of ${media.length} uploaded`, data: { image }, image };
      });
      ids.push(r.image);
    }
    content = ids.length === 1
      ? { media: { id: ids[0], altText: (media[0].original_name || '').slice(0, 120) } }
      : { multiImage: { images: ids.map((id, i) => ({ id, altText: (media[i].original_name || '').slice(0, 120) })) } };
  }

  const created = await step('linkedin_post', async () => {
    const r = await L.createPost(token, { author, text, content });
    return { ...r, message: 'Post created', data: { urn: r.urn } };
  });
  if (!created.urn) throw new LinkedInError('LinkedIn accepted the post but did not return its id.', { retryable: false });
  return { platformPostId: created.urn, permalink: L.permalink(created.urn), message: `Live: ${L.permalink(created.urn)}` };
}

async function syncAccount(account) {
  if (account.is_simulated) return { followers_count: (account.followers_count || 850) + Math.floor(Math.random() * 6), media_count: account.media_count };
  if (!String(account.external_id).startsWith('org:')) return {};
  const token = await L.getAccessToken(account);
  const p = await L.getPage(token, account.external_id.slice(4));
  return { display_name: p.name, username: p.vanity || p.name, ...(p.followers != null ? { followers_count: p.followers } : {}) };
}

async function syncPostMetrics(account, target) {
  if (account.is_simulated) {
    const hours = Math.max(1, (Date.now() - new Date(target.published_at).getTime()) / 3.6e6);
    const impressions = Math.round(140 * Math.log2(hours + 1) + (target.id % 7) * 12);
    return { impressions, reach: Math.round(impressions * 0.8), likes: Math.round(impressions * 0.03), comments: Math.round(impressions * 0.004), shares: Math.round(impressions * 0.002) };
  }
  return L.postStats(await L.getAccessToken(account), account.external_id, target.platform_post_id);
}

export const linkedinAdapter = { validate, publish, syncAccount, syncPostMetrics };
