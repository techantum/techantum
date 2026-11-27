-- Operational cost categories: per seat, AI tools, subscriptions, others

ALTER TABLE public.cost_center_operational_costs
  DROP CONSTRAINT IF EXISTS cost_center_ops_category_chk;

UPDATE public.cost_center_operational_costs
SET category = CASE category
  WHEN 'software' THEN 'ai_tools'
  WHEN 'cloud_hosting' THEN 'subscriptions'
  WHEN 'other' THEN 'others'
  WHEN 'office_rent' THEN 'others'
  WHEN 'electricity' THEN 'others'
  WHEN 'internet' THEN 'subscriptions'
  WHEN 'admin' THEN 'others'
  WHEN 'hr' THEN 'others'
  WHEN 'utilities' THEN 'others'
  WHEN 'marketing' THEN 'others'
  ELSE category
END
WHERE category NOT IN ('per_seat', 'ai_tools', 'subscriptions', 'others');

ALTER TABLE public.cost_center_operational_costs
  ALTER COLUMN category SET DEFAULT 'others';

ALTER TABLE public.cost_center_operational_costs
  ADD CONSTRAINT cost_center_ops_category_chk
  CHECK (category IN ('per_seat', 'ai_tools', 'subscriptions', 'others'));

INSERT INTO public.cost_center_operational_costs (cost_name, monthly_amount, category, sort_order, notes)
SELECT v.cost_name, 0, v.category, v.sort_order, v.notes
FROM (VALUES
  ('Laptop / Workstation seats', 'per_seat', 10, 'Hardware and seat tooling allocated monthly'),
  ('ChatGPT / Claude / Copilot seats', 'ai_tools', 20, 'AI assistant seats'),
  ('SaaS subscriptions', 'subscriptions', 30, 'Recurring product subscriptions'),
  ('Other operational costs', 'others', 40, 'Misc monthly overhead')
) AS v(cost_name, category, sort_order, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM public.cost_center_operational_costs c WHERE c.category = v.category AND c.cost_name = v.cost_name
);
