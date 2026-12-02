# Phase 0 Research: Bot Web Dashboard (`src/web/`)

**Feature**: `002-bot-web-dashboard`  
**Date**: 2026-12-02  
**Constitution Alignment**: Tuân thủ Constitution v1.1.0 (Nguyên tắc I–V)

## 1. Embedded Express.js Server & Zero-Build UI (`src/web/`)

- **Decision**: Cài đặt `express` và `ejs` (2 gói gọn nhẹ, không bundler). Khởi chạy `express()` ngay trong tiến trình của `src/index.js` qua `startWebServer(client)` lắng nghe `process.env.DASHBOARD_PORT || 3000`. Giao diện dùng EJS templates (`src/web/views/*.ejs`) với Tailwind CSS CDN (`https://cdn.tailwindcss.com`) và Vanilla JS (`src/web/public/`).
- **Rationale**: Dùng chung tiến trình giúp Express đọc/ghi đồng bộ trực tiếp vào singleton `better-sqlite3` (`src/database/bot.sqlite`) mà không bị lỗi `SQLITE_BUSY` hay khóa file trên Windows, đồng thời gọi trực tiếp `client`, `aiService`, và `musicService` để lấy danh sách kênh/role thực tế, xóa RAM context, hoặc dừng nhạc tức thì.
- **Alternatives considered**: Tách dashboard thành app riêng (vi phạm Nguyên tắc V, khóa file SQLite); dùng React/Vite (vi phạm Nguyên tắc III & V, tốn RAM build trên máy cá nhân).

## 2. Session Cookie Authentication (`DASHBOARD_PASSWORD`)

- **Decision**:
  - Đọc `DASHBOARD_PASSWORD` từ `.env`. Nếu `DASHBOARD_PASSWORD` trống hoặc chưa khai báo, từ chối mọi đăng nhập với HTTP `503` kèm thông báo hướng dẫn cấu hình `.env` (fail-closed).
  - Xác thực mật khẩu dùng `node:crypto.timingSafeEqual` trên hash SHA-256 của chuỗi nhập và `DASHBOARD_PASSWORD`.
  - Tạo token phiên ngẫu nhiên 32 byte (`crypto.randomBytes(32).toString('hex')`) lưu trong `Map<token, expiresAt>` trong RAM (TTL 24 giờ, tự dọn token hết hạn), set cookie `dashboard_session` với cờ `HttpOnly`, `SameSite=Lax`, `Path=/`.
  - Parse `req.headers.cookie` bằng hàm nhỏ ~5 dòng (không cần cài thêm `cookie-parser` hay `express-session`).
- **Rationale**: Không thêm dependency thừa, chống timing attack, an toàn khi mở qua LAN hoặc tunnel (`HttpOnly` + `SameSite=Lax`), và tuân thủ Nguyên tắc IV & V.
- **Alternatives considered**: HTTP Basic Auth (khó đăng xuất và kém thân thiện UX); `express-session` + SQLite session store (dư thừa cho 1 admin trên máy cá nhân).

## 3. SQLite Schema Evolution (`bad_words` & `guild_settings` Extensions)

- **Decision**:
  - Tách danh sách từ cấm từ cột JSON `guild_settings.banned_words` sang bảng chuẩn hóa riêng `bad_words (id, guild_id, word, normalized_word, created_at)` với ràng buộc `UNIQUE(guild_id, normalized_word)`.
  - Trong `initDb()`, giữ migration tự động một lần: thêm các cột mới vào `guild_settings` nếu chưa tồn tại (kiểm tra `PRAGMA table_info(guild_settings)`) và chuyển dữ liệu từ `guild_settings.banned_words` sang `bad_words` nếu bảng `bad_words` của guild đó đang trống.
  - Cập nhật `moderationService.js` và `/config badword-add|badword-remove|view` dùng chung bảng `bad_words` để Web Dashboard và Discord đồng bộ 100%.
- **Rationale**: Bảng `bad_words` có `id` tự tăng và `UNIQUE(guild_id, normalized_word)` giúp thêm/xóa trên web dễ dàng, chuẩn hóa qua `src/utils/textNormalizer.js`, không còn phân tích JSON mỗi tin nhắn.
- **Alternatives considered**: Giữ nguyên cột JSON `banned_words` (không có `id` từng mục, dễ xung đột khi vừa sửa trên web vừa sửa trên Discord).

## 4. Multi-Provider AI Switching (Gemini, OpenAI, DeepSeek, Custom)

- **Decision**:
  - Lưu cấu hình AI vào `guild_settings` (`ai_mention_enabled`, `ai_system_prompt`, `ai_provider`, `ai_model`, `ai_base_url`, `ai_api_key`).
  - Khi `ai_provider === 'gemini'` (mặc định): tiếp tục dùng `@google/genai` (ưu tiên `ai_api_key` nếu admin nhập riêng, mặc định fallback `process.env.GEMINI_API_KEY`) cùng `PLAY_MUSIC_TOOLS`.
  - Khi `ai_provider` là `'openai'`, `'deepseek'`, hoặc `'custom'`: gọi HTTP `POST ${baseUrl}/chat/completions` bằng `fetch` tích hợp sẵn của Node.js (không cài thêm SDK ngoài), hỗ trợ `tools` chuẩn OpenAI để vẫn giữ được function calling `play_music(query)` khi `@mention`!
  - API `GET /api/settings` chỉ trả về `has_ai_api_key: Boolean(row.ai_api_key)` (không bao giờ trả raw `ai_api_key` ra trình duyệt).
- **Rationale**: Dùng `fetch` chuẩn Node.js cho OpenAI/DeepSeek/Custom giữ zero dependency mới và hỗ trợ mọi nhà cung cấp tương thích OpenAI Chat Completions.
- **Alternatives considered**: Cài thêm gói `openai` npm (không cần thiết vì chỉ gọi 1 endpoint `/chat/completions`).
