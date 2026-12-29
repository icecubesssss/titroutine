-- Xoá tài khoản không hoạt động quá 90 ngày.
-- Chạy trong Supabase → SQL Editor, TỪNG BƯỚC MỘT, theo thứ tự.
--
-- "Hoạt động" = lần gần nhất trong số: đăng nhập, phiên đăng nhập được làm mới,
-- hồ sơ thay đổi, điểm danh, hoặc ghi bất cứ dữ liệu nào (thói quen, công việc,
-- thiền, sức khoẻ, SOS, nhắn góp ý...). Tài khoản mới tạo chưa đủ 90 ngày và tài
-- khoản admin (bảng app_admins) không bao giờ bị tính.
--
-- KHÔNG HOÀN TÁC ĐƯỢC: xoá một tài khoản là xoá luôn mọi dữ liệu của họ.

-- ── BƯỚC 1: tạo hàm (chưa xoá gì) ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.inactive_users(p_days INTEGER)
RETURNS TABLE (id UUID, email TEXT, username TEXT, created_at TIMESTAMPTZ, last_seen TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  src RECORD;
BEGIN
  IF p_days IS NULL OR p_days < 30 THEN
    RAISE EXCEPTION 'p_days phải từ 30 trở lên';
  END IF;

  DROP TABLE IF EXISTS pg_temp.user_activity;
  CREATE TEMP TABLE user_activity (user_id UUID, seen TIMESTAMPTZ);

  INSERT INTO pg_temp.user_activity
    SELECT u.id, GREATEST(u.created_at, u.last_sign_in_at) FROM auth.users u;
  INSERT INTO pg_temp.user_activity
    SELECT p.id, GREATEST(p.updated_at, p.last_checkin_date::timestamptz, p.last_active_date::timestamptz)
    FROM public.profiles p;

  -- Mọi bảng có cột chỉ người dùng + cột thời gian. Tự dò, để bảng thêm sau này
  -- không bị bỏ sót.
  FOR src IN
    SELECT u.table_schema AS s, u.table_name AS t, u.column_name AS uc, d.column_name AS dc
    FROM information_schema.columns u
    JOIN information_schema.columns d
      ON d.table_schema = u.table_schema AND d.table_name = u.table_name
    JOIN information_schema.tables x
      ON x.table_schema = u.table_schema AND x.table_name = u.table_name AND x.table_type = 'BASE TABLE'
    WHERE u.data_type = 'uuid'
      AND d.column_name IN ('created_at', 'updated_at', 'started_at', 'purchased_at', 'unlocked_at')
      AND d.data_type = 'timestamp with time zone'
      AND ((u.table_schema = 'public'
            AND u.column_name IN ('user_id', 'sender_id', 'actor_id', 'initiated_by'))
        OR (u.table_schema = 'auth' AND u.table_name = 'sessions' AND u.column_name = 'user_id'))
  LOOP
    EXECUTE format(
      'INSERT INTO pg_temp.user_activity SELECT %I, max(%I) FROM %I.%I WHERE %I IS NOT NULL GROUP BY 1',
      src.uc, src.dc, src.s, src.t, src.uc
    );
  END LOOP;

  RETURN QUERY
    SELECT u.id, u.email::text, p.username, u.created_at, max(a.seen)
    FROM auth.users u
    JOIN pg_temp.user_activity a ON a.user_id = u.id
    LEFT JOIN public.profiles p ON p.id = u.id
    WHERE NOT EXISTS (SELECT 1 FROM public.app_admins ad WHERE ad.user_id = u.id)
    GROUP BY u.id, u.email, p.username, u.created_at
    HAVING max(a.seen) < now() - make_interval(days => p_days)
    ORDER BY max(a.seen);
END;
$$;
-- Hàm đọc được email: chỉ chủ dự án được gọi, không phải người dùng app.
REVOKE ALL ON FUNCTION public.inactive_users(INTEGER) FROM PUBLIC, anon, authenticated;

-- ── BƯỚC 2: xem ai sẽ bị xoá. Bấm "Export" để giữ lại danh sách. ────────────
SELECT * FROM public.inactive_users(90);

-- ── BƯỚC 3: xoá. Chỉ chạy sau khi đã xem bước 2. Bỏ dấu "--" ở 2 dòng dưới. ─
-- DELETE FROM auth.users WHERE id IN (SELECT i.id FROM public.inactive_users(90) i)
-- RETURNING email;

-- ── BƯỚC 4: dọn hàm ─────────────────────────────────────────────────────────
-- DROP FUNCTION public.inactive_users(INTEGER);
