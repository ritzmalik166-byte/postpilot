'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { PlanCards } from './PlanCards';

/** Home page pricing: the live plan catalogue from the API. Buying happens inside the app, after signing up. */
export function HomePricing() {
  const [data, setData] = useState(null);
  useEffect(() => { fetch('/api/billing/plans').then((r) => (r.ok ? r.json() : null)).then(setData).catch(() => {}); }, []);
  return (
    <PlanCards plans={data?.plans} gstRate={data?.gstRate}
      action={(p) => <Button asChild variant={p.featured ? 'brand' : 'outline'}><Link href="/signup">{p.price.INR.monthly === 0 ? 'Start free' : `Choose ${p.name}`}</Link></Button>} />
  );
}
