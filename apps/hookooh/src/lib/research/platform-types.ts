import { RESEARCH_PLATFORMS, PLATFORM_COPY } from '@/lib/research/platforms';

export type IntegrationStatus = 'operational' | 'awaiting' | 'approval_required' | 'unavailable';

export type CatalogPlatform = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  category: string;
  icon_key: string | null;
  icon_url: string | null;
  enabled: boolean;
  integration_status: IntegrationStatus;
  search_capability: boolean;
  direct_link_capability: boolean;
  competitor_research_capability: boolean;
  content_fetch_capability: boolean;
  display_order: number;
  implemented: boolean;
  selectable: boolean;
};

/** Fallback when catalog table is empty / unavailable. */
export function fallbackCatalogPlatforms(): CatalogPlatform[] {
  return RESEARCH_PLATFORMS.map((code, index) => {
    const copy = PLATFORM_COPY[code];
    return {
      id: `fallback-${code}`,
      code,
      name: copy.label,
      description: `Research ${copy.entityPlural} and ${copy.contentPlural} on ${copy.label}.`,
      category: 'social',
      icon_key: code,
      icon_url: null,
      enabled: true,
      integration_status: 'operational' as const,
      search_capability: true,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: true,
      display_order: (index + 1) * 10,
      implemented: true,
      selectable: true,
    };
  });
}
