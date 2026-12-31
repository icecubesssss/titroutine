-- 24_goals_and_vision_board.sql
-- Yearly goals split into month/week/day steps, progress by number, and a vision
-- board per year. Everything here is readable by every signed-in user, like public
-- tasks and habits; only the owner can write.

-- ── Goals ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  title TEXT NOT NULL,
  why TEXT,
  area TEXT NOT NULL DEFAULT 'growth',
  kind TEXT NOT NULL DEFAULT 'steps' CHECK (kind IN ('steps', 'number')),
  target_value NUMERIC CHECK (target_value > 0), -- only for kind = 'number'
  unit TEXT,
  starts_on DATE NOT NULL,
  due_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (due_on >= starts_on),
  CHECK (kind = 'steps' OR target_value IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS goals_user_year_idx ON public.goals (user_id, year);

CREATE TABLE IF NOT EXISTS public.goal_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  local_date DATE NOT NULL,
  amount NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS goal_logs_goal_idx ON public.goal_logs (goal_id, local_date);

-- Steps of a goal are ordinary tasks. A week or month step has its last day as
-- deadline, so the board and the calendar need no special case.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS period TEXT CHECK (period IN ('week', 'month'));
CREATE INDEX IF NOT EXISTS tasks_goal_idx ON public.tasks (goal_id);
CREATE INDEX IF NOT EXISTS tasks_parent_idx ON public.tasks (parent_id);
ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL;

-- When a task was finished. `updated_at` also moves when it is only edited.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
UPDATE public.tasks SET completed_at = updated_at WHERE status = 'done' AND completed_at IS NULL;

CREATE OR REPLACE FUNCTION public.set_task_completed_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'done' THEN
    NEW.completed_at := COALESCE(NEW.completed_at, now());
  ELSE
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tasks_completed_at ON public.tasks;
CREATE TRIGGER tasks_completed_at
  BEFORE INSERT OR UPDATE OF status ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_task_completed_at();

-- ── Vision board ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vision_boards (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  theme TEXT,
  letter TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, year)
);

CREATE TABLE IF NOT EXISTS public.vision_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  path TEXT NOT NULL UNIQUE, -- in the `vision` bucket: <user id>/<uuid>.<ext>
  caption TEXT,
  area TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vision_images_user_year_idx ON public.vision_images (user_id, year, position);

-- ── Row level security ───────────────────────────────────────────────────────
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['goals', 'goal_logs', 'vision_boards', 'vision_images'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Owner manages %s" ON public.%I', t, t);
    EXECUTE format('CREATE POLICY "Owner manages %s" ON public.%I FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "Signed-in users view %s" ON public.%I', t, t);
    EXECUTE format('CREATE POLICY "Signed-in users view %s" ON public.%I FOR SELECT TO authenticated USING (true)', t, t);
  END LOOP;
END $$;

-- ── Photos: private bucket, opened through signed links ──────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('vision', 'vision', FALSE, 2097152, ARRAY['image/webp', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Signed-in users view vision photos" ON storage.objects;
CREATE POLICY "Signed-in users view vision photos" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'vision');
DROP POLICY IF EXISTS "Owner uploads vision photos" ON storage.objects;
CREATE POLICY "Owner uploads vision photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'vision' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Owner deletes vision photos" ON storage.objects;
CREATE POLICY "Owner deletes vision photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'vision' AND (storage.foldername(name))[1] = auth.uid()::text);
