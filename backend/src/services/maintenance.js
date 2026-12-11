import { query } from '../config/db.js';
import { expirePlans } from './billing.service.js';
import { logger } from '../config/logger.js';
import { encrypt, decrypt } from '../utils/crypto.js';
import { getAdapter } from '../platforms/index.js';
import { refreshToken } from '../integrations/instagram/instagram.api.js';
import { getAccessToken as linkedinToken } from '../integrations/linkedin/linkedin.api.js';
import { logActivity, notify } from './activity.js';
import { syncAccountInbox } from './inbox.service.js';

/** Instagram long-lived tokens last 60 days; refresh any expiring within 10 days. */
async function refreshTokens() {
  const rows = await query(
    `SELECT id, workspace_id, username, access_token_enc FROM social_accounts
      WHERE platform IN ('instagram','facebook') AND status = 'active' AND is_simulated = 0
        AND token_expires_at < NOW(3) + INTERVAL 10 DAY`
  );
  for (const a of rows) {
    try {
      const { accessToken, expiresIn } = await refreshToken(decrypt(a.access_token_enc));
      await query(
        'UPDATE social_accounts SET access_token_enc = ?, token_expires_at = NOW(3) + INTERVAL ? SECOND WHERE id = ?',
        [encrypt(accessToken), expiresIn, a.id]
      );
      await logActivity({ workspaceId: a.workspace_id, category: 'account', action: 'account.token_refreshed', entityType: 'social_account', entityId: a.id, summary: `Access token renewed for @${a.username}` });
    } catch (err) {
      await query(`UPDATE social_accounts SET status = 'expired', status_message = ? WHERE id = ?`, [err.message.slice(0, 500), a.id]);
      await notify(a.workspace_id, { level: 'warning', title: `Reconnect @${a.username}`, body: 'Its Meta access could not be renewed.', link: '/app/accounts' });
      await logActivity({ workspaceId: a.workspace_id, category: 'account', action: 'account.token_expired', entityType: 'social_account', entityId: a.id, summary: `Token refresh failed for @${a.username}: ${err.message}` });
    }
  }
}

/**
 * LinkedIn access tokens last 60 days. Apps with a refresh token renew them quietly;
 * without one, the account is flagged when the token runs out so the team can reconnect.
 */
async function refreshLinkedInTokens() {
  const rows = await query(
    `SELECT * FROM social_accounts WHERE platform = 'linkedin' AND status = 'active' AND is_simulated = 0
        AND token_expires_at < NOW(3) + INTERVAL 10 DAY`
  );
  for (const a of rows) {
    const label = a.display_name || a.username;
    if (!a.refresh_token_enc) {
      if (new Date(a.token_expires_at) > new Date()) continue;
      await query(`UPDATE social_accounts SET status = 'expired', status_message = 'LinkedIn sign-in expired after 60 days' WHERE id = ?`, [a.id]);
      await notify(a.workspace_id, { level: 'warning', title: `Reconnect ${label} on LinkedIn`, body: 'Its 60-day LinkedIn sign-in has run out.', link: '/app/accounts' });
      continue;
    }
    try {
      a.token_expires_at = new Date(0); // force a refresh
      await linkedinToken(a);
      await logActivity({ workspaceId: a.workspace_id, category: 'account', action: 'account.token_refreshed', entityType: 'social_account', entityId: a.id, summary: `Access token renewed for LinkedIn ${label}` });
    } catch (err) {
      if (!err.tokenInvalid) { logger.warn({ err: err.message, accountId: a.id }, 'LinkedIn token refresh failed'); continue; }
      await query(`UPDATE social_accounts SET status = 'expired', status_message = ? WHERE id = ?`, [err.message.slice(0, 500), a.id]);
      await notify(a.workspace_id, { level: 'warning', title: `Reconnect ${label} on LinkedIn`, body: 'Its LinkedIn access could not be renewed.', link: '/app/accounts' });
    }
  }
}

/** Profile counts + one follower snapshot per account per day. */
export async function syncAccount(account) {
  const fields = await getAdapter(account.platform).syncAccount(account);
  const keys = Object.keys(fields);
  if (keys.length) {
    await query(`UPDATE social_accounts SET ${keys.map((k) => `${k} = ?`).join(', ')}, last_synced_at = NOW(3) WHERE id = ?`, [...keys.map((k) => fields[k]), account.id]);
  }
  await query(
    `INSERT INTO account_snapshots (social_account_id, snapshot_date, followers_count, following_count, media_count)
     VALUES (?, UTC_DATE(), ?, ?, ?)
     ON DUPLICATE KEY UPDATE followers_count = VALUES(followers_count), following_count = VALUES(following_count), media_count = VALUES(media_count)`,
    [account.id, fields.followers_count ?? null, fields.following_count ?? null, fields.media_count ?? null]
  );
}

async function syncAccounts() {
  const rows = await query(
    `SELECT * FROM social_accounts WHERE status = 'active' AND (last_synced_at IS NULL OR last_synced_at < NOW(3) - INTERVAL 6 HOUR)`
  );
  for (const a of rows) {
    try { await syncAccount(a); } catch (err) { logger.warn({ err: err.message, accountId: a.id }, 'Account sync failed'); }
  }
}

/** Post insights for the last 30 days, refreshed every 6 hours. */
async function syncPostMetrics() {
  const rows = await query(
    `SELECT t.*, p.post_type, a.platform, a.access_token_enc, a.refresh_token_enc, a.page_id, a.page_token_enc, a.token_expires_at, a.is_simulated, a.external_id
       FROM post_targets t JOIN posts p ON p.id = t.post_id JOIN social_accounts a ON a.id = t.social_account_id
      WHERE t.status = 'published' AND a.status = 'active' AND t.published_at > NOW(3) - INTERVAL 30 DAY
        AND (t.metrics_synced_at IS NULL OR t.metrics_synced_at < NOW(3) - INTERVAL 6 HOUR)
      LIMIT 200`
  );
  for (const t of rows) {
    try {
      const metrics = await getAdapter(t.platform).syncPostMetrics(
        { id: t.social_account_id, access_token_enc: t.access_token_enc, refresh_token_enc: t.refresh_token_enc, token_expires_at: t.token_expires_at,
          page_id: t.page_id, page_token_enc: t.page_token_enc, platform: t.platform,
          is_simulated: Boolean(t.is_simulated), external_id: t.external_id },
        t, { post_type: t.post_type }
      );
      await query('UPDATE post_targets SET metrics = ?, metrics_synced_at = NOW(3) WHERE id = ?', [JSON.stringify(metrics), t.id]);
    } catch (err) {
      logger.warn({ err: err.message, targetId: t.id }, 'Metrics sync failed');
    }
  }
}

/** Safety net behind the Meta webhooks: pull recent comments and messages for Pages and their Instagram accounts. */
async function syncInboxes() {
  const rows = await query(
    `SELECT a.* FROM social_accounts a JOIN workspaces w ON w.id = a.workspace_id
      WHERE a.status = 'active' AND a.is_simulated = 0 AND w.suspended_at IS NULL
        AND (a.platform = 'facebook' OR (a.platform = 'instagram' AND a.page_id IS NOT NULL)) LIMIT 200`
  );
  for (const a of rows) {
    try { await syncAccountInbox(a); } catch (err) { logger.warn({ err: err.message, accountId: a.id }, 'Inbox sync failed'); }
  }
}

export async function runMaintenance() {
  await refreshTokens();
  await refreshLinkedInTokens();
  await syncAccounts();
  await syncPostMetrics();
  await syncInboxes();
  await expirePlans();
  await query('DELETE FROM oauth_states WHERE expires_at < NOW(3)');
  await query('DELETE FROM oauth_pending WHERE expires_at < NOW(3)');
  await query('DELETE FROM sessions WHERE expires_at < NOW(3)');
  await query('DELETE FROM otp_challenges WHERE expires_at < NOW(3) - INTERVAL 1 DAY');
  await query('DELETE FROM sms_logs WHERE created_at < NOW(3) - INTERVAL 90 DAY');
}
