'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, PenSquare, CalendarDays, ListChecks, LayoutGrid, Images, BarChart3, Link2, ScrollText, Settings,
  Bell, Moon, Sun, LogOut, ChevronsUpDown, Plus, Check, Menu, X, Loader2, Plug,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getWorkspaceId, setWorkspaceId } from '@/lib/api';
import { SessionContext, useMe } from '@/lib/session';
import { relative } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Logo, PlatformIcon } from '@/components/brand';
import {
  Avatar, Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  Popover, PopoverTrigger, PopoverContent,
} from '@/components/ui';

const NAV = [
  { href: '/app', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/app/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/app/posts', label: 'Posts', icon: ListChecks },
  { href: '/app/grid', label: 'Grid planner', icon: LayoutGrid },
  { href: '/app/media', label: 'Media library', icon: Images },
  { href: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { section: 'Workspace' },
  { href: '/app/accounts', label: 'Accounts', icon: Link2 },
  { href: '/app/integrations', label: 'Integrations', icon: Plug },
  { href: '/app/logs', label: 'Activity logs', icon: ScrollText },
  { href: '/app/settings', label: 'Settings', icon: Settings },
];

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains('dark')), []);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try { localStorage.setItem('pp_theme', next ? 'dark' : 'light'); } catch { /* ignore */ }
    setDark(next);
  };
  return <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">{dark ? <Sun /> : <Moon />}</Button>;
}

function Notifications({ workspaceId }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notifications', workspaceId], queryFn: () => api('/notifications'), refetchInterval: 30_000 });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const tone = { success: 'bg-success', error: 'bg-destructive', warning: 'bg-warning', info: 'bg-primary' };
  return (
    <Popover onOpenChange={(o) => { if (!o && data?.unread) readAll.mutate(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell />
          {data?.unread > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">{data.unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="border-b px-4 py-3 text-sm font-semibold">Notifications</div>
        <div className="max-h-96 overflow-y-auto scrollbar-thin">
          {data?.notifications?.length ? data.notifications.map((n) => (
            <Link key={n.id} href={n.link || '#'} className={cn('flex gap-3 border-b px-4 py-3 text-sm last:border-0 hover:bg-muted/60', !n.read_at && 'bg-accent/40')}>
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', tone[n.level])} />
              <span className="min-w-0">
                <span className="block font-medium">{n.title}</span>
                {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
                <span className="text-[11px] text-muted-foreground">{relative(n.created_at)}</span>
              </span>
            </Link>
          )) : <p className="px-4 py-8 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function WorkspaceSwitcher({ workspaces, workspace, onSwitch }) {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (name) => api('/workspaces', { method: 'POST', body: { name, timezone: workspace.timezone } }),
    onSuccess: (d) => { qc.setQueryData(['me'], (old) => ({ ...old, workspaces: d.workspaces })); onSwitch(d.id); toast.success('Workspace created'); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex w-full items-center gap-2.5 rounded-xl border bg-card p-2 text-left shadow-sm transition hover:bg-muted">
          <Avatar name={workspace.name} className="size-8 rounded-lg" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{workspace.name}</span>
            <span className="block text-[11px] capitalize text-muted-foreground">{workspace.plan} plan · {workspace.role}</span>
          </span>
          <ChevronsUpDown className="size-4 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Brands / clients</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.id} onSelect={() => onSwitch(w.id)}>
            <Avatar name={w.name} className="size-6 rounded-md text-[10px]" />
            <span className="flex-1 truncate">{w.name}</span>
            {w.id === workspace.id && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { const n = window.prompt('Name of the new brand or client'); if (n?.trim()) create.mutate(n.trim()); }}>
          <Plus />New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function AppLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { data, error, isLoading } = useMe();
  const [wsId, setWsId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (error?.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [error, router, pathname]);

  useEffect(() => {
    if (!data?.workspaces?.length) return;
    const saved = getWorkspaceId();
    const id = data.workspaces.some((w) => w.id === saved) ? saved : data.workspaces[0].id;
    setWorkspaceId(id);
    setWsId(id);
  }, [data]);

  useEffect(() => setMobileOpen(false), [pathname]);

  const workspace = data?.workspaces?.find((w) => w.id === wsId);
  const logout = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSettled: () => { qc.clear(); router.replace('/login'); },
  });

  const ctx = useMemo(() => workspace && ({
    user: data.user,
    workspaces: data.workspaces,
    workspace,
    switchWorkspace: (id) => { setWorkspaceId(id); setWsId(id); qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' }); },
  }), [workspace, data, qc]);

  if (isLoading || !ctx) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex items-center justify-between px-1"><Logo href="/app" /></div>
      <WorkspaceSwitcher workspaces={ctx.workspaces} workspace={workspace} onSwitch={ctx.switchWorkspace} />
      <Button asChild variant="brand" className="w-full"><Link href="/app/compose"><PenSquare />Create post</Link></Button>
      <nav className="flex-1 space-y-0.5 overflow-y-auto scrollbar-thin">
        {NAV.map((item, i) => item.section ? (
          <div key={i} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{item.section}</div>
        ) : (
          <Link key={item.href} href={item.href}
            className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              (item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href)) ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
            <item.icon className="size-4" />{item.label}
          </Link>
        ))}
      </nav>
      <div className="rounded-xl border bg-gradient-to-br from-accent to-card p-3">
        <div className="flex -space-x-1">{['facebook', 'linkedin', 'threads', 'tiktok', 'x'].map((p) => <PlatformIcon key={p} platform={p} size="sm" className="size-5 rounded-md ring-2 ring-card" />)}</div>
        <p className="mt-2 text-xs font-medium">More networks coming soon</p>
        <p className="text-[11px] text-muted-foreground">Facebook, LinkedIn, Threads and more are on the roadmap.</p>
      </div>
    </div>
  );

  return (
    <SessionContext.Provider value={ctx}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r bg-card/50 lg:block">{sidebar}</aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-72 bg-card shadow-2xl">{sidebar}</aside>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur lg:px-8">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen((o) => !o)} aria-label="Menu">{mobileOpen ? <X /> : <Menu />}</Button>
            <div className="ml-auto flex items-center gap-1">
              <Notifications workspaceId={workspace.id} />
              <ThemeToggle />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="ml-1 rounded-full ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"><Avatar src={ctx.user.avatar_url} name={ctx.user.name} /></button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel className="text-foreground">{ctx.user.name}<span className="block font-normal text-muted-foreground">{ctx.user.email}</span></DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => router.push('/app/settings')}><Settings />Settings</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => logout.mutate()}><LogOut />Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}
