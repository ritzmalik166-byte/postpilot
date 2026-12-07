'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, ShieldCheck, Activity, Users, Server } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Input, Field } from '@/components/ui';
import { OtpStep } from '@/components/app/AuthForm';

const errorsOf = (err) => Object.fromEntries(Object.entries(err.details || {}).map(([k, v]) => [k, v?.[0]]));

function AdminLoginForm({ onStep }) {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(null);

  const toStep = (c) => { setChallenge(c); onStep(c ? 'otp' : 'form'); };

  async function finish(data) {
    if (!data.user?.is_superadmin) {
      // Signed in, but not a platform admin: end that session here rather than leaving them half-in.
      try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
      qc.clear();
      toStep(null);
      setMessage('Invalid credentials.');
      return;
    }
    qc.setQueryData(['me'], data);
    const next = params.get('next');
    router.replace(next?.startsWith('/admin') && !next.startsWith('/admin/login') ? next : '/admin');
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMessage('');
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email, password } });
      if (data.otpRequired) toStep(data);
      else await finish(data);
    } catch (err) {
      // Never echo server detail on the admin door: one generic message for every failure.
      setMessage(err.status === 429 ? 'Too many attempts. Try again in a few minutes.' : 'Invalid credentials.');
    } finally {
      setBusy(false);
    }
  }

  if (challenge) return <OtpStep initial={challenge} onDone={finish} onBack={() => toStep(null)} buttonVariant="default" />;

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Admin email" error={errors.email}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required autoFocus /></Field>
      <Field label="Password" error={errors.password}><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
      {message && !Object.keys(errors).length && <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>}
      <Button type="submit" className="w-full" size="lg" loading={busy}><Lock />Sign in to console</Button>
      <p className="text-center text-xs text-muted-foreground">An SMS code is required after your password.</p>
    </form>
  );
}

export default function AdminLoginPage() {
  const [step, setStep] = useState('form');
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-[0.05]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-teal-500/10 blur-3xl" />

      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 flex items-center justify-center gap-3">
          <span className="grid size-11 place-items-center rounded-lg bg-gradient-to-br from-teal-400 to-emerald-600 text-[hsl(215_40%_8%)]"><ShieldCheck className="size-5" /></span>
          <div className="leading-tight">
            <div className="font-display text-lg font-extrabold">PostPilot Console</div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-300">Restricted · admins only</div>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-6 sm:p-8">
          <h1 className="text-xl font-bold">{step === 'otp' ? 'Verify your identity' : 'Administrator sign-in'}</h1>
          <p className="mb-6 mt-1 text-sm text-muted-foreground">{step === 'otp' ? 'Enter the code sent to your registered mobile.' : 'Platform-wide access to users, brands, publishing and logs.'}</p>
          <Suspense><AdminLoginForm onStep={setStep} /></Suspense>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
          {[[Users, 'User control'], [Activity, 'Audit logged'], [Server, 'System health']].map(([Icon, t]) => (
            <div key={t} className="flex items-center justify-center gap-1.5 rounded-md border bg-card/50 py-2"><Icon className="size-3.5 text-teal-400" />{t}</div>
          ))}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          All sign-in attempts are logged. Not an admin?{' '}
          <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-teal-300 hover:underline"><ArrowLeft className="size-3" />Go to the PostPilot app</Link>
        </p>
      </div>
    </div>
  );
}
