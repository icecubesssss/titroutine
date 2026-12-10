-- 21_health_micros_and_saved_foods.sql
-- Adds sodium_mg & sugar_g tracking to calorie_logs and creates saved_foods for 1-tap reuse.

ALTER TABLE public.calorie_logs
  ADD COLUMN IF NOT EXISTS sodium_mg NUMERIC(7,1) CHECK (sodium_mg IS NULL OR (sodium_mg >= 0 AND sodium_mg <= 50000)),
  ADD COLUMN IF NOT EXISTS sugar_g NUMERIC(5,1) CHECK (sugar_g IS NULL OR (sugar_g >= 0 AND sugar_g <= 1000));

CREATE TABLE IF NOT EXISTS public.saved_foods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🍽️',
  meal_type TEXT NOT NULL DEFAULT 'other' CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  calories INTEGER NOT NULL CHECK (calories > 0 AND calories <= 10000),
  protein_g NUMERIC(5,1) CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 500)),
  carbs_g NUMERIC(5,1) CHECK (carbs_g IS NULL OR (carbs_g >= 0 AND carbs_g <= 1000)),
  fat_g NUMERIC(5,1) CHECK (fat_g IS NULL OR (fat_g >= 0 AND fat_g <= 300)),
  sodium_mg NUMERIC(7,1) CHECK (sodium_mg IS NULL OR (sodium_mg >= 0 AND sodium_mg <= 50000)),
  sugar_g NUMERIC(5,1) CHECK (sugar_g IS NULL OR (sugar_g >= 0 AND sugar_g <= 1000)),
  use_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_saved_foods_user_created
  ON public.saved_foods (user_id, use_count DESC, created_at DESC);

ALTER TABLE public.saved_foods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own saved foods" ON public.saved_foods;
CREATE POLICY "Users can view own saved foods"
  ON public.saved_foods FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own saved foods" ON public.saved_foods;
CREATE POLICY "Users can insert own saved foods"
  ON public.saved_foods FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own saved foods" ON public.saved_foods;
CREATE POLICY "Users can update own saved foods"
  ON public.saved_foods FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own saved foods" ON public.saved_foods;
CREATE POLICY "Users can delete own saved foods"
  ON public.saved_foods FOR DELETE
  USING (auth.uid() = user_id);
