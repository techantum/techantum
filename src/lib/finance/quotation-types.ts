export const QUOTATION_STATUSES = [
  'draft',
  'finalized',
  'sent',
  'accepted',
  'rejected',
  'expired',
  'converted_to_invoice',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const QUOTATION_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  finalized: 'Finalized',
  sent: 'Sent',
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
  converted_to_invoice: 'Converted to Invoice',
};

export type QuotationScopeItem = {
  id?: string;
  item_text: string;
  sort_order?: number;
};

export type QuotationCommercialItem = {
  id?: string;
  description: string;
  quantity?: number | string;
  rate?: number | string;
  amount: number | string;
  sort_order?: number;
};

export type QuotationPaymentTerm = {
  id?: string;
  milestone: string;
  payment_type: 'percentage' | 'fixed' | string;
  payment_value: number | string;
  sort_order?: number;
};

export type QuotationTimelineItem = {
  id?: string;
  phase: string;
  estimated_duration: number | string;
  unit?: string;
  sort_order?: number;
};

export type QuotationTerm = {
  id?: string;
  term_text: string;
  sort_order?: number;
};

export type QuotationSettings = {
  id: number;
  number_prefix: string;
  number_pad: number;
  default_validity_days: number;
  default_currency: string;
  default_tax_rate: string;
  default_tax_treatment: string;
  default_exclusions: unknown;
  default_payment_terms: unknown;
  default_key_terms: unknown;
  footer_text: string | null;
  authorized_signatory: string | null;
  show_logo: boolean;
  show_seal: boolean;
  show_signature: boolean;
  logo_path: string | null;
  seal_path: string | null;
  signature_path: string | null;
  updated_at?: string;
};

export type Quotation = {
  id: string;
  quotation_number: string | null;
  quotation_date: string;
  valid_until: string | null;
  estimate_id: string | null;
  estimate_code?: string | null;
  client_id: string | null;
  client_name?: string | null;
  project_id: string | null;
  project_name?: string | null;
  currency: string;
  project_name_snapshot: string | null;
  project_type_snapshot: string | null;
  client_snapshot: Record<string, unknown>;
  company_snapshot: Record<string, unknown>;
  business_objective: string | null;
  requirement_summary: string | null;
  scope_html?: string | null;
  estimated_timeline: string | null;
  internal_cost_reference: string | null;
  proposed_client_price: string | null;
  commercial_amount: string;
  subtotal: string;
  discount: string;
  taxable_amount: string;
  tax_treatment: string;
  tax_rate: string;
  cgst: string;
  sgst: string;
  igst: string;
  tax_amount: string;
  grand_total: string;
  exclusions: unknown;
  status: QuotationStatus | string;
  pdf_path: string | null;
  invoice_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at?: string;
  updated_at?: string;
  finalized_by?: string | null;
  finalized_at?: string | null;
  scope_items?: QuotationScopeItem[];
  commercial_items?: QuotationCommercialItem[];
  payment_terms?: QuotationPaymentTerm[];
  timeline?: QuotationTimelineItem[];
  key_terms?: QuotationTerm[];
};
