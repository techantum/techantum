'use client';

import { useEffect, useState } from 'react';
import AdminAlert from '@/components/admin/AdminAlert';
import AdminButton from '@/components/admin/AdminButton';
import { yt } from '@/components/admin/youtube/YoutubeFrame';
import { partnerInput } from '@/components/partner/PartnerUi';

export default function MetaPlatformConfig({ variant }: { variant: 'facebook' | 'instagram' | 'meta_ads' }) {
  const [settings, setSettings] = useState<Record<string, any> | null>(null);
  const [metaSecret, setMetaSecret] = useState('');
  const [metaAdsToken, setMetaAdsToken] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState('');

  const title = variant === 'instagram' ? 'Instagram' : variant === 'meta_ads' ? 'Meta Ads' : 'Facebook';

  const load = async () => {
    setSettings(await yt('settings'));
  };

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  const save = async (extra: Record<string, unknown> = {}, action = 'save') => {
    setError('');
    setMessage('');
    setPending(action);
    try {
      const saved = await yt('settings', {
        method: 'PATCH',
        body: JSON.stringify({
          default_import_limit: Number(settings?.defaultImportLimit),
          max_import_limit: Number(settings?.maxImportLimit),
          default_sort: settings?.defaultSort,
          meta_app_id: settings?.metaAppId,
          meta_app_secret: metaSecret,
          meta_ads_token: metaAdsToken,
          ...extra,
        }),
      });
      setSettings(saved);
      setMetaSecret('');
      setMetaAdsToken('');
      setMessage(`${title} credentials saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Meta credentials');
    } finally {
      setPending('');
    }
  };

  const testMeta = async () => {
    setError('');
    setMessage('');
    setPending('test-meta');
    try {
      const body = await yt('settings/test-meta', { method: 'POST', body: '{}' });
      setMessage(body.message || 'Meta Graph connected.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Meta connection test failed');
      await load().catch(() => undefined);
    } finally {
      setPending('');
    }
  };

  if (!settings && !error) return <p className="text-sm text-slate-500">Loading {title} configuration…</p>;

  return (
    <div className="space-y-5">
      {error ? <AdminAlert variant="error">{error}</AdminAlert> : null}
      {message ? <AdminAlert>{message}</AdminAlert> : null}

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Connection & Authentication</h2>
        <p className="mt-1 text-sm text-slate-500">
          {variant === 'facebook'
            ? 'Own-page clicks, views, likes, comments, and ads need a Page token. Competitor Page Public Content Access is separate and may require Meta approval.'
            : variant === 'instagram'
              ? 'Professional Instagram accounts connect through Meta. Private/personal competitor accounts are not available via official APIs.'
              : 'Meta Ads uses App credentials and an ads-capable token. Do not mark this operational until Ad Library workflows are shipped.'}
        </p>
        <p className="mt-3 text-sm text-slate-600">
          Facebook Login: <span className="font-semibold">{settings?.facebookLoginConfigured ? 'Ready' : 'App secret missing'}</span>
          {settings?.metaAdsTokenConfigured ? ' · Ads token saved' : ''}
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium">
            Meta App ID
            <input className={`${partnerInput} mt-1.5`} value={settings?.metaAppId || ''} onChange={(event) => setSettings({ ...settings, metaAppId: event.target.value })} placeholder="From Meta Developer → App settings" />
          </label>
          <label className="text-sm font-medium">
            Meta App Secret
            <input type="password" autoComplete="off" className={`${partnerInput} mt-1.5`} value={metaSecret} onChange={(event) => setMetaSecret(event.target.value)} placeholder={settings?.metaAppSecretConfigured ? 'Enter new secret or leave blank' : 'Required for Connect Facebook Page'} />
          </label>
          <label className="text-sm font-medium md:col-span-2">
            Page or ads access token (optional)
            <input type="password" autoComplete="off" className={`${partnerInput} mt-1.5`} value={metaAdsToken} onChange={(event) => setMetaAdsToken(event.target.value)} placeholder={settings?.metaAdsTokenConfigured ? 'Enter new token or leave blank' : 'System user or ads token with pages_read_engagement and ads_read'} />
          </label>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Valid OAuth Redirect URI in Meta: <span className="font-mono text-slate-700">{settings?.metaOAuthRedirect}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <AdminButton variant="primary" loading={pending === 'save'} process="Saving settings…" onClick={() => void save()}>Save Meta credentials</AdminButton>
          <AdminButton loading={pending === 'test-meta'} process="Testing Meta Graph…" onClick={() => void testMeta()}>Test connection</AdminButton>
          <AdminButton loading={pending === 'clear-meta'} process="Removing Meta secret…" onClick={() => void save({ clear_meta_secret: true, meta_app_secret: '' }, 'clear-meta')}>Remove app secret</AdminButton>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Account Discovery & Research</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          {variant === 'facebook' ? (
            <>
              <li>Authorized Page connection — Available</li>
              <li>Direct Page URL — Available</li>
              <li>Page posts import — Available for connected Pages</li>
              <li>Competitor Page Public Content Access — Approval required</li>
            </>
          ) : variant === 'instagram' ? (
            <>
              <li>Professional account connection — Available via Meta</li>
              <li>Profile URL validation — Available</li>
              <li>Posts / Reels import — Where permitted</li>
              <li>Private / personal competitor accounts — Not supported</li>
            </>
          ) : (
            <>
              <li>Ad Library creative research — Configuration pending</li>
              <li>Competitor ads import — Not operational yet</li>
            </>
          )}
        </ul>
      </section>
    </div>
  );
}
