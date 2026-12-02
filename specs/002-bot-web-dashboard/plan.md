# Implementation Plan: Bot Web Dashboard (`src/web/`)

**Branch**: `002-bot-web-dashboard` | **Date**: 2026-12-02 | **Spec**: [spec.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/spec.md)

**Input**: Feature specification from `/specs/002-bot-web-dashboard/spec.md`

## Summary

Xây dựng Web Dashboard quản trị chạy nhúng (`Embedded Web Server`) bằng Express.js + EJS + Tailwind CSS (CDN) + Vanilla JS ngay trong tiến trình Node.js của bot tại `src/web/` (cổng `DASHBOARD_PORT`, mặc định `3000`), bảo vệ bằng `DASHBOARD_PASSWORD` + `HttpOnly` cookie session. Hệ thống dùng chung trực tiếp singleton `better-sqlite3` (`src/database/bot.sqlite`) và các service hiện có (`aiService`, `musicService`, `cronService`, `moderationService`), bổ sung bảng `bad_words` thay cho mảng JSON cứng, mở rộng `guild_settings` (welcome message, timeout mặc định, bật/tắt `@mention`, System Prompt, cấu hình chuyển đổi provider/model AI Gemini/OpenAI/DeepSeek/Custom), và cung cấp đầy đủ các trang `/login`, `/`, `/settings`, `/productivity`, `/ai-music` cùng REST API `/api/*`.

## Technical Context

**Language/Version**: Node.js v20+ LTS (hiện đang chạy v26.11.1), ES Modules (`"type": "module"`)  
**Primary Dependencies**: `express`, `ejs` (bổ sung vào `package.json`); tái sử dụng `better-sqlite3`, `discord.js`, `discord-player`, `@google/genai`, `dotenv`, và Node built-in `fetch` + `node:crypto` (không cài thêm SDK OpenAI/DeepSeek hay thư viện session nặng)  
**Storage**: SQLite (`better-sqlite3`, WAL mode) tại `src/database/bot.sqlite`: bổ sung bảng `bad_words` (migrate từ JSON `guild_settings.banned_words`) và mở rộng cột cấu hình trên `guild_settings`; session đăng nhập lưu trong `Map` RAM (TTL 24h)  
**Testing**: `node --test` (`tests/unit/*.test.js`) cho auth session/timing-safe password check, migration & CRUD `bad_words`, CRUD `guild_settings` AI/welcome/timeout, API validation, và multi-provider AI routing (mock `fetch`)  
**Target Platform**: Windows personal host + `pm2` (`ecosystem.config.cjs`), dùng `node:path` + `import.meta.url`  
**Project Type**: Embedded Express Web Dashboard + Discord Bot (single Node.js process)  
**Performance Goals**: Trang HTML & API nội bộ phản hồi < 1s; không chạy bước build frontend; không khóa tệp SQLite  
**Constraints**: Tuân thủ Constitution v1.1.0 (Nguyên tắc I–V); fail-closed nếu thiếu `DASHBOARD_PASSWORD`; không lộ `ai_api_key` hoặc `DASHBOARD_PASSWORD` ra client; dùng chung `bad_words` giữa Discord commands và Web Dashboard  
**Scale/Scope**: 1 admin nội bộ quản lý 1 guild (~20 thành viên), 5 trang (`/login`, `/`, `/settings`, `/productivity`, `/ai-music`), và các nhóm endpoint `/api/bot-status`, `/api/xp`, `/api/settings`, `/api/badwords`, `/api/warnings`, `/api/reminders`, `/api/todos`, `/api/ai/clear-context`, `/api/music/stop`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Requirement | Plan Compliance | Status |
|---|---|---|---|
| **I. Tech Stack Bắt Buộc** | Express.js nhúng cùng Node.js ESM; EJS/HTML tĩnh + Tailwind CDN + Alpine/Vanilla JS (không bundler); `@google/genai` + `better-sqlite3` | Chỉ thêm `express` và `ejs`; gọi OpenAI/DeepSeek/Custom qua `fetch` chuẩn Node (không thêm SDK nặng) | PASS |
| **II. Kiến Trúc Module Hóa** | Web Dashboard nằm gọn tại `src/web/`, khởi động từ `src/index.js`, tái sử dụng `src/services/` và `src/database/` | `src/web/{server.js,middlewares/,routes/,views/,public/}` gọi thẳng `db.js`, `aiService.js`, `musicService.js`, `cronService.js` | PASS |
| **III. Hiệu Năng RAM & Timeout** | Dùng chung 1 kết nối SQLite; không build frontend tốn RAM khi chạy `pm2`; bot commands vẫn `deferReply()` | Singleton `getDb()` dùng chung; EJS render trực tiếp không build step | PASS |
| **IV. Bảo Mật Bí Mật** | `DASHBOARD_PORT`, `DASHBOARD_PASSWORD` đọc từ `.env`; không lộ secret/API key ra HTML/JS/log | `GET /api/settings` chỉ trả `has_ai_api_key: boolean`; `.env.example` cập nhật thêm 2 biến mới | PASS |
| **V. Embedded Web Server & Auth** | Chạy chung tiến trình bot (cổng `DASHBOARD_PORT` mặc định 3000); bảo vệ mọi route & API bằng `DASHBOARD_PASSWORD` + `HttpOnly` cookie session | `requireAuth` chặn toàn bộ `/`, `/settings`, `/productivity`, `/ai-music`, `/api/*`; fail-closed nếu thiếu `DASHBOARD_PASSWORD` | PASS |

**Post-Design Re-Check**: Sau khi hoàn tất `research.md`, `data-model.md`, `contracts/rest-api.md`, và `quickstart.md`, mọi thiết kế đều khớp 100% Constitution v1.1.0 và giữ dependency ở mức tối thiểu (`express` + `ejs`).

## Project Structure

### Documentation (this feature)

```text
specs/002-bot-web-dashboard/
├── spec.md                              # Đặc tả Web Dashboard (/speckit-specify)
├── plan.md                              # Tài liệu này (/speckit-plan)
├── research.md                          # Phase 0: kiến trúc nhúng, auth cookie, schema migration, multi-AI
├── data-model.md                        # Phase 1: bảng bad_words, mở rộng guild_settings, session Map
├── quickstart.md                        # Phase 1: cấu hình .env & kịch bản kiểm thử E2E
├── contracts/
│   └── rest-api.md                      # Hợp đồng 5 trang web & toàn bộ REST API /api/*
└── checklists/
    └── requirements.md                  # Checklist chất lượng spec
```

### Source Code (repository root)

```text
discord-bot/
├── .env.example                         # Bổ sung DASHBOARD_PORT=3000, DASHBOARD_PASSWORD=
├── package.json                         # Thêm express, ejs
└── src/
    ├── index.js                         # Gọi startWebServer(client) sau initDb()
    ├── database/
    │   └── db.js                        # Thêm bảng bad_words + migration từ JSON; mở rộng guild_settings; queries cho XP/warnings/reminders/todos
    ├── services/
    │   ├── aiService.js                 # Đọc ai_mention_enabled, ai_system_prompt, ai_provider/model/base_url/api_key; hỗ trợ Gemini + OpenAI/DeepSeek fetch + clearAllContexts()
    │   ├── moderationService.js         # Đọc từ cấm từ bảng bad_words; dùng guild_settings.default_timeout_minutes làm mốc timeout
    │   └── musicService.js              # Bổ sung helper getNowPlaying(guildId) cho /ai-music & /api/bot-status
    ├── commands/admin/
    │   └── config.js                    # Đồng bộ badword-add|remove|view với bảng bad_words
    ├── events/
    │   ├── guildMemberAdd.js            # Dùng guild_settings.welcome_message tùy biến ({user}, {server})
    │   └── messageCreate.js             # Kiểm tra ai_mention_enabled trước khi trả lời @mention
    └── web/
        ├── server.js                    # Khởi tạo Express app, static/views, gắn routes & listen DASHBOARD_PORT
        ├── middlewares/
        │   └── auth.js                  # Map session, cookie parser tối giản, timingSafeEqual check DASHBOARD_PASSWORD
        ├── routes/
        │   ├── pages.js                 # GET/POST /login, POST /logout, GET /, /settings, /productivity, /ai-music
        │   └── api.js                   # /api/bot-status, /api/xp, /api/settings, /api/badwords, /api/warnings, /api/reminders, /api/todos, /api/ai/clear-context, /api/music/stop
        ├── views/
        │   ├── partials/nav.ejs         # Thanh điều hướng chung + nút Logout (Tailwind CDN)
        │   ├── login.ejs                # Trang /login
        │   ├── dashboard.ejs            # Trang / (status + Top 10 XP edit/reset)
        │   ├── settings.ejs             # Trang /settings (welcome, role, bad_words, timeout, user_warnings)
        │   ├── productivity.ejs         # Trang /productivity (reminders & todos CRUD)
        │   └── ai-music.ejs             # Trang /ai-music (@mention toggle, system prompt, đổi AI model/provider, xóa RAM context, dừng nhạc)
        └── public/
            └── app.js                   # Fetch helper & thông báo toast gọn nhẹ (Vanilla JS)
tests/
└── unit/
    ├── webAuth.test.js                  # Kiểm tra auth middleware, fail-closed khi thiếu DASHBOARD_PASSWORD, session TTL
    └── webDbAndAi.test.js               # Kiểm tra migrate bad_words, mở rộng guild_settings, clearAllContexts, OpenAI-compatible fetch routing
```

**Structure Decision**: Nhúng trực tiếp `src/web/` vào tiến trình bot từ `src/index.js` và dùng chung `src/database/db.js`, `src/services/*` theo đúng Constitution v1.1.0. Chi tiết API tại [rest-api.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/contracts/rest-api.md) và schema tại [data-model.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/data-model.md).

## Complexity Tracking

> Không có vi phạm Hiến pháp; mọi lựa chọn đều tối giản (`express` + `ejs` + `fetch` chuẩn Node.js).
