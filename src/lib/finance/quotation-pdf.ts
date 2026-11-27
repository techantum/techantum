import PDFDocument from 'pdfkit';
import { createHmac } from 'crypto';
import { existsSync } from 'fs';
import path from 'path';
import { q } from './db';
import { formatINR, toCents } from './money';
import type { Quotation, QuotationSettings } from './quotation-types';
import type { FinanceSettings } from './settings';
import { absoluteFinancePath } from './storage';

const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

const ORANGE = '#E85A1C';
const INK = '#111111';
const MUTED = '#555555';
const RULE = '#D4D4D8';
const HEAD_BG = '#F4F4F5';
const BOX_BG = '#F4F4F5';

function amountPlain(value: unknown) {
  try {
    return formatINR(toCents(value), false).replace(/\.00$/, '');
  } catch {
    return '0';
  }
}

function dateDMY(value: unknown) {
  const text = String(value ?? '').trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return text;
}

function currencyLabel(code: unknown) {
  const c = String(code || 'INR').toUpperCase();
  if (c === 'INR') return 'Indian Rupees (₹)';
  return c;
}

function tryImage(pathValue: string | null | undefined) {
  if (!pathValue) return null;
  try {
    const full = absoluteFinancePath(pathValue);
    return existsSync(full) ? full : null;
  } catch {
    return null;
  }
}

function cmsLogoFile(logoUrl: string | null | undefined) {
  if (!logoUrl) return null;
  try {
    const pathname = logoUrl.startsWith('http') ? new URL(logoUrl).pathname : logoUrl;
    const rel = pathname.replace(/^\/+/, '');
    const root = path.resolve(process.cwd(), 'public');
    const full = path.resolve(root, rel);
    if (full !== root && !full.startsWith(`${root}${path.sep}`)) return null;
    return existsSync(full) ? full : null;
  } catch {
    return null;
  }
}

async function loadSiteBranding() {
  try {
    const { rows } = await q<{
      company_name: string | null;
      logo_url: string | null;
      phone: string | null;
      email: string | null;
      address: string | null;
    }>(undefined, 'SELECT company_name, logo_url, phone, email, address FROM site_branding WHERE id = 1');
    return rows[0] || null;
  } catch {
    return null;
  }
}

function asList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) =>
      typeof v === 'string'
        ? v
        : String((v as { item_text?: string; term_text?: string })?.item_text || (v as { term_text?: string })?.term_text || '')
    )
    .filter(Boolean);
}

function stripHtml(raw: string) {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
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
    .map((line) => line.replace(/^\d+(\.\d+)*\.\s*/, '').trim())
    .filter(Boolean);
}

function numLabel(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value ?? '');
  return String(Math.round(n * 100) / 100).replace(/\.0$/, '');
}

export function quotationShareToken(quotationId: string) {
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || process.env.DATABASE_URL || 'techantum';
  return createHmac('sha256', secret).update(`quotation-pdf:${quotationId}`).digest('hex').slice(0, 40);
}

export function verifyQuotationShareToken(quotationId: string, token: string) {
  if (!token) return false;
  const expected = quotationShareToken(quotationId);
  return expected === token;
}

/**
 * Clean client-facing quotation PDF — compact, no empty pages, logo only on first page.
 */
export async function generateQuotationPdf(
  quotation: Quotation,
  settings: FinanceSettings,
  qSettings: QuotationSettings
): Promise<Buffer> {
  const branding = await loadSiteBranding();
  const company = (quotation.company_snapshot || {}) as Record<string, unknown>;
  const client = (quotation.client_snapshot || {}) as Record<string, unknown>;
  const companyName = String(company.company_name || branding?.company_name || settings.company_name || 'Techantum Solutions');
  const email = String(company.email || branding?.email || settings.email || 'info@techantum.com');
  const phone = String(company.phone || branding?.phone || settings.phone || '+91 9951085555');
  const address = String(
    company.address ||
      branding?.address ||
      settings.registered_address ||
      settings.billing_address ||
      'Plot no 118, 3rd Floor, Brundavanam, Road no 3 Kakatiya Hills, Guttala Begumpet, Madhapur, Jubilee Hills, Hyderabad, Telangana - 500033, India.'
  );
  const website = String(company.website || settings.website || 'techantum.com').replace(/^https?:\/\//, '');
  const logoFile =
    (qSettings.show_logo !== false ? tryImage(qSettings.logo_path) : null) ||
    cmsLogoFile(branding?.logo_url) ||
    (settings.show_logo ? tryImage(settings.logo_path) : null) ||
    tryImage(String(company.logo_path || '')) ||
    (existsSync(path.resolve(process.cwd(), 'public/uploads/cms/image-1785916185887.png'))
      ? path.resolve(process.cwd(), 'public/uploads/cms/image-1785916185887.png')
      : null);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      // Keep bottom margin low so footers can sit in the reserved band without PDFKit auto-adding pages.
      margins: { top: 40, bottom: 18, left: 42, right: 42 },
      bufferPages: true,
      autoFirstPage: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const useDejaVu = existsSync(FONT) && existsSync(FONT_BOLD);
    if (useDejaVu) {
      doc.registerFont('Body', FONT);
      doc.registerFont('BodyBold', FONT_BOLD);
    }
    const regular = useDejaVu ? 'Body' : 'Helvetica';
    const bold = useDejaVu ? 'BodyBold' : 'Helvetica-Bold';

    const left = 42;
    const right = doc.page.width - 42;
    const width = right - left;
    const footerReserve = 52;
    const contentBottom = () => doc.page.height - footerReserve;

    let y = 40;

    const newPage = () => {
      doc.addPage();
      // Continuation pages: small text header only — no logo (avoids overlap).
      doc.font(regular).fontSize(8).fillColor('#9CA3AF');
      doc.text(companyName, left, 28, { lineBreak: false });
      doc.text(String(quotation.quotation_number || 'Quotation'), right - 160, 28, {
        width: 160,
        align: 'right',
        lineBreak: false,
      });
      doc.moveTo(left, 40).lineTo(right, 40).strokeColor(RULE).lineWidth(0.5).stroke();
      y = 48;
    };

    const ensureSpace = (needed: number) => {
      if (y + needed <= contentBottom()) return;
      newPage();
    };

    const sectionHeading = (title: string) => {
      ensureSpace(28);
      y += 6;
      doc.font(bold).fontSize(11).fillColor(INK).text(title.toUpperCase(), left, y);
      y += 16;
    };

    const writeWrapped = (text: string, x: number, startY: number, maxW: number, opts?: { font?: string; size?: number; color?: string }) => {
      doc.font(opts?.font || regular).fontSize(opts?.size || 9).fillColor(opts?.color || MUTED);
      const h = doc.heightOfString(text, { width: maxW });
      doc.text(text, x, startY, { width: maxW });
      return h;
    };

    // ---- First page header ----
    doc.font(bold).fontSize(24).fillColor(INK).text('Quotation', left, y);
    if (logoFile) {
      try {
        doc.image(logoFile, right - 120, y - 2, { fit: [120, 34], align: 'right' });
      } catch {
        /* skip broken logo */
      }
    }
    y += 32;
    doc.moveTo(left, y).lineTo(left + 100, y).strokeColor(ORANGE).lineWidth(3).stroke();
    y += 12;

    const intro = 'This quotation outlines the proposed scope, commercials, payment terms and timeline for your project.';
    y += writeWrapped(intro, left, y, width, { size: 9 }) + 12;

    // Meta grid 2×2
    const cellW = width / 2;
    const metaRows: [[string, string], [string, string]][] = [
      [
        ['Quotation No.', String(quotation.quotation_number || 'DRAFT')],
        ['Date', dateDMY(quotation.quotation_date)],
      ],
      [
        ['Valid Until', dateDMY(quotation.valid_until) || '—'],
        ['Currency', currencyLabel(quotation.currency)],
      ],
    ];
    metaRows.forEach((pair) => {
      const rowH = 40;
      ensureSpace(rowH);
      pair.forEach(([label, value], idx) => {
        const x = left + idx * cellW;
        doc.rect(x, y, cellW, rowH).strokeColor(RULE).lineWidth(0.6).stroke();
        doc.font(bold).fontSize(8).fillColor(MUTED).text(label, x + 8, y + 6, { width: cellW - 16, lineBreak: false });
        doc.font(regular).fontSize(10).fillColor(INK).text(value, x + 8, y + 20, { width: cellW - 16, lineBreak: false });
      });
      y += rowH;
    });
    y += 14;

    // Prepared For / By
    const colW = (width - 16) / 2;
    ensureSpace(90);
    doc.font(bold).fontSize(10).fillColor(INK).text('Prepared For:', left, y);
    doc.font(bold).fontSize(10).fillColor(INK).text('Prepared By:', left + colW + 16, y);
    y += 14;

    const forLines: [string, string][] = [
      ['Client', String(client.company_name || quotation.client_name || '—')],
      ['Contact Person', String(client.contact_person || '—')],
      ['Phone', String(client.phone || '—')],
      ['Email', String(client.email || '—')],
      ['Location', String(client.city || client.location || client.address || '—')],
    ];
    const byLines: [string, string][] = [
      ['Company', companyName],
      ['Contact Person', String(company.contact_person || qSettings.authorized_signatory || 'Sudheer Uppuluri')],
      ['Phone', phone],
      ['Email', email],
      ['Website', website],
    ];

    let leftY = y;
    let rightY = y;
    for (let i = 0; i < Math.max(forLines.length, byLines.length); i += 1) {
      if (forLines[i]) {
        const [label, value] = forLines[i];
        doc.font(bold).fontSize(8.5).fillColor(INK);
        const labelText = `${label}: `;
        const lw = doc.widthOfString(labelText);
        doc.text(labelText, left, leftY, { lineBreak: false });
        const h = writeWrapped(value, left + lw, leftY, colW - lw - 4, { size: 8.5 });
        leftY += Math.max(13, h + 2);
      }
      if (byLines[i]) {
        const [label, value] = byLines[i];
        doc.font(bold).fontSize(8.5).fillColor(INK);
        const labelText = `${label}: `;
        const lw = doc.widthOfString(labelText);
        doc.text(labelText, left + colW + 16, rightY, { lineBreak: false });
        const h = writeWrapped(value, left + colW + 16 + lw, rightY, colW - lw - 4, { size: 8.5 });
        rightY += Math.max(13, h + 2);
      }
    }
    y = Math.max(leftY, rightY) + 10;

    // PROJECT OVERVIEW
    sectionHeading('Project Overview');
    const overviewRows: [string, string][] = [
      ['Project Name', String(quotation.project_name_snapshot || quotation.project_name || '—')],
      ['Business Objective', String(quotation.business_objective || '—')],
      ['Estimated Timeline', String(quotation.estimated_timeline || '—')],
    ];
    const labelCol = 120;
    overviewRows.forEach(([label, value]) => {
      doc.font(regular).fontSize(9);
      const h = Math.max(24, doc.heightOfString(value, { width: width - labelCol - 14 }) + 12);
      ensureSpace(h);
      const rowTop = y;
      doc.rect(left, rowTop, width, h).strokeColor(RULE).lineWidth(0.5).stroke();
      doc.moveTo(left + labelCol, rowTop).lineTo(left + labelCol, rowTop + h).strokeColor(RULE).lineWidth(0.5).stroke();
      doc.font(bold).fontSize(8.5).fillColor(INK).text(label, left + 6, rowTop + 6, { width: labelCol - 12 });
      writeWrapped(value, left + labelCol + 6, rowTop + 6, width - labelCol - 12, { size: 8.5 });
      y += h;
    });

    // REQUIREMENT SUMMARY
    if (quotation.requirement_summary) {
      sectionHeading('Requirement Summary');
      const text = String(quotation.requirement_summary);
      doc.font(regular).fontSize(9);
      const h = doc.heightOfString(text, { width });
      ensureSpace(h + 4);
      writeWrapped(text, left, y, width, { size: 9 });
      y += h + 6;
    }

    // SCOPE OF WORK
    let scopeBullets = htmlToBullets(String(quotation.scope_html || ''));
    if (!scopeBullets.length) {
      scopeBullets = (quotation.scope_items || []).map((s) => String(s.item_text || '')).filter(Boolean);
    }
    if (scopeBullets.length) {
      sectionHeading('Scope of Work');
      scopeBullets.forEach((line) => {
        const bullet = `•  ${line}`;
        doc.font(regular).fontSize(8.5);
        const h = doc.heightOfString(bullet, { width: width - 2 });
        ensureSpace(h + 3);
        writeWrapped(bullet, left, y, width, { size: 8.5 });
        y += h + 3;
      });
    }

    // COMMERCIAL PROPOSAL
    sectionHeading('Commercial Proposal');
    const snoW = 40;
    const amtW = 100;
    const descW = width - snoW - amtW;

    const drawTableHead = (cols: { label: string; x: number; w: number; align?: 'left' | 'right' | 'center' }[]) => {
      ensureSpace(24);
      doc.rect(left, y, width, 20).fill(HEAD_BG);
      doc.font(bold).fontSize(8.5).fillColor(INK);
      cols.forEach((c) => {
        doc.text(c.label, c.x, y + 5, { width: c.w, align: c.align || 'left', lineBreak: false });
      });
      y += 20;
      doc.moveTo(left, y).lineTo(right, y).strokeColor(ORANGE).lineWidth(1.2).stroke();
    };

    drawTableHead([
      { label: 'S.No', x: left + 4, w: snoW - 8, align: 'center' },
      { label: 'Description', x: left + snoW + 4, w: descW - 8 },
      { label: 'Amount (₹)', x: left + snoW + descW + 4, w: amtW - 8, align: 'right' },
    ]);

    (quotation.commercial_items || []).forEach((item, index) => {
      const desc = String(item.description || '');
      doc.font(regular).fontSize(9);
      const h = Math.max(22, doc.heightOfString(desc, { width: descW - 10 }) + 10);
      ensureSpace(h);
      const rowTop = y;
      doc.fillColor(INK).text(String(index + 1), left + 4, rowTop + 5, { width: snoW - 8, align: 'center', lineBreak: false });
      writeWrapped(desc, left + snoW + 4, rowTop + 5, descW - 10, { size: 9, color: INK });
      doc.font(regular).fontSize(9).fillColor(INK).text(amountPlain(item.amount), left + snoW + descW + 4, rowTop + 5, {
        width: amtW - 8,
        align: 'right',
        lineBreak: false,
      });
      y += h;
      doc.moveTo(left, y).lineTo(right, y).strokeColor(RULE).lineWidth(0.4).stroke();
    });

    const taxRate = Number(quotation.tax_rate) || 0;
    const summaryRows: [string, string, boolean?][] = [
      ['Subtotal', amountPlain(quotation.subtotal)],
      Number(quotation.discount) > 0 ? ['Discount', amountPlain(quotation.discount)] : null,
      Number(quotation.tax_amount) > 0 ? [`GST @ ${taxRate}% / Applicable Rate`, amountPlain(quotation.tax_amount)] : null,
      ['Total Project Cost', amountPlain(quotation.grand_total), true],
    ].filter(Boolean) as [string, string, boolean?][];

    summaryRows.forEach(([label, value, strong]) => {
      ensureSpace(20);
      doc.font(strong ? bold : regular).fontSize(9).fillColor(INK);
      doc.text(label, left + snoW + 4, y + 4, { width: descW - 8 });
      doc.text(value, left + snoW + descW + 4, y + 4, { width: amtW - 8, align: 'right', lineBreak: false });
      y += 20;
      doc.moveTo(left, y).lineTo(right, y).strokeColor(RULE).lineWidth(0.4).stroke();
    });
    y += 10;

    // Exclusions
    const exclusions = asList(quotation.exclusions);
    if (exclusions.length) {
      const boxText =
        exclusions.length > 2
          ? `Exclusions: ${exclusions.slice(0, -1).join(', ').toLowerCase()}, and ${exclusions[exclusions.length - 1].toLowerCase()} are excluded unless specifically mentioned.`
          : `Exclusions: ${exclusions.join(', ')} are excluded unless specifically mentioned.`;
      doc.font(regular).fontSize(8.5);
      const boxH = doc.heightOfString(boxText, { width: width - 24 }) + 14;
      ensureSpace(boxH + 6);
      doc.rect(left, y, width, boxH).fill(BOX_BG);
      doc.rect(left, y, 3, boxH).fill(ORANGE);
      writeWrapped(boxText, left + 12, y + 7, width - 24, { size: 8.5 });
      y += boxH + 10;
    }

    // PAYMENT TERMS
    const payments = quotation.payment_terms || [];
    if (payments.length) {
      sectionHeading('Payment Terms');
      const milW = width - 100;
      const payW = 100;
      drawTableHead([
        { label: 'Milestone', x: left + 6, w: milW - 10 },
        { label: 'Payment', x: left + milW + 4, w: payW - 8 },
      ]);
      payments.forEach((term) => {
        const milestone = String(term.milestone || '');
        const value =
          String(term.payment_type) === 'percentage' ? `${numLabel(term.payment_value)}%` : amountPlain(term.payment_value);
        doc.font(regular).fontSize(9);
        const h = Math.max(20, doc.heightOfString(milestone, { width: milW - 10 }) + 8);
        ensureSpace(h);
        writeWrapped(milestone, left + 6, y + 4, milW - 10, { size: 9, color: INK });
        doc.font(regular).fontSize(9).fillColor(INK).text(value, left + milW + 4, y + 4, { width: payW - 8, lineBreak: false });
        y += h;
        doc.moveTo(left, y).lineTo(right, y).strokeColor(RULE).lineWidth(0.4).stroke();
      });
      y += 8;
    }

    // TIMELINE
    const timeline = quotation.timeline || [];
    if (timeline.length) {
      sectionHeading('Timeline');
      const phaseW = width - 140;
      const durW = 140;
      drawTableHead([
        { label: 'Phase', x: left + 6, w: phaseW - 10 },
        { label: 'Estimated Duration', x: left + phaseW + 4, w: durW - 8 },
      ]);
      let totalDays = 0;
      timeline.forEach((row) => {
        const phase = String(row.phase || '');
        const dur = Number(row.estimated_duration) || 0;
        const unit = String(row.unit || 'Days');
        if (unit.toLowerCase().startsWith('day') || unit.toLowerCase().includes('working')) totalDays += dur;
        const durText = `${dur} ${unit}`.replace(/\s+/g, ' ').trim();
        doc.font(regular).fontSize(9);
        const h = Math.max(20, doc.heightOfString(phase, { width: phaseW - 10 }) + 8);
        ensureSpace(h);
        writeWrapped(phase, left + 6, y + 4, phaseW - 10, { size: 9, color: INK });
        doc.font(regular).fontSize(9).fillColor(INK).text(durText, left + phaseW + 4, y + 4, {
          width: durW - 8,
          lineBreak: false,
        });
        y += h;
        doc.moveTo(left, y).lineTo(right, y).strokeColor(RULE).lineWidth(0.4).stroke();
      });
      const totalText = totalDays > 0 ? `${totalDays} Working Days` : String(quotation.estimated_timeline || '—');
      ensureSpace(22);
      doc.font(bold).fontSize(9).fillColor(INK);
      doc.text('Total Estimated Duration', left + 6, y + 4, { width: phaseW - 10 });
      doc.text(totalText, left + phaseW + 4, y + 4, { width: durW - 8, lineBreak: false });
      y += 22;
      doc.moveTo(left, y).lineTo(right, y).strokeColor(RULE).lineWidth(0.4).stroke();
      y += 8;
    }

    // KEY TERMS
    const terms = (quotation.key_terms || []).map((t) => String(t.term_text || '')).filter(Boolean);
    if (terms.length) {
      sectionHeading('Key Terms');
      terms.forEach((line) => {
        const bullet = `•  ${line}`;
        doc.font(regular).fontSize(8.5);
        const h = doc.heightOfString(bullet, { width });
        ensureSpace(h + 3);
        writeWrapped(bullet, left, y, width, { size: 8.5 });
        y += h + 3;
      });
    }

    // Thank you — keep on same page when possible (never force a blank page)
    const thanks = 'Thank you for choosing ';
    doc.font(regular).fontSize(10);
    const thanksW = doc.widthOfString(thanks);
    doc.font(bold).fontSize(10);
    const brandW = doc.widthOfString(companyName);
    const thanksNeeded = 28;
    if (y + thanksNeeded > contentBottom()) {
      // Only break if thank-you truly won't fit; otherwise leave small gap.
      if (contentBottom() - y < 16) newPage();
    } else {
      y += 10;
    }
    const startX = left + Math.max(0, (width - thanksW - brandW) / 2);
    doc.font(regular).fontSize(10).fillColor(INK).text(thanks, startX, y, { lineBreak: false });
    doc.font(bold).text(companyName, startX + thanksW, y, { lineBreak: false });

    // Footers only — no logos on later pages.
    // Disable bottom margin while stamping so PDFKit never auto-adds blank pages.
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(range.start + i);
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 36;
      doc.save();
      doc.moveTo(left, footerY - 10).lineTo(right, footerY - 10).strokeColor(RULE).lineWidth(0.5).stroke();
      doc.font(regular).fontSize(7).fillColor(MUTED);
      doc.text(email, left, footerY, { width: width / 2 - 8, lineBreak: false, continued: false });
      doc.text(phone, left + width / 2, footerY, { width: width / 2, align: 'right', lineBreak: false });
      const shortAddress = address.length > 120 ? `${address.slice(0, 117)}…` : address;
      doc.font(regular).fontSize(6).fillColor('#6B7280').text(shortAddress, left, footerY + 11, {
        width,
        align: 'center',
        lineBreak: false,
        ellipsis: true,
      });
      doc.restore();
    }

    doc.end();
  });
}
