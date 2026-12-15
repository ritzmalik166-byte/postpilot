'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

/** Shows the docs only to a signed-in user; anyone else goes to sign in and comes back here afterwards. */
export function DocsGate({ children }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.user) setOk(true); else window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`); })
      .catch(() => window.location.replace('/login?next=/docs/api'));
  }, []);
  if (!ok) return <div className="grid min-h-dvh place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  return children;
}

/** API limits per plan, read from the live plan catalogue so the docs never disagree with what is enforced. */
export function ApiLimitsTable() {
  const [plans, setPlans] = useState(null);
  useEffect(() => { fetch('/api/billing/plans').then((r) => (r.ok ? r.json() : null)).then((d) => setPlans(d?.plans || [])).catch(() => setPlans([])); }, []);
  const n = (v) => Number(v).toLocaleString('en-IN');
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-semibold">Plan</th><th className="min-w-[8rem] px-3 py-2 font-semibold">Requests per minute, per key</th><th className="min-w-[8rem] px-3 py-2 font-semibold">Requests per month, per brand</th></tr></thead>
        <tbody className="divide-y">
          {!plans && <tr><td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">Loading…</td></tr>}
          {plans?.map((p) => (
            <tr key={p.id}>
              <td className="whitespace-nowrap px-3 py-2 font-semibold">{p.name}</td>
              {p.api?.perMonth ? <><td className="px-3 py-2 tabular-nums">{n(p.api.perMinute)}</td><td className="px-3 py-2 tabular-nums">{n(p.api.perMonth)}</td></> : <td colSpan={2} className="px-3 py-2 text-muted-foreground">No API access</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
