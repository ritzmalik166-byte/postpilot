'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ShieldCheck, LayoutGrid, MessageSquareText } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Logo, PlatformIcon } from '@/components/brand';
import { Button, Input, Field, PasswordInput } from '@/components/ui';
import { ThemeToggle } from '@/components/theme';

const POINTS = [
  { icon: CalendarClock, text: 'Schedule posts, Reels, carousels and stories to the exact minute' },
  { icon: LayoutGrid, text: 'Plan your Instagram grid before anything goes live' },
  { icon: ShieldCheck, text: 'Every action and every publish attempt logged' },
];

const errorsOf = (err) => Object.fromEntries(Object.entries(err.details || {}).map(([k, v]) => [k, v?.[0]]));

/** Step 2: the SMS code (and, for older accounts without a verified number, the number itself). */
export function OtpStep({ initial, onDone, onBack, buttonVariant = 'brand' }) {
  const [ch, setCh] = useState(initial);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(initial.needsPhone ? 0 : initial.resendIn || 45);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function call(path, body) {
    setBusy(true); setMessage('');
    try {
      return await api(path, { method: 'POST', body: { challenge: ch.challenge, ...body } });
    } catch (err) {
      setMessage(Object.values(errorsOf(err))[0] || err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function sendToPhone(e) {
    e.preventDefault();
    const d = await call('/auth/otp/phone', { phone });
    if (d) { setCh(d); setWait(d.resendIn); }
  }

  async function verify(e) {
    e?.preventDefault();
    const d = await call('/auth/otp/verify', { code });
    if (d) onDone(d);
    else setCode('');
  }

  async function resendCode() {
    const d = await call('/auth/otp/resend', {});
    if (d) { setWait(d.resendIn); toast.success('A new code is on its way'); }
  }

  if (ch.needsPhone) {
    return (
      <form onSubmit={sendToPhone} className="space-y-4">
        <div className="rounded-xl border border-primary/20 bg-accent/60 p-4 text-sm">
          <p className="font-medium">Add your mobile number</p>
          <p className="mt-1 text-muted-foreground">PostPilot now sends a one-time code by SMS on every sign-in. Add your number once to continue.</p>
        </div>
        <Field label="Mobile number">
          <div className="flex">
            <span className="flex shrink-0 items-center whitespace-nowrap rounded-l-lg border border-r-0 border-input bg-muted px-3 text-sm font-medium text-muted-foreground">🇮🇳 +91</span>
            <Input className="min-w-0 rounded-l-none" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} required autoFocus />
          </div>
        </Field>
        {message && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>}
        <Button type="submit" variant={buttonVariant} className="w-full" size="lg" loading={busy}>Send code</Button>
        <button type="button" onClick={onBack} className="w-full py-1 text-center text-sm text-muted-foreground hover:text-foreground">Back</button>
      </form>
    );
  }

  return (
    <form onSubmit={verify} className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-accent/60 p-4 text-sm">
        <MessageSquareText className="mt-0.5 size-5 shrink-0 text-primary" />
        {ch.fixedCode ? <p>Enter the {ch.length}-digit access code provided with this review account. No SMS is sent.</p>
          : <p>We sent a {ch.length}-digit code by SMS to <span className="font-semibold">{ch.phone}</span>. It is valid for 10 minutes.</p>}
      </div>
      <Field label="Verification code">
        <Input value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, ch.length); setCode(v); }}
          inputMode="numeric" autoComplete="one-time-code" maxLength={ch.length} placeholder={'•'.repeat(ch.length)}
          className="h-12 pl-[0.5em] text-center !text-2xl font-semibold tracking-[0.3em] min-[360px]:tracking-[0.5em]" required autoFocus />
      </Field>
      {message && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>}
      <Button type="submit" variant={buttonVariant} className="w-full" size="lg" loading={busy} disabled={code.length !== ch.length}>
        {ch.purpose === 'signup' ? 'Verify and create account' : 'Verify and sign in'}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <button type="button" onClick={onBack} className="py-1 text-muted-foreground hover:text-foreground">Back</button>
        {!ch.fixedCode && (
          <button type="button" onClick={resendCode} disabled={wait > 0 || busy} className="py-1 font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline">
            {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
          </button>
        )}
      </div>
    </form>
  );
}

function Form({ mode, onStep }) {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [values, setValues] = useState({ name: '', email: '', phone: '', password: '', workspaceName: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const signup = mode === 'signup';
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const toStep = (c) => { setChallenge(c); onStep?.(c ? 'otp' : 'form'); };

  function finish(data) {
    qc.setQueryData(['me'], data);
    const next = params.get('next');
    if (signup || !data.user?.onboarded_at) { router.replace('/welcome'); return; }
    router.replace(['/app', '/admin', '/docs'].some((p) => next?.startsWith(p)) ? next : '/app');
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMessage('');
    try {
      const body = signup
        ? { ...values, workspaceName: values.workspaceName || undefined, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone.replace('Asia/Calcutta', 'Asia/Kolkata') }
        : { email: values.email, password: values.password };
      const data = await api(`/auth/${mode}`, { method: 'POST', body });
      if (data.otpRequired) toStep(data);
      else finish(data);
    } catch (err) {
      setErrors(errorsOf(err));
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (challenge) return <OtpStep initial={challenge} onDone={finish} onBack={() => toStep(null)} />;

  return (
    <form onSubmit={submit} className="space-y-4">
      {signup && <Field label="Your name" error={errors.name}><Input value={values.name} onChange={set('name')} autoComplete="name" required /></Field>}
      <Field label="Work email" error={errors.email}><Input type="email" value={values.email} onChange={set('email')} autoComplete="email" required /></Field>
      {signup && (
        <Field label="Mobile number" error={errors.phone} hint="We'll text a code to verify it. Used for sign-in codes.">
          <div className="flex">
            <span className="flex shrink-0 items-center whitespace-nowrap rounded-l-lg border border-r-0 border-input bg-muted px-3 text-sm font-medium text-muted-foreground">🇮🇳 +91</span>
            <Input className="min-w-0 rounded-l-none" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={values.phone} onChange={set('phone')} required />
          </div>
        </Field>
      )}
      <Field label="Password" error={errors.password} hint={signup ? 'At least 8 characters' : undefined}>
        <PasswordInput value={values.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} required />
      </Field>
      {signup && <Field label="Brand or agency name" hint="You can add more brands later"><Input value={values.workspaceName} onChange={set('workspaceName')} placeholder="e.g. Ritz Media World" /></Field>}
      {message && !Object.keys(errors).length && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>}
      <Button type="submit" variant="brand" className="w-full" size="lg" loading={busy}>Continue</Button>
      <p className="text-center text-xs text-muted-foreground">{signup ? 'Next: verify your mobile number with an SMS code.' : 'Next: enter the code we text to your mobile.'}</p>
    </form>
  );
}

function ProductPreview() {
  const bars = [38, 52, 44, 66, 58, 80, 72, 94, 70, 86, 64, 100];
  const posts = [
    { t: 'Reel · 6:30 PM', c: 'bg-fuchsia-400' },
    { t: 'Carousel · 11:00 AM', c: 'bg-emerald-400' },
    { t: 'Story · 9:15 PM', c: 'bg-amber-400' },
  ];
  return (
    <div className="relative w-full max-w-[460px]">
      <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-2xl backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-lg bg-white/15 text-[11px] font-bold">YB</span>
            <div className="text-xs"><div className="font-semibold">Your brand</div><div className="text-white/50">Sample view</div></div>
          </div>
          <div className="flex -space-x-1">{['instagram', 'youtube'].map((p) => <PlatformIcon key={p} platform={p} size="sm" className="size-5 rounded-md ring-2 ring-navy-800" />)}</div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[['Reach', '1.2M', '+18%'], ['Engagement', '6.4%', '+0.9'], ['Scheduled', '42', 'this week']].map(([l, v, d]) => (
            <div key={l} className="rounded-xl bg-white/[0.07] p-2.5">
              <div className="text-[10px] text-white/55">{l}</div>
              <div className="font-display text-lg font-extrabold">{v}</div>
              <div className="text-[10px] text-emerald-300">{d}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-xl bg-white/[0.07] p-3">
          <div className="mb-2 flex justify-between text-[10px] text-white/55"><span>Reach, last 12 weeks</span><span>Instagram</span></div>
          <div className="flex h-24 items-end gap-1.5">
            {bars.map((h, i) => <div key={i} className="flex-1 rounded-t-[3px] bg-gradient-to-t from-violet-500 to-fuchsia-300" style={{ height: `${h}%`, opacity: 0.55 + i * 0.035 }} />)}
          </div>
        </div>
      </div>
      <div className="absolute -bottom-10 -left-8 w-56 rounded-2xl border border-white/10 bg-navy-800/95 p-3 shadow-2xl">
        <div className="mb-2 text-[11px] font-semibold text-white/70">Today in the planner</div>
        <div className="space-y-1.5">
          {posts.map((p) => <div key={p.t} className="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2 py-1.5 text-[11px]"><span className={`h-5 w-1 rounded-full ${p.c}`} />{p.t}</div>)}
        </div>
      </div>
    </div>
  );
}

export function AuthPage({ mode }) {
  const signup = mode === 'signup';
  const [step, setStep] = useState('form');
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-card lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex min-w-0 flex-col px-5 py-6 sm:px-12 sm:py-8">
        <div className="flex items-center justify-between gap-3"><div className="flex items-baseline gap-2"><Logo /><span className="text-xs font-medium text-muted-foreground max-[380px]:hidden">by Ritz Media World</span></div><ThemeToggle /></div>
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-8 sm:py-10">
          <div className="mb-6 sm:mb-8">
            <h1 className="text-balance text-2xl font-extrabold leading-tight sm:text-[28px]">{step === 'otp' ? "Verify it's you" : signup ? 'Create your PostPilot account' : 'Sign in to PostPilot'}</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">{step === 'otp' ? 'One more step to keep your brands safe.' : signup ? 'Plan, publish and measure every brand from one place. Free plan, no card needed.' : 'Welcome back. Manage every brand and profile from one place.'}</p>
          </div>
          <Suspense><Form mode={mode} onStep={setStep} /></Suspense>
          {step === 'form' && (
            <p className="mt-6 border-t pt-5 text-center text-sm text-muted-foreground sm:mt-8 sm:pt-6">
              {signup ? 'Already have an account? ' : 'New to PostPilot? '}
              <Link href={signup ? '/login' : '/signup'} className="font-semibold text-primary hover:underline">{signup ? 'Sign in' : 'Create a free account'}</Link>
            </p>
          )}
        </div>
        <p className="text-center text-xs text-muted-foreground">© {new Date().getFullYear()} PostPilot by Ritz Media World · Secured with SMS verification</p>
      </div>
      <div className="relative hidden overflow-hidden bg-navy-gradient lg:block">
        <div className="absolute inset-0 grid-bg opacity-[0.06]" />
        <div className="absolute -right-24 top-10 size-96 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="absolute -bottom-32 left-10 size-96 rounded-full bg-violet-600/30 blur-3xl" />
        <div className="relative flex h-full flex-col justify-center gap-14 px-14 py-16 text-white xl:px-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-fuchsia-100"><span className="size-1.5 rounded-full bg-emerald-400" />Built for agencies and brands</span>
            <h2 className="mt-5 max-w-lg text-[40px] font-extrabold leading-[1.1]">Every brand. Every profile. One planner.</h2>
            <ul className="mt-6 space-y-3 text-[15px] text-white/80">
              {POINTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3"><span className="grid size-7 place-items-center rounded-lg bg-white/10"><Icon className="size-4 text-fuchsia-300" /></span>{text}</li>
              ))}
            </ul>
          </div>
          <ProductPreview />
        </div>
      </div>
    </div>
  );
}
