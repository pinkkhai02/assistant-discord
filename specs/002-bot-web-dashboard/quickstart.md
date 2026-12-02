# Quickstart Validation Guide: Web Dashboard

## 1. Environment Setup

Thêm vào `.env` (không commit lên Git):
```env
DASHBOARD_PORT=3000
DASHBOARD_PASSWORD=mat-khau-quan-tri-manh
```

## 2. Run & Verify

1. Cài dependencies mới (`express`, `ejs`):
   ```powershell
   npm install
   ```
2. Chạy unit tests:
   ```powershell
   npm test
   ```
3. Khởi động bot + Embedded Web Dashboard:
   ```powershell
   npm start
   ```
4. Mở trình duyệt tới `http://localhost:3000`:
   - Tự chuyển về `/login`; kiểm tra nhập sai mật khẩu bị từ chối; nhập `DASHBOARD_PASSWORD` để vào `/`.
   - Kiểm tra `/` hiển thị trạng thái bot, uptime, RAM, số reminder chờ và Top 10 XP; sửa/reset 1 XP và reload trang.
   - Mở `/settings`: kiểm tra dropdown kênh & role từ Discord thật, sửa welcome message, thêm/xóa 1 từ cấm (`bad_words`), và bấm **"Xóa cảnh cáo / Gỡ Timeout"**.
   - Mở `/productivity`: tạo mới & xóa 1 reminder và 1 to-do.
   - Mở `/ai-music`: tắt/bật `@mention`, đổi System Prompt, thử đổi model/provider AI, bấm xóa RAM context, và bấm dừng nhạc khi bot đang phát.
