'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminButton from '@/components/admin/AdminButton';
import AdminSection from '@/components/admin/AdminSection';
import AdminAlert from '@/components/admin/AdminAlert';
import AdminStatCard from '@/components/admin/AdminStatCard';
import { AdminBackLink } from '@/components/admin/DetailFacts';
import QuotationDocument from '@/components/admin/finance/QuotationDocument';
import { FinanceLink, FinanceShell, StatusBadge, money } from '@/components/admin/finance/FinanceUi';
import Icon from '@/components/ui/AppIcon';
import type { Quotation } from '@/lib/finance/quotation-types';

function digitsOnly(value: string) {
  return value.replace(/\D/g, '');
}

export default function QuotationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id || '';
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [waOpen, setWaOpen] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waPdfUrl, setWaPdfUrl] = useState('');
  const [waClient, setWaClient] = useState('');
  const [waError, setWaError] = useState('');
  const [copied, setCopied] = useState('');

  const load = () => {
    fetch(`/api/admin/finance/quotations/${id}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Not found');
        setQuotation(body);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'));
  };

  useEffect(() => {
    load();
  }, [id]);

  const postAction = async (path: string, label: string) => {
    setBusy(label);
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/admin/finance/quotations/${id}/${path}`, {
        method: 'POST',
        headers: path === 'status' ? { 'Content-Type': 'application/json' } : undefined,
        body: path === 'status' ? JSON.stringify({ status: label }) : undefined,
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Action failed');
      if (path === 'convert-invoice' && body.invoice?.id) {
        setMessage('Converted to invoice.');
        router.push(`/admin/finance/invoices/${body.invoice.id}`);
        return true;
      }
      if (path === 'duplicate' && body.id) {
        router.push(`/admin/finance/quotations/${body.id}`);
        return true;
      }
      setMessage(`${label} completed.`);
      load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
      return false;
    } finally {
      setBusy('');
    }
  };

  const setStatus = (status: string) => postAction('status', status);

  const openWhatsAppShare = async () => {
    setBusy('share');
    setWaError('');
    setCopied('');
    try {
      const res = await fetch(`/api/admin/finance/quotations/${id}/share`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not create share link');
      setWaPdfUrl(String(body.pdf_url || ''));
      setWaMessage(String(body.message || ''));
      setWaPhone(String(body.phone || ''));
      setWaClient(String(body.client_name || ''));
      setWaOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Share failed');
    } finally {
      setBusy('');
    }
  };

  const openWaMe = () => {
    const phone = digitsOnly(waPhone);
    if (!phone) {
      setWaError('Enter a WhatsApp number with country code (e.g. 9199XXXXXXXX).');
      return;
    }
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(waMessage)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      setWaError('Could not copy. Select and copy manually.');
    }
  };

  const q = quotation;
  const isDraft = q?.status === 'draft';
  const canEdit = q && !['converted_to_invoice', 'rejected', 'expired'].includes(String(q.status));
  const canPdf = Boolean(q && (q.pdf_path || q.quotation_number || q.status !== 'draft'));
  const canConvert = q && ['finalized', 'sent', 'accepted'].includes(String(q.status)) && !q.invoice_id;

  return (
    <FinanceShell>
      <AdminBackLink href="/admin/finance/quotations">Back to quotations</AdminBackLink>
      <AdminPageHeader
        title={q?.quotation_number || 'Quotation draft'}
        description={
          q
            ? `${q.client_name || (q.client_snapshot as { company_name?: string })?.company_name || 'Client'} · ${String(q.quotation_date || '').slice(0, 10)}`
            : 'Loading…'
        }
        action={
          q && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {canEdit && (
                <Link href={`/admin/finance/quotations/${id}/edit`}>
                  <AdminButton>
                    <Icon name="PencilSquareIcon" size={16} />
                    Edit
                  </AdminButton>
                </Link>
              )}
              {isDraft && (
                <AdminButton
                  variant="primary"
                  disabled={Boolean(busy)}
                  onClick={async () => {
                    const ok = await postAction('finalize', 'finalize');
                    if (!ok) return;
                    try {
                      const res = await fetch(`/api/admin/finance/quotations/${id}/pdf?download=1`);
                      if (!res.ok) throw new Error('PDF download failed');
                      const blob = await res.blob();
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'quotation.pdf';
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      URL.revokeObjectURL(url);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'PDF download failed');
                    }
                  }}
                >
                  Finalize & Download PDF
                </AdminButton>
              )}
              {canPdf && (
                <>
                  <AdminButton
                    variant={isDraft ? 'secondary' : 'primary'}
                    disabled={Boolean(busy)}
                    onClick={async () => {
                      setBusy('pdf');
                      setError('');
                      try {
                        const res = await fetch(`/api/admin/finance/quotations/${id}/pdf?download=1`);
                        if (!res.ok) {
                          const body = await res.json().catch(() => ({}));
                          throw new Error(body.error || 'PDF download failed');
                        }
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${q?.quotation_number || 'quotation'}.pdf`.replace(/\//g, '-');
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'PDF download failed');
                      } finally {
                        setBusy('');
                      }
                    }}
                  >
                    <Icon name="ArrowDownTrayIcon" size={16} />
                    Download PDF
                  </AdminButton>
                  <AdminButton disabled={Boolean(busy)} onClick={openWhatsAppShare}>
                    <Icon name="ChatBubbleLeftRightIcon" size={16} />
                    Share via WhatsApp
                  </AdminButton>
                  <Link href={`/admin/finance/quotations/${id}/print`}>
                    <AdminButton>
                      <Icon name="PrinterIcon" size={16} />
                      Print
                    </AdminButton>
                  </Link>
                </>
              )}
              {!isDraft && q.status !== 'converted_to_invoice' && (
                <>
                  {q.status === 'finalized' && (
                    <AdminButton disabled={Boolean(busy)} onClick={() => setStatus('sent')}>
                      Mark sent
                    </AdminButton>
                  )}
                  {['finalized', 'sent'].includes(String(q.status)) && (
                    <AdminButton disabled={Boolean(busy)} onClick={() => setStatus('accepted')}>
                      Mark accepted
                    </AdminButton>
                  )}
                  {['finalized', 'sent', 'accepted'].includes(String(q.status)) && (
                    <AdminButton disabled={Boolean(busy)} onClick={() => setStatus('rejected')}>
                      Mark rejected
                    </AdminButton>
                  )}
                </>
              )}
              <AdminButton disabled={Boolean(busy)} onClick={() => postAction('duplicate', 'duplicate')}>
                Duplicate
              </AdminButton>
              {canConvert && (
                <AdminButton variant="primary" disabled={Boolean(busy)} onClick={() => postAction('convert-invoice', 'convert')}>
                  Convert to invoice
                </AdminButton>
              )}
              {q.invoice_id && (
                <Link href={`/admin/finance/invoices/${q.invoice_id}`}>
                  <AdminButton>View invoice</AdminButton>
                </Link>
              )}
            </div>
          )
        }
      />
      {error && <AdminAlert variant="error">{error}</AdminAlert>}
      {message && <AdminAlert>{message}</AdminAlert>}
      {q?.estimate_id && (
        <p className="text-sm text-slate-600 print:hidden">
          Estimate:{' '}
          <FinanceLink href={`/admin/cost-center/estimates/${q.estimate_id}`}>{q.estimate_code || q.estimate_id}</FinanceLink>
        </p>
      )}
      {q && (
        <div className="grid grid-cols-2 gap-3 print:hidden xl:grid-cols-4">
          <AdminStatCard label="Grand total" value={money(q.grand_total)} accent="blue" icon="CurrencyRupeeIcon" />
          <AdminStatCard label="Subtotal" value={money(q.subtotal)} accent="green" icon="DocumentTextIcon" />
          <AdminStatCard label="Tax" value={money(q.tax_amount)} accent="amber" icon="ReceiptPercentIcon" />
          <AdminStatCard label="Status" value={<StatusBadge value={q.status} />} icon="CheckCircleIcon" />
        </div>
      )}
      {q && <QuotationDocument quotation={q} />}
      {q && isDraft && (
        <div className="print:hidden">
          <AdminSection title="Next steps" icon="LightBulbIcon">
            <p className="text-sm text-slate-600">
              Edit this draft, then finalize to assign a quotation number and generate the PDF. After finalize, use Mark sent /
              accepted and optionally convert to an invoice.
            </p>
          </AdminSection>
        </div>
      )}

      {waOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 print:hidden">
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bricolage text-lg font-semibold text-slate-900">Share via WhatsApp</h3>
                <p className="mt-1 text-sm text-slate-500">Sends a message with a secure PDF link the client can open.</p>
              </div>
              <button type="button" className="text-slate-400 hover:text-slate-700" onClick={() => setWaOpen(false)} aria-label="Close">
                ×
              </button>
            </div>
            <p className="text-sm text-slate-700">
              <span className="text-slate-500">Client:</span> {waClient || '—'}
            </p>
            <label className="block text-sm font-medium text-slate-800">
              WhatsApp number (with country code)
              <input
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="9199XXXXXXXX"
              />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Message
              <textarea
                className="mt-1 min-h-[180px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
              />
            </label>
            {waPdfUrl && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 break-all">
                PDF link: {waPdfUrl}
              </div>
            )}
            {waError && <p className="text-sm text-rose-700">{waError}</p>}
            {copied && <p className="text-sm text-emerald-700">Copied {copied}.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <AdminButton onClick={() => copyText('PDF link', waPdfUrl)} disabled={!waPdfUrl}>
                Copy PDF link
              </AdminButton>
              <AdminButton onClick={() => copyText('message', waMessage)} disabled={!waMessage}>
                Copy message
              </AdminButton>
              <AdminButton onClick={() => setWaOpen(false)}>Cancel</AdminButton>
              <AdminButton variant="primary" onClick={openWaMe}>
                Open WhatsApp
              </AdminButton>
            </div>
          </div>
        </div>
      )}
    </FinanceShell>
  );
}
