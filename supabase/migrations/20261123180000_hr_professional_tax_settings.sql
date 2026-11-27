ALTER TABLE public.hr_payroll_settings
  ADD COLUMN IF NOT EXISTS professional_tax_mode TEXT NOT NULL DEFAULT 'telangana_slabs',
  ADD COLUMN IF NOT EXISTS professional_tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 200;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'hr_payroll_settings_professional_tax_mode_chk'
  ) THEN
    ALTER TABLE public.hr_payroll_settings
      ADD CONSTRAINT hr_payroll_settings_professional_tax_mode_chk
      CHECK (professional_tax_mode IN ('telangana_slabs', 'fixed', 'none'));
  END IF;
END $$;
