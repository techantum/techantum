'use client';

import { useParams } from 'next/navigation';
import ProjectResearchReports from '@/components/admin/youtube/ProjectResearchReports';

export default function ProjectResearchReportsPage() {
  const params = useParams<{ id: string }>();
  return <ProjectResearchReports projectId={params?.id || ''} />;
}
