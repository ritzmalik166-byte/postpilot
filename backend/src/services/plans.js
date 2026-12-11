/**
 * The plan catalogue: the one place that sets what each plan costs and includes.
 * Prices are per month, in whole rupees and whole dollars. "annual" is the monthly rate when a year is paid at once.
 * INR checkouts add 18% GST on top; USD checkouts add no tax.
 * API limits per plan live in apiPlans.js.
 */
export const GST_RATE = 0.18;
export const CYCLE_MONTHS = { monthly: 1, annual: 12 };
export const CURRENCIES = ['INR', 'USD'];

export const PLANS = [
  {
    id: 'free', name: 'Free', desc: 'Try it out',
    price: { INR: { monthly: 0, annual: 0 }, USD: { monthly: 0, annual: 0 } },
    features: ['1 brand', '3 profiles', '10 scheduled posts a month', 'Activity logs'],
  },
  {
    id: 'starter', name: 'Starter', desc: 'Solo creators and small businesses',
    price: { INR: { monthly: 799, annual: 639 }, USD: { monthly: 9, annual: 7 } },
    features: ['1 brand', '8 profiles', 'Unlimited scheduling', 'Analytics', 'Developer API: 10,000 requests a month'],
  },
  {
    id: 'pro', name: 'Pro', desc: 'Growing brands', featured: true,
    price: { INR: { monthly: 2499, annual: 1999 }, USD: { monthly: 29, annual: 23 } },
    features: ['5 brands', '2 team members', 'Approvals', 'Best-time insights', 'Developer API: 50,000 requests a month'],
  },
  {
    id: 'agency', name: 'Agency', desc: 'Agencies managing clients',
    price: { INR: { monthly: 6999, annual: 5599 }, USD: { monthly: 79, annual: 63 } },
    features: ['25 brands', '10 team members', 'White-label reports', 'Client portal', 'Developer API: 2,50,000 requests a month'],
  },
];
export const PAID_PLAN_IDS = PLANS.filter((p) => p.price.INR.monthly > 0).map((p) => p.id);
export const RANK = { free: 0, starter: 1, pro: 2, agency: 3, enterprise: 4 };

/** What a checkout costs, in minor units (paise or cents). */
export function quote(planId, cycle, currency) {
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan || !PAID_PLAN_IDS.includes(planId) || !CYCLE_MONTHS[cycle] || !CURRENCIES.includes(currency)) return null;
  const months = CYCLE_MONTHS[cycle];
  const perMonth = plan.price[currency][cycle];
  const subtotal = perMonth * months * 100;
  const tax = currency === 'INR' ? Math.round(subtotal * GST_RATE) : 0;
  return { plan: plan.id, planName: plan.name, cycle, currency, months, perMonth, subtotalMinor: subtotal, taxMinor: tax, totalMinor: subtotal + tax };
}
