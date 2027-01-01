-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 26: When a task in progress was started
-- ────────────────────────────────────────────────────────────────────────────
-- The web app, the browser extension and AgentPet all count up from this. `updated_at`
-- also moves when a task is only edited. Safe to run more than once.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
UPDATE public.tasks SET started_at = updated_at WHERE status = 'in_progress' AND started_at IS NULL;

CREATE OR REPLACE FUNCTION public.set_task_started_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'in_progress' THEN
    -- Finished by mistake and taken back soon after: the clock goes on.
    IF TG_OP = 'UPDATE' AND OLD.status = 'done' AND OLD.started_at IS NOT NULL
       AND OLD.completed_at > now() - INTERVAL '10 minutes' THEN
      NEW.started_at := OLD.started_at;
    ELSE
      NEW.started_at := now();
    END IF;
  ELSIF NEW.status = 'todo' THEN
    NEW.started_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tasks_started_at ON public.tasks;
CREATE TRIGGER tasks_started_at
  BEFORE INSERT OR UPDATE OF status ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_task_started_at();
