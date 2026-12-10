'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { Button, Dialog, DialogContent, Input } from '@/components/ui';

/**
 * In-app replacements for window.confirm / window.prompt / window.alert.
 *   if (await confirm({ title: 'Delete this post?', description: '...', confirmLabel: 'Delete', danger: true })) ...
 *   const name = await promptFor({ title: 'New brand', label: 'Name' });   // null when cancelled
 *   await notify({ title: 'Heads up', description: '...' });
 * <ConfirmHost /> is mounted once in app/providers.js.
 */
let show = null;
const ask = (request) => new Promise((resolve) => {
  if (!show) return resolve(request.kind === 'prompt' ? null : false);
  show({ ...request, resolve });
});

export const confirm = (opts) => ask({ kind: 'confirm', ...opts });
export const promptFor = (opts) => ask({ kind: 'prompt', ...opts });
export const notify = (opts) => ask({ kind: 'notify', ...opts });

export function ConfirmHost() {
  const [req, setReq] = useState(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');

  useEffect(() => {
    show = (r) => { setReq(r); setValue(r.defaultValue || ''); setOpen(true); };
    return () => { show = null; };
  }, []);

  // Settle once, then close. The request is kept while the dialog fades out so its text does not vanish.
  const finish = (result) => {
    if (!open) return;
    setOpen(false);
    req?.resolve(result);
  };
  const cancelled = req?.kind === 'prompt' ? null : false;
  const Icon = req?.danger ? AlertTriangle : HelpCircle;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && finish(cancelled)}>
      <DialogContent title={req?.title || 'Are you sure?'} className="max-w-md">
        {req && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (req.kind === 'prompt') { if (value.trim()) finish(value.trim()); } else finish(true);
            }}
            className="space-y-5"
          >
            <div className="flex gap-3">
              <span className={`grid size-9 shrink-0 place-items-center rounded-full ${req.danger ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}><Icon className="size-4" /></span>
              <div className="min-w-0 flex-1 space-y-3 pt-1.5 text-sm text-muted-foreground">
                {req.description && <p>{req.description}</p>}
                {req.kind === 'prompt' && <Input autoFocus aria-label={req.label || req.title} placeholder={req.placeholder || req.label} value={value} onChange={(e) => setValue(e.target.value)} maxLength={req.maxLength || 80} />}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              {req.kind !== 'notify' && <Button type="button" variant="outline" onClick={() => finish(cancelled)}>{req.cancelLabel || 'Cancel'}</Button>}
              <Button type="submit" variant={req.danger ? 'destructive' : 'default'} autoFocus={req.kind !== 'prompt'} disabled={req.kind === 'prompt' && !value.trim()}>
                {req.confirmLabel || (req.kind === 'notify' ? 'OK' : req.kind === 'prompt' ? 'Create' : 'Confirm')}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
