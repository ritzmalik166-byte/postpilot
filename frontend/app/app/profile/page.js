'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Smartphone, KeyRound, ShieldCheck, Mail, CalendarDays, Briefcase, Globe2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, PageHeader, Skeleton } from '@/components/ui';
import { BrandAvatar } from '@/components/app/BrandParts';
import { AvatarPicker, DetailFields, TeamSizePicker, TimezoneSelect, UseCasePicker, USE_CASES, useSyncMe } from '@/components/app/ProfileForm';

const errorsOf = (e) => Object.fromEntries(Object.entries(e.details || {}).map(([k, v]) => [k, v?.[0]]));

function PasswordCard() {
  const [v, setV] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const change = useMutation({
    mutationFn: () => api('/profile/password', { method: 'POST', body: { current: v.current, next: v.next } }),
    onSuccess: (d) => { toast.success(d.signedOut ? `Password changed. Signed out ${d.signedOut} other session${d.signedOut === 1 ? '' : 's'}.` : 'Password changed'); setV({ current: '', next: '', confirm: '' }); },
    onError: (e) => { setErrors(errorsOf(e)); toast.error(e.message); },
  });
  const submit = (e) => {
    e.preventDefault(); setErrors({});
    if (v.next !== v.confirm) { setErrors({ confirm: 'Passwords do not match' }); return; }
    change.mutate();
  };
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-primary" />Password</CardTitle><CardDescription>Changing it signs you out on every other device.</CardDescription></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          <Field label="Current password" error={errors.current}><Input type="password" value={v.current} onChange={set('current')} autoComplete="current-password" required /></Field>
          <Field label="New password" error={errors.next} hint="At least 8 characters"><Input type="password" value={v.next} onChange={set('next')} autoComplete="new-password" required /></Field>
          <Field label="Confirm new password" error={errors.confirm}><Input type="password" value={v.confirm} onChange={set('confirm')} autoComplete="new-password" required /></Field>
          <div className="sm:col-span-3 lg:col-span-1 xl:col-span-3"><Button type="submit" variant="outline" loading={change.isPending}>Update password</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

const CONTACT = {
  email: {
    title: 'Email address', icon: Mail, field: 'email', label: 'New email address', button: 'Change email', done: 'Email address updated',
    description: 'Used to sign in. A change is confirmed with a code sent by SMS to your verified mobile number.',
    input: { type: 'email', autoComplete: 'email', placeholder: 'name@company.com' }, show: (v) => v,
  },
  phone: {
    title: 'Mobile number', icon: Smartphone, field: 'phone', label: 'New mobile number', button: 'Change number', done: 'Mobile number updated',
    description: 'Receives your sign-in codes. A new number is verified with a code sent to it by SMS.',
    input: { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '98XXXXXXXX' }, show: (v) => (v ? `+91 ${v}` : 'Not added'),
  },
};

/** Change email or mobile in two steps: new value + current password, then the SMS code. */
function VerifiedContact({ kind, profile, onSaved }) {
  const cfg = CONTACT[kind];
  const [step, setStep] = useState('view'); // view | form | otp
  const [value, setValue] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  const reset = () => { setStep('view'); setValue(''); setPassword(''); setCode(''); setSent(null); };
  const onSent = (r) => { setSent(r); setCooldown(r.resendIn || 45); setStep('otp'); toast.success(`Code sent to ${r.phone}`); };

  const request = useMutation({
    mutationFn: () => api(`/profile/${kind}/request`, { method: 'POST', body: { [cfg.field]: value.trim(), currentPassword: password } }),
    onSuccess: onSent, onError: (e) => toast.error(e.message),
  });
  const resend = useMutation({
    mutationFn: () => api('/auth/otp/resend', { method: 'POST', body: { challenge: sent.challenge } }),
    onSuccess: onSent, onError: (e) => toast.error(e.message),
  });
  const verify = useMutation({
    mutationFn: () => api(`/profile/${kind}/verify`, { method: 'POST', body: { challenge: sent.challenge, code } }),
    onSuccess: (d) => { toast.success(cfg.done); onSaved(d.profile); reset(); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><cfg.icon className="size-4 text-primary" />{cfg.title}</CardTitle><CardDescription>{cfg.description}</CardDescription></CardHeader>
      <CardContent>
        {step === 'view' && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
            <span className="min-w-0 grow basis-40 break-all text-sm font-semibold tabular-nums">{cfg.show(profile[cfg.field])}</span>
            {kind === 'phone' && (profile.phone_verified_at ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Not verified</Badge>)}
            <Button variant="outline" size="sm" onClick={() => setStep('form')}>{cfg.button}</Button>
          </div>
        )}
        {step === 'form' && (
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); request.mutate(); }}>
            <Field label={cfg.label}><Input {...cfg.input} value={value} onChange={(e) => setValue(e.target.value)} required autoFocus /></Field>
            <Field label="Current password" hint="Confirms it's really you"><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" variant="brand" loading={request.isPending}>Send code</Button>
              <Button type="button" variant="ghost" onClick={reset}>Cancel</Button>
            </div>
          </form>
        )}
        {step === 'otp' && (
          <form className="max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); verify.mutate(); }}>
            <p className="text-sm text-muted-foreground">Enter the code sent by SMS to <span className="whitespace-nowrap font-semibold text-foreground">{sent?.phone}</span>.</p>
            <Field label="Verification code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-lg tracking-[0.4em]" required /></Field>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="brand" loading={verify.isPending} disabled={code.length < 4}>Verify and update</Button>
              <Button type="button" variant="ghost" onClick={reset}>Cancel</Button>
              <button type="button" className="ml-auto text-sm font-semibold text-primary disabled:text-muted-foreground max-lg:min-h-10" disabled={cooldown > 0 || resend.isPending} onClick={() => resend.mutate()}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/** Left column: who you are and what you can access. */
function ProfileSummary({ profile, onAvatar }) {
  const { workspaces } = useSession();
  const useCase = USE_CASES.find((u) => u.value === profile.use_case);
  const Row = ({ icon: Icon, children }) => <div className="flex items-center gap-2.5"><Icon className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 [overflow-wrap:anywhere]">{children}</span></div>;
  return (
    <Card className="overflow-hidden lg:sticky lg:top-[calc(var(--header-h)+0.5rem)]">
      <div className="h-20 bg-navy-gradient" />
      <CardContent className="-mt-12 space-y-5">
        <AvatarPicker stacked profile={profile} onChange={onAvatar} />
        <div>
          <p className="text-lg font-bold leading-tight [overflow-wrap:anywhere]">{profile.name}</p>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{[profile.job_title, profile.company].filter(Boolean).join(' · ') || 'Add your job title and company'}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {useCase && <Badge tone="primary">{useCase.label}</Badge>}
            {profile.is_superadmin ? <Badge tone="primary"><ShieldCheck />Platform admin</Badge> : null}
          </div>
        </div>
        <div className="space-y-3 text-sm">
          <Row icon={Mail}>{profile.email}</Row>
          <Row icon={Smartphone}><span className="tabular-nums">{profile.phone ? `+91 ${profile.phone}` : 'No mobile number'}</span></Row>
          <Row icon={Globe2}>{String(profile.timezone || '').replace(/_/g, ' ')}</Row>
          <Row icon={CalendarDays}>Joined {new Date(profile.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</Row>
        </div>
        {workspaces?.length > 0 && (
          <div className="border-t pt-4">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Briefcase className="size-3.5" />Brands and your role</p>
            <ul className="space-y-2">
              {workspaces.map((w) => (
                <li key={w.id} className="flex items-center gap-2.5 text-sm">
                  <BrandAvatar brand={w} className="size-7 rounded-md text-[10px]" />
                  <span className="min-w-0 flex-1 truncate font-medium">{w.name}</span>
                  <Badge tone="outline" className="capitalize">{w.role}</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ProfilePage() {
  const sync = useSyncMe();
  const { data } = useQuery({ queryKey: ['profile'], queryFn: () => api('/profile') });
  const [values, setValues] = useState(null);
  const [saved, setSaved] = useState(null);
  const [errors, setErrors] = useState({});
  useEffect(() => { if (data?.profile) { setValues(data.profile); setSaved(data.profile); } }, [data]);
  const applied = (p) => { sync(p); setSaved(p); setValues((v) => ({ ...v, email: p.email, phone: p.phone, phone_verified_at: p.phone_verified_at, avatar_url: p.avatar_url })); };

  const save = useMutation({
    mutationFn: () => api('/profile', { method: 'PATCH', body: { name: values.name, job_title: values.job_title || null, company: values.company || null, use_case: values.use_case || null, team_size: values.team_size || null, timezone: values.timezone } }),
    onSuccess: (d) => { sync(d.profile); setValues(d.profile); setSaved(d.profile); toast.success('Profile saved'); },
    onError: (e) => { setErrors(errorsOf(e)); toast.error(e.message); },
  });

  if (!values || !saved) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]"><Skeleton className="h-96" /><Skeleton className="h-96" /></div></div>;
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e?.target ? e.target.value : e }));

  return (
    <div>
      <PageHeader title="My profile" description="Manage your details, sign-in email and mobile number, and password. Brand settings live under Settings." />
      <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <ProfileSummary profile={saved} onAvatar={applied} />
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle><CardDescription>How you appear to your team.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={(e) => { e.preventDefault(); setErrors({}); save.mutate(); }} className="space-y-6">
                <DetailFields values={values} set={set} errors={errors} />
                <Field label="I'm a…"><UseCasePicker value={values.use_case} onChange={set('use_case')} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Team size"><TeamSizePicker value={values.team_size} onChange={set('team_size')} /></Field>
                  <Field label="My time zone" error={errors.timezone}><TimezoneSelect value={values.timezone} onChange={set('timezone')} /></Field>
                </div>
                <div className="flex justify-end border-t pt-5"><Button type="submit" variant="brand" loading={save.isPending}>Save profile</Button></div>
              </form>
            </CardContent>
          </Card>
          <VerifiedContact kind="email" profile={saved} onSaved={applied} />
          <VerifiedContact kind="phone" profile={saved} onSaved={applied} />
          <PasswordCard />
        </div>
      </div>
    </div>
  );
}
