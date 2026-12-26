-- 23_sos_clean_days.sql
-- Days the user explicitly confirmed as clean. A day with neither a row here nor
-- an sos_incidents row is "undeclared": it triggers the reminder and is left out
-- of the stats instead of being silently counted as clean.

CREATE TABLE IF NOT EXISTS public.sos_clean_days (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  local_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_date)
);

ALTER TABLE public.sos_clean_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own sos_clean_days" ON public.sos_clean_days;
CREATE POLICY "Users manage own sos_clean_days"
  ON public.sos_clean_days
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
