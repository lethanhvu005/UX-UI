# Tài khoản và tin nhắn GreenSteps 1.5

## Chạy để hai tài khoản nhắn tin với nhau

Mở terminal ở thư mục có `package.json`, giữ file `.env.local` đang dùng rồi chạy:

```bash
npm ci
npm start -- --clear
```

Lệnh này chạy cả Expo và API ở cổng 8787. Tin nhắn và tài khoản không cần khóa AI; khóa trong `.env.local` chỉ phục vụ nhận diện và RecycleBot.

1. Hai điện thoại cùng Wi-Fi với máy tính, mở app từ cùng phiên Expo. Có thể dùng một điện thoại và một trình duyệt, hoặc hai trình duyệt độc lập.
2. Mỗi người đăng ký một email riêng và lưu mã khôi phục. Không có email xác minh/khôi phục tự động trong bản này.
3. Đăng nhập, mở **Cá nhân → Bạn bè**. Tìm bằng tên hoặc email đầy đủ rồi chọn người nhận.
4. Gửi lời chào. Người nhận mở Bạn bè sẽ thấy cuộc trò chuyện và số tin chưa đọc. Khi đang mở hội thoại, tin mới được kiểm tra khoảng 2 giây/lượt; danh sách hội thoại khoảng 3 giây/lượt.

**Cả hai phải dùng cùng máy chủ.** Mỗi máy tính chạy API với một cơ sở dữ liệu riêng sẽ tạo hai tập tài khoản khác nhau. Khi cổng Metro 8081 bận, có thể chọn 8082; việc đó không đổi cổng API 8787. Nếu chính cổng 8787 bận, dừng terminal API cũ trước khi chạy lại.

Nếu các điện thoại ở khác mạng, cần triển khai một gateway HTTPS dùng chung và cấu hình ở các bản app:

```dotenv
EXPO_PUBLIC_API_URL=https://dia-chi-api-cua-ban
```

Đây là vị trí cấu hình, không phải địa chỉ dịch vụ đã triển khai. Đổi biến `EXPO_PUBLIC_` cần khởi động lại Expo/xuất lại bundle. Metro tunnel chỉ chuyển tiếp app, không chuyển tiếp API tin nhắn. Với web ở tên miền riêng, máy chủ cần `API_ALLOWED_ORIGINS` chứa đúng origin của trang web.

## Nếu đăng ký/đăng nhập email không được

1. Trên màn **Đăng ký/Đăng nhập**, nhấn **Kiểm tra kết nối máy chủ**. Nếu báo chưa kết nối, đây là lỗi mạng/cấu hình API chứ không phải mật khẩu.
2. Mở máy tính chạy `npm start -- --clear` (Node.js 22.13+), giữ terminal này mở. Máy chủ tài khoản chạy ở cổng **8787**.
3. Trên **điện thoại** (cùng Wi-Fi) mở `http://<IP-máy-tính>:8787/api/health`. Phản hồi phải có `"ok":true` và `"socialConfigured":true`. Nếu điện thoại không truy cập được, kiểm tra firewall Windows, địa chỉ IP và chế độ mạng Wi-Fi. **Không dùng localhost trên điện thoại** để trỏ tới máy tính.
4. Nếu dùng `--tunnel`, Metro tunnel chỉ phục vụ app; API cần một URL HTTPS truy cập được từ điện thoại, đặt bằng `EXPO_PUBLIC_API_URL`. Với máy chủ HTTPS, cũng kiểm tra `API_ALLOWED_ORIGINS` nếu chạy trên web.
5. Khi mạng đã thông, nhập tên, email hợp lệ và mật khẩu **từ 8 ký tự, có chữ và số**. Mỗi email được đăng ký một lần trên cùng máy chủ. Nếu đã đăng ký, dùng **Đăng nhập** hoặc mã khôi phục, đừng đăng ký lại.
6. Khi thành công, **lưu mã khôi phục** xuất hiện trên app rồi mới chuyển sang đăng nhập. Nếu API đã lưu tài khoản nhưng thiết bị lưu hồ sơ thất bại, thử đăng nhập lại bằng tài khoản đó.

**Không cần GEMINI_API_KEY để đăng ký tài khoản.** Dữ liệu tài khoản và tin nhắn lưu trong `server/data/social.sqlite`; không xóa file này khi muốn giữ tài khoản đã tạo.

## Tài khoản đã có ở bản trước

Tài khoản cũ trên thiết bị được liên kết khi đăng nhập bằng mật khẩu đúng và máy chủ đang chạy. Hồ sơ đã lưu, điểm, lượt quét, mã PIN và lịch sử trên máy đó được giữ. Nếu email đã tồn tại trên máy chủ, phải xác thực bằng mật khẩu của tài khoản trên máy chủ; app không ghi đè mật khẩu chỉ vì trùng email.

Tài khoản đã liên kết cần máy chủ để đăng nhập lại. Tài khoản cũ chưa liên kết có thể tiếp tục dùng dữ liệu cục bộ khi không kết nối được, nhưng màn Bạn bè sẽ yêu cầu kết nối/đăng nhập lại để dùng tin nhắn thật.

Google Sign-In trên iOS/Android cần **development build hoặc bản cài native**, không chạy được trong Expo Go. Xem [hướng dẫn iOS](GOOGLE_DANG_NHAP_IOS.md) hoặc [hướng dẫn Android](GOOGLE_DANG_NHAP_ANDROID.md). Android cần tạo Android OAuth Client ID đúng package/SHA-1 và đặt `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` trong môi trường app và máy chủ trước khi build. Sau khi máy chủ xác minh Google thành công, app nhận phiên tin nhắn. Danh tính Google và tài khoản mật khẩu có email giống nhau vẫn là hai tài khoản riêng. Expo Go vẫn hỗ trợ đăng ký/đăng nhập bằng email và mật khẩu khi API đang kết nối được.

## Nội dung đã hỗ trợ

| Phần | Hành vi |
| --- | --- |
| Tìm bạn | Tài khoản thực sự đã đăng ký trên cùng máy chủ; tìm tên không dấu hoặc email đầy đủ. Danh sách trả về tên, avatar và ID, không trả email của người khác. |
| Tin nhắn | Văn bản, ảnh và ghi âm; thời gian, đang gửi/đã gửi/đã đọc, tin chưa đọc, tải tin cũ hơn. |
| Thử lại | Mỗi tin/tệp có mã gửi riêng. Thử lại cùng nội dung không tạo bản sao nếu máy chủ đã nhận lần trước. |
| Nháp | Nháp và các tin chưa gửi xong lưu theo tài khoản, máy chủ và người nhận trên thiết bị. Khi mở lại, tin dang dở có nút thử lại. |
| Ảnh | Ảnh được xử lý thành JPEG, giới hạn tối đa 3 MiB; người nhận tải tệp bằng phiên đăng nhập của mình. |
| Ghi âm | Tối đa 120 giây và 6 MiB; cần quyền micro. Có nghe lại và gửi. |
| Bàn phím | Header, danh sách và ô nhập nằm cùng khung tránh bàn phím; có bù vùng an toàn, ô nhiều dòng có giới hạn chiều cao. |
| Đổi tài khoản | Dừng yêu cầu/poll của phiên cũ; hộp thư và cache gắn với tài khoản/máy chủ hiện tại. |
| Hội thoại cũ | Có lối mở riêng **Hội thoại cũ trên thiết bị**; dữ liệu minh họa không tự gửi đến người thật. |

Trạng thái **Đã đọc** chỉ có sau khi thiết bị người nhận mở hội thoại và báo đã xem; không suy đoán từ thời gian gửi. App không hiển thị trạng thái “đang online” giả cho bạn bè.

Tên và avatar có sẵn/liên kết HTTPS dùng được trong danh sách bạn bè. Avatar cá nhân chọn từ ảnh trên điện thoại vẫn được giữ trong hồ sơ thiết bị; bản này chưa tải avatar đó lên máy chủ. Ảnh **gửi trong hội thoại** được tải lên và gửi tới người nhận như bình thường.

## Dữ liệu được lưu ở đâu?

| Dữ liệu | Nơi lưu |
| --- | --- |
| Danh tính tài khoản, mật khẩu/mã khôi phục đã băm | SQLite phía máy chủ |
| Phiên máy chủ | Chỉ lưu mã băm token, có thời hạn và thu hồi khi đăng xuất/đổi mật khẩu |
| Hội thoại mới, trạng thái đọc, ảnh/ghi âm đã gửi | SQLite phía máy chủ |
| Token của thiết bị | SecureStore trên iOS/Android; bộ nhớ theo origin của trang web |
| Điểm, lượt quét, kế hoạch, bài viết cộng đồng | Hồ sơ cục bộ trên từng thiết bị như các bản trước |
| Nháp và cache hội thoại | Hồ sơ cục bộ, tách theo máy chủ và tài khoản |

Đường dẫn mặc định là **`server/data/social.sqlite`**. Có thể đổi bằng biến phía máy chủ:

```dotenv
SOCIAL_DB_PATH=/duong-dan-luu-du-lieu/greensteps-social.sqlite
```

Thư mục dữ liệu và các file SQLite đã được loại khỏi Git. Khi lấy bản code mới, giữ `.env.local` và `server/data`; xóa cơ sở dữ liệu đồng nghĩa xóa tài khoản/tin nhắn của máy chủ đó. Để sao lưu đơn giản, dừng API rồi sao chép toàn bộ thư mục `server/data` (hoặc thư mục đường dẫn riêng đã cấu hình). Máy chủ không tự chuyển sang bộ nhớ tạm nếu không mở được file dữ liệu.

## Phạm vi hiện tại

Tin nhắn được cập nhật khi ứng dụng ở phía trước; chưa có thông báo đẩy khi app đã đóng, cuộc gọi thoại/video trực tiếp, nhóm chat hoặc đồng bộ toàn bộ hồ sơ/điểm qua các thiết bị. Tệp chat có giới hạn tổng 100 MiB/tài khoản. Tệp tải lên nhưng chưa gắn vào tin nhắn được dọn sau 24 giờ khi máy chủ khởi động hoặc có lượt tải tệp mới.

API tin nhắn kiểm tra phiên và người tham gia trước khi trả hội thoại/tệp. Giao thức hiện tại là HTTPS khi triển khai ngoài LAN; nội dung không được mã hóa đầu cuối. Bản mã nguồn này chưa đi kèm dịch vụ Internet đã triển khai.

## Lưu ý phân loại trên màn quét

Sau **Tên vật** và **Loại rác**, mục **Lưu ý phân loại** nhắc cách tách và chuẩn bị vật liệu. Ví dụ giấy cần tránh rác ướt, chai/lọ thủy tinh không trộn với gốm sứ/bóng đèn, pin cần gom riêng. Nếu sửa loại vật liệu, lưu ý cập nhật theo loại đã chọn, không giữ cảnh báo dành cho kết quả cũ. Quy định nơi thu gom có thể khác nhau; app nhắc kiểm tra nhãn tiếp nhận.

Nguồn tham khảo cho nội dung và kỹ thuật:

- [EPA — Common recyclables](https://www.epa.gov/recycle/how-do-i-recycle-common-recyclables)
- [EPA — Lithium-ion batteries](https://www.epa.gov/recycle/used-lithium-ion-batteries)
- [EPA — Composting at home](https://www.epa.gov/recycle/composting-home)
- [Expo — Keyboard handling](https://docs.expo.dev/guides/keyboard-handling/)
- [Expo — SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- [Node.js — SQLite](https://nodejs.org/download/release/v22.13.0/docs/api/sqlite.html)
