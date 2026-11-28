-- Centralized social research platform catalog (dynamic enable/disable).

CREATE TABLE IF NOT EXISTS public.research_platform_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'social',
  icon_key TEXT,
  icon_url TEXT,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  integration_status TEXT NOT NULL DEFAULT 'awaiting'
    CHECK (integration_status IN ('operational', 'awaiting', 'approval_required', 'unavailable')),
  search_capability BOOLEAN NOT NULL DEFAULT FALSE,
  direct_link_capability BOOLEAN NOT NULL DEFAULT FALSE,
  competitor_research_capability BOOLEAN NOT NULL DEFAULT FALSE,
  content_fetch_capability BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INT NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_research_platform_catalog_enabled_order
  ON public.research_platform_catalog (enabled, display_order, name);

INSERT INTO public.research_platform_catalog (
  code, name, description, category, icon_key, enabled, integration_status,
  search_capability, direct_link_capability, competitor_research_capability, content_fetch_capability, display_order
) VALUES
  ('youtube', 'YouTube', 'Analyse channels, compare videos, and uncover content opportunities.', 'social', 'youtube', TRUE, 'operational', TRUE, TRUE, TRUE, TRUE, 10),
  ('facebook', 'Facebook', 'Research Pages, posts, and public engagement patterns.', 'social', 'facebook', TRUE, 'operational', TRUE, TRUE, TRUE, TRUE, 20),
  ('instagram', 'Instagram', 'Discover professional accounts and compare public posts.', 'social', 'instagram', TRUE, 'operational', TRUE, TRUE, TRUE, TRUE, 30),
  ('linkedin', 'LinkedIn', 'Track company pages and professional content themes.', 'social', 'linkedin', TRUE, 'operational', TRUE, TRUE, TRUE, TRUE, 40),
  ('meta_ads', 'Meta Ads', 'Ad Library creative research across Meta placements.', 'ads', 'meta_ads', FALSE, 'awaiting', FALSE, TRUE, TRUE, FALSE, 50),
  ('whatsapp', 'WhatsApp Business', 'Business messaging and broadcast research (coming soon).', 'messaging', 'whatsapp', FALSE, 'unavailable', FALSE, FALSE, FALSE, FALSE, 60),
  ('google_ads', 'Google Ads', 'Ad creatives and keyword research (coming soon).', 'ads', 'google_ads', FALSE, 'awaiting', FALSE, TRUE, TRUE, FALSE, 70)
ON CONFLICT (code) DO NOTHING;
