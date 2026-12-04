'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ShieldCheck, LayoutGrid } from 'lucide-react';
import { api } from '@/lib/api';
import { Logo } from '@/components/brand';
import { Button, Input, Field } from '@/components/ui';

const POINTS = [
  { icon: CalendarClock, text: 'Schedule posts, Reels, carousels and stories to the exact minute' },
  { icon: LayoutGrid, text: 'Plan your Instagram grid before anything goes live' },
  { icon: ShieldCheck, text: 'Every action and every publish attempt logged' },
];

function Form({ mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [values, setValues] = useState({ name: '', email: '', password: '', workspaceName: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMessage('');
    try {
      const body = signup
        ? { ...values, workspaceName: values.workspaceName || undefined, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone.replace('Asia/Calcutta', 'Asia/Kolkata') }
        : { email: values.email, password: values.password };
      const data = await api(`/auth/${mode}`, { method: 'POST', body });
      qc.setQueryData(['me'], data);
      const next = params.get('next');
      router.replace(next?.startsWith('/app') ? next : signup ? '/app/accounts' : '/app');
    } catch (err) {
      setErrors(Object.fromEntries(Object.entries(err.details || {}).map(([k, v]) => [k, v?.[0]])));
      setMessage(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {signup && <Field label="Your name" error={errors.name}><Input value={values.name} onChange={set('name')} autoComplete="name" required /></Field>}
      <Field label="Work email" error={errors.email}><Input type="email" value={values.email} onChange={set('email')} autoComplete="email" required /></Field>
      <Field label="Password" error={errors.password} hint={signup ? 'At least 8 characters' : undefined}>
        <Input type="password" value={values.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} required />
      </Field>
      {signup && <Field label="Brand or agency name" hint="You can add more brands later"><Input value={values.workspaceName} onChange={set('workspaceName')} placeholder="e.g. Ritz Media World" /></Field>}
      {message && !Object.keys(errors).length && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>}
      <Button type="submit" variant="brand" className="w-full" size="lg" loading={busy}>{signup ? 'Create free account' : 'Sign in'}</Button>
    </form>
  );
}

export function AuthPage({ mode }) {
  const signup = mode === 'signup';
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-bold">{signup ? 'Start scheduling in minutes' : 'Welcome back'}</h1>
          <p className="mb-8 mt-2 text-muted-foreground">{signup ? 'Free plan. No card needed.' : 'Sign in to your PostPilot workspace.'}</p>
          <Suspense><Form mode={mode} /></Suspense>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {signup ? 'Already have an account? ' : 'New to PostPilot? '}
            <Link href={signup ? '/login' : '/signup'} className="font-medium text-primary hover:underline">{signup ? 'Sign in' : 'Create an account'}</Link>
          </p>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-brand-gradient lg:block">
        <div className="absolute inset-0 grid-bg opacity-20" />
        <div className="relative flex h-full flex-col justify-center p-16 text-white">
          <h2 className="max-w-md text-4xl font-extrabold leading-tight">Your Instagram, on autopilot.</h2>
          <ul className="mt-10 space-y-5">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-4 text-lg"><span className="rounded-xl bg-white/15 p-2.5 backdrop-blur"><Icon className="size-5" /></span>{text}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
