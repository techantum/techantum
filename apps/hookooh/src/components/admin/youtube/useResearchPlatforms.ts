'use client';

import { useEffect, useMemo, useState } from 'react';
import { yt } from '@/components/admin/youtube/YoutubeFrame';
import { fallbackCatalogPlatforms, type CatalogPlatform } from '@/lib/research/platform-types';
import { asPlatform, type ResearchPlatform } from '@/lib/research/platforms';

type Options = {
  selectableOnly?: boolean;
  enabledOnly?: boolean;
  admin?: boolean;
};

function cacheKey(options: Options) {
  if (options.admin) return 'hookooh_platforms_admin';
  if (options.selectableOnly) return 'hookooh_platforms_selectable';
  return 'hookooh_platforms_enabled';
}

function readCache(key: string): CatalogPlatform[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; rows?: CatalogPlatform[] };
    if (!parsed?.rows?.length) return null;
    if (parsed.at && Date.now() - parsed.at > 5 * 60_000) return null;
    return parsed.rows;
  } catch {
    return null;
  }
}

function writeCache(key: string, rows: CatalogPlatform[]) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), rows }));
  } catch {
    /* ignore quota */
  }
}

export function useResearchPlatforms(options: Options = {}) {
  const selectableOnly = Boolean(options.selectableOnly);
  const enabledOnly = options.enabledOnly !== false || selectableOnly;
  const admin = Boolean(options.admin);
  const key = cacheKey({ admin, selectableOnly, enabledOnly });
  const cached = readCache(key);
  const initial = cached?.length
    ? cached
    : fallbackCatalogPlatforms().filter((row) => (selectableOnly ? row.selectable : enabledOnly ? row.enabled : true));
  const [rows, setRows] = useState<CatalogPlatform[]>(initial);
  const [loading, setLoading] = useState(!cached?.length);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (admin) {
      /* Super Admin sees the full catalog. */
    } else if (selectableOnly) {
      params.set('selectable', '1');
    } else if (enabledOnly) {
      params.set('enabled', '1');
    }
    const query = params.toString();
    yt(`platforms${query ? `?${query}` : ''}`)
      .then((body) => {
        if (cancelled) return;
        const next = Array.isArray(body?.rows) ? body.rows as CatalogPlatform[] : fallbackCatalogPlatforms();
        const rowsNext = next.length ? next : fallbackCatalogPlatforms();
        setRows(rowsNext);
        writeCache(key, rowsNext);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        if (!cached?.length) {
          setRows(fallbackCatalogPlatforms().filter((row) => (selectableOnly ? row.selectable : enabledOnly ? row.enabled : true)));
        }
        setError(err instanceof Error ? err.message : 'Could not load platforms');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [admin, enabledOnly, key, selectableOnly]);

  const codes = useMemo(
    () => rows.map((row) => asPlatform(row.code)).filter((code, index, list) => list.indexOf(code) === index) as ResearchPlatform[],
    [rows]
  );

  return { platforms: rows, codes, loading, error, setPlatforms: setRows };
}
