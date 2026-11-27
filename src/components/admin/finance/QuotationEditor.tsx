'use client';

import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AdminButton from '@/components/admin/AdminButton';
import AdminField, { adminInputClass, adminSelectClass, adminTextareaClass } from '@/components/admin/AdminField';
import AdminFormGrid from '@/components/admin/AdminFormGrid';
import AdminSection from '@/components/admin/AdminSection';
import AdminAlert from '@/components/admin/AdminAlert';
import RichTextEditor from '@/components/admin/RichTextEditor';
import { money, StatusBadge } from '@/components/admin/finance/FinanceUi';
import Icon from '@/components/ui/AppIcon';
import { BILLING_CURRENCIES, GST_RATES, resolveTaxSplit, taxOn, type TaxTreatment } from '@/lib/finance/gst';
import { todayISO } from '@/lib/finance/fy';
import { fromCents, toCents } from '@/lib/finance/money';
import { useMasterItems } from '@/components/admin/useMasterItems';
import type {
  QuotationCommercialItem,
  QuotationPaymentTerm,
  QuotationScopeItem,
  QuotationTerm,
  QuotationTimelineItem,
} from '@/lib/finance/quotation-types';

type EstimateRow = {
  id: string;
  estimate_code?: string;
  client_name?: string;
  project_name?: string;
  proposed_client_price?: string | number;
};

function shift<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const next = [...list];
  const j = index + dir;
  if (j < 0 || j >= next.length) return list;
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

function num(value: string | number | undefined, fallback = 0) {
  if (value == null || value === '') return fallback;
  const n = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

const emptyCommercial = (): QuotationCommercialItem => ({
  description: '',
  quantity: '1',
  rate: '0',
  amount: '0',
});

export default function QuotationEditor({
  quotationId,
  initialEstimateId,
}: {
  quotationId?: string;
  initialEstimateId?: string;
}) {
  const router = useRouter();
  const [clients, setClients] = useState<Record<string, unknown>[]>([]);
  const [projects, setProjects] = useState<Record<string, unknown>[]>([]);
  const [estimates, setEstimates] = useState<EstimateRow[]>([]);
  const [estimatePick, setEstimatePick] = useState(initialEstimateId || '');
  const [estimateCode, setEstimateCode] = useState('');
  const [estimateNote, setEstimateNote] = useState('');
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('draft');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [financeSettings, setFinanceSettings] = useState<Record<string, unknown> | null>(null);

  const [form, setForm] = useState({
    quotation_date: todayISO(),
    valid_until: '',
    currency: 'INR',
    client_id: '',
    project_id: '',
    project_name_snapshot: '',
    business_objective: '',
    requirement_summary: '',
    estimated_timeline: '',
    tax_treatment: 'auto',
    tax_rate: '18',
    discount: '0',
    estimate_id: '',
  });
  const [scopeHtml, setScopeHtml] = useState('');
  const [commercialItems, setCommercialItems] = useState<QuotationCommercialItem[]>([emptyCommercial()]);
  const [exclusions, setExclusions] = useState<string[]>(['']);
  const [paymentTerms, setPaymentTerms] = useState<QuotationPaymentTerm[]>([
    { milestone: '', payment_type: 'percentage', payment_value: '0' },
  ]);
  const [timeline, setTimeline] = useState<QuotationTimelineItem[]>([{ phase: '', estimated_duration: '', unit: 'Days' }]);
  const [keyTerms, setKeyTerms] = useState<QuotationTerm[]>([{ term_text: '' }]);

  const taxTreatments = useMasterItems('tax_treatment', [
    { value: 'auto', label: 'Auto (CGST+SGST if same state, else IGST)' },
    { value: 'cgst_sgst', label: 'Force CGST + SGST' },
    { value: 'igst', label: 'Force IGST' },
    { value: 'none', label: 'No GST' },
  ]);

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/finance/clients').then((r) => r.json()),
      fetch('/api/admin/cost-center/lookups').then((r) => r.json()),
      fetch('/api/admin/finance/settings').then((r) => r.json()),
      fetch('/api/admin/cost-center/estimates?forQuotation=1&pageSize=100').then((r) => r.json()),
      fetch('/api/admin/finance/quotation-settings').then((r) => r.json()),
    ]).then(([c, lookups, st, est, qs]) => {
      setClients(Array.isArray(c) ? c : []);
      setProjects(Array.isArray(lookups?.projects) ? lookups.projects : []);
      setFinanceSettings(st);
      setEstimates(Array.isArray(est?.rows) ? est.rows : []);
      if (!quotationId && qs && !qs.error) {
        const validity = Number(qs.default_validity_days) || 30;
        const d = new Date(`${todayISO()}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + validity);
        setForm((f) => ({
          ...f,
          currency: String(qs.default_currency || 'INR'),
          tax_rate: String(qs.default_tax_rate || '18'),
          tax_treatment: String(qs.default_tax_treatment || 'auto'),
          valid_until: d.toISOString().slice(0, 10),
        }));
        const ex = Array.isArray(qs.default_exclusions) ? qs.default_exclusions.map(String) : [];
        if (ex.length) setExclusions(ex);
        const pt = Array.isArray(qs.default_payment_terms) ? qs.default_payment_terms : [];
        if (pt.length) {
          setPaymentTerms(
            pt.map((row: Record<string, unknown>) => ({
              milestone: String(row.milestone || ''),
              payment_type: String(row.payment_type || 'percentage'),
              payment_value: String(row.payment_value ?? '0'),
            }))
          );
        }
        const kt = Array.isArray(qs.default_key_terms) ? qs.default_key_terms : [];
        if (kt.length) {
          setKeyTerms(
            kt.map((row: unknown) => ({
              term_text: typeof row === 'string' ? row : String((row as { term_text?: string })?.term_text || ''),
            }))
          );
        }
      }
    });
  }, [quotationId]);

  useEffect(() => {
    if (quotationId || !initialEstimateId) return;
    setEstimatePick(initialEstimateId);
    applyEstimate(initialEstimateId).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEstimateId, quotationId]);

  useEffect(() => {
    if (!quotationId) return;
    fetch(`/api/admin/finance/quotations/${quotationId}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Failed to load');
        setStatus(String(body.status || 'draft'));
        setForm({
          quotation_date: String(body.quotation_date || todayISO()).slice(0, 10),
          valid_until: body.valid_until ? String(body.valid_until).slice(0, 10) : '',
          currency: body.currency || 'INR',
          client_id: body.client_id || '',
          project_id: body.project_id || '',
          project_name_snapshot: body.project_name_snapshot || '',
          business_objective: body.business_objective || '',
          requirement_summary: body.requirement_summary || '',
          estimated_timeline: body.estimated_timeline || '',
          tax_treatment: body.tax_treatment || 'auto',
          tax_rate: String(body.tax_rate ?? '18'),
          discount: String(body.discount ?? '0'),
          estimate_id: body.estimate_id || '',
        });
        if (body.estimate_id) {
          setEstimatePick(String(body.estimate_id));
          setEstimateCode(String(body.estimate_code || ''));
          setEstimateNote(body.estimate_code ? `Linked to ${body.estimate_code}` : 'Linked to a cost-center estimate');
        }
        if (body.scope_html) {
          setScopeHtml(String(body.scope_html));
        } else if ((body.scope_items || []).length) {
          setScopeHtml(
            (body.scope_items as QuotationScopeItem[])
              .map((s) => `<p>${String(s.item_text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
              .join('')
          );
        } else {
          setScopeHtml('');
        }
        setCommercialItems(
          (body.commercial_items || []).length
            ? body.commercial_items.map((item: QuotationCommercialItem) => ({
                ...item,
                quantity: String(item.quantity ?? '1'),
                rate: String(item.rate ?? '0'),
                amount: String(item.amount ?? '0'),
              }))
            : [emptyCommercial()]
        );
        const ex = asExclusions(body.exclusions);
        setExclusions(ex.length ? ex : ['']);
        setPaymentTerms(
          (body.payment_terms || []).length
            ? body.payment_terms.map((t: QuotationPaymentTerm) => ({
                ...t,
                payment_value: String(t.payment_value ?? '0'),
              }))
            : [{ milestone: '', payment_type: 'percentage', payment_value: '0' }]
        );
        setTimeline(
          (body.timeline || []).length
            ? body.timeline.map((t: QuotationTimelineItem) => ({
                ...t,
                estimated_duration: String(t.estimated_duration ?? ''),
              }))
            : [{ phase: '', estimated_duration: '', unit: 'Days' }]
        );
        setKeyTerms((body.key_terms || []).length ? body.key_terms : [{ term_text: '' }]);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'));
  }, [quotationId]);

  function asExclusions(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.map((v) => (typeof v === 'string' ? v : String((v as { item_text?: string })?.item_text || ''))).filter(Boolean);
  }

  const clientName = useMemo(() => {
    const client = clients.find((c) => String(c.id) === form.client_id);
    return client ? String(client.name || '') : '';
  }, [clients, form.client_id]);

  const clientState = useMemo(() => {
    const client = clients.find((c) => String(c.id) === form.client_id);
    return String(client?.state_code || (client?.client_snapshot as { state_code?: string })?.state_code || '');
  }, [clients, form.client_id]);

  const preview = useMemo(() => {
    const items = commercialItems
      .filter((i) => i.description.trim())
      .map((i) => ({ amount: num(i.amount) || num(i.quantity, 1) * num(i.rate) }));
    const subtotalCents = items.reduce((sum, i) => sum + toCents(i.amount), 0);
    const discCents = Math.max(0, toCents(num(form.discount)));
    const taxableCents = Math.max(0, subtotalCents - discCents);
    const split = resolveTaxSplit(
      form.tax_treatment as TaxTreatment,
      String(financeSettings?.state_code || ''),
      clientState
    );
    const tax = taxOn(taxableCents, num(form.tax_rate), split);
    return {
      subtotal: fromCents(subtotalCents),
      discount: fromCents(discCents),
      tax_amount: fromCents(tax.tax),
      cgst: fromCents(tax.cgst),
      sgst: fromCents(tax.sgst),
      igst: fromCents(tax.igst),
      grand_total: fromCents(taxableCents + tax.tax),
      line_count: items.length,
      split,
    };
  }, [commercialItems, form.discount, form.tax_rate, form.tax_treatment, financeSettings, clientState]);

  const pctTotal = useMemo(() => {
    return paymentTerms
      .filter((t) => t.payment_type === 'percentage' && t.milestone.trim())
      .reduce((sum, t) => sum + num(t.payment_value), 0);
  }, [paymentTerms]);

  // Allow edit/save after finalize; lock only terminal statuses.
  const locked = ['converted_to_invoice', 'rejected', 'expired'].includes(status);

  const insights = useMemo(() => {
    const scopeOk = Boolean(scopeHtml && scopeHtml.replace(/<[^>]+>/g, '').trim());
    const commercialOk = commercialItems.some((c) => c.description.trim() && num(c.amount) > 0);
    const paymentOk = paymentTerms.some((p) => p.milestone.trim()) && (pctTotal === 0 || Math.abs(pctTotal - 100) < 0.05);
    const timelineOk = timeline.some((t) => t.phase.trim());
    const termsOk = keyTerms.some((k) => k.term_text.trim());
    const clientOk = Boolean(form.client_id);
    return [
      { ok: clientOk, label: 'Client selected' },
      { ok: commercialOk, label: 'Commercial lines added' },
      { ok: scopeOk, label: 'Scope of work filled' },
      { ok: paymentOk, label: pctTotal ? `Payment milestones (${pctTotal.toFixed(0)}%)` : 'Payment milestones' },
      { ok: timelineOk, label: 'Timeline phases' },
      { ok: termsOk, label: 'Key terms' },
    ];
  }, [form.client_id, commercialItems, scopeHtml, paymentTerms, pctTotal, timeline, keyTerms]);

  const applyEstimate = async (estimateId: string) => {
    if (!estimateId) {
      setEstimateCode('');
      setEstimateNote('');
      setForm((f) => ({ ...f, estimate_id: '' }));
      return;
    }
    setError('');
    try {
      const res = await fetch(`/api/admin/finance/quotations/prefill?estimateId=${encodeURIComponent(estimateId)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Prefill failed');
      setForm((f) => ({
        ...f,
        estimate_id: body.estimate_id || estimateId,
        client_id: body.client_id || f.client_id,
        project_id: body.project_id || f.project_id,
        project_name_snapshot: body.project_name_snapshot || f.project_name_snapshot,
        business_objective: body.business_objective || '',
        requirement_summary: body.requirement_summary || '',
        estimated_timeline: body.estimated_timeline || '',
        currency: body.currency || f.currency,
        tax_rate: String(body.tax_rate ?? f.tax_rate),
        tax_treatment: body.tax_treatment || f.tax_treatment,
      }));
      if (body.scope_html) setScopeHtml(String(body.scope_html));
      else if (body.scope_items?.length) {
        setScopeHtml(
          body.scope_items
            .map((s: QuotationScopeItem) => `<p>${String(s.item_text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
            .join('')
        );
      }
      if (body.commercial_items?.length) {
        setCommercialItems(
          body.commercial_items.map((item: QuotationCommercialItem) => ({
            ...item,
            quantity: String(item.quantity ?? '1'),
            rate: String(item.rate ?? '0'),
            amount: String(item.amount ?? '0'),
          }))
        );
      }
      if (body.payment_terms?.length) {
        setPaymentTerms(
          body.payment_terms.map((t: QuotationPaymentTerm) => ({
            ...t,
            payment_value: String(t.payment_value ?? '0'),
          }))
        );
      }
      if (body.key_terms?.length) setKeyTerms(body.key_terms);
      const ex = asExclusions(body.exclusions);
      if (ex.length) setExclusions(ex);
      setEstimateCode(String(body.estimate_code || ''));
      setEstimateNote(body.estimate_code ? `Estimate ${body.estimate_code} applied (internal costs stay hidden).` : 'Estimate applied.');
      setOkMsg('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prefill failed');
    }
  };

  const updateCommercial = (index: number, patch: Partial<QuotationCommercialItem>) => {
    setCommercialItems((rows) =>
      rows.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, ...patch };
        if ('quantity' in patch || 'rate' in patch) {
          const amount = num(next.quantity, 1) * num(next.rate);
          next.amount = String(Math.round(amount * 100) / 100);
        }
        return next;
      })
    );
  };

  const save = async (opts?: { finalize?: boolean; stay?: boolean; download?: boolean }) => {
    setSaving(true);
    setError('');
    setOkMsg('');
    try {
      const payload = {
        ...form,
        scope_html: scopeHtml,
        scope_items: [],
        commercial_items: commercialItems.filter((c) => c.description.trim()),
        exclusions: exclusions.filter((e) => e.trim()),
        payment_terms: paymentTerms.filter((p) => p.milestone.trim()),
        timeline: timeline.filter((t) => t.phase.trim()),
        key_terms: keyTerms.filter((k) => k.term_text.trim()),
        estimate_id: form.estimate_id || null,
      };
      if (!payload.client_id) throw new Error('Client is required');
      if (!payload.commercial_items.length) throw new Error('Add at least one commercial line');

      const res = await fetch(
        quotationId ? `/api/admin/finance/quotations/${quotationId}` : '/api/admin/finance/quotations',
        {
          method: quotationId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Save failed');
      const id = String(quotationId || body.id || '');
      if (!id) throw new Error('Quotation saved but id was missing');

      const needsFinalize = opts?.finalize && status === 'draft';
      if (needsFinalize) {
        const fin = await fetch(`/api/admin/finance/quotations/${id}/finalize`, { method: 'POST' });
        const finBody = await fin.json().catch(() => ({}));
        if (!fin.ok) throw new Error(finBody.error || 'Saved, but finalize failed');
        setStatus('finalized');
      }

      if (opts?.finalize || opts?.download) {
        const pdfRes = await fetch(`/api/admin/finance/quotations/${id}/pdf?download=1`);
        if (pdfRes.ok) {
          const blob = await pdfRes.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `quotation-${id.slice(0, 8)}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        }
        router.push(`/admin/finance/quotations/${id}`);
        router.refresh();
        return;
      }

      if (opts?.stay && !quotationId) {
        router.replace(`/admin/finance/quotations/${id}/edit`);
        setOkMsg('Saved');
        router.refresh();
        return;
      }

      if (opts?.stay) {
        setOkMsg(status === 'draft' ? 'Draft saved' : 'Quotation saved');
        return;
      }

      router.push(`/admin/finance/quotations/${id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const exclusionChips = exclusions.filter((e) => e.trim());

  return (
    <div className="space-y-4">
      {/* Sticky action bar */}
      <div className="sticky top-0 z-20 -mx-1 border-b border-slate-200/80 bg-slate-50/95 px-1 py-3 backdrop-blur supports-[backdrop-filter]:bg-slate-50/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-bricolage text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {quotationId ? 'Edit quotation' : 'Create quotation'}
              </h1>
              <StatusBadge value={status} />
              {estimateCode ? (
                <Link
                  href={`/admin/cost-center/estimates/${form.estimate_id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                >
                  <Icon name="CalculatorIcon" size={12} />
                  {estimateCode}
                </Link>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {clientName || 'Select a client'} · {form.project_name_snapshot || 'Untitled project'} · {form.currency}
            </p>
          </div>
          {!locked ? (
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton variant="secondary" disabled={saving} onClick={() => save({ stay: true })}>
                {saving ? 'Saving…' : status === 'draft' ? 'Save draft' : 'Save'}
              </AdminButton>
              <AdminButton variant="ghost" disabled={saving} onClick={() => setPreviewOpen(true)}>
                <Icon name="EyeIcon" size={16} />
                Preview
              </AdminButton>
              <AdminButton
                variant="primary"
                disabled={saving}
                onClick={() => save(status === 'draft' ? { finalize: true } : { download: true })}
              >
                <Icon name="DocumentArrowDownIcon" size={16} />
                {saving ? 'Working…' : status === 'draft' ? 'Generate quotation' : 'Save & Download PDF'}
              </AdminButton>
            </div>
          ) : (
            <Link href={`/admin/finance/quotations/${quotationId}`}>
              <AdminButton variant="secondary">View quotation</AdminButton>
            </Link>
          )}
        </div>
      </div>

      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {okMsg ? <AdminAlert>{okMsg}</AdminAlert> : null}
      {locked ? <AdminAlert variant="info">This quotation is {status}. Only drafts can be edited.</AdminAlert> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <AdminSection
            title="Use estimate"
            icon="CalculatorIcon"
            description="Optional — pull client, scope and commercial from a saved Cost Center estimate."
          >
            <AdminField label="Estimate source">
              <select
                className={adminSelectClass}
                disabled={locked}
                value={estimatePick}
                onChange={async (e) => {
                  const id = e.target.value;
                  setEstimatePick(id);
                  await applyEstimate(id);
                }}
              >
                <option value="">Create manually</option>
                {estimates.map((est) => (
                  <option key={est.id} value={est.id}>
                    {est.estimate_code || 'EST'} — {est.client_name || 'Client'} — {est.project_name || 'Project'} — ₹
                    {num(est.proposed_client_price).toLocaleString('en-IN')}
                  </option>
                ))}
              </select>
            </AdminField>
            {estimateNote ? <p className="mt-2 text-xs text-slate-500">{estimateNote}</p> : null}
          </AdminSection>

          <AdminSection title="Quotation details" icon="DocumentDuplicateIcon">
            <AdminFormGrid>
              <AdminField label="Quotation date">
                <input
                  type="date"
                  className={adminInputClass}
                  disabled={locked}
                  value={form.quotation_date}
                  onChange={(e) => setForm({ ...form, quotation_date: e.target.value })}
                />
              </AdminField>
              <AdminField label="Valid until">
                <input
                  type="date"
                  className={adminInputClass}
                  disabled={locked}
                  value={form.valid_until}
                  onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
                />
              </AdminField>
              <AdminField label="Currency">
                <select
                  className={adminSelectClass}
                  disabled={locked}
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                >
                  {BILLING_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </AdminField>
              <AdminField label="Client" span={2}>
                <select
                  className={adminSelectClass}
                  disabled={locked}
                  value={form.client_id}
                  onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                >
                  <option value="">Select client</option>
                  {clients.map((c) => (
                    <option key={String(c.id)} value={String(c.id)}>
                      {String(c.name)}
                    </option>
                  ))}
                </select>
              </AdminField>
              <AdminField label="Project">
                <select
                  className={adminSelectClass}
                  disabled={locked}
                  value={form.project_id}
                  onChange={(e) => {
                    const id = e.target.value;
                    const project = projects.find((p) => String(p.id) === id);
                    setForm({
                      ...form,
                      project_id: id,
                      project_name_snapshot: project
                        ? String(project.project_name || form.project_name_snapshot)
                        : form.project_name_snapshot,
                    });
                  }}
                >
                  <option value="">None</option>
                  {projects
                    .filter((p) => !form.client_id || String(p.client_id) === form.client_id)
                    .map((p) => (
                      <option key={String(p.id)} value={String(p.id)}>
                        {String(p.project_name)}
                      </option>
                    ))}
                </select>
              </AdminField>
              <AdminField label="Project name (on PDF)" span={2}>
                <input
                  className={adminInputClass}
                  disabled={locked}
                  value={form.project_name_snapshot}
                  onChange={(e) => setForm({ ...form, project_name_snapshot: e.target.value })}
                />
              </AdminField>
              <AdminField label="Business objective" span={3}>
                <textarea
                  className={adminTextareaClass}
                  disabled={locked}
                  rows={3}
                  value={form.business_objective}
                  onChange={(e) => setForm({ ...form, business_objective: e.target.value })}
                />
              </AdminField>
              <AdminField label="Requirement summary" span={3}>
                <textarea
                  className={adminTextareaClass}
                  disabled={locked}
                  rows={4}
                  value={form.requirement_summary}
                  onChange={(e) => setForm({ ...form, requirement_summary: e.target.value })}
                />
              </AdminField>
              <AdminField label="Estimated timeline (summary)" span={3}>
                <input
                  className={adminInputClass}
                  disabled={locked}
                  placeholder="e.g. 4 weeks"
                  value={form.estimated_timeline}
                  onChange={(e) => setForm({ ...form, estimated_timeline: e.target.value })}
                />
              </AdminField>
            </AdminFormGrid>
          </AdminSection>

          <AdminSection title="Scope of work" icon="ListBulletIcon" description="Client-facing scope shown on the PDF.">
            {locked ? (
              <div
                className="prose prose-sm max-w-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                dangerouslySetInnerHTML={{ __html: scopeHtml || '<p class="text-slate-400">No scope</p>' }}
              />
            ) : (
              <RichTextEditor value={scopeHtml} onChange={setScopeHtml} placeholder="Describe the scope of work…" />
            )}
          </AdminSection>

          <AdminSection
            title="Commercial items"
            icon="CurrencyRupeeIcon"
            action={
              !locked ? (
                <AdminButton size="sm" onClick={() => setCommercialItems((rows) => [...rows, emptyCommercial()])}>
                  + Add line
                </AdminButton>
              ) : null
            }
          >
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="px-3 py-2">Item / Description</th>
                    <th className="w-16 px-2 py-2"> </th>
                    <th className="w-24 px-2 py-2">Qty</th>
                    <th className="w-32 px-2 py-2">Unit price</th>
                    <th className="w-32 px-2 py-2">Amount</th>
                    <th className="w-10 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {commercialItems.map((item, index) => (
                    <tr key={index} className="border-t border-slate-100">
                      <td className="px-2 py-1.5">
                        <input
                          className={adminInputClass}
                          disabled={locked}
                          placeholder="Description"
                          value={item.description}
                          onChange={(e) => updateCommercial(index, { description: e.target.value })}
                        />
                      </td>
                      <td className="px-1 py-1.5">
                        <MotionMini locked={locked} index={index} count={commercialItems.length} setRows={setCommercialItems} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          className={adminInputClass}
                          disabled={locked}
                          value={String(item.quantity)}
                          onChange={(e) => updateCommercial(index, { quantity: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          className={adminInputClass}
                          disabled={locked}
                          value={String(item.rate)}
                          onChange={(e) => updateCommercial(index, { rate: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          className={adminInputClass}
                          disabled={locked}
                          value={String(item.amount)}
                          onChange={(e) => updateCommercial(index, { amount: e.target.value })}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        {!locked && commercialItems.length > 1 ? (
                          <button
                            type="button"
                            className="text-rose-600"
                            onClick={() => setCommercialItems((rows) => rows.filter((_, i) => i !== index))}
                          >
                            <Icon name="TrashIcon" size={16} />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <AdminFormGrid className="mt-4">
              <AdminField label="Tax treatment">
                <select
                  className={adminSelectClass}
                  disabled={locked}
                  value={form.tax_treatment}
                  onChange={(e) => setForm({ ...form, tax_treatment: e.target.value })}
                >
                  {taxTreatments.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </AdminField>
              <AdminField label="Tax rate %">
                <select
                  className={adminSelectClass}
                  disabled={locked}
                  value={form.tax_rate}
                  onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
                >
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </AdminField>
              <AdminField label="Discount">
                <input
                  className={adminInputClass}
                  disabled={locked}
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                />
              </AdminField>
            </AdminFormGrid>

            <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{money(preview.subtotal)}</span>
              </div>
              {num(form.discount) > 0 ? (
                <div className="mt-1 flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>-{money(preview.discount)}</span>
                </div>
              ) : null}
              <div className="mt-1 flex justify-between text-slate-600">
                <span>Tax ({form.tax_rate}%)</span>
                <span>{money(preview.tax_amount)}</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                <span>Grand total</span>
                <span>{money(preview.grand_total)}</span>
              </div>
            </div>
          </AdminSection>

          <AdminSection title="Exclusions" icon="NoSymbolIcon" description="Shown as chips on the PDF.">
            {!locked && exclusionChips.length ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {exclusionChips.map((chip) => (
                  <span
                    key={chip}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700"
                  >
                    {chip}
                    <button
                      type="button"
                      className="ml-0.5 rounded-full hover:bg-rose-100"
                      onClick={() => setExclusions((rows) => rows.filter((r) => r !== chip))}
                      aria-label={`Remove ${chip}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <StringList locked={locked} items={exclusions} setItems={setExclusions} placeholder="e.g. Domain, Hosting, Paid APIs" />
          </AdminSection>

          <AdminSection
            title="Payment terms"
            icon="BanknotesIcon"
            description={`Percentage milestones should total 100% (currently ${pctTotal.toFixed(0)}%).`}
            action={
              !locked ? (
                <AdminButton
                  size="sm"
                  onClick={() =>
                    setPaymentTerms((rows) => [...rows, { milestone: '', payment_type: 'percentage', payment_value: '0' }])
                  }
                >
                  + Add milestone
                </AdminButton>
              ) : null
            }
          >
            {pctTotal > 0 && Math.abs(pctTotal - 100) > 0.05 ? (
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Percentage milestones total {pctTotal.toFixed(1)}% — adjust to 100% before generating.
              </p>
            ) : null}
            <div className="space-y-2">
              {paymentTerms.map((term, index) => (
                <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <input
                      className={adminInputClass}
                      disabled={locked}
                      placeholder="Milestone"
                      value={term.milestone}
                      onChange={(e) =>
                        setPaymentTerms((rows) => rows.map((r, i) => (i === index ? { ...r, milestone: e.target.value } : r)))
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      className={adminSelectClass}
                      disabled={locked}
                      value={String(term.payment_type)}
                      onChange={(e) =>
                        setPaymentTerms((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, payment_type: e.target.value } : r))
                        )
                      }
                    >
                      <option value="percentage">Percentage</option>
                      <option value="fixed">Fixed amount</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      className={adminInputClass}
                      disabled={locked}
                      placeholder="Value"
                      value={String(term.payment_value)}
                      onChange={(e) =>
                        setPaymentTerms((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, payment_value: e.target.value } : r))
                        )
                      }
                    />
                  </div>
                  {!locked && paymentTerms.length > 1 ? (
                    <button
                      type="button"
                      className="text-rose-600"
                      onClick={() => setPaymentTerms((rows) => rows.filter((_, i) => i !== index))}
                    >
                      <Icon name="TrashIcon" size={16} />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </AdminSection>

          <AdminSection
            title="Timeline phases"
            icon="ClockIcon"
            action={
              !locked ? (
                <AdminButton
                  size="sm"
                  onClick={() => setTimeline((rows) => [...rows, { phase: '', estimated_duration: '', unit: 'Days' }])}
                >
                  + Add phase
                </AdminButton>
              ) : null
            }
          >
            <div className="space-y-2">
              {timeline.map((row, index) => (
                <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <input
                      className={adminInputClass}
                      disabled={locked}
                      placeholder="Phase"
                      value={row.phase}
                      onChange={(e) =>
                        setTimeline((rows) => rows.map((r, i) => (i === index ? { ...r, phase: e.target.value } : r)))
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      className={adminInputClass}
                      disabled={locked}
                      placeholder="Duration"
                      value={String(row.estimated_duration)}
                      onChange={(e) =>
                        setTimeline((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, estimated_duration: e.target.value } : r))
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      className={adminInputClass}
                      disabled={locked}
                      placeholder="Unit"
                      value={row.unit || 'Days'}
                      onChange={(e) =>
                        setTimeline((rows) => rows.map((r, i) => (i === index ? { ...r, unit: e.target.value } : r)))
                      }
                    />
                  </div>
                  {!locked && timeline.length > 1 ? (
                    <button
                      type="button"
                      className="text-rose-600"
                      onClick={() => setTimeline((rows) => rows.filter((_, i) => i !== index))}
                    >
                      <Icon name="TrashIcon" size={16} />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </AdminSection>

          <AdminSection title="Key terms" icon="DocumentTextIcon">
            <MotionList
              locked={locked}
              rows={keyTerms}
              setRows={setKeyTerms}
              renderRow={(item, index) => (
                <input
                  className={adminInputClass}
                  disabled={locked}
                  placeholder="Term"
                  value={item.term_text}
                  onChange={(e) =>
                    setKeyTerms((rows) => rows.map((r, i) => (i === index ? { ...r, term_text: e.target.value } : r)))
                  }
                />
              )}
              emptyRow={{ term_text: '' }}
            />
          </AdminSection>

          {!locked ? (
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 pb-8">
              <AdminButton variant="secondary" disabled={saving} onClick={() => save({ stay: true })}>
                {status === 'draft' ? 'Save draft' : 'Save'}
              </AdminButton>
              <AdminButton
                variant="primary"
                disabled={saving}
                onClick={() => save(status === 'draft' ? { finalize: true } : { download: true })}
              >
                {status === 'draft' ? 'Generate quotation' : 'Save & Download PDF'}
              </AdminButton>
            </div>
          ) : null}
        </div>

        {/* Summary sidebar */}
        <aside className="xl:sticky xl:top-24 xl:self-start">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-gradient-to-br from-orange-50 to-white px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Quotation summary</p>
              <p className="mt-1 font-bricolage text-2xl font-bold tracking-tight text-slate-900">
                {money(preview.grand_total)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {preview.line_count} line{preview.line_count === 1 ? '' : 's'} · GST {form.tax_rate}%
              </p>
            </div>
            <div className="space-y-2 px-4 py-3 text-sm">
              <SummaryRow label="Subtotal" value={money(preview.subtotal)} />
              {num(form.discount) > 0 ? <SummaryRow label="Discount" value={`-${money(preview.discount)}`} /> : null}
              {preview.split === 'cgst_sgst' ? (
                <>
                  <SummaryRow label="CGST" value={money(preview.cgst)} />
                  <SummaryRow label="SGST" value={money(preview.sgst)} />
                </>
              ) : preview.split === 'igst' ? (
                <SummaryRow label="IGST" value={money(preview.igst)} />
              ) : (
                <SummaryRow label="Tax" value={money(preview.tax_amount)} />
              )}
              <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                <span>Grand total</span>
                <span>{money(preview.grand_total)}</span>
              </div>
            </div>
            <div className="border-t border-slate-100 px-4 py-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Quick insights</p>
              <ul className="space-y-1.5">
                {insights.map((row) => (
                  <li key={row.label} className="flex items-center gap-2 text-xs text-slate-600">
                    <span
                      className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        row.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {row.ok ? '✓' : '·'}
                    </span>
                    {row.label}
                  </li>
                ))}
              </ul>
            </div>
            {!locked ? (
              <div className="space-y-2 border-t border-slate-100 px-4 py-3">
                <AdminButton className="w-full" variant="primary" disabled={saving} onClick={() => save({ finalize: true })}>
                  Generate quotation
                </AdminButton>
                <AdminButton className="w-full" variant="secondary" disabled={saving} onClick={() => setPreviewOpen(true)}>
                  Preview
                </AdminButton>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      {previewOpen ? (
        <PreviewModal
          onClose={() => setPreviewOpen(false)}
          clientName={clientName}
          form={form}
          scopeHtml={scopeHtml}
          commercialItems={commercialItems.filter((c) => c.description.trim())}
          exclusions={exclusionChips}
          paymentTerms={paymentTerms.filter((p) => p.milestone.trim())}
          timeline={timeline.filter((t) => t.phase.trim())}
          keyTerms={keyTerms.filter((k) => k.term_text.trim())}
          preview={preview}
          estimateCode={estimateCode}
          status={status}
        />
      ) : null}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-600">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function PreviewModal({
  onClose,
  clientName,
  form,
  scopeHtml,
  commercialItems,
  exclusions,
  paymentTerms,
  timeline,
  keyTerms,
  preview,
  estimateCode,
  status,
}: {
  onClose: () => void;
  clientName: string;
  form: Record<string, string>;
  scopeHtml: string;
  commercialItems: QuotationCommercialItem[];
  exclusions: string[];
  paymentTerms: QuotationPaymentTerm[];
  timeline: QuotationTimelineItem[];
  keyTerms: QuotationTerm[];
  preview: { subtotal: number; discount: number; tax_amount: number; grand_total: number };
  estimateCode: string;
  status: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8" onClick={onClose}>
      <div
        className="my-4 w-full max-w-3xl rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div>
            <h3 className="font-semibold text-slate-900">Quotation preview</h3>
            <p className="text-xs text-slate-500">On-screen preview — PDF is generated when you finalize.</p>
          </div>
          <button type="button" className="rounded-lg p-2 hover:bg-slate-100" onClick={onClose} aria-label="Close">
            <Icon name="XMarkIcon" size={18} />
          </button>
        </div>
        <div className="space-y-4 px-6 py-5 text-sm text-slate-800">
          <div className="flex justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Prepared for</p>
              <p className="mt-1 font-semibold">{clientName || '—'}</p>
              <p className="text-slate-500">{form.project_name_snapshot || '—'}</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold tracking-wide">QUOTATION</p>
              <p className="text-xs text-slate-500">Status: {status}</p>
              <p className="text-xs text-slate-500">Date: {form.quotation_date}</p>
              {form.valid_until ? <p className="text-xs text-slate-500">Valid until: {form.valid_until}</p> : null}
              {estimateCode ? <p className="text-xs text-sky-600">From {estimateCode}</p> : null}
            </div>
          </div>
          {form.business_objective ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Business objective</p>
              <p className="mt-1 whitespace-pre-wrap">{form.business_objective}</p>
            </div>
          ) : null}
          {scopeHtml ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Scope</p>
              <div className="prose prose-sm mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: scopeHtml }} />
            </div>
          ) : null}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Commercial</p>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-slate-400">
                  <th className="py-1">Item</th>
                  <th className="py-1">Qty</th>
                  <th className="py-1 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {commercialItems.map((row, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-1.5">{row.description}</td>
                    <td className="py-1.5">{String(row.quantity)}</td>
                    <td className="py-1.5 text-right">{money(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 space-y-1 text-right text-sm">
              <p>Subtotal {money(preview.subtotal)}</p>
              {preview.discount > 0 ? <p>Discount -{money(preview.discount)}</p> : null}
              <p>Tax {money(preview.tax_amount)}</p>
              <p className="text-base font-semibold">Grand total {money(preview.grand_total)}</p>
            </div>
          </div>
          {exclusions.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Exclusions</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {exclusions.map((e) => (
                  <span key={e} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    {e}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {paymentTerms.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Payment terms</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {paymentTerms.map((p, i) => (
                  <li key={i}>
                    {p.milestone} — {p.payment_type === 'percentage' ? `${p.payment_value}%` : money(p.payment_value)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {timeline.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Timeline</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {timeline.map((t, i) => (
                  <li key={i}>
                    {t.phase} — {t.estimated_duration} {t.unit}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {keyTerms.length ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Key terms</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {keyTerms.map((t, i) => (
                  <li key={i}>{t.term_text}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <AdminButton variant="secondary" onClick={onClose}>
            Close
          </AdminButton>
        </div>
      </div>
    </div>
  );
}

function MotionList<T>({
  locked,
  rows,
  setRows,
  renderRow,
  emptyRow,
}: {
  locked: boolean;
  rows: T[];
  setRows: (v: T[] | ((p: T[]) => T[])) => void;
  renderRow: (row: T, index: number) => ReactNode;
  emptyRow: T;
}) {
  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={index} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{renderRow(row, index)}</div>
          {!locked && (
            <div className="flex shrink-0 flex-col gap-1">
              <button
                type="button"
                className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
                disabled={index === 0}
                onClick={() => setRows(shift(rows, index, -1))}
                aria-label="Move up"
              >
                <Icon name="ChevronUpIcon" size={14} />
              </button>
              <button
                type="button"
                className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
                disabled={index === rows.length - 1}
                onClick={() => setRows(shift(rows, index, 1))}
                aria-label="Move down"
              >
                <Icon name="ChevronDownIcon" size={14} />
              </button>
              {rows.length > 1 && (
                <button
                  type="button"
                  className="rounded p-1 text-rose-600 hover:bg-rose-50"
                  onClick={() => setRows((r) => r.filter((_, i) => i !== index))}
                >
                  <Icon name="TrashIcon" size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {!locked && <AdminButton onClick={() => setRows((r) => [...r, emptyRow])}>Add row</AdminButton>}
    </div>
  );
}

function StringList({
  locked,
  items,
  setItems,
  placeholder,
}: {
  locked: boolean;
  items: string[];
  setItems: (v: string[] | ((p: string[]) => string[])) => void;
  placeholder: string;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex gap-2">
          <input
            className={adminInputClass}
            disabled={locked}
            placeholder={placeholder}
            value={item}
            onChange={(e) => setItems((rows) => rows.map((r, i) => (i === index ? e.target.value : r)))}
          />
          {!locked && items.length > 1 && (
            <button
              type="button"
              className="text-rose-600"
              onClick={() => setItems((rows) => rows.filter((_, i) => i !== index))}
            >
              <Icon name="TrashIcon" size={16} />
            </button>
          )}
        </div>
      ))}
      {!locked && <AdminButton onClick={() => setItems((rows) => [...rows, ''])}>Add</AdminButton>}
    </div>
  );
}

function MotionMini({
  locked,
  index,
  count,
  setRows,
}: {
  locked: boolean;
  index: number;
  count: number;
  setRows: Dispatch<SetStateAction<QuotationCommercialItem[]>>;
}) {
  if (locked) return null;
  return (
    <div className="flex shrink-0 gap-0.5">
      <button
        type="button"
        className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
        disabled={index === 0}
        onClick={() => setRows((rows) => shift(rows, index, -1))}
      >
        <Icon name="ChevronUpIcon" size={14} />
      </button>
      <button
        type="button"
        className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
        disabled={index === count - 1}
        onClick={() => setRows((rows) => shift(rows, index, 1))}
      >
        <Icon name="ChevronDownIcon" size={14} />
      </button>
    </div>
  );
}
