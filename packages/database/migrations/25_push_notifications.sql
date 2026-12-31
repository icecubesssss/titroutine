-- 25_push_notifications.sql
-- Push notifications: the browsers to send to, what each user wants, and what was
-- already sent today. Safe to run again.

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'vi',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);

-- No row means the defaults.
CREATE TABLE IF NOT EXISTS public.push_settings (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  habits BOOLEAN NOT NULL DEFAULT TRUE,
  habits_hour SMALLINT NOT NULL DEFAULT 20 CHECK (habits_hour BETWEEN 5 AND 22),
  tasks BOOLEAN NOT NULL DEFAULT TRUE,
  tasks_hour SMALLINT NOT NULL DEFAULT 8 CHECK (tasks_hour BETWEEN 5 AND 22),
  neighbours BOOLEAN NOT NULL DEFAULT TRUE
);

-- One reminder of each kind per user and day.
CREATE TABLE IF NOT EXISTS public.push_sent (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  local_date DATE NOT NULL,
  PRIMARY KEY (user_id, kind, local_date)
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_settings ENABLE ROW LEVEL SECURITY;
-- No policy on push_subscriptions and push_sent: only the server (service role) uses them.
ALTER TABLE public.push_sent ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner manages push_settings" ON public.push_settings;
CREATE POLICY "Owner manages push_settings" ON public.push_settings
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
