'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import QuotationEditor from '@/components/admin/finance/QuotationEditor';
import { FinanceLink, FinanceShell } from '@/components/admin/finance/FinanceUi';

export default function EditQuotationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id || '';
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(`/api/admin/finance/quotations/${id}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Not found');
        if (['converted_to_invoice', 'rejected', 'expired'].includes(String(body.status))) {
          router.replace(`/admin/finance/quotations/${id}`);
          return;
        }
        setAllowed(true);
      })
      .catch(() => router.replace(`/admin/finance/quotations/${id}`));
  }, [id, router]);

  if (allowed !== true) {
    return <p className="text-sm text-slate-500">Loading…</p>;
  }

  return (
    <FinanceShell>
      <FinanceLink href={`/admin/finance/quotations/${id}`}>Back to quotation</FinanceLink>
      <QuotationEditor quotationId={id} />
    </FinanceShell>
  );
}