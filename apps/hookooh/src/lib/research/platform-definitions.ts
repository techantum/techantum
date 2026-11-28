import type { IntegrationStatus } from '@/lib/research/platform-types';

export type PlatformCapabilityId =
  | 'search'
  | 'direct_link'
  | 'competitor_research'
  | 'content_fetch'
  | 'channel_compare'
  | 'video_analysis'
  | 'ai_analysis'
  | 'export';

export type PredefinedPlatform = {
  code: string;
  name: string;
  category: string;
  description: string;
  icon_key: string;
  accountTypes: string[];
  contentTypes: string[];
  defaultStatus: IntegrationStatus;
  implemented: boolean;
  defaults: {
    enabled: boolean;
    search_capability: boolean;
    direct_link_capability: boolean;
    competitor_research_capability: boolean;
    content_fetch_capability: boolean;
    display_order: number;
  };
  capabilities: { id: PlatformCapabilityId; label: string; available: boolean; note?: string }[];
};

export const PREDEFINED_PLATFORMS: PredefinedPlatform[] = [
  {
    code: 'youtube',
    name: 'YouTube',
    category: 'social',
    description: 'Analyse channels, compare videos, and uncover content opportunities.',
    icon_key: 'youtube',
    accountTypes: ['Channel'],
    contentTypes: ['Video', 'Short'],
    defaultStatus: 'operational',
    implemented: true,
    defaults: {
      enabled: true,
      search_capability: true,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: true,
      display_order: 10,
    },
    capabilities: [
      { id: 'search', label: 'Channel search', available: true },
      { id: 'direct_link', label: 'Direct URL / handle', available: true },
      { id: 'competitor_research', label: 'Competitor research', available: true },
      { id: 'content_fetch', label: 'Video import', available: true },
      { id: 'channel_compare', label: 'Channel comparison', available: true },
      { id: 'video_analysis', label: 'Video analysis', available: true },
      { id: 'ai_analysis', label: 'AI content analysis', available: true },
      { id: 'export', label: 'Reports & export', available: true },
    ],
  },
  {
    code: 'facebook',
    name: 'Facebook',
    category: 'social',
    description: 'Research Pages, posts, and public engagement patterns.',
    icon_key: 'facebook',
    accountTypes: ['Page'],
    contentTypes: ['Post', 'Reel', 'Video', 'Ad'],
    defaultStatus: 'operational',
    implemented: true,
    defaults: {
      enabled: true,
      search_capability: true,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: true,
      display_order: 20,
    },
    capabilities: [
      { id: 'search', label: 'Authorized page selection', available: true },
      { id: 'direct_link', label: 'Direct page URL', available: true },
      { id: 'competitor_research', label: 'Competitor page research', available: true, note: 'Public competitor Page import may require Meta approval.' },
      { id: 'content_fetch', label: 'Posts import', available: true },
      { id: 'ai_analysis', label: 'AI content analysis', available: true },
      { id: 'export', label: 'Reports & export', available: true },
    ],
  },
  {
    code: 'instagram',
    name: 'Instagram',
    category: 'social',
    description: 'Discover professional accounts and compare public posts.',
    icon_key: 'instagram',
    accountTypes: ['Business', 'Creator'],
    contentTypes: ['Post', 'Reel'],
    defaultStatus: 'operational',
    implemented: true,
    defaults: {
      enabled: true,
      search_capability: true,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: true,
      display_order: 30,
    },
    capabilities: [
      { id: 'search', label: 'Professional account discovery', available: true },
      { id: 'direct_link', label: 'Profile URL validation', available: true },
      { id: 'competitor_research', label: 'Competitor professional accounts', available: true, note: 'Private/personal accounts are not accessible via official APIs.' },
      { id: 'content_fetch', label: 'Posts & Reels import', available: true },
      { id: 'ai_analysis', label: 'AI content analysis', available: true },
      { id: 'export', label: 'Reports & export', available: true },
    ],
  },
  {
    code: 'linkedin',
    name: 'LinkedIn',
    category: 'social',
    description: 'Track company pages and professional content themes.',
    icon_key: 'linkedin',
    accountTypes: ['Organization'],
    contentTypes: ['Post'],
    defaultStatus: 'operational',
    implemented: true,
    defaults: {
      enabled: true,
      search_capability: true,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: true,
      display_order: 40,
    },
    capabilities: [
      { id: 'search', label: 'Organization discovery', available: true },
      { id: 'direct_link', label: 'Organization URL', available: true },
      { id: 'competitor_research', label: 'Competitor research', available: true, note: 'Some analytics require LinkedIn partner approvals.' },
      { id: 'content_fetch', label: 'Post retrieval', available: true },
      { id: 'export', label: 'Reports & export', available: true },
    ],
  },
  {
    code: 'meta_ads',
    name: 'Meta Ads',
    category: 'ads',
    description: 'Ad Library creative research across Meta placements.',
    icon_key: 'meta_ads',
    accountTypes: ['Ad account', 'Page'],
    contentTypes: ['Ad creative'],
    defaultStatus: 'awaiting',
    implemented: false,
    defaults: {
      enabled: false,
      search_capability: false,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: false,
      display_order: 50,
    },
    capabilities: [
      { id: 'direct_link', label: 'Ad Library URL', available: false },
      { id: 'competitor_research', label: 'Competitor ads', available: false },
      { id: 'content_fetch', label: 'Creative import', available: false },
    ],
  },
  {
    code: 'google_ads',
    name: 'Google Ads',
    category: 'ads',
    description: 'Ad creatives and keyword research.',
    icon_key: 'google_ads',
    accountTypes: ['Ad account'],
    contentTypes: ['Search ad', 'Display creative'],
    defaultStatus: 'awaiting',
    implemented: false,
    defaults: {
      enabled: false,
      search_capability: false,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: false,
      display_order: 60,
    },
    capabilities: [
      { id: 'competitor_research', label: 'Competitor ads', available: false },
      { id: 'content_fetch', label: 'Creative import', available: false },
    ],
  },
  {
    code: 'whatsapp',
    name: 'WhatsApp Business',
    category: 'messaging',
    description: 'Business messaging and broadcast research.',
    icon_key: 'whatsapp',
    accountTypes: ['Business account'],
    contentTypes: ['Broadcast', 'Status'],
    defaultStatus: 'unavailable',
    implemented: false,
    defaults: {
      enabled: false,
      search_capability: false,
      direct_link_capability: false,
      competitor_research_capability: false,
      content_fetch_capability: false,
      display_order: 70,
    },
    capabilities: [
      { id: 'content_fetch', label: 'Content import', available: false },
    ],
  },
  {
    code: 'x',
    name: 'X (Twitter)',
    category: 'social',
    description: 'Public posts, trends, and account research.',
    icon_key: 'x',
    accountTypes: ['Profile'],
    contentTypes: ['Post', 'Thread'],
    defaultStatus: 'awaiting',
    implemented: false,
    defaults: {
      enabled: false,
      search_capability: false,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: false,
      display_order: 80,
    },
    capabilities: [
      { id: 'search', label: 'Profile search', available: false },
      { id: 'direct_link', label: 'Profile URL', available: false },
      { id: 'content_fetch', label: 'Post import', available: false },
    ],
  },
  {
    code: 'tiktok',
    name: 'TikTok',
    category: 'social',
    description: 'Short-form video and creator research.',
    icon_key: 'tiktok',
    accountTypes: ['Creator', 'Business'],
    contentTypes: ['Video'],
    defaultStatus: 'awaiting',
    implemented: false,
    defaults: {
      enabled: false,
      search_capability: false,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: false,
      display_order: 90,
    },
    capabilities: [
      { id: 'search', label: 'Creator search', available: false },
      { id: 'content_fetch', label: 'Video import', available: false },
    ],
  },
  {
    code: 'pinterest',
    name: 'Pinterest',
    category: 'social',
    description: 'Pins, boards, and visual content research.',
    icon_key: 'pinterest',
    accountTypes: ['Business profile'],
    contentTypes: ['Pin', 'Board'],
    defaultStatus: 'awaiting',
    implemented: false,
    defaults: {
      enabled: false,
      search_capability: false,
      direct_link_capability: true,
      competitor_research_capability: true,
      content_fetch_capability: false,
      display_order: 100,
    },
    capabilities: [
      { id: 'direct_link', label: 'Profile / board URL', available: false },
      { id: 'content_fetch', label: 'Pin import', available: false },
    ],
  },
];

export function predefinedPlatform(code: string) {
  const key = String(code || '').trim().toLowerCase();
  return PREDEFINED_PLATFORMS.find((row) => row.code === key) || null;
}

export function isPredefinedPlatformCode(code: string) {
  return Boolean(predefinedPlatform(code));
}
