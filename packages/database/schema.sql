-- Titroutine Supabase Schema
-- Phase 2: Dữ liệu & Xác thực (Cập nhật Hoàn chỉnh cho Gamification)

-- 1. Profiles (Tài khoản User và thông tin cơ bản)
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE,
  timezone TEXT DEFAULT 'UTC',
  coins INTEGER DEFAULT 0,
  streak_freezes INTEGER DEFAULT 0,
  current_streak INTEGER DEFAULT 0,
  total_exp INTEGER DEFAULT 0, -- (Đóng băng) EXP habit cũ; giữ cho tương thích, không còn tăng
  pet_stage INTEGER DEFAULT 0, -- 0: Trứng, 1: Thỏ con, v.v. (tiến hóa theo STREAK)
  affection_level INTEGER DEFAULT 0, -- Độ thân thiết với thú (từ vuốt ve/chơi/cho ăn), 0-100
  pet_exp INTEGER DEFAULT 0, -- EXP NUÔI (chỉ từ việc cho ăn) → tính pet level → mở khóa phòng
  satiety INTEGER DEFAULT 100, -- Thanh No (0-100), giảm dần mỗi ngày, hồi khi cho ăn
  last_fed_date DATE, -- Ngày cho ăn gần nhất: tính giảm No + thưởng nuôi mỗi ngày
  last_interact_at TIMESTAMPTZ, -- Lần tương tác gần nhất (cooldown chống spam vuốt ve/chơi)
  affection_today INTEGER DEFAULT 0, -- Affection đã nhận trong ngày (daily cap; reset khi qua ngày)
  last_neighbor_gift_date DATE, -- Ngày nhận quà thăm hàng xóm gần nhất (1 lần/ngày)
  last_active_date DATE, -- Dùng để tự động reset/kiểm tra streak
  last_checkin_date DATE, -- Dùng để ghi nhận điểm danh mỗi ngày và thưởng xu
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bật RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- 2. Habits (Các thói quen cần theo dõi)
CREATE TABLE public.habits (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  type TEXT DEFAULT 'boolean', -- boolean, timer, counter
  config JSONB DEFAULT '{}'::jsonb, -- e.g., { "target_time": 1800, "target_count": 5 }
  frequency JSONB DEFAULT '{"type": "daily"}'::jsonb, -- e.g., { "type": "weekly", "days": [1, 3, 5] }
  time_of_day TEXT DEFAULT 'anytime', -- morning, afternoon, evening, anytime
  is_private BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  archived_at TIMESTAMPTZ
);

ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can CRUD own habits" ON public.habits FOR ALL USING (auth.uid() = user_id);

-- 3. Habit Logs (Lịch sử check-in hàng ngày)
CREATE TABLE public.habit_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  habit_id UUID REFERENCES public.habits(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL, -- Ngày theo timezone của user
  is_completed BOOLEAN DEFAULT FALSE,
  is_failed BOOLEAN DEFAULT FALSE, -- Ngày bị đánh dấu fail (migration 14)
  value INTEGER, -- Cho dạng timer/counter (e.g., số phút, số lần)
  used_freeze BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(habit_id, date)
);

ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can CRUD own habit logs" ON public.habit_logs FOR ALL USING (auth.uid() = user_id);

-- 4. Inventory & Room (Đồ đạc trong phòng Pet)
CREATE TABLE public.inventory (
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  equipped_items JSONB DEFAULT '{}'::jsonb, -- e.g., { "bed": "bed_wood", "wallpaper": "wall_yellow" }
  unlocked_items JSONB DEFAULT '[]'::jsonb, -- Array các item ID đã mua/mở khóa
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can CRUD own inventory" ON public.inventory FOR ALL USING (auth.uid() = user_id);

-- 5. Memories (Sổ tay kỷ niệm/Album ảnh đã mở khóa)
CREATE TABLE public.memories (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  memory_key TEXT NOT NULL, -- Ví dụ: 'memory_day_1', 'memory_day_30'
  unlocked_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, memory_key)
);

ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own memories" ON public.memories FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own memories" ON public.memories FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Trigger auto-create profile on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (new.id);
  
  INSERT INTO public.inventory (user_id)
  VALUES (new.id);
  
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION: Pet nurture (feeding) + rooms + neighbours.
-- Run once on an existing Supabase database. Idempotent (IF NOT EXISTS). The
-- DEFAULTs backfill existing rows, so no one starts "starving" after rollout
-- (satiety = 100, and NULL last_fed_date is treated as full in game.ts).
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pet_exp INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS satiety INTEGER DEFAULT 100;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_fed_date DATE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_interact_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS affection_today INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_neighbor_gift_date DATE;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 04: Finch-level Cozy Connected Loop Upgrade
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS personality_curiosity INTEGER DEFAULT 10;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS personality_compassion INTEGER DEFAULT 10;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS personality_resilience INTEGER DEFAULT 10;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS personality_energy INTEGER DEFAULT 10;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pet_likes TEXT[] DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pet_dislikes TEXT[] DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS adventure_energy INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS adventure_status TEXT DEFAULT 'idle';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS adventure_start_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS adventure_story_id TEXT;

ALTER TABLE public.inventory ADD COLUMN IF NOT EXISTS consumables JSONB DEFAULT '{"carrot": 0, "cake": 0, "feast": 0, "toy_ball": 0, "toy_bear": 0}'::jsonb;

CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  friend_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, friend_id)
);
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own friendships" ON public.friendships FOR SELECT USING (auth.uid() = user_id OR auth.uid() = friend_id);
CREATE POLICY "Users can manage own friendships" ON public.friendships FOR ALL USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.social_vibes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  vibe_type TEXT NOT NULL,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.social_vibes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own received vibes" ON public.social_vibes FOR SELECT USING (auth.uid() = receiver_id);
CREATE POLICY "Users can send vibes" ON public.social_vibes FOR INSERT WITH CHECK (auth.uid() = sender_id);
CREATE POLICY "Users can update own received vibes" ON public.social_vibes FOR UPDATE USING (auth.uid() = receiver_id);

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 06: Tasks Management and Focus Tokens Currency
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS focus_tokens INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  status TEXT DEFAULT 'todo' NOT NULL, -- 'todo', 'in_progress', 'done'
  priority TEXT DEFAULT 'medium' NOT NULL, -- 'low', 'medium', 'high'
  assignee_type TEXT DEFAULT 'self' NOT NULL, -- 'self', 'pet'
  focus_duration INTEGER DEFAULT 25 NOT NULL, -- in minutes
  is_private BOOLEAN DEFAULT FALSE,
  deadline TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own tasks" ON public.tasks;
CREATE POLICY "Users can manage own tasks" ON public.tasks FOR ALL USING (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 07: Habit-Rabbit-style Messy Room Cleaning
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cleaning_energy INTEGER DEFAULT 0;
-- Map of mess-spot id -> true once cleaned, e.g. {"bedroom_socks": true}
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cleaned_spots JSONB DEFAULT '{}'::jsonb;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 08: Vacation Mode + Neglect Consequence
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS vacation_mode BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_neglect_date DATE;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 09: Draggable Room Decor
-- ────────────────────────────────────────────────────────────────────────────
-- { "<roomId>": { "x": 12.5, "y": 80 } } — % of room viewport; missing = legacy corner
ALTER TABLE public.inventory ADD COLUMN IF NOT EXISTS decor_positions JSONB DEFAULT '{}'::jsonb;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 10: Neighbours — cross-user read access
-- ────────────────────────────────────────────────────────────────────────────
-- (`tasks.is_private` / `habits.is_private` are declared inline above.)
-- Basic profile + equipped inventory of other users is readable so a neighbour's
-- room and companion can be rendered. Task/habit visibility is narrowed to
-- friends-only in migration 11 below.
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view all profiles" ON public.profiles
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can view all inventory" ON public.inventory;
CREATE POLICY "Users can view all inventory" ON public.inventory
  FOR SELECT USING (auth.role() = 'authenticated');

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 11: Characters, Neighbour Visits & Co-op Interactions
-- ────────────────────────────────────────────────────────────────────────────
-- See migrations/11_phase3_visits_and_coop.sql for the annotated version.

-- Swappable companion character (must match a key in lib/characters.ts).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS character_id TEXT DEFAULT 'pandagirl';
-- User-chosen companion name. NULL = fall back to the character's default name.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS character_name TEXT;
-- Who may drop by: 'friends' (default) or 'nobody'.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS visit_privacy TEXT DEFAULT 'friends';

-- The rendered room is ALWAYS the host's room:
--   "I go to X"       → visitor_id = me, host_id = X   (I see X's room)
--   "I invite X over" → visitor_id = X,  host_id = me  (I see my room + X)
CREATE TABLE IF NOT EXISTS public.visit_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  visitor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  host_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  initiated_by UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL, -- 'active' | 'ended'
  started_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  ended_at TIMESTAMPTZ,
  seen_by_host BOOLEAN DEFAULT FALSE NOT NULL,
  CONSTRAINT visit_sessions_no_self CHECK (visitor_id <> host_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS visit_sessions_one_active_per_visitor
  ON public.visit_sessions (visitor_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS visit_sessions_host_active_idx
  ON public.visit_sessions (host_id, status);
CREATE INDEX IF NOT EXISTS visit_sessions_host_recent_idx
  ON public.visit_sessions (host_id, started_at DESC);
ALTER TABLE public.visit_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view visits" ON public.visit_sessions;
CREATE POLICY "Participants can view visits" ON public.visit_sessions
  FOR SELECT USING (auth.uid() = visitor_id OR auth.uid() = host_id);

DROP POLICY IF EXISTS "Participants can start visits" ON public.visit_sessions;
CREATE POLICY "Participants can start visits" ON public.visit_sessions
  FOR INSERT WITH CHECK (
    auth.uid() = initiated_by
    AND (auth.uid() = visitor_id OR auth.uid() = host_id)
    AND EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.user_id = auth.uid()
        AND f.friend_id = CASE WHEN auth.uid() = visitor_id THEN host_id ELSE visitor_id END
    )
  );

DROP POLICY IF EXISTS "Participants can update visits" ON public.visit_sessions;
CREATE POLICY "Participants can update visits" ON public.visit_sessions
  FOR UPDATE USING (auth.uid() = visitor_id OR auth.uid() = host_id);

-- Free-play co-op: the actor is rewarded immediately, the target claims theirs
-- later (same claim pattern as social_vibes — avoids SECURITY DEFINER writes).
CREATE TABLE IF NOT EXISTS public.coop_interactions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  session_id UUID REFERENCES public.visit_sessions(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  target_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  kind TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  claimed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS coop_interactions_target_unclaimed_idx
  ON public.coop_interactions (target_id, claimed_at);
CREATE INDEX IF NOT EXISTS coop_interactions_actor_day_idx
  ON public.coop_interactions (actor_id, kind, created_at DESC);
ALTER TABLE public.coop_interactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants can view coop interactions" ON public.coop_interactions;
CREATE POLICY "Participants can view coop interactions" ON public.coop_interactions
  FOR SELECT USING (auth.uid() = actor_id OR auth.uid() = target_id);

DROP POLICY IF EXISTS "Actors can send coop interactions" ON public.coop_interactions;
CREATE POLICY "Actors can send coop interactions" ON public.coop_interactions
  FOR INSERT WITH CHECK (auth.uid() = actor_id AND actor_id <> target_id);

DROP POLICY IF EXISTS "Targets can claim coop interactions" ON public.coop_interactions;
CREATE POLICY "Targets can claim coop interactions" ON public.coop_interactions
  FOR UPDATE USING (auth.uid() = target_id);

-- Everyone is a neighbour by default (small private deployment): new profiles are
-- mutually befriended with every existing profile.
CREATE OR REPLACE FUNCTION public.auto_befriend_everyone()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.friendships (user_id, friend_id)
  SELECT NEW.id, p.id FROM public.profiles p WHERE p.id <> NEW.id
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  INSERT INTO public.friendships (user_id, friend_id)
  SELECT p.id, NEW.id FROM public.profiles p WHERE p.id <> NEW.id
  ON CONFLICT (user_id, friend_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_created_auto_befriend ON public.profiles;
CREATE TRIGGER on_profile_created_auto_befriend
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.auto_befriend_everyone();

INSERT INTO public.friendships (user_id, friend_id)
SELECT a.id, b.id
FROM public.profiles a
CROSS JOIN public.profiles b
WHERE a.id <> b.id
ON CONFLICT (user_id, friend_id) DO NOTHING;

-- Narrow migration 10's blanket access: public tasks/habits are visible to
-- friends only.
DROP POLICY IF EXISTS "Users can view public tasks" ON public.tasks;
CREATE POLICY "Users can view public tasks" ON public.tasks
  FOR SELECT USING (
    auth.uid() = user_id
    OR (
      is_private = FALSE
      AND EXISTS (
        SELECT 1 FROM public.friendships f
        WHERE f.user_id = auth.uid() AND f.friend_id = tasks.user_id
      )
    )
  );

DROP POLICY IF EXISTS "Users can view public habits" ON public.habits;
CREATE POLICY "Users can view public habits" ON public.habits
  FOR SELECT USING (
    auth.uid() = user_id
    OR (
      is_private = FALSE
      AND EXISTS (
        SELECT 1 FROM public.friendships f
        WHERE f.user_id = auth.uid() AND f.friend_id = habits.user_id
      )
    )
  );

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 12: Streak Milestone Badges
-- Purchasable once a streak crosses its threshold (catalogue in lib/badges.ts).
-- Unlike decor (one "object" per room), a user can own many badges at once —
-- each hangs in the room independently, so it needs its own row + position.
-- ────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.badges (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  badge_key TEXT NOT NULL, -- e.g. 'badge_streak_7' — must match lib/badges.ts
  purchased_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  visible BOOLEAN DEFAULT TRUE NOT NULL, -- tap-to-hide in the room
  pos_x REAL DEFAULT 50 NOT NULL, -- % of the room canvas, like decor_positions
  pos_y REAL DEFAULT 40 NOT NULL,
  UNIQUE(user_id, badge_key)
);
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own badges" ON public.badges FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own badges" ON public.badges FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own badges" ON public.badges FOR UPDATE USING (auth.uid() = user_id);

-- Highest streak milestone the "you unlocked a badge!" celebration has already
-- been shown for, so it fires once per milestone instead of every page load.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS badge_milestone_seen INTEGER DEFAULT 0 NOT NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 13: Open Neighborhood (Tự động kết nối mọi cư dân)
-- ────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
CREATE POLICY "Users can view all profiles" ON public.profiles
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can view public tasks" ON public.tasks;
CREATE POLICY "Users can view public tasks" ON public.tasks
  FOR SELECT USING (auth.uid() = user_id OR is_private = FALSE);

DROP POLICY IF EXISTS "Users can view public habits" ON public.habits;
CREATE POLICY "Users can view public habits" ON public.habits
  FOR SELECT USING (auth.uid() = user_id OR is_private = FALSE);

DROP POLICY IF EXISTS "Participants can start visits" ON public.visit_sessions;
CREATE POLICY "Participants can start visits" ON public.visit_sessions
  FOR INSERT WITH CHECK (
    auth.uid() = initiated_by
    AND (auth.uid() = visitor_id OR auth.uid() = host_id)
  );

INSERT INTO public.friendships (user_id, friend_id)
SELECT a.id, b.id
FROM public.profiles a
CROSS JOIN public.profiles b
WHERE a.id <> b.id
ON CONFLICT (user_id, friend_id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 15: Neighbour habit logs + Feedback chat
-- ────────────────────────────────────────────────────────────────────────────

-- 1. Hàng xóm xem được lịch sử hoàn thành của thói quen CÔNG KHAI (để hiện
--    "hôm nay đã làm" + streak từng thói quen). Thói quen riêng tư vẫn ẩn.
DROP POLICY IF EXISTS "Users can view logs of public habits" ON public.habit_logs;
CREATE POLICY "Users can view logs of public habits" ON public.habit_logs
  FOR SELECT USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.habits h
      WHERE h.id = habit_logs.habit_id AND h.is_private = FALSE
    )
  );

-- 2. Admin (người nhận feedback). Kiểm tra qua hàm SECURITY DEFINER để policy
--    không phải tự đọc bảng app_admins (bảng này không ai đọc được ngoài chính mình).
CREATE TABLE IF NOT EXISTS public.app_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can see own row" ON public.app_admins;
CREATE POLICY "Admins can see own row" ON public.app_admins
  FOR SELECT USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_admins WHERE user_id = auth.uid());
$$;

-- Tài khoản nhận feedback. Đổi email ở đây nếu muốn admin khác.
INSERT INTO public.app_admins (user_id)
SELECT id FROM auth.users WHERE email IN ('thaitd.mathtech@gmail.com', 'dinhthai.ctv@gmail.com')
ON CONFLICT (user_id) DO NOTHING;

-- 3. Tin nhắn feedback: mỗi người dùng có đúng 1 cuộc hội thoại với admin
--    (thread_user_id = người dùng đó). from_admin = tin admin trả lời.
CREATE TABLE IF NOT EXISTS public.feedback_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  from_admin BOOLEAN NOT NULL DEFAULT FALSE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS feedback_messages_thread_idx
  ON public.feedback_messages (thread_user_id, created_at);

ALTER TABLE public.feedback_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read own feedback thread" ON public.feedback_messages;
CREATE POLICY "Read own feedback thread" ON public.feedback_messages
  FOR SELECT USING (auth.uid() = thread_user_id OR public.is_app_admin());

DROP POLICY IF EXISTS "Send feedback" ON public.feedback_messages;
CREATE POLICY "Send feedback" ON public.feedback_messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id
    AND (
      (from_admin = FALSE AND auth.uid() = thread_user_id)
      OR (from_admin = TRUE AND public.is_app_admin())
    )
  );

DROP POLICY IF EXISTS "Mark feedback read" ON public.feedback_messages;
CREATE POLICY "Mark feedback read" ON public.feedback_messages
  FOR UPDATE USING (auth.uid() = thread_user_id OR public.is_app_admin());

-- Chỉ cho phép sửa cột read_at (không sửa nội dung tin nhắn).
REVOKE UPDATE ON public.feedback_messages FROM authenticated, anon;
GRANT UPDATE (read_at) ON public.feedback_messages TO authenticated;

-- 4. Realtime để chat cập nhật ngay (bỏ qua nếu đã có trong publication).
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_messages;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 16: "Có gì mới" — popup thông báo cập nhật chỉ hiện 1 lần
-- ────────────────────────────────────────────────────────────────────────────
-- Lưu phiên bản thông báo (WHATS_NEW_VERSION trong lib/announcements.ts) mà
-- người dùng đã đóng, để không hiện lại — kể cả khi đổi thiết bị.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS whats_new_seen TEXT;

-- ────────────────────────────────────────────────────────────────────────────
-- MIGRATION 17: User Preferences (Calendar & Task Views) + Freeze Milestones
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{"calendar_view": "week", "task_view": "kanban", "claimed_freeze_milestones": []}'::jsonb;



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
