import { q, withFinanceTx } from '@/lib/finance/db';
import { FinanceNotFoundError, FinanceValidationError } from '@/lib/finance/errors';
import { writeCostCenterAudit } from './audit';
import { getSettings } from './settings';
import { operationalCostPerHour, productiveHoursPerMonth } from './calculate';
import { OPS_CATEGORIES, type OperationalCost } from './types';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function listOperationalCosts(activeOnly = false): Promise<OperationalCost[]> {
  const { rows } = await q<OperationalCost>(
    undefined,
    `SELECT * FROM cost_center_operational_costs
     ${activeOnly ? 'WHERE active = TRUE' : ''}
     ORDER BY sort_order, cost_name`
  );
  return rows;
}

export async function monthlyOperationalTotal(activeOnly = true): Promise<number> {
  const { rows } = await q<{ total: string }>(
    undefined,
    `SELECT COALESCE(SUM(monthly_amount),0)::text AS total
     FROM cost_center_operational_costs
     ${activeOnly ? 'WHERE active = TRUE' : ''}`
  );
  return Number(rows[0]?.total || 0);
}

/** Active HR payroll as monthly cost (SUM annual_ctc / 12). */
export async function monthlyResourceSalaries(): Promise<{
  monthly_salaries: number;
  employee_count: number;
  total_annual_ctc: number;
}> {
  const { rows } = await q<{ employee_count: string; total_annual_ctc: string }>(
    undefined,
    `SELECT
       COUNT(*)::text AS employee_count,
       COALESCE(SUM(annual_ctc), 0)::text AS total_annual_ctc
     FROM finance_employees
     WHERE status = 'active'
       AND annual_ctc IS NOT NULL
       AND annual_ctc > 0`
  );
  const totalAnnual = Number(rows[0]?.total_annual_ctc || 0);
  const employeeCount = Number(rows[0]?.employee_count || 0);
  return {
    employee_count: employeeCount,
    total_annual_ctc: totalAnnual,
    monthly_salaries: round2(totalAnnual / 12),
  };
}

/**
 * Other finance expenses for the current calendar month (excludes salary_entry-linked rows
 * so payroll is not double-counted with HR CTC).
 */
export async function monthlyOtherExpenses(): Promise<{
  monthly_other_expenses: number;
  expense_count: number;
  month: string;
}> {
  const { rows } = await q<{ expense_count: string; total: string; month: string }>(
    undefined,
    `SELECT
       to_char(date_trunc('month', CURRENT_DATE), 'YYYY-MM') AS month,
       COUNT(*)::text AS expense_count,
       COALESCE(SUM(total_amount), 0)::text AS total
     FROM finance_expenses
     WHERE status = 'recorded'
       AND salary_entry_id IS NULL
       AND expense_date >= date_trunc('month', CURRENT_DATE)
       AND expense_date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'`
  );
  return {
    month: rows[0]?.month || '',
    expense_count: Number(rows[0]?.expense_count || 0),
    monthly_other_expenses: round2(Number(rows[0]?.total || 0)),
  };
}

export async function monthlyOpsByCategory(): Promise<Record<string, number>> {
  const { rows } = await q<{ category: string; total: string }>(
    undefined,
    `SELECT category, COALESCE(SUM(monthly_amount),0)::text AS total
     FROM cost_center_operational_costs
     WHERE active = TRUE
     GROUP BY category`
  );
  const out: Record<string, number> = {
    per_seat: 0,
    ai_tools: 0,
    subscriptions: 0,
    others: 0,
  };
  for (const row of rows) {
    out[row.category] = Number(row.total) || 0;
  }
  return out;
}

/**
 * Monthly overhead = operational costs (per seat + AI tools + subscriptions + others)
 * + resource salaries (HR CTC / 12) + other finance expenses (non-salary).
 * Ops cost / hour = monthly overhead ÷ productive hours.
 */
export async function overheadSnapshot() {
  const settings = await getSettings();
  const [opsMonthly, byCategory, salaries, otherExpenses] = await Promise.all([
    monthlyOperationalTotal(true),
    monthlyOpsByCategory(),
    monthlyResourceSalaries(),
    monthlyOtherExpenses(),
  ]);

  const monthlyOverhead = round2(opsMonthly + salaries.monthly_salaries + otherExpenses.monthly_other_expenses);
  const productive = productiveHoursPerMonth(settings);
  const perHour = operationalCostPerHour(monthlyOverhead, settings);

  return {
    settings,
    by_category: byCategory,
    monthly_ops_items: opsMonthly,
    monthly_resource_salaries: salaries.monthly_salaries,
    resource_employee_count: salaries.employee_count,
    total_annual_ctc: salaries.total_annual_ctc,
    monthly_other_expenses: otherExpenses.monthly_other_expenses,
    other_expense_count: otherExpenses.expense_count,
    other_expenses_month: otherExpenses.month,
    monthly_operational_cost: monthlyOverhead,
    monthly_overhead: monthlyOverhead,
    productive_hours_per_month: productive,
    operational_cost_per_hour: perHour,
    formula:
      '(ops: per_seat + ai_tools + subscriptions + others) + HR salaries/12 + other expenses ÷ productive hours',
  };
}

export async function saveOperationalCost(input: Record<string, unknown>, userId: string, id?: string) {
  const costName = String(input.cost_name || '').trim();
  const amount = Number(input.monthly_amount);
  const category = String(input.category || 'others');
  if (!costName) throw new FinanceValidationError('Cost name is required');
  if (!Number.isFinite(amount) || amount < 0) throw new FinanceValidationError('Invalid monthly amount');
  if (!OPS_CATEGORIES.includes(category as (typeof OPS_CATEGORIES)[number])) {
    throw new FinanceValidationError('Invalid category');
  }

  return withFinanceTx(async (client) => {
    if (id) {
      const prev = (await q<OperationalCost>(client, 'SELECT * FROM cost_center_operational_costs WHERE id=$1', [id])).rows[0];
      if (!prev) throw new FinanceNotFoundError('Operational cost not found');
      const { rows } = await q<OperationalCost>(
        client,
        `UPDATE cost_center_operational_costs
         SET cost_name=$1, monthly_amount=$2, category=$3, active=$4, notes=$5, sort_order=$6, updated_by=$7, updated_at=NOW()
         WHERE id=$8 RETURNING *`,
        [
          costName,
          amount,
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
      return rows[0];
    }

    const { rows } = await q<OperationalCost>(
      client,
      `INSERT INTO cost_center_operational_costs
        (cost_name, monthly_amount, category, active, notes, sort_order, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        costName,
        amount,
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
    return rows[0];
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
