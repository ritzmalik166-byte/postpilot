'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Film, Trash2, Copy } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { relative } from '@/lib/time';
import { Segmented, Skeleton, PageHeader, Button, Tip, Badge } from '@/components/ui';
import { DropArea, useUpload } from '@/components/app/MediaUpload';
import { MediaView } from '@/components/app/bits';
import { confirm } from '@/components/confirm';

const size = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

export default function MediaPage() {
  const { workspace } = useSession();
  const qc = useQueryClient();
  const [kind, setKind] = useState('all');
  const { data, isLoading } = useQuery({ queryKey: ['media', workspace.id], queryFn: () => api('/media'), select: (d) => d.media });
  const upload = useUpload();
  const remove = useMutation({
    mutationFn: (id) => api(`/media/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['media', workspace.id] }); toast.success('File deleted'); },
    onError: (e) => toast.error(e.message),
  });
  const items = (data || []).filter((m) => kind === 'all' || m.kind === kind);

  return (
    <div>
      <PageHeader title="Media library" description="Images are converted to Instagram-ready JPEG (max 1440px wide) on upload."
        actions={<Segmented value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, { value: 'image', label: 'Images' }, { value: 'video', label: 'Videos' }]} />} />
      <DropArea onFiles={(f) => upload.mutate(f)} uploading={upload.isPending} progress={upload.progress} className="mb-6" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {isLoading && Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="aspect-square" />)}
        {items.map((m) => (
          <figure key={m.id} className="group overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="relative aspect-square bg-muted">
              <MediaView item={m} controls={m.kind === 'video'} className="size-full" />
              {m.source === 'drive' && <Badge tone="primary" className="absolute bottom-2 left-2 bg-card">Google Drive</Badge>}
              {m.kind === 'video' && <Film className="pointer-events-none absolute left-2 top-2 size-4 text-white drop-shadow" />}
              <div className="touch-show absolute right-2 top-2 flex gap-1 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
                <Tip content={m.source === 'drive' ? 'Copy Drive link' : 'Copy public URL'}><Button size="icon" variant="secondary" className="size-8 shadow-md sm:size-7" aria-label="Copy URL" onClick={() => { navigator.clipboard.writeText(m.url); toast.success('URL copied'); }}><Copy /></Button></Tip>
                <Tip content={m.used_in ? 'Used in a post' : 'Delete'}>
                  <Button size="icon" variant="destructive" className="size-8 shadow-md sm:size-7" aria-label="Delete file" disabled={m.used_in > 0} onClick={async () => (await confirm({ title: 'Delete this file?', description: 'It is removed from the media library for everyone in this workspace.', confirmLabel: 'Delete', danger: true })) && remove.mutate(m.id)}><Trash2 /></Button>
                </Tip>
              </div>
            </div>
            <figcaption className="min-w-0 space-y-0.5 p-2.5">
              <p className="truncate text-xs font-medium">{m.original_name}</p>
              <p className="text-[11px] text-muted-foreground">{m.width ? `${m.width}×${m.height} · ` : ''}{size(m.size_bytes)} · {relative(m.created_at)}</p>
            </figcaption>
          </figure>
        ))}
      </div>
      {data && !items.length && <p className="py-10 text-center text-sm text-muted-foreground">No files yet.</p>}
    </div>
  );
}
