-- Expand recognized platform catalog (X, TikTok, Pinterest). Keep existing rows intact.

INSERT INTO public.research_platform_catalog (
  code, name, description, category, icon_key, enabled, integration_status,
  search_capability, direct_link_capability, competitor_research_capability, content_fetch_capability, display_order
) VALUES
  ('x', 'X (Twitter)', 'Public posts, trends, and account research.', 'social', 'x', FALSE, 'awaiting', FALSE, TRUE, TRUE, FALSE, 80),
  ('tiktok', 'TikTok', 'Short-form video and creator research.', 'social', 'tiktok', FALSE, 'awaiting', FALSE, TRUE, TRUE, FALSE, 90),
  ('pinterest', 'Pinterest', 'Pins, boards, and visual content research.', 'social', 'pinterest', FALSE, 'awaiting', FALSE, TRUE, TRUE, FALSE, 100)
ON CONFLICT (code) DO NOTHING;

-- Align WhatsApp naming with predefined catalog.
UPDATE public.research_platform_catalog
SET name = 'WhatsApp Business',
    description = COALESCE(description, 'Business messaging and broadcast research.')
WHERE code = 'whatsapp';
