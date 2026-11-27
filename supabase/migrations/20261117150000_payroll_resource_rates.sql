-- Resource rates driven by HR payroll (finance_employees.annual_ctc).
-- Enable/disable controls who appears in Cost Calculator estimation.

CREATE TABLE IF NOT EXISTS public.cost_center_resource_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL UNIQUE REFERENCES public.finance_employees(id) ON DELETE CASCADE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  hourly_override NUMERIC(14,2),
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID
);

CREATE INDEX IF NOT EXISTS cost_center_resource_rates_active_idx
  ON public.cost_center_resource_rates (active);

-- Seed one row per existing payroll employee (enabled by default when CTC is present).
INSERT INTO public.cost_center_resource_rates (employee_id, active, sort_order)
SELECT e.id, TRUE, 100
FROM public.finance_employees e
WHERE NOT EXISTS (
  SELECT 1 FROM public.cost_center_resource_rates r WHERE r.employee_id = e.id
)
ON CONFLICT (employee_id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
