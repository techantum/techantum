-- Quantity for operational costs (seats, subscriptions, licenses, etc.)
ALTER TABLE public.cost_center_operational_costs
  ADD COLUMN IF NOT EXISTS qty NUMERIC(12,2) NOT NULL DEFAULT 1;

ALTER TABLE public.cost_center_operational_costs
  DROP CONSTRAINT IF EXISTS cost_center_ops_qty_chk;

ALTER TABLE public.cost_center_operational_costs
  ADD CONSTRAINT cost_center_ops_qty_chk CHECK (qty > 0);

NOTIFY pgrst, 'reload schema';
