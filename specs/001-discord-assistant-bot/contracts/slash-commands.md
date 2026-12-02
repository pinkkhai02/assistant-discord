# Slash Commands Contract

**Scope**: Đăng ký theo `GUILD_ID` trong `.env` (`Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)`).  
**Mandatory Rule**: Mọi lệnh chạm AI (`@google/genai`), DB (`better-sqlite3`), hoặc Audio (`discord-player`) PHẢI gọi `await interaction.deferReply()` ở đầu `execute(interaction)` trước khi chờ I/O.

## 1. Module AI (`src/commands/ai/`)

### `/ask` (`src/commands/ai/ask.js`)
- **Options**:
  - `prompt` (String, required): Câu hỏi hoặc yêu cầu gửi tới Gemini.
- **Behavior**:
  1. `await interaction.deferReply()`
  2. Gọi `aiService.askInChannel(interaction.channelId, interaction.user.username, prompt)` (lưu ngữ cảnh tối đa 15 tin nhắn gần nhất theo `channelId` trong `Map`).
  3. Chia nhỏ nội dung nếu vượt giới hạn 2000 ký tự của Discord và `editReply`.

### `/summarize` (`src/commands/ai/summarize.js`)
- **Options**:
  - `count` (Integer, optional, default `50`, min `20`, max `100`): Số tin nhắn gần nhất cần tóm tắt.
- **Behavior**:
  1. `await interaction.deferReply()`
  2. Kiểm tra `count` trong `[20, 100]` (chặn sớm nếu không hợp lệ).
  3. Fetch `count` tin nhắn từ `interaction.channel.messages.fetch({ limit: count })`, lọc tin nhắn hợp lệ và gọi `aiService.summarizeMessages(messages)`.
  4. `editReply` bản tóm tắt (kèm số lượng tin nhắn thực tế đã đọc).

---

## 2. Module Music (`src/commands/music/`)

### `/play` (`src/commands/music/play.js`)
- **Options**:
  - `query` (String, required): Tên bài hát hoặc URL.
- **Behavior**:
  1. Kiểm tra người dùng đang ở trong Voice Channel (`interaction.member.voice.channel`); nếu không, trả lỗi ngay.
  2. `await interaction.deferReply()`
  3. Gọi `musicService.playTrack(interaction, query)` với `leaveOnEmptyCooldown: 180000` và `leaveOnEndCooldown: 180000`.
  4. `editReply` thông tin bài hát đang phát hoặc vừa thêm vào hàng chờ.

### `/skip` (`src/commands/music/skip.js`)
- **Options**: Không có.
- **Behavior**:
  1. `await interaction.deferReply()`
  2. Kiểm tra người dùng ở cùng Voice Channel với bot và có bài đang phát.
  3. Gọi `musicService.skipTrack(interaction.guildId)` và `editReply` tên bài đã bỏ qua.

### `/queue` (`src/commands/music/queue.js`)
- **Options**: Không có.
- **Behavior**:
  1. `await interaction.deferReply()`
  2. Gọi `musicService.getQueue(interaction.guildId)`.
  3. `editReply` bài đang phát và danh sách các bài tiếp theo trong hàng chờ.

### `/stop` (`src/commands/music/stop.js`)
- **Options**: Không có.
- **Behavior**:
  1. `await interaction.deferReply()`
  2. Kiểm tra người dùng ở cùng Voice Channel với bot.
  3. Gọi `musicService.stopPlayback(interaction.guildId)` (dừng nhạc, xóa hàng chờ, ngắt kết nối) và `editReply` xác nhận.

---

## 3. Module Productivity (`src/commands/productivity/`)

### `/remind` (`src/commands/productivity/remind.js`)
- **Options**:
  - `time` (String, required): Thời gian hẹn (ví dụ `10m`, `2h`, `1d`, `HH:mm`, `DD/MM HH:mm` theo UTC+7).
  - `message` (String, required): Nội dung nhắc nhở.
- **Behavior**:
  1. `await interaction.deferReply()`
  2. Parse `time` sang timestamp tương lai; nếu sai định dạng hoặc ở quá khứ, trả thông báo hướng dẫn định dạng.
  3. Ghi vào bảng `reminders` qua `db` / `cronService.createReminder(...)`.
  4. `editReply` xác nhận thời điểm nhắc dự kiến.

### `/todo` (`src/commands/productivity/todo.js`)
- **Subcommands**:
  - `add`: `task` (String, required) -> thêm vào bảng `todos` cho `interaction.user.id`.
  - `list`: liệt kê toàn bộ todo của `interaction.user.id` kèm ID và trạng thái (`[ ]` / `[x]`).
  - `done`: `id` (Integer, required) -> cập nhật `is_done = 1, completed_at = now` theo `id` và `user_id`.
  - `delete`: `id` (Integer, required) -> xóa bản ghi theo `id` và `user_id`.
- **Behavior**:
  1. `await interaction.deferReply({ ephemeral: true })` (giữ riêng tư danh sách cá nhân).
  2. Thực thi truy vấn SQLite và `editReply` kết quả.

---

## 4. Module Admin & Moderation (`src/commands/admin/`)

### `/clear` (`src/commands/admin/clear.js`)
- **Permissions**: `PermissionFlagsBits.ManageMessages`
- **Options**:
  - `amount` (Integer, required, min `1`, max `100`): Số lượng tin nhắn cần xóa.
- **Behavior**:
  1. `await interaction.deferReply({ ephemeral: true })`
  2. Gọi `interaction.channel.bulkDelete(amount, true)` (`filterOld = true` để bỏ qua tin nhắn > 14 ngày theo giới hạn Discord).
  3. `editReply` số lượng tin nhắn đã xóa thực tế.

### `/config` (`src/commands/admin/config.js`)
- **Permissions**: `PermissionFlagsBits.Administrator`
- **Subcommands**:
  - `welcome`: `channel` (Channel, required) -> lưu `welcome_channel_id` vào `guild_settings`.
  - `role`: `role` (Role, required) -> lưu `default_role_id` vào `guild_settings`.
  - `badword-add`: `word` (String, required) -> thêm từ khóa vào `guild_settings.banned_words`.
  - `badword-remove`: `word` (String, required) -> xóa từ khóa khỏi `guild_settings.banned_words`.
  - `view`: xem cấu hình hiện tại của máy chủ từ `guild_settings`.
- **Behavior**:
  1. `await interaction.deferReply({ ephemeral: true })`
  2. Đọc/cập nhật bảng `guild_settings` và `editReply` xác nhận.
