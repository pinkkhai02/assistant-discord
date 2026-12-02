# Phase 0 Research: Discord Bot All-in-One

**Feature**: `001-discord-assistant-bot`  
**Date**: 2026-12-01  
**Constitution Alignment**: Tuân thủ 100% 4 nguyên tắc tại `.specify/memory/constitution.md`

## 1. Node.js ES Modules & Windows Runtime

- **Decision**: Sử dụng Node.js v20+ LTS với `"type": "module"` trong `package.json`. Mọi đường dẫn tệp (như `src/database/bot.sqlite`, nạp động file command/event) dùng `node:path` + `fileURLToPath(import.meta.url)` và `pathToFileURL()` khi dynamic `import()` trên Windows.
- **Rationale**: Trên Windows, `import()` động với đường dẫn tuyệt đối dạng `D:\...` sẽ lỗi nếu không chuyển sang `file:///` bằng `pathToFileURL`. Dùng `node:path` giúp tương thích tuyệt đối với môi trường Windows host và `pm2`.
- **Alternatives considered**: CommonJS (`require`) — bị từ chối vì vi phạm Nguyên tắc I của Hiến pháp.

## 2. Discord.js v14+, Intents & Guild-Scoped Slash Commands

- **Decision**:
  - Khởi tạo `Client` với các `GatewayIntentBits`: `Guilds`, `GuildMembers`, `GuildMessages`, `MessageContent`, `GuildVoiceStates`.
  - Đăng ký Slash Commands qua `@discordjs/rest` (`REST`) và `Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)` trong script riêng `src/deploy-commands.js` (và có thể gọi khi cần), đọc `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID` từ `.env`.
  - Mọi command gọi AI, DB hoặc Audio đều thực thi `await interaction.deferReply()` ngay dòng đầu tiên của `execute(interaction)` (với `/todo` hoặc lỗi quyền có thể dùng `ephemeral` nếu phù hợp, hoặc thống nhất `deferReply()`).
- **Rationale**: `GuildMembers` cần cho `guildMemberAdd`; `MessageContent` cần cho `@mention`, `/summarize`, bộ lọc từ cấm và hệ thống XP; `GuildVoiceStates` cần cho `discord-player`. Đăng ký theo `GUILD_ID` cập nhật tức thì (0 giây cache). `deferReply()` gia hạn cửa sổ phản hồi Discord từ 3 giây lên 15 phút.
- **Alternatives considered**: Global commands (`Routes.applicationCommands`) — bị từ chối do cache tới 1 giờ và vi phạm Nguyên tắc IV.

## 3. Gemini API (`@google/genai`) & In-Memory Context (`Map`)

- **Decision**:
  - Sử dụng SDK `@google/genai` (`new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })`), gọi `ai.models.generateContent({ model: process.env.GEMINI_MODEL || 'gemini-2.5-flash', contents })`.
  - Trong `src/services/aiService.js`, dùng `const channelContexts = new Map()` lưu mảng tối đa **15** phần tử `{ role: 'user' | 'model', authorName, content }` cho mỗi `channelId`. Khi `push` vượt quá 15, dùng `history.shift()` (hoặc `.slice(-15)`) để giữ đúng 15 tin nhắn gần nhất.
  - Với `/summarize [count]`: kiểm tra `count` trong đoạn `[20, 100]` (mặc định `50` nếu bỏ trống), gọi `interaction.channel.messages.fetch({ limit: count })`, lọc tin nhắn hợp lệ (loại bỏ tin nhắn rỗng/hệ thống), sắp xếp theo thời gian tăng dần và gửi prompt tóm tắt có cấu trúc tới Gemini.
  - Với `@mention`: trong `src/events/messageCreate.js`, kiểm tra `!message.author.bot && message.mentions.has(client.user)` (tránh `@everyone`/`@here` bằng cách kiểm tra `message.mentions.users.has(client.user.id)`), loại bỏ thẻ `<@botId>` khỏi nội dung prompt và gọi `aiService.askInChannel(...)`.
- **Rationale**: `Map` trong RAM đáp ứng tức thì, không cần Redis, tiêu tốn bộ nhớ cực thấp cho ~20 thành viên và tự giới hạn kích thước mỗi kênh ở mức 15 tin nhắn.
- **Alternatives considered**: Lưu lịch sử hội thoại AI vào SQLite hoặc Redis — bị từ chối vì vi phạm Nguyên tắc III.

## 4. Music Playback (`discord-player` + `ffmpeg-static`, No Lavalink)

- **Decision**:
  - Thiết lập biến môi trường `process.env.FFMPEG_PATH = ffmpegStatic` (từ `ffmpeg-static`) trước khi khởi tạo `Player` của `discord-player` (hoặc truyền cấu hình ffmpeg), nạp extractors từ `@discord-player/extractor` (`DefaultExtractors`).
  - Cấu hình tùy chọn `nodes.create` trong `src/services/musicService.js`:
    - `leaveOnEmpty: true`
    - `leaveOnEmptyCooldown: 180_000` (3 phút không có người nghe)
    - `leaveOnEnd: true`
    - `leaveOnEndCooldown: 180_000` (3 phút sau khi hết hàng chờ)
    - `selfDeaf: true`
  - Dùng `useQueue(interaction.guildId)` cho `/skip`, `/queue`, `/stop` để kiểm tra trạng thái phát hiện tại và đảm bảo người dùng đang ở cùng kênh thoại với bot.
- **Rationale**: `discord-player` hỗ trợ sẵn bộ đếm cooldown khi phòng trống và khi hết nhạc đúng 180.000 ms (3 phút) và chạy trực tiếp trong tiến trình Node.js cùng `ffmpeg-static`, không cần Java/Lavalink.
- **Alternatives considered**: `@discordjs/voice` thuần tự quản lý hàng đợi và stream — tốn nhiều boilerplate và dễ lỗi hơn `discord-player`; Lavalink — vi phạm Nguyên tắc I.

## 5. SQLite (`better-sqlite3`) & Cron (`node-cron`)

- **Decision**:
  - `src/database/db.js` khởi tạo một singleton `Database` trỏ tới `src/database/bot.sqlite`, bật `PRAGMA journal_mode = WAL;` và `PRAGMA foreign_keys = ON;`, chạy `CREATE TABLE IF NOT EXISTS` cho 4 bảng (`reminders`, `todos`, `user_xp`, `guild_settings`) cùng các index cần thiết ngay khi khởi động.
  - `src/services/cronService.js` đăng ký tác vụ `cron.schedule('* * * * *', ...)` (quét mỗi phút):
    1. Truy vấn `SELECT * FROM reminders WHERE sent = 0 AND remind_at <= ?` (với `Date.now()`).
    2. Đánh dấu `sent = 1` trong transaction hoặc ngay khi gửi thành công để tránh nhắc trùng nếu bot restart giữa chừng.
    3. Gửi tin nhắn vào `channel_id` với nội dung `<@${user_id}> ⏰ **Nhắc nhở:** ${message}` (nếu kênh bị xóa hoặc bot mất quyền, thử gửi DM fallback trước khi bỏ qua).
  - `/remind [time] [message]` hỗ trợ parse linh hoạt:
    - Thời lượng tương đối: `10m`, `2h`, `1d`, `30s` (cộng vào thời điểm hiện tại).
    - Mốc giờ tuyệt đối theo UTC+7: `HH:mm` (hôm nay nếu chưa qua, ngược lại ngày mai), `DD/MM HH:mm` hoặc `YYYY-MM-DD HH:mm`.
- **Rationale**: `better-sqlite3` chạy đồng bộ, cực nhanh (~microseconds cho ~20 người dùng) và WAL mode an toàn khi đọc/ghi xen kẽ trong tiến trình Node.js.
- **Alternatives considered**: `sqlite3` async callback hoặc JSON file — dễ race condition hoặc khó truy vấn lọc `remind_at <= now`.

## 6. Moderation, XP & PM2 Background Execution

- **Decision**:
  - **Chào mừng & Role mặc định**: `src/events/guildMemberAdd.js` đọc `guild_settings` theo `member.guild.id`; nếu có `default_role_id`, gọi `member.roles.add(roleId)`; nếu có `welcome_channel_id`, gửi tin nhắn chào mừng mention thành viên mới.
  - **Bộ lọc từ cấm & XP**: Xử lý trong `src/events/messageCreate.js` theo thứ tự ưu tiên:
    1. Bỏ qua `message.author.bot` hoặc ngoài guild (`!message.guild`).
    2. Kiểm tra từ cấm từ `guild_settings.banned_words` (hỗ trợ khớp chuẩn hóa không phân biệt hoa/thường theo ranh giới từ hoặc cụm từ cấu hình). Nếu vi phạm: xóa tin nhắn (`message.delete()`), gửi cảnh báo ngắn tự xóa sau vài giây hoặc nhắc thành viên, và **dừng xử lý** (không cộng XP, không gọi AI).
    3. Nếu có `@mention` bot: xử lý phản hồi AI (và vẫn có thể cộng XP nếu ngoài cooldown).
    4. Cộng XP: kiểm tra `Date.now() - last_xp_at >= 60_000`; nếu đạt, cộng ngẫu nhiên `15–25` XP (hoặc cố định `20` XP — chọn mặc định `15` XP cố định để dễ kiểm thử/dự đoán) và cập nhật `last_xp_at`.
  - **Quản trị cấu hình**: Thêm lệnh `/config` trong `src/commands/admin/` (quyền `Administrator`) để thiết lập `welcome_channel`, `default_role`, `banned_words` (add/remove/list) lưu thẳng vào `guild_settings` thay vì phải sửa tay file SQLite.
  - **PM2**: Cung cấp `ecosystem.config.cjs` (CommonJS theo chuẩn cấu hình PM2 trên Node ESM) với `script: 'src/index.js'`, `autorestart: true`, `max_memory_restart: '512M'`.
- **Rationale**: Đáp ứng trọn vẹn tất cả yêu cầu trong `spec.md` mà không cần thêm thư viện ngoài.
- **Alternatives considered**: Hardcode `banned_words` hoặc `welcome_channel_id` trong code — khó bảo trì khi admin muốn đổi cấu hình trực tiếp trên Discord.
