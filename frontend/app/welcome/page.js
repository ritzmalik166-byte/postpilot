'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/brand';
import { Button, Card, Field } from '@/components/ui';
import { AvatarPicker, DetailFields, TeamSizePicker, TimezoneSelect, UseCasePicker, useSyncMe } from '@/components/app/ProfileForm';

const STEPS = [
  { title: 'Tell us about you', sub: 'This is how your team sees you in PostPilot.' },
  { title: 'How will you use PostPilot?', sub: 'We tailor tips and defaults to the way you work.' },
  { title: 'Your time zone', sub: 'Posts are scheduled and shown in this zone. You can change it per brand later.' },
];

export default function WelcomePage() {
  const router = useRouter();
  const sync = useSyncMe();
  const { data: me, error } = useMe();
  const { data } = useQuery({ queryKey: ['profile'], queryFn: () => api('/profile'), enabled: !!me });
  const [step, setStep] = useState(0);
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (error?.status === 401) router.replace('/login?next=/welcome'); }, [error, router]);
  useEffect(() => {
    if (data?.profile && !values) {
      const p = data.profile;
      setValues({ ...p, timezone: p.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone });
    }
  }, [data, values]);

  if (!values) return <div className="grid min-h-dvh place-items-center"><Loader2 className="size-6 animate-spin text-primary" /></div>;

  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e?.target ? e.target.value : e }));

  async function save(complete) {
    setBusy(true); setErrors({});
    try {
      const body = { name: values.name, job_title: values.job_title || null, company: values.company || null, use_case: values.use_case || null, team_size: values.team_size || null, timezone: values.timezone };
      const d = await api('/profile', { method: 'PATCH', body: complete === 'skip' ? { completeSetup: true } : { ...body, completeSetup: !!complete } });
      sync(d.profile);
      return true;
    } catch (e) {
      setErrors(Object.fromEntries(Object.entries(e.details || {}).map(([k, v]) => [k, v?.[0]])));
      toast.error(e.message);
      return false;
    } finally { setBusy(false); }
  }

  async function next() {
    if (step === 0 && (values.name || '').trim().length < 2) { setErrors({ name: 'Enter your name' }); return; }
    if (step < STEPS.length - 1) { if (await save(false)) setStep(step + 1); return; }
    if (await save(true)) { toast.success('You are all set'); router.replace('/app/accounts'); }
  }
  async function skip() { if (await save('skip')) router.replace('/app'); }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="absolute inset-x-0 top-0 -z-10 h-80 bg-navy-gradient" />
      <div className="absolute inset-x-0 top-0 -z-10 h-80 grid-bg opacity-[0.07]" />
      <div className="mx-auto flex max-w-2xl flex-col px-4 py-6 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <Logo href="/app" inverted />
          <button type="button" onClick={skip} className="-mr-2 whitespace-nowrap rounded-md px-2 py-2 text-sm font-semibold text-white/75 hover:text-white">Skip for now</button>
        </div>

        <div className="mt-7 text-white sm:mt-10">
          <p className="text-sm font-semibold text-fuchsia-200">Step {step + 1} of {STEPS.length} · Set up your profile</p>
          <h1 className="mt-1 text-balance text-2xl font-extrabold sm:text-3xl">{STEPS[step].title}</h1>
          <p className="mt-1 text-sm text-white/75 sm:text-base">{STEPS[step].sub}</p>
          <div className="mt-5 flex gap-2">
            {STEPS.map((_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-white' : 'bg-white/25')} />)}
          </div>
        </div>

        <Card className="mt-6 p-5 shadow-lift sm:p-8">
          <div key={step} className="min-w-0 animate-fade-up space-y-6">
            {step === 0 && (
              <>
                <AvatarPicker profile={values} onChange={(p) => setValues((v) => ({ ...v, avatar_url: p.avatar_url }))} />
                <DetailFields values={values} set={set} errors={errors} />
              </>
            )}
            {step === 1 && (
              <>
                <Field label="I'm a…"><UseCasePicker value={values.use_case} onChange={set('use_case')} /></Field>
                <Field label="Team size"><TeamSizePicker value={values.team_size} onChange={set('team_size')} /></Field>
              </>
            )}
            {step === 2 && (
              <>
                <Field label="Time zone" error={errors.timezone} hint="Detected from your browser"><TimezoneSelect value={values.timezone} onChange={set('timezone')} /></Field>
                <div className="rounded-xl border bg-accent/60 p-4 text-sm">
                  <p className="font-semibold">Next: connect your first profile</p>
                  <p className="mt-1 text-muted-foreground">After this step you&apos;ll land on Connections, where you can add Instagram and YouTube profiles to {me?.workspaces?.[0]?.name || 'your brand'}.</p>
                </div>
              </>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 border-t pt-5 sm:mt-8">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0 || busy} className={cn(step === 0 && 'invisible')}><ArrowLeft />Back</Button>
            <Button variant="brand" onClick={next} loading={busy}>
              {step === STEPS.length - 1 ? <><Check />Finish setup</> : <>Continue<ArrowRight /></>}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
