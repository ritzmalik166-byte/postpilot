'use client';

import { useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UploadCloud, Check, Film } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Dialog, DialogContent, Skeleton, Segmented } from '@/components/ui';
import { cn } from '@/lib/utils';
import { MediaView } from './bits';

const fmtBytes = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fmtSecs = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : `${Math.max(0, Math.round(s))}s`);

/** Upload mutation plus live progress: { files, name, loaded, total, pct, speed (bytes/s), eta (s), started, sentAt }. */
export function useUpload(onDone) {
  const qc = useQueryClient();
  const { workspace } = useSession();
  const [progress, setProgress] = useState(null);
  const mutation = useMutation({
    mutationFn: (files) => {
      const form = new FormData();
      files.forEach((f) => form.append('files', f));
      const total = files.reduce((n, f) => n + f.size, 0);
      const started = Date.now();
      const samples = [{ t: started, loaded: 0 }]; // last few seconds, so speed follows the connection as it changes
      const base = { files: files.length, name: files[0]?.name, loaded: 0, total, pct: 0, speed: 0, eta: null, started, sentAt: null };
      setProgress(base);
      return api('/media', {
        method: 'POST', form,
        onUploadProgress: ({ loaded, total: t }) => {
          const now = Date.now();
          samples.push({ t: now, loaded });
          while (samples.length > 2 && now - samples[0].t > 4000) samples.shift();
          const dt = (now - samples[0].t) / 1000;
          const speed = dt > 0.3 ? (loaded - samples[0].loaded) / dt : 0;
          const done = loaded >= t;
          setProgress({
            ...base, loaded, total: t, pct: Math.min(100, Math.floor((loaded / t) * 100)), speed,
            eta: speed > 0 && !done ? (t - loaded) / speed : null, sentAt: done ? now : null,
          });
        },
      });
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['media', workspace.id] });
      toast.success(`${d.media.length} file${d.media.length > 1 ? 's' : ''} uploaded`);
      onDone?.(d.media);
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => setProgress(null),
  });
  return { ...mutation, progress };
}

function UploadProgress({ progress: p }) {
  const processing = p.sentAt != null;
  // Tick every second so elapsed time keeps moving even when no progress event arrives
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const elapsed = (now - p.started) / 1000;
  return (
    <div className="w-full max-w-sm space-y-2" role="status" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium">
          {processing ? 'Processing…' : `Uploading ${p.files > 1 ? `${p.files} files` : p.name}`}
        </span>
        <span className="shrink-0 font-semibold tabular-nums">{p.pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct}>
        <div className={cn('h-full rounded-full bg-brand-gradient transition-[width] duration-200 ease-out', processing && 'animate-pulse')} style={{ width: `${p.pct}%` }} />
      </div>
      <p className="text-xs tabular-nums text-muted-foreground">
        {processing
          ? `${fmtBytes(p.total)} sent · saving and optimising for Instagram · ${fmtSecs(elapsed)}`
          : p.loaded === 0
            ? `Starting upload of ${fmtBytes(p.total)} · ${fmtSecs(elapsed)}`
            : `${fmtBytes(p.loaded)} of ${fmtBytes(p.total)}${p.speed ? ` · ${fmtBytes(p.speed)}/s` : ''}${p.eta != null ? ` · about ${fmtSecs(p.eta)} left` : ''} · ${fmtSecs(elapsed)} elapsed`}
      </p>
    </div>
  );
}

export function DropArea({ onFiles, uploading, progress, compact, className }) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (files) => files.length && onFiles(files),
    accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.webp', '.heic'], 'video/mp4': ['.mp4'], 'video/quicktime': ['.mov'] },
    maxFiles: 10,
    disabled: uploading,
  });
  return (
    <div {...getRootProps()} className={cn(
      'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center transition-colors',
      compact ? 'px-4 py-6' : 'px-6 py-12',
      isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/50',
      className
    )}>
      <input {...getInputProps()} />
      <div className="rounded-full bg-accent p-2.5 text-accent-foreground"><UploadCloud className={cn('size-5', uploading && 'animate-bounce')} /></div>
      {uploading && progress
        ? <UploadProgress progress={progress} />
        : <p className="text-sm font-medium">{uploading ? 'Uploading…' : isDragActive ? 'Drop to upload' : 'Drag files here or click to browse'}</p>}
      {!compact && !uploading && <p className="text-xs text-muted-foreground">JPG, PNG, WEBP, HEIC images (converted to Instagram-ready JPEG) and MP4/MOV videos</p>}
    </div>
  );
}

/** Pick existing files from the library (or upload new ones). */
export function MediaPicker({ open, onOpenChange, selectedIds = [], onPick, max = 10 }) {
  const { workspace } = useSession();
  const [kind, setKind] = useState('all');
  const [picked, setPicked] = useState([]);
  const { data, isLoading } = useQuery({
    queryKey: ['media', workspace.id], queryFn: () => api('/media'), enabled: open, select: (d) => d.media,
  });
  const upload = useUpload((media) => setPicked((p) => [...p, ...media.map((m) => m.id)].slice(0, max)));
  const items = (data || []).filter((m) => kind === 'all' || m.kind === kind);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < max ? [...p, id] : p));
  const done = () => {
    onPick((data || []).filter((m) => picked.includes(m.id)).sort((a, b) => picked.indexOf(a.id) - picked.indexOf(b.id)));
    setPicked([]);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setPicked([]); }}>
      <DialogContent title="Media library" description="Pick files in the order they should appear." className="max-w-3xl">
        <div className="space-y-4">
          <DropArea compact onFiles={(f) => upload.mutate(f)} uploading={upload.isPending} progress={upload.progress} />
          <Segmented value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, { value: 'image', label: 'Images' }, { value: 'video', label: 'Videos' }]} />
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {isLoading && Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}
            {items.map((m) => {
              const n = picked.indexOf(m.id);
              const already = selectedIds.includes(m.id);
              return (
                <button key={m.id} type="button" disabled={already} onClick={() => toggle(m.id)}
                  className={cn('group relative aspect-square overflow-hidden rounded-lg bg-muted ring-offset-2 ring-offset-card transition', n >= 0 && 'ring-2 ring-primary', already && 'opacity-40')}>
                  <MediaView item={m} className="size-full" />
                  {m.kind === 'video' && <Film className="absolute left-1.5 top-1.5 size-4 text-white drop-shadow" />}
                  {n >= 0 && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{n + 1}</span>}
                  {already && <Check className="absolute inset-0 m-auto size-6 text-white" />}
                </button>
              );
            })}
          </div>
          {!isLoading && !items.length && <p className="py-6 text-center text-sm text-muted-foreground">No files yet. Upload some above.</p>}
        </div>
        <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex items-center justify-between border-t bg-card px-5 py-3">
          <span className="text-sm text-muted-foreground">{picked.length} selected</span>
          <Button onClick={done} disabled={!picked.length}>Add to post</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
