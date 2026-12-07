'use client';

import { useState } from 'react';
import { Badge, PageHeader, Segmented } from '@/components/ui';
import { DataTable, Pager, useAdminList, when } from '@/components/admin/kit';

const PURPOSE = { signup: 'Sign-up', login: 'Sign-in', add_phone: 'Add mobile' };

export default function AdminSms() {
  const [result, setResult] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useAdminList('sms', { result }, page);

  const columns = [
    { key: 'created_at', label: 'When', className: 'whitespace-nowrap', render: (r) => when(r.created_at) },
    { key: 'phone', label: 'Mobile', className: 'whitespace-nowrap' },
    { key: 'purpose', label: 'For', render: (r) => PURPOSE[r.purpose] || r.purpose },
    { key: 'ok', label: 'Result', render: (r) => (r.ok ? <Badge tone="success">Sent</Badge> : <Badge tone="destructive">Failed</Badge>) },
    { key: 'response', label: 'Gateway response', render: (r) => <code className="line-clamp-2 break-all text-xs text-muted-foreground">{r.response || '—'}</code> },
  ];

  return (
    <div>
      <PageHeader title="SMS / OTP log" description="Every verification SMS sent through the gateway (sender RITZMW). Codes are never stored; numbers are masked." />
      <Segmented value={result} onChange={(v) => { setResult(v); setPage(1); }} className="mb-4"
        options={[{ value: '', label: 'All' }, { value: 'ok', label: 'Sent' }, { value: 'failed', label: 'Failed' }]} />
      <DataTable columns={columns} rows={data?.sms} loading={isLoading} empty="No SMS sent yet." />
      <Pager data={data} page={page} setPage={setPage} />
    </div>
  );
}
