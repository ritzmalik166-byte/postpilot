'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, IndianRupee, Eye, Users, MousePointerClick, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { compact } from '@/lib/utils';
import { Badge, Button, Card, CardHeader, CardTitle, CardDescription, CardContent, EmptyState, PageHeader, Select, Skeleton } from '@/components/ui';

const PRESETS = [['last_7d', 'Last 7 days'], ['last_14d', 'Last 14 days'], ['last_30d', 'Last 30 days'], ['last_90d', 'Last 90 days'], ['this_month', 'This month'], ['last_month', 'Last month']];
const STATUS_TONE = { ACTIVE: 'success', PAUSED: 'muted', ARCHIVED: 'outline', DELETED: 'outline' };

function Stat({ icon: Icon, label, value }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4" />{label}</div>
      <div className="mt-2 font-display text-3xl font-bold tabular-nums">{value}</div>
    </Card>
  );
}

export default function AdsPage() {
  const { workspace } = useSession();
  const [accountId, setAccountId] = useState('');
  const [preset, setPreset] = useState('last_30d');
  const accounts = useQuery({ queryKey: ['ad-accounts', workspace.id], queryFn: () => api('/meta/ads/accounts'), select: (d) => d.accounts, retry: false, staleTime: 5 * 60_000 });
  const account = accounts.data?.find((a) => a.id === accountId) || accounts.data?.[0];
  const report = useQuery({
    queryKey: ['ad-report', workspace.id, account?.id, preset],
    queryFn: () => api(`/meta/ads/accounts/${account.id}/report?preset=${preset}`),
    enabled: !!account, retry: false, staleTime: 5 * 60_000,
  });
  const money = (v) => (v == null ? '–' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: account?.currency || 'INR', maximumFractionDigits: v >= 100 ? 0 : 2 }).format(v));
  const ratio = (v) => (v == null ? '–' : `${Number(v).toFixed(2)}%`);

  if (accounts.error) {
    return <EmptyState icon={Megaphone} title="Ads reporting is not connected" description={accounts.error.message} action={<Button asChild><Link href="/app/accounts">Open Connections</Link></Button>} />;
  }
  if (accounts.data && !accounts.data.length) {
    return <EmptyState icon={Megaphone} title="No ad accounts found" description="The Facebook login connected to this brand has no Meta ad account. Connect with a login that has access to the ad account, and allow ads reporting on the Facebook screen." action={<Button asChild><Link href="/app/accounts">Open Connections</Link></Button>} />;
  }

  const s = report.data?.summary;
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title="Ads reporting" description="Spend and results of your Meta (Facebook and Instagram) ad campaigns. Read only: PostPilot never creates or changes ads."
        actions={<>
          {accounts.data?.length > 1 && (
            <Select value={account?.id} onChange={(e) => setAccountId(e.target.value)} className="w-full sm:w-64">
              {accounts.data.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.id})</option>)}
            </Select>
          )}
          <Select value={preset} onChange={(e) => setPreset(e.target.value)} className="w-full sm:w-40">{PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </>} />

      {report.error && <div className="flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-warning" /><span className="min-w-0 break-words">{report.error.message}</span></div>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {accounts.isLoading || report.isLoading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px]" />) : (
          <>
            <Stat icon={IndianRupee} label="Amount spent" value={money(s?.spend ?? 0)} />
            <Stat icon={Eye} label="Impressions" value={compact(s?.impressions ?? 0)} />
            <Stat icon={Users} label="Reach" value={compact(s?.reach ?? 0)} />
            <Stat icon={MousePointerClick} label="Clicks" value={compact(s?.clicks ?? 0)} />
          </>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campaigns</CardTitle>
          <CardDescription>{account ? `${account.name} · ${PRESETS.find(([v]) => v === preset)?.[1]} · sorted by spend` : 'Loading ad account…'}</CardDescription>
        </CardHeader>
        <CardContent className="min-w-0">
          {report.isLoading && <Skeleton className="h-40" />}
          {report.data && (
            <div className="-mx-5 overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="sticky left-0 z-10 bg-card py-2 pl-5 pr-3 font-medium">Campaign</th><th className="px-3 py-2 font-medium">Status</th>
                  {['Spent', 'Impressions', 'Reach', 'Clicks', 'Results', 'Cost per result', 'CTR', 'CPC'].map((h) => <th key={h} className="px-3 py-2 text-right font-medium last:pr-5">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {report.data.campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="sticky left-0 z-10 max-w-[150px] bg-card py-2.5 pl-5 pr-3 shadow-[1px_0_0_hsl(var(--border))] sm:max-w-[240px] lg:max-w-[320px] lg:shadow-none"><p className="truncate font-medium" title={c.name}>{c.name}</p><p className="truncate text-xs text-muted-foreground">{String(c.objective || '').replace(/^OUTCOME_/, '').toLowerCase()}</p></td>
                    <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[c.status] || 'outline'} className="capitalize">{String(c.status || '').toLowerCase().replace(/_/g, ' ')}</Badge></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{money(c.spend)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.impressions.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.reach.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.clicks.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.results == null ? '–' : c.results.toLocaleString('en-IN')}
                      {c.resultLabel && <span className="block text-[11px] text-muted-foreground">{c.resultLabel}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {money(c.costPerResult)}
                      {c.costNote && c.costPerResult != null && <span className="block text-[11px] text-muted-foreground">{c.costNote}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{ratio(c.ctr)}</td>
                    <td className="py-2.5 pl-3 pr-5 text-right tabular-nums">{money(c.cpc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          {report.data && !report.data.campaigns.length && <p className="py-6 text-center text-sm text-muted-foreground">This ad account has no campaigns.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
