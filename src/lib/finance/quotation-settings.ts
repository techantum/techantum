import { writeFinanceAudit } from './audit';
import { q, type DbClient } from './db';
import { FinanceNotFoundError } from './errors';
import type { QuotationSettings } from './quotation-types';

const DEFAULTS: QuotationSettings = {
  id: 1,
  number_prefix: 'TS/QTN',
  number_pad: 4,
  default_validity_days: 30,
  default_currency: 'INR',
  default_tax_rate: '18',
  default_tax_treatment: 'auto',
  default_exclusions: [
    'Domain',
    'Hosting',
    'Paid APIs',
    'Payment Gateway Charges',
    'SMS / WhatsApp Charges',
    'App Store Fees',
    'Cloud Services',
    'Premium Plugins',
    'Third-party Subscriptions',
  ],
  default_payment_terms: [
    { milestone: 'Advance on Confirmation', payment_type: 'percentage', payment_value: 30 },
    { milestone: 'Development Milestone', payment_type: 'percentage', payment_value: 40 },
    { milestone: 'Before Handover', payment_type: 'percentage', payment_value: 30 },
  ],
  default_key_terms: [
    'Work starts after advance payment and required client inputs.',
    'Work outside approved scope will be treated as change request.',
    'Minor revisions within scope are included.',
    'Major changes may affect cost/timeline.',
    'Source code/IP handover after full payment where applicable.',
  ],
  footer_text: null,
  authorized_signatory: null,
  show_logo: true,
  show_seal: true,
  show_signature: true,
  logo_path: null,
  seal_path: null,
  signature_path: null,
};

function parseJson(value: unknown, fallback: unknown) {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
}

export async function getQuotationSettings(client?: DbClient): Promise<QuotationSettings> {
  try {
    const { rows } = await q<QuotationSettings>(client, 'SELECT * FROM finance_quotation_settings WHERE id = 1');
    if (!rows[0]) return DEFAULTS;
    return {
      ...rows[0],
      default_exclusions: parseJson(rows[0].default_exclusions, DEFAULTS.default_exclusions),
      default_payment_terms: parseJson(rows[0].default_payment_terms, DEFAULTS.default_payment_terms),
      default_key_terms: parseJson(rows[0].default_key_terms, DEFAULTS.default_key_terms),
    };
  } catch {
    return DEFAULTS;
  }
}

export async function updateQuotationSettings(
  patch: Record<string, unknown>,
  userId: string,
  meta?: { ip?: string | null; userAgent?: string | null }
) {
  const current = await getQuotationSettings();
  const allowed = [
    'number_prefix',
    'number_pad',
    'default_validity_days',
    'default_currency',
    'default_tax_rate',
    'default_tax_treatment',
    'default_exclusions',
    'default_payment_terms',
    'default_key_terms',
    'footer_text',
    'authorized_signatory',
    'show_logo',
    'show_seal',
    'show_signature',
    'logo_path',
    'seal_path',
    'signature_path',
  ] as const;

  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of allowed) {
    if (!(key in patch)) continue;
    let value = patch[key];
    if (['default_exclusions', 'default_payment_terms', 'default_key_terms'].includes(key)) {
      value = JSON.stringify(value ?? []);
      values.push(value);
      sets.push(`${key} = $${values.length}::jsonb`);
    } else {
      values.push(value);
      sets.push(`${key} = $${values.length}`);
    }
  }
  if (!sets.length) return current;
  values.push(userId);
  sets.push(`updated_by = $${values.length}`, 'updated_at = NOW()');
  await q(undefined, `UPDATE finance_quotation_settings SET ${sets.join(', ')} WHERE id = 1`, values);
  const next = await getQuotationSettings();
  await writeFinanceAudit(undefined, {
    userId,
    action: 'Quotation Settings Changed',
    entityType: 'finance_quotation_settings',
    entityId: null,
    previous: current,
    next,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
  return next;
}
