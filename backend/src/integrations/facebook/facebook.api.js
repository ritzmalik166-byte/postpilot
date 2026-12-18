import { env } from '../../config/env.js';
import { request, InstagramError } from '../instagram/instagram.api.js';

/**
 * Facebook Pages, Messenger, Instagram messaging / comments and Marketing API (read only), all on graph.facebook.com.
 * Uses the same Meta app and the same Facebook Login for Business sign-in as Instagram.
 *
 * Permission used by each group of calls:
 *   pages_show_list            getPages
 *   pages_manage_metadata      subscribeApp
 *   pages_manage_posts         publishFeed / publishPhoto / publishVideo
 *   pages_read_engagement      getPage, getPagePosts, getPost
 *   pages_read_user_content    getComments
 *   pages_manage_engagement    replyToComment, hideComment
 *   pages_messaging            getConversations('messenger'), sendMessage
 *   instagram_manage_messages  getConversations('instagram'), sendMessage
 *   instagram_manage_comments  getIgComments, replyToIgComment, hideIgComment
 *   read_insights              getPageInsight, getPostInsights
 *   ads_read                   getAdAccounts, getCampaigns, getInsights
 * Nothing here creates or edits ads.
 */
export { InstagramError as MetaError };

const G = () => `https://graph.facebook.com/${env.INSTAGRAM_API_VERSION}`;
const get = (path, token, params = {}) => request(`${G()}/${path}`, { params: { ...params, access_token: token } });
const post = (path, token, params = {}) => request(`${G()}/${path}`, { method: 'POST', params: { ...params, access_token: token } });

const PAGE_FIELDS = 'id,name,username,access_token,picture{url},fan_count,followers_count,instagram_business_account{id,username}';

/** Pages this sign-in granted, each with its own Page access token. */
export async function getPages(userToken) {
  const { data } = await get('me/accounts', userToken, { fields: PAGE_FIELDS, limit: 100 });
  const pages = (data.data || []).filter((p) => p.access_token);
  if (pages.length) return pages;
  // Pages owned by a Business Portfolio often don't appear in /me/accounts: read the ids from the token's granular scopes.
  let scopes = [];
  try {
    const { data: dbg } = await request(`${G()}/debug_token`, { params: { input_token: userToken, access_token: `${env.INSTAGRAM_APP_ID}|${env.INSTAGRAM_APP_SECRET}` } });
    scopes = dbg?.data?.granular_scopes || [];
  } catch { return []; }
  const ids = [...new Set(scopes.filter((s) => s.scope.startsWith('pages_')).flatMap((s) => s.target_ids || []))];
  const out = [];
  for (const id of ids) {
    try {
      const { data: pg } = await get(id, userToken, { fields: PAGE_FIELDS });
      if (pg?.access_token) out.push(pg);
    } catch { /* Page not readable with this token */ }
  }
  return out;
}

export const getPage = (pageId, token) => get(pageId, token, { fields: 'id,name,username,picture{url},fan_count,followers_count' });

/** A fresh Page token from the user token (used when the stored Page token stops working). */
export async function getPageToken(pageId, userToken) {
  const { data } = await get(pageId, userToken, { fields: 'access_token' });
  return data.access_token || null;
}

/** Send this Page's comments and messages to the app's webhook. */
export const subscribeApp = (pageId, pageToken) => post(`${pageId}/subscribed_apps`, pageToken, { subscribed_fields: 'feed,messages' });

// ---- Publishing --------------------------------------------------------------

export const publishFeed = (pageId, pageToken, fields) => post(`${pageId}/feed`, pageToken, fields);
export const publishPhoto = (pageId, pageToken, fields) => post(`${pageId}/photos`, pageToken, fields);
export const publishVideo = (pageId, pageToken, fields) =>
  request(`https://graph-video.facebook.com/${env.INSTAGRAM_API_VERSION}/${pageId}/videos`, { method: 'POST', params: { ...fields, access_token: pageToken } });

export const getPost = (postId, token, fields = 'id,permalink_url') => get(postId, token, { fields });
/**
 * False only when Meta says the object is gone (deleted post, media or comment: code 100, subcode 33).
 * Any other error (network, rate limit, token) is thrown, so nothing is removed on a guess.
 */
export async function objectExists(id, token, graph = G()) {
  try {
    await request(`${graph}/${id}`, { params: { fields: 'id', access_token: token } });
    return true;
  } catch (err) {
    if ((err.code === 100 && (err.subcode === 33 || /does not exist|unsupported get request/i.test(err.message))) || err.httpStatus === 404) return false;
    throw err;
  }
}

export const getPagePosts = (pageId, pageToken, limit = 10) =>
  get(`${pageId}/feed`, pageToken, { fields: 'id,message,permalink_url,created_time', limit });

// ---- Comments ----------------------------------------------------------------

/** Comments and replies on a Page post, oldest first. */
/** Comments with the commenter's photo; falls back to no photo if Meta refuses the picture field. */
export const getComments = (objectId, pageToken, limit = 100) =>
  get(`${objectId}/comments`, pageToken, { fields: 'id,message,from{id,name,picture.type(normal){url}},created_time,parent{id}', filter: 'stream', order: 'chronological', limit })
    .catch(() => get(`${objectId}/comments`, pageToken, { fields: 'id,message,from{id,name},created_time,parent{id}', filter: 'stream', order: 'chronological', limit }));

export const replyToComment = (commentId, pageToken, message) => post(`${commentId}/comments`, pageToken, { message });

export const getIgComments = (mediaId, token, limit = 50) =>
  get(`${mediaId}/comments`, token, { fields: 'id,text,username,timestamp,from{id,username},replies{id,text,username,timestamp,from{id,username}}', limit });

export const replyToIgComment = (commentId, token, message) => post(`${commentId}/replies`, token, { message });

/** Hide or show a comment. A hidden comment stays visible to its author and their friends, but not to anyone else. */
export const hideComment = (commentId, pageToken, hidden) => post(commentId, pageToken, { is_hidden: hidden ? 'true' : 'false' });
export const hideIgComment = (commentId, token, hidden) => post(commentId, token, { hide: hidden ? 'true' : 'false' });

// ---- Direct messages (Messenger and Instagram) ---------------------------------

/** platform: 'messenger' | 'instagram'. Both are read through the Page. */
export const getConversations = (pageId, pageToken, platform, limit = 20) =>
  get(`${pageId}/conversations`, pageToken, {
    platform, limit,
    fields: 'id,updated_time,participants,messages.limit(20){id,message,from,created_time}',
  });

/** A reply to someone who wrote first. messaging_type RESPONSE is only accepted within 24 hours of their last message. */
export const sendMessage = (pageId, pageToken, recipientId, text) =>
  post(`${pageId}/messages`, pageToken, {
    recipient: JSON.stringify({ id: recipientId }),
    message: JSON.stringify({ text }),
    messaging_type: 'RESPONSE',
  });

/** Name and photo of a person who messaged the Page or Instagram account (Messenger PSID or Instagram IGSID). */
export async function getProfile(scopedId, pageToken) {
  for (const fields of ['name,username,profile_pic', 'name,profile_pic', 'name,username']) {
    try {
      const { data } = await get(scopedId, pageToken, { fields });
      return { name: data.name || data.username || null, avatar: data.profile_pic || null };
    } catch { /* try the next field set */ }
  }
  return { name: null, avatar: null };
}

/**
 * Profile photo of an Instagram professional (business / creator) account, looked up by username through
 * our own account (business_discovery). Personal accounts are not shared by Meta: returns null.
 */
export async function getIgProfilePhoto(ourIgUserId, username, token) {
  if (!username || !/^[A-Za-z0-9._]{1,30}$/.test(username)) return null;
  try {
    const { data } = await get(ourIgUserId, token, { fields: `business_discovery.username(${username}){profile_picture_url}` });
    return data.business_discovery?.profile_picture_url || null;
  } catch { return null; }
}

export const getProfileName = async (scopedId, pageToken) => {
  try {
    const { data } = await get(scopedId, pageToken, { fields: 'name,username' });
    return data.name || data.username || null;
  } catch { return null; }
};

// ---- Insights ----------------------------------------------------------------

export const getPageInsight = (pageId, pageToken, metric, { since, until }) =>
  get(`${pageId}/insights`, pageToken, { metric, period: 'day', since, until });

export const getPostInsights = (postId, pageToken, metrics) => get(`${postId}/insights`, pageToken, { metric: metrics.join(',') });

// ---- Ads reporting (read only) -------------------------------------------------

/** Permissions of a user token: { scopes: Set, adAccounts: ids granted under ads_read, or null when not restricted }. */
export async function tokenPermissions(userToken) {
  // debug_token gives the ad accounts ticked on the Facebook screen (granular_scopes). If it fails, /me/permissions,
  // read with the user's own token, still says whether ads_read was granted.
  let debugError = null;
  try {
    const { data } = await request(`${G()}/debug_token`, { params: { input_token: userToken, access_token: `${env.INSTAGRAM_APP_ID}|${env.INSTAGRAM_APP_SECRET}` } });
    const d = data?.data || {};
    if (d.scopes) {
      const adsRead = (d.granular_scopes || []).find((s) => s.scope === 'ads_read');
      return { source: 'debug_token', valid: d.is_valid !== false, appId: d.app_id, scopes: new Set(d.scopes), adAccounts: adsRead?.target_ids?.length ? adsRead.target_ids.map(String) : null };
    }
    debugError = d.error?.message || 'debug_token returned no scopes';
  } catch (err) { debugError = err.message; }
  const { data } = await get('me/permissions', userToken);
  const granted = (data?.data || []).filter((p) => p.status === 'granted').map((p) => p.permission);
  return { source: 'me/permissions', debugError, valid: true, scopes: new Set(granted), adAccounts: null };
}

const AD_ACCOUNT_FIELDS = 'account_id,name,currency,account_status,timezone_name';

/**
 * Ad accounts this login may read. With Facebook Login for Business and ads_read only, me/adaccounts can fail with
 * "(#200) Missing Permissions", so the accounts ticked on the Facebook screen (ads_read target_ids) are read one by one
 * with GET act_<id>, which ads_read allows. me/adaccounts is only the fallback when no ids are known.
 */
export async function getAdAccounts(userToken, grantedIds = null) {
  if (grantedIds?.length) {
    const found = await Promise.allSettled(grantedIds.map((id) => get(`act_${id}`, userToken, { fields: AD_ACCOUNT_FIELDS })));
    const accounts = found.filter((r) => r.status === 'fulfilled').map((r) => r.value.data);
    if (accounts.length) return { data: { data: accounts } };
    throw found.find((r) => r.status === 'rejected').reason;
  }
  return get('me/adaccounts', userToken, { fields: AD_ACCOUNT_FIELDS, limit: 100 });
}

export const getCampaigns = (adAccountId, userToken) =>
  get(`act_${adAccountId}/campaigns`, userToken, { fields: 'id,name,status,effective_status,objective', limit: 200 });

export const getInsights = (adAccountId, userToken, { datePreset, level }) =>
  get(`act_${adAccountId}/insights`, userToken, {
    level, date_preset: datePreset, limit: 200,
    fields: `${level === 'campaign' ? 'campaign_id,campaign_name,actions,' : ''}spend,impressions,reach,clicks,ctr,cpc,cpm`,
  });
