import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pingDb } from './config/db.js';
import { requireAuth, requireSuperadmin } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth.routes.js';
import workspaceRoutes from './modules/workspaces.routes.js';
import accountRoutes from './modules/accounts.routes.js';
import mediaRoutes, { storageRoot } from './modules/media.routes.js';
import postRoutes from './modules/posts.routes.js';
import logRoutes from './modules/logs.routes.js';
import analyticsRoutes from './modules/analytics.routes.js';
import notificationRoutes from './modules/notifications.routes.js';
import { publicApiRouter } from './modules/publicApi.routes.js';
import billingRoutes from './modules/billing.routes.js';
import integrationRoutes from './modules/integrations.routes.js';
import { mcpRouter } from './modules/mcp.routes.js';
import adminRoutes from './modules/admin.routes.js';
import profileRoutes from './modules/profile.routes.js';
import inboxRoutes from './modules/inbox.routes.js';
import metaRoutes from './modules/meta.routes.js';
import webhookRoutes from './modules/webhooks.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()), credentials: true }));
  app.use(compression());
  // Meta signs the exact bytes it sent, so the webhook keeps the raw body to check the signature.
  app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { if (req.originalUrl.startsWith('/api/webhooks/')) req.rawBody = buf; } }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url.startsWith('/media') || req.url === '/api/health' }, serializers: { req: (req) => ({ method: req.method, url: req.url.replace(/\/mcp\/[^/?]+/, '/mcp/***') }) } }));

  // Uploaded media must be publicly readable: Instagram downloads it from this URL when publishing.
  app.use('/media', express.static(storageRoot, { maxAge: '7d', fallthrough: false }));

  app.get('/api/health', async (_req, res) => {
    try {
      res.json({ ok: true, dbMs: await pingDb() });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // Called by Meta, not by a signed-in user: authenticated by the request signature.
  app.use('/api/webhooks', webhookRoutes);

  // Public REST API for developers. Authenticated by an API key, not the session cookie.
  app.use('/api/v1', publicApiRouter());

  app.use('/api/billing', billingRoutes); // /plans is public; the rest checks the session itself
  app.use('/api/auth', authRoutes);
  app.use('/api/workspaces', requireAuth, workspaceRoutes);
  app.use(['/api/platforms', '/api/accounts'], requireAuth);
  app.use('/api', accountRoutes);
  app.use('/api/media', requireAuth, mediaRoutes);
  app.use('/api/posts', requireAuth, postRoutes);
  app.use('/api/logs', requireAuth, logRoutes);
  app.use('/api/analytics', requireAuth, analyticsRoutes);
  app.use('/api/notifications', requireAuth, notificationRoutes);
  app.use('/api/integrations', requireAuth, integrationRoutes);
  app.use('/api/profile', requireAuth, profileRoutes);
  app.use('/api/inbox', requireAuth, inboxRoutes);
  app.use('/api/meta', requireAuth, metaRoutes);
  app.use('/api/admin', requireAuth, requireSuperadmin, adminRoutes);

  // ChatGPT connector (MCP). Authenticated by the key in the path, not the session cookie.
  app.use('/mcp', mcpRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
