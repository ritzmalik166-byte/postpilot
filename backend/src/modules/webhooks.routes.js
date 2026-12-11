import crypto from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { handleWebhook } from '../services/inbox.service.js';
import { handleRazorpayWebhook } from '../services/billing.service.js';

const router = Router();

/** Meta checks the callback URL once: echo hub.challenge when the verify token matches. */
router.get('/meta', (req, res) => {
  const token = String(req.query['hub.verify_token'] || '');
  const ok = env.META_WEBHOOK_VERIFY_TOKEN && req.query['hub.mode'] === 'subscribe'
    && token.length === env.META_WEBHOOK_VERIFY_TOKEN.length
    && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(env.META_WEBHOOK_VERIFY_TOKEN));
  if (!ok) return res.sendStatus(403);
  return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
});

/** Razorpay payment events. Signed with the webhook secret; applies a paid plan even if the buyer's browser closed early. */
router.post('/razorpay', async (req, res) => {
  try {
    const ok = await handleRazorpayWebhook(req.rawBody ? req.rawBody.toString('utf8') : '', req.get('x-razorpay-signature'), req.body);
    return res.sendStatus(ok ? 200 : 401);
  } catch (err) {
    logger.error({ err: err.message }, 'Razorpay webhook failed');
    return res.sendStatus(500);
  }
});

/** X-Hub-Signature-256 = "sha256=" + HMAC of the raw body with the app secret. */
function signed(req) {
  const header = String(req.get('x-hub-signature-256') || '');
  if (!env.INSTAGRAM_APP_SECRET || !req.rawBody || !header.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', env.INSTAGRAM_APP_SECRET).update(req.rawBody).digest('hex')}`;
  return header.length === expected.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

/** New comments and messages. Meta expects a fast 200, so the work happens after the response. */
router.post('/meta', (req, res) => {
  if (!signed(req)) return res.sendStatus(401);
  res.sendStatus(200);
  handleWebhook(req.body || {}).catch((err) => logger.error({ err: err.message }, 'Meta webhook failed'));
  return undefined;
});

export default router;
