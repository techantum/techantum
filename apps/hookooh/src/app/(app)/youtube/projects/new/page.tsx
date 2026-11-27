'use client';

import { Suspense } from 'react';
import ProjectCreateWizard from '@/components/admin/youtube/ProjectCreateWizard';
import PageLoader from '@/components/admin/youtube/PageLoader';

export default function NewProjectPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading wizard…" />}>
      <ProjectCreateWizard />
    </Suspense>
  );
}
