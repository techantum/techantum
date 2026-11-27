'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import QuotationEditor from '@/components/admin/finance/QuotationEditor';
import { FinanceLink, FinanceShell } from '@/components/admin/finance/FinanceUi';

function NewQuotationInner() {
  const search = useSearchParams();
  const estimateId = search?.get('estimateId') || undefined;
  return (
    <FinanceShell>
      <FinanceLink href="/admin/finance/quotations">Back to quotations</FinanceLink>
      <QuotationEditor initialEstimateId={estimateId} />
    </FinanceShell>
  );
}

export default function NewQuotationPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading quotation editor…</p>}>
      <NewQuotationInner />
    </Suspense>
  );
}
