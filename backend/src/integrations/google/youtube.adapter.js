import * as g from './google.api.js';
import { GoogleError } from './google.api.js';

const CHUNK = 16 * 1024 * 1024; // multiple of 256 KB, as YouTube requires
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** YouTube content rules. Returns a list of problems (empty = OK). */
function validate({ postType, title = '', caption = '', options, media = [] }) {
  const errors = [];
  if (postType !== 'video') errors.push('Choose "Video" as the post type for YouTube.');
  if (media.length !== 1 || media[0]?.kind !== 'video') errors.push('A YouTube post takes exactly one video.');
  if (!title.trim()) errors.push('Add a video title.');
  if (title.length > 100) errors.push('YouTube titles can be at most 100 characters.');
  if (/[<>]/.test(title + caption)) errors.push('YouTube does not allow < or > in the title or description.');
  if (Buffer.byteLength(caption, 'utf8') > 5000) errors.push('The description is over YouTube\'s 5,000-byte limit.');
  const tagChars = (options?.tags || []).join(',').length;
  if (tagChars > 500) errors.push('Tags add up to more than 500 characters.');
  return errors;
}

/** Read the video bytes in fixed chunks from a web stream. */
async function* chunks(stream) {
  const reader = stream.getReader();
  let buf = Buffer.alloc(0);
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf = Buffer.concat([buf, Buffer.from(value)]);
    while (buf.length >= CHUNK) { yield buf.subarray(0, CHUNK); buf = buf.subarray(CHUNK); }
    if (done) break;
  }
  if (buf.length) yield buf;
}

async function bytesFor(media, account, token) {
  if (media.source === 'drive') {
    const res = await g.downloadDriveFile(token, media.drive_file_id);
    return { stream: res.body, size: Number(res.headers.get('content-length')) || media.size_bytes, mimeType: media.mime_type };
  }
  const res = await fetch(media.url, { signal: AbortSignal.timeout(600_000) });
  if (!res.ok) throw new GoogleError(`Could not read the video file (HTTP ${res.status})`, { retryable: true });
  return { stream: res.body, size: Number(res.headers.get('content-length')) || media.size_bytes, mimeType: media.mime_type };
}

/**
 * Upload the video. If the go-live time is still ahead, it is uploaded private with YouTube's
 * publishAt, and YouTube flips it public at exactly that time.
 */
async function publish({ account, post, target, media, step }) {
  const video = media[0];
  const opts = post.options ? (typeof post.options === 'string' ? JSON.parse(post.options) : post.options) : {};
  const privacy = opts.privacy || 'public';
  const goLive = post.scheduled_at ? new Date(post.scheduled_at) : null;
  const useSchedule = privacy === 'public' && goLive && goLive.getTime() - Date.now() > 2 * 60_000;
  const description = target.caption_override ?? post.caption ?? '';

  const metadata = {
    snippet: { title: post.title, description, tags: opts.tags?.length ? opts.tags : undefined, categoryId: opts.categoryId || '22' },
    status: {
      privacyStatus: useSchedule ? 'private' : privacy,
      publishAt: useSchedule ? goLive.toISOString() : undefined,
      selfDeclaredMadeForKids: Boolean(opts.madeForKids),
    },
  };

  if (account.is_simulated) {
    await step('youtube_upload_start', async () => { await sleep(300); return { message: `Simulated upload of ${video.original_name}`, data: metadata }; });
    await step('youtube_upload', async () => { await sleep(600); return { message: 'Simulated: 100% uploaded' }; });
    if (/#fail\b/i.test(`${post.title} ${post.caption}`)) {
      throw new GoogleError('Simulated failure (title or description contains #fail)', { httpStatus: 400, retryable: target.attempts < 2 });
    }
    const id = `sim${Date.now().toString(36)}`;
    return {
      platformPostId: id, permalink: `https://youtu.be/${id}`, publishedAt: useSchedule ? goLive : null,
      message: useSchedule ? `Uploaded. YouTube makes it public at ${goLive.toISOString()}` : 'Published',
    };
  }

  const token = await g.getAccessToken(account);
  const { stream, size, mimeType } = await bytesFor(video, account, token);
  if (!size) throw new GoogleError('Could not tell the video size; YouTube needs it to upload.');

  const session = await step('youtube_upload_start', async () => ({
    data: { size, mimeType, privacy: metadata.status.privacyStatus, publishAt: metadata.status.publishAt },
    message: `Uploading ${(size / 1e6).toFixed(1)} MB`,
    url: await g.startResumableUpload(token, metadata, { size, mimeType }),
  }));

  let sent = 0;
  let result = null;
  const started = Date.now();
  for await (const chunk of chunks(stream)) {
    const r = await g.uploadChunk(session.url, chunk, sent, size);
    sent += chunk.length;
    if (r.done) result = r.video;
  }
  if (!result) throw new GoogleError('Upload ended before YouTube confirmed the video', { retryable: true });
  await step('youtube_upload', async () => ({ data: { id: result.id, status: result.status }, message: `Uploaded ${(sent / 1e6).toFixed(1)} MB in ${Math.round((Date.now() - started) / 1000)}s` }));

  return {
    platformPostId: result.id,
    permalink: `https://youtu.be/${result.id}`,
    publishedAt: useSchedule ? goLive : null,
    message: useSchedule ? `Uploaded. YouTube makes it public at ${goLive.toISOString()}` : `Live: https://youtu.be/${result.id}`,
  };
}

async function syncAccount(account) {
  if (account.is_simulated) {
    return { followers_count: (account.followers_count || 5400) + Math.floor(Math.random() * 15), media_count: account.media_count };
  }
  const ch = await g.getMyChannel(await g.getAccessToken(account));
  return {
    username: ch.snippet.customUrl || ch.snippet.title, display_name: ch.snippet.title, avatar_url: ch.snippet.thumbnails?.default?.url || null,
    followers_count: Number(ch.statistics.subscriberCount) || 0, media_count: Number(ch.statistics.videoCount) || 0,
  };
}

async function syncPostMetrics(account, target) {
  if (account.is_simulated) {
    const hours = Math.max(1, (Date.now() - new Date(target.published_at).getTime()) / 3.6e6);
    const views = Math.round(220 * Math.log2(hours + 1) + (target.id % 5) * 30);
    return { views, reach: views, likes: Math.round(views * 0.05), comments: Math.round(views * 0.006) };
  }
  const v = await g.getVideoStats(await g.getAccessToken(account), target.platform_post_id);
  const s = v?.statistics || {};
  return { views: Number(s.viewCount) || 0, reach: Number(s.viewCount) || 0, likes: Number(s.likeCount) || 0, comments: Number(s.commentCount) || 0 };
}

export const youtubeAdapter = { validate, publish, syncAccount, syncPostMetrics };
