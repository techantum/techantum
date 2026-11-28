'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import PageLoader from '@/components/admin/youtube/PageLoader';
import ProjectResearchReports from '@/components/admin/youtube/ProjectResearchReports';
import { yt } from '@/components/admin/youtube/YoutubeFrame';
import { projectPath, projectSlug } from '@/lib/youtube/home-display';

function ProjectResearchReportsGate({ raw }: { raw: string }) {
  const router = useRouter();
  const [projectId, setProjectId] = useState('');

  useEffect(() => {
    if (!raw) return;
    let cancelled = false;
    yt(`projects/${encodeURIComponent(raw)}?lite=1`)
      .then((body) => {
        if (cancelled) return;
        const slug = projectSlug(body.name);
        if (slug && slug !== raw.toLowerCase() && /^[0-9a-f-]{36}$/i.test(raw)) {
          router.replace(projectPath(body, '/research/reports'));
          return;
        }
        setProjectId(String(body.id || raw));
      })
      .catch(() => {
        if (!cancelled) setProjectId(raw);
      });
    return () => { cancelled = true; };
  }, [raw, router]);

  if (!projectId) return <PageLoader label="Loading reports…" />;
  return <ProjectResearchReports projectId={projectId} />;
}

export default function ProjectResearchReportsPage() {
  const params = useParams<{ id: string }>();
  const raw = decodeURIComponent(params?.id || '');
  return (
    <Suspense fallback={<PageLoader label="Loading reports…" />}>
      <ProjectResearchReportsGate raw={raw} />
    </Suspense>
  );
}
