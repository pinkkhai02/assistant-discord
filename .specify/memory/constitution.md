<!--
Sync Impact Report:
- Version change: 1.0.0 -> 1.1.0
- Modified principles:
  - I. Tech Stack Bắt Buộc & Tự Host Trên Windows (bổ sung Express.js & giao diện không build cho Web Dashboard)
  - II. Kiến Trúc Module Hóa Nghiêm Ngặt (bổ sung thư mục src/web/)
  - III. Hiệu Năng RAM & Phản Hồi Tức Thì (NON-NEGOTIABLE) (bổ sung ràng buộc không build frontend nặng khi chạy pm2)
  - IV. Slash Commands Theo Guild & Bảo Mật Bí Mật (bổ sung DASHBOARD_PORT, DASHBOARD_PASSWORD & bảo vệ route quản trị)
- Added principles:
  - V. Web Dashboard Đồng Nhất & Bảo Mật (Embedded Web Server)
- Added sections: None
- Removed sections: None
- Follow-up TODOs: None
-->

# Discord Bot All-in-One Constitution

## Core Principles

### I. Tech Stack Bắt Buộc & Tự Host Trên Windows

Dự án PHẢI sử dụng duy nhất bộ công nghệ đã phê duyệt để vận hành ổn định trên máy cá nhân Windows phục vụ nhóm ~20 thành viên, không cài đặt các dịch vụ ngoài nặng nề:
- **Runtime & Ngôn ngữ**: Node.js sử dụng ES Modules (`import`/`export`, `"type": "module"`). KHÔNG sử dụng CommonJS (`require`/`module.exports`).
- **Discord & Âm thanh**: `discord.js` v14+ làm framework chính; `discord-player` kết hợp `ffmpeg-static` để xử lý phát nhạc trực tiếp trong tiến trình Node.js. KHÔNG sử dụng Lavalink hoặc server âm thanh rời.
- **AI**: `@google/genai` (Gemini API SDK chính thức).
- **Cơ sở dữ liệu**: `better-sqlite3` lưu trữ đồng bộ tại tệp `src/database/bot.sqlite`. KHÔNG dựng PostgreSQL, MySQL hay ORM nặng.
- **Web Dashboard**: `express` chạy nhúng trong cùng tiến trình Node.js của bot; giao diện dùng EJS hoặc HTML tĩnh kết hợp Tailwind CSS (CDN) và Alpine.js hoặc Vanilla JS. KHÔNG dùng framework/bundler SPA (React/Vite/Next.js) đòi hỏi bước build.
- **Lập lịch & Vận hành nền**: `node-cron` cho các tác vụ định kỳ; `pm2` để quản lý chạy ngầm và tự khởi động lại trên Windows.

*Lý do*: Giữ hệ thống gọn nhẹ, ít phụ thuộc, dùng chung một tiến trình Node.js dễ bảo trì và triển khai tức thì trên máy Windows cá nhân mà không tốn tài nguyên cho container, database server hay frontend build.

### II. Kiến Trúc Module Hóa Nghiêm Ngặt

Mọi mã nguồn ứng dụng PHẢI tuân thủ phân tách trách nhiệm theo cấu trúc thư mục cố định dưới `src/`:
- `src/index.js`: Điểm khởi chạy duy nhất (khởi tạo `Client`, nạp command/event/cron, kết nối DB, khởi động Embedded Web Server). KHÔNG chứa logic nghiệp vụ chi tiết.
- `src/commands/`: Chỉ chứa định nghĩa Slash Command và điều phối input/output, chia bắt buộc thành 4 nhóm miền: `ai/`, `music/`, `productivity/`, và `admin/`.
- `src/events/`: Chứa các trình lắng nghe sự kiện Discord (`ready`, `interactionCreate`, `messageCreate`, `guildMemberAdd`, v.v.) và sự kiện từ `discord-player`.
- `src/services/`: Chứa toàn bộ logic nghiệp vụ, tích hợp Gemini API (`@google/genai`), quản lý hàng đợi/bộ nhớ ngữ cảnh AI, phát nhạc (`musicService`), kiểm duyệt và tác vụ `node-cron`. Command và Web route KHÔNG được gọi trực tiếp SDK bên ngoài nếu có thể tách vào service.
- `src/database/`: Quản lý kết nối `better-sqlite3` tới `src/database/bot.sqlite`, khởi tạo schema và các hàm truy vấn dữ liệu dùng chung cho cả Discord bot và Web Dashboard.
- `src/web/`: Chứa mã nguồn Web Dashboard (Express app, routes/API, middleware xác thực, views EJS hoặc HTML tĩnh và JS phía trình duyệt).

*Lý do*: Ngăn mã nguồn phình to thành monolith khó sửa; giúp Discord commands và Web Dashboard tái sử dụng trực tiếp cùng tầng `services/` và `database/` mà không nhân đôi logic.

### III. Hiệu Năng RAM & Phản Hồi Tức Thì (NON-NEGOTIABLE)

Hệ thống PHẢI tối ưu tài nguyên RAM cho quy mô ~20 thành viên và tuân thủ nghiêm ngặt giới hạn timeout 3 giây của Discord Interaction:
- **Bộ nhớ ngữ cảnh AI**: Lịch sử hội thoại AI PHẢI được lưu trong RAM bằng cấu trúc `Map` ánh xạ theo `channelId` và giới hạn cứng tối đa **15 tin nhắn gần nhất** mỗi kênh (FIFO — tự động cắt bỏ tin nhắn cũ hơn khi vượt ngưỡng 15). KHÔNG sử dụng Redis hoặc lưu lịch sử chat tạm vào DB.
- **Chống timeout Discord**: Mọi lệnh Slash Command có gọi AI (`@google/genai`), truy vấn/ghi `better-sqlite3`, hoặc xử lý audio/mạng PHẢI gọi `await interaction.deferReply()` ngay ở đầu hàm thực thi trước khi chờ tác vụ I/O, sau đó phản hồi bằng `interaction.editReply()`.
- **Đồng bộ & Gọn nhẹ**: Tái sử dụng một kết nối SQLite duy nhất cho toàn tiến trình (bao gồm cả bot và Express Web Dashboard); không chạy tiến trình build frontend nặng nề song song với `pm2`.

*Lý do*: API Discord hủy interaction nếu không có phản hồi ban đầu trong 3 giây; giới hạn 15 tin nhắn trong `Map` và giao diện không build giúp RAM ổn định trên máy cá nhân.

### IV. Slash Commands Theo Guild & Bảo Mật Bí Mật

Việc đăng ký lệnh và quản lý thông tin nhạy cảm PHẢI tuân thủ quy trình phát triển an toàn:
- **Đăng ký lệnh theo Guild**: Slash Commands PHẢI được đăng ký qua Discord REST API theo `GUILD_ID` (guild-scoped commands) đọc từ `.env` để cập nhật tức thì trong quá trình phát triển và vận hành nội bộ, KHÔNG dùng global command registration mặc định khi đang dev (tránh độ trễ cache tới 1 giờ).
- **Quản lý biến môi trường**: Toàn bộ thông tin nhạy cảm và cấu hình môi trường (`DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `GEMINI_API_KEY`, `DASHBOARD_PORT`, `DASHBOARD_PASSWORD`) PHẢI chỉ được đọc từ tệp `.env` thông qua biến môi trường.
- **Cấm lộ bí mật**: KHÔNG hardcode token, API key, mật khẩu dashboard hoặc ID máy chủ vào mã nguồn, HTML/JS client, config mẫu hay log; `.env` và `src/database/bot.sqlite` PHẢI được loại trừ khỏi version control (`.gitignore`).

*Lý do*: Đảm bảo chu kỳ thử nghiệm nhanh cho bot nội bộ và ngăn rò rỉ khóa truy cập Discord/Gemini hoặc quyền quản trị Web Dashboard khi lưu trữ, chia sẻ mã nguồn hoặc mở qua LAN/tunnel.

### V. Web Dashboard Đồng Nhất & Bảo Mật (Embedded Web Server)

Phân hệ Web Dashboard cấu hình bot PHẢI tuân thủ kiến trúc nhúng cùng tiến trình và bảo vệ truy cập chặt chẽ:
- **Kiến trúc đồng nhất (Embedded Web Server)**: Express.js PHẢI chạy trực tiếp bên trong tiến trình Node.js của bot (lắng nghe cổng từ biến môi trường `DASHBOARD_PORT`, mặc định `3000`) để dùng chung trực tiếp kết nối `better-sqlite3` (`src/database/bot.sqlite`) và các service (`aiService`, `musicService`, v.v.). KHÔNG tách Web Dashboard thành tiến trình Node.js riêng truy cập đồng thời vào tệp SQLite (tránh xung đột khóa file SQLite).
- **Bảo mật truy cập bắt buộc**: Vì Web Dashboard phục vụ trên máy cá nhân, mạng LAN hoặc qua tunnel, toàn bộ trang quản trị và các endpoint API thay đổi/đọc cấu hình PHẢI được bảo vệ bằng cơ chế đăng nhập mật khẩu (`DASHBOARD_PASSWORD` trong `.env`) kết hợp cookie session (`HttpOnly`, `SameSite=Lax`), hoặc Discord OAuth2 nếu mở rộng phân quyền nhiều quản trị viên. KHÔNG mở endpoint quản trị công khai khi chưa xác thực, và KHÔNG khởi động quyền truy cập quản trị nếu thiếu `DASHBOARD_PASSWORD` (hoặc cấu hình OAuth2 hợp lệ).
- **Giao diện gọn nhẹ, không build phức tạp**: Toàn bộ mã giao diện và server web đặt tại `src/web/`, sử dụng EJS hoặc HTML tĩnh kết hợp Tailwind CSS (CDN) và Alpine.js hoặc Vanilla JS, sẵn sàng khởi chạy tức thì cùng `pm2` mà không cần bước biên dịch frontend.

*Lý do*: Chạy chung tiến trình loại bỏ hoàn toàn lỗi khóa tệp SQLite và cho phép dashboard điều khiển trực tiếp trạng thái RAM/nhạc đang phát (`musicService`, `aiService`), đồng thời khóa mọi truy cập trái phép khi mở qua LAN hoặc tunnel.

## Ràng Buộc Vận Hành & Lưu Trữ

- **Môi trường đích**: Máy cá nhân chạy Windows, chạy liên tục dưới tiến trình `pm2`. Đường dẫn tệp (như `src/database/bot.sqlite` và thư mục `src/web/`) PHẢI xử lý tương thích Windows (dùng `node:path` / `import.meta.url`, không ghép chuỗi đường dẫn POSIX cứng).
- **Quy mô phục vụ**: Tối ưu cho ~20 thành viên trong một server (`GUILD_ID`), không thiết kế sharding hay kiến trúc phân tán đa node.
- **Dữ liệu bền vững**: Mọi trạng thái cần giữ qua các lần khởi động lại `pm2` (ví dụ cấu hình guild, nhắc nhở `productivity`, dữ liệu `admin`, cảnh báo từ cấm) PHẢI lưu trong `src/database/bot.sqlite`; ngữ cảnh chat AI trong `Map` và session đăng nhập dashboard trong RAM được phép reset khi bot khởi động lại.

## Quy Trình Phát Triển & Kiểm Soát Chất Lượng

- **Kiểm tra trước khi hoàn tất thay đổi**:
  1. Xác nhận mọi tệp mới tuân thủ ES Modules và nằm đúng thư mục (`src/commands/{ai,music,productivity,admin}`, `src/events`, `src/services`, `src/database`, `src/web`, `src/index.js`).
  2. Xác nhận mọi lệnh chạm tới Gemini API hoặc SQLite đều gọi `interaction.deferReply()` trước khi `await` tác vụ nặng.
  3. Xác nhận ngữ cảnh AI theo `channelId` không vượt quá 15 tin nhắn trong `Map`.
  4. Xác nhận không có giá trị của `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `GEMINI_API_KEY`, `DASHBOARD_PASSWORD` bị ghi cứng trong mã nguồn hoặc lộ ra client JS/HTML.
  5. Xác nhận mọi route quản trị và API dưới `src/web/` đều kiểm tra phiên đăng nhập hợp lệ qua middleware xác thực trước khi đọc/ghi SQLite hoặc gọi service.
- **Đơn giản hóa (YAGNI)**: Không thêm tính năng, dependency hay lớp trừu tượng ngoài phạm vi bot All-in-One phục vụ nhóm nhỏ khi chưa có yêu cầu cụ thể.

## Governance

- Hiến pháp này là tài liệu quy chuẩn cao nhất cho dự án Discord Bot All-in-One; mọi đặc tả (`/speckit.specify`), kế hoạch kỹ thuật (`/speckit.plan`), danh sách tác vụ (`/speckit.tasks`) và mã nguồn triển khai PHẢI tuân thủ và được đối chiếu với các nguyên tắc trên.
- **Quy trình sửa đổi**: Mọi thay đổi đối với tech stack, cấu trúc thư mục `src/`, chính sách RAM/timeout, kiến trúc Embedded Web Server hoặc quy tắc bảo mật PHẢI được cập nhật vào tệp `.specify/memory/constitution.md` kèm lý do và cập nhật phiên bản trước khi áp dụng vào mã nguồn.
- **Quy tắc phiên bản (Semantic Versioning)**:
  - `MAJOR`: Xóa hoặc thay đổi không tương thích ngược các nguyên tắc cốt lõi hoặc tech stack bắt buộc.
  - `MINOR`: Bổ sung nguyên tắc mới hoặc mở rộng đáng kể ràng buộc kiến trúc/vận hành.
  - `PATCH`: Làm rõ câu chữ, sửa lỗi chính tả hoặc tinh chỉnh không làm đổi nghĩa quy tắc.
- **Kiểm tra tuân thủ**: Mọi bản kế hoạch và pull request/commit thay đổi tính năng PHẢI tự kiểm tra mức độ tuân thủ Nguyên tắc I–V; mọi ngoại lệ kỹ thuật bất khả kháng PHẢI được ghi chú rõ lý do.

**Version**: 1.1.0 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-02
