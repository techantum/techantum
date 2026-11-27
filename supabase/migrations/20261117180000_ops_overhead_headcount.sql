-- Ops cost/hour = monthly_ops ÷ (resources × hours/person × utilization)
ALTER TABLE public.cost_center_settings
  ADD COLUMN IF NOT EXISTS ops_resource_count NUMERIC(8,2) NOT NULL DEFAULT 1;

ALTER TABLE public.cost_center_settings
  ADD COLUMN IF NOT EXISTS ops_utilization_pct NUMERIC(8,2) NOT NULL DEFAULT 80;

-- Seed resource count from payroll people with CTC (fallback 1)
UPDATE public.cost_center_settings s
SET ops_resource_count = GREATEST(1, COALESCE((
  SELECT COUNT(*)::numeric
  FROM public.finance_employees e
  WHERE e.annual_ctc IS NOT NULL AND e.annual_ctc > 0
    AND e.status = 'active'
), 1)),
overhead_formula = 'monthly_ops / (resources × hours_per_person × utilization)'
WHERE s.id = 1;

NOTIFY pgrst, 'reload schema';
