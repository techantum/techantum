import { redirect } from 'next/navigation';

/** YouTube Settings consolidated into Platform Management. */
export default function YoutubeSettingsRedirectPage() {
  redirect('/settings/platforms/youtube');
}
