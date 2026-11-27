-- Fix ambiguous kind reference in estimate numbering + quotation rich scope.

CREATE OR REPLACE FUNCTION public.cost_center_next_estimate_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  y TEXT := to_char(CURRENT_DATE, 'YYYY');
  seq_kind TEXT := 'EST/' || y;
  n INTEGER;
BEGIN
  INSERT INTO public.cost_center_sequences AS s (kind, last_value)
  VALUES (seq_kind, 1)
  ON CONFLICT (kind) DO UPDATE SET last_value = s.last_value + 1
  RETURNING last_value INTO n;
  RETURN 'EST/' || y || '/' || lpad(n::text, 3, '0');
END;
$$;

ALTER TABLE public.finance_quotations
  ADD COLUMN IF NOT EXISTS scope_html TEXT;

-- Ensure default role rates exist for Cost Calculator.
INSERT INTO public.cost_center_role_rates (role_key, role_label, hourly_cost, sort_order) VALUES
  ('project_lead', 'Project Lead', 1500, 10),
  ('sr_developer', 'Sr Developer', 1200, 20),
  ('developer', 'Developer', 900, 30),
  ('jr_developer', 'Jr Developer', 600, 40),
  ('qa', 'QA', 700, 50),
  ('ui_ux', 'UI/UX', 800, 60),
  ('devops', 'DevOps', 1000, 70),
  ('account_manager', 'Account Manager', 1100, 80),
  ('other', 'Other', 750, 90)
ON CONFLICT (role_key) DO UPDATE SET active = TRUE;

NOTIFY pgrst, 'reload schema';
