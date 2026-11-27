import { markEstimateUsedInQuotation, getEstimate } from '@/lib/cost-center/estimates';
import { writeFinanceAudit } from './audit';
import { q, withFinanceTx, type DbClient } from './db';
import { FinanceConflictError, FinanceNotFoundError, FinanceValidationError } from './errors';
import { todayISO } from './fy';
import { resolveTaxSplit, taxOn, type TaxTreatment } from './gst';
import { createInvoice } from './invoices';
import { fromCents, toCents } from './money';
import { getQuotationSettings } from './quotation-settings';
import type {
  Quotation,
  QuotationCommercialItem,
  QuotationPaymentTerm,
  QuotationScopeItem,
  QuotationStatus,
  QuotationTerm,
  QuotationTimelineItem,
} from './quotation-types';
import { QUOTATION_STATUSES } from './quotation-types';
import { getFinanceSettings } from './settings';
import { saveFinanceBuffer } from './storage';
import { generateQuotationPdf } from './quotation-pdf';

function num(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function money(n: number) {
  return Math.round(n * 100) / 100;
}

function assertISODate(value: string, label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new FinanceValidationError(`${label} is invalid`);
  return value;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function parseScopeItems(raw: unknown): QuotationScopeItem[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item, index) => {
        if (typeof item === 'string') return { item_text: item.trim(), sort_order: (index + 1) * 10 };
        const row = (item || {}) as Record<string, unknown>;
        return {
          item_text: String(row.item_text || row.text || '').trim(),
          sort_order: Number(row.sort_order) || (index + 1) * 10,
        };
      })
      .filter((r) => r.item_text);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/\n+/)
      .map((line) => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean)
      .map((item_text, index) => ({ item_text, sort_order: (index + 1) * 10 }));
  }
  return [];
}

async function loadClient(clientId: string) {
  const { rows } = await q(
    undefined,
    `SELECT id, name, contact_person, contact_number, email, gstin, pan,
            address_line1, address_line2, city, district, state, pincode, country, state_code
     FROM ops_clients WHERE id = $1`,
    [clientId]
  );
  if (!rows[0]) throw new FinanceValidationError('Client not found');
  return rows[0] as Record<string, unknown>;
}

function clientSnapshot(client: Record<string, unknown>) {
  const address = [
    client.address_line1,
    client.address_line2,
    client.city,
    client.district,
    client.state,
    client.pincode,
    client.country,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(', ');
  return {
    company_name: client.name,
    contact_person: client.contact_person,
    phone: client.contact_number,
    email: client.email,
    address,
    gstin: client.gstin,
    pan: client.pan,
    state: client.state,
    state_code: client.state_code,
    city: client.city,
    country: client.country,
    pincode: client.pincode,
  };
}

async function companySnapshot() {
  const settings = await getFinanceSettings();
  return {
    company_name: settings.company_name,
    contact_person: settings.payslip_signatory_name || null,
    phone: settings.phone,
    email: settings.email,
    website: settings.website,
    address: settings.registered_address || settings.billing_address,
    gstin: settings.gstin,
    pan: settings.pan,
    state: settings.state,
    state_code: settings.state_code,
    logo_path: settings.logo_path,
    seal_path: settings.seal_path,
    signature_path: settings.signature_path,
  };
}

function calcCommercial(
  items: QuotationCommercialItem[],
  discount: number,
  taxTreatment: TaxTreatment,
  taxRate: number,
  supplierState?: string | null,
  clientState?: string | null
) {
  const subtotalCents = items.reduce((sum, item) => sum + toCents(item.amount), 0);
  const discCents = Math.max(0, toCents(discount));
  const taxableCents = Math.max(0, subtotalCents - discCents);
  const split = resolveTaxSplit(taxTreatment, supplierState || '', clientState || '');
  const tax = taxOn(taxableCents, taxRate, split);
  return {
    subtotal: fromCents(subtotalCents),
    discount: fromCents(discCents),
    taxable_amount: fromCents(taxableCents),
    cgst: fromCents(tax.cgst),
    sgst: fromCents(tax.sgst),
    igst: fromCents(tax.igst),
    tax_amount: fromCents(tax.tax),
    grand_total: fromCents(taxableCents + tax.tax),
    commercial_amount: fromCents(subtotalCents),
  };
}

function validatePaymentTerms(terms: QuotationPaymentTerm[]) {
  const pct = terms.filter((t) => String(t.payment_type) === 'percentage');
  if (!pct.length) return;
  const total = pct.reduce((sum, t) => sum + num(t.payment_value), 0);
  if (Math.abs(total - 100) > 0.01) {
    throw new FinanceValidationError('Percentage-based payment terms must total 100%');
  }
}

async function replaceChildren(
  client: DbClient,
  quotationId: string,
  data: {
    scope_items: QuotationScopeItem[];
    commercial_items: QuotationCommercialItem[];
    payment_terms: QuotationPaymentTerm[];
    timeline: QuotationTimelineItem[];
    key_terms: QuotationTerm[];
  }
) {
  await q(client, 'DELETE FROM finance_quotation_scope_items WHERE quotation_id = $1', [quotationId]);
  await q(client, 'DELETE FROM finance_quotation_commercial_items WHERE quotation_id = $1', [quotationId]);
  await q(client, 'DELETE FROM finance_quotation_payment_terms WHERE quotation_id = $1', [quotationId]);
  await q(client, 'DELETE FROM finance_quotation_timeline WHERE quotation_id = $1', [quotationId]);
  await q(client, 'DELETE FROM finance_quotation_terms WHERE quotation_id = $1', [quotationId]);

  for (const [index, item] of data.scope_items.entries()) {
    await q(
      client,
      `INSERT INTO finance_quotation_scope_items (quotation_id, item_text, sort_order) VALUES ($1,$2,$3)`,
      [quotationId, item.item_text, item.sort_order || (index + 1) * 10]
    );
  }
  for (const [index, item] of data.commercial_items.entries()) {
    await q(
      client,
      `INSERT INTO finance_quotation_commercial_items (quotation_id, description, quantity, rate, amount, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        quotationId,
        item.description,
        num(item.quantity, 1),
        num(item.rate),
        num(item.amount),
        item.sort_order || (index + 1) * 10,
      ]
    );
  }
  for (const [index, item] of data.payment_terms.entries()) {
    await q(
      client,
      `INSERT INTO finance_quotation_payment_terms (quotation_id, milestone, payment_type, payment_value, sort_order)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        quotationId,
        item.milestone,
        item.payment_type || 'percentage',
        num(item.payment_value),
        item.sort_order || (index + 1) * 10,
      ]
    );
  }
  for (const [index, item] of data.timeline.entries()) {
    await q(
      client,
      `INSERT INTO finance_quotation_timeline (quotation_id, phase, estimated_duration, unit, sort_order)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        quotationId,
        item.phase,
        num(item.estimated_duration),
        item.unit || 'Days',
        item.sort_order || (index + 1) * 10,
      ]
    );
  }
  for (const [index, item] of data.key_terms.entries()) {
    await q(
      client,
      `INSERT INTO finance_quotation_terms (quotation_id, term_text, sort_order) VALUES ($1,$2,$3)`,
      [quotationId, item.term_text, item.sort_order || (index + 1) * 10]
    );
  }
}

async function loadChildren(quotationId: string) {
  const [scope, commercial, payment, timeline, terms] = await Promise.all([
    q<QuotationScopeItem>(
      undefined,
      `SELECT * FROM finance_quotation_scope_items WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
      [quotationId]
    ),
    q<QuotationCommercialItem>(
      undefined,
      `SELECT * FROM finance_quotation_commercial_items WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
      [quotationId]
    ),
    q<QuotationPaymentTerm>(
      undefined,
      `SELECT * FROM finance_quotation_payment_terms WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
      [quotationId]
    ),
    q<QuotationTimelineItem>(
      undefined,
      `SELECT * FROM finance_quotation_timeline WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
      [quotationId]
    ),
    q<QuotationTerm>(
      undefined,
      `SELECT * FROM finance_quotation_terms WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
      [quotationId]
    ),
  ]);
  return {
    scope_items: scope.rows,
    commercial_items: commercial.rows,
    payment_terms: payment.rows,
    timeline: timeline.rows,
    key_terms: terms.rows,
  };
}

const QUOTE_SELECT = `
  SELECT q.*,
         c.name AS client_name,
         p.project_name,
         e.estimate_code,
         COALESCE(q.created_by_name, au.email) AS created_by_name
  FROM finance_quotations q
  LEFT JOIN ops_clients c ON c.id = q.client_id
  LEFT JOIN project_management_projects p ON p.id = q.project_id
  LEFT JOIN cost_center_estimates e ON e.id = q.estimate_id
  LEFT JOIN admin_users au ON au.user_id = q.created_by
`;

export async function listQuotations(params?: {
  q?: string;
  status?: string;
  clientId?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, Number(params?.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(params?.pageSize) || 25));
  const offset = (page - 1) * pageSize;
  const filters: string[] = [];
  const values: unknown[] = [];

  if (params?.q?.trim()) {
    values.push(`%${params.q.trim()}%`);
    filters.push(
      `(q.quotation_number ILIKE $${values.length} OR q.project_name_snapshot ILIKE $${values.length} OR c.name ILIKE $${values.length} OR e.estimate_code ILIKE $${values.length})`
    );
  }
  if (params?.status) {
    values.push(params.status);
    filters.push(`q.status = $${values.length}`);
  }
  if (params?.clientId) {
    values.push(params.clientId);
    filters.push(`q.client_id = $${values.length}`);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const count = await q<{ count: string }>(
    undefined,
    `SELECT COUNT(*)::text AS count
     FROM finance_quotations q
     LEFT JOIN ops_clients c ON c.id = q.client_id
     LEFT JOIN cost_center_estimates e ON e.id = q.estimate_id
     ${where}`,
    values
  );
  values.push(pageSize, offset);
  const { rows } = await q(
    undefined,
    `${QUOTE_SELECT}
     ${where}
     ORDER BY q.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return { rows, total: Number(count.rows[0]?.count || 0), page, pageSize };
}

export async function getQuotation(id: string): Promise<Quotation> {
  const { rows } = await q<Quotation>(undefined, `${QUOTE_SELECT} WHERE q.id = $1`, [id]);
  if (!rows[0]) throw new FinanceNotFoundError('Quotation not found');
  const children = await loadChildren(id);
  return { ...rows[0], ...children };
}

function parseBody(body: Record<string, unknown>, defaults?: Awaited<ReturnType<typeof getQuotationSettings>>) {
  const quotationDate = assertISODate(String(body.quotation_date || todayISO()), 'Quotation date');
  const validUntil = body.valid_until
    ? assertISODate(String(body.valid_until), 'Valid until')
    : (() => {
        const days = defaults?.default_validity_days || 30;
        const d = new Date(`${quotationDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().slice(0, 10);
      })();
  if (validUntil < quotationDate) {
    throw new FinanceValidationError('Valid Until must not be before Quotation Date');
  }
  if (!body.client_id) throw new FinanceValidationError('Client is required');

  const commercial_items = asArray<Record<string, unknown>>(body.commercial_items)
    .map((row, index) => {
      const quantity = num(row.quantity, 1);
      const rate = num(row.rate);
      const amount = row.amount != null && row.amount !== '' ? num(row.amount) : money(quantity * rate);
      return {
        description: String(row.description || '').trim(),
        quantity,
        rate,
        amount,
        sort_order: Number(row.sort_order) || (index + 1) * 10,
      };
    })
    .filter((r) => r.description);

  if (!commercial_items.length) {
    const amount = num(body.commercial_amount || body.grand_total || body.proposed_client_price);
    if (amount > 0) {
      commercial_items.push({
        description: String(body.project_name_snapshot || body.project_name || 'Project Development'),
        quantity: 1,
        rate: amount,
        amount,
        sort_order: 10,
      });
    }
  }
  if (!commercial_items.length) throw new FinanceValidationError('Commercial amount / description is required');

  const payment_terms = asArray<Record<string, unknown>>(body.payment_terms)
    .map((row, index) => ({
      milestone: String(row.milestone || '').trim(),
      payment_type: String(row.payment_type || 'percentage'),
      payment_value: num(row.payment_value),
      sort_order: Number(row.sort_order) || (index + 1) * 10,
    }))
    .filter((r) => r.milestone);
  validatePaymentTerms(payment_terms);

  const scopeHtml = body.scope_html != null ? String(body.scope_html) : null;
  const scope_items = parseScopeItems(
    Array.isArray(body.scope_items) && body.scope_items.length
      ? body.scope_items
      : scopeHtml
        ? htmlToScopeItems(scopeHtml)
        : body.scope_of_work
  );
  const timeline = asArray<Record<string, unknown>>(body.timeline)
    .map((row, index) => ({
      phase: String(row.phase || '').trim(),
      estimated_duration: num(row.estimated_duration),
      unit: String(row.unit || 'Days'),
      sort_order: Number(row.sort_order) || (index + 1) * 10,
    }))
    .filter((r) => r.phase);
  const key_terms = asArray<unknown>(body.key_terms)
    .map((row, index) => {
      if (typeof row === 'string') return { term_text: row.trim(), sort_order: (index + 1) * 10 };
      const r = (row || {}) as Record<string, unknown>;
      return { term_text: String(r.term_text || '').trim(), sort_order: Number(r.sort_order) || (index + 1) * 10 };
    })
    .filter((r) => r.term_text);

  let exclusions = body.exclusions;
  if (typeof exclusions === 'string') {
    exclusions = exclusions
      .split(/\n+/)
      .map((l) => l.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);
  }
  if (!Array.isArray(exclusions)) exclusions = [];

  return {
    quotation_date: quotationDate,
    valid_until: validUntil,
    estimate_id: body.estimate_id ? String(body.estimate_id) : null,
    client_id: String(body.client_id),
    project_id: body.project_id ? String(body.project_id) : null,
    currency: String(body.currency || defaults?.default_currency || 'INR'),
    project_name_snapshot: String(body.project_name_snapshot || body.project_name || '').trim() || null,
    project_type_snapshot: body.project_type_snapshot ? String(body.project_type_snapshot) : null,
    business_objective: body.business_objective ? String(body.business_objective) : null,
    requirement_summary: body.requirement_summary ? String(body.requirement_summary) : null,
    estimated_timeline: body.estimated_timeline ? String(body.estimated_timeline) : null,
    tax_treatment: String(body.tax_treatment || defaults?.default_tax_treatment || 'auto') as TaxTreatment,
    tax_rate: num(body.tax_rate, num(defaults?.default_tax_rate, 18)),
    discount: num(body.discount),
    exclusions,
    notes: body.notes ? String(body.notes) : null,
    scope_html: scopeHtml,
    scope_items,
    commercial_items,
    payment_terms,
    timeline,
    key_terms,
  };
}

function htmlToScopeItems(html: string): QuotationScopeItem[] {
  const text = String(html || '')
    .replace(/<\/(p|div|li|h[1-6]|br\s*\/?)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
  return parseScopeItems(text);
}

export async function prefillFromEstimate(estimateId: string) {
  const estimate = await getEstimate(estimateId);
  if (estimate.status === 'archived' || estimate.status === 'draft') {
    throw new FinanceValidationError('Only saved (non-archived) estimates can be used');
  }
  const qSettings = await getQuotationSettings();
  const company = await companySnapshot();
  let clientSnap: Record<string, unknown> = {};
  if (estimate.client_id) {
    clientSnap = clientSnapshot(await loadClient(estimate.client_id));
  }
  const proposed = num(estimate.proposed_client_price);
  const scopeSource = estimate.scope_of_work || estimate.scope_summary || '';
  const scopeHtml = /<[^>]+>/.test(String(scopeSource))
    ? String(scopeSource)
    : String(scopeSource)
        .split(/\n+/)
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean)
        .map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
        .join('');
  const scopeItems = parseScopeItems(scopeSource);
  return {
    estimate_id: estimate.id,
    estimate_code: estimate.estimate_code,
    client_id: estimate.client_id,
    project_id: estimate.project_id,
    project_name_snapshot: estimate.estimate_name || estimate.project_name,
    project_type_snapshot: estimate.project_type,
    business_objective: estimate.business_objective,
    requirement_summary: estimate.scope_summary,
    scope_html: scopeHtml || null,
    estimated_timeline: estimate.estimated_timeline
      ? `${String(estimate.estimated_timeline).replace(/[^\d]/g, '') || estimate.estimated_timeline} weeks`
      : null,
    internal_cost_reference: num(estimate.total_internal_cost),
    proposed_client_price: proposed || null,
    commercial_amount: proposed || null,
    currency: qSettings.default_currency,
    tax_rate: qSettings.default_tax_rate,
    tax_treatment: qSettings.default_tax_treatment,
    client_snapshot: clientSnap,
    company_snapshot: company,
    scope_items: scopeItems.length
      ? scopeItems
      : estimate.scope_summary
        ? [{ item_text: String(estimate.scope_summary), sort_order: 10 }]
        : [],
    commercial_items: proposed
      ? [
          {
            description: `${estimate.project_type || 'Project'} Development`,
            quantity: 1,
            rate: proposed,
            amount: proposed,
            sort_order: 10,
          },
        ]
      : [],
    payment_terms: asArray(qSettings.default_payment_terms),
    key_terms: asArray(qSettings.default_key_terms).map((t, i) =>
      typeof t === 'string' ? { term_text: t, sort_order: (i + 1) * 10 } : t
    ),
    exclusions: asArray(qSettings.default_exclusions),
    timeline: [],
    // Internal fields for UI only — never rendered on client PDF
    _internal: {
      total_internal_cost: estimate.total_internal_cost,
      resource_cost: estimate.resource_cost,
      project_operational_cost: estimate.project_operational_cost,
      profit_margin_pct: estimate.profit_margin_pct,
    },
  };
}

export async function createQuotation(body: Record<string, unknown>, userId: string, userName?: string | null) {
  const defaults = await getQuotationSettings();
  const input = parseBody(body, defaults);
  const client = await loadClient(input.client_id);
  const snapClient = body.client_snapshot
    ? (body.client_snapshot as Record<string, unknown>)
    : clientSnapshot(client);
  const snapCompany = body.company_snapshot
    ? (body.company_snapshot as Record<string, unknown>)
    : await companySnapshot();
  const finance = await getFinanceSettings();
  const totals = calcCommercial(
    input.commercial_items,
    input.discount,
    input.tax_treatment,
    input.tax_rate,
    finance.state_code,
    String(snapClient.state_code || '')
  );

  let internalRef: number | null = null;
  let proposed: number | null = null;
  if (input.estimate_id) {
    const estimate = await getEstimate(input.estimate_id);
    internalRef = num(estimate.total_internal_cost);
    proposed = num(estimate.proposed_client_price) || null;
  } else if (body.internal_cost_reference != null) {
    internalRef = num(body.internal_cost_reference);
  }
  if (body.proposed_client_price != null) proposed = num(body.proposed_client_price);

  const quotationId = await withFinanceTx(async (db) => {
    const { rows } = await q<Quotation>(
      db,
      `INSERT INTO finance_quotations (
        quotation_date, valid_until, estimate_id, client_id, project_id, currency,
        project_name_snapshot, project_type_snapshot, client_snapshot, company_snapshot,
        business_objective, requirement_summary, scope_html, estimated_timeline,
        internal_cost_reference, proposed_client_price, commercial_amount,
        subtotal, discount, taxable_amount, tax_treatment, tax_rate, cgst, sgst, igst, tax_amount, grand_total,
        exclusions, status, notes, created_by, created_by_name, updated_by
      ) VALUES (
        $1,$2,$3,$4,$5,$6,
        $7,$8,$9::jsonb,$10::jsonb,
        $11,$12,$13,$14,
        $15,$16,$17,
        $18,$19,$20,$21,$22,$23,$24,$25,$26,$27,
        $28::jsonb,'draft',$29,$30,$31,$30
      ) RETURNING *`,
      [
        input.quotation_date,
        input.valid_until,
        input.estimate_id,
        input.client_id,
        input.project_id,
        input.currency,
        input.project_name_snapshot,
        input.project_type_snapshot,
        JSON.stringify(snapClient),
        JSON.stringify(snapCompany),
        input.business_objective,
        input.requirement_summary,
        input.scope_html,
        input.estimated_timeline,
        internalRef,
        proposed,
        totals.commercial_amount,
        totals.subtotal,
        totals.discount,
        totals.taxable_amount,
        input.tax_treatment,
        input.tax_rate,
        totals.cgst,
        totals.sgst,
        totals.igst,
        totals.tax_amount,
        totals.grand_total,
        JSON.stringify(input.exclusions),
        input.notes,
        userId,
        userName || null,
      ]
    );

    await replaceChildren(db, rows[0].id, input);
    await writeFinanceAudit(db, {
      userId,
      action: 'Quotation Created',
      entityType: 'quotation',
      entityId: rows[0].id,
      next: { id: rows[0].id, estimate_id: input.estimate_id },
    });
    if (input.estimate_id) {
      await writeFinanceAudit(db, {
        userId,
        action: 'Estimate Selected',
        entityType: 'quotation',
        entityId: rows[0].id,
        next: { estimate_id: input.estimate_id },
      });
    }
    return rows[0].id;
  });

  // Load after commit — getQuotation uses a separate pool connection.
  return getQuotation(quotationId);
}

export async function updateDraftQuotation(id: string, body: Record<string, unknown>, userId: string) {
  const existing = await getQuotation(id);
  if (['converted_to_invoice', 'rejected', 'expired'].includes(String(existing.status))) {
    throw new FinanceConflictError(`Quotations with status ${existing.status} cannot be edited`);
  }
  const defaults = await getQuotationSettings();
  const input = parseBody({ ...existing, ...body, client_id: body.client_id || existing.client_id }, defaults);
  const client = await loadClient(input.client_id);
  const snapClient = body.client_snapshot
    ? (body.client_snapshot as Record<string, unknown>)
    : clientSnapshot(client);
  const snapCompany = body.company_snapshot
    ? (body.company_snapshot as Record<string, unknown>)
    : ((existing.company_snapshot as Record<string, unknown>) || (await companySnapshot()));
  const finance = await getFinanceSettings();
  const totals = calcCommercial(
    input.commercial_items,
    input.discount,
    input.tax_treatment,
    input.tax_rate,
    finance.state_code,
    String(snapClient.state_code || '')
  );

  await withFinanceTx(async (db) => {
    await q(
      db,
      `UPDATE finance_quotations SET
        quotation_date=$1, valid_until=$2, estimate_id=$3, client_id=$4, project_id=$5, currency=$6,
        project_name_snapshot=$7, project_type_snapshot=$8, client_snapshot=$9::jsonb, company_snapshot=$10::jsonb,
        business_objective=$11, requirement_summary=$12, scope_html=$13, estimated_timeline=$14,
        commercial_amount=$15, subtotal=$16, discount=$17, taxable_amount=$18,
        tax_treatment=$19, tax_rate=$20, cgst=$21, sgst=$22, igst=$23, tax_amount=$24, grand_total=$25,
        exclusions=$26::jsonb, notes=$27, updated_by=$28, updated_at=NOW()
       WHERE id=$29`,
      [
        input.quotation_date,
        input.valid_until,
        input.estimate_id,
        input.client_id,
        input.project_id,
        input.currency,
        input.project_name_snapshot,
        input.project_type_snapshot,
        JSON.stringify(snapClient),
        JSON.stringify(snapCompany),
        input.business_objective,
        input.requirement_summary,
        input.scope_html,
        input.estimated_timeline,
        totals.commercial_amount,
        totals.subtotal,
        totals.discount,
        totals.taxable_amount,
        input.tax_treatment,
        input.tax_rate,
        totals.cgst,
        totals.sgst,
        totals.igst,
        totals.tax_amount,
        totals.grand_total,
        JSON.stringify(input.exclusions),
        input.notes,
        userId,
        id,
      ]
    );
    await replaceChildren(db, id, input);
    await writeFinanceAudit(db, {
      userId,
      action: 'Quotation Updated',
      entityType: 'quotation',
      entityId: id,
      previous: { status: existing.status },
      next: { status: existing.status, grand_total: totals.grand_total },
    });
  });

  // Regenerate PDF after edits once a number has been assigned.
  if (existing.status !== 'draft' || existing.quotation_number || existing.pdf_path) {
    try {
      await persistQuotationPdf(id);
    } catch {
      /* save still succeeds if PDF regen fails */
    }
  }
  return getQuotation(id);
}

export async function persistQuotationPdf(id: string) {
  const detail = await getQuotation(id);
  const settings = await getFinanceSettings();
  const qSettings = await getQuotationSettings();
  const buffer = await generateQuotationPdf(detail, settings, qSettings);
  const filename = `${String(detail.quotation_number || detail.id).replace(/\//g, '-')}.pdf`;
  const stored = await saveFinanceBuffer(buffer, 'quotations', filename, 'application/pdf');
  await q(undefined, `UPDATE finance_quotations SET pdf_path=$2 WHERE id=$1`, [id, stored.storage_path]);
  return { ...detail, pdf_path: stored.storage_path };
}

export async function finalizeQuotation(id: string, userId: string) {
  const existing = await getQuotation(id);
  if (existing.status !== 'draft') throw new FinanceConflictError('Only draft quotations can be finalized');
  if (!existing.client_id) throw new FinanceValidationError('Client is required');
  if (!existing.commercial_items?.length) throw new FinanceValidationError('Commercial proposal is required');

  const qSettings = await getQuotationSettings();
  let quotationNumber = '';
  await withFinanceTx(async (db) => {
    quotationNumber = (
      await q<{ code: string }>(
        db,
        `SELECT finance_next_quotation_number($1, $2) AS code`,
        [qSettings.number_prefix || 'TS/QTN', qSettings.number_pad || 4]
      )
    ).rows[0].code;

    const company = await companySnapshot();
    await q(
      db,
      `UPDATE finance_quotations SET
         quotation_number=$2, status='finalized', company_snapshot=$3::jsonb,
         finalized_by=$4, finalized_at=NOW(), updated_by=$4, updated_at=NOW()
       WHERE id=$1`,
      [id, quotationNumber, JSON.stringify(company), userId]
    );

    await writeFinanceAudit(db, {
      userId,
      action: 'Quotation Finalized',
      entityType: 'quotation',
      entityId: id,
      next: { quotation_number: quotationNumber },
    });
  });

  if (existing.estimate_id) {
    await markEstimateUsedInQuotation(existing.estimate_id, userId, quotationNumber);
  }
  await persistQuotationPdf(id);
  return getQuotation(id);
}

export async function setQuotationStatus(id: string, status: QuotationStatus, userId: string) {
  if (!QUOTATION_STATUSES.includes(status)) throw new FinanceValidationError('Invalid status');
  const existing = await getQuotation(id);
  if (existing.status === 'draft' && status !== 'finalized') {
    throw new FinanceConflictError('Finalize the quotation before changing status');
  }
  if (status === 'finalized') return finalizeQuotation(id, userId);

  const allowedFrom: Record<string, string[]> = {
    finalized: ['sent', 'accepted', 'rejected', 'expired'],
    sent: ['accepted', 'rejected', 'expired'],
    accepted: ['converted_to_invoice', 'expired'],
    rejected: [],
    expired: [],
    converted_to_invoice: [],
  };
  const ok = allowedFrom[existing.status] || [];
  if (!ok.includes(status) && status !== existing.status) {
    throw new FinanceConflictError(`Cannot change status from ${existing.status} to ${status}`);
  }

  await q(
    undefined,
    `UPDATE finance_quotations SET status=$2, updated_by=$3, updated_at=NOW() WHERE id=$1`,
    [id, status, userId]
  );
  await writeFinanceAudit(undefined, {
    userId,
    action: 'Quotation Status Changed',
    entityType: 'quotation',
    entityId: id,
    previous: { status: existing.status },
    next: { status },
  });
  return getQuotation(id);
}

export async function duplicateQuotation(id: string, userId: string, userName?: string | null) {
  const src = await getQuotation(id);
  const created = await createQuotation(
    {
      quotation_date: todayISO(),
      valid_until: null,
      estimate_id: src.estimate_id,
      client_id: src.client_id,
      project_id: src.project_id,
      currency: src.currency,
      project_name_snapshot: src.project_name_snapshot,
      project_type_snapshot: src.project_type_snapshot,
      business_objective: src.business_objective,
      requirement_summary: src.requirement_summary,
      scope_html: src.scope_html,
      estimated_timeline: src.estimated_timeline,
      tax_treatment: src.tax_treatment,
      tax_rate: src.tax_rate,
      discount: src.discount,
      exclusions: src.exclusions,
      notes: src.notes,
      client_snapshot: src.client_snapshot,
      company_snapshot: src.company_snapshot,
      proposed_client_price: src.proposed_client_price,
      internal_cost_reference: src.internal_cost_reference,
      scope_items: src.scope_items,
      commercial_items: src.commercial_items,
      payment_terms: src.payment_terms,
      timeline: src.timeline,
      key_terms: src.key_terms,
    },
    userId,
    userName
  );
  await writeFinanceAudit(undefined, {
    userId,
    action: 'Quotation Duplicated',
    entityType: 'quotation',
    entityId: created.id,
    previous: { source_id: id },
    next: { id: created.id },
  });
  return created;
}

export async function convertQuotationToInvoice(id: string, userId: string) {
  const quote = await getQuotation(id);
  if (!['finalized', 'sent', 'accepted'].includes(String(quote.status))) {
    throw new FinanceConflictError('Only finalized, sent, or accepted quotations can convert to invoice');
  }
  if (quote.invoice_id) throw new FinanceConflictError('Quotation already converted to an invoice');
  if (!quote.client_id) throw new FinanceValidationError('Client is required');

  // finance_invoices.project_id references ops_projects; quotation project_id is PM — use snapshot text only.
  const invoice = await createInvoice(
    {
      invoice_date: todayISO(),
      client_id: quote.client_id,
      project_id: null,
      project_kind: quote.project_name_snapshot,
      currency: quote.currency,
      tax_treatment: quote.tax_treatment === 'auto' ? 'auto' : quote.tax_treatment,
      notes: `Converted from quotation ${quote.quotation_number || quote.id}`,
      terms: (quote.payment_terms || [])
        .map((t) => `${t.milestone}: ${t.payment_value}${t.payment_type === 'percentage' ? '%' : ''}`)
        .join('\n'),
      items: (quote.commercial_items || []).map((item) => ({
        description: item.description,
        quantity: item.quantity || 1,
        rate: num(item.rate) || num(item.amount),
        discount_percentage: 0,
        gst_rate: quote.tax_rate,
      })),
    },
    userId
  );

  const invoiceId = String((invoice as { id: string }).id);
  await q(
    undefined,
    `UPDATE finance_quotations SET status='converted_to_invoice', invoice_id=$2, updated_by=$3, updated_at=NOW() WHERE id=$1`,
    [id, invoiceId, userId]
  );
  await writeFinanceAudit(undefined, {
    userId,
    action: 'Quotation Converted to Invoice',
    entityType: 'quotation',
    entityId: id,
    next: { invoice_id: invoiceId },
  });
  return { quotation: await getQuotation(id), invoice };
}

export function quotationPdfFilename(quote: Quotation) {
  const number = String(quote.quotation_number || quote.id).replace(/\//g, '-');
  const client = String(
    (quote.client_snapshot as { company_name?: string })?.company_name || quote.client_name || 'client'
  )
    .replace(/[^\w\-]+/g, '_')
    .slice(0, 40);
  return `${number}_${client}.pdf`;
}
