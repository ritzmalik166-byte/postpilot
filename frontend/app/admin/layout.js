'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Gauge, Users, Building2, Link2, Send, ScrollText, MessageSquareText, Server, ArrowLeft, LogOut, Loader2, Menu, X, ShieldAlert, ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/brand';
import { Avatar, Button } from '@/components/ui';

const NAV = [
  { href: '/admin', label: 'Overview', icon: Gauge },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/workspaces', label: 'Workspaces', icon: Building2 },
  { href: '/admin/accounts', label: 'Social accounts', icon: Link2 },
  { href: '/admin/publishing', label: 'Publishing', icon: Send },
  { href: '/admin/activity', label: 'Activity log', icon: ScrollText },
  { href: '/admin/sms', label: 'SMS / OTP log', icon: MessageSquareText },
  { href: '/admin/system', label: 'System', icon: Server },
];

export default function AdminLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { data, error, isLoading } = useMe();
  const [open, setOpen] = useState(false);

  const isLogin = pathname === '/admin/login';

  useEffect(() => {
    if (isLogin) {
      // Already signed in as an admin: skip the sign-in screen.
      if (data?.user?.is_superadmin) router.replace('/admin');
      return;
    }
    if (error?.status === 401) router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
  }, [error, data, router, pathname, isLogin]);
  useEffect(() => setOpen(false), [pathname]);
  // Admin gets its own theme; applied on <html> so dialogs and menus (portalled to <body>) match too.
  useEffect(() => {
    document.documentElement.classList.add('admin-theme');
    return () => document.documentElement.classList.remove('admin-theme');
  }, []);

  const logout = useMutation({ mutationFn: () => api('/auth/logout', { method: 'POST' }), onSettled: () => { qc.clear(); router.replace('/admin/login'); } });

  if (isLogin) return children;

  if (error && error.status !== 401) {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 w-fit rounded-xl bg-destructive/10 p-3 text-destructive"><ShieldAlert className="size-6" /></div>
          <h1 className="text-xl font-bold">Admin console could not load</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error.message || 'The API did not respond.'} Check that the backend is running, then retry.</p>
          <Button className="mt-6" onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    );
  }
  if (isLoading || !data) return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin text-primary" /></div>;

  if (!data.user.is_superadmin) {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 w-fit rounded-2xl bg-destructive/10 p-3 text-destructive"><ShieldAlert className="size-6" /></div>
          <h1 className="text-xl font-bold">Admins only</h1>
          <p className="mt-2 text-sm text-muted-foreground">Your account does not have PostPilot admin access. Ask an admin, or add your email to ADMIN_EMAILS in the API .env and sign in again.</p>
          <div className="mt-6 flex justify-center gap-2">
            <Button asChild variant="outline"><Link href="/app"><ArrowLeft />Back to the app</Link></Button>
            <Button onClick={() => logout.mutate()}><LogOut />Use another account</Button>
          </div>
        </div>
      </div>
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-[hsl(215_30%_5%)] text-white border-r border-white/5">
      <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-4"><Logo href="/admin" inverted /></div>
      <div className="p-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.06] p-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-gradient-to-br from-teal-400 to-emerald-600"><ShieldCheck className="size-4" /></span>
          <span className="min-w-0 leading-tight"><span className="block text-sm font-bold">Admin console</span><span className="block text-[11px] text-white/55">Restricted · platform-wide</span></span>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 scrollbar-thin">
        <div className="px-3 pb-1.5 pt-3 text-[10.5px] font-bold uppercase tracking-[0.08em] text-white/40">Manage</div>
        {NAV.map((item, i) => (
          <div key={item.href}>
            {i === 5 && <div className="px-3 pb-1.5 pt-5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-white/40">Logs & health</div>}
            <Link href={item.href}
              className={cn('relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-semibold transition-colors',
                (item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href)) ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/[0.06] hover:text-white')}>
              {(item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href)) && <span className="absolute -left-3 top-1.5 h-6 w-1 rounded-r-full bg-teal-400" />}
              <item.icon className="size-[18px]" />{item.label}
            </Link>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <Link href="/app" className="flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white"><ArrowLeft className="size-4" />Back to the app</Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-card/85 px-4 backdrop-blur-md lg:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">{open ? <X /> : <Menu />}</Button>
          <nav className="flex items-center gap-1.5 text-sm"><span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-teal-300">Admin mode</span><span className="text-muted-foreground/60">/</span><span className="font-bold">{NAV.find((n) => (n.href === '/admin' ? pathname === '/admin' : pathname.startsWith(n.href)))?.label}</span></nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-right text-sm sm:block">{data.user.name}<span className="block text-xs text-muted-foreground">{data.user.email}</span></span>
            <Avatar src={data.user.avatar_url} name={data.user.name} />
            <Button variant="ghost" size="icon" onClick={() => logout.mutate()} aria-label="Sign out"><LogOut /></Button>
          </div>
        </header>
        <main key={pathname} className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 animate-fade-up lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
