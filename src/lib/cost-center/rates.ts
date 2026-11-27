import { q, withFinanceTx, type DbClient } from '@/lib/finance/db';
import { FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { writeCostCenterAudit } from './audit';
import { getSettings } from './settings';
import { productiveHoursPerMonth } from './calculate';
import type { RoleRate } from './types';

export type PayrollResourceRate = {
  id: string | null;
  employee_id: string;
  employee_code: string | null;
  full_name: string;
  designation: string | null;
  department: string | null;
  employment_status: string | null;
  employee_status: string;
  annual_ctc: string | null;
  monthly_salary: number;
  productive_hours_per_month: number;
  calculated_hourly: number;
  hourly_override: string | null;
  hourly_cost: number;
  active: boolean;
  sort_order: number;
  notes: string | null;
};

function num(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Hourly cost = (annual CTC / 12) ÷ productive hours per month. */
export function hourlyFromAnnualCtc(annualCtc: unknown, productiveHoursMonth: number): number {
  const annual = num(annualCtc);
  if (annual <= 0 || productiveHoursMonth <= 0) return 0;
  const monthly = annual / 12;
  return round2(monthly / productiveHoursMonth);
}

async function productiveHours(): Promise<number> {
  const settings = await getSettings();
  return productiveHoursPerMonth(settings);
}

function mapRow(
  row: Record<string, unknown>,
  productive: number
): PayrollResourceRate {
  const annual = num(row.annual_ctc);
  const monthly = round2(annual / 12);
  const calculated = hourlyFromAnnualCtc(annual, productive);
  const override = row.hourly_override == null || row.hourly_override === '' ? null : String(row.hourly_override);
  const hourly = override != null ? num(override) : calculated;
  return {
    id: row.rate_id ? String(row.rate_id) : row.id ? String(row.id) : null,
    employee_id: String(row.employee_id || row.id),
    employee_code: row.employee_code ? String(row.employee_code) : null,
    full_name: String(row.full_name || ''),
    designation: row.designation ? String(row.designation) : null,
    department: row.department ? String(row.department) : null,
    employment_status: row.employment_status ? String(row.employment_status) : null,
    employee_status: String(row.employee_status || row.status || 'active'),
    annual_ctc: row.annual_ctc != null ? String(row.annual_ctc) : null,
    monthly_salary: monthly,
    productive_hours_per_month: productive,
    calculated_hourly: calculated,
    hourly_override: override,
    hourly_cost: hourly,
    active: row.rate_active == null ? Boolean(row.active ?? true) : Boolean(row.rate_active),
    sort_order: Number(row.sort_order) || 100,
    notes: row.notes ? String(row.notes) : null,
  };
}

const RESOURCE_SELECT = `
  SELECT e.id AS employee_id,
         e.employee_code,
         e.full_name,
         e.designation,
         e.department,
         e.employment_status,
         e.status AS employee_status,
         e.annual_ctc,
         r.id AS rate_id,
         r.active AS rate_active,
         r.hourly_override,
         r.sort_order,
         r.notes
  FROM finance_employees e
  LEFT JOIN cost_center_resource_rates r ON r.employee_id = e.id
`;

/** All payroll employees with calculated hourly cost (for Resource Rates page). */
export async function listPayrollResourceRates(params?: { activeOnly?: boolean; payrollOnly?: boolean }) {
  const productive = await productiveHours();
  const filters: string[] = [];
  // Real payroll people only — exclude inactive HR status by default on list? Show all for enable/disable.
  if (params?.payrollOnly !== false) {
    filters.push(`e.annual_ctc IS NOT NULL AND e.annual_ctc > 0`);
  }
  if (params?.activeOnly) {
    filters.push(`COALESCE(r.active, TRUE) = TRUE`);
    filters.push(`e.status = 'active'`);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const { rows } = await q(
    undefined,
    `${RESOURCE_SELECT}
     ${where}
     ORDER BY COALESCE(r.sort_order, 100), e.full_name`
  );
  return {
    rows: rows.map((row) => mapRow(row as Record<string, unknown>, productive)),
    productive_hours_per_month: productive,
  };
}

/** Active payroll resources for Cost Calculator estimation. */
export async function listActiveEstimationResources() {
  const { rows, productive_hours_per_month } = await listPayrollResourceRates({
    activeOnly: true,
    payrollOnly: true,
  });
  return { rows, productive_hours_per_month };
}

export async function setResourceRateActive(employeeId: string, active: boolean, userId: string) {
  return withFinanceTx(async (client) => {
    const emp = await q<{ id: string; full_name: string }>(
      client,
      `SELECT id, full_name FROM finance_employees WHERE id = $1`,
      [employeeId]
    );
    if (!emp.rows[0]) throw new FinanceNotFoundError('Employee not found in payroll');

    const existing = await q<{ id: string; active: boolean }>(
      client,
      `SELECT id, active FROM cost_center_resource_rates WHERE employee_id = $1`,
      [employeeId]
    );

    let row;
    if (existing.rows[0]) {
      row = (
        await q(
          client,
          `UPDATE cost_center_resource_rates
           SET active=$2, updated_by=$3, updated_at=NOW()
           WHERE employee_id=$1 RETURNING *`,
          [employeeId, active, userId]
        )
      ).rows[0];
    } else {
      row = (
        await q(
          client,
          `INSERT INTO cost_center_resource_rates (employee_id, active, updated_by)
           VALUES ($1,$2,$3) RETURNING *`,
          [employeeId, active, userId]
        )
      ).rows[0];
    }

    await writeCostCenterAudit(client, {
      userId,
      entityType: 'resource_rate',
      entityId: row.id,
      action: active ? 'resource_rate_enabled' : 'resource_rate_disabled',
      next: { employee_id: employeeId, active },
    });
    return row;
  });
}

export async function saveResourceHourlyOverride(
  employeeId: string,
  hourlyOverride: number | null,
  userId: string
) {
  if (hourlyOverride != null && (!Number.isFinite(hourlyOverride) || hourlyOverride < 0)) {
    throw new FinanceValidationError('Invalid hourly override');
  }
  return withFinanceTx(async (client) => {
    const emp = await q(client, `SELECT id FROM finance_employees WHERE id = $1`, [employeeId]);
    if (!emp.rows[0]) throw new FinanceNotFoundError('Employee not found in payroll');

    const existing = await q(client, `SELECT id FROM cost_center_resource_rates WHERE employee_id = $1`, [employeeId]);
    let row;
    if (existing.rows[0]) {
      row = (
        await q(
          client,
          `UPDATE cost_center_resource_rates
           SET hourly_override=$2, updated_by=$3, updated_at=NOW()
           WHERE employee_id=$1 RETURNING *`,
          [employeeId, hourlyOverride, userId]
        )
      ).rows[0];
    } else {
      row = (
        await q(
          client,
          `INSERT INTO cost_center_resource_rates (employee_id, active, hourly_override, updated_by)
           VALUES ($1, TRUE, $2, $3) RETURNING *`,
          [employeeId, hourlyOverride, userId]
        )
      ).rows[0];
    }
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'resource_rate',
      entityId: row.id,
      action: 'resource_hourly_override',
      next: { employee_id: employeeId, hourly_override: hourlyOverride },
    });
    return row;
  });
}

export async function syncPayrollResourceRates(userId: string) {
  return withFinanceTx(async (client) => {
    await q(
      client,
      `INSERT INTO cost_center_resource_rates (employee_id, active, sort_order, updated_by)
       SELECT e.id, TRUE, 100, $1
       FROM finance_employees e
       WHERE e.annual_ctc IS NOT NULL AND e.annual_ctc > 0
         AND NOT EXISTS (
           SELECT 1 FROM cost_center_resource_rates r WHERE r.employee_id = e.id
         )`,
      [userId]
    );
    return listPayrollResourceRates();
  });
}

export async function getEmployeeHourlyCost(employeeId: string, client?: DbClient): Promise<number> {
  const productive = await productiveHours();
  const { rows } = await q(
    client,
    `${RESOURCE_SELECT} WHERE e.id = $1 LIMIT 1`,
    [employeeId]
  );
  if (!rows[0]) return 0;
  const mapped = mapRow(rows[0] as Record<string, unknown>, productive);
  return mapped.hourly_cost;
}

// ---- Legacy role-rate helpers (kept for older estimate snapshots / reports) ----

export async function listRoleRates(activeOnly = false): Promise<RoleRate[]> {
  try {
    const { rows } = await q<RoleRate>(
      undefined,
      `SELECT * FROM cost_center_role_rates
       ${activeOnly ? 'WHERE active = TRUE' : ''}
       ORDER BY sort_order, role_label`
    );
    return rows;
  } catch {
    return [];
  }
}

export async function getRoleRate(idOrKey: string): Promise<RoleRate | null> {
  const { rows } = await q<RoleRate>(
    undefined,
    `SELECT * FROM cost_center_role_rates WHERE id::text = $1 OR role_key = $1 LIMIT 1`,
    [idOrKey]
  );
  return rows[0] || null;
}

export async function saveRoleRate(input: Record<string, unknown>, userId: string, id?: string) {
  // Prefer payroll resource enable/disable API; keep for backward compatibility.
  if (input.employee_id) {
    if ('active' in input) {
      return setResourceRateActive(String(input.employee_id), input.active !== false && input.active !== 'false', userId);
    }
    if ('hourly_override' in input || 'hourly_cost' in input) {
      const value =
        input.hourly_override === '' || input.hourly_override == null
          ? input.hourly_cost == null || input.hourly_cost === ''
            ? null
            : num(input.hourly_cost)
          : num(input.hourly_override);
      return saveResourceHourlyOverride(String(input.employee_id), value, userId);
    }
  }
  throw new FinanceValidationError('Resource rates are payroll-based. Use employee enable/disable.');
}

export async function deleteRoleRate(id: string, userId: string) {
  return setResourceRateActive(id, false, userId);
}
