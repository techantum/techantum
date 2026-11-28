import { redirect } from 'next/navigation';

/** Legacy quick research entry — always open Reports. */
export default function QuickResearchRedirectPage() {
  redirect('/youtube/quick-reports');
}
