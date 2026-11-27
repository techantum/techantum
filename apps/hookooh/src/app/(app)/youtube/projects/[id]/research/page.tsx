'use client';

import { useParams } from 'next/navigation';
import ResearchPlatformSelect from '@/components/admin/youtube/ResearchPlatformSelect';

export default function ProjectResearchPlatformPage() {
  const params = useParams<{ id: string }>();
  return <ResearchPlatformSelect projectId={params?.id || ''} />;
}
