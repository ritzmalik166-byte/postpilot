import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../config/db.js';
import { requireAuth, requireWorkspace } from '../middleware/auth.js';
import { ah, parse } from '../utils/http.js';
import { PLANS, GST_RATE, PAID_PLAN_IDS } from '../services/plans.js';
import { API_LIMITS } from '../services/apiPlans.js';
import { createOrder, verifyPayment, expirePlans, razorpayConfigured } from '../services/billing.service.js';

const router = Router();
const catalogue = () => PLANS.map((p) => ({ ...p, api: API_LIMITS[p.id] }));

/** Public: the plans and prices, for the home page and the docs. */
router.get('/plans', (_req, res) => res.json({ plans: catalogue(), gstRate: GST_RATE }));

router.use(requireAuth);

/** The brand's current plan, the catalogue and (for admins) its payments. */
router.get('/', requireWorkspace('viewer'), ah(async (req, res) => {
  await expirePlans(req.workspace.id);
  const ws = await one('SELECT plan, plan_until FROM workspaces WHERE id = ?', [req.workspace.id]);
  const isAdmin = ['owner', 'admin'].includes(req.workspace.role);
  const payments = isAdmin ? await query(
    `SELECT b.id, b.plan, b.cycle, b.currency, b.amount_minor, b.tax_minor, b.status, b.razorpay_payment_id, b.period_start, b.period_end, b.created_at, b.paid_at, u.name AS paid_by
       FROM billing_payments b LEFT JOIN users u ON u.id = b.created_by WHERE b.workspace_id = ? AND b.status <> 'created' ORDER BY b.id DESC LIMIT 50`, [req.workspace.id]) : [];
  res.json({ plan: ws.plan, planUntil: ws.plan_until, canPay: isAdmin, configured: razorpayConfigured(), plans: catalogue(), gstRate: GST_RATE, payments });
}));

router.post('/order', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({ plan: z.enum(PAID_PLAN_IDS), cycle: z.enum(['monthly', 'annual']), currency: z.enum(['INR', 'USD']) }), req.body);
  res.status(201).json(await createOrder({ workspace: req.workspace, user: req.user, ...body }));
}));

router.post('/verify', requireWorkspace('admin'), ah(async (req, res) => {
  const body = parse(z.object({ razorpay_order_id: z.string().max(64), razorpay_payment_id: z.string().max(64), razorpay_signature: z.string().max(200) }), req.body);
  const row = await verifyPayment({ workspaceId: req.workspace.id, orderId: body.razorpay_order_id, paymentId: body.razorpay_payment_id, signature: body.razorpay_signature });
  res.json({ plan: row.plan, planUntil: row.period_end });
}));

export default router;
