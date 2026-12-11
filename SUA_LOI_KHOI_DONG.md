# Sửa lỗi khởi động Expo Go — GreenSteps 1.1.1

## Lỗi đã nhận

Ảnh terminal người dùng gửi có cảnh báo `Clipboard`, `PushNotificationIOS`, sau đó dừng với `runtime not ready` và `Your JavaScript code tried to access a native module that doesn't exist`.

Lỗi nằm trong file `src/primitives.jsx` của bản 1.1. File này import/export toàn bộ `react-native`. React Native có các getter nạp module native khi được đọc; Metro/Fast Refresh có thể đọc cả các export không được app dùng. Vì thế một module native không có trên nền tảng hiện tại có thể làm app dừng trước khi màn hình đầu tiên xuất hiện.

Bản 1.1.1 thay import/export toàn bộ bằng danh sách API cụ thể. Giữ nguyên các thành phần theo theme, chế độ tối và chức năng ứng dụng. Không cài thêm Clipboard/PushNotificationIOS để chữa triệu chứng.

## Cách cập nhật nhanh nếu đã cài bản 1.1

1. Trong terminal đang chạy app, bấm **Ctrl+C** để dừng Metro.
2. Lấy file `primitives.jsx` của bản vá và chép đè đúng file **`GreenSteps/src/primitives.jsx`** trong thư mục bạn đang chạy.
3. Tại thư mục có `package.json`, chạy:

```bash
npm start -- --clear
```

4. Đóng màn hình app lỗi trong Expo Go, rồi mở lại bằng QR mới.

Chỉ thay file này là đủ để áp dụng sửa lỗi import. Nếu `npm ci` trước đó đã thành công, không cần chạy lại nó cho bản vá một file; dependency của 1.1.1 không đổi.

## Nếu dùng ZIP đầy đủ 1.1.1

Giải nén ZIP mới, mở đúng thư mục `GreenSteps` có `package.json`, rồi chạy lần lượt:

```bash
npm ci
npm start -- --clear
```

Khuyến nghị Node.js 22 LTS từ 22.13 hoặc Node.js 24 LTS từ 24.3. Expo Go cần tương thích Expo SDK 58 của dự án.

## Phạm vi kiểm chứng

- Cài sạch ZIP đã giao bằng `npm ci` thành công; lockfile dùng registry npm công khai.
- Phiên bản các thư viện native khớp danh sách Expo SDK 58 cài trong dự án.
- Bài kiểm tra hồi quy dùng cơ chế import và Fast Refresh của bộ công cụ đang cài, với getter native mô phỏng bị thiếu, để kiểm tra đúng kiểu lỗi trước khi app mount.
- Kiểm tra đủ các import từ `primitives` để không làm thiếu component sau khi bỏ wildcard export.
- Chạy lại bộ kiểm tra dự án và xuất bundle phát triển Android/iOS/web.

Các kiểm tra trên không phải thao tác trên điện thoại thật. Nếu sau khi thay đúng file và xóa cache vẫn có lỗi, cần ảnh lỗi mới đầy đủ hoặc call stack trên Expo Go để xác định module tiếp theo, không suy đoán rằng mọi thông báo native đều cùng nguyên nhân.

## Nguồn kỹ thuật

- Mã React Native, Metro runtime và React Refresh đang cài trong dự án.
- Báo cáo cùng chuỗi lỗi trong kho Expo: https://github.com/expo/expo/issues/39544
- Giới hạn native module trong Expo Go: https://docs.expo.dev/develop/development-builds/faq/
