// Prints what push notifications need: `npm run push:keys -- https://your-app-address`
// Run it once. New keys mean every device has to switch notifications on again.
import { randomBytes } from "node:crypto";
import * as webpush from "web-push";

const input = process.argv[2] ?? "";
let origin;
try {
  const url = new URL(input);
  if (url.protocol !== "https:") throw new Error();
  origin = url.origin;
} catch {
  console.error("Cần địa chỉ app (https), ví dụ: npm run push:keys -- https://ten-app.vercel.app");
  process.exit(1);
}

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
const secret = randomBytes(32).toString("hex");

console.log(`
=== 1. Vercel → Settings → Environment Variables (thêm 5 biến, rồi Redeploy) ===

VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
CRON_SECRET=${secret}
APP_URL=${origin}
SUPABASE_SERVICE_ROLE_KEY=<Supabase → Project Settings → API Keys → service_role / secret>

=== 2. Supabase → SQL Editor (chạy SAU migration 25 và sau khi Redeploy xong) ===

create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('titroutine-push', '*/15 * * * *', $$
  select net.http_post(
    url := '${origin}/api/push/cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ${secret}'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

Tắt lịch: select cron.unschedule('titroutine-push');
Đừng gửi những dòng này cho ai, cũng đừng đưa vào git.
`);
