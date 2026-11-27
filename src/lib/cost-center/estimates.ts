import { q, withFinanceTx, type DbClient } from '@/lib/finance/db';
import { FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { writeCostCenterAudit } from './audit';
import {
  calculateSystemHours,
  finalizeProjectCost,
  projectOperationalCost,
  resolveFinalHours,
  resourceLineCost,
} from './calculate';
import { overheadSnapshot } from './operational';
import { getEmployeeHourlyCost, getRoleRate, listRoleRates } from './rates';
import { getSettings } from './settings';
import {
  COMPLEXITIES,
  ESTIMATE_STATUSES,
  type Complexity,
  type Estimate,
  type EstimateResource,
  type EstimateStatus,
} from './types';

function num(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

const ESTIMATE_SELECT = `
  SELECT e.*,
         c.name AS client_name,
         p.project_name,
         p.project_code,
         COALESCE(e.created_by_name, au.email) AS created_by_name
  FROM cost_center_estimates e
  LEFT JOIN ops_clients c ON c.id = e.client_id
  LEFT JOIN project_management_projects p ON p.id = e.project_id
  LEFT JOIN admin_users au ON au.user_id = e.created_by
`;

async function loadResources(client: DbClient | undefined, estimateId: string): Promise<EstimateResource[]> {
  const { rows } = await q<EstimateResource>(
    client,
    `SELECT r.*, emp.full_name AS employee_name
     FROM cost_center_estimate_resources r
     LEFT JOIN finance_employees emp ON emp.id = r.employee_id
     WHERE r.estimate_id = $1
     ORDER BY r.sort_order, r.created_at`,
    [estimateId]
  );
  return rows;
}

async function loadEstimateQuotations(estimateId: string) {
  try {
    const { rows } = await q<{ id: string; quotation_number: string | null; status: string; quotation_date: string }>(
      undefined,
      `SELECT id, quotation_number, status, quotation_date::text
       FROM finance_quotations
       WHERE estimate_id = $1
       ORDER BY created_at DESC`,
      [estimateId]
    );
    return rows;
  } catch {
    return [];
  }
}

export async function listEstimates(params?: {
  q?: string;
  status?: string;
  clientId?: string;
  page?: number;
  pageSize?: number;
  forQuotation?: boolean;
}) {
  const page = Math.max(1, Number(params?.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(params?.pageSize) || 25));
  const offset = (page - 1) * pageSize;
  const filters: string[] = [];
  const values: unknown[] = [];

  if (params?.q?.trim()) {
    values.push(`%${params.q.trim()}%`);
    filters.push(
      `(e.estimate_name ILIKE $${values.length} OR e.estimate_code ILIKE $${values.length} OR c.name ILIKE $${values.length} OR p.project_name ILIKE $${values.length})`
    );
  }
  if (params?.status) {
    values.push(params.status);
    filters.push(`e.status = $${values.length}`);
  }
  if (params?.clientId) {
    values.push(params.clientId);
    filters.push(`e.client_id = $${values.length}`);
  }
  if (params?.forQuotation) {
    filters.push(`e.status NOT IN ('archived', 'draft')`);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const count = await q<{ count: string }>(
    undefined,
    `SELECT COUNT(*)::text AS count
     FROM cost_center_estimates e
     LEFT JOIN ops_clients c ON c.id = e.client_id
     LEFT JOIN project_management_projects p ON p.id = e.project_id
     ${where}`,
    values
  );
  values.push(pageSize);
  values.push(offset);
  const { rows } = await q(
    undefined,
    `${ESTIMATE_SELECT}
     ${where}
     ORDER BY e.updated_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return { rows, total: Number(count.rows[0]?.count || 0), page, pageSize };
}

export async function getEstimate(id: string): Promise<Estimate> {
  const { rows } = await q<Estimate>(undefined, `${ESTIMATE_SELECT} WHERE e.id = $1`, [id]);
  if (!rows[0]) throw new FinanceNotFoundError('Estimate not found');
  const resources = await loadResources(undefined, id);
  const quotations = await loadEstimateQuotations(id);
  return { ...rows[0], resources, quotations };
}

async function resolveEmployeeMeta(employeeId?: string | null) {
  if (!employeeId) return { designation: null as string | null, name: null as string | null };
  const { rows } = await q<{ full_name: string; designation: string | null }>(
    undefined,
    `SELECT full_name, designation FROM finance_employees WHERE id = $1`,
    [employeeId]
  );
  if (!rows[0]) throw new FinanceValidationError('Employee not found in HR');
  return { designation: rows[0].designation, name: rows[0].full_name };
}

function normalizeResources(raw: unknown[]): EstimateResource[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const row = (item || {}) as Record<string, unknown>;
    const roleKey = String(row.role_key || '').trim();
    const roleLabel = String(row.role_label || roleKey || 'Resource').trim();
    return {
      id: row.id ? String(row.id) : undefined,
      role_key: roleKey || 'other',
      role_label: roleLabel,
      employee_id: row.employee_id ? String(row.employee_id) : null,
      designation: row.designation ? String(row.designation) : null,
      hourly_cost: num(row.hourly_cost),
      // Hourly is user-entered in calculator; treat as overridden unless explicitly false.
      cost_overridden: row.cost_overridden === false ? false : true,
      planned_hours: num(row.planned_hours),
      allocation_pct: num(row.allocation_pct, 100),
      sort_order: Number(row.sort_order) || (index + 1) * 10,
      notes: row.notes ? String(row.notes) : null,
    };
  });
}

async function hydrateResourceCosts(resources: EstimateResource[]) {
  const lines = [];
  for (const resource of resources) {
    let hourly = num(resource.hourly_cost);
    let designation = resource.designation || null;
    if (resource.employee_id) {
      const meta = await resolveEmployeeMeta(resource.employee_id);
      designation = designation || meta.designation;
      if (!resource.cost_overridden) {
        const payrollHourly = await getEmployeeHourlyCost(resource.employee_id);
        if (payrollHourly > 0) hourly = payrollHourly;
      }
    } else if (!resource.cost_overridden && resource.role_key) {
      const rate = await getRoleRate(resource.role_key);
      if (rate) hourly = num(rate.hourly_cost, hourly);
    }
    const total = resourceLineCost(num(resource.planned_hours), hourly, num(resource.allocation_pct, 100));
    lines.push({
      ...resource,
      designation,
      hourly_cost: hourly,
      total_resource_cost: total,
    });
  }
  return lines;
}

async function computeTotals(input: {
  modules_count: number;
  screens_count: number;
  apis_count: number;
  complexity: string;
  adjusted_hours?: number | null;
  hours_override?: boolean;
  additional_cost?: number;
  proposed_client_price?: number | null;
  resources: EstimateResource[];
}) {
  const settings = await getSettings();
  const overhead = await overheadSnapshot();
  const rates = await listRoleRates(true);
  const systemHours = calculateSystemHours({
    modules: input.modules_count,
    screens: input.screens_count,
    apis: input.apis_count,
    complexity: input.complexity,
    settings,
  });
  const hours = resolveFinalHours({
    systemHours,
    adjustedHours: input.adjusted_hours,
    hoursOverride: input.hours_override,
  });
  const resources = await hydrateResourceCosts(input.resources);
  const resourceCost = resources.reduce((sum, r) => sum + num(r.total_resource_cost), 0);
  const opsCost = projectOperationalCost(hours.final, overhead.operational_cost_per_hour);
  const finals = finalizeProjectCost({
    resourceCost,
    operationalCost: opsCost,
    additionalCost: input.additional_cost,
    clientPrice: input.proposed_client_price,
  });
  return {
    settings,
    overhead,
    rates,
    system_estimated_hours: hours.system,
    adjusted_hours: hours.adjusted,
    final_approved_hours: hours.final,
    resource_cost: Math.round(resourceCost * 100) / 100,
    operational_cost_per_hour: overhead.operational_cost_per_hour,
    project_operational_cost: opsCost,
    additional_cost: num(input.additional_cost),
    total_internal_cost: finals.totalInternalCost,
    expected_profit: finals.expectedProfit,
    profit_margin_pct: finals.profitMarginPct,
    resources,
  };
}

function buildSnapshot(totals: Awaited<ReturnType<typeof computeTotals>>, input: Record<string, unknown>) {
  return {
    captured_at: new Date().toISOString(),
    settings: totals.settings,
    overhead: totals.overhead,
    role_rates: totals.rates,
    modules_count: input.modules_count,
    screens_count: input.screens_count,
    apis_count: input.apis_count,
    complexity: input.complexity,
    system_estimated_hours: totals.system_estimated_hours,
    adjusted_hours: totals.adjusted_hours,
    final_approved_hours: totals.final_approved_hours,
    resource_cost: totals.resource_cost,
    operational_cost_per_hour: totals.operational_cost_per_hour,
    project_operational_cost: totals.project_operational_cost,
    additional_cost: totals.additional_cost,
    total_internal_cost: totals.total_internal_cost,
    proposed_client_price: input.proposed_client_price ?? null,
    expected_profit: totals.expected_profit,
    profit_margin_pct: totals.profit_margin_pct,
    resources: totals.resources,
  };
}

async function replaceResources(client: DbClient, estimateId: string, resources: EstimateResource[]) {
  await q(client, 'DELETE FROM cost_center_estimate_resources WHERE estimate_id = $1', [estimateId]);
  for (const resource of resources) {
    await q(
      client,
      `INSERT INTO cost_center_estimate_resources
        (estimate_id, role_key, role_label, employee_id, designation, hourly_cost, cost_overridden,
         planned_hours, allocation_pct, total_resource_cost, sort_order, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        estimateId,
        resource.role_key,
        resource.role_label,
        resource.employee_id || null,
        resource.designation || null,
        num(resource.hourly_cost),
        Boolean(resource.cost_overridden),
        num(resource.planned_hours),
        num(resource.allocation_pct, 100),
        num(resource.total_resource_cost),
        resource.sort_order || 100,
        resource.notes || null,
      ]
    );
  }
}

function parseEstimateInput(body: Record<string, unknown>, opts?: { requireClient?: boolean }) {
  const estimateName = String(body.estimate_name || '').trim();
  if (!estimateName) throw new FinanceValidationError('Project name is required');
  const complexity = String(body.complexity || 'medium');
  if (!COMPLEXITIES.includes(complexity as Complexity)) throw new FinanceValidationError('Invalid complexity');
  const status = body.status ? String(body.status) : undefined;
  if (status && !ESTIMATE_STATUSES.includes(status as EstimateStatus)) {
    throw new FinanceValidationError('Invalid status');
  }
  const clientId = body.client_id ? String(body.client_id) : null;
  if (opts?.requireClient && !clientId) {
    throw new FinanceValidationError('Client is required');
  }
  const scopeSummary = body.scope_summary ? String(body.scope_summary) : null;
  if (opts?.requireClient && !scopeSummary?.trim()) {
    throw new FinanceValidationError('Scope summary is required');
  }
  return {
    estimate_name: estimateName,
    client_id: clientId,
    project_id: body.project_id ? String(body.project_id) : null,
    project_type: body.project_type ? String(body.project_type) : null,
    scope_summary: scopeSummary,
    business_objective: body.business_objective ? String(body.business_objective) : null,
    scope_of_work: body.scope_of_work ? String(body.scope_of_work) : null,
    estimated_timeline: body.estimated_timeline ? String(body.estimated_timeline) : null,
    modules_count: Math.max(0, Math.floor(num(body.modules_count))),
    screens_count: Math.max(0, Math.floor(num(body.screens_count))),
    apis_count: Math.max(0, Math.floor(num(body.apis_count))),
    complexity,
    adjusted_hours: body.adjusted_hours == null || body.adjusted_hours === '' ? null : num(body.adjusted_hours),
    hours_override: Boolean(body.hours_override),
    additional_cost: num(body.additional_cost),
    proposed_client_price:
      body.proposed_client_price == null || body.proposed_client_price === ''
        ? null
        : num(body.proposed_client_price),
    notes: body.notes ? String(body.notes) : null,
    status: status as EstimateStatus | undefined,
    resources: normalizeResources(Array.isArray(body.resources) ? body.resources : []),
  };
}

export async function previewEstimate(body: Record<string, unknown>) {
  const input = parseEstimateInput({ estimate_name: body.estimate_name || 'Preview', ...body });
  const totals = await computeTotals(input);
  return {
    ...input,
    ...totals,
  };
}

export async function createEstimate(body: Record<string, unknown>, userId: string, userName?: string | null) {
  const requestedStatus = body.status ? String(body.status) : '';
  const savingAsDraft = requestedStatus === 'draft';
  const savingAsEstimate =
    !savingAsDraft && (requestedStatus === 'saved' || Boolean(body.save_as_estimate));
  const input = parseEstimateInput(
    {
      ...body,
      estimate_name: body.estimate_name || (savingAsDraft ? 'Draft estimate' : body.estimate_name),
    },
    { requireClient: savingAsEstimate }
  );
  const totals = await computeTotals(input);
  if (savingAsEstimate && totals.final_approved_hours <= 0 && totals.total_internal_cost <= 0) {
    throw new FinanceValidationError(
      'Enter scope (modules/screens/APIs) or adjusted hours, and/or team costs before saving'
    );
  }
  const status: EstimateStatus = savingAsDraft
    ? 'draft'
    : savingAsEstimate
      ? 'saved'
      : input.status || (totals.resources.length ? 'saved' : 'draft');
  const snapshot = buildSnapshot(totals, input as unknown as Record<string, unknown>);

  // Allocate number outside the write transaction so a numbering failure cannot abort inserts.
  let code: string;
  try {
    code = (await q<{ code: string }>(undefined, `SELECT cost_center_next_estimate_code() AS code`)).rows[0].code;
  } catch {
    code = (await q<{ code: string }>(undefined, `SELECT cost_center_next_code('EST', 4) AS code`)).rows[0].code;
  }

  const estimateId = await withFinanceTx(async (client) => {
    const { rows } = await q<Estimate>(
      client,
      `INSERT INTO cost_center_estimates (
        estimate_code, estimate_name, client_id, project_id, project_type, scope_summary,
        business_objective, scope_of_work, estimated_timeline,
        modules_count, screens_count, apis_count, complexity,
        system_estimated_hours, adjusted_hours, final_approved_hours, hours_override,
        resource_cost, operational_cost_per_hour, project_operational_cost, additional_cost,
        total_internal_cost, proposed_client_price, expected_profit, profit_margin_pct,
        status, notes, calculation_snapshot, created_by, created_by_name, updated_by
      ) VALUES (
        $1,$2,$3,$4,$5,$6,
        $7,$8,$9,
        $10,$11,$12,$13,
        $14,$15,$16,$17,
        $18,$19,$20,$21,
        $22,$23,$24,$25,
        $26,$27,$28::jsonb,$29,$30,$29
      ) RETURNING *`,
      [
        code,
        input.estimate_name,
        input.client_id,
        input.project_id,
        input.project_type,
        input.scope_summary,
        input.business_objective,
        input.scope_of_work,
        input.estimated_timeline,
        input.modules_count,
        input.screens_count,
        input.apis_count,
        input.complexity,
        totals.system_estimated_hours,
        totals.adjusted_hours,
        totals.final_approved_hours,
        input.hours_override,
        totals.resource_cost,
        totals.operational_cost_per_hour,
        totals.project_operational_cost,
        totals.additional_cost,
        totals.total_internal_cost,
        input.proposed_client_price,
        totals.expected_profit,
        totals.profit_margin_pct,
        status,
        input.notes,
        JSON.stringify(snapshot),
        userId,
        userName || null,
      ]
    );

    await replaceResources(client, rows[0].id, totals.resources);
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'estimate',
      entityId: rows[0].id,
      estimateId: rows[0].id,
      action: 'estimate_saved',
      next: { ...rows[0], resources: totals.resources },
    });

    return rows[0].id;
  });

  // Load after commit — getEstimate uses a separate pool connection and cannot see
  // an uncommitted insert (was returning 404 "Estimate not found").
  return getEstimate(estimateId);
}

export async function updateEstimate(id: string, body: Record<string, unknown>, userId: string) {
  const existing = await getEstimate(id);
  if (existing.status === 'archived') throw new FinanceValidationError('Archived estimates cannot be edited');
  if (['saved', 'used_in_quotation', 'approved'].includes(String(existing.status)) && body.allow_finalized_edit !== true) {
    // Saved estimates are history snapshots — only status / notes changes allowed via dedicated endpoints.
    const onlyStatus =
      Object.keys(body).every((k) => ['status', 'notes'].includes(k)) || Boolean(body.status_only);
    if (!onlyStatus) {
      throw new FinanceValidationError(
        'Saved estimates cannot be edited directly. Duplicate to Calculator and save as a new estimate.'
      );
    }
  }

  const input = parseEstimateInput({ ...existing, ...body, estimate_name: body.estimate_name ?? existing.estimate_name });
  if (!Array.isArray(body.resources)) {
    input.resources = (existing.resources || []).map((r) => ({
      ...r,
      hourly_cost: num(r.hourly_cost),
      planned_hours: num(r.planned_hours),
      allocation_pct: num(r.allocation_pct, 100),
    }));
  }
  const totals = await computeTotals(input);
  const nextStatus = input.status || existing.status;
  const snapshot = buildSnapshot(totals, input as unknown as Record<string, unknown>);

  return withFinanceTx(async (client) => {
    const hoursChanged =
      num(existing.system_estimated_hours) !== totals.system_estimated_hours ||
      num(existing.adjusted_hours) !== num(totals.adjusted_hours) ||
      num(existing.final_approved_hours) !== totals.final_approved_hours;
    const costChanged =
      num(existing.resource_cost) !== totals.resource_cost ||
      num(existing.project_operational_cost) !== totals.project_operational_cost ||
      num(existing.total_internal_cost) !== totals.total_internal_cost;
    const teamChanged = JSON.stringify(existing.resources || []) !== JSON.stringify(totals.resources);

    const { rows } = await q<Estimate>(
      client,
      `UPDATE cost_center_estimates SET
        estimate_name=$1, client_id=$2, project_id=$3, project_type=$4, scope_summary=$5,
        business_objective=$6, scope_of_work=$7, estimated_timeline=$8,
        modules_count=$9, screens_count=$10, apis_count=$11, complexity=$12,
        system_estimated_hours=$13, adjusted_hours=$14, final_approved_hours=$15, hours_override=$16,
        resource_cost=$17, operational_cost_per_hour=$18, project_operational_cost=$19, additional_cost=$20,
        total_internal_cost=$21, proposed_client_price=$22, expected_profit=$23, profit_margin_pct=$24,
        status=$25, notes=$26, calculation_snapshot=$27::jsonb, version=version+1, updated_by=$28, updated_at=NOW()
       WHERE id=$29
       RETURNING *`,
      [
        input.estimate_name,
        input.client_id,
        input.project_id,
        input.project_type,
        input.scope_summary,
        input.business_objective,
        input.scope_of_work,
        input.estimated_timeline,
        input.modules_count,
        input.screens_count,
        input.apis_count,
        input.complexity,
        totals.system_estimated_hours,
        totals.adjusted_hours,
        totals.final_approved_hours,
        input.hours_override,
        totals.resource_cost,
        totals.operational_cost_per_hour,
        totals.project_operational_cost,
        totals.additional_cost,
        totals.total_internal_cost,
        input.proposed_client_price,
        totals.expected_profit,
        totals.profit_margin_pct,
        nextStatus,
        input.notes,
        JSON.stringify(snapshot),
        userId,
        id,
      ]
    );

    await replaceResources(client, id, totals.resources);

    if (hoursChanged) {
      await writeCostCenterAudit(client, {
        userId,
        entityType: 'estimate',
        entityId: id,
        estimateId: id,
        action: 'hours_modified',
        previous: {
          system_estimated_hours: existing.system_estimated_hours,
          adjusted_hours: existing.adjusted_hours,
          final_approved_hours: existing.final_approved_hours,
        },
        next: {
          system_estimated_hours: totals.system_estimated_hours,
          adjusted_hours: totals.adjusted_hours,
          final_approved_hours: totals.final_approved_hours,
        },
      });
    }
    if (teamChanged) {
      await writeCostCenterAudit(client, {
        userId,
        entityType: 'estimate',
        entityId: id,
        estimateId: id,
        action: 'team_changed',
        previous: existing.resources,
        next: totals.resources,
      });
    }
    if (costChanged) {
      await writeCostCenterAudit(client, {
        userId,
        entityType: 'estimate',
        entityId: id,
        estimateId: id,
        action: 'cost_changed',
        previous: {
          resource_cost: existing.resource_cost,
          project_operational_cost: existing.project_operational_cost,
          total_internal_cost: existing.total_internal_cost,
        },
        next: {
          resource_cost: totals.resource_cost,
          project_operational_cost: totals.project_operational_cost,
          total_internal_cost: totals.total_internal_cost,
        },
      });
    }
    if (nextStatus !== existing.status) {
      await writeCostCenterAudit(client, {
        userId,
        entityType: 'estimate',
        entityId: id,
        estimateId: id,
        action: nextStatus === 'approved' ? 'estimate_approved' : 'status_changed',
        previous: { status: existing.status },
        next: { status: nextStatus },
      });
      if (nextStatus === 'approved') {
        await q(
          client,
          `UPDATE cost_center_estimates SET approved_by=$1, approved_at=NOW() WHERE id=$2`,
          [userId, id]
        );
      }
    }

    return { ...rows[0], resources: totals.resources };
  }).then(() => getEstimate(id));
}

export async function setEstimateStatus(id: string, status: EstimateStatus, userId: string) {
  if (!ESTIMATE_STATUSES.includes(status)) throw new FinanceValidationError('Invalid status');
  const existing = await getEstimate(id);
  if (existing.status === status) return existing;
  await withFinanceTx(async (client) => {
    await q(
      client,
      `UPDATE cost_center_estimates SET status=$2, updated_by=$3, updated_at=NOW()
         ${status === 'approved' ? ', approved_by=$3, approved_at=NOW()' : ''}
       WHERE id=$1`,
      [id, status, userId]
    );
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'estimate',
      entityId: id,
      estimateId: id,
      action: status === 'approved' ? 'estimate_approved' : 'status_changed',
      previous: { status: existing.status },
      next: { status },
    });
  });
  return getEstimate(id);
}

export async function markEstimateUsedInQuotation(estimateId: string, userId: string, quotationRef?: string) {
  const existing = await getEstimate(estimateId);
  if (existing.status === 'archived') return existing;
  if (existing.status === 'used_in_quotation' || existing.status === 'approved') {
    await writeCostCenterAudit(undefined, {
      userId,
      entityType: 'estimate',
      entityId: estimateId,
      estimateId,
      action: 'estimate_used_in_quotation',
      next: { quotation_ref: quotationRef || null },
    });
    return existing;
  }
  await withFinanceTx(async (client) => {
    await q(
      client,
      `UPDATE cost_center_estimates SET status='used_in_quotation', updated_by=$2, updated_at=NOW() WHERE id=$1`,
      [estimateId, userId]
    );
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'estimate',
      entityId: estimateId,
      estimateId,
      action: 'estimate_used_in_quotation',
      previous: { status: existing.status },
      next: { status: 'used_in_quotation', quotation_ref: quotationRef || null },
    });
  });
  return getEstimate(estimateId);
}

export async function duplicateEstimateAudit(estimateId: string, userId: string) {
  await writeCostCenterAudit(undefined, {
    userId,
    entityType: 'estimate',
    entityId: estimateId,
    estimateId,
    action: 'estimate_duplicated',
    next: { duplicated_to_calculator: true },
  });
}
