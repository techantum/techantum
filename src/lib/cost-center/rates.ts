import { q, withFinanceTx } from '@/lib/finance/db';
import { FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { writeCostCenterAudit } from './audit';
import { hourlyCostFromAnnualCtc, productiveHoursPerMonth } from './calculate';
import { getSettings } from './settings';
import type { RoleRate } from './types';

function roleKeyFromLabel(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export async function listRoleRates(activeOnly = false): Promise<RoleRate[]> {
  const { rows } = await q<RoleRate>(
    undefined,
    `SELECT * FROM cost_center_role_rates
     ${activeOnly ? 'WHERE active = TRUE' : ''}
     ORDER BY sort_order, role_label`
  );
  return rows;
}

export async function getRoleRate(idOrKey: string): Promise<RoleRate | null> {
  const { rows } = await q<RoleRate>(
    undefined,
    `SELECT * FROM cost_center_role_rates WHERE id::text = $1 OR role_key = $1 LIMIT 1`,
    [idOrKey]
  );
  return rows[0] || null;
}

export type HrRoleRatePreview = {
  role_key: string;
  role_label: string;
  hourly_cost: number;
  employee_count: number;
  avg_annual_ctc: number;
  min_hourly_cost: number;
  max_hourly_cost: number;
  employees: Array<{ id: string; full_name: string; annual_ctc: number; hourly_cost: number }>;
};

/** Live HR designations with hourly cost derived from annual CTC. */
export async function previewHrRoleRates(): Promise<{
  rows: HrRoleRatePreview[];
  productive_hours_per_month: number;
  formula: string;
}> {
  const settings = await getSettings();
  const productive = productiveHoursPerMonth(settings);
  const { rows } = await q<{
    id: string;
    full_name: string;
    designation: string | null;
    annual_ctc: string | null;
  }>(
    undefined,
    `SELECT id, full_name, designation, annual_ctc::text AS annual_ctc
     FROM finance_employees
     WHERE status = 'active'
       AND designation IS NOT NULL
       AND BTRIM(designation) <> ''
       AND annual_ctc IS NOT NULL
       AND annual_ctc > 0
     ORDER BY designation, full_name`
  );

  const grouped = new Map<string, HrRoleRatePreview>();
  for (const employee of rows) {
    const label = String(employee.designation).trim();
    const key = roleKeyFromLabel(label) || 'other';
    const annual = Number(employee.annual_ctc) || 0;
    const hourly = hourlyCostFromAnnualCtc(annual, settings);
    const current = grouped.get(key) || {
      role_key: key,
      role_label: label,
      hourly_cost: 0,
      employee_count: 0,
      avg_annual_ctc: 0,
      min_hourly_cost: hourly,
      max_hourly_cost: hourly,
      employees: [] as HrRoleRatePreview['employees'],
    };
    current.employee_count += 1;
    current.avg_annual_ctc += annual;
    current.min_hourly_cost = Math.min(current.min_hourly_cost, hourly);
    current.max_hourly_cost = Math.max(current.max_hourly_cost, hourly);
    current.employees.push({
      id: employee.id,
      full_name: employee.full_name,
      annual_ctc: annual,
      hourly_cost: hourly,
    });
    grouped.set(key, current);
  }

  const preview = Array.from(grouped.values())
    .map((row) => ({
      ...row,
      avg_annual_ctc: Math.round((row.avg_annual_ctc / row.employee_count) * 100) / 100,
      hourly_cost: hourlyCostFromAnnualCtc(row.avg_annual_ctc / row.employee_count, settings),
    }))
    .sort((a, b) => a.role_label.localeCompare(b.role_label));

  return {
    rows: preview,
    productive_hours_per_month: productive,
    formula: 'avg(annual_ctc) / (working_days_per_month × productive_hours_per_day × 12)',
  };
}

/** Live HR designations only — never returns seeded/manual static roles. */
export async function listRoleRatesWithHr(_activeOnly = false) {
  const [stored, hr] = await Promise.all([listRoleRates(false), previewHrRoleRates()]);
  const byKey = new Map(stored.map((row) => [row.role_key, row]));

  const rows = hr.rows.map((row, index) => {
    const match = byKey.get(row.role_key);
    return {
      id: match?.id,
      role_key: row.role_key,
      role_label: row.role_label,
      // Prefer live CTC-derived hourly; fall back to last synced value only if HR calc is 0
      hourly_cost: String(row.hourly_cost || match?.hourly_cost || 0),
      active: true,
      sort_order: match?.sort_order ?? (index + 1) * 10,
      source: 'hr' as const,
      synced: Boolean(match),
      employee_count: row.employee_count,
      avg_annual_ctc: row.avg_annual_ctc,
      min_hourly_cost: row.min_hourly_cost,
      max_hourly_cost: row.max_hourly_cost,
      hr_hourly_cost: row.hourly_cost,
    };
  });

  return {
    rows,
    hrPreview: hr.rows,
    productive_hours_per_month: hr.productive_hours_per_month,
    formula: hr.formula,
  };
}

/** Active roles for estimates — HR designations with live CTC hourly costs. */
export async function listActiveHrRoleRates(): Promise<RoleRate[]> {
  const { rows } = await listRoleRatesWithHr();
  return rows.map((row) => ({
    id: row.id || `hr-${row.role_key}`,
    role_key: row.role_key,
    role_label: row.role_label,
    hourly_cost: String(row.hourly_cost),
    active: true,
    sort_order: row.sort_order,
    source: 'hr',
    employee_count: row.employee_count,
    avg_annual_ctc: row.avg_annual_ctc,
  }));
}

/** Upsert role rates from active HR designations and CTC. */
export async function syncRoleRatesFromHr(userId: string) {
  const preview = await previewHrRoleRates();
  if (!preview.rows.length) {
    throw new FinanceValidationError('No active HR employees with designation and annual CTC were found');
  }

  return withFinanceTx(async (client) => {
    const synced: RoleRate[] = [];
    let sort = 10;
    for (const row of preview.rows) {
      const existing = (
        await q<RoleRate>(client, 'SELECT * FROM cost_center_role_rates WHERE role_key=$1', [row.role_key])
      ).rows[0];
      if (existing) {
        const { rows } = await q<RoleRate>(
          client,
          `UPDATE cost_center_role_rates
           SET role_label=$1, hourly_cost=$2, active=TRUE, sort_order=$3, updated_by=$4, updated_at=NOW()
           WHERE id=$5 RETURNING *`,
          [row.role_label, row.hourly_cost, sort, userId, existing.id]
        );
        await writeCostCenterAudit(client, {
          userId,
          entityType: 'role_rate',
          entityId: existing.id,
          action: 'synced_from_hr',
          previous: existing,
          next: rows[0],
        });
        synced.push(rows[0]);
      } else {
        const { rows } = await q<RoleRate>(
          client,
          `INSERT INTO cost_center_role_rates (role_key, role_label, hourly_cost, active, sort_order, updated_by)
           VALUES ($1,$2,$3,TRUE,$4,$5) RETURNING *`,
          [row.role_key, row.role_label, row.hourly_cost, sort, userId]
        );
        await writeCostCenterAudit(client, {
          userId,
          entityType: 'role_rate',
          entityId: rows[0].id,
          action: 'synced_from_hr',
          next: rows[0],
        });
        synced.push(rows[0]);
      }
      sort += 10;
    }

    // Remove any non-HR / static seed roles from the cache table.
    const hrKeys = preview.rows.map((row) => row.role_key);
    await q(client, `DELETE FROM cost_center_role_rates WHERE role_key <> ALL($1::text[])`, [hrKeys]);

    return {
      synced: synced.length,
      rows: synced,
      productive_hours_per_month: preview.productive_hours_per_month,
      formula: preview.formula,
    };
  });
}

export async function employeeHourlyCost(employeeId: string): Promise<{
  hourly_cost: number;
  annual_ctc: number;
  designation: string | null;
  full_name: string;
} | null> {
  const settings = await getSettings();
  const { rows } = await q<{ full_name: string; designation: string | null; annual_ctc: string | null }>(
    undefined,
    `SELECT full_name, designation, annual_ctc::text AS annual_ctc
     FROM finance_employees WHERE id=$1`,
    [employeeId]
  );
  if (!rows[0]) return null;
  const annual = Number(rows[0].annual_ctc) || 0;
  return {
    full_name: rows[0].full_name,
    designation: rows[0].designation,
    annual_ctc: annual,
    hourly_cost: hourlyCostFromAnnualCtc(annual, settings),
  };
}

export async function saveRoleRate(input: Record<string, unknown>, userId: string, id?: string) {
  const roleKey = String(input.role_key || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const roleLabel = String(input.role_label || '').trim();
  const hourly = Number(input.hourly_cost);
  if (!roleKey) throw new FinanceValidationError('Role key is required');
  if (!roleLabel) throw new FinanceValidationError('Role label is required');
  if (!Number.isFinite(hourly) || hourly < 0) throw new FinanceValidationError('Invalid hourly cost');

  const hr = await previewHrRoleRates();
  const hrRole = hr.rows.find((row) => row.role_key === roleKey);
  if (!hrRole) {
    throw new FinanceValidationError('Role must match an active HR designation with annual CTC');
  }

  return withFinanceTx(async (client) => {
    if (id) {
      const prev = (await q<RoleRate>(client, 'SELECT * FROM cost_center_role_rates WHERE id=$1', [id])).rows[0];
      if (!prev) throw new FinanceNotFoundError('Role rate not found');
      const { rows } = await q<RoleRate>(
        client,
        `UPDATE cost_center_role_rates
         SET role_key=$1, role_label=$2, hourly_cost=$3, active=TRUE, sort_order=$4, updated_by=$5, updated_at=NOW()
         WHERE id=$6 RETURNING *`,
        [hrRole.role_key, hrRole.role_label, hourly, Number(input.sort_order ?? prev.sort_order) || 100, userId, id]
      );
      await writeCostCenterAudit(client, {
        userId,
        entityType: 'role_rate',
        entityId: id,
        action: 'cost_changed',
        previous: prev,
        next: rows[0],
      });
      return rows[0];
    }

    const existing = (
      await q<RoleRate>(client, 'SELECT * FROM cost_center_role_rates WHERE role_key=$1', [hrRole.role_key])
    ).rows[0];
    if (existing) {
      const { rows } = await q<RoleRate>(
        client,
        `UPDATE cost_center_role_rates
         SET role_label=$1, hourly_cost=$2, active=TRUE, sort_order=$3, updated_by=$4, updated_at=NOW()
         WHERE id=$5 RETURNING *`,
        [hrRole.role_label, hourly, Number(input.sort_order ?? existing.sort_order) || 100, userId, existing.id]
      );
      return rows[0];
    }

    const { rows } = await q<RoleRate>(
      client,
      `INSERT INTO cost_center_role_rates (role_key, role_label, hourly_cost, active, sort_order, updated_by)
       VALUES ($1,$2,$3,TRUE,$4,$5) RETURNING *`,
      [hrRole.role_key, hrRole.role_label, hourly, Number(input.sort_order) || 100, userId]
    );
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'role_rate',
      entityId: rows[0].id,
      action: 'role_rate_created',
      next: rows[0],
    });
    return rows[0];
  });
}

export async function deleteRoleRate(id: string, userId: string) {
  return withFinanceTx(async (client) => {
    const prev = (await q<RoleRate>(client, 'SELECT * FROM cost_center_role_rates WHERE id=$1', [id])).rows[0];
    if (!prev) throw new FinanceNotFoundError('Role rate not found');
    await q(client, 'DELETE FROM cost_center_role_rates WHERE id=$1', [id]);
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'role_rate',
      entityId: id,
      action: 'role_rate_deleted',
      previous: prev,
    });
    return { ok: true };
  });
}
