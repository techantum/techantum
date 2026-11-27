'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import QuotationDocument from '@/components/admin/finance/QuotationDocument';
import AdminButton from '@/components/admin/AdminButton';
import type { Quotation } from '@/lib/finance/quotation-types';

export default function QuotationPrintPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const [quotation, setQuotation] = useState<Quotation | null>(null);

  useEffect(() => {
    fetch(`/api/admin/finance/quotations/${id}`)
      .then(async (r) => {
        const body = await r.json();
        if (r.ok) setQuotation(body);
      })
      .catch(() => undefined);
  }, [id]);

  useEffect(() => {
    if (quotation) {
      const timer = window.setTimeout(() => window.print(), 400);
      return () => window.clearTimeout(timer);
    }
  }, [quotation]);

  if (!quotation) return <p className="p-6 text-sm text-slate-500">Loading quotation…</p>;

  return (
    <div className="bg-white">
      <div className="mb-4 flex gap-2 print:hidden">
        <AdminButton variant="primary" onClick={() => window.print()}>
          Print
        </AdminButton>
        <a href={`/admin/finance/quotations/${id}`}>
          <AdminButton>Back</AdminButton>
        </a>
      </div>
      <QuotationDocument quotation={quotation} />
    </div>
  );
}