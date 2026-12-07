import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { getPublishQueue } from '../workers/queues.js';
import { runPost, processTargets, finalizePost } from './publisher.js';
import { runMaintenance } from './maintenance.js';
import { scanAllDriveSources } from './driveImport.service.js';

/**
 * Two layers make the timer reliable:
 *  1. With Redis, a BullMQ delayed job fires at the exact scheduled second.
 *  2. A sweep every SCHEDULER_SWEEP_SECONDS catches anything the timer missed
 *     (no Redis, worker restart, clock drift) and runs due retries.
 * runPost's atomic claim stops a post from publishing twice.
 */
export async function onPostScheduled(post) {
  const when = post.run_at || post.scheduled_at;
  if (!when) return;
  const at = new Date(when).getTime();
  const queue = getPublishQueue();
  if (queue) {
    await queue.add('publish', { postId: post.id }, {
      jobId: `p${post.id}-${at}`,
      delay: Math.max(0, at - Date.now()),
      removeOnComplete: 1000,
      removeOnFail: 1000,
    });
  } else if (at - Date.now() < 1000) {
    setImmediate(() => runPost(post.id).catch((err) => logger.error({ err }, 'runPost failed')));
  }
}

let sweeping = false;
export async function sweep() {
  if (sweeping) return;
  sweeping = true;
  try {
    // Targets left 'publishing' by a crash or restart go back to the retry queue.
    await query(
      `UPDATE post_targets SET status = 'retrying', next_attempt_at = NOW(3), last_error = 'Interrupted; retrying'
        WHERE status = 'publishing' AND started_at < NOW(3) - INTERVAL 10 MINUTE`
    );

    const due = await query(`SELECT id FROM posts WHERE status = 'scheduled' AND COALESCE(run_at, scheduled_at) <= ?
        AND workspace_id NOT IN (SELECT id FROM workspaces WHERE suspended_at IS NOT NULL) ORDER BY run_at LIMIT 25`, [new Date(Date.now() + 500)]);
    for (const { id } of due) await runPost(id);

    const retries = await query(
      `SELECT DISTINCT t.post_id FROM post_targets t JOIN posts p ON p.id = t.post_id JOIN workspaces w ON w.id = p.workspace_id
        WHERE t.status = 'retrying' AND t.next_attempt_at <= NOW(3) AND w.suspended_at IS NULL LIMIT 25`
    );
    for (const { post_id: id } of retries) await processTargets(id);

    const stale = await query(
      `SELECT p.id FROM posts p WHERE p.status = 'publishing' AND p.updated_at < NOW(3) - INTERVAL 2 MINUTE
          AND NOT EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.status IN ('pending','publishing','retrying'))
        LIMIT 25`
    );
    for (const { id } of stale) await finalizePost(id);
  } catch (err) {
    logger.error({ err }, 'Scheduler sweep failed');
  } finally {
    sweeping = false;
  }
}

/** Start the sweep and hourly maintenance in this process. */
export function startScheduler() {
  logger.info(`Scheduler running: sweep every ${env.SCHEDULER_SWEEP_SECONDS}s${getPublishQueue() ? ' + BullMQ exact-time jobs' : ''}`);
  setInterval(sweep, env.SCHEDULER_SWEEP_SECONDS * 1000).unref();
  setTimeout(sweep, 2000).unref();
  setInterval(() => runMaintenance().catch((err) => logger.error({ err }, 'Maintenance failed')), 60 * 60 * 1000).unref();
  setTimeout(() => runMaintenance().catch((err) => logger.error({ err }, 'Maintenance failed')), 30_000).unref();
  const scan = () => scanAllDriveSources().catch((err) => logger.error({ err }, 'Drive scan failed'));
  setInterval(scan, env.DRIVE_SCAN_MINUTES * 60_000).unref();
  setTimeout(scan, 20_000).unref();
}
