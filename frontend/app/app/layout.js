'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, PenSquare, CalendarDays, ListChecks, LayoutGrid, Images, BarChart3, Link2, ScrollText, Settings,
  Bell, LogOut, Home, ChevronsUpDown, Plus, Check, Menu, X, Loader2, Plug, ShieldCheck, Ban, Search,
  PanelLeftClose, PanelLeftOpen, ChevronRight, ArrowLeft, CalendarClock, UserRound, MessagesSquare, CreditCard, Braces, SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getWorkspaceId, setWorkspaceId } from '@/lib/api';
import { SessionContext, useMe } from '@/lib/session';
import { LiveInbox } from '@/lib/realtime';
import { relative } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Logo, PlatformIcon, PLATFORM_NAMES } from '@/components/brand';
import { AddBrandDialog, BrandAvatar } from '@/components/app/BrandParts';
import { ThemeToggle } from '@/components/theme';
import {
  Avatar, Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  Popover, PopoverTrigger, PopoverContent, Input, Tip,
} from '@/components/ui';

// The sidebar reads top to bottom as: this brand at a glance → its channels → the work you do for it → its setup.
const NAV_TOP = [
  { href: '/app', label: 'Summary', icon: LayoutDashboard },
];
const NAV = [
  { section: 'Plan & publish' },
  { href: '/app/calendar', label: 'Planner', icon: CalendarDays },
  { href: '/app/posts', label: 'Posts', icon: ListChecks },
  { href: '/app/grid', label: 'Grid preview', icon: LayoutGrid },
  { href: '/app/media', label: 'Media library', icon: Images },
  { section: 'Engage' },
  { href: '/app/inbox', label: 'Inbox', icon: MessagesSquare },
  { section: 'Reports' },
  { href: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { section: 'Brand' },
  { href: '/app/settings', label: 'Brand settings', icon: SlidersHorizontal },
  { href: '/app/accounts', label: 'Connections', icon: Link2 },
  { href: '/app/integrations', label: 'Integrations', icon: Plug },
  { href: '/app/logs', label: 'Activity log', icon: ScrollText },
  { href: '/app/billing', label: 'Plans & billing', icon: CreditCard },
  { href: '/docs/api', label: 'API & Docs', icon: Braces },
];
/** Networks a brand can publish to today, in the order they appear under "Channels". */
const CHANNELS = ['instagram', 'facebook', 'linkedin', 'youtube'];
const EXTRA_TITLES = { '/app/compose': 'Create post', '/app/profile': 'My profile' };
const isActive = (href, pathname) => (href === '/app' ? pathname === '/app' : pathname.startsWith(href));

function Notifications({ workspaceId }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notifications', workspaceId], queryFn: () => api('/notifications'), refetchInterval: 30_000 });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const router = useRouter();
  // Live push: the API streams each new notification; show it as a pop-up and refresh the bell. Polling above stays as the fallback.
  useEffect(() => {
    if (!workspaceId || typeof EventSource === 'undefined') return undefined;
    const es = new EventSource(`/api/notifications/stream?workspaceId=${workspaceId}`, { withCredentials: true });
    es.onmessage = (e) => {
      let n;
      try { n = JSON.parse(e.data); } catch { return; }
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['posts'] });
      const show = { success: toast.success, error: toast.error, warning: toast.warning }[n.level] || toast.info;
      show(n.title, { description: n.body || undefined, duration: 8000, action: n.link ? { label: 'Open', onClick: () => router.push(n.link) } : undefined });
    };
    return () => es.close();
  }, [workspaceId, qc, router]);
  const tone = { success: 'bg-success', error: 'bg-destructive', warning: 'bg-warning', info: 'bg-primary' };
  return (
    <Popover onOpenChange={(o) => { if (!o && data?.unread) readAll.mutate(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell />
          {data?.unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white ring-2 ring-card">{data.unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(24rem,calc(100vw-1rem))]">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-bold">Notifications</span>
          {data?.unread > 0 && <span className="text-xs font-medium text-primary">{data.unread} new</span>}
        </div>
        <div className="max-h-[min(420px,60dvh)] overflow-y-auto overscroll-contain scrollbar-thin">
          {data?.notifications?.length ? data.notifications.map((n) => (
            <Link key={n.id} href={n.link || '#'} className={cn('flex gap-3 border-b px-4 py-3 text-sm last:border-0 hover:bg-muted/60', !n.read_at && 'bg-accent/50')}>
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', tone[n.level])} />
              <span className="min-w-0">
                <span className="block font-semibold [overflow-wrap:anywhere]">{n.title}</span>
                {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
                <span className="text-[11px] text-muted-foreground">{relative(n.created_at)}</span>
              </span>
            </Link>
          )) : (
            <div className="px-4 py-10 text-center">
              <Bell className="mx-auto mb-2 size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Brand selector: the current brand with its connected networks, and a searchable list of every brand. */
function BrandSwitcher({ workspaces, workspace, onSwitch, collapsed }) {
  const [q, setQ] = useState('');
  const { data } = useQuery({ queryKey: ['accounts', workspace.id], queryFn: () => api('/accounts') });
  const platforms = [...new Set((data?.accounts || []).map((a) => a.platform))];
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const list = workspaces.filter((w) => w.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
    <DropdownMenu onOpenChange={(o) => !o && setQ('')}>
      <DropdownMenuTrigger asChild>
        {collapsed ? (
          <button type="button" className="mx-auto rounded-xl ring-offset-2 ring-offset-sidebar focus-visible:ring-2 focus-visible:ring-ring" aria-label="Switch brand">
            <BrandAvatar brand={workspace} className="size-10 rounded-xl" />
          </button>
        ) : (
          <button type="button" className="group w-full rounded-xl border bg-card p-2.5 text-left shadow-card transition hover:border-primary/40">
            <span className="flex items-center gap-2.5">
              <BrandAvatar brand={workspace} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{workspace.name}</span>
                <span className="block text-[11px] text-muted-foreground"><span className="capitalize">{workspace.plan}</span> plan · <span className="capitalize">{workspace.role}</span></span>
              </span>
              <ChevronsUpDown className="size-4 text-muted-foreground group-hover:text-foreground" />
            </span>
            <span className="mt-2.5 flex items-center gap-1 border-t pt-2.5">
              {platforms.length ? platforms.map((p) => <PlatformIcon key={p} platform={p} size="sm" className="size-5 rounded-md [&_svg]:size-3" />)
                : <span className="text-[11px] text-muted-foreground">No networks connected</span>}
              <span className="ml-auto text-[11px] font-medium text-muted-foreground">{data?.accounts?.length ?? '–'} profiles</span>
            </span>
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 overflow-hidden p-0">
        <div className="border-b p-2">
          <div className="relative"><Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="Search brands" className="h-8 pl-8" autoFocus />
          </div>
        </div>
        <DropdownMenuLabel className="pt-2">Brands ({workspaces.length})</DropdownMenuLabel>
        <div className="max-h-72 overflow-y-auto overscroll-contain px-1 pb-1 scrollbar-thin">
          {list.map((w) => (
            <DropdownMenuItem key={w.id} onSelect={() => onSwitch(w.id)} className={cn(w.id === workspace.id && 'bg-accent')}>
              <BrandAvatar brand={w} className="size-7 rounded-md text-[10px]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">{w.name}</span>
                <span className="block text-[11px] text-muted-foreground">{w.accounts_count} profile{w.accounts_count === 1 ? '' : 's'}{w.suspended_at ? ' · suspended' : ''}</span>
              </span>
              {w.id === workspace.id && <Check className="!text-primary" />}
            </DropdownMenuItem>
          ))}
          {!list.length && <p className="px-3 py-4 text-center text-sm text-muted-foreground">No brand matches.</p>}
        </div>
        <div className="border-t p-1">
          <DropdownMenuItem onSelect={() => setAdding(true)} className="font-semibold text-primary">
            <Plus className="!text-primary" />Add a brand
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
    <AddBrandDialog open={adding} onOpenChange={setAdding} defaultTimezone={workspace.timezone}
      onCreated={(id) => { onSwitch(id); router.push('/app/accounts'); }} />
    </>
  );
}

const navLink = (active, collapsed) => cn('group relative flex items-center gap-3 rounded-lg py-2 text-[13.5px] font-semibold transition-colors max-lg:min-h-11 max-lg:text-sm',
  collapsed ? 'justify-center px-0' : 'px-3',
  active ? 'bg-nav-active text-primary' : 'text-sidebar-foreground hover:bg-muted hover:text-foreground');
const SectionLabel = ({ children, collapsed }) => (collapsed
  ? <div className="mx-3 my-3 h-px bg-border" />
  : <div className="px-3 pb-1.5 pt-5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground/80">{children}</div>);

/**
 * The active brand's channels. A connected network opens its own analytics and shows whose profile it is;
 * one that is not connected yet is a one-click way to the right card on the Connections page.
 */
function ChannelNav({ workspace, pathname, collapsed }) {
  const params = useSearchParams();
  const current = pathname === '/app/analytics' ? params.get('network') : null;
  const { data } = useQuery({ queryKey: ['accounts', workspace.id], queryFn: () => api('/accounts') });
  const accounts = data?.accounts;
  return (
    <>
      <SectionLabel collapsed={collapsed}>Channels</SectionLabel>
      {CHANNELS.map((id) => {
        const mine = (accounts || []).filter((a) => a.platform === id);
        const broken = mine.some((a) => a.status !== 'active');
        const href = mine.length ? `/app/analytics?network=${id}` : `/app/accounts?connect=${id}`;
        const tip = mine.length ? `${PLATFORM_NAMES[id]} · ${mine.length} profile${mine.length === 1 ? '' : 's'}${broken ? ' · reconnect needed' : ''}` : `Connect ${PLATFORM_NAMES[id]}`;
        return (
          <Tip key={id} content={collapsed ? tip : null} side="right">
            <Link href={href} className={cn(navLink(current === id, collapsed), !mine.length && accounts && 'font-medium')}>
              {current === id && !collapsed && <span className="absolute -left-3 top-1.5 h-6 w-1 rounded-r-full bg-primary" />}
              <span className="relative shrink-0">
                <PlatformIcon platform={id} size="sm" className={cn('size-[18px]', !mine.length && accounts && 'opacity-45 grayscale')} />
                {broken && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-destructive ring-2 ring-sidebar" />}
              </span>
              {!collapsed && (
                <>
                  <span className={cn('flex-1 truncate', !mine.length && accounts && 'text-muted-foreground')}>{PLATFORM_NAMES[id]}</span>
                  {mine.length ? (
                    <span className="flex items-center -space-x-1.5">
                      {mine.slice(0, 2).map((a) => <Avatar key={a.id} src={a.avatar_url} name={a.display_name || a.username || '?'} className="size-5 text-[8px] ring-2 ring-sidebar" />)}
                      {mine.length > 2 && <span className="grid size-5 place-items-center rounded-full bg-muted text-[9px] font-bold text-muted-foreground ring-2 ring-sidebar">+{mine.length - 2}</span>}
                    </span>
                  ) : accounts ? (
                    <span className="grid size-5 place-items-center rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground transition group-hover:border-primary group-hover:text-primary"><Plus className="size-3" /></span>
                  ) : null}
                </>
              )}
            </Link>
          </Tip>
        );
      })}
      {!collapsed && (
        <Link href="/app/accounts" className="mx-3 mt-1.5 flex items-center justify-center gap-1.5 rounded-lg border border-dashed py-1.5 text-xs font-semibold text-muted-foreground transition hover:border-primary/50 hover:bg-accent hover:text-primary">
          <Plus className="size-3.5" />Manage connections
        </Link>
      )}
    </>
  );
}

/** Back to the previous page; falls back to the dashboard when the page was opened directly. */
function BackButton() {
  const router = useRouter();
  const back = () => (window.history.length > 1 ? router.back() : router.push('/app'));
  return <Button variant="outline" size="sm" className="shrink-0" onClick={back}><ArrowLeft /><span className="hidden sm:inline">Back</span></Button>;
}

function NavItem({ item, pathname, collapsed }) {
  const active = isActive(item.href, pathname);
  return (
    <Tip content={collapsed ? item.label : null} side="right">
      <Link href={item.href} className={navLink(active, collapsed)}>
        {active && !collapsed && <span className="absolute -left-3 top-1.5 h-6 w-1 rounded-r-full bg-primary" />}
        <item.icon className={cn('size-[18px] shrink-0', !active && 'text-muted-foreground group-hover:text-foreground')} />
        {!collapsed && item.label}
      </Link>
    </Tip>
  );
}

function Sidebar({ ctx, workspace, pathname, collapsed, setCollapsed, mobile, onClose }) {
  return (
    <div className={cn('flex h-full flex-col bg-sidebar', mobile && 'pb-safe pt-safe')}>
      <div className={cn('flex h-14 shrink-0 items-center border-b px-4 lg:h-16', collapsed ? 'justify-center' : 'justify-between')}>
        <Logo href="/app" collapsed={collapsed} />
        {!collapsed && !mobile && (
          <Tip content="Collapse menu" side="right"><Button variant="ghost" size="icon" className="size-8" onClick={() => setCollapsed(true)} aria-label="Collapse menu"><PanelLeftClose /></Button></Tip>
        )}
        {mobile && <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close menu"><X /></Button>}
      </div>

      <div className={cn('space-y-3 p-3', collapsed && 'px-2')}>
        <BrandSwitcher workspaces={ctx.workspaces} workspace={workspace} onSwitch={ctx.switchWorkspace} collapsed={collapsed} />
        {collapsed ? (
          <Tip content="Create post" side="right"><Button asChild variant="brand" size="icon" className="mx-auto flex size-10"><Link href="/app/compose" aria-label="Create post"><PenSquare /></Link></Button></Tip>
        ) : (
          <Button asChild variant="brand" className="h-10 w-full"><Link href="/app/compose"><PenSquare />Create post</Link></Button>
        )}
      </div>

      <nav className={cn('flex-1 space-y-0.5 overflow-y-auto overscroll-contain pb-4 scrollbar-thin', collapsed ? 'px-2' : 'px-3')}>
        <div className="pt-1" />
        {NAV_TOP.map((item) => <NavItem key={item.href} item={item} pathname={pathname} collapsed={collapsed} />)}
        <Suspense fallback={null}><ChannelNav workspace={workspace} pathname={pathname} collapsed={collapsed} /></Suspense>
        {NAV.map((item, i) => (item.section
          ? <SectionLabel key={i} collapsed={collapsed}>{item.section}</SectionLabel>
          : <NavItem key={item.href} item={item} pathname={pathname} collapsed={collapsed} />))}
      </nav>

      {ctx.user.is_superadmin && (
        <div className={cn('border-t p-3', collapsed && 'px-2')}>
          <Tip content={collapsed ? 'Admin panel' : null} side="right">
            <Link href="/admin" className={cn('flex items-center gap-3 rounded-lg border border-white/10 bg-navy-900 py-2 text-[13px] font-semibold text-white transition hover:bg-navy-800 dark:bg-navy-700', collapsed ? 'justify-center' : 'px-3')}>
              <ShieldCheck className="size-4 text-fuchsia-300" />{!collapsed && <>Admin panel<ChevronRight className="ml-auto size-4 text-white/50" /></>}
            </Link>
          </Tip>
        </div>
      )}
      {collapsed && !mobile && (
        <div className="border-t p-2">
          <Tip content="Expand menu" side="right"><Button variant="ghost" size="icon" className="mx-auto flex" onClick={() => setCollapsed(false)} aria-label="Expand menu"><PanelLeftOpen /></Button></Tip>
        </div>
      )}
    </div>
  );
}

/** Phones and tablets: the everyday destinations along the bottom edge, within thumb reach, like a native app. */
const TABS = [
  { href: '/app', label: 'Home', icon: Home },
  { href: '/app/calendar', label: 'Planner', icon: CalendarDays },
  null, // the Create button sits in the middle
  { href: '/app/posts', label: 'Posts', icon: ListChecks },
];
function BottomTabs({ pathname, onMenu, menuOpen }) {
  const tab = 'relative flex h-[3.75rem] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold outline-none transition-colors focus-visible:text-primary md:text-xs';
  const pill = (active) => cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-300 md:w-14', active && 'bg-nav-active');
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 shadow-[0_-4px_20px_rgb(16_24_40/0.06)] backdrop-blur-md dark:shadow-[0_-8px_24px_rgb(0_0_0/0.45)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5 md:max-w-2xl">
        {TABS.map((t) => (t ? (
          <li key={t.href}>
            <Link href={t.href} aria-current={isActive(t.href, pathname) ? 'page' : undefined} className={cn(tab, isActive(t.href, pathname) ? 'text-primary' : 'text-muted-foreground')}>
              <span className={pill(isActive(t.href, pathname))}><t.icon className={cn('size-5', isActive(t.href, pathname) && 'stroke-[2.4]')} /></span>{t.label}
            </Link>
          </li>
        ) : (
          <li key="create" className="flex items-start justify-center">
            <Link href="/app/compose" aria-label="Create post" className="-mt-4 grid size-[3.25rem] place-items-center rounded-2xl bg-brand-gradient text-white shadow-lg shadow-fuchsia-600/30 ring-4 ring-card transition active:scale-95 focus-visible:outline-none focus-visible:ring-primary/50">
              <Plus className="size-6" strokeWidth={2.6} />
            </Link>
          </li>
        )))}
        <li>
          <button type="button" onClick={onMenu} aria-expanded={menuOpen} className={cn(tab, 'text-muted-foreground')}>
            <span className={pill(false)}><Menu className="size-5" /></span>Menu
          </button>
        </li>
      </ul>
    </nav>
  );
}

export default function AppLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { data, error, isLoading } = useMe();
  const [wsId, setWsId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsedState] = useState(false);

  // A saved choice wins; without one the menu follows the screen: icon rail on small laptops (< 1280px), full above.
  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem('pp_nav'); } catch { /* ignore */ }
    if (saved) { setCollapsedState(saved === 'collapsed'); return undefined; }
    const mq = window.matchMedia('(max-width: 1279px)');
    const sync = () => setCollapsedState(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const setCollapsed = (v) => { setCollapsedState(v); try { localStorage.setItem('pp_nav', v ? 'collapsed' : 'open'); } catch { /* ignore */ } };

  useEffect(() => {
    if (error?.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [error, router, pathname]);
  // New accounts finish profile setup first.
  useEffect(() => { if (data?.user && !data.user.onboarded_at) router.replace('/welcome'); }, [data, router]);

  useEffect(() => {
    if (!data?.workspaces?.length) return;
    const saved = getWorkspaceId();
    const id = data.workspaces.some((w) => w.id === saved) ? saved : data.workspaces[0].id;
    setWorkspaceId(id);
    setWsId(id);
  }, [data]);

  useEffect(() => setMobileOpen(false), [pathname]);
  // Phone menu open: freeze the page behind it, and let Escape close it.
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [mobileOpen]);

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
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="flex flex-col items-center gap-3"><Logo href="/app" /><Loader2 className="size-5 animate-spin text-primary" /></div>
      </div>
    );
  }

  const section = EXTRA_TITLES[pathname] || [...NAV_TOP, ...NAV].find((n) => n.href && isActive(n.href, pathname))?.label || 'Summary';
  // Phones and tablets get a tab bar along the bottom edge. The composer has its own action bar there instead.
  const tabbar = pathname !== '/app/compose';
  const today = new Intl.DateTimeFormat('en-IN', { timeZone: workspace.timezone, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());

  return (
    <SessionContext.Provider value={ctx}>
      <div className={cn('flex min-h-dvh', tabbar && 'has-tabbar')}>
        <aside className={cn('sticky top-0 hidden h-dvh shrink-0 border-r transition-[width] duration-200 lg:block', collapsed ? 'w-[76px]' : 'w-[260px]')}>
          <Sidebar ctx={ctx} workspace={workspace} pathname={pathname} collapsed={collapsed} setCollapsed={setCollapsed} />
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="absolute inset-0 bg-navy-900/50 backdrop-blur-sm animate-in fade-in-0 dark:bg-black/70" onClick={() => setMobileOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-[86%] max-w-[320px] border-r shadow-2xl animate-in slide-in-from-left duration-300">
              <Sidebar ctx={ctx} workspace={workspace} pathname={pathname} collapsed={false} setCollapsed={() => {}} mobile onClose={() => setMobileOpen(false)} />
            </aside>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="pt-safe sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
            <div className="flex h-14 items-center gap-1.5 px-2 sm:gap-3 sm:px-4 lg:h-16 lg:px-8">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen}><Menu /></Button>
            {pathname !== '/app' && <BackButton />}
            <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
              <BrandAvatar brand={workspace} className="hidden size-6 rounded-md text-[9px] sm:inline-flex" />
              <span className="hidden max-w-[220px] truncate font-medium text-muted-foreground md:inline">{workspace.name}</span>
              <ChevronRight className="hidden size-4 text-muted-foreground/60 md:block" />
              <span className="truncate text-[15px] font-bold sm:text-sm">{section}</span>
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
              <span className="mr-2 hidden items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground shadow-card xl:flex">
                <CalendarClock className="size-3.5 text-primary" />{today}<span className="font-normal">· {workspace.timezone.replace('_', ' ')}</span>
              </span>
              <Button asChild variant="brand" size="sm" className="mr-1 hidden h-8 md:inline-flex xl:hidden"><Link href="/app/compose"><PenSquare />Create</Link></Button>
              <Notifications workspaceId={workspace.id} />
              <LiveInbox workspaceId={workspace.id} />
              <ThemeToggle />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="ml-0.5 flex items-center gap-2 rounded-full p-1 ring-offset-2 ring-offset-background transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:ml-1 md:pr-3" aria-label="Account menu">
                    <Avatar src={ctx.user.avatar_url} name={ctx.user.name} />
                    <span className="hidden text-left text-[13px] leading-tight md:block"><span className="block font-semibold">{ctx.user.name.split(' ')[0]}</span><span className="block max-w-[140px] truncate text-[11px] capitalize text-muted-foreground">{ctx.user.job_title || workspace.role}</span></span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-60">
                  <DropdownMenuLabel className="text-foreground"><span className="block truncate font-semibold">{ctx.user.name}</span><span className="block truncate font-normal text-muted-foreground">{ctx.user.email}</span></DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => router.push('/app/profile')}><UserRound />My profile</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push('/app/settings')}><Settings />Brand settings</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => router.push('/app/accounts')}><Link2 />Connections</DropdownMenuItem>
                  {ctx.user.is_superadmin && <DropdownMenuItem onSelect={() => router.push('/admin')}><ShieldCheck />Admin panel</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => logout.mutate()}><LogOut />Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            </div>
          </header>
          <main className={cn('mx-auto w-full min-w-0 max-w-[1400px] flex-1 px-3 pt-4 animate-fade-up xs:px-4 sm:pt-6 lg:px-8 lg:pb-8 lg:pt-8', tabbar ? 'pb-[calc(var(--tabbar-h)+1.5rem)]' : 'pb-6')} key={pathname}>
            {workspace.suspended_at ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card px-5 py-12 text-center sm:px-6 sm:py-16">
                <div className="mb-4 rounded-full bg-destructive/10 p-3.5 text-destructive"><Ban className="size-6" /></div>
                <h2 className="text-lg font-bold">{workspace.name} is suspended</h2>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">Scheduled posts in this brand are on hold. Contact the PostPilot admin to reactivate it, or switch to another brand.</p>
              </div>
            ) : children}
          </main>
        </div>
        {tabbar && <BottomTabs pathname={pathname} onMenu={() => setMobileOpen(true)} menuOpen={mobileOpen} />}
      </div>
    </SessionContext.Provider>
  );
}
