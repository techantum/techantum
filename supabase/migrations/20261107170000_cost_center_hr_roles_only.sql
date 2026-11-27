-- Remove seeded static role rates; Cost Center roles come from live HR designations only.

DELETE FROM public.cost_center_role_rates
WHERE role_key IN (
  'project_lead',
  'sr_developer',
  'developer',
  'jr_developer',
  'qa',
  'ui_ux',
  'devops',
  'account_manager',
  'other'
);
