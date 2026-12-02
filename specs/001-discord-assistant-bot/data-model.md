# Data Model & SQLite Schema: Discord Bot All-in-One

**Database File**: `src/database/bot.sqlite` (`better-sqlite3`, WAL mode)  
**Feature**: `001-discord-assistant-bot`  
**Date**: 2026-12-01

## 1. Persistent Tables (SQLite)

### 1.1 `reminders`

Lưu lịch hẹn nhắc nhở cá nhân từ lệnh `/remind`, được `cronService.js` quét mỗi phút để gửi thông báo đúng hạn và bảo toàn qua các lần khởi động lại bot.

```sql
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message TEXT NOT NULL,
  remind_at INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1)),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reminders_due
  ON reminders (sent, remind_at);
```

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Mã lịch nhắc duy nhất |
| `user_id` | `TEXT` | `NOT NULL` | Discord User ID người tạo lịch (để tag `<@user_id>`) |
| `channel_id` | `TEXT` | `NOT NULL` | Discord Channel ID nơi gửi thông báo nhắc |
| `message` | `TEXT` | `NOT NULL` | Nội dung nhắc nhở (1–500 ký tự) |
| `remind_at` | `INTEGER` | `NOT NULL` | Unix timestamp (ms) thời điểm đến hạn |
| `sent` | `INTEGER` | `NOT NULL DEFAULT 0` | Trạng thái: `0` = chờ nhắc, `1` = đã gửi |
| `created_at` | `INTEGER` | `NOT NULL` | Unix timestamp (ms) lúc tạo |

**State Transitions**: `0 (pending)` -> `1 (sent)` khi `remind_at <= Date.now()` và cron job xử lý gửi thông báo.

---

### 1.2 `todos`

Lưu danh sách công việc cá nhân từ lệnh `/todo`, tách biệt hoàn toàn theo `user_id`.

```sql
CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  task TEXT NOT NULL,
  is_done INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
  created_at INTEGER NOT NULL,
  completed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_todos_user
  ON todos (user_id, is_done);
```

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Mã công việc |
| `user_id` | `TEXT` | `NOT NULL` | Discord User ID chủ sở hữu |
| `task` | `TEXT` | `NOT NULL` | Nội dung đầu việc (1–300 ký tự) |
| `is_done` | `INTEGER` | `NOT NULL DEFAULT 0` | `0` = chưa xong, `1` = đã hoàn thành |
| `created_at` | `INTEGER` | `NOT NULL` | Unix timestamp (ms) lúc tạo |
| `completed_at` | `INTEGER` | `NULL` | Unix timestamp (ms) lúc đánh dấu xong |

**Validation & Isolation**: Mọi thao tác `done` và `delete` PHẢI lọc theo `WHERE id = ? AND user_id = ?` để người dùng này không sửa/xóa được việc của người dùng khác.

---

### 1.3 `user_xp`

Lưu điểm tương tác XP bền vững và dấu thời gian nhận XP gần nhất để áp dụng cooldown 60 giây.

```sql
CREATE TABLE IF NOT EXISTS user_xp (
  user_id TEXT PRIMARY KEY,
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  last_xp_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
```

| Field | Type | Constraints | Description |
|---|---|---|---|
| `user_id` | `TEXT` | `PRIMARY KEY` | Discord User ID |
| `xp` | `INTEGER` | `NOT NULL DEFAULT 0` | Tổng điểm XP tích lũy |
| `level` | `INTEGER` | `NOT NULL DEFAULT 1` | Cấp độ tính từ XP (ví dụ `floor(xp / 100) + 1`) |
| `last_xp_at` | `INTEGER` | `NOT NULL DEFAULT 0` | Unix timestamp (ms) lần cộng XP gần nhất (kiểm tra `now - last_xp_at >= 60000`) |
| `updated_at` | `INTEGER` | `NOT NULL` | Unix timestamp (ms) cập nhật gần nhất |

---

### 1.4 `guild_settings`

Lưu cấu hình máy chủ cho module Moderation & Engagement (kênh chào mừng, vai trò mặc định, danh sách từ cấm).

```sql
CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT PRIMARY KEY,
  welcome_channel_id TEXT,
  default_role_id TEXT,
  banned_words TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL
);
```

| Field | Type | Constraints | Description |
|---|---|---|---|
| `guild_id` | `TEXT` | `PRIMARY KEY` | Discord Guild ID (tương ứng `GUILD_ID`) |
| `welcome_channel_id` | `TEXT` | `NULL` | ID kênh gửi tin nhắn chào mừng thành viên mới |
| `default_role_id` | `TEXT` | `NULL` | ID Role tự động cấp khi có thành viên mới |
| `banned_words` | `TEXT` | `NOT NULL DEFAULT '[]'` | Chuỗi JSON mảng từ khóa cấm đã chuẩn hóa lowercase |
| `updated_at` | `INTEGER` | `NOT NULL` | Unix timestamp (ms) cập nhật gần nhất |

---

## 2. In-Memory State (RAM Only, Không Lưu DB/Redis)

### 2.1 `ChannelConversationContext` (`aiService.js`)

- **Cấu trúc**: `Map<string, ContextMessage[]>` với khóa là `channelId`.
- **Giới hạn**: Tối đa **15** phần tử mỗi `channelId`. Khi thêm tin nhắn mới mà `list.length > 15`, cắt bỏ phần tử đầu tiên (FIFO).
- **Cấu trúc phần tử `ContextMessage`**:
  ```js
  {
    role: 'user' | 'model',
    authorName: string, // Tên hiển thị người gửi (hoặc 'Bot')
    content: string,    // Nội dung tin nhắn
    timestamp: number   // Unix ms
  }
  ```
- **Vòng đời**: Tự động reset khi tiến trình Node.js khởi động lại (đúng theo Hiến pháp & Spec).
