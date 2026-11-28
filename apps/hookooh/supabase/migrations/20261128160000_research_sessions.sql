-- Independent research sessions per project + platform (competitors/content scoped to session).

CREATE TABLE IF NOT EXISTS public.youtube_research_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.youtube_research_projects(id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT 'youtube',
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'competitors_selected', 'fetching', 'data_fetched', 'analyzing', 'analysis_completed', 'failed')),
  created_by UUID,
  saas_account_id UUID,
  partner_id UUID,
  fetched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_youtube_research_sessions_project
  ON public.youtube_research_sessions (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.youtube_research_session_channels (
  session_id UUID NOT NULL REFERENCES public.youtube_research_sessions(id) ON DELETE CASCADE,
  channel_id UUID NOT NULL REFERENCES public.youtube_channels(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'competitor'
    CHECK (relationship IN ('own', 'competitor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, channel_id)
);

CREATE TABLE IF NOT EXISTS public.youtube_research_session_videos (
  session_id UUID NOT NULL REFERENCES public.youtube_research_sessions(id) ON DELETE CASCADE,
  video_id UUID NOT NULL REFERENCES public.youtube_videos(id) ON DELETE CASCADE,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, video_id)
);

CREATE INDEX IF NOT EXISTS idx_youtube_research_session_videos_session
  ON public.youtube_research_session_videos (session_id, linked_at DESC);

ALTER TABLE public.youtube_research_reports
  ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES public.youtube_research_sessions(id) ON DELETE SET NULL;

ALTER TABLE public.youtube_ai_analyses
  ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES public.youtube_research_sessions(id) ON DELETE SET NULL;
