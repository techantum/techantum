'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { useProjectId, yt } from '@/components/admin/youtube/YoutubeFrame';
import { projectPath } from '@/lib/youtube/home-display';

function LegacyReportsRedirect() {
  const router = useRouter();
  const projectId = useProjectId();
  const search = useSearchParams();
  const sessionId = search?.get('session')
    || (typeof window !== 'undefined' ? window.sessionStorage.getItem('hookooh_research_session') || '' : '');

  useEffect(() => {
    const sessionQuery = sessionId ? `?session=${encodeURIComponent(sessionId)}` : '';
    let cancelled = false;
    (async () => {
      if (!projectId) {
        router.replace(`/research/reports${sessionQuery}`);
        return;
      }
      try {
        const project = await yt(`projects/${encodeURIComponent(projectId)}?lite=1`);
        if (cancelled) return;
        router.replace(`${projectPath(project, '/research/reports')}${sessionQuery}`);
      } catch {
        if (!cancelled) router.replace(`/projects/${projectId}/research/reports${sessionQuery}`);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId, router, sessionId]);

  return <PageLoader label="Opening research reports…" />;
}

/** Legacy workspace reports route — send users to the Research Reports list. */
export default function LegacyReportsRedirectPage() {
  return (
    <Suspense fallback={<PageLoader label="Opening research reports…" />}>
      <LegacyReportsRedirect />
    </Suspense>
  );
}
