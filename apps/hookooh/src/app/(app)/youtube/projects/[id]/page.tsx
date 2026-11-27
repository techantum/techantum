'use client';

import { useParams } from 'next/navigation';
import ProjectDetails from '@/components/admin/youtube/ProjectDetails';

export default function ProjectDetailsPage() {
  const params = useParams<{ id: string }>();
  return <ProjectDetails projectId={params?.id || ''} />;
}
