import { redirect } from 'next/navigation';
import PlatformManagementBoard from '@/components/admin/youtube/PlatformManagementBoard';
import { isSuperAdmin } from '@/lib/admin/roles';
import { getPlatformActor } from '@/lib/saas/session';

export default async function PlatformsSettingsPage() {
  const actor = await getPlatformActor();
  if (!actor || !isSuperAdmin(actor.role)) redirect('/settings');
  return <PlatformManagementBoard />;
}
