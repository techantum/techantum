export const META_WHATSAPP_ONBOARD_BASE = 'https://business.facebook.com/messaging/whatsapp/onboard/';

/** Standard Cloud API Embedded Signup. Existing WABA phone numbers stay selectable. */
export const META_HOSTED_EMBEDDED_SIGNUP_EXTRAS = {
  version: 'v4',
  sessionInfoVersion: '3',
  setup: {},
  featureType: '',
  features: [{ name: 'whatsapp_business_app_onboarding', enabled: false }],
} as const;

export function publicSiteOrigin() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://techantum.com'
  ).replace(/\/$/, '');
}

export function facebookLoginRedirectUri() {
  return `${publicSiteOrigin()}/auth/facebook`;
}

export function facebookSiteLoginUrl(input: {
  appId: string;
  graphVersion?: string;
  state: string;
  responseType?: 'code' | 'token';
}) {
  const url = new URL(`https://www.facebook.com/${input.graphVersion || 'v21.0'}/dialog/oauth`);
  url.searchParams.set('client_id', input.appId);
  url.searchParams.set('redirect_uri', facebookLoginRedirectUri());
  url.searchParams.set('state', input.state);
  url.searchParams.set('response_type', input.responseType || 'token');
  url.searchParams.set('scope', 'email,public_profile');
  return url;
}

export function zeroIntegrationOnboardingUrl(input: { appId: string; configId: string }) {
  const url = new URL(META_WHATSAPP_ONBOARD_BASE);
  url.searchParams.set('app_id', input.appId);
  url.searchParams.set('config_id', input.configId);
  return url;
}

export function metaHostedEmbeddedSignupUrl(input: {
  appId: string;
  configId: string;
  state?: string;
  mode?: 'new' | 'existing';
}) {
  const url = new URL(META_WHATSAPP_ONBOARD_BASE);
  url.searchParams.set('app_id', input.appId);
  url.searchParams.set('config_id', input.configId);
  url.searchParams.set('extras', JSON.stringify(META_HOSTED_EMBEDDED_SIGNUP_EXTRAS));
  url.searchParams.set('redirect_uri', facebookLoginRedirectUri());
  if (input.state) url.searchParams.set('state', input.state);
  return url;
}

export function facebookWhatsAppOauthUrl(input: { appId: string; graphVersion: string; state: string }) {
  const url = new URL(`https://www.facebook.com/${input.graphVersion || 'v21.0'}/dialog/oauth`);
  url.searchParams.set('client_id', input.appId);
  url.searchParams.set('redirect_uri', facebookLoginRedirectUri());
  url.searchParams.set('state', input.state);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'business_management,whatsapp_business_management,whatsapp_business_messaging');
  return url;
}
