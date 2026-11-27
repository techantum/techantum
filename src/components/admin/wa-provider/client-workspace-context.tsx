'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export type WorkspaceClient = {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  contact_name?: string | null;
  logo_url?: string | null;
  legal_name?: string | null;
  status: string;
  onboarding_status: string;
  platform_health: string;
  meta_connection_status: string;
  last_synced_at?: string | null;
  meta_business_id?: string | null;
  created_at?: string | null;
  platform_health_reasons?: string[];
};

export type WorkspacePayload = {
  client: WorkspaceClient;
  wabas: { id: string; name?: string | null; waba_id: string; account_status?: string | null; webhook_subscribed?: boolean }[];
  phones: { id: string; display_phone_number?: string | null; phone_number_id?: string | null }[];
  rangeStats: { sent: number; delivered: number; read: number; failed: number };
  series: { date: string; sent: number; delivered: number; read: number; failed: number }[];
  activity: { id: string; title: string; detail: string; at: string }[];
  openAlerts: number;
  conversations: number;
  actions: { phone: boolean; template: boolean; message: boolean; campaign: boolean; automation: boolean };
};

export type ClientWorkspaceValue = {
  clientId: string;
  data: WorkspacePayload | null;
  loading: boolean;
  range: string;
  setRange: (range: string) => void;
  reload: () => void;
};

export const ClientWorkspaceContext = createContext<ClientWorkspaceValue | null>(null);

export function useClientWorkspace() {
  return useContext(ClientWorkspaceContext);
}

export function clientHref(clientId: string, feature = '') {
  return feature ? `/admin/wa-provider/clients/${clientId}/${feature}` : `/admin/wa-provider/clients/${clientId}`;
}

export function WorkspaceRedirect({ children }: { children?: ReactNode }) {
  const workspace = useClientWorkspace();
  const router = useRouter();
  useEffect(() => {
    if (!workspace?.clientId) router.replace('/admin/wa-provider/clients');
  }, [workspace, router]);
  if (!workspace?.clientId) return null;
  return <>{children}</>;
}
