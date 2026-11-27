'use client';

import { Suspense } from 'react';
import ProjectsBoard from '@/components/admin/youtube/ProjectsBoard';
import PageLoader from '@/components/admin/youtube/PageLoader';

export default function ResearchProjectsListPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading projects…" />}>
      <ProjectsBoard />
    </Suspense>
  );
}
