'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** On public pages (landing, sign in, sign up): send visitors who already have a valid session to the dashboard. */
export function SignedInRedirect({ to = '/app' }) {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.user) return;
        router.replace(d.user.onboarded_at ? to : '/welcome');
      })
      .catch(() => { /* stay on the page */ });
    return () => { cancelled = true; };
  }, [router, to]);
  return null;
}
