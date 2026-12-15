'use client';

import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button, Card, Input, Skeleton } from '@/components/ui';

export const IST = 'Asia/Kolkata';
export const when = (d) => (d ? new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: '2-digit', hour: 'numeric', minute: '2-digit' }).format(new Date(d)) : '—');

/** Debounced value, for search boxes. */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Paged admin list: GET /admin/<path>?page&limit&...filters */
export function useAdminList(path, filters, page) {
  const qs = new URLSearchParams(Object.entries({ ...filters, page, limit: 25 }).filter(([, v]) => v !== '' && v != null));
  return useQuery({ queryKey: ['admin', path, qs.toString()], queryFn: () => api(`/admin/${path}?${qs}`), placeholderData: keepPreviousData });
}

/** Page title row, in the CRM's style: compact title, one-line description, actions on the right, hairline underneath. */
export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-4 flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-xl">{title}</h1>
        {description && <p className="mt-0.5 max-w-3xl text-[13px] text-muted-foreground [overflow-wrap:anywhere]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-sm:[&>*]:flex-1 sm:shrink-0">{actions}</div>}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search' }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="pl-9 lg:h-10" />
    </div>
  );
}

export function Toolbar({ children }) {
  return <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">{children}</div>;
}

const cell = (c, r) => (c.render ? c.render(r) : r[c.key] ?? '—');

/**
 * columns: [{ key, label, className, render(row) }]
 * Desktop and tablets: a table. Phones: each row becomes a card, with the first column as its heading and the
 * other columns as labelled lines, so nothing has to be scrolled sideways.
 */
export function DataTable({ columns, rows, loading, onRowClick, empty = 'Nothing here yet.' }) {
  const [first, ...rest] = columns;
  const waiting = loading && !rows;
  return (
    <>
      <Card className="hidden overflow-hidden rounded-2xl md:block">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              <tr>{columns.map((c) => <th key={c.key} className={cn('whitespace-nowrap px-4 py-2.5 font-semibold', c.className)}>{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {waiting ? Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b last:border-0">{columns.map((c) => <td key={c.key} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>)}</tr>
              )) : rows?.length ? rows.map((r, i) => (
                <tr key={r.id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cn('border-b align-top transition-colors last:border-0 hover:bg-muted/40', onRowClick && 'cursor-pointer hover:bg-accent/50')}>
                  {columns.map((c) => <td key={c.key} className={cn('px-4 py-3', c.className)}>{cell(c, r)}</td>)}
                </tr>
              )) : (
                <tr><td colSpan={columns.length} className="px-4 py-12 text-center text-muted-foreground">{empty}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="space-y-2.5 md:hidden">
        {waiting ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)
          : rows?.length ? rows.map((r, i) => {
            const Tag = onRowClick ? 'button' : 'div';
            return (
              <Tag key={r.id ?? i} {...(onRowClick ? { type: 'button', onClick: () => onRowClick(r) } : {})}
                className={cn('block w-full rounded-2xl border bg-card p-3.5 text-left text-sm shadow-card', onRowClick && 'transition-colors active:bg-accent/50')}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{cell(first, r)}</div>
                  {onRowClick && <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground/60" />}
                </div>
                <dl className="mt-3 space-y-2 border-t pt-3">
                  {rest.map((c) => (c.label ? (
                    <div key={c.key} className="flex items-start justify-between gap-4">
                      <dt className="shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{c.label}</dt>
                      <dd className="min-w-0 text-right [overflow-wrap:anywhere] [&>div]:ml-auto [&_.flex]:justify-end">{cell(c, r)}</dd>
                    </div>
                  ) : <div key={c.key} className="flex justify-end pt-1 [&>*]:flex-1">{cell(c, r)}</div>))}
                </dl>
              </Tag>
            );
          }) : <Card className="rounded-2xl px-4 py-10 text-center text-sm text-muted-foreground">{empty}</Card>}
      </div>
    </>
  );
}

export function Pager({ data, page, setPage }) {
  if (!data) return null;
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <div className="mt-3 flex flex-col items-center gap-2 text-sm text-muted-foreground sm:flex-row sm:justify-between">
      <span>{data.total.toLocaleString('en-IN')} total</span>
      <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft />Prev</Button>
        <span className="tabular">Page {page} of {pages}</span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next<ChevronRight /></Button>
      </div>
    </div>
  );
}

const STAT_TONE = {
  blue: { glow: 'bg-primary/25', icon: 'text-primary' },
  sky: { glow: 'bg-sky-400/25', icon: 'text-sky-600 dark:text-sky-400' },
  slate: { glow: 'bg-slate-400/20', icon: 'text-slate-600 dark:text-slate-300' },
  green: { glow: 'bg-emerald-400/25', icon: 'text-emerald-600 dark:text-emerald-400' },
  amber: { glow: 'bg-amber-400/30', icon: 'text-amber-600 dark:text-amber-400' },
  red: { glow: 'bg-red-400/30', icon: 'text-red-600 dark:text-red-400' },
};

/** KPI tile in the CRM's style: accent strip on top, soft colour glow in the corner, uppercase label, big number. */
export function Stat({ label, value, hint, tone, icon: Icon, color }) {
  const c = color || (tone === 'bad' && Number(value) > 0 ? 'red' : tone === 'warn' && Number(value) > 0 ? 'amber' : 'blue');
  const t = STAT_TONE[c] || STAT_TONE.blue;
  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl border bg-card px-3.5 py-3 shadow-card transition-shadow duration-300 hover:shadow-lift sm:px-4">
      <span aria-hidden className={cn('pointer-events-none absolute -right-8 -top-10 size-24 rounded-full opacity-60 blur-2xl', t.glow)} />
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-primary via-sky-400 to-fuchsia-400 opacity-80" />
      <div className="relative flex items-start justify-between gap-2">
        <p className="min-w-0 text-[11px] font-semibold uppercase leading-snug tracking-wide text-muted-foreground">{label}</p>
        {Icon && <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-b from-card to-muted shadow-sm ring-1 ring-border', t.icon)}><Icon className="size-3.5" /></span>}
      </div>
      {value == null ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="tabular relative mt-1.5 truncate text-[22px] font-semibold leading-tight tracking-tight">{Number(value).toLocaleString('en-IN')}</p>}
      {hint && <p className="relative mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Card with a titled head row, as the CRM's panels. */
export function Panel({ title, icon: Icon, action, children, className, bodyClassName }) {
  return (
    <Card className={cn('min-w-0 overflow-hidden rounded-2xl', className)}>
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
        <h2 className="flex min-w-0 items-center gap-2 font-sans text-[14.5px] font-semibold tracking-tight">{Icon && <Icon className="size-4 shrink-0 text-primary" />}<span className="truncate">{title}</span></h2>
        {action}
      </div>
      <div className={cn('p-4 sm:p-5', bodyClassName)}>{children}</div>
    </Card>
  );
}

export function Section({ title, children, className }) {
  return (
    <div className={cn('mb-6', className)}>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}
