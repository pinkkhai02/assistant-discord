# Web Dashboard Pages & REST API Contracts

**Base URL**: `http://localhost:${DASHBOARD_PORT || 3000}`  
**Auth Rule**: Mọi route trừ `GET /login`, `POST /login` đều bắt buộc đi qua `requireAuth` (`dashboard_session` HttpOnly cookie). Request `/api/*` chưa đăng nhập trả `401 Unauthorized`; page routes chuyển hướng `302 /login`.

## 1. Page Routes (`src/web/routes/pages.js`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/login` | Public | Trang đăng nhập mật khẩu (`DASHBOARD_PASSWORD`) |
| `POST` | `/login` | Public | Kiểm tra mật khẩu bằng `timingSafeEqual`, tạo cookie `dashboard_session`, redirect `/` |
| `POST` | `/logout` | Required | Xóa session khỏi `Map`, clear cookie, redirect `/login` |
| `GET` | `/` | Required | Trang Tổng quan (bot status, pending reminders, Top 10 XP) |
| `GET` | `/settings` | Required | Trang Cấu hình Server, Auto-Mod (`bad_words`) & `user_warnings` |
| `GET` | `/productivity` | Required | Trang Quản lý `reminders` & `todos` của toàn bộ thành viên |
| `GET` | `/ai-music` | Required | Trang Cấu hình AI (`@mention`, System Prompt, đổi Provider/Model, xóa RAM context) & Music |

---

## 2. REST API Endpoints (`src/web/routes/api.js`)

### 2.1 Bot Status & XP (`/api/bot-status`, `/api/xp`)

- **`GET /api/bot-status`**
  - **200 OK**:
    ```json
    {
      "online": true,
      "tag": "Tiểu Cúc#9005",
      "uptimeSeconds": 3600,
      "memoryMb": 142.5,
      "memberCount": 20,
      "pendingReminders": 3,
      "aiContextChannels": 2,
      "music": { "title": "...", "duration": "03:21", "upcomingCount": 1 },
      "topXp": [{ "user_id": "123", "username": "Khai", "xp": 150, "level": 2 }]
    }
    ```
- **`PATCH /api/xp/:userId`**
  - Body: `{ "xp": 250 }` (số nguyên `>= 0`). Trả `200 { user_id, xp, level }` hoặc `400` nếu không hợp lệ.
- **`POST /api/xp/:userId/reset`**
  - Đặt `xp = 0, level = 1`. Trả `200 { user_id, xp: 0, level: 1 }`.

### 2.2 Settings (`/api/settings`)

- **`GET /api/settings`**
  - **200 OK**:
    ```json
    {
      "guildOnline": true,
      "settings": {
        "guild_id": "893889225211142264",
        "welcome_channel_id": "...",
        "welcome_message": "Chào mừng {user} đã gia nhập **{server}**!",
        "default_role_id": "...",
        "default_timeout_minutes": 2,
        "ai_mention_enabled": true,
        "ai_system_prompt": "...",
        "ai_provider": "gemini",
        "ai_model": "gemini-2.5-flash",
        "ai_base_url": "",
        "has_ai_api_key": false
      },
      "channels": [{ "id": "...", "name": "general" }],
      "roles": [{ "id": "...", "name": "Member" }]
    }
    ```
    *(Lưu ý: KHÔNG bao giờ trả về chuỗi `ai_api_key` thật).*
- **`PUT /api/settings`**
  - Body (chấp nhận partial update): `welcome_channel_id`, `welcome_message`, `default_role_id`, `default_timeout_minutes` (`>= 1`), `ai_mention_enabled` (boolean), `ai_system_prompt`, `ai_provider` (`gemini` | `openai` | `deepseek` | `custom`), `ai_model`, `ai_base_url`, `ai_api_key` (nếu gửi chuỗi khác rỗng thì cập nhật; nếu gửi `clear_ai_api_key: true` thì xóa về `null`).
  - Validate: nếu `ai_provider === 'custom'` phải có `ai_base_url` hợp lệ `http(s)://...`; trả `400` nếu sai.

### 2.3 Banned Words (`/api/badwords`)

- **`GET /api/badwords`** -> `{ items: [{ id, word, normalized_word, created_at }] }`
- **`POST /api/badwords`**
  - Body: `{ "word": "từ cấm" }`. Chuẩn hóa qua `normalizeForProfanity(word)`. Trả `400` nếu rỗng sau chuẩn hóa, `409` nếu `normalized_word` đã tồn tại, `201` kèm bản ghi vừa thêm.
- **`DELETE /api/badwords/:id`** -> `200 { deleted: true }` hoặc `404`.

### 2.4 Warnings (`/api/warnings`)

- **`GET /api/warnings`**
  - Trả `{ items: [{ user_id, username, warn_count, updated_at, timed_out_until }] }` (`warn_count > 0`, kèm trạng thái timeout thực tế từ Discord member cache nếu bot online).
- **`POST /api/warnings/:userId/clear`**
  - Xóa bản ghi trong `user_warnings` và gọi `member.timeout(null, 'Cleared via Web Dashboard')` trong `try/catch`.
  - **200 OK**: `{ warningCleared: true, timeoutCleared: true | false, note: string }`.

### 2.5 Productivity (`/api/reminders`, `/api/todos`)

- **`GET /api/reminders`** -> `{ items: [...] }` (sắp theo `sent ASC, remind_at ASC`).
- **`POST /api/reminders`** -> Body: `{ user_id, channel_id, time, message }` (dùng lại `parseReminderTime` hoặc timestamp epoch ms tương lai). Trả `201` hoặc `400`.
- **`DELETE /api/reminders/:id`** -> `200 { deleted: true }` hoặc `404`.
- **`GET /api/todos`** -> `{ items: [...] }` (toàn bộ todos kèm `username` nếu có).
- **`POST /api/todos`** -> Body: `{ user_id, task }`. Trả `201` hoặc `400`.
- **`PATCH /api/todos/:id`** -> Body: `{ is_done: true | false }`. Trả `200`.
- **`DELETE /api/todos/:id`** -> `200 { deleted: true }` hoặc `404`.

### 2.6 AI & Music Actions (`/api/ai/clear-context`, `/api/music/stop`)

- **`POST /api/ai/clear-context`** -> Xóa `channelContexts` trong `aiService.js`. Trả `200 { clearedChannels }`.
- **`POST /api/music/stop`** -> Gọi `stopPlayback(GUILD_ID)` từ `musicService.js`. Trả `200 { stopped: true | false }`.
