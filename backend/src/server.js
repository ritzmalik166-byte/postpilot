import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { startScheduler } from './services/scheduler.js';
import { initRealtime } from './services/realtime.js';
import { syncWorkspace } from './services/inbox.service.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`PostPilot API listening on :${env.PORT}`);
  // With Redis, the separate worker process (npm run worker) owns publishing.
  if (!env.REDIS_URL) startScheduler();
});
// One socket per browser tab for live inbox updates (path /socket.io).
initRealtime(server, { syncWorkspace });
// Node drops any request still running after 5 minutes; a large video on a slow connection needs longer.
server.requestTimeout = 30 * 60 * 1000;
