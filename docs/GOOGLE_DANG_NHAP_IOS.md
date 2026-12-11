# Đăng nhập Google trên iPhone

**Google Sign-In cần bản cài GreenSteps dành cho iOS có native module.** `npm start` vẫn mở Expo Go để dùng bản đồ, trò chơi và tài khoản email; nút Google trong Expo Go sẽ giải thích yêu cầu bản cài riêng. Android và web hiện chưa được cấu hình đăng nhập Google. Đây là giới hạn của bản triển khai hiện tại; xem [hướng dẫn Google authentication của Expo](https://docs.expo.dev/guides/google-authentication/) về yêu cầu development build.

## 1. Cấu hình đã có trong mã nguồn

| Thành phần | Cấu hình hiện tại |
| --- | --- |
| Hai OAuth client | [src/config/google.json](../src/config/google.json): `iosClientId` và `webClientId`, cùng tiền tố dự án `444614452287` |
| Bundle ID iOS | `com.greenlife.coursework` |
| Thư viện trên app | `@react-native-google-signin/google-signin` **17.0.0**, chỉ tải sau khi kiểm tra đang chạy bản cài iOS phù hợp |
| Cấu hình native | [app.config.js](../app.config.js) đặt `GIDClientID`, `GIDServerClientID` và Google URL scheme theo iOS client ID đảo thứ tự các phần ngăn bằng dấu chấm |
| Máy chủ xác minh | [server/google.mjs](../server/google.mjs), dùng `google-auth-library` **11.4.0** |

Trong Google Cloud của bạn, kiểm tra OAuth client loại **iOS** có đúng Bundle ID trên; client loại **Web application** là client dùng cho máy chủ. Cách đặt iOS client và server client này theo [tài liệu Google dành cho iOS](https://developers.google.com/identity/sign-in/ios/start-integrating). Các client ID là cấu hình nhận diện ứng dụng; đăng nhập này không cần khóa Gemini hay OAuth client secret trong app.

Nếu thay client, cập nhật file cấu hình chung hoặc các biến `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` và `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Gateway cũng phải dùng đúng hai giá trị tương ứng; biến `GOOGLE_IOS_CLIENT_ID` / `GOOGLE_WEB_CLIENT_ID` trên máy chủ có quyền ưu tiên. Sau khi đổi client ID, Bundle ID hoặc URL scheme, cần tạo và cài lại bản native.

## 2. Tạo bản cài iPhone từ Windows

Mở PowerShell tại thư mục chứa `package.json`. Cần Node.js phù hợp với [README](../README.md), tài khoản Expo và quyền sử dụng Apple Developer Program để ký bản cài lên iPhone. EAS thực hiện bước build trên máy chủ; các bước Apple ID, chứng chỉ và xác thực hai lớp được thực hiện trong terminal/trang đăng nhập của bạn. Không gửi mật khẩu hoặc mã xác thực vào chat.

Chạy lần lượt:

```powershell
npm ci
npx eas-cli@latest login
npx eas-cli@latest init
```

Ở bước `init`, chọn tài khoản sở hữu dự án phù hợp và tạo hoặc liên kết dự án Expo của bạn. Nếu CLI báo không thể tự ghi cấu hình vì dự án dùng `app.config.js`, lấy **project ID thật do EAS in ra** và ghép vào `expo.extra.eas.projectId` trong `app.json`:

```json
{
  "expo": {
    "extra": {
      "eas": {
        "projectId": "THAY_BANG_PROJECT_ID_DO_EAS_IN_RA"
      }
    }
  }
}
```

Đây là đoạn minh họa vị trí cần bổ sung, không thay toàn bộ `app.json`. Giữ các trường hiện có và bổ sung `expo.owner` nếu CLI yêu cầu, bằng đúng tên tài khoản/tổ chức đã chọn. `app.config.js` hiện giữ lại `config.extra`, nên đọc được ID đã thêm. Tham khảo [liên kết dự án EAS](https://docs.expo.dev/tutorial/eas/configure-development-build/) và [cách Expo đọc cấu hình động](https://docs.expo.dev/workflow/configuration/).

Đăng ký chiếc iPhone sẽ dùng thử, rồi build:

```powershell
npx eas-cli@latest device:create
npx eas-cli@latest build --platform ios --profile development
```

Làm theo hướng dẫn của EAS để đăng ký thiết bị, chọn Apple team và cấp chứng chỉ/provisioning profile. Khi build xong, mở liên kết hoặc quét QR cài đặt từ kết quả build trên chính iPhone đã đăng ký. Với iOS 16 trở lên, bật **Settings → Privacy & Security → Developer Mode** khi được yêu cầu. Các bước này được mô tả trong [hướng dẫn build cho iPhone thật](https://docs.expo.dev/tutorial/eas/ios-development-build-for-devices/) và [Developer Mode](https://docs.expo.dev/guides/ios-developer-mode/).

## 3. Chạy app và thử đăng nhập

Sau khi đã cài bản development, để iPhone và máy tính cùng mạng Wi-Fi, chạy:

```powershell
npm run start:dev-client -- --clear
```

Mở QR/liên kết bằng **bản GreenSteps vừa cài**, rồi chọn đăng nhập Google. Cho phép quyền truy cập mạng nội bộ khi iOS hỏi. Khi chưa đặt `EXPO_PUBLIC_API_URL`, script sẽ chạy gateway trên máy tính, mặc định cổng **8787**, và app suy ra địa chỉ máy tính từ Metro. Windows Firewall cần cho phép Node.js trên mạng Wi-Fi đang dùng.

Nếu Metro báo cổng **8081** đã bận và đề nghị **8082**, có thể chọn `Y`. Đây là cổng phục vụ app; cổng API **8787** vẫn riêng biệt. Nếu API 8787 đang bận, dừng terminal GreenSteps cũ trước khi chạy lại.

Nếu đã đặt `EXPO_PUBLIC_API_URL`, app dùng máy chủ đó và script không khởi động gateway cục bộ. Giá trị phải là URL gốc của gateway, không thêm `/api/auth/google`. Metro tunnel chỉ chuyển tiếp Metro, không tự đưa API 8787 ra Internet; để đăng nhập qua mạng khác, dùng gateway HTTPS mà iPhone truy cập được.

## 4. Chọn đúng profile và máy chủ API

Các profile đã có trong [eas.json](../eas.json):

| Profile | Mục đích | API |
| --- | --- | --- |
| `development` | Bản development cho iPhone đã đăng ký, dùng với Metro | Có `GREENSTEPS_LOCAL_API=1` để thử gateway HTTP nội bộ |
| `ios-simulator` | Bản cho iOS Simulator trên macOS, kế thừa development | Có cấu hình thử API nội bộ; không phải bản cài cho iPhone thật |
| `preview` | Bản cài nội bộ có sẵn JavaScript | Cần `EXPO_PUBLIC_API_URL` trỏ tới gateway HTTPS |
| `production` | Bản build phát hành, tự tăng build number | Cần `EXPO_PUBLIC_API_URL` trỏ tới gateway HTTPS |

`GREENSTEPS_LOCAL_API=1` chỉ dành cho môi trường phát triển: nó bật ngoại lệ HTTP trong cấu hình native. Không đặt biến này cho preview/production. Trước khi build các profile đó, cấu hình `EXPO_PUBLIC_API_URL` bằng URL HTTPS thật trong `env` của profile tương ứng ở `eas.json`, hoặc trong Expo Environment Variables và chọn `environment` tương ứng trong profile. `.env.local` trên máy tính không tự trở thành cấu hình của máy build cloud nếu bị loại khỏi gói tải lên. Xem [biến môi trường EAS](https://docs.expo.dev/eas/environment-variables/) và [cấu hình profile](https://docs.expo.dev/build/eas-json/).

Gateway được triển khai riêng và phải phục vụ `POST /api/auth/google`. Không đặt `GEMINI_API_KEY` hoặc khóa bí mật vào biến `EXPO_PUBLIC_*`; các biến có tiền tố này được đưa vào mã app. Khóa Gemini chỉ phục vụ bot trên máy chủ, không phải điều kiện xác minh đăng nhập Google. Xem [cách Expo đưa biến môi trường vào app](https://docs.expo.dev/guides/environment-variables/).

## 5. Dữ liệu sau đăng nhập

App nhận Google ID token, gửi tới `/api/auth/google`, rồi chỉ tạo hồ sơ sau khi gateway xác minh chữ ký, nguồn phát hành (`iss`), ứng dụng nhận token (`aud`) và thời hạn (`exp`). Gateway cũng kiểm tra email đã xác minh và các thông tin danh tính cần thiết. Cách xác minh này theo [hướng dẫn backend của Google](https://developers.google.com/identity/sign-in/web/backend-auth).

**Hồ sơ và tiến độ GreenSteps vẫn lưu trên thiết bị; chưa có đồng bộ tài khoản lên cloud.** Google `sub` được dùng để nhận diện hồ sơ Google. Tài khoản email/mật khẩu cục bộ là hồ sơ riêng, kể cả khi có cùng địa chỉ email; app không tự ghép hai hồ sơ. Gateway không tạo phiên đăng nhập cloud, và ID token không được lưu vào hồ sơ trên thiết bị.

## 6. Khi chưa đăng nhập được

| Hiện tượng | Cách xử lý |
| --- | --- |
| Thông báo Google cần bản cài iOS | Cài development build và chạy `start:dev-client`; Expo Go không có native module này |
| Đã cài nhưng vẫn báo thiếu Google | Tạo lại development build từ mã nguồn hiện tại; chỉ xóa cache Metro không bổ sung native module |
| Google mở nhưng không quay lại app | Kiểm tra iOS client, Bundle ID và URL scheme; build và cài lại sau khi sửa |
| Không kết nối được máy chủ xác thực | Kiểm tra gateway, cùng Wi-Fi, quyền mạng nội bộ, Firewall và API URL; không dùng `localhost` để chỉ máy tính từ iPhone |
| Máy chủ từ chối xác minh tài khoản | Kiểm tra web client ID trên app và gateway khớp nhau, iOS/web client cùng dự án; đăng nhập lại để nhận token mới |
| Google từ chối quyền truy cập | Xem thông báo Google và cấu hình đối tượng người dùng/màn hình đồng ý trong dự án Google Cloud do bạn quản lý |

**Trạng thái kiểm chứng:** mã nguồn và cấu hình đã được tích hợp; hướng dẫn này không khẳng định đã tạo IPA bằng EAS, đăng nhập Apple Developer hoặc kiểm thử OAuth hoàn chỉnh trên iPhone thật. Cần thực hiện các bước build/cài đặt và đăng nhập bằng thiết bị của bạn để xác nhận luồng thực tế.

Hướng dẫn chạy các phần khác của app: [README](../README.md).
