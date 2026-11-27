'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import EstimateForm from '@/components/admin/cost-center/EstimateForm';

function CalculatorInner() {
  const search = useSearchParams();
  const from = search?.get('from') || undefined;
  return <EstimateForm mode="calculator" estimateId={from} duplicateMode={Boolean(from)} />;
}

export default function CostCalculatorPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading calculator…</p>}>
      <CalculatorInner />
    </Suspense>
  );
}
