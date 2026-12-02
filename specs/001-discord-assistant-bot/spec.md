# Feature Specification: Trợ Lý Discord Đa Năng (All-in-One)

**Feature Branch**: `001-discord-assistant-bot`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Xây dựng Discord Bot trợ lý đa năng gồm 4 module chức năng cốt lõi: 1. Module AI (/ask, /summarize, @mention); 2. Module Music (/play, /skip, /queue, /stop, tự rời kênh thoại sau 3 phút); 3. Module Productivity (/remind, /todo); 4. Module Moderation & Engagement (chào mừng & cấp role mặc định, /clear, bộ lọc từ cấm, hệ thống XP cooldown 60 giây)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trợ Lý AI Hội Thoại & Tóm Tắt Kênh (Priority: P1)

Thành viên trong máy chủ có thể đặt câu hỏi trực tiếp cho trợ lý AI bằng lệnh `/ask [prompt]`, nhắc tên (`@mention`) bot trong bất kỳ kênh văn bản nào để trò chuyện theo ngữ cảnh 15 tin nhắn gần nhất, hoặc dùng `/summarize [count]` để tóm tắt nhanh nội dung từ 20 đến 100 tin nhắn vừa qua trong kênh.

**Why this priority**: Đây là tương tác có tần suất sử dụng cao nhất hằng ngày cho nhóm ~20 thành viên, mang lại giá trị tức thì ngay cả khi chưa triển khai các module khác.

**Independent Test**: Có thể kiểm thử độc lập bằng cách gửi `/ask`, gửi tin nhắn `@mention` bot liên tiếp nhiều lượt trong cùng một kênh để kiểm tra khả năng nhớ ngữ cảnh tối đa 15 tin nhắn, và chạy `/summarize` trên kênh có sẵn lịch sử trò chuyện.

**Acceptance Scenarios**:

1. **Given** người dùng đang ở trong một kênh văn bản có lịch sử trò chuyện, **When** người dùng gọi `/ask` kèm câu hỏi, **Then** bot phản hồi câu trả lời dựa trên câu hỏi và tối đa 15 tin nhắn ngữ cảnh gần nhất của kênh đó.
2. **Given** người dùng nhắn tin thông thường và `@mention` bot trong bất kỳ kênh văn bản nào, **When** tin nhắn được gửi, **Then** bot tự động trả lời ngay trong kênh đó và cập nhật ngữ cảnh hội thoại (tối đa 15 tin nhắn gần nhất theo kênh).
3. **Given** một kênh văn bản có nhiều tin nhắn trao đổi, **When** người dùng gọi `/summarize` với số lượng `count` trong khoảng 20–100, **Then** bot đọc đúng số lượng tin nhắn gần nhất đó và trả về bản tóm tắt các ý chính.
4. **Given** người dùng gửi `/summarize` với `count` ngoài khoảng 20–100 hoặc kênh không đủ tin nhắn văn bản hợp lệ, **When** lệnh được xử lý, **Then** bot từ chối giá trị ngoài phạm vi bằng thông báo rõ ràng hoặc tóm tắt số tin nhắn hiện có kèm ghi chú.

---

### User Story 2 - Quản Trị Kênh, Chào Mừng & Tích Điểm Thành Viên (Priority: P2)

Quản trị viên và thành viên nhận được trải nghiệm máy chủ ngăn nắp và gắn kết: thành viên mới tự động được chào mừng và cấp vai trò mặc định khi tham gia; tin nhắn vi phạm từ cấm bị xóa kèm cảnh báo tự động; quản trị viên dọn dẹp kênh nhanh với `/clear [amount]`; và thành viên tích lũy điểm XP bền vững khi trò chuyện (tối đa 1 lần mỗi 60 giây).

**Why this priority**: Đảm bảo vận hành, an toàn nội dung và duy trì tương tác tự động cho cộng đồng ngay khi thành viên mới tham gia.

**Independent Test**: Có thể kiểm thử độc lập bằng tài khoản thử nghiệm gia nhập máy chủ, gửi tin nhắn chứa từ cấm, dùng `/clear` với quyền quản trị viên, và gửi nhiều tin nhắn trong vòng 60 giây để xác minh XP chỉ cộng một lần trong chu kỳ cooldown.

**Acceptance Scenarios**:

1. **Given** có thành viên mới gia nhập máy chủ, **When** hệ thống ghi nhận sự kiện thành viên mới, **Then** bot tự động gửi tin nhắn chào mừng tại kênh chào mừng đã cấu hình và cấp vai trò mặc định cho thành viên đó.
2. **Given** một thành viên gửi tin nhắn chứa từ nằm trong danh sách từ cấm, **When** tin nhắn xuất hiện ở kênh văn bản, **Then** bot tự động xóa tin nhắn vi phạm và gửi cảnh báo cho người gửi.
3. **Given** quản trị viên có quyền quản lý tin nhắn, **When** chạy `/clear` với số lượng `amount` hợp lệ, **Then** bot xóa đúng số tin nhắn gần nhất trong kênh hiện tại và thông báo kết quả cho quản trị viên.
4. **Given** một thành viên gửi liên tiếp nhiều tin nhắn trong vòng 60 giây, **When** các tin nhắn được ghi nhận, **Then** thành viên chỉ được cộng XP một lần cho tin nhắn đầu tiên hợp lệ; tin nhắn tiếp theo sau 60 giây mới tiếp tục được cộng XP và số điểm được lưu trữ bền vững.

---

### User Story 3 - Nhắc Nhở Lịch Hẹn & Danh Sách Công Việc Cá Nhân (Priority: P3)

Thành viên có thể đặt lịch nhắc nhở cá nhân bằng `/remind [time] [message]` để được bot nhắc đúng giờ (dữ liệu không bị mất kể cả khi bot khởi động lại), và quản lý danh sách việc cần làm riêng tư hoặc theo tài khoản bằng `/todo` với các thao tác thêm (`add`), xem (`list`), hoàn thành (`done`), và xóa (`delete`).

**Why this priority**: Giúp các thành viên theo dõi công việc và lịch hẹn trực tiếp ngay trên Discord mà không cần ứng dụng ngoài, phụ thuộc dữ liệu bền vững theo từng cá nhân.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tạo lịch nhắc `/remind`, khởi động lại bot trước giờ hẹn để xác minh lịch vẫn tồn tại và nhắc đúng phút đến hạn, đồng thời thực hiện đủ 4 thao tác `add`, `list`, `done`, `delete` của `/todo` giữa hai người dùng khác nhau để kiểm tra tính tách biệt dữ liệu.

**Acceptance Scenarios**:

1. **Given** người dùng nhập thời gian hợp lệ và nội dung nhắc qua `/remind [time] [message]`, **When** hệ thống lưu lịch hẹn, **Then** bot xác nhận lịch đã lưu; khi đến đúng phút hẹn, hệ thống quét định kỳ mỗi phút và gửi thông báo tag trực tiếp người dùng kèm nội dung nhắc.
2. **Given** có lịch nhắc chưa đến hạn đã được lưu trước đó, **When** bot khởi động lại trước thời điểm nhắc, **Then** lịch nhắc vẫn được giữ nguyên và kích hoạt bình thường khi đến giờ.
3. **Given** người dùng sử dụng `/todo`, **When** thực hiện lần lượt `add`, `list`, `done`, `delete`, **Then** danh sách công việc chỉ hiển thị và thay đổi đối với công việc thuộc chính người dùng đó, cập nhật trạng thái hoàn thành hoặc xóa chính xác.

---

### User Story 4 - Phát Nhạc Kênh Thoại & Tự Rời Phòng Tiết Kiệm Tài Nguyên (Priority: P4)

Thành viên đang ở trong một kênh thoại có thể phát nhạc theo tên bài hát hoặc liên kết bằng `/play [query/url]`, xem hàng chờ với `/queue`, bỏ qua bài hiện tại bằng `/skip`, hoặc dừng phát bằng `/stop`. Bot tự động rời kênh thoại sau 3 phút không có người nghe hoặc sau 3 phút hết nhạc để giải phóng tài nguyên máy host.

**Why this priority**: Nâng cao trải nghiệm giải trí nhóm trong lúc học tập/làm việc chung; độc lập với các module văn bản và lưu trữ cá nhân.

**Independent Test**: Có thể kiểm thử độc lập bằng cách vào kênh thoại, phát nhiều bài liên tiếp với `/play`, kiểm tra `/queue`, `/skip`, `/stop`, và xác nhận bot tự ngắt kết nối sau đúng 3 phút khi người nghe rời hết hoặc khi hàng chờ kết thúc.

**Acceptance Scenarios**:

1. **Given** người dùng đang ở trong một kênh thoại mà bot có quyền tham gia và phát âm thanh, **When** gọi `/play [query/url]`, **Then** bot vào kênh thoại đó và phát bài hát (hoặc thêm vào hàng chờ nếu đang có bài phát).
2. **Given** bot đang phát nhạc và có các bài trong hàng chờ, **When** người dùng gọi `/queue`, `/skip`, hoặc `/stop`, **Then** bot hiển thị danh sách bài đang phát và chờ, chuyển sang bài kế tiếp, hoặc dừng phát và xóa hàng chờ tương ứng.
3. **Given** bot đang ở trong kênh thoại nhưng tất cả người dùng đã rời kênh hoặc hàng chờ nhạc đã phát hết, **When** trạng thái không có người nghe hoặc hết nhạc kéo dài đủ 3 phút liên tục, **Then** bot tự động rời kênh thoại và giải phóng phiên phát.
4. **Given** bot đang đếm ngược 3 phút rời kênh sau khi hết nhạc hoặc vắng người, **When** có bài mới được thêm hoặc có người quay lại kênh trước khi hết 3 phút, **Then** bộ đếm tự rời được hủy và phiên phát tiếp tục bình thường.

---

### Edge Cases

- Khi người dùng gọi lệnh AI hoặc tóm tắt trong lúc dịch vụ AI phản hồi chậm hoặc lỗi kết nối, bot phải thông báo chờ ngay khi nhận lệnh để không bị quá hạn tương tác và trả thông báo lỗi thân thiện thay vì im lặng.
- Khi kênh văn bản có nhiều tin nhắn liên tục vượt quá 15 tin nhắn, bộ nhớ ngữ cảnh chỉ giữ 15 tin nhắn gần nhất theo từng kênh và loại bỏ các tin nhắn cũ hơn để tránh phình bộ nhớ.
- Khi người dùng dùng `/remind` với thời gian ở quá khứ hoặc sai định dạng, hệ thống từ chối lưu và hướng dẫn định dạng hợp lệ.
- Khi một lịch nhắc đến hạn vào đúng lúc bot tạm tắt, khi bot khởi động lại, các lịch quá hạn hoặc đến hạn phải được xử lý thông báo hợp lý (nhắc bù một lần và đánh dấu đã xử lý, tránh nhắc lặp).
- Khi người dùng gọi `/play`, `/skip`, `/queue`, `/stop` nhưng không ở trong kênh thoại (hoặc khác kênh thoại với bot khi bot đang phát cho người khác), bot từ chối thực thi và nêu rõ lý do.
- Khi một thành viên không có quyền quản trị gọi `/clear`, hệ thống chặn lệnh và thông báo thiếu quyền; nếu `/clear` gặp tin nhắn quá cũ vượt giới hạn xóa hàng loạt của nền tảng, bot thông báo số lượng đã xóa và phần không thể xóa.
- Khi bot tự gửi tin nhắn chào mừng, cảnh báo hoặc phản hồi `@mention`, tin nhắn của chính bot không được kích hoạt lại bộ lọc từ cấm, không tự cộng XP và không tạo vòng lặp trả lời `@mention`.

## Requirements *(mandatory)*

### Functional Requirements

**Module AI**
- **FR-001**: Hệ thống PHẢI cung cấp lệnh `/ask [prompt]` để trả lời câu hỏi của người dùng dựa trên ngữ cảnh tối đa 15 tin nhắn gần nhất trong chính kênh văn bản đó.
- **FR-002**: Hệ thống PHẢI duy trì bộ nhớ ngữ cảnh hội thoại AI tách biệt theo từng kênh (`channelId`) và giới hạn cứng tối đa 15 tin nhắn gần nhất (loại bỏ tin nhắn cũ nhất khi vượt quá 15).
- **FR-003**: Hệ thống PHẢI cung cấp lệnh `/summarize [count]` cho phép đọc từ 20 đến 100 tin nhắn gần nhất trong kênh hiện tại và trả về bản tóm tắt các ý chính; hệ thống PHẢI từ chối hoặc chuẩn hóa rõ ràng nếu `count` nằm ngoài khoảng 20–100.
- **FR-004**: Hệ thống PHẢI tự động phản hồi khi người dùng `@mention` bot trong bất kỳ kênh văn bản nào bot có quyền đọc và gửi tin nhắn, sử dụng cùng ngữ cảnh 15 tin nhắn của kênh đó và bỏ qua tin nhắn từ các bot khác.

**Module Music**
- **FR-005**: Hệ thống PHẢI cung cấp lệnh `/play [query/url]` để tìm kiếm hoặc mở liên kết âm thanh và phát trực tiếp vào kênh thoại mà người dùng đang tham gia, hoặc đưa vào hàng chờ nếu đang phát.
- **FR-006**: Hệ thống PHẢI cung cấp các lệnh `/skip` (chuyển bài kế tiếp), `/queue` (xem bài đang phát và danh sách chờ), và `/stop` (dừng phát nhạc và xóa hàng chờ).
- **FR-007**: Hệ thống PHẢI tự động rời kênh thoại sau 3 phút liên tục kể từ khi không còn người nghe trong kênh thoại hoặc kể từ khi hết nhạc trong hàng chờ, và hủy bộ đếm này nếu có hoạt động phát nhạc hoặc người nghe quay lại trước mốc 3 phút.

**Module Productivity**
- **FR-008**: Hệ thống PHẢI cung cấp lệnh `/remind [time] [message]` để lưu lịch hẹn một cách bền vững theo người dùng và kênh yêu cầu, đảm bảo không mất dữ liệu khi bot khởi động lại.
- **FR-009**: Hệ thống PHẢI kiểm tra định kỳ mỗi phút một lần để phát hiện các lịch hẹn đã đến hạn, gửi tin nhắn tag trực tiếp người tạo lịch kèm nội dung nhắc, và đánh dấu lịch đã hoàn tất để không nhắc trùng.
- **FR-010**: Hệ thống PHẢI cung cấp lệnh `/todo` hỗ trợ 4 thao tác `add`, `list`, `done`, và `delete`, lưu trữ bền vững và cô lập dữ liệu công việc theo từng `userId`.

**Module Moderation & Engagement**
- **FR-011**: Hệ thống PHẢI tự động gửi tin nhắn chào mừng và gán vai trò mặc định ngay khi có thành viên mới tham gia máy chủ.
- **FR-012**: Hệ thống PHẢI cung cấp lệnh `/clear [amount]` cho phép người có quyền quản lý tin nhắn xóa nhanh số lượng tin nhắn gần nhất trong kênh.
- **FR-013**: Hệ thống PHẢI kiểm tra tin nhắn thành viên gửi trong kênh văn bản đối chiếu với danh sách từ cấm; khi phát hiện vi phạm, bot PHẢI tự động xóa tin nhắn đó và gửi cảnh báo tới thành viên vi phạm.
- **FR-014**: Hệ thống PHẢI cộng điểm XP bền vững theo từng người dùng khi nhắn tin hợp lệ trong kênh văn bản, áp dụng thời gian chờ (cooldown) tối thiểu 60 giây giữa hai lần nhận XP của cùng một người dùng và bỏ qua tin nhắn từ bot.

**Tính sẵn sàng tương tác**
- **FR-015**: Mọi lệnh Slash Command có tác vụ xử lý AI, âm thanh hoặc truy xuất dữ liệu bền vững PHẢI xác nhận đã nhận lệnh ngay lập tức với người dùng trước khi chờ kết quả để tránh lỗi hết thời gian phản hồi.

### Key Entities

- **Channel Conversation Context**: Ngữ cảnh hội thoại AI tạm thời gắn với một `channelId`, lưu danh sách có thứ tự tối đa 15 lượt tin nhắn gần nhất (vai trò người gửi và nội dung).
- **Reminder**: Lịch hẹn nhắc nhở bền vững gồm mã định danh, `userId` người tạo, `channelId` nơi nhận nhắc, nội dung nhắc (`message`), thời điểm đến hạn (`remindAt`), và trạng thái đã nhắc hay chưa.
- **Todo Item**: Đầu việc cá nhân bền vững gắn với `userId`, gồm mã định danh trong danh sách của người dùng, nội dung công việc, trạng thái hoàn thành (`pending`/`done`), và thời gian tạo.
- **Member Profile (XP)**: Hồ sơ tương tác bền vững theo `userId`, lưu tổng điểm XP hiện có và dấu thời gian nhận XP gần nhất để tính cooldown 60 giây.
- **Guild Moderation Config**: Cấu hình kiểm duyệt và chào mừng của máy chủ gồm kênh chào mừng, vai trò mặc định khi vào máy chủ, và danh sách từ cấm.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% lệnh Slash Command thuộc 4 module xác nhận tiếp nhận với người dùng trong vòng dưới 3 giây mà không gặp lỗi hết thời gian chờ của nền tảng.
- **SC-002**: Người dùng nhận được phản hồi AI từ `/ask` hoặc `@mention` giữ đúng ngữ cảnh hội thoại trong tối đa 15 tin nhắn gần nhất và không ghi nhận tin nhắn thứ 16 trở về trước trong ngữ cảnh.
- **SC-003**: 100% lịch hẹn `/remind` và công việc `/todo` còn tồn tại nguyên vẹn sau khi bot khởi động lại; các lịch hẹn đến hạn được thông báo trong phạm vi 1 phút kể từ mốc giờ đã đặt.
- **SC-004**: Bot tự động rời kênh thoại trong khoảng 3 phút (±10 giây) sau khi kênh không còn người nghe hoặc hàng chờ nhạc kết thúc.
- **SC-005**: Khi phát hiện tin nhắn chứa từ cấm, tin nhắn vi phạm bị xóa và cảnh báo được gửi ngay trong vòng 3 giây; hệ thống XP không cộng điểm quá 1 lần trong mỗi chu kỳ 60 giây cho cùng một thành viên.
- **SC-006**: Hệ thống vận hành ổn định cho cộng đồng ~20 thành viên với cả 4 module hoạt động đồng thời mà không gây rò rỉ bộ nhớ tăng dần theo thời gian (ngữ cảnh AI mỗi kênh luôn bị chặn trên ở mức 15 tin nhắn).

## Assumptions

- Bot phục vụ một máy chủ Discord nội bộ quy mô ~20 thành viên, hoạt động theo múi giờ địa phương của máy chủ (mặc định UTC+7 đối với định dạng giờ trong `/remind` nếu người dùng không ghi rõ).
- `/remind [time] [message]` hỗ trợ các định dạng thời gian phổ biến và trực quan (như thời lượng tương đối `10m`, `2h`, `1d` hoặc mốc giờ `HH:mm` / `DD/MM HH:mm` trong ngày/tương lai gần).
- `/summarize [count]` dùng giá trị mặc định hợp lý (ví dụ 50 tin nhắn) nếu người dùng bỏ trống tham số tùy chọn, hoặc bắt buộc nằm trong đoạn 20–100 khi người dùng nhập tường minh.
- Kênh chào mừng, vai trò mặc định khi thành viên mới gia nhập và danh sách từ cấm có thể được cấu hình qua thiết lập máy chủ hoặc biến cấu hình/quản trị nội bộ mà không cần sửa mã nguồn khi thay đổi.
- Lệnh `/clear [amount]` chỉ cho phép thành viên có quyền quản lý tin nhắn sử dụng và giới hạn `amount` trong khoảng 1–100 tin nhắn mỗi lần gọi theo quy tắc xóa hàng loạt của nền tảng Discord.
- Hệ thống XP mặc định cộng một lượng điểm cố định (hoặc ngẫu nhiên trong khoảng nhỏ cố định) cho mỗi tin nhắn hợp lệ ngoài thời gian cooldown 60 giây; bảng xếp hạng hoặc lệnh xem điểm có thể mở rộng sau nếu cần nhưng dữ liệu XP luôn được lưu đủ từ ngày đầu.
