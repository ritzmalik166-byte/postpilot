import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { redisConnection } from './queues.js';
import { runPost } from '../services/publisher.js';
import { startScheduler } from '../services/scheduler.js';

if (!env.REDIS_URL) {
  logger.error('REDIS_URL is not set. Without Redis the API runs the scheduler itself; this worker is not needed.');
  process.exit(1);
}

const worker = new Worker('publish', async (job) => runPost(job.data.postId), {
  connection: redisConnection(),
  concurrency: 5,
});
worker.on('failed', (job, err) => logger.error({ err, jobId: job?.id }, 'Publish job failed'));

startScheduler();
logger.info('PostPilot worker started');

const stop = async () => { await worker.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
