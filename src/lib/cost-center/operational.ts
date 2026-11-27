import { q, withFinanceTx } from '@/lib/finance/db';
import { FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { writeCostCenterAudit } from './audit';
import { getSettings } from './settings';
import {
  operationalCostPerHour,
  productiveHoursPerMonth,
  teamProductiveHoursPerMonth,
} from './calculate';
import { OPS_CATEGORIES, type OperationalCost } from './types';

function num(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const n = Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : fallback;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function withLineTotal(row: OperationalCost): OperationalCost {
  const unit = num(row.monthly_amount);
  const qty = Math.max(num(row.qty, 1), 0);
  return {
    ...row,
    qty,
    line_total: round2(unit * qty),
  };
}

export async function listOperationalCosts(activeOnly = false): Promise<OperationalCost[]> {
  const { rows } = await q<OperationalCost>(
    undefined,
    `SELECT * FROM cost_center_operational_costs
     ${activeOnly ? 'WHERE active = TRUE' : ''}
     ORDER BY sort_order, cost_name`
  );
  return rows.map(withLineTotal);
}

export async function monthlyOperationalTotal(activeOnly = true): Promise<number> {
  const { rows } = await q<{ total: string }>(
    undefined,
    `SELECT COALESCE(SUM(monthly_amount * COALESCE(qty, 1)), 0)::text AS total
     FROM cost_center_operational_costs
     ${activeOnly ? 'WHERE active = TRUE' : ''}`
  );
  return Number(rows[0]?.total || 0);
}

export async function overheadSnapshot() {
  const settings = await getSettings();
  const monthly = await monthlyOperationalTotal(true);
  const hoursPerPerson = productiveHoursPerMonth(settings);
  const resourceCount = Math.max(num(settings.ops_resource_count, 1), 0.01);
  const utilizationPct = Math.min(Math.max(num(settings.ops_utilization_pct, 80), 1), 100);
  const teamHours = teamProductiveHoursPerMonth(settings);
  const perHour = operationalCostPerHour(monthly, settings);
  return {
    settings,
    monthly_operational_cost: monthly,
    /** Per-person productive hours (also used for payroll hourly rates). */
    productive_hours_per_month: hoursPerPerson,
    hours_per_person: hoursPerPerson,
    ops_resource_count: resourceCount,
    ops_utilization_pct: utilizationPct,
    team_productive_hours: teamHours,
    operational_cost_per_hour: perHour,
    formula: `monthly_ops ÷ (resources × hours/person × utilization%) = ${monthly} ÷ (${resourceCount} × ${hoursPerPerson} × ${utilizationPct}%)`,
  };
}

const LEGACY_CATEGORY_MAP: Record<string, (typeof OPS_CATEGORIES)[number]> = {
  others: 'other',
  per_seat: 'other',
  ai_tools: 'software',
  subscriptions: 'software',
};

function normalizeOpsCategory(raw: unknown): (typeof OPS_CATEGORIES)[number] {
  const key = String(raw || 'other').trim().toLowerCase();
  const mapped = LEGACY_CATEGORY_MAP[key] || key;
  if (OPS_CATEGORIES.includes(mapped as (typeof OPS_CATEGORIES)[number])) {
    return mapped as (typeof OPS_CATEGORIES)[number];
  }
  return 'other';
}

export async function saveOperationalCost(input: Record<string, unknown>, userId: string, id?: string) {
  const costName = String(input.cost_name || '').trim();
  const amount = num(input.monthly_amount);
  const qty = num(input.qty, 1);
  const category = normalizeOpsCategory(input.category);
  if (!costName) throw new FinanceValidationError('Cost name is required');
  if (!Number.isFinite(amount) || amount < 0) throw new FinanceValidationError('Invalid monthly amount');
  if (!Number.isFinite(qty) || qty <= 0) throw new FinanceValidationError('Quantity must be greater than 0');

  return withFinanceTx(async (client) => {
    if (id) {
      const prev = (await q<OperationalCost>(client, 'SELECT * FROM cost_center_operational_costs WHERE id=$1', [id])).rows[0];
      if (!prev) throw new FinanceNotFoundError('Operational cost not found');
      const { rows } = await q<OperationalCost>(
        client,
        `UPDATE cost_center_operational_costs
         SET cost_name=$1, monthly_amount=$2, qty=$3, category=$4, active=$5, notes=$6, sort_order=$7, updated_by=$8, updated_at=NOW()
         WHERE id=$9 RETURNING *`,
        [
          costName,
          amount,
          qty,
          category,
          input.active !== false && input.active !== 'false',
          input.notes ? String(input.notes) : null,
          Number(input.sort_order ?? prev.sort_order) || 100,
          userId,
          id,
        ]
      );
      await writeCostCenterAudit(client, {
        userId,
        entityType: 'operational_cost',
        entityId: id,
        action: 'operational_cost_updated',
        previous: prev,
        next: rows[0],
      });
      return withLineTotal(rows[0]);
    }

    const { rows } = await q<OperationalCost>(
      client,
      `INSERT INTO cost_center_operational_costs
        (cost_name, monthly_amount, qty, category, active, notes, sort_order, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        costName,
        amount,
        qty,
        category,
        input.active !== false && input.active !== 'false',
        input.notes ? String(input.notes) : null,
        Number(input.sort_order) || 100,
        userId,
      ]
    );
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'operational_cost',
      entityId: rows[0].id,
      action: 'operational_cost_created',
      next: rows[0],
    });
    return withLineTotal(rows[0]);
  });
}

export async function deleteOperationalCost(id: string, userId: string) {
  return withFinanceTx(async (client) => {
    const prev = (await q<OperationalCost>(client, 'SELECT * FROM cost_center_operational_costs WHERE id=$1', [id])).rows[0];
    if (!prev) throw new FinanceNotFoundError('Operational cost not found');
    await q(client, 'DELETE FROM cost_center_operational_costs WHERE id=$1', [id]);
    await writeCostCenterAudit(client, {
      userId,
      entityType: 'operational_cost',
      entityId: id,
      action: 'operational_cost_deleted',
      previous: prev,
    });
    return { ok: true };
  });
}
