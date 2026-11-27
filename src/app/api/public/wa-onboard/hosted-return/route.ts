import { NextResponse } from 'next/server';
import { checkRateLimit, getRateLimitIdentifier } from '@/lib/security/rateLimiter';
import { completeAnonymousHostedSignup } from '@/lib/whatsapp-provider/services/partner-import';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const identifier = getRateLimitIdentifier(request);
  const rateLimit = checkRateLimit(`wa_hosted_return:${identifier}`, { maxRequests: 8, windowMs: 60 * 60 * 1000 });
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: 'Too many connection attempts. Please try again later.' }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  try {
    const result = await completeAnonymousHostedSignup({
      code: body.code ? String(body.code) : undefined,
      accessToken: body.accessToken ? String(body.accessToken) : undefined,
      wabaId: body.wabaId ? String(body.wabaId) : undefined,
      phoneNumberId: body.phoneNumberId ? String(body.phoneNumberId) : undefined,
      businessId: body.businessId ? String(body.businessId) : undefined,
      mode: body.mode === 'existing' ? 'existing' : 'new',
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'WhatsApp connection failed' }, { status: 400 });
  }
}
