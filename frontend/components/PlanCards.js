'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Segmented, Skeleton } from '@/components/ui';

export const money = (amount, currency, digits = 0) => new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);

/** Rupees for visitors in India, dollars elsewhere. Only a starting guess: the switch is always there. */
const guessCurrency = () => {
  try { return /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'INR' : 'USD'; } catch { return 'INR'; }
};

/**
 * The plan cards, with a rupees/dollars switch and a monthly/annual switch. Used on the home page and on Plans & billing.
 * `action(plan, { currency, cycle })` returns the button for a card, so each page decides what clicking does.
 */
export function PlanCards({ plans, gstRate = 0.18, current = null, action, className }) {
  const [currency, setCurrency] = useState('INR');
  const [cycle, setCycle] = useState('monthly');
  useEffect(() => setCurrency(guessCurrency()), []);

  if (!plans) return <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>;
  const saving = Math.max(...plans.filter((p) => p.price[currency].monthly > 0).map((p) => Math.round((1 - p.price[currency].annual / p.price[currency].monthly) * 100)), 0);

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Segmented value={cycle} onChange={setCycle} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'annual', label: saving ? `Annual · save ${saving}%` : 'Annual' }]} />
        <Segmented value={currency} onChange={setCurrency} options={[{ value: 'INR', label: '₹ INR' }, { value: 'USD', label: '$ USD' }]} />
      </div>
      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const price = p.price[currency][cycle];
          const isCurrent = current === p.id;
          return (
            <div key={p.id} className={cn('relative flex min-w-0 flex-col rounded-2xl border bg-card p-5 text-left shadow-sm sm:p-6', p.featured && 'ring-2 ring-primary', isCurrent && 'border-success ring-2 ring-success/40')}>
              {isCurrent ? <span className="absolute -top-3 left-6 rounded-full bg-success px-3 py-0.5 text-xs font-semibold text-white">Your plan</span>
                : p.featured && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">Most popular</span>}
              <h3 className="font-semibold">{p.name}</h3>
              <p className="text-xs text-muted-foreground">{p.desc}</p>
              <p className="mt-4"><span className="font-display text-3xl font-bold tabular-nums sm:text-4xl">{money(price, currency)}</span><span className="text-sm text-muted-foreground">/month</span></p>
              <p className="mt-1 min-h-4 text-xs text-muted-foreground">
                {price > 0 && (cycle === 'annual' ? `${money(price * 12, currency)} billed once a year` : 'Billed every month')}
                {price > 0 && currency === 'INR' && ` + ${Math.round(gstRate * 100)}% GST`}
              </p>
              <ul className="mt-5 flex-1 space-y-2 text-sm">{p.features.map((f) => <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" /><span className="min-w-0 [overflow-wrap:anywhere]">{f}</span></li>)}</ul>
              <div className="mt-6 [&>*]:w-full">{action?.(p, { currency, cycle, price })}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
