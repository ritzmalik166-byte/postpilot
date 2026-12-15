'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, BadgeCheck, CreditCard, Mail, Receipt } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { openRazorpayCheckout } from '@/lib/razorpay';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader, Skeleton } from '@/components/ui';
import { PlanCards, money } from '@/components/PlanCards';
import { LEGAL } from '@/components/LegalPage';

const RANK = { free: 0, starter: 1, pro: 2, agency: 3, enterprise: 4 };
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function BillingPage() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const [buying, setBuying] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ['billing', workspace.id], queryFn: () => api('/billing') });

  const buy = useMutation({
    mutationFn: async ({ plan, currency, cycle }) => {
      setBuying(plan.id);
      const order = await api('/billing/order', { method: 'POST', body: { plan: plan.id, cycle, currency } });
      const paid = await openRazorpayCheckout(order, { description: `${plan.name} plan · ${cycle === 'annual' ? '12 months' : '1 month'} · ${workspace.name}` });
      return api('/billing/verify', { method: 'POST', body: paid });
    },
    onSuccess: (d) => {
      toast.success(`You are on the ${d.plan} plan until ${day(d.planUntil)}.`);
      qc.invalidateQueries({ queryKey: ['billing'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
    onError: (e) => { if (!e.cancelled) toast.error(e.message); },
    onSettled: () => setBuying(null),
  });

  const current = data?.plans.find((p) => p.id === data.plan);
  const action = (p, { currency, cycle, price }) => {
    if (price === 0) return <Button variant="outline" disabled>{data.plan === 'free' ? 'Your plan' : 'Free'}</Button>;
    if (!data.canPay) return <Button variant="outline" disabled>Ask an owner or admin</Button>;
    const same = data.plan === p.id;
    const label = same ? `Extend ${cycle === 'annual' ? '12 months' : '1 month'}` : RANK[p.id] > RANK[data.plan] ? `Upgrade to ${p.name}` : `Switch to ${p.name}`;
    return <Button variant={p.featured || same ? 'brand' : 'outline'} disabled={!data.configured || buy.isPending} loading={buying === p.id} onClick={() => buy.mutate({ plan: p, currency, cycle })}><CreditCard />{label}</Button>;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Plans & billing" description={`The plan for ${workspace.name}. Each brand has its own plan.`} />

      {isLoading ? <Skeleton className="h-28" /> : (
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><BadgeCheck className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">Current plan</p>
            <p className="font-display text-2xl font-extrabold capitalize">{current?.name || data.plan}</p>
            <p className="text-sm text-muted-foreground">
              {data.plan === 'free' ? 'Free forever. Upgrade any time; the Developer API comes with every paid plan.'
                : data.planUntil ? `Paid until ${day(data.planUntil)}. It is not renewed automatically: extend before that date, or the brand goes back to Free.`
                  : 'Set by the PostPilot team, with no end date.'}
            </p>
          </div>
        </Card>
      )}

      {data && !data.configured && (
        <Card className="flex items-start gap-3 border-warning/40 bg-warning/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="min-w-0 [overflow-wrap:anywhere]"><b>Online payment is not switched on yet.</b> To upgrade now, write to <a className="text-primary underline" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.</p>
        </Card>
      )}

      <Card className="p-4 sm:p-6">
        <PlanCards plans={data?.plans} gstRate={data?.gstRate} current={data?.plan} action={data ? action : undefined} />
        <p className="mt-6 text-center text-sm text-muted-foreground [overflow-wrap:anywhere]">
          <Mail className="mr-2 inline size-4 align-[-3px]" />Need more than Agency, or an invoice in your company name? Write to <a className="text-primary underline" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">Payments are handled by Razorpay. Rupee prices add 18% GST at checkout; dollar prices have no added tax. Buying the same plan again adds time after your current period; a different plan starts today and replaces the current one.</p>
      </Card>

      {data?.canPay && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Receipt className="size-4 text-muted-foreground" />Payments</CardTitle><CardDescription>Payments made for this brand.</CardDescription></CardHeader>
          <CardContent>
            {data.payments.length ? (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="border-y bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>{['Date', 'Plan', 'Amount', 'Period', 'Paid by', 'Status'].map((h) => <th key={h} className="px-5 py-2.5 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="whitespace-nowrap px-5 py-3">{day(p.paid_at || p.created_at)}</td>
                        <td className="px-5 py-3 capitalize">{p.plan} · {p.cycle}</td>
                        <td className="whitespace-nowrap px-5 py-3 tabular-nums">{money(p.amount_minor / 100, p.currency, 2)}{p.tax_minor > 0 && <span className="block text-xs text-muted-foreground">incl. {money(p.tax_minor / 100, p.currency, 2)} GST</span>}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">{p.period_end ? `${day(p.period_start)} to ${day(p.period_end)}` : '–'}</td>
                        <td className="px-5 py-3">{p.paid_by || '–'}{p.razorpay_payment_id && <span className="block font-mono text-[11px] text-muted-foreground">{p.razorpay_payment_id}</span>}</td>
                        <td className="px-5 py-3"><Badge tone={p.status === 'paid' ? 'success' : 'destructive'} className="capitalize">{p.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="py-6 text-center text-sm text-muted-foreground">No payments yet.</p>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
