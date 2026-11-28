import { q } from '@/lib/finance/db';
import { FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { PLATFORM_COPY, asPlatform, type ResearchPlatform } from '@/lib/research/platforms';
import { isPredefinedPlatformCode, predefinedPlatform } from '@/lib/research/platform-definitions';
import {
  fallbackCatalogPlatforms,
  type CatalogPlatform,
  type IntegrationStatus,
} from '@/lib/research/platform-types';

export type { CatalogPlatform, IntegrationStatus } from '@/lib/research/platform-types';
export { fallbackCatalogPlatforms } from '@/lib/research/platform-types';

const STATUS_VALUES = new Set<IntegrationStatus>(['operational', 'awaiting', 'approval_required', 'unavailable']);

function clean(value: unknown, max: number) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (text.length > max) throw new FinanceValidationError('One of the fields is too long.');
  return text;
}

function codeOf(value: unknown) {
  const code = String(value || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!code || code.length < 2) throw new FinanceValidationError('Platform code is required.');
  if (code.length > 40) throw new FinanceValidationError('Platform code is too long.');
  return code;
}

function statusOf(value: unknown): IntegrationStatus {
  const raw = String(value || 'awaiting').trim().toLowerCase() as IntegrationStatus;
  if (!STATUS_VALUES.has(raw)) throw new FinanceValidationError('Invalid integration status.');
  return raw;
}

function shape(row: Record<string, unknown>): CatalogPlatform {
  const code = String(row.code || '');
  const definition = predefinedPlatform(code);
  const implemented = Boolean(definition?.implemented);
  const enabled = Boolean(row.enabled);
  const status = String(row.integration_status || definition?.defaultStatus || 'awaiting') as IntegrationStatus;
  const competitor = Boolean(row.competitor_research_capability);
  const contentFetch = Boolean(row.content_fetch_capability);
  return {
    id: String(row.id),
    code,
    name: String(row.name || definition?.name || code),
    description: (row.description as string | null) || definition?.description || null,
    category: String(row.category || definition?.category || 'social'),
    icon_key: (row.icon_key as string | null) || definition?.icon_key || code,
    icon_url: (row.icon_url as string | null) || null,
    enabled,
    integration_status: status,
    search_capability: Boolean(row.search_capability),
    direct_link_capability: Boolean(row.direct_link_capability),
    competitor_research_capability: competitor,
    content_fetch_capability: contentFetch,
    display_order: Number(row.display_order || definition?.defaults.display_order || 100),
    implemented,
    selectable: enabled && implemented && status === 'operational' && (competitor || contentFetch),
  };
}

const platformListCache = globalThis as typeof globalThis & {
  hookoohPlatformCatalog?: { at: number; rows: CatalogPlatform[] };
};

function bustPlatformCache() {
  platformListCache.hookoohPlatformCatalog = undefined;
}

export async function listCatalogPlatforms(opts?: { enabledOnly?: boolean; selectableOnly?: boolean }) {
  try {
    let platforms = platformListCache.hookoohPlatformCatalog?.rows;
    if (!platforms || Date.now() - (platformListCache.hookoohPlatformCatalog?.at || 0) > 30_000) {
      const { rows } = await q(
        undefined,
        `SELECT * FROM research_platform_catalog ORDER BY display_order ASC, name ASC`
      );
      platforms = rows.map((row) => shape(row as Record<string, unknown>));
      if (!platforms.length) platforms = fallbackCatalogPlatforms();
      platformListCache.hookoohPlatformCatalog = { at: Date.now(), rows: platforms };
    }
    if (opts?.selectableOnly) return platforms.filter((row) => row.selectable);
    if (opts?.enabledOnly) return platforms.filter((row) => row.enabled);
    return platforms;
  } catch {
    let platforms = fallbackCatalogPlatforms();
    if (opts?.selectableOnly) platforms = platforms.filter((row) => row.selectable);
    else if (opts?.enabledOnly) platforms = platforms.filter((row) => row.enabled);
    return platforms;
  }
}

export async function getCatalogPlatform(code: string) {
  const { rows } = await q(undefined, `SELECT * FROM research_platform_catalog WHERE code=$1`, [codeOf(code)]);
  if (!rows[0]) throw new FinanceNotFoundError('Platform not found.');
  return shape(rows[0] as Record<string, unknown>);
}

export async function assertPlatformSelectable(code: unknown) {
  const platform = asPlatform(code);
  const rows = await listCatalogPlatforms({ selectableOnly: true });
  if (!rows.some((row) => row.code === platform)) {
    throw new FinanceValidationError(`${PLATFORM_COPY[platform].label} research is not available right now.`);
  }
  return platform as ResearchPlatform;
}

export async function createCatalogPlatform(body: Record<string, unknown>) {
  const code = codeOf(body.code);
  if (!isPredefinedPlatformCode(code)) {
    throw new FinanceValidationError('Choose a recognized platform from the catalog. Custom platforms are not supported.');
  }
  const definition = predefinedPlatform(code)!;
  const name = clean(body.name, 80) || definition.name;
  try {
    const { rows } = await q(
      undefined,
      `INSERT INTO research_platform_catalog (
         code, name, description, category, icon_key, icon_url, enabled, integration_status,
         search_capability, direct_link_capability, competitor_research_capability, content_fetch_capability, display_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING *`,
      [
        code,
        name,
        clean(body.description, 500) || definition.description,
        clean(body.category, 40) || definition.category,
        clean(body.icon_key ?? body.iconKey, 40) || definition.icon_key,
        clean(body.icon_url ?? body.iconUrl, 500),
        body.enabled !== undefined ? Boolean(body.enabled) : definition.defaults.enabled,
        statusOf(body.integration_status ?? body.integrationStatus ?? definition.defaultStatus),
        body.search_capability !== undefined || body.searchCapability !== undefined
          ? Boolean(body.search_capability ?? body.searchCapability)
          : definition.defaults.search_capability,
        body.direct_link_capability !== undefined || body.directLinkCapability !== undefined
          ? Boolean(body.direct_link_capability ?? body.directLinkCapability)
          : definition.defaults.direct_link_capability,
        body.competitor_research_capability !== undefined || body.competitorResearchCapability !== undefined
          ? Boolean(body.competitor_research_capability ?? body.competitorResearchCapability)
          : definition.defaults.competitor_research_capability,
        body.content_fetch_capability !== undefined || body.contentFetchCapability !== undefined
          ? Boolean(body.content_fetch_capability ?? body.contentFetchCapability)
          : definition.defaults.content_fetch_capability,
        Number(body.display_order ?? body.displayOrder ?? definition.defaults.display_order) || definition.defaults.display_order,
      ]
    );
    bustPlatformCache();
    return shape(rows[0] as Record<string, unknown>);
  } catch (err) {
    if (err instanceof Error && /duplicate key|unique/i.test(err.message)) {
      throw new FinanceValidationError('That platform is already configured.');
    }
    throw err;
  }
}

export async function deleteCatalogPlatform(idOrCode: string) {
  const existing = await q(
    undefined,
    `SELECT * FROM research_platform_catalog WHERE id::text=$1 OR code=$1 LIMIT 1`,
    [String(idOrCode)]
  );
  if (!existing.rows[0]) throw new FinanceNotFoundError('Platform configuration not found.');
  const code = String(existing.rows[0].code || '');
  await q(undefined, `DELETE FROM research_platform_catalog WHERE id=$1`, [existing.rows[0].id]);
  bustPlatformCache();
  return { ok: true, code };
}

export async function updateCatalogPlatform(idOrCode: string, body: Record<string, unknown>) {
  const existing = await q(
    undefined,
    `SELECT * FROM research_platform_catalog WHERE id::text=$1 OR code=$1 LIMIT 1`,
    [String(idOrCode)]
  );
  if (!existing.rows[0]) throw new FinanceNotFoundError('Platform not found.');
  const current = existing.rows[0] as Record<string, unknown>;
  const name = body.name !== undefined ? clean(body.name, 80) : String(current.name);
  if (!name) throw new FinanceValidationError('Platform name is required.');
  const { rows } = await q(
    undefined,
    `UPDATE research_platform_catalog SET
       name=$2,
       description=$3,
       category=$4,
       icon_key=$5,
       icon_url=$6,
       enabled=$7,
       integration_status=$8,
       search_capability=$9,
       direct_link_capability=$10,
       competitor_research_capability=$11,
       content_fetch_capability=$12,
       display_order=$13,
       updated_at=NOW()
     WHERE id=$1
     RETURNING *`,
    [
      current.id,
      name,
      body.description !== undefined ? clean(body.description, 500) : current.description,
      body.category !== undefined ? (clean(body.category, 40) || 'social') : current.category,
      body.icon_key !== undefined || body.iconKey !== undefined
        ? (clean(body.icon_key ?? body.iconKey, 40) || current.icon_key)
        : current.icon_key,
      body.icon_url !== undefined || body.iconUrl !== undefined
        ? clean(body.icon_url ?? body.iconUrl, 500)
        : current.icon_url,
      body.enabled !== undefined ? Boolean(body.enabled) : Boolean(current.enabled),
      body.integration_status !== undefined || body.integrationStatus !== undefined
        ? statusOf(body.integration_status ?? body.integrationStatus)
        : statusOf(current.integration_status),
      body.search_capability !== undefined || body.searchCapability !== undefined
        ? Boolean(body.search_capability ?? body.searchCapability)
        : Boolean(current.search_capability),
      body.direct_link_capability !== undefined || body.directLinkCapability !== undefined
        ? Boolean(body.direct_link_capability ?? body.directLinkCapability)
        : Boolean(current.direct_link_capability),
      body.competitor_research_capability !== undefined || body.competitorResearchCapability !== undefined
        ? Boolean(body.competitor_research_capability ?? body.competitorResearchCapability)
        : Boolean(current.competitor_research_capability),
      body.content_fetch_capability !== undefined || body.contentFetchCapability !== undefined
        ? Boolean(body.content_fetch_capability ?? body.contentFetchCapability)
        : Boolean(current.content_fetch_capability),
      body.display_order !== undefined || body.displayOrder !== undefined
        ? Number(body.display_order ?? body.displayOrder ?? current.display_order) || 100
        : Number(current.display_order || 100),
    ]
  );
  bustPlatformCache();
  return shape(rows[0] as Record<string, unknown>);
}
