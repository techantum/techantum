'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { currentProjectId, rememberProject, yt } from '@/components/admin/youtube/YoutubeFrame';
import { projectPath } from '@/lib/youtube/home-display';

export default function NewResearchPage() {
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let project: { id?: string; name?: string; project_code?: string | null } | null = null;
        const id = currentProjectId();
        if (id) {
          project = await yt(`projects/${encodeURIComponent(id)}?lite=1`).catch(() => ({ id }));
        } else {
          const listed = await yt('projects?bucket=all&page=1&pageSize=1&lite=1');
          project = listed.rows?.[0] || null;
          if (project?.id) rememberProject(project.id);
        }
        if (cancelled) return;
        if (project?.id) {
          rememberProject(project.id);
          router.replace(projectPath(project, '/research'));
          return;
        }
        router.replace('/projects?research=1');
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not start research');
          router.replace('/projects?research=1');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  if (error) {
    return <p className="px-4 py-10 text-center text-sm text-rose-600">{error}</p>;
  }
  return <PageLoader label="Starting new research…" />;
}
