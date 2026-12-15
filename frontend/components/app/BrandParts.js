'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Avatar, Button, Dialog, DialogContent, Field, Input, Select } from '@/components/ui';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_LOGO_MB = 8;

/** Browsers list some zones under an older name (Asia/Calcutta for Asia/Kolkata), so make sure the saved one is always an option. */
export const withZone = (zones, current) => (zones.includes(current) ? zones : [current, ...zones]);

/** A brand's logo, or its initials when it has none. Square with soft corners so it never reads as a person. */
export function BrandAvatar({ brand, className }) {
  return <Avatar src={brand?.logo_url} name={brand?.name || '?'} className={cn('size-9 rounded-lg', className)} />;
}

/** Returns an error message, or null when the file is a usable logo. */
export function checkLogoFile(file) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Use a JPG, PNG or WEBP image.';
  if (file.size > MAX_LOGO_MB * 1024 * 1024) return `Keep the image under ${MAX_LOGO_MB} MB.`;
  return null;
}

/**
 * Logo chooser: click or drop an image. `src` is what to show now (a saved URL or a local preview),
 * `onPick(file)` fires with a validated file, `onRemove` clears it.
 */
export function LogoPicker({ src, name, onPick, onRemove, busy, disabled }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const take = (file) => {
    if (!file) return;
    const problem = checkLogoFile(file);
    if (problem) toast.error(problem);
    else onPick(file);
  };
  return (
    <div
      onDragOver={(e) => { if (!disabled) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) take(e.dataTransfer.files?.[0]); }}
      className={cn('flex items-center gap-3 rounded-xl border border-dashed p-3 transition-colors sm:gap-4 sm:p-4', over ? 'border-primary bg-accent' : 'bg-muted/40')}
    >
      <button type="button" disabled={disabled} onClick={() => input.current?.click()} aria-label="Choose a brand image"
        className="group relative size-14 shrink-0 overflow-hidden rounded-2xl sm:size-[72px] ring-1 ring-border transition hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none">
        {src
          ? <img src={src} alt="" className="size-full object-cover" />
          : name?.trim()
            ? <Avatar name={name} className="size-full rounded-none text-xl" />
            : <span className="grid size-full place-items-center bg-card text-muted-foreground"><ImagePlus className="size-6" /></span>}
        {!disabled && <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100"><Upload className="size-5" /></span>}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Brand image</p>
        <p className="mt-0.5 text-xs text-muted-foreground">Logo or icon, shown wherever this brand appears. JPG, PNG or WEBP. Drop it here or choose a file.</p>
        {!disabled && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" loading={busy} onClick={() => input.current?.click()}><Upload />{src ? 'Change image' : 'Upload image'}</Button>
            {src && onRemove && <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={onRemove}><Trash2 />Remove</Button>}
          </div>
        )}
      </div>
      <input ref={input} type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

/** "Add brand": name, time zone and an optional image. The new brand becomes the active one. */
export function AddBrandDialog({ open, onOpenChange, defaultTimezone = 'Asia/Kolkata', onCreated }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState(defaultTimezone);
  const [file, setFile] = useState(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { if (open) { setName(''); setFile(null); setTimezone(defaultTimezone); } }, [open, defaultTimezone]);
  const zones = useMemo(() => withZone(Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [], defaultTimezone), [defaultTimezone]);

  const create = useMutation({
    mutationFn: async () => {
      const made = await api('/workspaces', { method: 'POST', body: { name: name.trim(), timezone } });
      let { workspaces } = made;
      let logoError = null;
      if (file) {
        const form = new FormData();
        form.append('logo', file);
        try { ({ workspaces } = await api('/workspaces/current/logo', { method: 'POST', form, workspaceId: made.id })); } catch (e) { logoError = e.message; }
      }
      return { id: made.id, workspaces, logoError };
    },
    onSuccess: ({ id, workspaces, logoError }) => {
      qc.setQueryData(['me'], (old) => ({ ...old, workspaces }));
      if (logoError) toast.warning('Brand created, but the image was not saved', { description: `${logoError} You can add it under Brand settings.` });
      else toast.success(`${name.trim()} is ready`, { description: 'Next, connect its social profiles.' });
      onOpenChange(false);
      onCreated?.(id);
    },
    onError: (e) => toast.error(e.message),
  });
  const valid = name.trim().length >= 2;

  return (
    <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
      <DialogContent title="Add a brand" description="Each brand keeps its own social profiles, posts, inbox and reports. You can change these details later in Brand settings.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }}>
          <LogoPicker src={preview} name={name} onPick={setFile} onRemove={() => setFile(null)} />
          <Field label="Brand name" hint="Your company, a client or a product line.">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sunrise Bakery" maxLength={120} autoFocus />
          </Field>
          <Field label="Time zone" hint="The planner and scheduler for this brand use this zone.">
            <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select>
          </Field>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
            <Button type="submit" variant="brand" disabled={!valid} loading={create.isPending}>Create brand</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
