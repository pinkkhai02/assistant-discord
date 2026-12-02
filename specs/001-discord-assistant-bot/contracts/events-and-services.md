# Internal Module Contracts: Events, Services & Database

## 1. `src/database/db.js`
- Khởi tạo singleton `better-sqlite3` tới `src/database/bot.sqlite` (tạo schema 4 bảng `reminders`, `todos`, `user_xp`, `guild_settings` nếu chưa tồn tại).
- Export các hàm truy vấn thuần đồng bộ (hoặc `db` instance + helper module theo thực thể):
  - `reminders`: `createReminder`, `getDueReminders(nowMs)`, `markReminderSent(id)`
  - `todos`: `addTodo(userId, task)`, `listTodos(userId)`, `markTodoDone(userId, id)`, `deleteTodo(userId, id)`
  - `user_xp`: `getUserXp(userId)`, `awardXpIfReady(userId, amount, nowMs, cooldownMs = 60000)`
  - `guild_settings`: `getGuildSettings(guildId)`, `upsertWelcomeChannel(guildId, channelId)`, `upsertDefaultRole(guildId, roleId)`, `updateBannedWords(guildId, wordsArray)`

## 2. `src/services/`

### `src/services/aiService.js`
- `askInChannel(channelId, authorName, prompt): Promise<string>`:
  - Lấy/khởi tạo mảng lịch sử trong `Map` theo `channelId`.
  - Ghép tối đa 15 tin nhắn ngữ cảnh gần nhất + prompt mới gửi tới `@google/genai`.
  - Cập nhật tin nhắn user và phản hồi model vào `Map`, cắt FIFO giữ tối đa 15 phần tử.
- `summarizeMessages(messages): Promise<string>`:
  - Chuẩn hóa danh sách tin nhắn (20–100 tin), gọi `@google/genai` tóm tắt ý chính bằng tiếng Việt.

### `src/services/musicService.js`
- `initPlayer(client): Promise<Player>`:
  - Khởi tạo `discord-player` với `ffmpeg-static` và `DefaultExtractors`, gắn event log lỗi an toàn.
- `playTrack(interaction, query): Promise<{ track, isQueued }>`:
  - Phát với cấu hình `leaveOnEmpty: true`, `leaveOnEmptyCooldown: 180000`, `leaveOnEnd: true`, `leaveOnEndCooldown: 180000`.
- `skipTrack(guildId)`, `getQueue(guildId)`, `stopPlayback(guildId)`.

### `src/services/cronService.js`
- `startCronJobs(client)`:
  - Đăng ký `cron.schedule('* * * * *', ...)` quét `getDueReminders(Date.now())`.
  - Với mỗi reminder đến hạn: đánh dấu `sent = 1` trước/cùng lúc gửi để tránh trùng lặp khi restart, gửi `<@${user_id}>` tới `channel_id` (fallback DM nếu kênh lỗi).
- `parseReminderTime(input, nowMs): number | null`:
  - Hỗ trợ `10m`, `2h`, `1d`, `HH:mm`, `DD/MM HH:mm`, `YYYY-MM-DD HH:mm` theo UTC+7.

### `src/services/moderationService.js` (hoặc tách `xpService.js` + `moderationService.js` nếu cần)
- `checkBannedWords(guildId, content): string | null`: trả về từ cấm khớp đầu tiên hoặc `null`.
- `awardMessageXp(userId, nowMs): { awarded: boolean, xp: number, level: number }`: cooldown 60.000 ms lưu trong `user_xp`.

## 3. `src/events/`
- `ready.js` (`Events.ClientReady`): Log trạng thái bot sẵn sàng, gọi `cronService.startCronJobs(client)`.
- `interactionCreate.js` (`Events.InteractionCreate`): Điều phối Slash Command từ `client.commands`, bắt lỗi tập trung (nếu đã `deferReply` thì gọi `editReply` báo lỗi thân thiện).
- `messageCreate.js` (`Events.MessageCreate`):
  1. Bỏ qua `message.author.bot` hoặc DM.
  2. Kiểm tra từ cấm -> nếu vi phạm: xóa tin nhắn + gửi cảnh báo + dừng xử lý.
  3. Nếu có `@mention` bot (`message.mentions.users.has(client.user.id)`): gọi `message.channel.sendTyping()` và `aiService.askInChannel(...)` rồi `message.reply(...)`.
  4. Cộng XP với cooldown 60 giây qua `user_xp`.
- `guildMemberAdd.js` (`Events.GuildMemberAdd`): Đọc `guild_settings`, cấp `default_role_id` và gửi tin nhắn chào mừng vào `welcome_channel_id`.
