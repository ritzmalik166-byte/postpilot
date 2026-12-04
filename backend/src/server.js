import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { startScheduler } from './services/scheduler.js';

const app = createApp();

app.listen(env.PORT, () => {
  logger.info(`PostPilot API listening on :${env.PORT}`);
  // With Redis, the separate worker process (npm run worker) owns publishing.
  if (!env.REDIS_URL) startScheduler();
});
