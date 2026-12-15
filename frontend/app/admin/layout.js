'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, Users, Building2, Link2, Send, ScrollText, MessageSquareText, Activity, ArrowLeft, LogOut, Loader2, Menu, X, ShieldAlert,
  ShieldCheck, PanelLeftClose, PanelLeftOpen, ChevronDown, ChevronRight, Search, Moon, Sun, LayoutGrid,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/LogoMark';
import { useTheme } from '@/components/theme';
import {
  Avatar, Button, Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui';

// The console follows the RMW CRM admin: a deep-navy sidebar with grouped sections, a calm top bar that
// turns solid once the page scrolls, and a tab bar along the bottom on phones and tablets.
const NAV = [
  { items: [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
    { href: '/admin/system', label: 'System health', icon: Activity },
  ] },
  { title: 'Manage', items: [
    { href: '/admin/users', label: 'Users & admins', short: 'Users', icon: Users },
    { href: '/admin/workspaces', label: 'Workspaces', short: 'Brands', icon: Building2 },
    { href: '/admin/accounts', label: 'Social accounts', icon: Link2 },
    { href: '/admin/publishing', label: 'Publishing', icon: Send },
  ] },
  { title: 'Logs', items: [
    { href: '/admin/activity', label: 'Activity log', icon: ScrollText },
    { href: '/admin/sms', label: 'SMS / OTP log', icon: MessageSquareText },
  ] },
];
const ITEMS = NAV.flatMap((g) => g.items);
const TABS = ['/admin', '/admin/users', '/admin/workspaces', '/admin/publishing'].map((h) => ITEMS.find((i) => i.href === h));
const isActive = (item, pathname) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));
const SIDEBAR = 'bg-sidebar text-white';
const topBtn = 'topbar-btn flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-card hover:text-foreground hover:shadow-card focus-visible:ring-2 focus-visible:ring-ring';

function Gate({ icon: Icon = ShieldAlert, title, children, actions }) {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 w-fit rounded-2xl bg-destructive/10 p-3 text-destructive"><Icon className="size-6" /></div>
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{children}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
    </div>
  );
}

/** Brand block at the top of the sidebar. */
function Brand({ collapsed }) {
  return (
    <Link href="/admin" title={collapsed ? 'PostPilot admin' : undefined} className={cn('flex items-center gap-3 pb-5 pt-6 [@media(max-height:760px)]:pb-3 [@media(max-height:760px)]:pt-4', collapsed ? 'justify-center px-0' : 'px-5')}>
      <LogoMark className="size-10 rounded-xl shadow-[0_4px_14px_rgb(0_0_0/0.35)] [&_svg]:size-[18px]" />
      {!collapsed && (
        <span className="whitespace-nowrap leading-tight">
          <span className="block font-display text-[15px] font-bold tracking-tight text-white">PostPilot</span>
          <span className="block text-[11.5px] text-white/55">Admin console</span>
        </span>
      )}
    </Link>
  );
}

/** Where you are: the admin console or the customer app. Mirrors the CRM's workspace switcher. */
function AreaSwitcher({ collapsed }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" title={collapsed ? 'Workspace: Admin' : undefined}
          className={cn('flex w-full min-w-0 items-center rounded-xl bg-white/[0.05] text-left outline-none ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.08] focus-visible:ring-white/40 data-[state=open]:bg-white/[0.09]', collapsed ? 'h-11 justify-center' : 'gap-2.5 px-3 py-2.5')}>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-white/20 to-white/5 text-white"><ShieldCheck className="size-4" /></span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[10.5px] font-medium uppercase tracking-[0.1em] text-white/45">Workspace</span>
                <span className="block truncate text-[13px] font-semibold text-white">Admin</span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-white/50" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side={collapsed ? 'right' : 'bottom'} sideOffset={collapsed ? 10 : 6} className="w-64 p-1.5">
        <p className="px-2 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Switch workspace</p>
        {[
          { href: '/admin', label: 'Admin', hint: 'Users, brands, publishing and logs', icon: ShieldCheck, on: true },
          { href: '/app', label: 'PostPilot app', hint: 'Plan and publish for your brands', icon: LayoutGrid },
        ].map((a) => (
          <DropdownMenuItem key={a.href} asChild className={cn('gap-2.5 py-2', a.on && 'bg-accent')}>
            <Link href={a.href}>
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', a.on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}><a.icon className={a.on ? '!text-primary-foreground' : undefined} /></span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className={cn('block truncate text-[13px]', a.on ? 'font-semibold text-primary' : 'font-medium')}>{a.label}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{a.hint}</span>
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SideNav({ pathname, rail }) {
  return (
    <nav className="flex h-full flex-col" aria-label="Sections">
      <div data-sidebar-scroll className={cn('flex-1 overflow-y-auto overscroll-contain pb-3 pt-1', rail ? 'scrollbar-none px-2.5' : 'px-3 [scrollbar-color:rgb(255_255_255/0.15)_transparent]')}>
        {NAV.map((group, gi) => (
          <div key={group.title || 'main'} className="mb-1">
            {group.title && (rail
              ? gi > 0 && <div className="mx-2 my-3 h-px bg-white/10" aria-hidden />
              : <p className="px-3 pb-1.5 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/40">{group.title}</p>)}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item, pathname);
                return (
                  <li key={item.href}>
                    <Link href={item.href} aria-current={active ? 'page' : undefined} title={rail ? item.label : undefined} aria-label={rail ? item.label : undefined}
                      className={cn('group relative flex items-center rounded-xl text-[13.5px] font-medium outline-none transition-[background-color,color,box-shadow] duration-300 focus-visible:ring-2 focus-visible:ring-white/30',
                        rail ? 'h-10 justify-center' : 'gap-3 px-3 py-2 max-lg:min-h-11 max-lg:text-sm',
                        active ? 'bg-primary text-white shadow-[0_8px_20px_-8px_hsl(var(--primary)/0.75)]' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white')}>
                      <item.icon className={cn('size-[19px] shrink-0', active ? 'text-white' : 'text-slate-400 group-hover:text-white')} strokeWidth={1.9} />
                      {!rail && <span className="flex-1 truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {rail ? (
        <div className="flex flex-col items-center p-2.5 pt-0">
          <Link href="/app" title="Back to the app" aria-label="Back to the app" className="flex size-10 items-center justify-center rounded-xl bg-white/[0.04] text-white/70 ring-1 ring-inset ring-white/10 hover:bg-white/[0.08] hover:text-white"><ArrowLeft className="size-4" /></Link>
        </div>
      ) : (
        <div className="p-3 pt-0">
          <Link href="/app" className="group block rounded-xl bg-white/[0.04] px-3.5 py-3 ring-1 ring-inset ring-white/10 hover:bg-white/[0.07]">
            <p className="flex items-center gap-2 text-[12px] font-medium text-white/80">
              <span className="size-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgb(52_211_153/0.18)]" />
              <span className="flex-1 truncate">PostPilot · Admin</span>
            </p>
            <p className="mt-1 flex items-center gap-1 pl-4 text-[11px] text-white/40">
              Restricted · platform-wide
              <span className="ml-auto flex items-center gap-0.5 text-white/55 underline-offset-2 group-hover:underline"><ArrowLeft className="size-3" />App</span>
            </p>
          </Link>
        </div>
      )}
    </nav>
  );
}

/** Header search: jumps to the users list filtered by name, email or mobile. Ctrl/⌘ + K focuses it. */
function UserSearch({ className, autoFocus, onDone }) {
  const router = useRouter();
  const ref = useRef(null);
  const [q, setQ] = useState('');
  const [mac, setMac] = useState(true);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    if (autoFocus) { ref.current?.focus(); return undefined; }
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus(); ref.current?.select(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [autoFocus]);
  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/admin/users?q=${encodeURIComponent(term)}` : '/admin/users');
    ref.current?.blur();
    setQ('');
    onDone?.();
  };
  return (
    <form onSubmit={submit} role="search" className={cn('group relative min-w-0', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground group-focus-within:text-primary" strokeWidth={1.9} />
      <input ref={ref} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur(); onDone?.(); } }}
        placeholder="Search users by name, email or mobile…" aria-label="Search users"
        className="h-11 w-full rounded-xl border bg-card pl-11 pr-4 text-[13.5px] text-foreground shadow-card outline-none placeholder:text-muted-foreground/80 hover:border-input focus:border-primary/50 focus:shadow-[0_0_0_4px_hsl(var(--primary)/0.12)] lg:pr-16 [&::-webkit-search-cancel-button]:hidden" />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground lg:block">{mac ? '⌘ K' : 'Ctrl K'}</kbd>
    </form>
  );
}

function BottomTabs({ pathname, onMenu, menuOpen }) {
  const tab = 'relative flex h-[3.75rem] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold outline-none transition-colors md:text-xs';
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 shadow-[0_-4px_20px_rgb(16_24_40/0.06)] backdrop-blur-md dark:shadow-[0_-8px_24px_rgb(0_0_0/0.45)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5 md:max-w-3xl">
        {TABS.map((t) => {
          const active = isActive(t, pathname);
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? 'page' : undefined} className={cn(tab, active ? 'text-primary' : 'text-muted-foreground')}>
                <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-300 md:w-16', active && 'bg-accent')}><t.icon className={cn('size-5', active && 'stroke-[2.4]')} /></span>
                {t.short || t.label.split(' ')[0]}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onMenu} aria-expanded={menuOpen} className={cn(tab, 'text-muted-foreground')}>
            <span className="flex h-7 w-12 items-center justify-center rounded-full"><Menu className="size-5" /></span>Menu
          </button>
        </li>
      </ul>
    </nav>
  );
}

export default function AdminLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { data, error, isLoading } = useMe();
  const { dark, toggle: toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const asideRef = useRef(null);

  const isLogin = pathname === '/admin/login';

  useEffect(() => {
    if (isLogin) {
      // Already signed in as an admin: skip the sign-in screen.
      if (data?.user?.is_superadmin) router.replace('/admin');
      return;
    }
    if (error?.status === 401) router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
  }, [error, data, router, pathname, isLogin]);
  useEffect(() => { setOpen(false); setSearching(false); }, [pathname]);
  // Admin gets its own palette; on <html> so dialogs and menus (portalled to <body>) match too.
  useEffect(() => {
    document.documentElement.classList.add('admin-theme');
    return () => document.documentElement.classList.remove('admin-theme');
  }, []);
  // A saved choice wins; without one the sidebar follows the screen: icon rail on laptops (< 1280px), full above.
  useEffect(() => {
    let saved = null;
    try { saved = localStorage.getItem('pp_admin_nav'); } catch { /* storage blocked */ }
    if (saved) { setCollapsed(saved === 'collapsed'); return undefined; }
    const mq = window.matchMedia('(max-width: 1279px)');
    const sync = () => setCollapsed(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const toggleSidebar = () => setCollapsed((v) => {
    try { localStorage.setItem('pp_admin_nav', v ? 'open' : 'collapsed'); } catch { /* storage blocked */ }
    return !v;
  });
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !e.target.closest?.('input, textarea, [contenteditable="true"]')) { e.preventDefault(); toggleSidebar(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  // Phone drawer open: freeze the page behind it; Escape closes it.
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open]);

  const logout = useMutation({ mutationFn: () => api('/auth/logout', { method: 'POST' }), onSettled: () => { qc.clear(); router.replace('/admin/login'); } });

  if (isLogin) return children;

  if (error && error.status !== 401) {
    return <Gate title="Admin console could not load" actions={<Button onClick={() => window.location.reload()}>Retry</Button>}>{error.message || 'The API did not respond.'} Check that the backend is running, then retry.</Gate>;
  }
  if (isLoading || !data) return <div className="grid min-h-dvh place-items-center"><Loader2 className="size-6 animate-spin text-primary" /></div>;

  if (!data.user.is_superadmin) {
    return (
      <Gate title="Admins only" actions={<>
        <Button asChild variant="outline"><Link href="/app"><ArrowLeft />Back to the app</Link></Button>
        <Button onClick={() => logout.mutate()}><LogOut />Use another account</Button>
      </>}>
        Your account does not have PostPilot admin access. Ask an admin, or add your email to ADMIN_EMAILS in the API .env and sign in again.
      </Gate>
    );
  }

  const user = data.user;
  const current = ITEMS.find((i) => isActive(i, pathname));
  const pageTitle = current?.label || 'Admin';
  const showBack = pathname !== '/admin' && !TABS.some((t) => t.href === pathname);
  const goBack = () => (window.history.length > 1 ? router.back() : router.push('/admin'));

  return (
    <div className="has-tabbar min-h-dvh">
      {/* Desktop sidebar */}
      <aside ref={asideRef} className={cn('fixed inset-y-0 left-0 z-30 hidden flex-col overflow-hidden overscroll-contain transition-[width] duration-300 ease-out lg:flex', SIDEBAR, collapsed ? 'w-[76px]' : 'w-[248px]')}>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(420px_260px_at_0%_100%,hsl(221_83%_53%/0.16),transparent_70%)]" />
        <div className="relative"><Brand collapsed={collapsed} /></div>
        <div className={cn('relative mb-3 border-b border-white/10 pb-3', collapsed ? 'px-2.5' : 'px-3')}><AreaSwitcher collapsed={collapsed} /></div>
        <div className="relative min-h-0 flex-1"><SideNav pathname={pathname} rail={collapsed} /></div>
      </aside>

      {/* Phone / tablet drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-slate-950/60 animate-in fade-in-0 duration-300" onClick={() => setOpen(false)} />
          <aside className={cn('absolute inset-y-0 left-0 flex w-[86%] max-w-[320px] flex-col overscroll-contain shadow-2xl animate-in slide-in-from-left duration-300', SIDEBAR)}>
            <div className="flex items-start justify-between gap-3 px-5 pb-4 pt-[calc(env(safe-area-inset-top)+18px)]">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar src={user.avatar_url} name={user.name} className="size-11 ring-2 ring-white/15" />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[15px] font-semibold text-white">{user.name}</span>
                  <span className="block truncate text-[12px] text-white/55">Platform admin</span>
                </span>
              </div>
              <button type="button" className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
            </div>
            <div className="min-h-0 flex-1"><SideNav pathname={pathname} rail={false} /></div>
            <div className="grid grid-cols-2 border-t border-white/10 pb-[env(safe-area-inset-bottom)] text-[14px] font-medium">
              <button type="button" onClick={toggleTheme} className="flex items-center justify-center gap-2 border-r border-white/10 px-4 py-3.5 text-white/80 hover:bg-white/[0.04]">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}{dark ? 'Light mode' : 'Dark mode'}</button>
              <button type="button" onClick={() => { setOpen(false); setLogoutOpen(true); }} className="flex items-center justify-center gap-2 px-4 py-3.5 text-red-300 hover:bg-white/[0.04]"><LogOut className="size-4" />Log out</button>
            </div>
          </aside>
        </div>
      )}

      <div className={cn('min-w-0 transition-[padding] duration-300 ease-out', collapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]')}>
        <header className={cn('admin-topbar pt-safe sticky top-0 z-20 border-b transition-[background-color,border-color,box-shadow] duration-300',
          scrolled ? 'border-border bg-card/85 shadow-[0_4px_16px_-12px_rgb(16_24_40/0.25)] backdrop-blur-md' : 'border-transparent bg-background')}>
          <div className="relative flex h-14 min-w-0 items-center gap-2 px-3 sm:gap-3 sm:px-6 md:h-[4.25rem] lg:h-[72px] lg:gap-5 lg:px-7">
            {/* Phones / tablets: back arrow (inner pages) + brand tile + page title */}
            {showBack && <button type="button" onClick={goBack} aria-label="Back" className={cn(topBtn, '-ml-2 -mr-1 lg:hidden')}><ArrowLeft className="size-5" strokeWidth={2.2} /></button>}
            <Link href="/admin" className="flex min-w-0 items-center gap-2.5 lg:hidden">
              <LogoMark className="size-9 rounded-xl" animate={false} />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[16px] font-semibold text-foreground">{pageTitle}</span>
                <span className="block text-[10.5px] text-muted-foreground">PostPilot · Admin</span>
              </span>
            </Link>

            <button type="button" onClick={toggleSidebar} title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (Ctrl+B)`} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-pressed={!collapsed}
              className={cn(topBtn, '-ml-2 hidden rounded-xl lg:flex')}>
              {collapsed ? <PanelLeftOpen className="size-5" strokeWidth={1.9} /> : <PanelLeftClose className="size-5" strokeWidth={1.9} />}
            </button>
            <UserSearch className="hidden max-w-[460px] flex-1 lg:block" />

            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <button type="button" onClick={() => setSearching(true)} aria-label="Search users" className={cn(topBtn, 'lg:hidden')}><Search className="size-5" strokeWidth={1.9} /></button>
              <button type="button" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'} className={topBtn}>
                {dark ? <Sun className="size-5" strokeWidth={1.9} /> : <Moon className="size-5" strokeWidth={1.9} />}
              </button>
              <span aria-hidden className="mx-2 hidden h-8 w-px bg-border lg:block" />
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Account menu" className="topbar-btn flex items-center gap-3 rounded-full p-1 outline-none transition-colors hover:bg-card focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-card data-[state=open]:shadow-card lg:pr-3">
                    <span className="relative">
                      <Avatar src={user.avatar_url} name={user.name} className="size-9 lg:size-10" />
                      <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                    </span>
                    <span className="hidden max-w-[160px] text-left leading-tight lg:block">
                      <span className="block truncate whitespace-nowrap text-[13.5px] font-semibold text-foreground">{user.name}</span>
                      <span className="block truncate whitespace-nowrap text-[11.5px] text-muted-foreground">Platform admin</span>
                    </span>
                    <ChevronDown className="hidden size-4 text-muted-foreground lg:block" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={8} className="w-[300px] p-0">
                  {/* Identity card */}
                  <div className="relative overflow-hidden">
                    <div aria-hidden className="h-16 bg-[linear-gradient(120deg,hsl(var(--sidebar)),hsl(var(--primary))_70%,#38bdf8)]" />
                    <div aria-hidden className="absolute inset-x-0 top-0 h-16 bg-[radial-gradient(160px_60px_at_85%_0%,rgb(255_255_255/0.35),transparent)]" />
                    <div className="-mt-8 px-4 pb-3">
                      <Avatar src={user.avatar_url} name={user.name} className="relative size-14 text-base shadow-md ring-4 ring-popover" />
                      <p className="mt-1.5 truncate text-[15px] font-semibold">{user.name}</p>
                      <p className="truncate text-[12px] text-muted-foreground">{user.email}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary ring-1 ring-inset ring-primary/20"><ShieldCheck className="size-3" />Admin</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success ring-1 ring-inset ring-success/20"><span className="size-1.5 rounded-full bg-success" />Online</span>
                      </div>
                    </div>
                  </div>
                  <div className="border-t p-1.5">
                    <DropdownMenuItem asChild className="gap-3 px-2 py-2">
                      <Link href="/app">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted"><LayoutGrid /></span>
                        <span className="min-w-0 flex-1 leading-tight"><span className="block text-[13px] font-medium">PostPilot app</span><span className="block truncate text-[11px] text-muted-foreground">Back to your brands</span></span>
                        <ChevronRight className="!size-3.5" />
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggleTheme(); }} className="gap-3 px-2 py-2">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">{dark ? <Sun /> : <Moon />}</span>
                      <span className="min-w-0 flex-1 leading-tight"><span className="block text-[13px] font-medium">Appearance</span><span className="block truncate text-[11px] text-muted-foreground">{dark ? 'Dark mode is on' : 'Light mode is on'}</span></span>
                    </DropdownMenuItem>
                  </div>
                  <div className="hidden items-center gap-3 border-t px-4 py-2 text-[11px] text-muted-foreground lg:flex">
                    <span><kbd className="rounded border bg-muted px-1 font-sans">Ctrl K</kbd> search</span>
                    <span><kbd className="rounded border bg-muted px-1 font-sans">Ctrl B</kbd> sidebar</span>
                  </div>
                  <div className="border-t p-1.5">
                    <DropdownMenuItem destructive onSelect={() => setLogoutOpen(true)} className="gap-3 px-2 py-2">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-destructive/10"><LogOut /></span>
                      <span className="text-[13px] font-medium">Log out</span>
                    </DropdownMenuItem>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* Phones / tablets: the search field slides over the bar */}
            {searching && (
              <div className="absolute inset-0 z-10 flex items-center gap-2 bg-card px-3 animate-in fade-in-0 sm:px-5 lg:hidden">
                <button type="button" onClick={() => setSearching(false)} aria-label="Close search" className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><ArrowLeft className="size-5" strokeWidth={2.2} /></button>
                <UserSearch className="flex-1" autoFocus onDone={() => setSearching(false)} />
              </div>
            )}
          </div>
        </header>

        <main key={pathname} className="admin-rise mx-auto w-full max-w-[1500px] px-3 pb-[calc(var(--tabbar-h)+1.5rem)] pt-4 xs:px-4 sm:px-6 sm:pt-5 lg:px-7 lg:pb-10 lg:pt-2">{children}</main>
      </div>

      <BottomTabs pathname={pathname} onMenu={() => setOpen(true)} menuOpen={open} />

      <Dialog open={logoutOpen} onOpenChange={(v) => !logout.isPending && setLogoutOpen(v)}>
        <DialogContent title="Log out of the admin console?" description="You will need your password and an SMS code to sign in again." className="max-w-sm">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" disabled={logout.isPending} onClick={() => setLogoutOpen(false)}>Cancel</Button>
            <Button variant="destructive" loading={logout.isPending} onClick={() => logout.mutate()}><LogOut />Log out</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
