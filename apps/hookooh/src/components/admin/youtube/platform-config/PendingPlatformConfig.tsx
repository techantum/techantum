'use client';

import AdminAlert from '@/components/admin/AdminAlert';
import { predefinedPlatform } from '@/lib/research/platform-definitions';

export default function PendingPlatformConfig({ code }: { code: string }) {
  const definition = predefinedPlatform(code);
  return (
    <div className="space-y-5">
      <AdminAlert>
        Integration Not Available — Configuration Pending. Credentials and operational endpoints will appear here once this platform integration ships.
      </AdminAlert>
      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Planned capabilities</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          {(definition?.capabilities || []).map((item) => (
            <li key={item.id}>
              {item.label} — {item.available ? 'Available' : 'Pending'}
              {item.note ? <span className="block text-xs text-slate-400">{item.note}</span> : null}
            </li>
          ))}
          {!definition?.capabilities?.length ? <li>No capability list yet.</li> : null}
        </ul>
      </section>
      {definition ? (
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Supported shapes</h2>
          <p className="mt-2 text-sm text-slate-600">Account types: {definition.accountTypes.join(', ')}</p>
          <p className="mt-1 text-sm text-slate-600">Content types: {definition.contentTypes.join(', ')}</p>
        </section>
      ) : null}
    </div>
  );
}
