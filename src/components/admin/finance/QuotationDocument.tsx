'use client';

import { useEffect, useState } from 'react';
import { formatINR, toCents } from '@/lib/finance/money';
import type { Quotation } from '@/lib/finance/quotation-types';

function line(value: unknown) {
  return String(value || '').trim();
}

function amountPlain(value: unknown) {
  try {
    return formatINR(toCents(value), false).replace(/\.00$/, '');
  } catch {
    return '0';
  }
}

function dateDMY(value: unknown) {
  const text = line(value);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return text;
}

function currencyLabel(code: unknown) {
  const c = String(code || 'INR').toUpperCase();
  if (c === 'INR') return 'Indian Rupees (₹)';
  return c;
}

function asExclusions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => (typeof v === 'string' ? v : String((v as { item_text?: string })?.item_text || ''))).filter(Boolean);
}

function stripHtml(raw: string) {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToBullets(html: string): string[] {
  if (!html) return [];
  const out: string[] = [];
  const blockRe = /<(h[1-6]|li|p)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(html))) {
    const text = stripHtml(match[2]).replace(/^\d+(\.\d+)*\.\s*/, '').trim();
    if (text) out.push(text);
  }
  if (out.length) return out;
  return html
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .split(/\n+/)
    .map((s) => s.replace(/^\d+(\.\d+)*\.\s*/, '').trim())
    .filter(Boolean);
}

/** On-screen quotation — section order & style aligned with quotation_ref.pdf */
export default function QuotationDocument({ quotation }: { quotation: Quotation }) {
  const client = (quotation.client_snapshot || {}) as Record<string, string>;
  const company = (quotation.company_snapshot || {}) as Record<string, string>;
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [qSettings, setQSettings] = useState<Record<string, unknown> | null>(null);
  const [branding, setBranding] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    fetch('/api/admin/finance/settings')
      .then((r) => r.json())
      .then((body) => {
        if (body && !body.error) setSettings(body);
      })
      .catch(() => undefined);
    fetch('/api/admin/finance/quotation-settings')
      .then((r) => r.json())
      .then((body) => {
        if (body && !body.error) setQSettings(body);
      })
      .catch(() => undefined);
    fetch('/api/admin/branding')
      .then((r) => r.json())
      .then((body) => {
        if (body && !body.error) setBranding(body);
      })
      .catch(() => undefined);
  }, []);

  const showLogo = qSettings?.show_logo !== false;
  const companyName =
    line(company.company_name || branding?.company_name || settings?.company_name) || 'Techantum Solutions';
  const logoUrl = showLogo ? line(branding?.logo_url) : '';
  const email = line(company.email || branding?.email || settings?.email) || 'info@techantum.com';
  const phone = line(company.phone || branding?.phone || settings?.phone) || '+91 9951085555';
  const address =
    line(company.address || branding?.address || settings?.registered_address || settings?.billing_address) ||
    'Plot no 118, 3rd Floor, Brundavanam, Road no 3 Kakatiya Hills, Guttala Begumpet, Madhapur, Jubilee Hills, Hyderabad, Telangana - 500033, India.';
  const website = line(company.website || settings?.website || 'techantum.com').replace(/^https?:\/\//, '');

  const exclusions = asExclusions(quotation.exclusions);
  const scope = quotation.scope_items || [];
  const scopeBullets = quotation.scope_html ? htmlToBullets(String(quotation.scope_html)) : scope.map((s) => s.item_text).filter(Boolean);
  const commercial = quotation.commercial_items || [];
  const payments = quotation.payment_terms || [];
  const timeline = quotation.timeline || [];
  const terms = quotation.key_terms || [];
  const taxRate = Number(quotation.tax_rate) || 0;

  let totalDays = 0;
  timeline.forEach((row) => {
    const dur = Number(row.estimated_duration) || 0;
    const unit = String(row.unit || 'Days').toLowerCase();
    if (unit.startsWith('day') || unit.includes('working')) totalDays += dur;
  });

  return (
    <div className="quotation-print mx-auto max-w-3xl bg-white px-6 py-8 text-[13px] leading-relaxed text-neutral-900 print:max-w-none print:px-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900">Quotation</h1>
          <div className="mt-2 h-1 w-28 bg-[#E85A1C]" />
        </div>
        <div className="h-10 shrink-0">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={companyName} className="h-10 w-auto max-w-[10rem] object-contain object-right" />
          ) : (
            <p className="text-right text-sm font-semibold tracking-wide">{companyName}</p>
          )}
        </div>
      </div>

      <p className="mt-4 text-sm text-neutral-600">
        {line(qSettings?.footer_text) ||
          'This quotation outlines the proposed scope, commercials, payment terms and timeline for your project.'}
      </p>

      {/* Meta grid */}
      <div className="mt-5 grid grid-cols-2 border border-neutral-200 text-sm">
        <div className="border-b border-r border-neutral-200 px-3 py-2">
          <p className="text-[11px] font-semibold text-neutral-500">Quotation No.</p>
          <p className="mt-0.5 font-medium">{quotation.quotation_number || 'DRAFT'}</p>
        </div>
        <div className="border-b border-neutral-200 px-3 py-2">
          <p className="text-[11px] font-semibold text-neutral-500">Date</p>
          <p className="mt-0.5 font-medium">{dateDMY(quotation.quotation_date)}</p>
        </div>
        <div className="border-r border-neutral-200 px-3 py-2">
          <p className="text-[11px] font-semibold text-neutral-500">Valid Until</p>
          <p className="mt-0.5 font-medium">{dateDMY(quotation.valid_until) || '—'}</p>
        </div>
        <div className="px-3 py-2">
          <p className="text-[11px] font-semibold text-neutral-500">Currency</p>
          <p className="mt-0.5 font-medium">{currencyLabel(quotation.currency)}</p>
        </div>
      </div>

      {/* Parties */}
      <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <p className="font-semibold text-neutral-900">Prepared For:</p>
          <dl className="mt-2 space-y-1 text-sm">
            <div>
              <span className="font-semibold">Client: </span>
              {line(client.company_name || quotation.client_name) || '—'}
            </div>
            <div>
              <span className="font-semibold">Contact Person: </span>
              {line(client.contact_person) || '—'}
            </div>
            <div>
              <span className="font-semibold">Phone: </span>
              {line(client.phone) || '—'}
            </div>
            <div>
              <span className="font-semibold">Email: </span>
              {line(client.email) || '—'}
            </div>
            <div>
              <span className="font-semibold">Location: </span>
              {line(client.city || client.location || client.address) || '—'}
            </div>
          </dl>
        </div>
        <div>
          <p className="font-semibold text-neutral-900">Prepared By:</p>
          <dl className="mt-2 space-y-1 text-sm">
            <div>
              <span className="font-semibold">Company: </span>
              {companyName}
            </div>
            <div>
              <span className="font-semibold">Contact Person: </span>
              {line(company.contact_person || qSettings?.authorized_signatory) || 'Sudheer Uppuluri'}
            </div>
            <div>
              <span className="font-semibold">Phone: </span>
              {phone}
            </div>
            <div>
              <span className="font-semibold">Email: </span>
              {email}
            </div>
            <div>
              <span className="font-semibold">Website: </span>
              {website}
            </div>
          </dl>
        </div>
      </div>

      {/* PROJECT OVERVIEW */}
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Project Overview</h2>
        <table className="w-full border-collapse text-sm">
          <tbody>
            <tr>
              <th className="w-40 border border-neutral-200 bg-neutral-50 px-3 py-2 text-left font-semibold">Project Name</th>
              <td className="border border-neutral-200 px-3 py-2">
                {line(quotation.project_name_snapshot || quotation.project_name) || '—'}
              </td>
            </tr>
            <tr>
              <th className="border border-neutral-200 bg-neutral-50 px-3 py-2 text-left align-top font-semibold">
                Business Objective
              </th>
              <td className="border border-neutral-200 px-3 py-2 whitespace-pre-wrap">
                {line(quotation.business_objective) || '—'}
              </td>
            </tr>
            <tr>
              <th className="border border-neutral-200 bg-neutral-50 px-3 py-2 text-left font-semibold">
                Estimated Timeline
              </th>
              <td className="border border-neutral-200 px-3 py-2">{line(quotation.estimated_timeline) || '—'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {quotation.requirement_summary ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Requirement Summary</h2>
          <p className="whitespace-pre-wrap text-sm text-neutral-700">{quotation.requirement_summary}</p>
        </section>
      ) : null}

      {scopeBullets.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Scope of Work</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-neutral-700">
            {scopeBullets.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Commercial Proposal</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-neutral-100">
              <th className="border-b-2 border-[#E85A1C] px-2 py-2 text-center font-semibold">S.No</th>
              <th className="border-b-2 border-[#E85A1C] px-2 py-2 text-left font-semibold">Description</th>
              <th className="w-28 border-b-2 border-[#E85A1C] px-2 py-2 text-right font-semibold">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {commercial.map((item, index) => (
              <tr key={item.id || index} className="border-b border-neutral-200">
                <td className="px-2 py-2 text-center align-top">{index + 1}</td>
                <td className="px-2 py-2 align-top">{item.description}</td>
                <td className="px-2 py-2 text-right align-top">{amountPlain(item.amount)}</td>
              </tr>
            ))}
            <tr className="border-b border-neutral-200">
              <td className="px-2 py-2" />
              <td className="px-2 py-2">Subtotal</td>
              <td className="px-2 py-2 text-right">{amountPlain(quotation.subtotal)}</td>
            </tr>
            {Number(quotation.discount) > 0 ? (
              <tr className="border-b border-neutral-200">
                <td className="px-2 py-2" />
                <td className="px-2 py-2">Discount</td>
                <td className="px-2 py-2 text-right">{amountPlain(quotation.discount)}</td>
              </tr>
            ) : null}
            {Number(quotation.tax_amount) > 0 ? (
              <tr className="border-b border-neutral-200">
                <td className="px-2 py-2" />
                <td className="px-2 py-2">GST @ {taxRate}% / Applicable Rate</td>
                <td className="px-2 py-2 text-right">{amountPlain(quotation.tax_amount)}</td>
              </tr>
            ) : null}
            <tr className="border-b border-neutral-200 font-semibold">
              <td className="px-2 py-2" />
              <td className="px-2 py-2">Total Project Cost</td>
              <td className="px-2 py-2 text-right">{amountPlain(quotation.grand_total)}</td>
            </tr>
          </tbody>
        </table>

        {exclusions.length > 0 ? (
          <div className="mt-4 border-l-4 border-[#E85A1C] bg-neutral-100 px-4 py-3 text-sm text-neutral-700">
            <span className="font-semibold">Exclusions: </span>
            {exclusions.map((e) => e.toLowerCase()).join(', ')} are excluded unless specifically mentioned.
          </div>
        ) : null}
      </section>

      {payments.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Payment Terms</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-neutral-100">
                <th className="border-b-2 border-[#E85A1C] px-2 py-2 text-left font-semibold">Milestone</th>
                <th className="w-28 border-b-2 border-[#E85A1C] px-2 py-2 text-left font-semibold">Payment</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((term, index) => (
                <tr key={term.id || index} className="border-b border-neutral-200">
                  <td className="px-2 py-2">{term.milestone}</td>
                  <td className="px-2 py-2">
                    {String(term.payment_type) === 'percentage' ? `${term.payment_value}%` : amountPlain(term.payment_value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {timeline.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Timeline</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-neutral-100">
                <th className="border-b-2 border-[#E85A1C] px-2 py-2 text-left font-semibold">Phase</th>
                <th className="w-40 border-b-2 border-[#E85A1C] px-2 py-2 text-left font-semibold">Estimated Duration</th>
              </tr>
            </thead>
            <tbody>
              {timeline.map((row, index) => (
                <tr key={row.id || index} className="border-b border-neutral-200">
                  <td className="px-2 py-2">{row.phase}</td>
                  <td className="px-2 py-2">
                    {row.estimated_duration} {row.unit || 'Days'}
                  </td>
                </tr>
              ))}
              <tr className="border-b border-neutral-200 font-semibold">
                <td className="px-2 py-2">Total Estimated Duration</td>
                <td className="px-2 py-2">
                  {totalDays > 0 ? `${totalDays} Working Days` : line(quotation.estimated_timeline) || '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {terms.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-900">Key Terms</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-neutral-700">
            {terms.map((term, index) => (
              <li key={term.id || index}>{term.term_text}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 text-center text-sm text-neutral-800">
        Thank you for choosing <span className="font-semibold">{companyName}</span>
      </p>

      <footer className="mt-10 border-t border-neutral-200 pt-3 text-xs text-neutral-500 print:fixed print:bottom-6 print:left-8 print:right-8">
        <div className="flex justify-between">
          <span>{email}</span>
          <span>{phone}</span>
        </div>
        <p className="mt-1 text-center text-[11px]">{address}</p>
      </footer>
    </div>
  );
}
