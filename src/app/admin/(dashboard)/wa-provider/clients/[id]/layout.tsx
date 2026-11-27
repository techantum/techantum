'use client';

import type { ReactNode } from 'react';
import { useParams } from 'next/navigation';
import ClientWorkspaceFrame from '@/components/admin/wa-provider/ClientWorkspace';

export default function ClientWorkspaceLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  return <ClientWorkspaceFrame clientId={params.id}>{children}</ClientWorkspaceFrame>;
}
