import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { env } from '../config/env.js';
import { query, one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { sha256 } from '../utils/crypto.js';
import { ah, HttpError } from '../utils/http.js';
import { zonedToUtc, fmtInTz } from '../utils/time.js';
import { importFromUrl } from '../services/media.service.js';
import { createPost } from '../services/posts.service.js';
import { logActivity, notify } from '../services/activity.js';
import { detectClient, clientLabel } from '../services/aiClients.js';

/**
 * AI connector (MCP over Streamable HTTP, stateless). Works with any MCP client: ChatGPT, Claude, Lovable, Cursor, ...
 * Add it in the tool as a custom connector / MCP server: URL = {PUBLIC_API_URL}/mcp/<key>, no authentication.
 * The key in the URL identifies the workspace; it is created and revoked under Integrations.
 * The tool names itself in the MCP handshake; that is stored on the link so the app can show which tool is connected.
 */

const appLink = (path) => `${env.APP_URL.replace(/\/$/, '')}${path}`;
const text = (t, structured) => ({ content: [{ type: 'text', text: t }], ...(structured && { structuredContent: structured }) });
const fail = (t) => ({ isError: true, content: [{ type: 'text', text: t }] });

/** "2027-01-15T18:30:00+05:30", "2027-01-15 18:30" (workspace time zone) or "2027-01-15" (default 18:00). */
function parseWhen(input, tz) {
  const s = String(input).trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  return zonedToUtc(m[1], m[2] ? `${m[2].padStart(2, '0')}:${m[3]}` : '18:00', tz);
}

const fileRef = z.union([
  z.string().url(),
  z.object({ download_url: z.string().url(), file_id: z.string().optional(), name: z.string().optional() }).passthrough(),
]);

function buildServer(key) {
  const ws = { id: key.workspace_id, name: key.workspace_name, tz: key.timezone };
  const tool = clientLabel(key); // "ChatGPT", "Claude", ...
  const server = new McpServer({ name: 'postpilot', version: '1.0.0' });

  server.registerTool('list_accounts', {
    title: 'List connected accounts',
    description: 'Lists the social accounts connected in this PostPilot workspace (Instagram, YouTube), with the workspace time zone.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const accounts = await query(
      "SELECT id, platform, username, display_name, status, followers_count FROM social_accounts WHERE workspace_id = ? AND status <> 'revoked' ORDER BY platform, username",
      [ws.id]);
    const lines = accounts.map((a) => `- ${a.platform}: ${a.platform === 'instagram' ? '@' : ''}${a.username}${a.status !== 'active' ? ' (needs reconnecting)' : ''}`);
    return text(`Workspace "${ws.name}" (time zone ${ws.tz}).\n${lines.join('\n') || 'No accounts connected yet.'}`, { workspace: ws.name, timezone: ws.tz, accounts });
  });

  server.registerTool('create_instagram_post', {
    title: 'Send an Instagram post to PostPilot',
    description: [
      'Creates an Instagram post in PostPilot from content written or generated in this chat.',
      'By default it is saved as a DRAFT for the team to review; set status "schedule" with schedule_at to schedule it.',
      'Attach images/videos with `images` (files from this chat) or `media_urls` (public links). Instagram needs at least one image or video before it can be scheduled.',
      'post_type: feed = 1 image, carousel = 2-10 images/videos, reel = 1 video, story = 1 image or video.',
      'Caption max 2,200 characters and 30 hashtags. Call once per post.',
    ].join(' '),
    inputSchema: {
      caption: z.string().max(2200).describe('Post caption, including hashtags'),
      post_type: z.enum(['feed', 'carousel', 'reel', 'story']).optional().describe('Defaults to feed (or carousel when several images are given)'),
      images: z.array(fileRef).max(10).optional().describe('Image or video files from the conversation'),
      media_urls: z.array(z.string().url()).max(10).optional().describe('Public URLs of images (JPG/PNG/WEBP) or videos (MP4/MOV)'),
      first_comment: z.string().max(2200).optional().describe('Posted as the first comment right after publishing'),
      accounts: z.array(z.string()).optional().describe('Instagram usernames to post to. Omit when the workspace has only one.'),
      status: z.enum(['draft', 'schedule']).optional().describe('draft (default) or schedule'),
      schedule_at: z.string().optional().describe('Go-live time, e.g. "2027-01-15 18:30" in the workspace time zone, or ISO 8601 with offset'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    _meta: { 'openai/fileParams': ['images'] },
  }, async (args) => {
    const igAccounts = await query("SELECT id, username, status FROM social_accounts WHERE workspace_id = ? AND platform = 'instagram' AND status <> 'revoked'", [ws.id]);
    if (!igAccounts.length) return fail('No Instagram account is connected in PostPilot yet. Connect one under Accounts first.');

    let targets = igAccounts;
    if (args.accounts?.length) {
      const wanted = args.accounts.map((u) => u.replace(/^@/, '').toLowerCase());
      targets = igAccounts.filter((a) => wanted.includes(a.username.toLowerCase()));
      const unknown = wanted.filter((u) => !targets.some((a) => a.username.toLowerCase() === u));
      if (unknown.length) return fail(`Unknown Instagram account(s): ${unknown.join(', ')}. Connected: ${igAccounts.map((a) => '@' + a.username).join(', ')}`);
    } else if (igAccounts.length > 1) {
      return fail(`This workspace has several Instagram accounts (${igAccounts.map((a) => '@' + a.username).join(', ')}). Say which one(s) to use in "accounts".`);
    }

    // Bring the media into the library (Instagram needs a public JPEG/MP4 on our side).
    const sources = [
      ...(args.images || []).map((f) => (typeof f === 'string' ? { url: f } : { url: f.download_url, name: f.name })),
      ...(args.media_urls || []).map((url) => ({ url })),
    ];
    const media = [];
    for (const [i, s] of sources.entries()) {
      try {
        media.push(await importFromUrl(ws.id, key.created_by, s.url, s.name || `${key.client || 'ai'}-${Date.now()}-${i + 1}`));
      } catch (err) {
        return fail(`Could not import media ${i + 1}: ${err.message}`);
      }
    }

    const postType = args.post_type || (media.length > 1 ? 'carousel' : media[0]?.kind === 'video' ? 'reel' : 'feed');
    let action = args.status === 'schedule' ? 'schedule' : 'draft';
    const notes = [];
    if (action === 'schedule' && !key.can_schedule) { action = 'draft'; notes.push('This connector link may only create drafts, so it was saved as a draft.'); }

    let scheduledAt = null;
    if (args.schedule_at) {
      const at = parseWhen(args.schedule_at, ws.tz);
      if (!at) return fail(`Could not read the date "${args.schedule_at}". Use e.g. "2027-01-15 18:30".`);
      scheduledAt = at.toISOString();
    }
    if (action === 'schedule' && !scheduledAt) return fail('To schedule, give schedule_at (e.g. "2027-01-15 18:30"). Or leave status as draft.');

    const body = {
      postType, caption: args.caption || '', firstComment: args.first_comment || null, options: null, title: null,
      mediaIds: media.map((m) => m.id), accountIds: targets.map((a) => a.id), action, scheduledAt, timezone: ws.tz, label: tool.slice(0, 40), color: null,
    };
    const base = { workspaceId: ws.id, userId: key.created_by, source: key.client === 'chatgpt' ? 'chatgpt' : 'ai', logMeta: { connector: key.name, tool } };
    let post;
    try {
      post = await createPost({ ...base, body });
    } catch (err) {
      if (!(err instanceof HttpError) || err.status !== 422) throw err;
      // Keep the content: save it as a draft and say what to fix.
      post = await createPost({ ...base, body: { ...body, action: 'draft' } });
      notes.push(`Saved as a draft instead of scheduling because: ${(err.details?.problems || [err.message]).join(' ')}`);
    }

    const where = targets.map((a) => '@' + a.username).join(', ');
    const when = post.scheduled_at ? fmtInTz(new Date(post.scheduled_at), ws.tz) : null;
    const summary = post.status === 'scheduled'
      ? `Scheduled ${postType} post #${post.id} for ${where} at ${when} (${ws.tz}).`
      : `Saved ${postType} post #${post.id} as a draft for ${where}${when ? `, planned for ${when}` : ''}.`;
    if (!media.length) notes.push('No image or video was attached; add one in PostPilot before scheduling.');

    // Tell the team at once: who (the person whose connector link the tool used) did what, with which tool.
    const owner = key.created_by ? await one('SELECT name FROM users WHERE id = ?', [key.created_by]) : null;
    const snippet = (args.caption || '').split('\n')[0].slice(0, 80);
    await notify(ws.id, {
      level: 'info',
      title: `${owner?.name || 'Someone'} ${post.status === 'scheduled' ? 'scheduled' : 'drafted'} a ${postType} with ${tool}`,
      body: `${where || 'No profile'}${when ? ` · ${when}` : ''}${snippet ? ` · ${snippet}` : ''}`,
      link: `/app/posts?open=${post.id}`,
    });
    const link = appLink(`/app/posts?open=${post.id}`);
    return text(`${summary}\n${notes.join('\n')}\nOpen in PostPilot: ${link}`.trim(), {
      post_id: post.id, status: post.status, post_type: postType, scheduled_at: post.scheduled_at, accounts: targets.map((a) => a.username),
      media_count: media.length, url: link, notes,
    });
  });

  server.registerTool('list_posts', {
    title: 'List planned posts',
    description: 'Lists drafts and scheduled posts in PostPilot between two dates, so you can plan around what is already booked.',
    inputSchema: {
      from: z.string().optional().describe('Start date YYYY-MM-DD (default today)'),
      to: z.string().optional().describe('End date YYYY-MM-DD (default 14 days from today)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ from, to }) => {
    const start = from ? parseWhen(`${from} 00:00`, ws.tz) : new Date();
    const end = to ? parseWhen(`${to} 23:59`, ws.tz) : new Date(Date.now() + 14 * 864e5);
    if (!start || !end) return fail('Use dates like 2027-01-15.');
    const rows = await query(
      `SELECT p.id, p.status, p.post_type, p.title, LEFT(p.caption, 120) AS caption, p.scheduled_at,
              (SELECT GROUP_CONCAT(a.username) FROM post_targets t JOIN social_accounts a ON a.id = t.social_account_id WHERE t.post_id = p.id) AS accounts
         FROM posts p WHERE p.workspace_id = ? AND p.status IN ('draft','scheduled','publishing') AND p.scheduled_at BETWEEN ? AND ?
        ORDER BY p.scheduled_at LIMIT 100`, [ws.id, start, end]);
    const lines = rows.map((p) => `- #${p.id} ${fmtInTz(new Date(p.scheduled_at), ws.tz)} · ${p.status} · ${p.post_type} · ${p.accounts || 'no account'} · ${p.title || p.caption || ''}`);
    return text(lines.length ? lines.join('\n') : 'Nothing planned in that range.', { posts: rows });
  });

  server.registerTool('get_best_times', {
    title: 'Best times to post',
    description: 'Best days and hours to post for this workspace, learned from past results (or common Instagram guidance if there is not enough data yet).',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const rows = await query(
      `SELECT t.published_at, t.metrics FROM post_targets t JOIN posts p ON p.id = t.post_id
        WHERE p.workspace_id = ? AND t.status = 'published' AND t.metrics IS NOT NULL LIMIT 500`, [ws.id]);
    if (rows.length < 8) {
      return text(`Not enough history yet; common Instagram guidance (${ws.tz}): Mon 11:00, Tue 13:00, Wed 19:00, Thu 12:00, Fri 18:00, Sat 10:00, Sun 20:00.`);
    }
    const fmt = new Intl.DateTimeFormat('en-US', { timeZone: ws.tz, weekday: 'long', hour: 'numeric', hour12: false });
    const b = new Map();
    for (const r of rows) {
      const m = typeof r.metrics === 'string' ? JSON.parse(r.metrics) : r.metrics;
      const p = Object.fromEntries(fmt.formatToParts(new Date(r.published_at)).map((x) => [x.type, x.value]));
      const k = `${p.weekday} ${String(+p.hour % 24).padStart(2, '0')}:00`;
      const rate = m.reach ? ((m.likes || 0) + (m.comments || 0) + (m.saved || 0) + (m.shares || 0)) / m.reach : 0;
      const v = b.get(k) || { s: 0, n: 0 }; v.s += rate; v.n += 1; b.set(k, v);
    }
    const best = [...b.entries()].map(([k, v]) => [k, v.s / v.n]).sort((x, y) => y[1] - x[1]).slice(0, 7);
    return text(`Best slots from ${rows.length} posts (${ws.tz}):\n${best.map(([k, r]) => `- ${k} (${(r * 100).toFixed(1)}% engagement)`).join('\n')}`);
  });

  return server;
}

export function mcpRouter() {
  const router = Router();
  router.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

  router.post('/:key', ah(async (req, res) => {
    const key = await one(
      `SELECT k.*, w.name AS workspace_name, w.timezone FROM api_keys k JOIN workspaces w ON w.id = k.workspace_id
        WHERE k.key_hash = ? AND k.kind = 'connector' AND k.revoked_at IS NULL AND w.suspended_at IS NULL`, [sha256(req.params.key)]);
    if (!key) return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'This PostPilot connector link is invalid or was revoked.' }, id: null });
    if (!key.last_used_at || Date.now() - new Date(key.last_used_at).getTime() > 3600_000) {
      await logActivity({ workspaceId: key.workspace_id, userId: key.created_by, category: 'integration', action: 'connector.used', entityType: 'api_key', entityId: key.id, summary: `Connector "${key.name}" called from ${req.get('user-agent')?.slice(0, 60) || 'an MCP client'}`, req });
    }
    query('UPDATE api_keys SET last_used_at = NOW(3) WHERE id = ?', [key.id]).catch(() => {});

    // The handshake says which tool this is. Remember it, so the app shows the right logo and posts get the right label.
    const init = [req.body].flat().find((m) => m?.method === 'initialize');
    if (init) {
      const clientName = String(init.params?.clientInfo?.name || '').trim().slice(0, 80) || null;
      const client = detectClient(clientName, req.get('user-agent')) || key.client || 'other';
      await query('UPDATE api_keys SET client = ?, client_name = COALESCE(?, client_name), connected_at = NOW(3) WHERE id = ?', [client, clientName, key.id]);
      if (!key.connected_at || client !== key.client) {
        await logActivity({ workspaceId: key.workspace_id, userId: key.created_by, category: 'integration', action: 'connector.connected', entityType: 'api_key', entityId: key.id, summary: `${clientLabel({ client, client_name: clientName })} connected through connector "${key.name}"`, meta: { client, clientName }, req });
      }
      Object.assign(key, { client, client_name: clientName || key.client_name });
    }

    const server = buildServer(key);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error({ err }, 'MCP request failed');
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
    }
  }));

  const notAllowed = (_req, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
  router.get('/:key', notAllowed);
  router.delete('/:key', notAllowed);
  return router;
}
