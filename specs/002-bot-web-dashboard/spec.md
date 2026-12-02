# Feature Specification: Bảng Điều Khiển Web Quản Trị Bot (Web Dashboard)

**Feature Branch**: `002-bot-web-dashboard`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Xây dựng Web Dashboard tại src/web/ cho phép Admin cấu hình và theo dõi toàn bộ dữ liệu của Bot Discord trực quan thay vì gõ lệnh thủ công: 1. Trang Đăng nhập (/login); 2. Trang Tổng quan (/); 3. Quản lý Cấu hình Server & Auto-Mod (/settings); 4. Quản lý Công việc & Nhắc lịch (/productivity); 5. Cấu hình AI & Nhạc (/ai-music); 6. Cấu hình chỗ đổi model AI (Gemini, OpenAI, DeepSeek, ...)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Đăng Nhập Bảo Mật & Tổng Quan Hệ Thống (Priority: P1) 🎯 MVP

Quản trị viên mở trình duyệt truy cập bảng điều khiển web, đăng nhập tại `/login` bằng mật khẩu quản trị đã cấu hình, và xem trang tổng quan `/` hiển thị trạng thái hoạt động của bot (Online/Offline, thời gian hoạt động liên tục, mức bộ nhớ đang sử dụng, số thành viên máy chủ), số nhắc việc đang chờ, cùng bảng xếp hạng Top 10 thành viên có điểm XP cao nhất với khả năng chỉnh sửa hoặc đặt lại (reset) điểm XP từng thành viên.

**Why this priority**: Bảo vệ truy cập là điều kiện tiên quyết khi mở giao diện quản trị trên máy cá nhân/LAN/tunnel, đồng thời trang `/` mang lại giá trị theo dõi và quản lý XP tức thì.

**Independent Test**: Truy cập `/` khi chưa đăng nhập sẽ bị chuyển hướng về `/login`; nhập sai mật khẩu bị từ chối; nhập đúng mật khẩu vào được `/` thấy đúng các chỉ số trạng thái bot và Top 10 XP; chỉnh sửa hoặc reset XP của một thành viên và xác nhận số liệu cập nhật bền vững sau khi tải lại trang.

**Acceptance Scenarios**:

1. **Given** quản trị viên chưa đăng nhập, **When** truy cập `/`, `/settings`, `/productivity`, `/ai-music` hoặc gọi các thao tác quản trị, **Then** hệ thống chặn truy cập trái phép (chuyển về `/login` đối với trang giao diện hoặc từ chối truy cập đối với yêu cầu dữ liệu).
2. **Given** quản trị viên ở trang `/login`, **When** nhập sai mật khẩu, **Then** hệ thống hiển thị thông báo lỗi rõ ràng và không cấp phiên truy cập; **When** nhập đúng mật khẩu, **Then** hệ thống tạo phiên đăng nhập hợp lệ và chuyển hướng về `/`.
3. **Given** quản trị viên đã đăng nhập tại `/`, **When** trang tải xong, **Then** hiển thị đầy đủ trạng thái Online/Offline của bot, thời gian hoạt động liên tục, bộ nhớ sử dụng, tổng thành viên máy chủ, số lượng nhắc việc đang chờ, và danh sách Top 10 thành viên XP cao nhất.
4. **Given** một thành viên đang có mặt trong bảng xếp hạng XP trên `/`, **When** quản trị viên nhập giá trị XP mới hoặc bấm nút đặt lại (reset) về 0, **Then** điểm XP và cấp độ của thành viên được cập nhật ngay và phản ánh chính xác khi tải lại trang.

---

### User Story 2 - Cấu Hình Máy Chủ, Tự Động Kiểm Duyệt & Gỡ Cảnh Báo (Priority: P2)

Quản trị viên truy cập `/settings` để chọn kênh gửi tin nhắn chào mừng từ danh sách kênh văn bản thực tế của máy chủ, chỉnh sửa nội dung lời chào, chọn vai trò tự động cấp cho thành viên mới, thêm/xóa từ cấm (được chuẩn hóa tự động theo quy tắc tiếng Việt), chỉnh thời gian timeout mặc định khi vi phạm, và theo dõi danh sách thành viên đang bị cảnh báo kèm nút **"Xóa cảnh cáo / Gỡ Timeout"**.

**Why this priority**: Thay thế hoàn toàn việc gõ từng lệnh cấu hình thủ công trên Discord và cho phép xử lý nhanh các trường hợp vi phạm nhầm hoặc thành viên cần gỡ hạn chế.

**Independent Test**: Mở `/settings`, chọn một kênh văn bản thực tế và vai trò có sẵn, sửa lời chào, thêm một từ cấm có dấu tiếng Việt và kiểm tra từ đó chặn được tin nhắn trên Discord; bấm "Xóa cảnh cáo / Gỡ Timeout" với một thành viên đang có cảnh báo/timeout và xác nhận số lần vi phạm trở về 0 cũng như hết bị timeout trên Discord.

**Acceptance Scenarios**:

1. **Given** bot đã kết nối tới máy chủ Discord, **When** quản trị viên mở `/settings`, **Then** danh sách thả xuống hiển thị đúng các kênh văn bản và vai trò thực tế hiện có trong máy chủ.
2. **Given** quản trị viên thay đổi kênh chào mừng, nội dung lời chào, vai trò mặc định, hoặc thời gian timeout mặc định và lưu cấu hình, **When** có thành viên mới vào máy chủ hoặc thành viên vi phạm từ cấm, **Then** bot áp dụng ngay cấu hình mới vừa lưu mà không cần khởi động lại.
3. **Given** quản trị viên thêm hoặc xóa từ khóa cấm trên `/settings`, **When** lưu thay đổi, **Then** từ khóa mới được chuẩn hóa theo bộ chuẩn hóa tiếng Việt và đồng bộ ngay với bộ lọc tin nhắn trên Discord.
4. **Given** một thành viên đang có số lần cảnh cáo > 0 hoặc đang bị timeout trên máy chủ, **When** quản trị viên bấm **"Xóa cảnh cáo / Gỡ Timeout"** cho thành viên đó, **Then** số lần cảnh cáo được xóa/đặt lại về 0 và trạng thái timeout của thành viên trên Discord được gỡ bỏ (hoặc thông báo rõ nếu thành viên không ở trạng thái timeout).

---

### User Story 3 - Cấu Hình AI, Chuyển Đổi Mô Hình AI & Điều Khiển Nhạc (Priority: P3)

Quản trị viên truy cập `/ai-music` để bật/tắt tự động trả lời khi người dùng `@mention` bot, chỉnh sửa System Prompt (tính cách bot), chuyển đổi nhà cung cấp và mô hình AI (hỗ trợ Gemini, OpenAI, DeepSeek hoặc nhà cung cấp tương thích), xóa nhanh bộ nhớ ngữ cảnh hội thoại AI hiện tại, và xem hoặc dừng bài nhạc đang phát trong kênh thoại.

**Why this priority**: Cho phép điều chỉnh nhanh hành vi, chi phí và nhà cung cấp AI theo nhu cầu thực tế đồng thời kiểm soát phát nhạc từ xa qua web.

**Independent Test**: Mở `/ai-music`, tắt `@mention` và kiểm tra bot không tự trả lời khi bị tag; đổi System Prompt và chuyển nhà cung cấp/mô hình AI sang mô hình hợp lệ khác rồi kiểm tra `/ask` sử dụng cấu hình mới ngay; bấm xóa bộ nhớ ngữ cảnh và kiểm tra bot quên lịch sử trước đó; bấm dừng nhạc khi bot đang phát trong Voice Channel và xác nhận bot dừng phát/rời kênh.

**Acceptance Scenarios**:

1. **Given** quản trị viên ở `/ai-music`, **When** tắt tùy chọn tự động trả lời `@mention` và lưu, **Then** khi thành viên tag `@Bot` trong kênh văn bản, bot bỏ qua trả lời AI tự động (nhưng vẫn giữ hoạt động kiểm duyệt và XP); khi bật lại, bot trả lời bình thường.
2. **Given** quản trị viên cập nhật System Prompt hoặc chuyển đổi nhà cung cấp/mô hình AI (như Gemini, OpenAI, DeepSeek) kèm cấu hình hợp lệ, **When** lưu thành công và có người gọi `/ask`, `/summarize` hoặc `@mention`, **Then** bot phản hồi bằng nhà cung cấp/mô hình và tính cách mới ngay lập tức.
3. **Given** bot đang lưu ngữ cảnh hội thoại AI ở các kênh, **When** quản trị viên bấm nút xóa nhanh bộ nhớ ngữ cảnh, **Then** toàn bộ ngữ cảnh hội thoại tạm trong bộ nhớ được làm sạch ngay và hiển thị xác nhận.
4. **Given** bot đang phát nhạc hoặc có hàng chờ trong Voice Channel, **When** quản trị viên xem `/ai-music` và bấm dừng phát nhạc, **Then** bài nhạc hiện tại bị dừng, hàng chờ được dọn sạch và trạng thái nhạc trên giao diện cập nhật thành không có bài đang phát.

---

### User Story 4 - Quản Lý Công Việc & Nhắc Lịch Tập Trung (Priority: P4)

Quản trị viên truy cập `/productivity` để xem toàn bộ danh sách nhắc lịch (`Reminders`) đang chờ/đã hoàn tất và danh sách công việc (`To-do`) của các thành viên, đồng thời có thể tạo mới hoặc xóa trực tiếp các mục nhắc lịch và công việc ngay trên giao diện web.

**Why this priority**: Cung cấp tầm nhìn quản trị tập trung cho toàn bộ lịch hẹn và đầu việc đã lưu mà trước đây chỉ xem được theo từng cá nhân qua lệnh Discord.

**Independent Test**: Mở `/productivity`, tạo một nhắc lịch mới và một đầu việc mới cho một thành viên, kiểm tra chúng xuất hiện trong danh sách và nhắc lịch hoạt động đúng giờ trên Discord; xóa một nhắc lịch và một đầu việc bất kỳ rồi tải lại trang xác nhận đã mất hẳn.

**Acceptance Scenarios**:

1. **Given** có dữ liệu nhắc lịch và công việc của nhiều thành viên, **When** quản trị viên mở `/productivity`, **Then** xem được danh sách đầy đủ gồm thông tin người dùng, kênh nhận nhắc, thời điểm hẹn, nội dung và trạng thái hiện tại.
2. **Given** quản trị viên điền biểu mẫu tạo mới nhắc lịch (chọn thành viên, kênh gửi, thời gian hợp lệ, nội dung) hoặc tạo mới công việc trên `/productivity`, **When** gửi biểu mẫu, **Then** mục mới được lưu bền vững và hiển thị ngay trong danh sách; nhắc lịch mới đến hạn sẽ được bot gửi nhắc đúng giờ trên Discord.
3. **Given** một nhắc lịch hoặc công việc đang hiển thị trên `/productivity`, **When** quản trị viên bấm xóa, **Then** bản ghi tương ứng bị xóa khỏi hệ thống và không kích hoạt nhắc nhở nữa.

---

### Edge Cases

- Khi quản trị viên cấu hình hệ thống chưa đặt mật khẩu quản trị (`DASHBOARD_PASSWORD` trống), trang quản trị từ chối đăng nhập/truy cập và hiển thị cảnh báo cấu hình thiếu mật khẩu thay vì cho phép vào tự do.
- Khi bot Discord tạm thời mất kết nối (Offline), Web Dashboard vẫn truy cập được để quản trị viên xem trạng thái Offline, chỉnh sửa dữ liệu bền vững (XP, từ cấm, nhắc lịch, to-do, cấu hình AI), và hiển thị trạng thái chưa sẵn sàng cho các thao tác cần kết nối trực tiếp tới Discord (như lấy danh sách kênh mới, gỡ timeout trực tiếp trên server, hoặc dừng nhạc).
- Khi quản trị viên chuyển đổi sang nhà cung cấp AI khác (như OpenAI hoặc DeepSeek) nhưng chưa cung cấp khóa API hợp lệ hoặc nhập sai tên mô hình, hệ thống không làm sập tiến trình bot, báo lỗi rõ ràng khi kiểm tra/gọi AI và cho phép khôi phục lại cấu hình hoạt động trước đó.
- Khi quản trị viên nhập chuỗi khóa API mới cho nhà cung cấp AI, giao diện sau khi lưu chỉ hiển thị trạng thái đã có khóa hoặc chuỗi che mờ (masked), không lộ nguyên văn khóa API ra HTML hay phản hồi đọc cấu hình.
- Khi danh sách từ cấm có chứa khoảng trắng thừa, chữ hoa, hoặc từ trùng lặp sau khi chuẩn hóa tiếng Việt, hệ thống tự động loại bỏ khoảng trắng thừa/rỗng và chống trùng lặp để tránh phình cấu hình.
- Khi quản trị viên bấm **"Xóa cảnh cáo / Gỡ Timeout"** đối với người dùng đã rời máy chủ hoặc có vai trò cao hơn bot, hệ thống vẫn xóa được bản ghi cảnh báo trong dữ liệu nội bộ và trả về thông báo rõ phần nào đã hoàn tất, phần nào Discord từ chối do quyền/trạng thái thành viên.

## Requirements *(mandatory)*

### Functional Requirements

**Xác thực & Điều hướng**
- **FR-001**: Hệ thống Web Dashboard PHẢI bảo vệ toàn bộ các trang quản trị (`/`, `/settings`, `/productivity`, `/ai-music`) và toàn bộ các đường dẫn API thay đổi/truy vấn dữ liệu bằng cơ chế đăng nhập tại `/login` sử dụng mật khẩu quản trị cấu hình sẵn và phiên làm việc qua cookie bảo mật; mọi yêu cầu chưa xác thực PHẢI bị từ chối hoặc chuyển hướng về `/login`.
- **FR-002**: Hệ thống PHẢI hỗ trợ đăng xuất (`/logout`) để hủy phiên làm việc hiện tại.

**Trang Tổng quan (`/`)**
- **FR-003**: Trang `/` PHẢI hiển thị trạng thái bot (Online/Offline), thời gian hoạt động liên tục (Uptime), bộ nhớ đang sử dụng, tổng số thành viên trong máy chủ, và số lượng nhắc việc đang chờ xử lý.
- **FR-004**: Trang `/` PHẢI hiển thị bảng xếp hạng Top 10 thành viên có điểm XP cao nhất và cho phép quản trị viên chỉnh sửa giá trị XP trực tiếp hoặc reset XP của thành viên về 0 (đồng bộ tính lại cấp độ tương ứng).

**Quản lý Cấu hình Server & Auto-Mod (`/settings`)**
- **FR-005**: Trang `/settings` PHẢI nạp danh sách kênh văn bản thực tế và danh sách vai trò thực tế từ máy chủ Discord hiện tại để quản trị viên chọn kênh chào mừng và vai trò mặc định cho thành viên mới.
- **FR-006**: Hệ thống PHẢI cho phép chỉnh sửa và lưu bền vững nội dung tin nhắn chào mừng tùy biến (hỗ trợ giữ chỗ tên/mention thành viên và tên máy chủ) và sử dụng nội dung đó khi thành viên mới gia nhập máy chủ.
- **FR-007**: Trang `/settings` PHẢI cho phép xem, thêm, và xóa từ khóa trong danh sách từ cấm; khi thêm từ khóa, hệ thống PHẢI chuẩn hóa qua bộ chuẩn hóa tiếng Việt hiện có và loại bỏ trùng lặp.
- **FR-008**: Trang `/settings` PHẢI cho phép cấu hình thời gian timeout mặc định (tính bằng phút, tối thiểu 1 phút) áp dụng cho hệ thống xử lý vi phạm từ cấm.
- **FR-009**: Trang `/settings` PHẢI hiển thị danh sách thành viên đang có cảnh báo vi phạm (`warn_count > 0`) và cung cấp hành động **"Xóa cảnh cáo / Gỡ Timeout"** để xóa bản ghi cảnh báo đồng thời gỡ trạng thái timeout trên Discord nếu thành viên đang bị timeout.

**Quản lý Công việc & Nhắc lịch (`/productivity`)**
- **FR-010**: Trang `/productivity` PHẢI hiển thị danh sách nhắc lịch (`Reminders`) đang chờ/đã gửi và danh sách công việc (`To-do`) của các thành viên trong máy chủ.
- **FR-011**: Trang `/productivity` PHẢI cho phép quản trị viên tạo mới nhắc lịch (theo thành viên, kênh gửi, thời điểm/chuỗi thời gian hợp lệ, nội dung) và tạo mới công việc cá nhân cho thành viên, cũng như xóa trực tiếp nhắc lịch hoặc công việc bất kỳ.

**Cấu hình AI, Đổi Model AI & Nhạc (`/ai-music`)**
- **FR-012**: Trang `/ai-music` PHẢI cho phép bật/tắt tính năng tự động trả lời khi người dùng `@mention` bot và áp dụng ngay cho luồng xử lý tin nhắn mới trên Discord.
- **FR-013**: Trang `/ai-music` PHẢI cho phép chỉnh sửa và lưu bền vững System Prompt (tính cách, hướng dẫn hành vi của bot) và áp dụng ngay cho các lượt hội thoại AI tiếp theo.
- **FR-014**: Trang `/ai-music` PHẢI cho phép chọn và chuyển đổi nhà cung cấp AI (hỗ trợ tối thiểu Gemini, OpenAI, DeepSeek, và nhà cung cấp tương thích chuẩn chat completion tùy chỉnh với Base URL), nhập tên mô hình (model) và khóa API tương ứng (che giấu khóa sau khi lưu), đồng thời áp dụng cho các lệnh AI và `@mention` ngay lập tức.
- **FR-015**: Trang `/ai-music` PHẢI cung cấp nút xóa nhanh toàn bộ bộ nhớ ngữ cảnh hội thoại AI tạm thời.
- **FR-016**: Trang `/ai-music` PHẢI hiển thị thông tin bài nhạc đang phát hiện tại (tên bài, thời lượng, số bài chờ nếu có) và nút dừng phát nhạc / rời kênh thoại ngay lập tức.

### Key Entities

- **Dashboard Session**: Phiên đăng nhập của quản trị viên gồm mã phiên ngẫu nhiên lưu tạm trong bộ nhớ tiến trình và thời điểm hết hạn, gắn với cookie trình duyệt an toàn.
- **Guild Auto-Mod & Welcome Config**: Cấu hình máy chủ bền vững mở rộng từ cấu hình hiện có, gồm kênh chào mừng, nội dung lời chào tùy biến, vai trò mặc định, danh sách từ cấm đã chuẩn hóa, và thời gian timeout mặc định (phút).
- **AI Runtime Config**: Cấu hình AI bền vững của máy chủ gồm trạng thái bật/tắt trả lời `@mention`, nội dung `system_prompt`, nhà cung cấp AI đang chọn (`provider`: gemini / openai / deepseek / custom), tên mô hình (`model`), Base URL tùy chọn, và khóa API riêng của nhà cung cấp ngoài (được bảo mật khi hiển thị).
- **Member Warning & XP Records**: Bản ghi điểm XP (`xp`, `level`) và cảnh báo vi phạm (`warn_count`) gắn với thành viên trong máy chủ, có thể xem và điều chỉnh trực tiếp từ Web Dashboard.
- **Productivity Items**: Các bản ghi nhắc việc (`Reminders`) và đầu việc (`To-do`) gắn với thành viên/kênh, đồng bộ hai chiều với các lệnh Discord `/remind` và `/todo`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% đường dẫn quản trị và API trên Web Dashboard chặn thành công mọi truy cập chưa đăng nhập và chỉ cấp quyền sau khi nhập đúng mật khẩu quản trị tại `/login`.
- **SC-002**: Quản trị viên hoàn tất một thay đổi cấu hình (cập nhật kênh chào mừng, thêm từ cấm, xóa cảnh cáo, đổi System Prompt/model AI, hoặc dừng nhạc) và thấy thay đổi có hiệu lực trên Discord ngay lập tức mà không cần khởi động lại bot.
- **SC-003**: Toàn bộ thao tác tạo, sửa, xóa dữ liệu bền vững trên Web Dashboard (XP, cấu hình máy chủ, cảnh báo, nhắc lịch, to-do, cấu hình AI) giữ nguyên trạng thái 100% sau khi khởi động lại tiến trình bot.
- **SC-004**: Giao diện Web Dashboard tải hoàn chỉnh tất cả 5 trang (`/login`, `/`, `/settings`, `/productivity`, `/ai-music`) trong vòng dưới 1 giây trong mạng nội bộ/máy cá nhân và sử dụng được đầy đủ trên cả màn hình máy tính lẫn điện thoại.

## Assumptions

- Web Dashboard phục vụ quản trị viên nội bộ của máy chủ Discord đơn (`GUILD_ID`) chạy trên cùng tiến trình với bot tại cổng cấu hình qua môi trường (mặc định `3000`).
- Thời gian timeout mặc định được cấu hình trên `/settings` (mặc định `2` phút) đóng vai trò mốc thời gian timeout cơ sở cho lần vi phạm thứ 3; các lần từ thứ 4 trở đi tiếp tục áp dụng mức tăng lũy tiến dựa trên mốc hoặc giữ quy tắc lũy tiến từ mốc cơ sở (`baseMinutes` cho lần 3, rồi nhân lũy tiến `5, 10, 20...` hoặc tỷ lệ tương ứng từ lần 4).
- Tin nhắn chào mừng tùy biến mặc định là `"Chào mừng {user} đã gia nhập **{server}**!"`, trong đó `{user}` tự động thay bằng tag mention thành viên mới và `{server}` thay bằng tên máy chủ.
- Khi người dùng chọn nhà cung cấp AI ngoài (như OpenAI hoặc DeepSeek), chức năng hỏi đáp văn bản (`/ask`, `/summarize`, `@mention`) và gọi công cụ phát nhạc (`play_music` nếu mô hình hỗ trợ tool calling chuẩn OpenAI) hoạt động qua giao thức HTTP chat completions chuẩn của nhà cung cấp đó, không bắt buộc cài đặt thêm SDK riêng cho từng hãng nếu giao thức tương thích; nếu chọn Gemini vẫn dùng cơ chế hiện tại (ưu tiên khóa API cấu hình riêng nếu có, mặc định dùng khóa môi trường).
- Khóa API nhập trên trang `/ai-music` được lưu trong cấu hình bền vững phục vụ máy chủ tự host cá nhân; giao diện chỉ trả về trạng thái đã cấu hình (`hasApiKey: true/false`) thay vì gửi lại chuỗi khóa thật về trình duyệt.
