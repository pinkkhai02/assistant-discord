# Implementation Plan: Discord Bot All-in-One

**Branch**: `001-discord-assistant-bot` | **Date**: 2026-12-01 | **Spec**: [spec.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/spec.md)

**Input**: Feature specification from `/specs/001-discord-assistant-bot/spec.md`

## Summary

Xây dựng Discord Bot All-in-One chạy trên máy cá nhân Windows (Node.js ES Modules + PM2) phục vụ ~20 thành viên với 4 module tách biệt hoàn toàn theo kiến trúc `src/commands/` (`ai`, `music`, `productivity`, `admin`), `src/events/`, `src/services/`, `src/database/`, và `src/index.js`:
1. **Module AI**: `/ask`, `/summarize`, và auto-reply `@mention` dùng `@google/genai`, giữ tối đa 15 tin nhắn ngữ cảnh theo `channelId` bằng `Map` trong RAM.
2. **Module Music**: `/play`, `/skip`, `/queue`, `/stop` dùng `discord-player` + `ffmpeg-static` (không Lavalink), tự rời kênh thoại sau 3 phút (`180000` ms) hết nhạc hoặc không còn người nghe.
3. **Module Productivity**: `/remind` lưu bảng `reminders` trong SQLite (`src/database/bot.sqlite`) kết hợp `node-cron` quét mỗi phút; `/todo` quản lý đầu việc cá nhân theo `user_id` trong bảng `todos`.
4. **Module Moderation & Engagement**: chào mừng & cấp role mặc định (`guildMemberAdd`), `/clear`, `/config` lưu `guild_settings`, bộ lọc từ cấm tự động xóa & cảnh báo, và cộng điểm XP vào `user_xp` với cooldown 60 giây.

## Technical Context

**Language/Version**: Node.js v20+ LTS, ES Modules (`"type": "module"` trong `package.json`)  
**Primary Dependencies**: `discord.js` v14+, `@discordjs/rest` (hoặc tích hợp trong `discord.js`), `discord-player`, `@discord-player/extractor`, `ffmpeg-static`, `@google/genai`, `better-sqlite3`, `node-cron`, `dotenv`, `pm2`  
**Storage**: SQLite (`better-sqlite3`, chế độ WAL) tại `src/database/bot.sqlite` với 4 bảng `reminders`, `todos`, `user_xp`, `guild_settings`; ngữ cảnh AI lưu trong `Map` RAM (tối đa 15 tin nhắn/`channelId`)  
**Testing**: Node.js built-in test runner (`node --test`) cho unit/logic checks (parser thời gian, FIFO `Map` 15 tin nhắn, cooldown XP 60s, bộ lọc từ cấm, truy vấn SQLite) + kiểm thử tích hợp thủ công trên Discord Guild dev (`quickstart.md`)  
**Target Platform**: Windows personal host (đường dẫn dùng `node:path` + `import.meta.url`), chạy nền bằng `pm2` (`ecosystem.config.cjs`)  
**Project Type**: Single-process Discord Bot service  
**Performance Goals**: Phản hồi `interaction.deferReply()` trong < 3 giây cho 100% lệnh AI/DB/Audio; quét cron reminder chính xác ±1 phút; xóa tin nhắn từ cấm < 3 giây  
**Constraints**: Không dùng Lavalink, không dùng Redis, không lưu lịch sử AI vào DB, tối đa 15 tin nhắn/kênh trong `Map`, mọi bí mật (`DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `GEMINI_API_KEY`) chỉ đọc từ `.env`, đăng ký Slash Commands theo `GUILD_ID`  
**Scale/Scope**: 1 máy chủ Discord nội bộ (~20 thành viên), 10 Slash Commands (`ask`, `summarize`, `play`, `skip`, `queue`, `stop`, `remind`, `todo`, `clear`, `config`), 4 Discord Events (`ready`, `interactionCreate`, `messageCreate`, `guildMemberAdd`)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Requirement | Plan Compliance | Status |
|---|---|---|---|
| **I. Tech Stack Bắt Buộc** | Node.js ESM, `discord.js` v14+, `discord-player` + `ffmpeg-static` (không Lavalink), `@google/genai`, `better-sqlite3` (`src/database/bot.sqlite`), `node-cron`, `pm2` | Toàn bộ dependency khớp 100%; chuyển `package.json` sang `"type": "module"` khi implement | PASS |
| **II. Kiến Trúc Module Hóa** | Đúng cấu trúc `src/commands/` (`ai`, `music`, `productivity`, `admin`), `src/events/`, `src/services/`, `src/database/`, `src/index.js` | Toàn bộ file được phân tách đúng tầng; command không chứa SQL hay gọi trực tiếp SDK nặng | PASS |
| **III. Hiệu Năng RAM & Phản Hồi** | `Map` theo `channelId` tối đa 15 tin (không Redis); gọi `interaction.deferReply()` ngay đầu lệnh AI/DB/Audio | `aiService.js` giới hạn cứng 15 mục FIFO; mọi lệnh trong 4 module đều gọi `deferReply()` trước `await` I/O | PASS |
| **IV. Guild Commands & Bí Mật** | Đăng ký theo `GUILD_ID` từ `.env`; không hardcode `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `GEMINI_API_KEY` | `src/deploy-commands.js` dùng `Routes.applicationGuildCommands`; `.env` và `*.sqlite` đưa vào `.gitignore` | PASS |

**Post-Design Re-Check**: Sau khi hoàn tất `research.md`, `data-model.md`, và `contracts/`, không có ngoại lệ hay vi phạm Hiến pháp nào phát sinh. Lệnh `/config` nằm gọn trong `src/commands/admin/` để đáp ứng quản trị `guild_settings` mà không cần sửa code.

## Project Structure

### Documentation (this feature)

```text
specs/001-discord-assistant-bot/
├── spec.md                              # Đặc tả tính năng (/speckit-specify)
├── plan.md                              # Tài liệu này (/speckit-plan)
├── research.md                          # Phase 0: quyết định kỹ thuật & best practices
├── data-model.md                        # Phase 1: schema 4 bảng SQLite & RAM Map
├── quickstart.md                        # Phase 1: hướng dẫn chạy & kiểm thử E2E
├── contracts/
│   ├── slash-commands.md                # Hợp đồng 10 Slash Commands theo 4 nhóm
│   └── events-and-services.md           # Hợp đồng Events <-> Services <-> Database
└── checklists/
    └── requirements.md                  # Checklist chất lượng spec
```

### Source Code (repository root)

```text
discord-bot/
├── .env                                 # Bí mật cục bộ (gitignored)
├── .env.example                         # Mẫu biến môi trường (không chứa secret thật)
├── .gitignore                           # Bỏ qua node_modules, .env, src/database/*.sqlite*
├── ecosystem.config.cjs                 # Cấu hình PM2 chạy ngầm trên Windows
├── package.json                         # "type": "module", scripts: start, deploy, test
└── src/
    ├── index.js                         # Entry point: load env, init DB/Player/commands/events, login
    ├── deploy-commands.js               # Đăng ký Slash Commands theo GUILD_ID
    ├── commands/
    │   ├── ai/
    │   │   ├── ask.js                   # /ask [prompt]
    │   │   └── summarize.js             # /summarize [count]
    │   ├── music/
    │   │   ├── play.js                  # /play [query]
    │   │   ├── skip.js                  # /skip
    │   │   ├── queue.js                 # /queue
    │   │   └── stop.js                  # /stop
    │   ├── productivity/
    │   │   ├── remind.js                # /remind [time] [message]
    │   │   └── todo.js                  # /todo [add|list|done|delete]
    │   └── admin/
    │       ├── clear.js                 # /clear [amount]
    │       └── config.js                # /config [welcome|role|badword-add|badword-remove|view]
    ├── events/
    │   ├── ready.js                     # ClientReady -> khởi động node-cron
    │   ├── interactionCreate.js         # Điều phối Slash Commands + bắt lỗi tập trung
    │   ├── messageCreate.js             # Bộ lọc từ cấm -> @mention AI -> XP cooldown 60s
    │   └── guildMemberAdd.js            # Tin nhắn chào mừng & cấp Role mặc định
    ├── services/
    │   ├── aiService.js                 # @google/genai + Map<channelId, messages[<=15]>
    │   ├── musicService.js              # discord-player + ffmpeg-static (auto-leave 3 phút)
    │   ├── cronService.js               # node-cron '* * * * *' + parser thời gian /remind
    │   └── moderationService.js         # Kiểm tra từ cấm + logic cộng XP cooldown 60s
    └── database/
        ├── db.js                        # Singleton better-sqlite3, khởi tạo schema & queries
        └── bot.sqlite                   # Tệp SQLite runtime (gitignored)
tests/
└── unit/
    ├── aiService.test.js                # Kiểm tra giới hạn FIFO 15 tin nhắn theo channelId
    ├── cronService.test.js              # Kiểm tra parseReminderTime & quét reminder đến hạn
    └── dbModeration.test.js             # Kiểm tra isolation todos, XP cooldown 60s, từ cấm
```

**Structure Decision**: Single-project Node.js ESM layout khớp chính xác từng thư mục quy định trong Hiến pháp (`src/commands/{ai,music,productivity,admin}`, `src/events/`, `src/services/`, `src/database/`, `src/index.js`). Toàn bộ tài liệu thiết kế chi tiết nằm tại [research.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/research.md), [data-model.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/data-model.md), [slash-commands.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/contracts/slash-commands.md), [events-and-services.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/contracts/events-and-services.md), và [quickstart.md](file:///d:/hoc_tap/discord-bot/specs/001-discord-assistant-bot/quickstart.md).

## Complexity Tracking

> Không có vi phạm Hiến pháp; mọi lựa chọn đều dùng giải pháp tối giản nhất đáp ứng yêu cầu.
