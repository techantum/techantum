-- Cost Center estimate workflow + Finance Quotations module.
-- Reuses ops_clients, project_management_projects, finance_employees, finance_settings.
-- Does not duplicate master data.

-- ---------------------------------------------------------------------------
-- Estimate numbering: EST/2026/001
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cost_center_next_estimate_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  y TEXT := to_char(CURRENT_DATE, 'YYYY');
  kind TEXT := 'EST/' || y;
  n INTEGER;
BEGIN
  INSERT INTO public.cost_center_sequences (kind, last_value)
  VALUES (kind, 1)
  ON CONFLICT (kind) DO UPDATE SET last_value = public.cost_center_sequences.last_value + 1
  RETURNING last_value INTO n;
  RETURN 'EST/' || y || '/' || lpad(n::text, 3, '0');
END;
$$;

-- Extra estimate fields + snapshot + status remap
ALTER TABLE public.cost_center_estimates
  ADD COLUMN IF NOT EXISTS business_objective TEXT,
  ADD COLUMN IF NOT EXISTS scope_of_work TEXT,
  ADD COLUMN IF NOT EXISTS estimated_timeline TEXT,
  ADD COLUMN IF NOT EXISTS calculation_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS created_by_name TEXT;

ALTER TABLE public.cost_center_estimates DROP CONSTRAINT IF EXISTS cost_center_estimate_status_chk;

UPDATE public.cost_center_estimates SET status = 'saved' WHERE status = 'estimated';
UPDATE public.cost_center_estimates SET status = 'used_in_quotation' WHERE status = 'converted';

ALTER TABLE public.cost_center_estimates
  ADD CONSTRAINT cost_center_estimate_status_chk
  CHECK (status IN ('draft', 'saved', 'used_in_quotation', 'approved', 'archived'));

-- ---------------------------------------------------------------------------
-- Quotation numbering: TS/QTN/2026/0001
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.finance_quotation_sequences (
  prefix TEXT NOT NULL,
  year_key TEXT NOT NULL,
  last_value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (prefix, year_key)
);

CREATE OR REPLACE FUNCTION public.finance_next_quotation_number(
  p_prefix TEXT DEFAULT 'TS/QTN',
  p_pad INTEGER DEFAULT 4
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  y TEXT := to_char(CURRENT_DATE, 'YYYY');
  prefix TEXT := COALESCE(NULLIF(BTRIM(p_prefix), ''), 'TS/QTN');
  pad INTEGER := GREATEST(COALESCE(p_pad, 4), 1);
  n INTEGER;
BEGIN
  INSERT INTO public.finance_quotation_sequences (prefix, year_key, last_value)
  VALUES (prefix, y, 1)
  ON CONFLICT (prefix, year_key) DO UPDATE
    SET last_value = public.finance_quotation_sequences.last_value + 1
  RETURNING last_value INTO n;
  RETURN prefix || '/' || y || '/' || lpad(n::text, pad, '0');
END;
$$;

-- Quotation settings (singleton)
CREATE TABLE IF NOT EXISTS public.finance_quotation_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  number_prefix TEXT NOT NULL DEFAULT 'TS/QTN',
  number_pad INTEGER NOT NULL DEFAULT 4,
  default_validity_days INTEGER NOT NULL DEFAULT 30,
  default_currency TEXT NOT NULL DEFAULT 'INR',
  default_tax_rate NUMERIC(8,2) NOT NULL DEFAULT 18,
  default_tax_treatment TEXT NOT NULL DEFAULT 'auto',
  default_exclusions JSONB NOT NULL DEFAULT '["Domain","Hosting","Paid APIs","Payment Gateway Charges","SMS / WhatsApp Charges","App Store Fees","Cloud Services","Premium Plugins","Third-party Subscriptions"]'::jsonb,
  default_payment_terms JSONB NOT NULL DEFAULT '[
    {"milestone":"Advance on Confirmation","payment_type":"percentage","payment_value":30},
    {"milestone":"Development Milestone","payment_type":"percentage","payment_value":40},
    {"milestone":"Before Handover","payment_type":"percentage","payment_value":30}
  ]'::jsonb,
  default_key_terms JSONB NOT NULL DEFAULT '[
    "Work starts after advance payment and required client inputs.",
    "Work outside approved scope will be treated as change request.",
    "Minor revisions within scope are included.",
    "Major changes may affect cost/timeline.",
    "Source code/IP handover after full payment where applicable."
  ]'::jsonb,
  footer_text TEXT,
  authorized_signatory TEXT,
  show_logo BOOLEAN NOT NULL DEFAULT TRUE,
  show_seal BOOLEAN NOT NULL DEFAULT TRUE,
  show_signature BOOLEAN NOT NULL DEFAULT TRUE,
  logo_path TEXT,
  seal_path TEXT,
  signature_path TEXT,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.finance_quotation_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Quotations
CREATE TABLE IF NOT EXISTS public.finance_quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number TEXT UNIQUE,
  quotation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE,
  estimate_id UUID REFERENCES public.cost_center_estimates(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.ops_clients(id),
  project_id UUID REFERENCES public.project_management_projects(id),
  currency TEXT NOT NULL DEFAULT 'INR',
  project_name_snapshot TEXT,
  project_type_snapshot TEXT,
  client_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  company_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_objective TEXT,
  requirement_summary TEXT,
  estimated_timeline TEXT,
  internal_cost_reference NUMERIC(14,2),
  proposed_client_price NUMERIC(14,2),
  commercial_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  taxable_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_treatment TEXT NOT NULL DEFAULT 'auto',
  tax_rate NUMERIC(8,2) NOT NULL DEFAULT 18,
  cgst NUMERIC(14,2) NOT NULL DEFAULT 0,
  sgst NUMERIC(14,2) NOT NULL DEFAULT 0,
  igst NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  exclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft',
  pdf_path TEXT,
  invoice_id UUID REFERENCES public.finance_invoices(id) ON DELETE SET NULL,
  notes TEXT,
  created_by UUID,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalized_by UUID,
  finalized_at TIMESTAMPTZ,
  CONSTRAINT finance_quotations_status_chk CHECK (status IN (
    'draft','finalized','sent','accepted','rejected','expired','converted_to_invoice'
  )),
  CONSTRAINT finance_quotations_tax_treatment_chk CHECK (tax_treatment IN (
    'auto','cgst_sgst','igst','none'
  ))
);

CREATE INDEX IF NOT EXISTS finance_quotations_status_idx ON public.finance_quotations (status);
CREATE INDEX IF NOT EXISTS finance_quotations_client_idx ON public.finance_quotations (client_id);
CREATE INDEX IF NOT EXISTS finance_quotations_estimate_idx ON public.finance_quotations (estimate_id);
CREATE INDEX IF NOT EXISTS finance_quotations_date_idx ON public.finance_quotations (quotation_date DESC);

CREATE TABLE IF NOT EXISTS public.finance_quotation_scope_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.finance_quotations(id) ON DELETE CASCADE,
  item_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS finance_quotation_scope_qid_idx
  ON public.finance_quotation_scope_items (quotation_id);

CREATE TABLE IF NOT EXISTS public.finance_quotation_commercial_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.finance_quotations(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(14,2) NOT NULL DEFAULT 1,
  rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS finance_quotation_commercial_qid_idx
  ON public.finance_quotation_commercial_items (quotation_id);

CREATE TABLE IF NOT EXISTS public.finance_quotation_payment_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.finance_quotations(id) ON DELETE CASCADE,
  milestone TEXT NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'percentage',
  payment_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_quotation_payment_type_chk CHECK (payment_type IN ('percentage','fixed'))
);

CREATE INDEX IF NOT EXISTS finance_quotation_payment_qid_idx
  ON public.finance_quotation_payment_terms (quotation_id);

CREATE TABLE IF NOT EXISTS public.finance_quotation_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.finance_quotations(id) ON DELETE CASCADE,
  phase TEXT NOT NULL,
  estimated_duration NUMERIC(10,2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'Days',
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS finance_quotation_timeline_qid_idx
  ON public.finance_quotation_timeline (quotation_id);

CREATE TABLE IF NOT EXISTS public.finance_quotation_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES public.finance_quotations(id) ON DELETE CASCADE,
  term_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS finance_quotation_terms_qid_idx
  ON public.finance_quotation_terms (quotation_id);

NOTIFY pgrst, 'reload schema';
