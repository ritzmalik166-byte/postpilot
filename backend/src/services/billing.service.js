import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { query, one, transaction } from '../config/db.js';
import { logger } from '../config/logger.js';
import { HttpError, badRequest } from '../utils/http.js';
import { logActivity, notify } from './activity.js';
import { quote, CYCLE_MONTHS, PLANS } from './plans.js';

const API = 'https://api.razorpay.com/v1';
export const razorpayConfigured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

const hmac = (secret, payload) => crypto.createHmac('sha256', secret).update(payload).digest('hex');
function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function rzp(path, body) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    throw new HttpError(502, `Could not reach Razorpay: ${err.message}`);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    logger.warn({ status: res.status, error: json?.error }, 'Razorpay API error');
    throw new HttpError(502, json?.error?.description || 'Razorpay could not start the payment.');
  }
  return json;
}

/** A paid period that has ended puts the workspace back on Free. Run before reading a plan, and by maintenance. */
export function expirePlans(workspaceId = null) {
  return query(
    `UPDATE workspaces SET plan = 'free', plan_until = NULL WHERE plan_until IS NOT NULL AND plan_until < NOW(3)${workspaceId ? ' AND id = ?' : ''}`,
    workspaceId ? [workspaceId] : []);
}

export async function createOrder({ workspace, user, plan, cycle, currency }) {
  if (!razorpayConfigured()) throw new HttpError(503, 'Payments are not set up on this server yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the API .env.');
  const q = quote(plan, cycle, currency);
  if (!q) throw badRequest('Choose a paid plan, monthly or annual billing, and INR or USD.');
  const order = await rzp('/orders', {
    amount: q.totalMinor, currency: q.currency, receipt: `pp_${workspace.id}_${Date.now()}`,
    notes: { workspace_id: String(workspace.id), plan: q.plan, cycle: q.cycle },
  });
  await query(
    'INSERT INTO billing_payments (workspace_id, created_by, razorpay_order_id, plan, cycle, currency, amount_minor, tax_minor) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [workspace.id, user.id, order.id, q.plan, q.cycle, q.currency, q.totalMinor, q.taxMinor]);
  return {
    orderId: order.id, amount: q.totalMinor, currency: q.currency, keyId: env.RAZORPAY_KEY_ID, quote: q,
    prefill: { name: user.name, email: user.email, contact: user.phone || undefined },
  };
}

/**
 * Marks an order paid exactly once and applies the plan.
 * Same plan again: the new period is added after the current one. A different plan: it starts today and replaces the current one.
 */
async function activate(orderId, paymentId) {
  const result = await transaction(async (conn) => {
    const [[row]] = await conn.query('SELECT * FROM billing_payments WHERE razorpay_order_id = ? FOR UPDATE', [orderId]);
    if (!row) throw badRequest('Unknown order');
    if (row.status === 'paid') return { row, already: true };
    const [[ws]] = await conn.query('SELECT plan, plan_until FROM workspaces WHERE id = ? FOR UPDATE', [row.workspace_id]);
    const running = ws.plan === row.plan && ws.plan_until && new Date(ws.plan_until) > new Date();
    const start = running ? new Date(ws.plan_until) : new Date();
    const end = new Date(start);
    end.setMonth(end.getMonth() + CYCLE_MONTHS[row.cycle]);
    await conn.query("UPDATE billing_payments SET status = 'paid', razorpay_payment_id = ?, paid_at = NOW(3), period_start = ?, period_end = ? WHERE id = ?", [paymentId, start, end, row.id]);
    await conn.query('UPDATE workspaces SET plan = ?, plan_until = ? WHERE id = ?', [row.plan, end, row.workspace_id]);
    return { row: { ...row, period_end: end }, already: false };
  });
  const { row } = result;
  if (!result.already) {
    const name = PLANS.find((p) => p.id === row.plan)?.name || row.plan;
    const until = new Date(row.period_end).toISOString().slice(0, 10);
    await logActivity({ workspaceId: row.workspace_id, userId: row.created_by, category: 'workspace', action: 'plan.paid', entityType: 'billing_payment', entityId: row.id, summary: `Paid for the ${name} plan (${row.cycle}), active until ${until}`, meta: { orderId, paymentId, currency: row.currency, amountMinor: row.amount_minor } });
    await notify(row.workspace_id, { level: 'success', title: `${name} plan is active`, body: `Payment received. The plan runs until ${until}.`, link: '/app/billing' });
  }
  return row;
}

/** Checkout success callback from the browser. The signature proves Razorpay produced this payment for this order. */
export async function verifyPayment({ workspaceId, orderId, paymentId, signature }) {
  const order = orderId ? await one('SELECT id FROM billing_payments WHERE razorpay_order_id = ? AND workspace_id = ?', [orderId, workspaceId]) : null;
  if (!order) throw badRequest('Unknown order');
  if (!paymentId || !safeEqual(hmac(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature)) {
    await query("UPDATE billing_payments SET status = 'failed' WHERE razorpay_order_id = ? AND status = 'created'", [orderId]);
    throw badRequest('The payment could not be verified. If money was taken, it is applied automatically within a few minutes or refunded by Razorpay.');
  }
  return activate(orderId, paymentId);
}

/** Server-to-server webhook: applies the plan even if the browser closed before the verify call. Returns false on a bad signature. */
export async function handleRazorpayWebhook(rawBody, signature, body) {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !rawBody || !safeEqual(hmac(env.RAZORPAY_WEBHOOK_SECRET, rawBody), signature)) return false;
  const payment = body?.payload?.payment?.entity;
  if (!payment?.order_id) return true;
  const known = await one('SELECT id FROM billing_payments WHERE razorpay_order_id = ?', [payment.order_id]);
  if (!known) return true; // not one of our orders
  if (body.event === 'payment.captured' || body.event === 'order.paid') await activate(payment.order_id, payment.id);
  else if (body.event === 'payment.failed') await query("UPDATE billing_payments SET status = 'failed' WHERE razorpay_order_id = ? AND status = 'created'", [payment.order_id]);
  return true;
}
