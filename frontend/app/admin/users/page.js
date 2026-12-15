'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShieldCheck, Ban, LogOut, Smartphone, CheckCircle2, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { Avatar, Badge, Button, Dialog, DialogContent, Field, Input, Select, Skeleton } from '@/components/ui';
import { PageHeader, DataTable, Pager, SearchBox, Section, Toolbar, useAdminList, useDebounced, when } from '@/components/admin/kit';
import { confirm } from '@/components/confirm';

function UserDetail({ id, onClose }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin', 'user', id], queryFn: () => api(`/admin/users/${id}`), enabled: !!id });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin'] }); };
  const update = useMutation({
    mutationFn: (body) => api(`/admin/users/${id}`, { method: 'PATCH', body }),
    onSuccess: () => { toast.success('Saved'); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const signOut = useMutation({
    mutationFn: () => api(`/admin/users/${id}/logout`, { method: 'POST' }),
    onSuccess: (d) => { toast.success(`Ended ${d.ended} session${d.ended === 1 ? '' : 's'}`); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const confirmThen = (title, description, confirmLabel, fn, danger = true) => async () => { if (await confirm({ title, description, confirmLabel, danger })) fn(); };
  const u = data?.user;

  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent side="right" title={u?.name || 'User'} description={u?.email}>
        {!u ? <Skeleton className="h-40" /> : (
          <>
            <div className="mb-6 flex flex-wrap gap-2">
              {u.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="destructive">Blocked</Badge>}
              {u.is_superadmin ? <Badge tone="primary"><ShieldCheck />Admin</Badge> : null}
              {u.phone_verified_at ? <Badge tone="success"><Smartphone />+91 {u.phone}</Badge> : <Badge tone="warning">Mobile not verified</Badge>}
            </div>
            <dl className="mb-6 grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3 text-sm [&_dd]:font-medium [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-xs">
              <div><dt className="text-muted-foreground">Joined</dt><dd>{when(u.created_at)}</dd></div>
              <div><dt className="text-muted-foreground">Last sign-in</dt><dd>{when(u.last_login_at)}</dd></div>
              <div><dt className="text-muted-foreground">Time zone</dt><dd>{u.timezone}</dd></div>
              <div><dt className="text-muted-foreground">Live sessions</dt><dd>{data.sessions.length}</dd></div>
            </dl>

            <div className="mb-6 grid grid-cols-1 gap-2 xs:grid-cols-2 sm:flex sm:flex-wrap">
              {u.is_active
                ? <Button variant="outline" size="sm" onClick={confirmThen(`Block ${u.email}?`, 'They are signed out and cannot sign in.', 'Block', () => update.mutate({ is_active: false }))}><Ban />Block</Button>
                : <Button variant="outline" size="sm" onClick={() => update.mutate({ is_active: true })}><CheckCircle2 />Unblock</Button>}
              {u.is_superadmin
                ? <Button variant="outline" size="sm" onClick={confirmThen(`Remove admin access from ${u.email}?`, 'They keep their own workspaces.', 'Remove admin', () => update.mutate({ is_superadmin: false }))}>Remove admin</Button>
                : <Button variant="outline" size="sm" onClick={confirmThen(`Make ${u.email} an admin?`, 'They get full admin access to every workspace.', 'Make admin', () => update.mutate({ is_superadmin: true }), false)}><ShieldCheck />Make admin</Button>}
              <Button variant="outline" size="sm" onClick={confirmThen('Sign this user out on every device?', 'They need to sign in again everywhere.', 'Sign out everywhere', () => signOut.mutate())}><LogOut />Sign out everywhere</Button>
              {u.phone && <Button variant="outline" size="sm" onClick={confirmThen('Clear this mobile number?', 'The user must add and verify a new one at the next sign-in.', 'Reset mobile', () => update.mutate({ resetPhone: true }))}><Smartphone />Reset mobile</Button>}
            </div>

            <Section title={`Workspaces (${data.workspaces.length})`}>
              <div className="divide-y overflow-hidden rounded-xl border text-sm">
                {data.workspaces.map((w) => (
                  <div key={w.id} className="flex items-center gap-3 px-3 py-2">
                    <Avatar name={w.name} className="size-7 rounded-md text-[10px]" />
                    <span className="flex-1 truncate">{w.name}</span>
                    {w.suspended_at && <Badge tone="destructive">Suspended</Badge>}
                    <Badge tone="outline" className="capitalize">{w.role}</Badge>
                  </div>
                ))}
                {!data.workspaces.length && <p className="px-3 py-4 text-muted-foreground">No workspaces.</p>}
              </div>
            </Section>

            <Section title="Active sessions">
              <div className="space-y-2 text-xs">
                {data.sessions.map((s, i) => (
                  <div key={i} className="min-w-0 rounded-lg border p-2"><span className="font-medium">{s.ip || 'unknown IP'}</span> · since {when(s.created_at)}<div className="truncate text-muted-foreground">{s.user_agent}</div></div>
                ))}
                {!data.sessions.length && <p className="text-muted-foreground">Not signed in anywhere.</p>}
              </div>
            </Section>

            <Section title="Recent activity">
              <div className="space-y-1.5 text-xs">
                {data.activity.map((a) => (
                  <div key={a.id} className="flex flex-col gap-0.5 xs:flex-row xs:gap-2"><span className="shrink-0 text-muted-foreground xs:w-28">{when(a.created_at)}</span><span className="min-w-0 [overflow-wrap:anywhere]">{a.summary || a.action}</span></div>
                ))}
                {!data.activity.length && <p className="text-muted-foreground">No activity yet.</p>}
              </div>
            </Section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

const EMPTY = { name: '', email: '', password: '', phone: '', role: 'user', workspaceName: '' };

function CreateUser({ open, onClose }) {
  const qc = useQueryClient();
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const create = useMutation({
    mutationFn: () => api('/admin/users', { method: 'POST', body: { ...v, phone: v.phone || undefined, workspaceName: v.workspaceName || undefined } }),
    onSuccess: () => { toast.success(v.role === 'admin' ? 'Admin created' : 'User created'); qc.invalidateQueries({ queryKey: ['admin'] }); setV(EMPTY); setErrors({}); onClose(); },
    onError: (e) => { setErrors(Object.fromEntries(Object.entries(e.details || {}).map(([k, m]) => [k, m?.[0]]))); toast.error(e.message); },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Create account" description="Add a PostPilot user or a platform admin. They confirm their mobile by SMS at first sign-in.">
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
          <Field label="Account type">
            <div className="grid grid-cols-2 gap-2">
              {[['user', 'User', 'Gets their own brand'], ['admin', 'Admin', 'Full console access']].map(([k, l, d]) => (
                <button type="button" key={k} onClick={() => setV((x) => ({ ...x, role: k }))}
                  className={`rounded-xl border p-3 text-left text-sm transition ${v.role === k ? 'border-primary bg-accent text-accent-foreground ring-1 ring-primary' : 'hover:bg-muted'}`}>
                  <div className="font-semibold">{k === 'admin' && <ShieldCheck className="mr-1 inline size-4" />}{l}</div>
                  <div className="text-xs text-muted-foreground">{d}</div>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Name" error={errors.name}><Input value={v.name} onChange={set('name')} required /></Field>
          <Field label="Email" error={errors.email}><Input type="email" value={v.email} onChange={set('email')} required /></Field>
          <Field label="Password" error={errors.password} hint="At least 8 characters. Share it with them securely."><Input type="text" value={v.password} onChange={set('password')} required minLength={8} autoComplete="off" /></Field>
          <Field label="Mobile (optional)" error={errors.phone} hint="10-digit Indian number. If left empty they add it at first sign-in."><Input inputMode="numeric" value={v.phone} onChange={set('phone')} placeholder="98765 43210" /></Field>
          {v.role === 'user' && <Field label="Brand name (optional)"><Input value={v.workspaceName} onChange={set('workspaceName')} placeholder="e.g. Ritz Media World" /></Field>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={create.isPending}><UserPlus />Create {v.role === 'admin' ? 'admin' : 'user'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdminUsers() {
  const params = useSearchParams();
  const urlQ = params.get('q') || '';
  const [q, setQ] = useState(urlQ);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  // The header search sends people here with ?q=…; follow it when it changes.
  useEffect(() => { setQ(urlQ); setPage(1); }, [urlQ]);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const dq = useDebounced(q);
  const { data, isLoading } = useAdminList('users', { q: dq, status }, page);

  const columns = [
    { key: 'name', label: 'User', render: (u) => (
      <div className="flex items-center gap-3">
        <Avatar name={u.name} />
        <div className="min-w-0"><div className="truncate font-medium">{u.name}</div><div className="truncate text-xs text-muted-foreground">{u.email}</div></div>
      </div>
    ) },
    { key: 'phone', label: 'Mobile', render: (u) => u.phone ? <span className="whitespace-nowrap">+91 {u.phone} {u.phone_verified_at && <CheckCircle2 className="inline size-3.5 text-success" />}</span> : <Badge tone="warning">Not added</Badge> },
    { key: 'status', label: 'Status', render: (u) => (
      <div className="flex flex-wrap gap-1">
        {u.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="destructive">Blocked</Badge>}
        {u.is_superadmin ? <Badge tone="primary">Admin</Badge> : null}
      </div>
    ) },
    { key: 'workspaces', label: 'Workspaces', className: 'text-center' },
    { key: 'last_login_at', label: 'Last sign-in', className: 'whitespace-nowrap', render: (u) => when(u.last_login_at) },
    { key: 'created_at', label: 'Joined', className: 'whitespace-nowrap', render: (u) => when(u.created_at) },
  ];

  return (
    <div>
      <PageHeader title="Users" description="Everyone with a PostPilot login. Click a user to block, sign out, change admin access or reset their mobile." actions={<Button onClick={() => setCreating(true)}><UserPlus />Create user / admin</Button>} />
      <Toolbar>
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Name, email or mobile" />
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-full sm:w-48 sm:shrink-0">
          <option value="">All users</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
          <option value="admin">Admins</option>
          <option value="unverified">Mobile not verified</option>
        </Select>
      </Toolbar>
      <DataTable columns={columns} rows={data?.users} loading={isLoading} onRowClick={(u) => setOpenId(u.id)} empty="No users match." />
      <Pager data={data} page={page} setPage={setPage} />
      <UserDetail id={openId} onClose={() => setOpenId(null)} />
      <CreateUser open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

export default function Page() {
  return <Suspense><AdminUsers /></Suspense>;
}
