import { redirect } from 'next/navigation';
import PlatformConfigurePage from '@/components/admin/youtube/PlatformConfigurePage';
import { isSuperAdmin } from '@/lib/admin/roles';
import { isPredefinedPlatformCode } from '@/lib/research/platform-definitions';
import { getPlatformActor } from '@/lib/saas/session';

export default async function PlatformConfigureRoute({ params }: { params: Promise<{ code: string }> }) {
  const actor = await getPlatformActor();
  if (!actor || !isSuperAdmin(actor.role)) redirect('/settings');
  const { code } = await params;
  const normalized = String(code || '').trim().toLowerCase();
  if (!isPredefinedPlatformCode(normalized)) redirect('/settings/platforms');
  return <PlatformConfigurePage code={normalized} />;
}
