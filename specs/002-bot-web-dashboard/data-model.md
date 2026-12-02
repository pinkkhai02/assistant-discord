# Data Model & SQLite Schema: Web Dashboard

**Database File**: `src/database/bot.sqlite` (`better-sqlite3`, WAL mode)  
**Feature**: `002-bot-web-dashboard`  
**Date**: 2026-12-02

## 1. Bảng Mới & Bảng Mở Rộng

### 1.1 `bad_words` (Mới — thay thế mảng JSON cứng trong `guild_settings.banned_words`)

Lưu từng từ khóa cấm theo từng máy chủ, chuẩn hóa sẵn qua `normalizeForProfanity` (`src/utils/textNormalizer.js`) để tra cứu nhanh và tránh trùng lặp.

```sql
CREATE TABLE IF NOT EXISTS bad_words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  word TEXT NOT NULL,
  normalized_word TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (guild_id, normalized_word)
);

CREATE INDEX IF NOT EXISTS idx_bad_words_guild
  ON bad_words (guild_id);
```

| Field | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Mã từ cấm để xóa qua `DELETE /api/badwords/:id` |
| `guild_id` | `TEXT` | `NOT NULL` | Discord Guild ID |
| `word` | `TEXT` | `NOT NULL` | Từ gốc quản trị viên nhập (1–100 ký tự) |
| `normalized_word` | `TEXT` | `NOT NULL` | Kết quả từ `normalizeForProfanity(word)` (`UNIQUE` trong cùng `guild_id`) |
| `created_at` | `INTEGER` | `NOT NULL` | Unix timestamp (ms) lúc thêm |

**Migration Rule**: Khi `initDb()` chạy lần đầu trên database cũ, đọc `guild_settings.banned_words` (nếu có dữ liệu JSON) và chèn vào `bad_words` (`INSERT OR IGNORE`) nếu bảng `bad_words` chưa có bản ghi cho `guild_id` đó.

---

### 1.2 `guild_settings` (Mở rộng thêm Welcome, Timeout & AI Config)

Giữ nguyên 5 cột cũ (`guild_id`, `welcome_channel_id`, `default_role_id`, `banned_words` giữ tương thích ngược khi migrate, `updated_at`) và bổ sung idempotent qua `ALTER TABLE ADD COLUMN`:

```sql
-- Các cột bổ sung vào guild_settings khi initDb():
ALTER TABLE guild_settings ADD COLUMN welcome_message TEXT;
ALTER TABLE guild_settings ADD COLUMN default_timeout_minutes INTEGER NOT NULL DEFAULT 2 CHECK (default_timeout_minutes >= 1);
ALTER TABLE guild_settings ADD COLUMN ai_mention_enabled INTEGER NOT NULL DEFAULT 1 CHECK (ai_mention_enabled IN (0, 1));
ALTER TABLE guild_settings ADD COLUMN ai_system_prompt TEXT;
ALTER TABLE guild_settings ADD COLUMN ai_provider TEXT NOT NULL DEFAULT 'gemini' CHECK (ai_provider IN ('gemini', 'openai', 'deepseek', 'custom'));
ALTER TABLE guild_settings ADD COLUMN ai_model TEXT;
ALTER TABLE guild_settings ADD COLUMN ai_base_url TEXT;
ALTER TABLE guild_settings ADD COLUMN ai_api_key TEXT;
```

| Field | Type | Constraints | Description |
|---|---|---|---|
| `welcome_message` | `TEXT` | `NULL` | Mẫu lời chào tùy biến (`{user}`, `{server}`); `NULL` dùng mặc định |
| `default_timeout_minutes` | `INTEGER` | `NOT NULL DEFAULT 2 CHECK (>= 1)` | Số phút timeout cơ sở cho lần vi phạm thứ 3 (từ lần 4 nhân lũy tiến) |
| `ai_mention_enabled` | `INTEGER` | `NOT NULL DEFAULT 1 CHECK (IN (0,1))` | `1` = bật auto-reply `@mention`, `0` = tắt |
| `ai_system_prompt` | `TEXT` | `NULL` | System prompt tùy chỉnh cho AI; `NULL` dùng mặc định |
| `ai_provider` | `TEXT` | `NOT NULL DEFAULT 'gemini'` | `gemini` \| `openai` \| `deepseek` \| `custom` |
| `ai_model` | `TEXT` | `NULL` | Tên mô hình (ví dụ `gemini-2.5-flash`, `gpt-4o-mini`, `deepseek-chat`) |
| `ai_base_url` | `TEXT` | `NULL` | Base URL tùy chỉnh khi `ai_provider = 'custom'` |
| `ai_api_key` | `TEXT` | `NULL` | API key riêng lưu trong SQLite; **không trả nguyên văn** ra API GET |

---

## 2. Các Bảng Hiện Có Được Dashboard Đọc / Ghi

- **`user_xp`** (`user_id`, `xp`, `level`, `last_xp_at`, `updated_at`):
  - Dashboard `/` đọc Top 10 `ORDER BY xp DESC LIMIT 10`.
  - Admin có thể sửa `xp` (`>= 0`, tự tính `level = Math.floor(xp / 100) + 1`) hoặc reset `xp = 0, level = 1`.
- **`user_warnings`** (`guild_id`, `user_id`, `warn_count`, `updated_at`):
  - Dashboard `/settings` đọc danh sách `WHERE guild_id = ? AND warn_count > 0 ORDER BY warn_count DESC`.
  - Nút **"Xóa cảnh cáo / Gỡ Timeout"** xóa bản ghi (`DELETE FROM user_warnings WHERE guild_id = ? AND user_id = ?`) và gọi gỡ timeout Discord.
- **`reminders`** (`id`, `user_id`, `channel_id`, `message`, `remind_at`, `sent`, `created_at`):
  - Dashboard `/` đếm `COUNT(*) WHERE sent = 0`.
  - Dashboard `/productivity` xem toàn bộ, tạo mới (`sent = 0`), và xóa theo `id`.
- **`todos`** (`id`, `user_id`, `task`, `is_done`, `created_at`, `completed_at`):
  - Dashboard `/productivity` xem toàn bộ công việc của mọi `user_id`, tạo mới, đổi trạng thái `is_done`, và xóa theo `id`.

---

## 3. In-Memory Session Store (RAM Only)

- **`DashboardSession`** (`Map<string, number>` trong `src/web/middlewares/auth.js`):
  - Key: 64-char hex token (`crypto.randomBytes(32).toString('hex')`).
  - Value: `expiresAt` (Unix ms, mặc định `now + 24 * 60 * 60 * 1000`).
  - Reset khi khởi động lại tiến trình Node.js / `pm2`.
