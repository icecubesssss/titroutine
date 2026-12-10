-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 20: Body Metrics (BMR/TDEE/WHtR) & Periodic Weigh-in Schedule
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.health_goals
  ADD COLUMN IF NOT EXISTS age INTEGER CHECK (age IS NULL OR (age >= 10 AND age <= 120)),
  ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IS NULL OR gender IN ('male', 'female')),
  ADD COLUMN IF NOT EXISTS activity_level TEXT NOT NULL DEFAULT 'light'
    CHECK (activity_level IN ('sedentary', 'light', 'moderate', 'active')),
  ADD COLUMN IF NOT EXISTS goal_mode TEXT NOT NULL DEFAULT 'maintain'
    CHECK (goal_mode IN ('lose', 'maintain', 'gain')),
  ADD COLUMN IF NOT EXISTS weigh_in_frequency TEXT NOT NULL DEFAULT 'weekly'
    CHECK (weigh_in_frequency IN ('weekly', 'biweekly', 'monthly'));

ALTER TABLE public.weight_logs
  ADD COLUMN IF NOT EXISTS waist_cm NUMERIC(5,1)
    CHECK (waist_cm IS NULL OR (waist_cm >= 30 AND waist_cm <= 250));
