'use client';

import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, Trash2, Building2, Megaphone, Sparkles, UserRound, HelpCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Avatar, Button, Field, Input, Select } from '@/components/ui';

export const USE_CASES = [
  { value: 'agency', label: 'Agency', hint: 'I manage brands for clients', icon: Building2 },
  { value: 'brand', label: 'Brand / business', hint: 'I run our own brand', icon: Megaphone },
  { value: 'creator', label: 'Creator', hint: 'I post as myself', icon: Sparkles },
  { value: 'freelancer', label: 'Freelancer', hint: 'Social media manager', icon: UserRound },
  { value: 'other', label: 'Something else', hint: '', icon: HelpCircle },
];
export const TEAM_SIZES = ['1', '2-5', '6-20', '21-50', '50+'];

/** Keep the cached /auth/me user in step with the saved profile. */
export function useSyncMe() {
  const qc = useQueryClient();
  return (profile) => qc.setQueryData(['me'], (old) => (old ? { ...old, user: { ...old.user, ...profile } } : old));
}

export function AvatarPicker({ profile, onChange, size = 'lg', stacked = false }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const sync = useSyncMe();

  async function upload(file) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('avatar', file);
      const d = await api('/profile/avatar', { method: 'POST', form });
      sync(d.profile); onChange?.(d.profile);
      toast.success('Photo updated');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  async function remove() {
    setBusy(true);
    try { const d = await api('/profile/avatar', { method: 'DELETE' }); sync(d.profile); onChange?.(d.profile); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  const box = size === 'lg' ? 'size-24' : 'size-16';
  return (
    <div className={cn('flex', stacked ? 'flex-col items-start gap-3' : 'items-center gap-4 sm:gap-5')}>
      <button type="button" onClick={() => input.current?.click()} className={cn('group relative shrink-0 rounded-full ring-4', stacked ? 'ring-card' : 'ring-accent', box)} aria-label="Change photo">
        <Avatar src={profile.avatar_url} name={profile.name || '?'} className={cn(box, 'text-2xl')} />
        <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100"><Camera className="size-5" /></span>
        <span className="absolute -bottom-0.5 -right-0.5 grid size-8 place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow"><Camera className="size-3.5" /></span>
      </button>
      <div className="min-w-0 space-y-2">
        {!stacked && <p className="text-sm font-semibold">Profile photo</p>}
        {!stacked && <p className="text-xs text-muted-foreground">JPG, PNG or WEBP, up to 8 MB. Shown to your team.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" loading={busy} onClick={() => input.current?.click()}><Camera />{profile.avatar_url ? 'Change' : 'Upload'}</Button>
          {profile.avatar_url && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={remove}><Trash2 />Remove</Button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
    </div>
  );
}

export function UseCasePicker({ value, onChange }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {USE_CASES.map(({ value: v, label, hint, icon: Icon }) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={cn('flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 text-left transition hover:border-primary/50',
            value === v && 'border-primary bg-accent ring-2 ring-primary/20')}>
          <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', value === v ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}><Icon className="size-4" /></span>
          <span className="min-w-0"><span className="block text-sm font-semibold">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
        </button>
      ))}
    </div>
  );
}

export function TeamSizePicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {TEAM_SIZES.map((t) => (
        <button key={t} type="button" onClick={() => onChange(t)}
          className={cn('h-9 min-w-[64px] rounded-lg border bg-card px-3 max-lg:h-10 text-sm font-semibold transition hover:border-primary/50', value === t && 'border-primary bg-primary text-primary-foreground')}>
          {t === '1' ? 'Just me' : t}
        </button>
      ))}
    </div>
  );
}

export function TimezoneSelect({ value, onChange }) {
  const zones = useMemo(() => (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [value]), [value]);
  return <Select value={value} onChange={(e) => onChange(e.target.value)}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>;
}

/** Name / job title / company inputs. */
export function DetailFields({ values, set, errors = {} }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" error={errors.name} className="sm:col-span-2"><Input value={values.name || ''} onChange={set('name')} autoComplete="name" required /></Field>
      <Field label="Job title" error={errors.job_title}><Input value={values.job_title || ''} onChange={set('job_title')} placeholder="e.g. Social media manager" /></Field>
      <Field label="Company / agency" error={errors.company}><Input value={values.company || ''} onChange={set('company')} placeholder="e.g. Ritz Media World" /></Field>
    </div>
  );
}
