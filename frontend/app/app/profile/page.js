'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Smartphone, KeyRound, ShieldCheck, Mail, CalendarDays } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, PageHeader, Skeleton } from '@/components/ui';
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
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
          <Field label="Current password" error={errors.current}><Input type="password" value={v.current} onChange={set('current')} autoComplete="current-password" required /></Field>
          <Field label="New password" error={errors.next} hint="At least 8 characters"><Input type="password" value={v.next} onChange={set('next')} autoComplete="new-password" required /></Field>
          <Field label="Confirm new password" error={errors.confirm}><Input type="password" value={v.confirm} onChange={set('confirm')} autoComplete="new-password" required /></Field>
          <div className="sm:col-span-3"><Button type="submit" variant="outline" loading={change.isPending}>Update password</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ProfilePage() {
  const sync = useSyncMe();
  const { data } = useQuery({ queryKey: ['profile'], queryFn: () => api('/profile') });
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  useEffect(() => { if (data?.profile) setValues(data.profile); }, [data]);

  const save = useMutation({
    mutationFn: () => api('/profile', { method: 'PATCH', body: { name: values.name, job_title: values.job_title || null, company: values.company || null, use_case: values.use_case || null, team_size: values.team_size || null, timezone: values.timezone } }),
    onSuccess: (d) => { sync(d.profile); setValues(d.profile); toast.success('Profile saved'); },
    onError: (e) => { setErrors(errorsOf(e)); toast.error(e.message); },
  });

  if (!values) return <div className="max-w-4xl space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-72" /></div>;
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e?.target ? e.target.value : e }));
  const useCase = USE_CASES.find((u) => u.value === values.use_case);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="My profile" description="Your personal details. Brand settings live under Settings." />

      <Card className="overflow-hidden">
        <div className="h-24 bg-navy-gradient" />
        <div className="-mt-10 flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <AvatarPicker profile={values} onChange={(p) => setValues((v) => ({ ...v, avatar_url: p.avatar_url }))} />
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {useCase && <Badge tone="primary">{useCase.label}</Badge>}
            {values.is_superadmin ? <Badge tone="primary"><ShieldCheck />Platform admin</Badge> : null}
            <Badge tone="outline"><CalendarDays />Joined {new Date(values.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</Badge>
          </div>
        </div>
      </Card>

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

      <Card>
        <CardHeader><CardTitle>Sign-in</CardTitle><CardDescription>Your email and the mobile number that receives sign-in codes.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl border p-3">
            <span className="grid size-9 place-items-center rounded-lg bg-accent text-primary"><Mail className="size-4" /></span>
            <div className="min-w-0"><p className="text-xs text-muted-foreground">Email</p><p className="truncate text-sm font-semibold">{values.email}</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border p-3">
            <span className="grid size-9 place-items-center rounded-lg bg-accent text-primary"><Smartphone className="size-4" /></span>
            <div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">Mobile (SMS codes)</p><p className="text-sm font-semibold">{values.phone ? `+91 ${values.phone}` : 'Not added'}</p></div>
            {values.phone_verified_at ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Not verified</Badge>}
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">To change your mobile number, ask a PostPilot admin to reset it. You&apos;ll add and verify the new one at your next sign-in.</p>
        </CardContent>
      </Card>

      <PasswordCard />
    </div>
  );
}
