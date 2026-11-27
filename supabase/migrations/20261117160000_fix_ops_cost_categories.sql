-- Align operational cost categories with Cost Center app (fine-grained list).
-- Live DB had drifted to per_seat / ai_tools / subscriptions / others.

ALTER TABLE public.cost_center_operational_costs
  DROP CONSTRAINT IF EXISTS cost_center_ops_category_chk;

-- Remap by known cost names first
UPDATE public.cost_center_operational_costs SET category = 'office_rent' WHERE cost_name ILIKE 'Office Rent';
UPDATE public.cost_center_operational_costs SET category = 'electricity' WHERE cost_name ILIKE 'Electricity';
UPDATE public.cost_center_operational_costs SET category = 'internet' WHERE cost_name ILIKE 'Internet';
UPDATE public.cost_center_operational_costs SET category = 'software' WHERE cost_name ILIKE 'Software';
UPDATE public.cost_center_operational_costs SET category = 'cloud_hosting' WHERE cost_name ILIKE 'Cloud / Hosting' OR cost_name ILIKE 'Cloud%Hosting%';
UPDATE public.cost_center_operational_costs SET category = 'admin' WHERE cost_name ILIKE 'Admin Cost';
UPDATE public.cost_center_operational_costs SET category = 'hr' WHERE cost_name ILIKE 'HR Cost';
UPDATE public.cost_center_operational_costs SET category = 'utilities' WHERE cost_name ILIKE 'Utilities';
UPDATE public.cost_center_operational_costs SET category = 'marketing' WHERE cost_name ILIKE 'Marketing%';
UPDATE public.cost_center_operational_costs SET category = 'software'
  WHERE cost_name ILIKE '%ChatGPT%' OR cost_name ILIKE '%Claude%' OR cost_name ILIKE '%Copilot%' OR cost_name ILIKE 'SaaS%';
UPDATE public.cost_center_operational_costs SET category = 'other'
  WHERE cost_name ILIKE 'Laptop%' OR cost_name ILIKE '%Workstation%' OR cost_name ILIKE 'Other%';

-- Catch remaining legacy keys
UPDATE public.cost_center_operational_costs SET category = CASE category
  WHEN 'others' THEN 'other'
  WHEN 'per_seat' THEN 'other'
  WHEN 'ai_tools' THEN 'software'
  WHEN 'subscriptions' THEN 'software'
  ELSE category
END
WHERE category IN ('others', 'per_seat', 'ai_tools', 'subscriptions');

ALTER TABLE public.cost_center_operational_costs
  ADD CONSTRAINT cost_center_ops_category_chk CHECK (category IN (
    'office_rent','electricity','internet','software','cloud_hosting',
    'admin','hr','utilities','marketing','other'
  ));

NOTIFY pgrst, 'reload schema';
