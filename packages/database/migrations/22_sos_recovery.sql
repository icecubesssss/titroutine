-- 22_sos_recovery.sql
-- Private impulse-control & habit-recovery tracker ("Lọ SOS")

CREATE TABLE IF NOT EXISTS public.sos_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  onboarded_at TIMESTAMPTZ,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  clean_since TIMESTAMPTZ NOT NULL DEFAULT now(),
  pledge_count INTEGER NOT NULL DEFAULT 0 CHECK (pledge_count >= 0),
  broken_pledge_count INTEGER NOT NULL DEFAULT 0 CHECK (broken_pledge_count >= 0),
  last_pledge_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sos_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  local_date DATE NOT NULL,
  local_hour SMALLINT NOT NULL CHECK (local_hour >= 0 AND local_hour <= 23),
  mood_before TEXT NOT NULL DEFAULT 'Cô đơn có tổ chức',
  mood_after TEXT NOT NULL DEFAULT 'Trống rỗng toàn tập',
  trigger_reason TEXT NOT NULL DEFAULT 'Rảnh quá sinh nông nổi.',
  note TEXT,
  was_resisted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sos_incidents_user_occurred
  ON public.sos_incidents(user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_sos_incidents_user_date
  ON public.sos_incidents(user_id, local_date DESC);

CREATE TABLE IF NOT EXISTS public.sos_course_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL,
  xp_awarded INTEGER NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sos_course_completions_user
  ON public.sos_course_completions(user_id, completed_at DESC);

-- Row Level Security: 100% private per user
ALTER TABLE public.sos_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_course_completions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own sos_profiles" ON public.sos_profiles;
CREATE POLICY "Users manage own sos_profiles"
  ON public.sos_profiles
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own sos_incidents" ON public.sos_incidents;
CREATE POLICY "Users manage own sos_incidents"
  ON public.sos_incidents
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own sos_course_completions" ON public.sos_course_completions;
CREATE POLICY "Users manage own sos_course_completions"
  ON public.sos_course_completions
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
