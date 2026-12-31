# Quy trình làm việc trên Titroutine

Dành cho agent bắt đầu một phiên mới. `CLAUDE.md` có luật kiến trúc, file này có cách làm.

## 1. Đọc codebase cho nhanh

Đi từ rẻ đến đắt, dừng khi đã đủ:

1. `CLAUDE.md`: tự nạp, có luật không được phá.
2. `grep -n <từ khoá> PROJECT_MAP.md`: file nào làm gì, export gì, bảng dữ liệu nào nằm ở
   đâu. **Tìm bằng grep, không đọc cả file.**
3. `grep -rn` trong `apps/web/src` để thấy nơi gọi.
4. Đọc đúng đoạn cần bằng số dòng. Chỉ đọc cả file khi sắp sửa nhiều chỗ trong đó.

File lớn, đừng mở nguyên: `HomeView`, `TaskCalendarView`, `FloatingPomodoro`, `TaskBoard`,
`HabitsPanel`, `messages/*.json` (dùng Python để lấy đúng khoá). Không đọc: `node_modules`,
`.next`, `package-lock.json`, ảnh sprite.

Thêm, chuyển hay đổi tên file thì chạy `npm run map`. Bản đồ lấy mô tả từ comment đầu file và
comment ngay trên mỗi export, nên **câu đầu của comment phải nói được nó để làm gì**.

## 2. Một tính năng nằm ở đâu

Theo đúng thứ tự này, mỗi lớp chỉ dựa vào lớp trên nó:

| Lớp | Chỗ | Ghi chú |
|---|---|---|
| Bảng + RLS | `packages/database/migrations/NN_*.sql` | Chép thêm vào cuối `schema.sql` |
| Luật tính | `lib/<tên>.ts` | Thuần, không I/O, có test ở `tests/` |
| Đọc dữ liệu | `lib/<tên>_server.ts` | `import "server-only"` |
| Ghi dữ liệu | `app/[locale]/actions/<tên>.ts` | Trả `{ error? }`, thêm vào `actions.ts` |
| Giao diện | `components/<tên>/` | Nhận dữ liệu qua props, cập nhật lạc quan rồi `router.refresh()` |
| Trang | `app/[locale]/<tên>/page.tsx` | Chỉ tải dữ liệu và render |
| Chữ | `messages/{vi,en,zh}.json` | Đủ 3 ngôn ngữ |
| Hướng dẫn | `lib/guides.ts` + `Guide.items.<id>` | Mỗi tính năng một mục |

## 3. Các bước làm

1. **Hiểu yêu cầu.** Việc lớn thì lên kế hoạch và chờ duyệt. Việc nhỏ thì làm luôn.
2. **Liệt kê file sẽ sửa** trước khi sửa. Không đụng component ngoài yêu cầu.
3. **Làm từ lớp dữ liệu ra giao diện** theo bảng trên. Luật tính viết kèm test.
4. **Chia cho agent phụ** khi có nhiều phần độc lập: xem [goi-agent.md](goi-agent.md).
5. **Kiểm tra:** `cd apps/web && npm test && npm run build`. `npm run lint` đang hỏng.
6. **Cập nhật** hướng dẫn trong app, "Có gì mới" (`lib/announcements.ts`), `CLAUDE.md` nếu đổi
   luật, và `npm run map`.
7. **Báo lại:** đã làm gì, chưa kiểm được gì, người dùng cần tự làm gì (migration, xem trên máy).

## 4. Những điều dễ vấp

- **Migration do người dùng chạy tay** trong Supabase SQL Editor, thường sau khi code đã lên.
  Màn hình cũ phải chạy được khi thiếu cột mới: đọc bằng `select("*")`, không ghi cột mới ở
  luồng cũ. Migration viết để chạy lại nhiều lần được.
- **Ngày** là chuỗi `YYYY-MM-DD` theo múi giờ người dùng. Dùng `parseISO`, không dùng
  `new Date("YYYY-MM-DD")`.
- **Truy vấn Supabase trả tối đa 1000 dòng**: dữ liệu cả năm phải lấy theo trang.
- **Cột `is_completed` của việc muốn bỏ nghĩa là vi phạm.** Hiển thị thì dùng `readMark`.
- **Mặc định công khai với mọi người dùng là chủ ý**, không đổi sang riêng tư.
- **Trong sandbox của Claude Code:** Chrome không mở được, `git push` và cài gói cần khai báo
  host, và server đã chạy ở lệnh trước không tắt được. Đừng để server chạy lại phía sau.
