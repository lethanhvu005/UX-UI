# Đăng nhập Google trên Android — GreenSteps

> **Google Sign-In không chạy trong Expo Go.** Cần cài **development build** hoặc APK đã tích hợp native Google Sign-In. Màn đăng nhập email vẫn có thể hoạt động trong Expo Go nếu kết nối được API.

## 1. Tạo OAuth Android trong Google Cloud

1. Mở [Google Cloud Console > APIs & Services > Credentials](https://console.cloud.google.com/apis/credentials).
2. Chọn **OAuth client ID > Android** trong **cùng Google Cloud project** với Web Client ID và iOS Client ID đã có.
3. Package name của app: `com.greenlife.coursework` (xem `app.json`).
4. Nhập **SHA-1** của chứng chỉ ký bản cài bạn định kiểm thử. Với EAS Build, lấy fingerprint từ `eas credentials --platform android` hoặc mục Android credentials trong Expo dashboard; với app Play Store, thêm SHA-1 Play App Signing tương ứng. Chữ ký debug, EAS và Play Store có thể khác nhau.
5. Sao chép Android OAuth Client ID vừa tạo (dạng `NUMBER-STRING.apps.googleusercontent.com`). Đây là **Client ID công khai**, không phải client secret.

**Quan trọng:** `GoogleSignin.configure` trên Android vẫn sử dụng **Web Client ID** để yêu cầu ID token. Android OAuth Client ID chỉ định danh package + SHA-1 và được máy chủ dùng để allowlist người phát hành token (`azp`).

## 2. Cấu hình dự án và máy chủ

Trong thư mục dự án tạo/sửa `.env.local`:

```dotenv
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<Android OAuth Client ID vừa tạo>
```

Giữ nguyên cấu hình `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` và `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` đang có (nếu đã điền). Tất cả client ID phải thuộc cùng Google Cloud project.

Gateway đọc `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` hoặc `GOOGLE_ANDROID_CLIENT_ID` để kiểm tra `azp`. Nếu app dùng máy chủ HTTPS **khác máy tính chạy Expo**, phải đặt Android ID trên **cả bản build app và máy chủ**, rồi restart/redeploy máy chủ. Không đưa `GEMINI_API_KEY` vào biến `EXPO_PUBLIC_*`.

**Với EAS Build trên đám mây**, `.env.local` không nhất thiết được tải lên từ Git. Hãy khai báo Client ID công khai này trong môi trường EAS development (ví dụ bằng `eas env:create` hoặc Expo dashboard) và chọn đúng môi trường khi build. Nếu client ID chỉ có trên máy bạn mà không có trong bundle Android được build, ứng dụng sẽ tiếp tục báo thiếu cấu hình.

## 3. Cài development build Android

```powershell
npm ci
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```

Cài APK/development build trên điện thoại Android từ kết quả EAS. **Không mở bằng Expo Go**.

Để kết nối máy chủ đang chạy trên máy tính trong cùng Wi-Fi:

```powershell
npm run start:dev-client
```

Bản build `development` đã bật `GREENSTEPS_LOCAL_API=1` để thử HTTP nội bộ. Nếu app kết nối qua Internet, sử dụng gateway HTTPS và cấu hình `EXPO_PUBLIC_API_URL` khi build/chạy; đừng dùng `localhost` làm hostname của máy tính từ điện thoại. Khi thay đổi native plugin hoặc signing config, cần tạo bản cài mới chứ `--clear` không đủ.

## 4. Kiểm tra

- Mở **Đăng nhập** trong **bản GreenSteps Android đã cài** và nhấn **Đăng nhập với Google**.
- Google cần hiện giao diện chọn tài khoản. Sau khi chọn, app gửi ID token đến `POST /api/auth/google` trên gateway; chỉ phiên đã được gateway xác minh mới được tạo hồ sơ.
- Nếu báo **Android chưa có OAuth Client ID**, kiểm tra biến cấu hình, build mới và đảm bảo Client ID cùng project.
- Nếu báo `DEVELOPER_ERROR`, thường là **package name / SHA-1** không khớp chứng chỉ ký hiện tại. Thêm SHA-1 đúng vào Android OAuth trong Google Cloud.
- Nếu Google thành công nhưng app không đăng nhập được, kiểm tra địa chỉ API, mạng và `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` hoặc `GOOGLE_ANDROID_CLIENT_ID` trên gateway.
- Đăng ký email cũng đòi hỏi gateway đang chạy. Bấm **Kiểm tra kết nối máy chủ** ngay trên màn hình đăng ký để nhận chẩn đoán sơ bộ.

Tham khảo: https://react-native-google-signin.github.io/docs/setting-up/expo và https://react-native-google-signin.github.io/docs/setting-up/get-config-file.

**Trạng thái:** mã đã mở hỗ trợ Android native có allowlist OAuth, nhưng chưa thể xác nhận đăng nhập hoạt động trên máy bạn cho đến khi Android OAuth Client ID + SHA-1 được cấu hình và development build được cài thật.
