-- Human-readable project references (PRJ-001) for research projects.

ALTER TABLE public.youtube_research_projects
  ADD COLUMN IF NOT EXISTS project_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS youtube_research_projects_saas_code_uidx
  ON public.youtube_research_projects (saas_account_id, project_code)
  WHERE saas_account_id IS NOT NULL AND project_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS youtube_research_projects_partner_code_uidx
  ON public.youtube_research_projects (partner_id, project_code)
  WHERE partner_id IS NOT NULL AND saas_account_id IS NULL AND project_code IS NOT NULL;

-- Backfill existing rows per tenant with sequential PRJ-### codes.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(saas_account_id::text, partner_id::text, 'legacy')
      ORDER BY created_at ASC NULLS LAST, id
    ) AS rn
  FROM public.youtube_research_projects
  WHERE project_code IS NULL
)
UPDATE public.youtube_research_projects p
SET project_code = 'PRJ-' || LPAD(ranked.rn::text, 3, '0')
FROM ranked
WHERE p.id = ranked.id;
