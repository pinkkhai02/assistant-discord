---

description: "Task list for Discord Bot All-in-One implementation"
---

# Tasks: Discord Bot All-in-One

**Input**: Design documents from `/specs/001-discord-assistant-bot/`  
**Prerequisites**: [plan.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/plan.md), [spec.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/spec.md), [research.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/research.md), [data-model.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/data-model.md), [slash-commands.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/contracts/slash-commands.md), [events-and-services.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/contracts/events-and-services.md)

**Organization**: Tasks are grouped by user story (`US1`–`US4`) so each module can be implemented and tested independently while respecting the strict modular layout (`src/commands/`, `src/events/`, `src/services/`, `src/database/`, `src/index.js`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps task to a user story (`[US1]`, `[US2]`, `[US3]`, `[US4]`)

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize Node.js ES Modules project, directory structure, environment templates, and PM2 runtime configuration.

- [X] T001 Create directory structure (`src/commands/ai`, `src/commands/music`, `src/commands/productivity`, `src/commands/admin`, `src/events`, `src/services`, `src/database`, `tests/unit`) per `plan.md`
- [X] T002 Configure `"type": "module"`, scripts (`start`, `deploy`, `test`), and dependencies (`discord.js`, `discord-player`, `@discord-player/extractor`, `ffmpeg-static`, `@google/genai`, `better-sqlite3`, `node-cron`, `dotenv`) in `package.json`
- [X] T003 [P] Create `.env.example` with `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `GEMINI_API_KEY`, and optional `GEMINI_MODEL` in `.env.example`
- [X] T004 [P] Create `.gitignore` excluding `node_modules/`, `.env`, `src/database/*.sqlite*`, and PM2 logs in `.gitignore`
- [X] T005 [P] Create Windows PM2 daemon configuration (`autorestart: true`, `max_memory_restart: '512M'`) in `ecosystem.config.cjs`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database singleton, Discord client bootstrap, guild-scoped command deployment, and shared event plumbing required before any user story.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 Initialize `better-sqlite3` singleton with WAL mode and schema creation for `reminders` (`reminders.id`, `reminders.user_id`, `reminders.channel_id`, `reminders.message`, `reminders.remind_at`, `reminders.sent`, `reminders.created_at`), `todos` (`todos.id`, `todos.user_id`, `todos.task`, `todos.is_done`, `todos.created_at`, `todos.completed_at`), `user_xp` (`user_xp.user_id`, `user_xp.xp`, `user_xp.level`, `user_xp.last_xp_at`, `user_xp.updated_at`), and `guild_settings` (`guild_settings.guild_id`, `guild_settings.welcome_channel_id`, `guild_settings.default_role_id`, `guild_settings.banned_words`, `guild_settings.updated_at`) per `data-model.md` in `src/database/db.js`
- [X] T007 [P] Implement `InteractionCreate` centralized command dispatcher and `deferReply`-aware error handler in `src/events/interactionCreate.js`
- [X] T008 [P] Implement `ClientReady` event handler skeleton in `src/events/ready.js`
- [X] T009 Implement Guild-scoped Slash Command registration (`Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)`) using `pathToFileURL` recursive loader in `src/deploy-commands.js`
- [X] T010 Implement bot entry point (`Client` with `Guilds`, `GuildMembers`, `GuildMessages`, `MessageContent`, `GuildVoiceStates` intents, dynamic command/event loading via `pathToFileURL`, and DB init) in `src/index.js`

**Checkpoint**: Foundation ready — `npm run deploy` and bot startup work cleanly with an empty command set; user stories can now proceed.

---

## Phase 3: User Story 1 - Trợ Lý AI Hội Thoại & Tóm Tắt Kênh (Priority: P1) 🎯 MVP

**Goal**: Deliver `/ask [prompt]`, `/summarize [count]`, and `@mention` auto-reply powered by `@google/genai` with a 15-message FIFO `Map` per `channelId`.

**Independent Test**: Run `/ask`, send `@mention` messages in a channel to verify 15-message FIFO context retention, and run `/summarize` with `count` in `20..100` (and invalid counts outside `20..100`).

### Implementation for User Story 1

- [X] T011 [US1] Implement `aiService` with `@google/genai` client, `Map<channelId, ContextMessage[]>` capped at 15 entries FIFO per `data-model.md` (`ChannelConversationContext`), `askInChannel`, and `summarizeMessages` in `src/services/aiService.js`
- [X] T012 [P] [US1] Implement `/ask [prompt]` command calling `await interaction.deferReply()` first and chunking replies <= 2000 chars in `src/commands/ai/ask.js`
- [X] T013 [P] [US1] Implement `/summarize [count]` command (optional integer `20..100`, default `50`) calling `await interaction.deferReply()` first in `src/commands/ai/summarize.js`
- [X] T014 [US1] Create `MessageCreate` handler ignoring bot/DM messages and replying to `@mention` via `aiService.askInChannel` in `src/events/messageCreate.js`
- [X] T015 [P] [US1] Add unit tests verifying per-`channelId` context isolation and 15-message FIFO eviction in `tests/unit/aiService.test.js`

**Checkpoint**: User Story 1 (MVP) is fully functional and independently testable.

---

## Phase 4: User Story 2 - Quản Trị Kênh, Chào Mừng & Tích Điểm Thành Viên (Priority: P2)

**Goal**: Deliver `guildMemberAdd` welcome & default role assignment, `/clear`, `/config`, banned-word auto-deletion + warning, and persistent XP with a 60-second cooldown.

**Independent Test**: Join with a test member to verify welcome message and role; configure banned words via `/config` and send a banned word to verify deletion + warning + no XP; send multiple valid messages within 60s to verify XP increments once; run `/clear`.

### Implementation for User Story 2

- [X] T016 [US2] Add `user_xp` (`user_xp.user_id`, `user_xp.xp`, `user_xp.level`, `user_xp.last_xp_at`, `user_xp.updated_at`) and `guild_settings` (`guild_settings.guild_id`, `guild_settings.welcome_channel_id`, `guild_settings.default_role_id`, `guild_settings.banned_words`, `guild_settings.updated_at`) query helpers per `data-model.md` in `src/database/db.js`
- [X] T017 [US2] Implement `moderationService` (`checkBannedWords`, `awardMessageXp` enforcing 60,000 ms cooldown on `user_xp.last_xp_at`) in `src/services/moderationService.js`
- [X] T018 [P] [US2] Implement `GuildMemberAdd` event reading `guild_settings` to assign `default_role_id` and post welcome message to `welcome_channel_id` in `src/events/guildMemberAdd.js`
- [X] T019 [P] [US2] Implement `/clear [amount]` command (`ManageMessages`, range `1..100`, `deferReply`, `bulkDelete(amount, true)`) in `src/commands/admin/clear.js`
- [X] T020 [P] [US2] Implement `/config` command (`Administrator`, `deferReply`, subcommands `welcome`, `role`, `badword-add`, `badword-remove`, `view`) in `src/commands/admin/config.js`
- [X] T021 [US2] Extend `MessageCreate` handler to enforce banned-word check first (delete + warn + abort before AI/XP) and award XP with 60s cooldown on valid guild messages in `src/events/messageCreate.js`
- [X] T022 [P] [US2] Add unit tests verifying banned-word detection, `guild_settings` updates, and 60s XP cooldown in `tests/unit/dbModeration.test.js`

**Checkpoint**: User Stories 1 and 2 both operate cleanly without interference.

---

## Phase 5: User Story 3 - Nhắc Nhở Lịch Hẹn & Danh Sách Công Việc Cá Nhân (Priority: P3)

**Goal**: Deliver persistent `/remind [time] [message]` scanned every minute by `node-cron` and personal `/todo [add|list|done|delete]` isolated by `user_id` in SQLite.

**Independent Test**: Schedule `/remind` for 2 minutes ahead, restart the bot, and confirm reminder still triggers on time; run all 4 `/todo` subcommands across two users to verify strict `user_id` isolation.

### Implementation for User Story 3

- [X] T023 [US3] Add `reminders` (`reminders.id`, `reminders.user_id`, `reminders.channel_id`, `reminders.message`, `reminders.remind_at`, `reminders.sent`, `reminders.created_at`) and `todos` (`todos.id`, `todos.user_id`, `todos.task`, `todos.is_done`, `todos.created_at`, `todos.completed_at`) query helpers per `data-model.md` in `src/database/db.js`
- [X] T024 [US3] Implement `cronService` (`parseReminderTime` for UTC+7 and `node-cron` `* * * * *` scanner marking `reminders.sent` = 1 and mentioning `<@user_id>`) in `src/services/cronService.js`
- [X] T025 [P] [US3] Implement `/remind [time] [message]` command calling `await interaction.deferReply()` first and validating future time & message length (`reminders.message`) in `src/commands/productivity/remind.js`
- [X] T026 [P] [US3] Implement `/todo` command (`add`, `list`, `done`, `delete`) calling `await interaction.deferReply({ ephemeral: true })` first and enforcing `todos.user_id` ownership in `src/commands/productivity/todo.js`
- [X] T027 [US3] Wire `cronService.startCronJobs(client)` into `ClientReady` in `src/events/ready.js`
- [X] T028 [P] [US3] Add unit tests verifying `parseReminderTime`, due-reminder sweep/mark-sent, and `todos` per-user isolation in `tests/unit/cronService.test.js`

**Checkpoint**: Productivity commands and restart-safe reminder scheduling are independently testable.

---

## Phase 6: User Story 4 - Phát Nhạc Kênh Thoại & Tự Rời Phòng Tiết Kiệm Tài Nguyên (Priority: P4)

**Goal**: Deliver `/play [query/url]`, `/skip`, `/queue`, `/stop` using `discord-player` + `ffmpeg-static` with 3-minute auto-leave on empty voice channel or ended queue.

**Independent Test**: Join a voice channel, play multiple tracks via `/play`, inspect `/queue`, `/skip`, `/stop`, and verify the bot disconnects automatically after 3 minutes when empty or idle.

### Implementation for User Story 4

- [X] T029 [US4] Implement `musicService` (`discord-player` + `ffmpeg-static` + `DefaultExtractors`, `leaveOnEmpty: true`, `leaveOnEmptyCooldown: 180000`, `leaveOnEnd: true`, `leaveOnEndCooldown: 180000`, `playTrack`, `skipTrack`, `getQueue`, `stopPlayback`) in `src/services/musicService.js`
- [X] T030 [P] [US4] Implement `/play [query]` command checking caller voice channel and calling `await interaction.deferReply()` first in `src/commands/music/play.js`
- [X] T031 [P] [US4] Implement `/skip` command checking caller voice channel and calling `await interaction.deferReply()` first in `src/commands/music/skip.js`
- [X] T032 [P] [US4] Implement `/queue` command calling `await interaction.deferReply()` first in `src/commands/music/queue.js`
- [X] T033 [P] [US4] Implement `/stop` command checking caller voice channel and calling `await interaction.deferReply()` first in `src/commands/music/stop.js`
- [X] T034 [US4] Initialize `musicService.initPlayer(client)` during bot startup in `src/index.js`

**Checkpoint**: All 4 core modules are complete and independently functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final verification across all modules, Windows PM2 readiness, and compliance checks.

- [X] T035 [P] Verify `npm test` (`node --test`) passes all unit tests in `tests/unit/`
- [X] T036 Audit every command in `src/commands/` for `deferReply()` before I/O and verify zero hardcoded secrets (`DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `GEMINI_API_KEY`)
- [ ] T037 Run end-to-end validation scenarios and PM2 background startup check per [quickstart.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/quickstart.md)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 (`T001`–`T005`); BLOCKS all user stories (`US1`–`US4`).
- **User Story 1 (Phase 3 - P1)**: Starts after Phase 2 (`T006`–`T010`).
- **User Story 2 (Phase 4 - P2)**: Starts after Phase 2; `T021` (`src/events/messageCreate.js`) sequences after `T014` to avoid editing the same file concurrently.
- **User Story 3 (Phase 5 - P3)**: Starts after Phase 2; `T023` sequences after `T016` on `src/database/db.js`, and `T027` updates `src/events/ready.js`.
- **User Story 4 (Phase 6 - P4)**: Starts after Phase 2; `T034` updates `src/index.js`.
- **Polish (Phase 7)**: Depends on completion of all user stories (`Phase 3`–`Phase 6`).

### Parallel Opportunities

- **Phase 1**: `T003`, `T004`, `T005` run in parallel after `T001`.
- **Phase 2**: `T007` and `T008` run in parallel once `T006` begins/finishes.
- **US1**: `T012`, `T013`, `T015` run in parallel after `T011`.
- **US2**: `T018`, `T019`, `T020`, `T022` run in parallel once `T016`–`T017` are in place.
- **US3**: `T025`, `T026`, `T028` run in parallel after `T023`–`T024`.
- **US4**: `T030`, `T031`, `T032`, `T033` run in parallel after `T029`.

---

## Parallel Example: User Story 1

```text
Sequential: T011 (src/services/aiService.js) -> T014 (src/events/messageCreate.js)
Parallel after T011:
  - T012 (src/commands/ai/ask.js)
  - T013 (src/commands/ai/summarize.js)
  - T015 (tests/unit/aiService.test.js)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) + Phase 2 (Foundational).
2. Complete Phase 3 (User Story 1 — AI `/ask`, `/summarize`, `@mention`).
3. Deploy guild commands (`npm run deploy`) and validate US1 independently before moving to US2–US4.

### Incremental Delivery

1. Setup + Foundational → core bot online with SQLite schema & guild deployment.
2. Add US1 (AI) → test & demo MVP.
3. Add US2 (Moderation & XP) → test welcome/role, `/clear`, `/config`, banned-word filter, 60s XP cooldown.
4. Add US3 (Productivity) → test `/remind` across PM2 restart + `/todo` per-user isolation.
5. Add US4 (Music) → test `/play`, `/skip`, `/queue`, `/stop` + 3-minute auto-leave.
6. Run Phase 7 Polish & `quickstart.md` E2E verification.
