'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RemovedFlowsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/admin/wa-provider/clients');
  }, [router]);
  return null;
}
