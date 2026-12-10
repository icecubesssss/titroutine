-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 18: Meditation Sessions
-- ────────────────────────────────────────────────────────────────────────────
-- Dedicated meditation practice log so users can replace a daily meditation
-- habit with a focused timer experience while keeping streak & coin rewards.

CREATE TABLE IF NOT EXISTS public.meditation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  mode TEXT NOT NULL DEFAULT 'timed' CHECK (mode IN ('timed', 'open')),
  bell_sound TEXT NOT NULL DEFAULT 'singing_bowl',
  mood_after TEXT,
  note TEXT,
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_meditation_sessions_user_date
  ON public.meditation_sessions (user_id, date DESC, created_at DESC);

ALTER TABLE public.meditation_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own meditation sessions" ON public.meditation_sessions;
CREATE POLICY "Users can view own meditation sessions"
  ON public.meditation_sessions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own meditation sessions" ON public.meditation_sessions;
CREATE POLICY "Users can insert own meditation sessions"
  ON public.meditation_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own meditation sessions" ON public.meditation_sessions;
CREATE POLICY "Users can delete own meditation sessions"
  ON public.meditation_sessions FOR DELETE
  USING (auth.uid() = user_id);
