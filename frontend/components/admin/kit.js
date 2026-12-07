'use client';

import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button, Card, Input, Kpi, Skeleton } from '@/components/ui';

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

export function SearchBox({ value, onChange, placeholder = 'Search' }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

export function Toolbar({ children }) {
  return <div className="mb-4 flex flex-col gap-2 sm:flex-row">{children}</div>;
}

/** columns: [{ key, label, className, render(row) }] */
export function DataTable({ columns, rows, loading, onRowClick, empty = 'Nothing here yet.' }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/60 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
            <tr>{columns.map((c) => <th key={c.key} className={cn('whitespace-nowrap px-4 py-2.5 font-medium', c.className)}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {loading && !rows ? Array.from({ length: 6 }).map((_, i) => (
              <tr key={i} className="border-b last:border-0">{columns.map((c) => <td key={c.key} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>)}</tr>
            )) : rows?.length ? rows.map((r, i) => (
              <tr key={r.id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn('border-b align-top transition-colors last:border-0 hover:bg-muted/40', onRowClick && 'cursor-pointer hover:bg-accent/50')}>
                {columns.map((c) => <td key={c.key} className={cn('px-4 py-3', c.className)}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}
              </tr>
            )) : (
              <tr><td colSpan={columns.length} className="px-4 py-12 text-center text-muted-foreground">{empty}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function Pager({ data, page, setPage }) {
  if (!data) return null;
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
      <span>{data.total.toLocaleString('en-IN')} total</span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft />Prev</Button>
        <span>Page {page} of {pages}</span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next<ChevronRight /></Button>
      </div>
    </div>
  );
}

export function Stat({ label, value, hint, tone, icon, color }) {
  const c = color || (tone === 'bad' && Number(value) > 0 ? 'red' : tone === 'warn' && Number(value) > 0 ? 'amber' : 'blue');
  return <Kpi icon={icon} label={label} value={value == null ? null : Number(value).toLocaleString('en-IN')} loading={value == null} hint={hint} color={c} />;
}

export function Section({ title, children, className }) {
  return (
    <div className={cn('mb-6', className)}>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}
