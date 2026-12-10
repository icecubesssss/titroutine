-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 19: Health Tracking — Weight & Calories
-- ────────────────────────────────────────────────────────────────────────────
-- Dedicated tables for daily weight check-ins, food/exercise calorie logs,
-- and personal health targets. All tables enforce row-level security per user.

CREATE TABLE IF NOT EXISTS public.health_goals (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  daily_calorie_target INTEGER NOT NULL DEFAULT 2000 CHECK (daily_calorie_target >= 800 AND daily_calorie_target <= 8000),
  target_weight_kg NUMERIC(5,2) CHECK (target_weight_kg IS NULL OR (target_weight_kg >= 20 AND target_weight_kg <= 350)),
  start_weight_kg NUMERIC(5,2) CHECK (start_weight_kg IS NULL OR (start_weight_kg >= 20 AND start_weight_kg <= 350)),
  height_cm NUMERIC(5,1) CHECK (height_cm IS NULL OR (height_cm >= 80 AND height_cm <= 250)),
  protein_target_g INTEGER CHECK (protein_target_g IS NULL OR (protein_target_g >= 0 AND protein_target_g <= 500)),
  carbs_target_g INTEGER CHECK (carbs_target_g IS NULL OR (carbs_target_g >= 0 AND carbs_target_g <= 1000)),
  fat_target_g INTEGER CHECK (fat_target_g IS NULL OR (fat_target_g >= 0 AND fat_target_g <= 300)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.health_goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own health goals" ON public.health_goals;
CREATE POLICY "Users can view own health goals"
  ON public.health_goals FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own health goals" ON public.health_goals;
CREATE POLICY "Users can insert own health goals"
  ON public.health_goals FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own health goals" ON public.health_goals;
CREATE POLICY "Users can update own health goals"
  ON public.health_goals FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ── Weight Logs (one canonical entry per day, upsertable) ───────────────────

CREATE TABLE IF NOT EXISTS public.weight_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  weight_kg NUMERIC(5,2) NOT NULL CHECK (weight_kg >= 20 AND weight_kg <= 350),
  note TEXT,
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_weight_logs_user_date
  ON public.weight_logs (user_id, date DESC);

ALTER TABLE public.weight_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weight logs" ON public.weight_logs;
CREATE POLICY "Users can view own weight logs"
  ON public.weight_logs FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own weight logs" ON public.weight_logs;
CREATE POLICY "Users can insert own weight logs"
  ON public.weight_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own weight logs" ON public.weight_logs;
CREATE POLICY "Users can update own weight logs"
  ON public.weight_logs FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own weight logs" ON public.weight_logs;
CREATE POLICY "Users can delete own weight logs"
  ON public.weight_logs FOR DELETE
  USING (auth.uid() = user_id);

-- ── Calorie Logs (food intake & exercise burn) ──────────────────────────────

CREATE TABLE IF NOT EXISTS public.calorie_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'intake' CHECK (entry_type IN ('intake', 'burn')),
  meal_type TEXT NOT NULL DEFAULT 'other' CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'exercise', 'other')),
  name TEXT NOT NULL,
  calories INTEGER NOT NULL CHECK (calories > 0 AND calories <= 10000),
  protein_g NUMERIC(5,1) CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 500)),
  carbs_g NUMERIC(5,1) CHECK (carbs_g IS NULL OR (carbs_g >= 0 AND carbs_g <= 1000)),
  fat_g NUMERIC(5,1) CHECK (fat_g IS NULL OR (fat_g >= 0 AND fat_g <= 300)),
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_calorie_logs_user_date
  ON public.calorie_logs (user_id, date DESC, created_at DESC);

ALTER TABLE public.calorie_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own calorie logs" ON public.calorie_logs;
CREATE POLICY "Users can view own calorie logs"
  ON public.calorie_logs FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own calorie logs" ON public.calorie_logs;
CREATE POLICY "Users can insert own calorie logs"
  ON public.calorie_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own calorie logs" ON public.calorie_logs;
CREATE POLICY "Users can delete own calorie logs"
  ON public.calorie_logs FOR DELETE
  USING (auth.uid() = user_id);
