---

description: "Task list for Bot Web Dashboard implementation"
---

# Tasks: Bot Web Dashboard (`src/web/`)

**Input**: Design documents from `/specs/002-bot-web-dashboard/`  
**Prerequisites**: [plan.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/plan.md), [spec.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/spec.md), [research.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/research.md), [data-model.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/data-model.md), [rest-api.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/contracts/rest-api.md)

**Organization**: Tasks are grouped by user story (`US1`–`US4`) so each slice of the Embedded Web Dashboard can be built and verified incrementally while reusing existing `src/database/`, `src/services/`, and `src/utils/`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps task to a user story (`[US1]`, `[US2]`, `[US3]`, `[US4]`)

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create `src/web/` structure, install `express` + `ejs`, and add dashboard env placeholders.

- [X] T001 Create `src/web/middlewares`, `src/web/routes`, `src/web/views/partials`, and `src/web/public` directories per `plan.md`
- [X] T002 Install `express` and `ejs` dependencies in `package.json`
- [X] T003 [P] Add `DASHBOARD_PORT=3000` and `DASHBOARD_PASSWORD=` to `.env.example`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: SQLite schema evolution (`bad_words` + `guild_settings` extensions), cookie-session auth middleware, shared UI chrome, and Express server bootstrap inside `src/index.js`.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 Extend `initDb()` to create `bad_words` (`bad_words.id`, `bad_words.guild_id`, `bad_words.word`, `bad_words.normalized_word`, `bad_words.created_at`) with one-time migration from `guild_settings.banned_words`, and add `guild_settings.welcome_message`, `guild_settings.default_timeout_minutes`, `guild_settings.ai_mention_enabled`, `guild_settings.ai_system_prompt`, `guild_settings.ai_provider`, `guild_settings.ai_model`, `guild_settings.ai_base_url`, and `guild_settings.ai_api_key` per `data-model.md` in `src/database/db.js`
- [X] T005 [P] Implement `DashboardSession` cookie auth (`Map<token, expiresAt>`, `timingSafeEqual` against `DASHBOARD_PASSWORD`, fail-closed when unset, `HttpOnly` cookie, `requireAuth`, `createSession`, `destroySession`) per `data-model.md` in `src/web/middlewares/auth.js`
- [X] T006 [P] Create shared navigation bar with Tailwind CSS CDN (`src/web/views/partials/nav.ejs`) and minimal fetch/toast client helper (`src/web/public/app.js`)
- [X] T007 Implement embedded Express server (`startWebServer(client)` listening on `DASHBOARD_PORT || 3000`, EJS views, static assets, routes mount) in `src/web/server.js` and start it in `src/index.js`

**Checkpoint**: Embedded Express server boots cleanly with the bot on `DASHBOARD_PORT` and enforces `requireAuth` on all protected routes.

---

## Phase 3: User Story 1 - Đăng Nhập Bảo Mật & Tổng Quan Hệ Thống (Priority: P1) 🎯 MVP

**Goal**: Deliver `/login`, `/logout`, `/`, `/api/bot-status`, and `/api/xp` (view bot Online/Offline status, Uptime, RAM, member count, pending reminders, and Top 10 XP with edit/reset).

**Independent Test**: Unauthenticated requests redirect to `/login` (or return `401` on `/api/*`); valid `DASHBOARD_PASSWORD` grants access to `/` showing live metrics and Top 10 XP; editing or resetting XP persists across reloads.

### Implementation for User Story 1

- [X] T008 [P] [US1] Add `getTopXp`, `setUserXp`, `resetUserXp`, and `countPendingReminders` queries (`user_xp.user_id`, `user_xp.xp`, `user_xp.level`, `user_xp.updated_at`, `reminders.sent` per `data-model.md`) in `src/database/db.js`
- [X] T009 [P] [US1] Implement `GET /login`, `POST /login`, `POST /logout`, and `GET /` page routes in `src/web/routes/pages.js`
- [X] T010 [P] [US1] Create `/login` page (`src/web/views/login.ejs`) and `/` overview dashboard (`src/web/views/dashboard.ejs`)
- [X] T011 [US1] Implement `GET /api/bot-status`, `PATCH /api/xp/:userId`, and `POST /api/xp/:userId/reset` in `src/web/routes/api.js`
- [X] T012 [P] [US1] Add unit tests for `auth.js` (`DashboardSession`, fail-closed missing `DASHBOARD_PASSWORD`, `401` on unauthenticated API) in `tests/unit/webAuth.test.js`

**Checkpoint**: User Story 1 (MVP) — secure login and `/` overview with Top 10 XP management — works independently.

---

## Phase 4: User Story 2 - Cấu Hình Máy Chủ, Tự Động Kiểm Duyệt & Gỡ Cảnh Báo (Priority: P2)

**Goal**: Deliver `/settings`, `/api/settings`, `/api/badwords`, and `/api/warnings` (live guild channels & roles, custom welcome message, normalized `bad_words` CRUD, configurable timeout base, and one-click clear warning + remove Discord timeout).

**Independent Test**: Open `/settings`, select a real Discord text channel and role, customize welcome message, add/remove a Vietnamese banned word, adjust default timeout, and click "Xóa cảnh cáo / Gỡ Timeout" to verify `user_warnings` resets to 0 and Discord timeout is cleared.

### Implementation for User Story 2

- [X] T013 [US2] Add `listBadWords`, `addBadWord`, `removeBadWord`, `removeBadWordByText`, `listUserWarnings`, and `clearUserWarning` queries (`bad_words.id`, `bad_words.guild_id`, `bad_words.word`, `bad_words.normalized_word`, `bad_words.created_at`, `user_warnings.guild_id`, `user_warnings.user_id`, `user_warnings.warn_count` per `data-model.md`) in `src/database/db.js`
- [X] T014 [US2] Update `src/services/moderationService.js`, `src/commands/admin/config.js`, `src/events/guildMemberAdd.js`, and `src/events/messageCreate.js` to use `bad_words` table, `guild_settings.default_timeout_minutes`, and `guild_settings.welcome_message` (`{user}`, `{server}`)
- [X] T015 [P] [US2] Implement `GET /settings` route in `src/web/routes/pages.js` and view in `src/web/views/settings.ejs`
- [X] T016 [US2] Implement `GET /api/settings`, `PUT /api/settings`, `GET/POST/DELETE /api/badwords`, `GET /api/warnings`, and `POST /api/warnings/:userId/clear` (calling `member.timeout(null)` inside `try/catch`) in `src/web/routes/api.js`

**Checkpoint**: Discord auto-mod/welcome and `/settings` web UI share the same SQLite `bad_words` and `guild_settings` state in real time.

---

## Phase 5: User Story 3 - Cấu Hình AI, Chuyển Đổi Mô Hình AI & Điều Khiển Nhạc (Priority: P3)

**Goal**: Deliver `/ai-music` to toggle `@mention` auto-reply, edit System Prompt, switch AI provider/model (Gemini, OpenAI, DeepSeek, Custom), clear in-memory chat context, and view/stop active music playback.

**Independent Test**: Toggle `@mention` off and verify bot ignores pings; edit System Prompt or switch provider/model and confirm `/ask` uses it immediately; clear RAM context; view and stop active Voice Channel playback from `/ai-music`.

### Implementation for User Story 3

- [X] T017 [US3] Extend `src/services/aiService.js` (`clearAllContexts`, `getContextChannelCount`, reading `guild_settings.ai_mention_enabled`, `guild_settings.ai_system_prompt`, `guild_settings.ai_provider`, `guild_settings.ai_model`, `guild_settings.ai_base_url`, `guild_settings.ai_api_key`, routing OpenAI/DeepSeek/Custom via Node `fetch` with `play_music` tool) and check `ai_mention_enabled` in `src/events/messageCreate.js`
- [X] T018 [P] [US3] Add `getNowPlaying(guildId)` helper to `src/services/musicService.js`
- [X] T019 [P] [US3] Implement `GET /ai-music` route in `src/web/routes/pages.js` and view in `src/web/views/ai-music.ejs`
- [X] T020 [US3] Implement `POST /api/ai/clear-context`, `POST /api/music/stop`, and AI config handling in `GET/PUT /api/settings` (returning `has_ai_api_key` only, never raw `ai_api_key`) in `src/web/routes/api.js`

**Checkpoint**: Admin can switch AI providers/models, tune System Prompt, wipe RAM context, and stop music live from `/ai-music`.

---

## Phase 6: User Story 4 - Quản Lý Công Việc & Nhắc Lịch Tập Trung (Priority: P4)

**Goal**: Deliver `/productivity`, `/api/reminders`, and `/api/todos` to inspect, create, toggle, and delete reminders and to-do items across all server members.

**Independent Test**: Open `/productivity`, create a reminder and a to-do for a member, verify persistence and cron delivery on Discord, then delete them via the web UI.

### Implementation for User Story 4

- [X] T021 [US4] Add `listAllReminders`, `deleteReminderById`, `listAllTodos`, `toggleTodoById`, and `deleteTodoById` queries (`reminders.id`, `reminders.user_id`, `reminders.channel_id`, `reminders.message`, `reminders.remind_at`, `reminders.sent`, `reminders.created_at`, `todos.id`, `todos.user_id`, `todos.task`, `todos.is_done`, `todos.created_at`, `todos.completed_at` per `data-model.md`) in `src/database/db.js`
- [X] T022 [P] [US4] Implement `GET /productivity` route in `src/web/routes/pages.js` and view in `src/web/views/productivity.ejs`
- [X] T023 [US4] Implement `GET/POST/DELETE /api/reminders` and `GET/POST/PATCH/DELETE /api/todos` in `src/web/routes/api.js`

**Checkpoint**: All 5 Web Dashboard pages and REST API groups are complete and synchronized with Discord bot data.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Automated verification, secret-hygiene audit, and quickstart validation.

- [X] T024 [P] Add unit tests in `tests/unit/webDbAndAi.test.js` covering `bad_words` migration/uniqueness, `guild_settings` AI/welcome/timeout fields, `clearAllContexts`, and OpenAI-compatible `fetch` routing
- [X] T025 Run `npm test` (`node --test tests/unit/*.test.js`) and `node --check` across all `src/**/*.js` files
- [ ] T026 Audit HTML views & API responses to ensure `DASHBOARD_PASSWORD` and `ai_api_key` are never exposed and validate [quickstart.md](file:///d:/hoc_tap/discord-bot/specs/002-bot-web-dashboard/quickstart.md)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 (`T001`–`T003`); BLOCKS all user stories (`US1`–`US4`).
- **User Story 1 (Phase 3 - P1)**: Starts after Phase 2 (`T004`–`T007`).
- **User Story 2 (Phase 4 - P2)**: Starts after Phase 2; `T013` sequences after `T008` on `src/database/db.js`, `T016` sequences after `T011` on `src/web/routes/api.js`.
- **User Story 3 (Phase 5 - P3)**: Starts after Phase 2; `T017` sequences after `T014` on `src/events/messageCreate.js`, `T020` sequences after `T016` on `src/web/routes/api.js`.
- **User Story 4 (Phase 6 - P4)**: Starts after Phase 2; `T021` sequences after `T013` on `src/database/db.js`, `T023` sequences after `T020` on `src/web/routes/api.js`.
- **Polish (Phase 7)**: Depends on completion of all user stories (`Phase 3`–`Phase 6`).

### Parallel Opportunities

- **Phase 2**: `T005` and `T006` run in parallel with `T004`.
- **US1**: `T008`, `T009`, `T010`, `T012` run in parallel before `T011`.
- **US2**: `T015` runs in parallel with `T013`–`T014`.
- **US3**: `T018` and `T019` run in parallel with `T017`.
- **US4**: `T022` runs in parallel with `T021`.

---

## Parallel Example: User Story 1

```text
Parallel:
  - T008 (src/database/db.js XP/reminder queries)
  - T009 (src/web/routes/pages.js /login & /)
  - T010 (src/web/views/login.ejs & dashboard.ejs)
  - T012 (tests/unit/webAuth.test.js)
Then:
  - T011 (src/web/routes/api.js /api/bot-status & /api/xp)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (`T001`–`T003`) + Phase 2 (`T004`–`T007`).
2. Complete Phase 3 (`T008`–`T012`) to deliver `/login`, `/`, `/api/bot-status`, and Top 10 XP edit/reset.
3. Validate login protection and `/` metrics before adding `/settings`, `/ai-music`, and `/productivity`.

### Incremental Delivery

1. Setup + Foundational → Embedded Express server + SQLite schema ready.
2. Add US1 → Secure login + Overview + XP management (MVP!).
3. Add US2 → Server Config, `bad_words` table, and Warning/Timeout clearing.
4. Add US3 → AI Prompt/Provider/Model switching, RAM clear, and Music control.
5. Add US4 → Central Reminders & To-do management.
6. Run Phase 7 tests, secret audit, and E2E checks.
