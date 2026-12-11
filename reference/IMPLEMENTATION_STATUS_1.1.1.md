# Trạng thái bàn giao GreenSteps 1.1.1 — 11/12/2026

## Bản vá 1.1.1 theo lỗi người dùng gửi

Ảnh terminal cho thấy `Clipboard`, `PushNotificationIOS` và lỗi thiếu native module trước khi app khởi động. Nguyên nhân tìm được trong mã nguồn: namespace import và wildcard re-export React Native trong `src/primitives.jsx` làm các getter native không cần dùng bị đọc lúc Metro/Fast Refresh đăng ký module. Đã thay bằng import/export có tên cụ thể, giữ các component theo theme. Không thêm module Clipboard/PushNotificationIOS vào app.

Kiểm tra cài đặt sạch từ ZIP 1.1 bằng `npm ci` thành công; dependency khớp Expo SDK 58. Điều này loại trừ lỗi thiếu package trong gói đã giao. Bản vá có bài kiểm tra hồi quy nhắm vào việc nạp module trong chế độ phát triển; chưa thay thế kiểm tra trực tiếp trên Expo Go của người dùng.

## Phạm vi

Sửa trực tiếp dự án từ UX-UI-main.zip; giữ React Native / Expo SDK 58, tài nguyên ảnh và cấu trúc luồng có sẵn. Không tuyên bố đã hoàn thành 100% mọi frame Figma.

Figma đã mở được trang “UX/UI – Figma” nhưng canvas báo WebGL không khả dụng trong môi trường xem. Vì vậy chưa có đối chiếu từng pixel, số frame hoặc prototype toàn file. Các route mới hỗ trợ luồng còn thiếu được thiết kế phù hợp giao diện hiện có; chưa chứng minh là frame tương ứng của Figma.

## Từ 39 đến 49 route

Bổ sung: forgotPassword, changePassword, loginHistory, passcodeSettings, activities, savedArticles, myGifts, gameXO, gameDuck, gameSchedule. Các biến thể khác nằm trong màn hình/modal tương ứng; route không phải số frame Figma.

## Thay đổi chính

1. Thống nhất web và điện thoại cùng App.jsx; web nhỏ cũ chuyển vào reference/legacy-web.
2. Tài khoản cục bộ có validation, mật khẩu băm, recovery code, phiên nhớ đăng nhập, lịch sử, PIN. Dữ liệu tách theo tài khoản. Mã khôi phục chỉ được thay sau khi ghi dữ liệu thành công.
3. Chặn callback cũ ghi vào hồ sơ khác sau khi đổi phiên; hàng đợi ghi SQLite tuần tự, lỗi đọc không tự ghi đè dữ liệu.
4. Camera, chọn ảnh, avatar, ghi âm, phát âm thanh và vị trí dùng API thiết bị thật; có luồng từ chối quyền và lỗi. Nhận diện AI chưa có, người dùng tự chọn vật liệu.
5. Điểm danh theo lịch địa phương, chuỗi ngày, phần thưởng idempotent, đổi quà không âm điểm, lịch sử lọc đúng tuần/tháng; quà minh họa lưu vào Quà của tôi.
6. Thống kê từ lượt phân loại thật đã lưu; khối lượng chỉ tính khi người dùng nhập. Mục tiêu tuần chỉnh được.
7. Bản đồ có điểm riêng, ghi chú, tìm không dấu, điểm dừng, lưu yêu thích và chuyển Google Maps; giữ nền thiết kế nhưng bỏ thông số GPS/ETA/đánh giá giả.
8. Hoạt động có danh sách/tìm/quan tâm/kế hoạch. Tin tức và sổ tay có bookmark, chia sẻ, invalid/empty states.
9. Cộng đồng có chỉnh sửa/xóa bài/bình luận, privacy, ảnh, cảm xúc, check-in; hội thoại theo từng người nhận và chống lặp bài chia sẻ.
10. RecycleBot có tra cứu ngoại tuyến, giọng đọc thật, lưu lịch sử; bỏ ghi âm/phản hồi giả.
11. Hoàn thiện 3 trò chơi cục bộ và lịch chơi; thêm nhóm nguy hại trong trò phân loại. Điểm trò chơi giới hạn theo ngày.
12. Theme tối qua primitives dùng chung, thông báo đọc/chưa đọc/xóa/hoàn tác, avatar đồng bộ, cải thiện trạng thái loading/disabled, ảnh fallback và lỗi màn hình.
13. Sửa lỗi thực tế: nút điểm danh bị view chặn, Switch trong cài đặt bị bọc bởi nút disabled, vùng chọn thùng trò chơi bị nút vật phẩm bên trong chiếm thao tác, tiêu đề trang chủ chồng ảnh.

## Kiểm tra đã thực hiện

- Parser Babel: toàn bộ source đang hoạt động.
- Kiểm tra route đích literal: không có tên route thiếu trong App.jsx.
- SQLite thật qua node:sqlite: Unicode, seed, đóng/mở lại, migration v1/v2→v3, khóa ngoại, trạng thái xã hội, giữ dữ liệu.
- Logic điểm: nhận lặp, điểm danh qua tháng/năm, bỏ ngày/reset streak, chu kỳ 7 ngày, đổi quà/âm điểm, tuần/tháng không đếm sai, cân nặng và lượt quét trùng, migration hồ sơ.
- Tài khoản: PBKDF2 đối chiếu độc lập với node:crypto, salt riêng, mật khẩu sai/đúng, xoay mã khôi phục, PIN bật/tắt/xác minh, public account không trả hash.
- Trò chơi: 521 nhánh kết thúc XO người đấu với máy, máy không thua; ngày giờ lịch chơi, trùng kết quả; tra cứu tiếng Việt có/không dấu và ngoài phạm vi bot.
- Trình duyệt Chromium khung điện thoại: thao tác qua UI thật, ghi nhận lỗi JS; xem các ảnh chụp giao diện. Các lần kiểm tra chỉ dùng máy chủ local và dữ liệu thử.
- Expo: kiểm tra tương thích dependency và xuất bundle Android/iOS Hermes, web.

### Các luồng đã bấm thử trên trình duyệt

Khung kiểm tra 390 × 844 px, dữ liệu thử độc lập. Các lượt chạy dưới đây không ghi nhận lỗi JavaScript chưa xử lý:

| Nhóm | Luồng đã kiểm tra |
|---|---|
| Tài khoản và hồ sơ | Validation; từ chối mật khẩu sai; đăng ký/đăng nhập; sửa hồ sơ và chọn avatar bằng file thật; đổi giao diện tối; lịch sử đăng nhập; giữ phiên và dữ liệu sau tải lại; tách tên/theme giữa hai tài khoản; đổi mật khẩu; bật PIN rồi tải lại, từ chối PIN sai và mở bằng PIN đúng; khôi phục mật khẩu xoay mã và xóa PIN đã quên |
| Tin nhắn | Gửi chữ; chọn ảnh và xem ảnh; ghi, lưu, phát/tạm dừng âm thanh với micro giả lập Chromium; chữ/ảnh/ghi âm còn sau tải lại. Đây là kiểm tra tích hợp đường web, chưa phải micro điện thoại thật |
| Thông báo | Vuốt/xóa, hoàn tác, đánh dấu và lọc chưa đọc |
| Phân loại | Chọn Pin, nhập 0,25 kg, lưu và nhận 5 điểm; mở lại kết quả không nhận thêm; kiểm tra thống kê theo dữ liệu đã lưu |
| Bản đồ | Kiểm tra trường bắt buộc, thêm địa điểm cá nhân, lưu địa điểm, tìm không dấu, lọc đã lưu, thêm điểm dừng và giới hạn phương tiện công cộng |
| Hoạt động/tin tức/sổ tay | Tìm kiếm, lên kế hoạch và lọc kế hoạch; lưu bài và tìm trong bài đã lưu; nhóm nguy hại, chi tiết Pin, lưu hướng dẫn, lọc đã lưu và trạng thái không có kết quả |
| Cộng đồng và bot | Tạo bài riêng tư kèm ảnh, chặn chia sẻ bài riêng tư; thêm/sửa/xóa bình luận; sửa và lọc bài đã lưu; hỏi sổ tay và lưu hội thoại; bài/hội thoại còn sau tải lại |
| Trò chơi | Hoàn thành đủ 8 vật phẩm, kiểm tra giới hạn thưởng khi chơi lại; thắng XO cùng thiết bị và Đua vịt; mỗi trò nhận 3 điểm; từ chối ngày sai, lưu lịch, từ chối lịch trùng, xóa lịch; lịch còn sau tải lại |
| Điểm và quà | Điểm danh nhận 2 điểm ngày đầu; đổi quà giá 80 điểm; lưu phiếu vào Quà của tôi; xem lại phiếu |

Các lỗi phát hiện khi bấm thử đã được sửa trước khi bàn giao: view che nút điểm danh, Switch không nhận thao tác, vùng bấm thùng phân loại, lặp màn cộng đồng sau lưu bài và tiêu đề trang chủ chồng ảnh. Đã rà soát ảnh chụp trang chủ, chế độ tối, trò chơi và form lịch chơi.

## Chưa thể nghiệm thu trong môi trường này

- Pixel parity, toàn bộ frame, transition/prototype với file Figma hiện tại.
- Hiển thị/gesture, camera, flash, micro, thư viện ảnh native, GPS, thông báo nền, dialer trên iPhone/Android thật.
- Backend tài khoản/Google OAuth, đồng bộ nhiều thiết bị, nhắn tin nhiều người, WebRTC, nhận diện ảnh AI, directory điểm thu gom đã kiểm chứng, fulfillment quà.

Những phần này được ghi rõ trong README và giao diện khi ảnh hưởng đến thao tác. Không có email đã gửi, cuộc gọi đã kết nối, quà đã giao hoặc kết quả AI giả.
