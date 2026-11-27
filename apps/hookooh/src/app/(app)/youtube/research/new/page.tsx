'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import PageLoader from '@/components/admin/youtube/PageLoader';
import { currentProjectId, rememberProject, yt } from '@/components/admin/youtube/YoutubeFrame';

export default function NewResearchPage() {
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let id = currentProjectId();
        if (!id) {
          const listed = await yt('projects?bucket=all&page=1&pageSize=1');
          id = listed.rows?.[0]?.id || '';
          if (id) rememberProject(id);
        }
        if (cancelled) return;
        if (id) {
          router.replace(`/projects/${id}/research`);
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
