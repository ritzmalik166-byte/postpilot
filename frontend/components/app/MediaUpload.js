'use client';

import { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UploadCloud, Check, Film } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Dialog, DialogContent, Skeleton, Segmented } from '@/components/ui';
import { cn } from '@/lib/utils';
import { MediaView } from './bits';

export function useUpload(onDone) {
  const qc = useQueryClient();
  const { workspace } = useSession();
  return useMutation({
    mutationFn: (files) => {
      const form = new FormData();
      files.forEach((f) => form.append('files', f));
      return api('/media', { method: 'POST', form });
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['media', workspace.id] });
      toast.success(`${d.media.length} file${d.media.length > 1 ? 's' : ''} uploaded`);
      onDone?.(d.media);
    },
    onError: (e) => toast.error(e.message),
  });
}

export function DropArea({ onFiles, uploading, compact, className }) {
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
      <p className="text-sm font-medium">{uploading ? 'Uploading…' : isDragActive ? 'Drop to upload' : 'Drag files here or click to browse'}</p>
      {!compact && <p className="text-xs text-muted-foreground">JPG, PNG, WEBP, HEIC images (converted to Instagram-ready JPEG) and MP4/MOV videos</p>}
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
          <DropArea compact onFiles={(f) => upload.mutate(f)} uploading={upload.isPending} />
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
