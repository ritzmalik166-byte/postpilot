import { env } from '../config/env.js';
import { query, one } from '../config/db.js';
import { logger } from '../config/logger.js';
import { HttpError } from '../utils/http.js';
import { fmtInTz } from '../utils/time.js';
import { parsePublishDate, titleFromFileName, cleanDescription } from '../utils/publishDate.js';
import { getAccessToken, listDriveVideos } from '../integrations/google/google.api.js';
import { simulatedDriveFiles } from '../integrations/google/drive.simulator.js';
import { upsertDriveMedia } from './media.service.js';
import { createPost } from './posts.service.js';
import { logActivity, notify } from './activity.js';

const hashtags = (text = '') => [...new Set((text.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.slice(1)))].slice(0, 15);

/**
 * Check one watched Drive folder and turn every new video into a YouTube post.
 * The go-live date comes from the file name or Drive description (see utils/publishDate.js).
 * Dated in the future -> scheduled. No date or a past date -> draft, so nobody is surprised.
 */
export async function scanSource(sourceId, { userId = null, req = null } = {}) {
  const src = await one(
    `SELECT d.*, w.timezone FROM drive_sources d JOIN workspaces w ON w.id = d.workspace_id WHERE d.id = ?`, [sourceId]);
  if (!src) throw new HttpError(404, 'Folder not found');
  const account = await one('SELECT * FROM social_accounts WHERE id = ?', [src.social_account_id]);

  const result = { at: new Date().toISOString(), found: 0, imported: 0, scheduled: 0, drafts: 0, items: [], error: null };
  const save = () => query('UPDATE drive_sources SET last_scanned_at = NOW(3), last_result = ? WHERE id = ?', [JSON.stringify({ ...result, items: result.items.slice(0, 20) }), src.id]);

  if (!account || account.status !== 'active') {
    result.error = 'The YouTube channel for this folder needs to be reconnected.';
    await save();
    return result;
  }

  let files;
  try {
    files = account.is_simulated ? simulatedDriveFiles(src.folder_id) : await listDriveVideos(await getAccessToken(account), src.folder_id);
  } catch (err) {
    result.error = `Could not read the Drive folder: ${err.message}`;
    if (err.tokenInvalid) await query("UPDATE social_accounts SET status = 'expired', status_message = ? WHERE id = ?", [err.message.slice(0, 500), account.id]);
    await save();
    return result;
  }
  result.found = files.length;

  for (const f of files) {
    // Claim the file first, so two scans running at once never import it twice.
    const claim = await query(
      "INSERT IGNORE INTO drive_imports (drive_source_id, drive_file_id, file_name, outcome) VALUES (?, ?, ?, 'skipped')",
      [src.id, f.id, f.name.slice(0, 255)]);
    if (!claim.affectedRows) continue;

    const parsed = parsePublishDate({ name: f.name, description: f.description || '', tz: src.timezone, defaultTime: src.default_time });
    const description = cleanDescription(f.description || '');
    let action = 'schedule';
    let reason = parsed ? `Date "${parsed.raw}" from the ${parsed.from}${parsed.timeFromFile ? '' : `, default time ${src.default_time}`}` : null;
    if (!parsed) { action = 'draft'; reason = 'No publish date in the file name or description'; }
    else if (parsed.at.getTime() < Date.now() + 2 * 60_000) { action = 'draft'; reason = `Publish date ${fmtInTz(parsed.at, src.timezone)} has already passed`; }

    try {
      const media = await upsertDriveMedia(src.workspace_id, src.created_by, account.id, f);
      const body = {
        postType: 'video', title: titleFromFileName(f.name, parsed?.raw), caption: description,
        options: { privacy: src.privacy, tags: hashtags(description), categoryId: '22', madeForKids: false },
        mediaIds: [media.id], accountIds: [account.id], action, scheduledAt: parsed ? parsed.at.toISOString() : null,
        timezone: src.timezone, firstComment: null, label: null, color: null,
      };
      const common = { workspaceId: src.workspace_id, userId: userId || src.created_by, source: 'drive', externalRef: `drive:${f.id}`, req };
      const logMeta = { driveFile: f.name, folder: src.folder_name, dateFound: parsed?.raw ?? null, dateFrom: parsed?.from ?? null };
      let post;
      try {
        post = await createPost({ ...common, body, logMeta });
      } catch (err) {
        if (!(err instanceof HttpError) || err.status !== 422) throw err;
        action = 'draft';
        reason = err.message;
        post = await createPost({ ...common, body: { ...body, action: 'draft' }, logMeta });
      }
      await query('UPDATE drive_imports SET post_id = ?, outcome = ?, reason = ? WHERE drive_source_id = ? AND drive_file_id = ?',
        [post.id, action === 'schedule' ? 'scheduled' : 'draft', reason?.slice(0, 300) ?? null, src.id, f.id]);
      result.imported += 1;
      result[action === 'schedule' ? 'scheduled' : 'drafts'] += 1;
      result.items.push({ file: f.name, postId: post.id, outcome: action === 'schedule' ? 'scheduled' : 'draft', reason, scheduledAt: post.scheduled_at });
    } catch (err) {
      logger.error({ err, file: f.name }, 'Drive import failed');
      await query('DELETE FROM drive_imports WHERE drive_source_id = ? AND drive_file_id = ?', [src.id, f.id]); // try again next scan
      result.items.push({ file: f.name, outcome: 'error', reason: err.message });
    }
  }

  await save();
  if (result.imported) {
    await logActivity({
      workspaceId: src.workspace_id, userId, category: 'integration', action: 'drive.imported', entityType: 'drive_source', entityId: src.id,
      summary: `Imported ${result.imported} video(s) from Drive folder "${src.folder_name}": ${result.scheduled} scheduled, ${result.drafts} draft(s)`,
      meta: { items: result.items }, req,
    });
    await notify(src.workspace_id, {
      level: result.drafts ? 'warning' : 'success',
      title: `${result.imported} new video(s) from Google Drive`,
      body: `${result.scheduled} scheduled for YouTube${result.drafts ? `, ${result.drafts} need a date (saved as drafts)` : ''}`,
      link: '/app/posts?status=scheduled,publishing,draft',
    });
  }
  return result;
}

let scanning = false;
/** Called by the scheduler every DRIVE_SCAN_MINUTES. */
export async function scanAllDriveSources() {
  if (scanning) return;
  scanning = true;
  try {
    const due = await query(
      `SELECT id FROM drive_sources WHERE enabled = 1
          AND (last_scanned_at IS NULL OR last_scanned_at < NOW(3) - INTERVAL ? MINUTE)`, [Math.max(1, env.DRIVE_SCAN_MINUTES - 1)]);
    for (const { id } of due) {
      try { await scanSource(id); } catch (err) { logger.error({ err, sourceId: id }, 'Drive scan failed'); }
    }
  } finally {
    scanning = false;
  }
}
