import { NextResponse } from 'next/server';
import { getQuotation, persistQuotationPdf, quotationPdfFilename } from '@/lib/finance/quotations';
import { verifyQuotationShareToken } from '@/lib/finance/quotation-pdf';
import { absoluteFinancePath } from '@/lib/finance/storage';
import { streamFileResponse } from '@/lib/finance/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Public PDF download for WhatsApp / email sharing (token-gated). */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const token = url.searchParams.get('t') || '';
    if (!verifyQuotationShareToken(id, token)) {
      return NextResponse.json({ error: 'Invalid or expired share link' }, { status: 403 });
    }

    const existing = await getQuotation(id);
    if (existing.status === 'draft' && !existing.quotation_number) {
      return NextResponse.json({ error: 'Quotation is not ready to share' }, { status: 400 });
    }

    const detail = await persistQuotationPdf(id);
    if (!detail.pdf_path) {
      return NextResponse.json({ error: 'Could not generate PDF' }, { status: 500 });
    }

    return streamFileResponse(
      absoluteFinancePath(detail.pdf_path),
      quotationPdfFilename(detail),
      'application/pdf',
      url.searchParams.get('download') === '1' ? 'attachment' : 'inline'
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
