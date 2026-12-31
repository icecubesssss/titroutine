# Gọi agent phụ: Claude giám đốc, Gemini thợ

Theo mẫu của `giaoanMathtech` (`scripts/gemini/tho.py`). Claude chia việc, chốt kiểu dữ
liệu, soát kết quả và ráp nối. Agent phụ chỉ làm phần được giao.

## Chọn ai

| Việc | Giao cho |
|---|---|
| Component độc lập, chỉ cần vài file tham khảo | Thợ Gemini (`tho.py`) |
| Sửa nhiều file có sẵn, phải tự đọc repo và chạy `tsc` | Sub agent Claude (công cụ Agent) |
| Migration, RLS, tiền xu, chuỗi ngày, ráp nối cuối | Claude chính, không giao |

## Quy trình

1. **Chốt hợp đồng trước:** kiểu dữ liệu, luật tính (có test) và server action phải xong và
   qua `tsc` rồi mới giao phần giao diện.
2. **Mỗi agent một nhóm file riêng**, ghi rõ trong đề bài. Không ai ngoài Claude chính sửa
   `messages/*.json`: agent nộp phần chữ thành file riêng để ghép sau.
3. Chạy song song, soát từng file, rồi mới chép vào `apps/web/src`.
4. Kiểm tra cuối: `npm test`, `npm run build`, và một lượt duyệt chéo.

## Thợ Gemini

Lệnh `agy` (Antigravity CLI) ở `~/.gemini/bin/agy`, không có trong PATH. Xem model: `agy models`.

- Dựng: `gemini-4-hydrogen-high` (mặc định). Duyệt: `gemini-4-neon-high`.

Việc là một file `.gemini-tho/hang-doi/<id>.json` (thư mục này không commit):

```json
{
  "id": "vinyl",
  "model": "gemini-4-hydrogen-high",
  "prompt": "TASK: ...",
  "files": ["apps/web/src/lib/goals.ts"],
  "timeout": 540
}
```

```bash
python3 scripts/gemini/tho.py --thu              # xem hàng đợi, không gọi
python3 scripts/gemini/tho.py --song-song 3      # chạy
python3 scripts/gemini/tho.py --mot vinyl        # một việc
```

Kết quả ở `.gemini-tho/xong/<id>/` (kèm `NOTES.md`), lỗi ở `.gemini-tho/loi/<id>.txt`.

**An toàn:** nội dung các file trong `files` được gửi cho Google. Thợ chạy trong thư mục tạm
trống, không được cấp quyền và không dùng `--dangerously-skip-permissions`. Script từ chối
file có tên giống `.env`, khoá hay token.

**Chạy từ Claude Code có sandbox:** lệnh Bash phải khai báo `allowed_domains`:
`daily-cloudcode-pa.googleapis.com`, `www.googleapis.com`, `oauth2.googleapis.com`.
Nên chạy nền vì mỗi việc mất vài phút.

## Sub agent Claude

Dùng công cụ Agent, loại `general-purpose`. Đề bài phải tự đủ nghĩa vì agent không thấy cuộc
trò chuyện: đường dẫn, danh sách file được sửa, phần đã có sẵn, và những việc cấm (không
commit, không `next build`, không sửa `messages/*.json`).
