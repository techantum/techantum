-- Fix ambiguous "prefix" in finance_next_quotation_number (same class of bug as estimate codes).
CREATE OR REPLACE FUNCTION public.finance_next_quotation_number(
  p_prefix text DEFAULT 'TS/QTN',
  p_pad integer DEFAULT 4
)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_year TEXT := to_char(CURRENT_DATE, 'YYYY');
  v_prefix TEXT := COALESCE(NULLIF(BTRIM(p_prefix), ''), 'TS/QTN');
  v_pad INTEGER := GREATEST(COALESCE(p_pad, 4), 1);
  v_n INTEGER;
BEGIN
  INSERT INTO public.finance_quotation_sequences AS seq (prefix, year_key, last_value)
  VALUES (v_prefix, v_year, 1)
  ON CONFLICT (prefix, year_key) DO UPDATE
    SET last_value = seq.last_value + 1
  RETURNING seq.last_value INTO v_n;
  RETURN v_prefix || '/' || v_year || '/' || lpad(v_n::text, v_pad, '0');
END;
$$;

NOTIFY pgrst, 'reload schema';
