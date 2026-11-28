'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import PageLoader from '@/components/admin/youtube/PageLoader';
import ProjectDetails from '@/components/admin/youtube/ProjectDetails';
import { yt } from '@/components/admin/youtube/YoutubeFrame';
import { projectPath, projectSlug } from '@/lib/youtube/home-display';

export default function ProjectDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const raw = decodeURIComponent(params?.id || '');
  const [projectId, setProjectId] = useState('');

  useEffect(() => {
    if (!raw) return;
    let cancelled = false;
    yt(`projects/${encodeURIComponent(raw)}?lite=1`)
      .then((body) => {
        if (cancelled) return;
        const slug = projectSlug(body.name);
        if (slug && slug !== raw.toLowerCase() && /^[0-9a-f-]{36}$/i.test(raw)) {
          router.replace(projectPath(body));
          return;
        }
        setProjectId(String(body.id || raw));
      })
      .catch(() => {
        if (!cancelled) setProjectId(raw);
      });
    return () => { cancelled = true; };
  }, [raw, router]);

  if (!projectId) return <PageLoader label="Loading project…" />;
  return <ProjectDetails projectId={projectId} />;
}
