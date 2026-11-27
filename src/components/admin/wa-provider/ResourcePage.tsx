'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useClientWorkspace, WorkspaceRedirect } from './client-workspace-context';
import { ProviderShell, ProviderTable, StatusPill, Td, WaButton, WaPage, WaPanel, WaSearch, WaSelect, WaStats, when } from './ProviderUi';

type Row = Record<string, unknown> & { id: string };

export default function ResourcePage({
  title,
  description,
  icon,
  endpoint,
  columns,
  render,
  searchHint,
  primary,
  stats,
  filters,
}: {
  title: string;
  description: string;
  icon?: string;
  endpoint: string;
  columns: string[];
  render: (row: Row) => ReactNode[];
  searchHint?: string;
  primary?: { label: string; href: string };
  stats?: (rows: Row[]) => { label: string; value: ReactNode; hint?: string; icon: string; tone?: 'violet' | 'green' | 'amber' | 'rose' | 'sky' }[];
  filters?: { key: string; label: string; options: { value: string; label: string }[] }[];
}) {
  const [q, setQ] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const workspace = useClientWorkspace();
  const clientId = workspace?.clientId || '';

  useEffect(() => {
    if (!clientId) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      const scoped = `${endpoint}${endpoint.includes('?') ? '&' : '?'}clientId=${encodeURIComponent(clientId)}&pageSize=100`;
      fetch(`${scoped}&q=${encodeURIComponent(q)}`)
        .then(async (res) => {
          const body = await res.json();
          if (!res.ok) throw new Error(body.error || 'Failed to load');
          setRows(body.rows || body.phones || body.conversations || []);
          setError('');
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [endpoint, q, clientId]);

  const visible = useMemo(() => {
    return rows.filter((row) =>
      (filters || []).every((filter) => {
        const selected = filterValues[filter.key] || 'ALL';
        if (selected === 'ALL') return true;
        return String(row[filter.key] || '').toUpperCase() === selected.toUpperCase();
      }),
    );
  }, [rows, filters, filterValues]);

  const download = () => {
    const header = columns.join(',');
    const textOf = (cell: ReactNode) => (typeof cell === 'string' || typeof cell === 'number' ? String(cell) : '');
    const lines = visible.map((row) => render(row).map((cell) => `"${textOf(cell).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/\s+/g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!clientId) return <WorkspaceRedirect />;

  return (
    <ProviderShell>
      <WaPage
        title={title}
        description={description}
        icon={icon}
        action={primary ? <WaButton href={primary.href}>{primary.label}</WaButton> : undefined}
      />
      {stats ? <WaStats items={stats(rows)} /> : null}
      <WaPanel
        title={title}
        description={`View and track ${title.toLowerCase()}.`}
        icon={icon || 'QueueListIcon'}
        action={
          <WaButton variant="ghost" onClick={download}>
            Download
          </WaButton>
        }
      >
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <WaSearch value={q} onChange={setQ} placeholder={searchHint || `Search ${title.toLowerCase()}`} />
          {(filters || []).map((filter) => (
            <WaSelect
              key={filter.key}
              label={filter.label}
              value={filterValues[filter.key] || 'ALL'}
              onChange={(value) => setFilterValues((current) => ({ ...current, [filter.key]: value }))}
              options={[{ value: 'ALL', label: 'All' }, ...filter.options]}
            />
          ))}
        </div>
        {error && !rows.length ? <p className="mb-3 text-sm text-rose-700">{error}</p> : null}
        <ProviderTable
          columns={columns}
          loading={loading}
          empty="No records found."
          rows={visible.map((row) => (
            <tr key={row.id} className="hover:bg-[#faf9fd]">
              {render(row).map((cell, index) => (
                <Td key={`${row.id}-${index}`}>{cell}</Td>
              ))}
            </tr>
          ))}
        />
      </WaPanel>
    </ProviderShell>
  );
}

export function cellStatus(value: unknown) {
  return <StatusPill value={String(value || '—')} />;
}

export function cellWhen(value: unknown) {
  return when(typeof value === 'string' ? value : null);
}
