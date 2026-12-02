# Quickstart Validation Guide: Discord Bot All-in-One

## 1. Prerequisites (Windows Host)

- Node.js v20+ LTS
- `pm2` cài toàn cục (`npm install -g pm2`) nếu chạy nền lâu dài
- Ứng dụng Discord Bot đã bật đủ 2 **Privileged Gateway Intents** trong Discord Developer Portal:
  - `SERVER MEMBERS INTENT` (`GuildMembers` — dùng cho chào mừng & cấp role)
  - `MESSAGE CONTENT INTENT` (`MessageContent` — dùng cho `@mention`, `/summarize`, bộ lọc từ cấm, XP)
- Quyền Bot trong máy chủ Discord: `Send Messages`, `Manage Messages`, `Manage Roles`, `Read Message History`, `Connect`, `Speak`, `Use Application Commands`.
- Tệp `.env` ở thư mục gốc (không commit lên Git) chứa:
  - `DISCORD_TOKEN`
  - `CLIENT_ID`
  - `GUILD_ID`
  - `GEMINI_API_KEY`

## 2. Setup & Deployment Commands

1. Cài đặt dependencies:
   ```powershell
   npm install
   ```
2. Đăng ký Slash Commands tức thì vào máy chủ dev (`GUILD_ID`):
   ```powershell
   npm run deploy
   ```
3. Khởi chạy kiểm thử trực tiếp hoặc chạy nền bằng PM2:
   ```powershell
   npm start
   # hoặc chạy nền trên Windows:
   pm2 start ecosystem.config.cjs
   ```

## 3. End-to-End Validation Scenarios

1. **Module AI**:
   - Gọi `/ask` 2 lượt liên tiếp về cùng một chủ đề -> bot nhớ ngữ cảnh và trả lời dưới 15 lượt; gửi > 15 tin nhắn để xác nhận ngữ cảnh cũ nhất bị loại bỏ.
   - Gửi tin nhắn có `@BotName` -> bot tự động trả lời trong kênh.
   - Gọi `/summarize count:30` -> bot tóm tắt 30 tin nhắn gần nhất; thử `count:10` -> bị từ chối vì ngoài khoảng 20–100.
2. **Module Music**:
   - Vào Voice Channel -> chạy `/play` với tên bài hoặc URL -> bot vào phòng phát nhạc; kiểm tra `/queue`, `/skip`, `/stop`.
   - Rời khỏi Voice Channel (hoặc để hết hàng chờ) -> chờ 3 phút -> xác nhận bot tự động rời Voice Channel.
3. **Module Productivity**:
   - Chạy `/remind time:2m message:Họp nhóm` -> restart bot bằng `pm2 restart discord-bot` -> đợi đủ 2 phút -> bot vẫn tag người dùng nhắc đúng nội dung.
   - Chạy `/todo add`, `/todo list`, `/todo done`, `/todo delete` với 2 tài khoản khác nhau -> xác nhận dữ liệu tách biệt theo `userId`.
4. **Module Moderation & Engagement**:
   - Cấu hình kênh chào mừng, role mặc định và từ cấm qua `/config`.
   - Thành viên mới vào server -> nhận tin nhắn chào mừng + role mặc định.
   - Gửi tin nhắn chứa từ cấm -> tin nhắn bị xóa và nhận cảnh báo trong < 3 giây.
   - Nhắn 3 tin liên tiếp trong 60 giây -> `user_xp` chỉ tăng 1 lần; sau 60 giây nhắn tiếp -> tăng thêm 1 lần.
   - Chạy `/clear amount:5` -> xóa 5 tin nhắn gần nhất.
