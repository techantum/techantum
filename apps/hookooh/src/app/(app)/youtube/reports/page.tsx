'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { useProjectId } from '@/components/admin/youtube/YoutubeFrame';

/** Legacy workspace reports route — send users to the Research Reports list. */
export default function LegacyReportsRedirectPage() {
  const router = useRouter();
  const projectId = useProjectId();

  useEffect(() => {
    if (projectId) router.replace(`/projects/${projectId}/research/reports`);
    else router.replace('/research/reports');
  }, [projectId, router]);

  return <PageLoader label="Opening research reports…" />;
}
