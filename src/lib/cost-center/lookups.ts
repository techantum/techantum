import { q } from '@/lib/finance/db';
import { listActiveEstimationResources, listRoleRates } from './rates';
import { getSettings } from './settings';
import { overheadSnapshot } from './operational';

export async function costCenterLookups() {
  const [clients, projects, estimationResources, roles, settings, overhead, projectTypes] = await Promise.all([
    q(
      undefined,
      `SELECT id, client_code, name, status
       FROM ops_clients
       WHERE status IS DISTINCT FROM 'inactive'
       ORDER BY name`
    ),
    q(
      undefined,
      `SELECT p.id, p.project_code, p.project_name, p.client_id, p.category, c.name AS client_name
       FROM project_management_projects p
       LEFT JOIN ops_clients c ON c.id = p.client_id
       WHERE p.archived_at IS NULL
       ORDER BY p.project_name`
    ),
    listActiveEstimationResources(),
    listRoleRates(true),
    getSettings(),
    overheadSnapshot(),
    q(
      undefined,
      `SELECT id, name FROM project_management_project_types WHERE active = TRUE ORDER BY sort_order, name`
    ).catch(() => ({ rows: [] as { id: string; name: string }[] })),
  ]);

  const resources = estimationResources.rows.map((r) => ({
    id: r.employee_id,
    employee_code: r.employee_code,
    full_name: r.full_name,
    designation: r.designation,
    department: r.department,
    annual_ctc: r.annual_ctc,
    hourly_cost: String(r.hourly_cost),
    monthly_salary: r.monthly_salary,
  }));

  return {
    clients: clients.rows,
    projects: projects.rows,
    /** Only active payroll resources enabled for estimation */
    employees: resources,
    resources,
    roles,
    settings,
    overhead,
    projectTypes: projectTypes.rows,
    productive_hours_per_month: estimationResources.productive_hours_per_month,
  };
}
