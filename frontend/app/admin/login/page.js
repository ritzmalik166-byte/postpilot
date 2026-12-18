'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, ShieldCheck, Activity, Users, Server } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Input, Field, PasswordInput } from '@/components/ui';
import { OtpStep } from '@/components/app/AuthForm';
import { LogoMark } from '@/components/LogoMark';
import { ThemeToggle } from '@/components/theme';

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
      <Field label="Password" error={errors.password}><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
      {message && !Object.keys(errors).length && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>}
      <Button type="submit" className="w-full" size="lg" loading={busy}><Lock />Sign in to console</Button>
      <p className="text-center text-xs text-muted-foreground">An SMS code is required after your password.</p>
    </form>
  );
}

export default function AdminLoginPage() {
  const [step, setStep] = useState('form');
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel: the console's navy, as on the sidebar. A slim strip on phones, a full panel on desktop. */}
      <div className="pt-safe relative overflow-hidden bg-sidebar text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(520px_320px_at_0%_100%,hsl(221_83%_53%/0.28),transparent_70%),radial-gradient(420px_260px_at_100%_0%,rgb(56_189_248/0.16),transparent_70%)]" />
        <div className="relative flex h-full flex-col justify-between gap-8 px-5 py-6 sm:px-10 sm:py-8 lg:px-14 lg:py-12">
          <div className="flex items-center gap-3">
            <LogoMark className="size-11 rounded-xl shadow-[0_4px_14px_rgb(0_0_0/0.35)] [&_svg]:size-5" />
            <div className="leading-tight">
              <div className="font-display text-lg font-bold tracking-tight">PostPilot</div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Admin console</div>
            </div>
          </div>
          <div className="hidden lg:block">
            <h2 className="max-w-md text-balance text-3xl font-bold leading-tight tracking-tight">One place to run every brand, user and post.</h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/65">Platform-wide access to users, workspaces, publishing and logs. Restricted to PostPilot administrators.</p>
            <ul className="mt-8 space-y-3">
              {[[Users, 'User control', 'Block, sign out or promote any account'], [Activity, 'Audit logged', 'Every admin action is recorded'], [Server, 'System health', 'Database, scheduler and integrations at a glance']].map(([Icon, t, d]) => (
                <li key={t} className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3.5 py-3 ring-1 ring-inset ring-white/10">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-white/20 to-white/5"><Icon className="size-4" /></span>
                  <span className="leading-tight"><span className="block text-sm font-semibold">{t}</span><span className="block text-xs text-white/55">{d}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <p className="hidden items-center gap-2 text-xs text-white/45 lg:flex"><ShieldCheck className="size-3.5" />All sign-in attempts are logged.</p>
        </div>
      </div>

      <div className="relative flex items-start justify-center px-4 py-8 sm:px-8 sm:py-12 lg:items-center">
        <ThemeToggle className="absolute right-3 top-3 sm:right-5 sm:top-5" />
        <div className="w-full max-w-[420px]">
          <div className="rounded-2xl border bg-card p-5 shadow-lift sm:p-8">
            <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary ring-1 ring-inset ring-primary/20"><ShieldCheck className="size-3.5" />Restricted · admins only</span>
            <h1 className="text-xl font-bold sm:text-2xl">{step === 'otp' ? 'Verify your identity' : 'Administrator sign-in'}</h1>
            <p className="mb-6 mt-1 text-sm text-muted-foreground">{step === 'otp' ? 'Enter the code sent to your registered mobile.' : 'Platform-wide access to users, brands, publishing and logs.'}</p>
            <Suspense><AdminLoginForm onStep={setStep} /></Suspense>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground lg:hidden">
            {[[Users, 'User control'], [Activity, 'Audit logged'], [Server, 'System health']].map(([Icon, t]) => (
              <div key={t} className="flex flex-col items-center justify-center gap-1 rounded-xl border bg-card px-1 py-2.5 text-center xs:flex-row xs:gap-1.5"><Icon className="size-3.5 shrink-0 text-primary" />{t}</div>
            ))}
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            <span className="lg:hidden">All sign-in attempts are logged. </span>Not an admin?{' '}
            <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"><ArrowLeft className="size-3" />Go to the PostPilot app</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
