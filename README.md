# GreenSteps - Ứng dụng phân loại rác thải và quản lý điểm thu gom

Ứng dụng đa nền tảng **Android · iOS · Web**, phát triển bằng **React Native + Expo SDK 58**, sử dụng **Node.js API và SQLite**. GreenSteps hỗ trợ quét rác, tìm điểm thu gom, tham gia cộng đồng và kết nối bạn bè.

**Repo:** https://github.com/lethanhvu005/UX-UI · **Học phần:** Đa nền tảng · **Nhóm:** 28

## 1. Features - Chức năng hệ thống

### User Management

- Đăng ký/đăng nhập email, khôi phục tài khoản bằng mã, cập nhật hồ sơ và ảnh đại diện, đặt PIN khóa ứng dụng. Google Sign-In cần bản phát triển native phù hợp, không dùng được trong Expo Go.
- Quét rác bằng camera/thư viện; gateway AI trả về tên vật và nhóm rác; cho phép chỉnh nhóm thủ công trước khi xác nhận lưu và cộng điểm.
- Tìm kiếm điểm thu gom theo tên/địa chỉ/vật liệu, lọc, GPS, xem thông tin và chỉ đường. User chỉ xem, không được thêm điểm thu gom chung.
- Cộng đồng: đăng bài kèm ảnh, bình luận, thích, chỉnh sửa/xóa bài của chính mình; dữ liệu trên máy chủ chung.
- Bạn bè: tìm tài khoản, kết bạn, chat chữ/ảnh/ghi âm, hiển thị online, trạng thái đã đọc và số tin chưa đọc.
- Thống kê lịch sử quét và điểm, điểm danh/đổi quà, tin tức, sổ tay, hoạt động, thông báo, ba minigame và trợ lý RecycleBot.
- Nhóm có huấn luyện/đánh giá mô hình ML phân loại rác. Ứng dụng hiện **ưu tiên kết quả gateway AI**; không coi mô hình tự train đã thay thế luồng nhận diện.

### Admin Panel

- Dashboard: thống kê tài khoản, bài viết, nội dung và lượt nhận diện AI phía server.
- Quản lý tài khoản, khóa/mở khóa, cấp và thu hồi vai trò admin.
- Kiểm duyệt bài viết, bình luận.
- Thêm/sửa/xóa điểm thu gom chung; **chọn vị trí trên bản đồ** và quản lý xác minh.
- Quản lý tin tức, sổ tay, quà tặng và trạng thái công bố.

Các thao tác quản trị bắt buộc kiểm tra phiên và quyền trên server. Không có tài khoản Admin mặc định; xem [thiết lập Admin](docs/ADMIN.md).

## 2. Technology Stack

| Nhóm | Công nghệ |
|---|---|
| Frontend | React 19, React Native 0.88, Expo SDK 58, React Native Web |
| Thư viện thiết bị | Expo Camera, Image Picker, Location, Audio, Notifications, Secure Store, SQLite |
| UI | Expo Vector Icons, React Native SVG, Expo Linear Gradient |
| Backend | Node.js API tại `server/index.mjs` (không dùng Express) |
| Database | SQLite: `social.sqlite`, `community.sqlite`, `collection_points.sqlite`, `content.sqlite` |
| Dịch vụ khác | Gateway Gemini API; Google Sign-In native, OpenStreetMap và công cụ chỉ đường |

Dự án không sử dụng MongoDB, Express, Stripe, Mongoose hay Cloudinary trong mẫu tham khảo.

## 3. Testing Instructions - Chạy ứng dụng

**Yêu cầu:** Node.js 22.13 trở lên, Git, npm; Expo Go **tương thích SDK 58** cho Android/iOS. Điện thoại và máy tính cùng Wi-Fi nếu dùng API LAN.

```bash
git clone https://github.com/lethanhvu005/UX-UI.git
cd UX-UI
npm ci
# Sao chép .env.example thành .env.local
npm start -- --clear
```

- **Android:** mở Expo Go, quét **QR thật hiển thị tại terminal Expo** rồi truy cập ứng dụng.
- **iOS:** mở Camera iPhone quét QR hiện tại và chọn Expo Go. Tính năng native như Google Sign-In đòi development build; xem [hướng dẫn iOS](docs/GOOGLE_DANG_NHAP_IOS.md).
- **Web:** `npm run web`.
- **Kiểm thử:** `npm test`; **export bundle:** `npm run build:web`, `npm run build:mobile` (không tự tạo APK/IPA cài trực tiếp).

**Không chèn QR tĩnh từ dự án mẫu:** QR Expo phụ thuộc địa chỉ LAN và phiên đang chạy; hãy chụp QR thật khi quay demo. Metro mặc định 8081, có thể sang 8082 nếu trùng cổng. API mặc định **8787**.

## 4. Backend Setup và Environment Variables

Mọi lệnh chạy từ **thư mục gốc `UX-UI`** (không có thư mục `mobile`/`backend` riêng như dự án tham khảo).

- `npm start -- --clear`: chạy Expo + API cùng lúc.
- `npm run api`: chạy **riêng backend** bằng `node server/index.mjs`.
- `npm run web`: chạy frontend web và API chung.

Sao chép `.env.example` thành `.env.local`. Biến chính:

| Biến | Tác dụng |
|---|---|
| `API_PORT` | Cổng server, mặc định 8787 |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Khóa và model AI, chỉ đọc ở server |
| `EXPO_PUBLIC_API_URL` | Địa chỉ API dùng chung nếu chạy khác mạng/HTTPS |
| `SOCIAL_DB_PATH`, `COMMUNITY_DB_PATH` | Tùy chọn đường dẫn SQLite |
| `COLLECTION_POINTS_DB_PATH`, `CONTENT_DB_PATH` | Tùy chọn đường dẫn SQLite |
| `ADMIN_BOOTSTRAP_TOKEN` | Khóa bí mật từ 32 ký tự để tạo Admin đầu tiên (chỉ server) |
| `API_ALLOWED_ORIGINS` | Origin được phép cho web API |
| `REACT_NATIVE_PACKAGER_HOSTNAME` | Ép IP LAN nếu Expo chọn sai mạng |

Không commit `.env.local`, API keys, token, hay file SQLite người dùng thật. **Không dùng `EXPO_PUBLIC_` cho khóa bí mật**. Server tự khởi tạo SQLite khi chạy; xem [tài khoản/chat](docs/TAI_KHOAN_VA_TIN_NHAN.md), [Cộng đồng](docs/COMMUNITY_DATABASE.md), [điểm thu gom](docs/COLLECTION_POINTS_DATABASE.md).

### Cấu hình kết nối từ điện thoại

Trên Windows chạy `ipconfig` tìm IPv4 của máy chủ, sau đó mở trên điện thoại URL `http://<IP_MAY_CHU>:8787/api/health` để kiểm tra. Không dùng `localhost` trên điện thoại để trỏ về máy tính. Để các thiết bị ở nhiều mạng khác nhau dùng chung dữ liệu, triển khai **gateway HTTPS** và cấu hình `EXPO_PUBLIC_API_URL`; tunnel Expo không chuyển tiếp API 8787.

## 5. Postman API Documentation

Backend địa phương: `http://localhost:8787`. Trong Postman tạo Environment có biến `baseUrl` bằng URL này; gọi `{{baseUrl}}/api/health`.

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/api/health` | Kiểm tra server |
| GET | `/api/collection-points` | Xem điểm thu gom |
| GET | `/api/catalog` | Danh mục nội dung |
| GET/POST | `/api/social/posts` | Cộng đồng (quyền phù hợp) |
| GET | `/api/admin/dashboard` | Thống kê Admin |
| GET | `/api/admin/users?q=...` | Tìm người dùng Admin |
| POST | `/api/admin/points` | Thao tác điểm thu gom Admin |
| POST | `/api/admin/content` | Thao tác nội dung Admin |

Các API riêng tư dùng header `Authorization: Bearer <session_token>` hợp lệ. **Chưa có đường dẫn Postman Collection công khai được xác nhận**; xem tài liệu endpoint tại [docs/ADMIN.md](docs/ADMIN.md), [docs/COMMUNITY_DATABASE.md](docs/COMMUNITY_DATABASE.md).

## 6. User Manual - Hướng dẫn sử dụng

1. **Đăng nhập:** tạo tài khoản email, giữ mã khôi phục; cập nhật tên và avatar trong Hồ sơ.
2. **Quét:** chọn ảnh/chụp ảnh → Quét nhận diện → kiểm tra/chỉnh loại rác → Xác nhận để lưu và cộng điểm.
3. **Bản đồ:** tìm/lọc địa điểm, cho phép GPS, xem chi tiết và chỉ đường.
4. **Cộng đồng & Tin nhắn:** đăng bài, thích/bình luận, kết bạn rồi chat chữ/ảnh/ghi âm; online được lấy từ tín hiệu server.
5. **Điểm thưởng:** thống kê, điểm danh, đổi quà, xem nội dung môi trường và chơi trò chơi.
6. **Admin:** vào **Cài đặt → Quản trị GreenSteps** bằng tài khoản đã có vai trò admin để quản lý tài khoản, duyệt bài, điểm thu gom và danh mục; khi tạo điểm, có thể **chọn tọa độ trên bản đồ**.

### Trạng thái và giới hạn dữ liệu

- `social.sqlite`: tài khoản, phiên, tin nhắn, quyền; `community.sqlite`: bài viết/ảnh/bình luận/like.
- `collection_points.sqlite`: điểm thu gom chung; `content.sqlite`: tin tức/sổ tay/quà tặng.
- Điểm, lịch sử quét và một số dữ liệu hồ sơ còn lưu trên thiết bị, chưa đồng bộ đầy đủ. Điểm mẫu trên bản đồ **chưa xác minh**.
- Các máy muốn thấy chung nội dung phải kết nối **cùng API**; không tự dùng database của một máy khác.

## 7. Repo, tài liệu và hồ sơ demo

- **GitHub:** https://github.com/lethanhvu005/UX-UI
- **Hướng dẫn:** [docs/](docs/), [Admin](docs/ADMIN.md), [Nhận diện](docs/NHAN_DIEN_RAC_GEMINI.md), [Tài khoản/chat](docs/TAI_KHOAN_VA_TIN_NHAN.md).
- **Video demo:** bổ sung đường dẫn video thật trước khi nộp.
- **Google Drive:** bổ sung đường dẫn thư mục bài nộp thật.
- **QR Expo:** chụp tại thời điểm chạy `npm start`, không sử dụng QR mẫu.

---

## Thông tin kỹ thuật và lịch sử phiên bản từ README trước

Các phần bên dưới là tài liệu chi tiết được giữ lại để tham khảo lịch sử. Khi có hướng dẫn khác nhau, ưu tiên **các bước đang áp dụng ở phần đầu README** và tài liệu chức năng mới trong `docs/`.

### GreenSteps 1.5.0 — Phân loại rác và trò chuyện giữa tài khoản

Bản **1.5.0** thêm **Lưu ý phân loại** theo vật liệu và sửa khung chat để ô nhập nằm trên bàn phím. Tài khoản đăng ký dùng chung máy chủ có thể tìm nhau, gửi/nhận tin nhắn văn bản, ảnh và ghi âm, xem trạng thái gửi/đã đọc và tải lịch sử. Tài khoản, phiên và tin nhắn được lưu trong SQLite phía máy chủ; hồ sơ điểm/quét vẫn lưu trên thiết bị; bài viết Cộng đồng mới được đồng bộ qua database riêng trên máy chủ. Xem [Hướng dẫn tài khoản và tin nhắn](docs/TAI_KHOAN_VA_TIN_NHAN.md).

Bản **1.4.1** rút gọn màn kết quả còn **Tên vật** và **Loại rác**. Không hiển thị tên nhà cung cấp, model, lý do nhận diện hoặc hướng dẫn dài trong luồng quét; các nhãn/lỗi cố định của RecycleBot cũng dùng cách gọi chung. Giữ nút chọn lại vật liệu và xác nhận lưu; lượt mới không yêu cầu nhập khối lượng, dữ liệu lịch sử cũ được giữ.

Bản **1.4** bổ sung **Quét nhận diện**: chọn/chụp ảnh, nhấn Quét, Gemini 3.5 Flash-Lite phân tích ảnh ở phía máy chủ và trả lại tên vật, nhóm vật liệu, cách xử lý. Người dùng kiểm tra/chỉnh loại rác trước khi xác nhận lưu và cộng điểm. Gemini là nguồn ưu tiên; đã chuẩn bị giao diện kết nối mô hình được huấn luyện riêng, nhưng chưa có file model để chạy. Xem [Nhận diện ảnh và tích hợp model](docs/NHAN_DIEN_RAC_GEMINI.md).

40 điểm trên bản đồ dùng tên theo địa điểm (ví dụ **Thùng rác VKU – Trần Đại Nghĩa**, **Thùng rác Bạch Đằng**), và các điểm đã lưu dùng tên mới mà vẫn giữ ghi chú. Nút Google bấm được trong Expo Go để xem hướng dẫn cài bản iPhone; đăng nhập Google thật vẫn cần development build.

Tên, ảnh và điểm của bạn ở hồ sơ, bảng xếp hạng và giới thiệu lấy cùng hồ sơ hiện tại. Đổi tên (ví dụ từ `vule` thành `vũ`) không làm quay về điểm mẫu. Xếp hạng dùng **tổng điểm tích lũy** (`total`), còn số dư đổi quà dùng `points`; hai số có thể khác nhau sau khi đổi quà. Dữ liệu của bạn lưu cục bộ bằng SQLite trên Android/iOS và IndexedDB trên web; bốn thành viên còn lại vẫn là dữ liệu minh họa.

Bản **1.3.1** sửa thao tác kéo/chạm bản đồ, thêm **40 thùng rác mẫu tại Đà Nẵng** (12 quanh VKU, 16 khu vực khác của Ngũ Hành Sơn, 12 khu đô thị khác), dùng đúng 5 danh tính mẫu và nối đăng nhập Google cho bản cài iOS. Icon thùng dùng tài nguyên Figma gốc; nút quét giữa là vòng tròn trắng, khung quét đen và phần lõm quanh nút theo ảnh tham chiếu.

**Google trên iPhone:** hai OAuth Client ID đã có trong cấu hình công khai. Tính năng cần **development build/bản cài riêng**, không chạy trong Expo Go. Xem [Hướng dẫn đăng nhập Google iOS](docs/GOOGLE_DANG_NHAP_IOS.md). `npm start` vẫn mặc định mở Expo Go; dùng `npm run start:dev-client -- --clear` sau khi cài bản development.

Bản 1.3 phát triển bản đồ thành tính năng **tìm thùng rác và nơi tiếp nhận theo vật liệu**: icon riêng cho từng loại, cụm địa điểm, tìm không dấu, bộ lọc, thêm thùng của bạn và ghi nhận tình trạng cá nhân. Kế thừa ba trò chơi có mức độ/vòng chơi/kết quả và RecycleBot gọi **Gemini 3.5 Flash-Lite** thật từ bản 1.2. Dự án có 49 route, dùng cùng mã nguồn cho Android, iOS và web. Bản sửa khởi động Expo Go 1.1.1 được giữ lại.

Ứng dụng giữ các ảnh, màu xanh và cấu trúc màn hình của dự án gốc. **Chưa xác nhận giống 100% toàn bộ Figma**: trong lượt đối chiếu trước, canvas Figma chưa dựng được vì WebGL. Đợt này đối chiếu riêng icon thùng qua tài nguyên gốc và nút quét qua ảnh được gửi. Những phần mới được xây dựng theo tài nguyên và các màn hình đã có, không phải frame mới đã được kiểm chứng với Figma.

## Bản vá khởi động 1.1.1

Đã sửa lỗi `runtime not ready / native module does not exist` xuất hiện khi mở bản 1.1 bằng Expo Go. File `src/primitives.jsx` nay chỉ import/export đúng các API React Native đang dùng; không xuất toàn bộ module, tránh Fast Refresh chạm vào native module không dùng. Chi tiết cập nhật nhanh và kiểm chứng nằm trong `SUA_LOI_KHOI_DONG.md`.

## 1. Chạy nhanh

Cài Node.js 22 LTS từ 22.13 hoặc Node.js 24 LTS từ 24.3. Mở terminal trong thư mục có `package.json`: thường là `UX-UI` sau khi clone, `UX-UI-main` hoặc `UX-UI-<commit>` khi giải nén ZIP GitHub, và `GreenSteps` trong các gói ZIP cũ.

**Để dùng Gemini:** chép file **`.env.local`** đang dùng ở bản 1.2 sang thư mục có `package.json` của bản này. Nếu bạn có `GreenSteps_Gemini.env`, chép vào đây và đổi tên thành `.env.local`. Nếu tự cấu hình, sao chép `.env.example` thành `.env.local` rồi điền `GEMINI_API_KEY`. Khóa chỉ do máy chủ Node đọc, không dùng biến `EXPO_PUBLIC_GEMINI_API_KEY`.

Chạy lần lượt:

```bash
npm ci
npm start -- --clear
```

Khi Metro hỏi cổng 8081 đang bận, chọn **Y** để dùng 8082, hoặc dừng terminal cũ bằng `Ctrl+C`. Cổng Metro thay đổi không làm đổi cổng API GreenSteps.

`npm start` tự khởi động máy chủ GreenSteps ở cổng **8787** và Metro. Máy chủ này xử lý đăng nhập, tin nhắn, nhận diện và bot. Giữ terminal này mở trong lúc dùng app. `npm run web` cũng tự chạy cả hai.

Dùng Expo Go tương thích **SDK 58** để quét QR. Điện thoại và máy tính cần cùng mạng Wi-Fi. Nếu có thông báo SDK không tương thích, dùng bản Expo Go phù hợp hoặc development build; thay địa chỉ IP không khắc phục được lỗi SDK.

Xem giao diện đầy đủ trên máy tính:

```bash
npm run web
```

Nếu Metro đang chạy, có thể bấm `w` trong terminal để mở web. Dừng phiên cũ bằng `Ctrl+C` trước khi chạy một lệnh khởi động mới, tránh trùng cổng API 8787.

Web hiện dùng cùng `App.jsx` với ứng dụng điện thoại. **Bản web cũ chỉ có một phần giao diện đã được chuyển sang `reference/legacy-web` để tham khảo.** Các lệnh `dev:web-legacy` và `build:web-legacy` cũng trỏ về bản đầy đủ để tránh mở nhầm giao diện cũ.

Không cần API key để chạy các luồng cục bộ. Tại màn đăng nhập, có thể:

- Bấm **Dùng thử giao diện** để xem dữ liệu mẫu có sẵn.
- Đăng ký tài khoản trên máy chủ đang chạy, bắt đầu với 0 điểm và lịch sử trống. Các thiết bị phải dùng cùng máy chủ để tìm nhau và nhắn tin; không cần khóa AI cho chức năng tài khoản/tin nhắn.
- **Lưu mã khôi phục** khi đăng ký. Quên mật khẩu dùng mã này, không có email khôi phục giả.

### Kết nối điện thoại

```bash
npm run start:lan
```

Expo tự chọn mạng; chỉ đặt `REACT_NATIVE_PACKAGER_HOSTNAME` khi cần chọn IP thủ công theo `.env.example`. Điện thoại tự lấy địa chỉ API theo địa chỉ máy tính chạy Expo, cổng 8787. Để hai điện thoại trò chuyện, mở app từ cùng máy tính/máy chủ này.

Nếu Wi-Fi không cho các thiết bị kết nối trực tiếp:

```bash
npm run start:tunnel
```

Metro tunnel chỉ chuyển tiếp ứng dụng; để đăng nhập, nhắn tin, nhận diện và bot dùng được khi không cùng mạng LAN, cần cùng một máy chủ API HTTPS và đặt `EXPO_PUBLIC_API_URL` trong `.env.local`. Nếu đang dùng cùng Wi-Fi, dùng `npm start` hoặc `npm run start:lan`.

Cho phép Node.js qua tường lửa trên mạng riêng nếu hệ điều hành hỏi; app cần kết nối tới Metro và API cổng 8787. Camera, micro và vị trí hỏi quyền khi bấm sử dụng.

### Kiểm tra riêng Gemini

```bash
npm run check:gemini
```

Lệnh này gọi thật model `gemini-3.5-flash-lite`, có sử dụng hạn mức API. `npm run api` dành cho lúc chỉ cần chạy máy chủ; không chạy cùng một máy chủ API khác trên cổng 8787. Các lỗi khóa/quyền/hết hạn mức được thông báo rõ và không tạo câu trả lời giả.

## 2. Các luồng đã hoàn thiện

| Nhóm | Đã có trong bản cập nhật |
|---|---|
| Tài khoản | Đăng ký/đăng nhập dùng chung máy chủ, ghi nhớ phiên, đăng xuất, mã khôi phục và thay mật khẩu; liên kết tài khoản cũ sau khi xác thực |
| Khóa ứng dụng | Mật mã 6 số, xác minh mật khẩu khi bật/tắt, khóa khi rời app, mở khóa hoặc quay lại đăng nhập |
| Hồ sơ | Tên, ngày sinh, quốc gia, avatar từ thư viện, lịch sử đăng nhập và điểm cá nhân |
| Giao diện | Chế độ tối cho các thành phần dùng chung, nút có trạng thái chờ/vô hiệu, thông báo lỗi, khung web tối đa 480 px |
| Camera / phân loại | Camera/thư viện ảnh thật, xử lý quyền, xem trước rồi nhấn Quét; nhận diện tên vật, loại rác và lưu ý không trộn lẫn, xử lý ảnh không rõ/lỗi/hủy/thử lại, chọn sửa thủ công; lưu ảnh/kết quả và cộng điểm một lần |
| Bản đồ | 5 loại icon thùng/điểm thu gom, cụm điểm và chọn điểm trùng tọa độ; tìm vật liệu/tên/địa chỉ; 9 nhóm vật liệu, lọc loại/khoảng cách/đã lưu/ghi nhận; GPS, thêm/sửa/xóa địa điểm riêng, ghi nhận có thể dùng/đầy/hỏng/không còn; giữ tuyến ô tô và tối đa 3 điểm dừng |
| Thống kê | Biểu đồ và bảng từ các lượt phân loại đã lưu, khối lượng người dùng nhập, số lượt theo tuần, mục tiêu tuần chỉnh được |
| Phần thưởng | Điểm danh theo ngày thật, chuỗi ngày, chống nhận lặp, kiểm tra số dư, đổi quà, phiếu quà đã lưu, nhắc hằng ngày |
| Lịch sử điểm | Lọc đúng tuần bắt đầu thứ Hai và tháng hiện tại, giữ các giao dịch cũ và giao dịch mới |
| Hoạt động | Danh sách đầy đủ, tìm kiếm, quan tâm, yêu thích, lên/hủy kế hoạch cá nhân, chia sẻ |
| Tin tức / sổ tay | Bài đã lưu, tìm không dấu, chia sẻ bài, hướng dẫn đã lưu, phân riêng nguy hại, trạng thái không có kết quả |
| Cộng đồng | Tạo/sửa/xóa bài của mình, chọn ảnh/camera, cảm xúc, địa điểm, quyền riêng tư lưu cùng bài, thích/bình luận/sửa/xóa, lưu bài và chia sẻ |
| Tin nhắn | Tìm tài khoản đã đăng ký; gửi/nhận văn bản, ảnh và ghi âm; tải lịch sử, số tin chưa đọc, đã đọc, bản nháp và thử lại không tạo tin trùng; hội thoại cũ trên thiết bị được giữ riêng |
| RecycleBot | Gemini 3.5 Flash-Lite qua API thật, ngữ cảnh hội thoại, dừng/thử lại, lỗi mạng/khóa/quota, lưu hội thoại, đọc/chia sẻ câu trả lời; sổ tay ngoại tuyến là chế độ riêng |
| Trò chơi | Sứ mệnh xanh có 16 loại vật phẩm/3 mức/1–3 vòng; XO chọn X/O/3 độ khó/2 người; Đua vịt animation/3 đường đua; đếm ngược, tạm dừng, kết quả/kỷ lục/lịch sử, sửa lịch; mỗi trò tối đa 3 điểm/ngày |
| Thông báo | Đã đọc/chưa đọc, đánh dấu tất cả, vuốt xóa/hoàn tác, trạng thái trống, mở đúng màn từ nhắc lịch khi có phiên |

## Tính năng tìm thùng rác bản 1.3.1

1. Mở tab **Bản đồ**: 40 điểm minh họa hiện ngay, không cần đợi tải địa điểm từ mạng. Dùng nút **Gần VKU**, **Ngũ Hành Sơn**, **Toàn Đà Nẵng** hoặc bật/tắt **Điểm mẫu**. Để tìm dữ liệu cộng đồng, bấm **Quanh tôi** và cho phép vị trí; hoặc kéo bản đồ đến khu vực mong muốn rồi bấm **Tìm quanh đây**.
2. Chọn chế độ **Thùng rác** để tìm theo tên, địa chỉ đã tải hoặc vật liệu: `chai nhựa`, `giấy`, `pin`, `quần áo`… Chế độ **Địa chỉ** tìm đường/phường/thành phố rồi di chuyển bản đồ; sau đó bấm **Tìm quanh đây**.
3. Dùng hàng vật liệu hoặc **Bộ lọc thùng rác** để chọn loại địa điểm, khoảng cách 500 m/1/3/5 km, điểm đã lưu, ghi nhận riêng và sắp xếp. Khoảng cách hiển thị là đường chim bay; nguồn tính được ghi rõ là vị trí GPS, điểm xuất phát hoặc tâm bản đồ.
4. Chạm icon để xem thẻ tên/địa chỉ/vật liệu. Chạm tên để mở chi tiết, lưu bằng trái tim hoặc **Chỉ đường**. Cụm số phóng to; những địa điểm trùng tọa độ có danh sách để chọn riêng.
5. Bấm **Thêm** → kéo/chạm bản đồ để chọn tâm đỏ → **Dùng vị trí đã chọn** → nhập thông tin → **Lưu địa điểm**. Cũng có thể nhấn giữ bản đồ chính để thêm ngay tại điểm đó. Tọa độ cập nhật trong lúc kéo; có nút dịch điểm, GPS và nhập tay. Vẫn chọn được khi ảnh nền đang tải hoặc lỗi. Vật liệu chưa biết giữ **Chưa rõ**.
6. Trong chi tiết, bấm **Ghi nhận tình trạng** để lưu điều bạn quan sát: có thể sử dụng, đầy, hỏng hoặc không còn tại đây. Ghi nhận có ngày giờ, ghi chú và nút xóa; chỉ thuộc hồ sơ hiện tại trên thiết bị.

Màu icon là quy ước giao diện GreenSteps. Tại địa điểm thực tế, dùng nhãn và hướng dẫn của đơn vị tiếp nhận. Không coi thùng thường hoặc một nơi chưa rõ thông tin là nơi nhận pin. Nguồn OSM, địa điểm do bạn thêm và **Mẫu minh họa · chưa xác minh** được phân biệt trong thẻ chi tiết. Các điểm mẫu và vật liệu mẫu không khẳng định thùng tồn tại hoặc tiếp nhận rác ngoài thực tế. Điểm mẫu đã lưu vẫn xem được trong **Đã lưu** khi tắt lớp mẫu.

Tìm OSM mặc định trong bán kính 1 km. Yêu cầu có nút **Dừng tìm**, giới hạn chờ 9 giây, cache vùng gần nhau và **Tải mới khu vực này** khi hết khoảng nghỉ. Dữ liệu đã có được giữ nếu nguồn từ chối/hết thời gian; điểm mẫu là lớp riêng, không biến thành kết quả OSM. Ảnh nền chỉ tải các ô nhìn thấy; khi kéo/zoom, dùng lại các ô đang có rồi tải vùng cuối sau khi thả tay.

**Dữ liệu người dùng mẫu:** Nhật Quang, Ka Bun, Bá Thiện, Chí Phước và tên hồ sơ trải nghiệm ban đầu **vule** dùng ID ổn định trong dữ liệu mẫu. Bảng xếp hạng và giới thiệu dùng hồ sơ hiện tại cho vị trí của bạn, kể cả khi đổi tên, avatar hoặc đăng nhập tài khoản riêng; bốn thành viên còn lại giữ tiểu sử/điểm minh họa theo yêu cầu. Bản nâng cấp giữ hồ sơ thật, tên đã sửa, điểm, lịch sử và hội thoại cũ.

Thiết kế tính năng, mô hình dữ liệu, hướng phát triển cộng đồng và phạm vi đã làm nằm trong [`docs/THUNG_RAC_TREN_BAN_DO.md`](docs/THUNG_RAC_TREN_BAN_DO.md).

## 3. Những giới hạn cần hiểu đúng

### Phạm vi bản trải nghiệm

- Tài khoản, tin nhắn và bài viết Cộng đồng mới được lưu **trên máy chủ chung**. Điểm, lượt quét và kế hoạch vẫn lưu **trên từng thiết bị**; chưa đồng bộ toàn bộ hồ sơ giữa các máy. Bài viết cũ của từng máy chưa tự chuyển lên server.
- Mật khẩu, mã khôi phục và PIN được băm PBKDF2-SHA256 với salt riêng. PIN khóa giao diện, **không mã hóa toàn bộ SQLite** và không thay thế mã hóa dữ liệu thiết bị.
- Google iOS dùng SDK native và máy chủ xác minh chữ ký/issuer/audience/hạn token. Tài khoản Google được tách theo định danh Google, không tự gộp với tài khoản email trùng địa chỉ. Đăng nhập Google đã xác minh được cấp phiên tin nhắn trên cùng máy chủ; điểm và lịch sử quét vẫn lưu trên thiết bị. Mật khẩu do Google quản lý; PIN cục bộ chưa hỗ trợ với tài khoản Google. Đăng nhập Google trên Android/web chưa được bật. Chưa nghiệm thu một lượt Google thật trên iPhone.
- Nhận diện ảnh dùng Gemini và cần Internet/gateway đang chạy. Chỉ gửi ảnh khi người dùng nhấn **Quét nhận diện**. Ảnh được thu nhỏ và mã hóa lại trước khi gửi. Kết quả là gợi ý AI cần kiểm tra; ảnh không rõ, nhiều vật hoặc vật liệu ngoài 7 nhóm có thể yêu cầu chọn lại/chọn thủ công. Chỉ cộng điểm sau khi xác nhận lưu. Chưa có file mô hình riêng được tích hợp.
- Bản đồ lấy tile OSM, địa điểm Overpass (thùng công cộng, tái chế và điểm tập kết), địa chỉ Photon và tuyến ô tô OSRM. Nguồn cộng đồng có thể thiếu điểm hoặc tạm từ chối truy cập; app giữ điểm đã lưu và có tìm Google Maps/thêm điểm riêng. Với dữ liệu OSM, vật liệu tiếp nhận chỉ ghi khi nguồn có tag tương ứng; vật liệu của điểm mẫu được đánh dấu minh họa. Thời gian ô tô là ước tính không gồm giao thông. Đi bộ dùng OSRM riêng; xe máy dùng Valhalla (costing motorcycle) và mở Google Maps bằng travelmode=two-wheeler; xe buýt và tùy chọn tránh đường dùng Google Maps. Valhalla mặc định là dịch vụ thử nghiệm công cộng giới hạn tải; khi triển khai chính thức, cấu hình EXPO_PUBLIC_VALHALLA_URL trỏ tới máy chủ được phép. Xem https://valhalla.github.io/valhalla/start/introduction/.
- Tình trạng thùng là ghi nhận riêng có thời gian, chưa phải cảm biến hay báo cáo cộng đồng. Thêm địa điểm không tự đăng lên OpenStreetMap. Chia sẻ địa điểm/điểm dừng không kèm vị trí xuất phát riêng của bạn.
- Tin nhắn giữa tài khoản và bài viết Cộng đồng mới cùng dùng máy chủ. Bài viết, thích và bình luận tự tải lại khi mở màn hình hoặc sau khoảng 12 giây; ảnh bài đăng được tải lên database. Chưa có push khi app đóng, cuộc gọi thoại/video trực tiếp hoặc đồng bộ bài viết cũ từ thiết bị. Chế độ xem **Bạn bè** tạm chỉ hiển thị cho tác giả do chưa có xác thực quan hệ kết bạn.
- RecycleBot ở chế độ Gemini cần Internet và máy chủ API đang chạy. Câu hỏi/lịch sử Gemini liên quan được gửi tới Google; không gửi cuộc hội thoại sổ tay ngoại tuyến. Chưa có nhận dạng ảnh hoặc giọng nói riêng cho bot. Đọc giọng nói tùy giọng khả dụng của thiết bị.
- Gateway Node có tài khoản/phiên và kiểm tra người tham gia cho API tin nhắn, CORS và giới hạn lượt gọi. Bản này chưa triển khai dịch vụ Internet công khai. Nếu dùng ngoài LAN, đặt cùng gateway trên HTTPS, cấu hình `EXPO_PUBLIC_API_URL` và lưu trữ bền cho cơ sở dữ liệu. Các API nhận diện/bot giữ cơ chế của bản trước; việc triển khai công khai cần cấu hình vận hành phù hợp.
- Ba trò chơi chạy trên cùng thiết bị hoặc đấu máy; chưa có multiplayer trực tuyến.
- Quà/voucher tạo phiếu minh họa và trừ điểm có kiểm soát; chưa kết nối nhà cung cấp để nhận hàng hoặc sử dụng mã tại cửa hàng.
- Lên kế hoạch hoạt động không gửi đăng ký cho ban tổ chức. Tin tức/nhân vật/bảng xếp hạng mẫu không phải dữ liệu trực tuyến.
- Nhắc lịch dùng thông báo cục bộ khi được cấp quyền; trình duyệt lưu lịch nhưng không hứa có thông báo nền. Các quyền và chế độ tiết kiệm pin của điện thoại có thể ảnh hưởng thời điểm nhận.

### Lưu dữ liệu

- Máy chủ: `server/data/social.sqlite` chứa tài khoản, phiên đã băm, hội thoại và tệp chat. Có thể đổi đường dẫn bằng `SOCIAL_DB_PATH`. Giữ thư mục này khi cập nhật mã nguồn; dừng API trước khi sao lưu cả thư mục `server/data`. Đừng chạy mỗi người một cơ sở dữ liệu riêng nếu muốn nhắn tin với nhau.
- **Database Cộng đồng riêng:** `server/data/community.sqlite` được tự tạo trên máy chủ khi khởi động API. Gồm `posts`, `post_images`, `comments`, `likes`; có thể mở/sửa trong DB Browser for SQLite, bấm **Write Changes** rồi làm mới trang Cộng đồng để app đọc lại. Đổi đường dẫn bằng `COMMUNITY_DB_PATH`. Không đưa dữ liệu này lên GitHub. Xem [Hướng dẫn database và đồng bộ Cộng đồng](docs/COMMUNITY_DATABASE.md).
- Phiên đăng nhập: SecureStore trên iOS/Android, bộ nhớ của trang web trên trình duyệt. Mật khẩu không được lưu dạng văn bản.

- Android/iOS: SQLite `greenlife.db`, nâng cấp schema đến v3; giữ dữ liệu trạng thái và cam kết trước đó.
- Web: IndexedDB; đổi trình duyệt hoặc xóa dữ liệu trang sẽ không còn dữ liệu đó.
- Dữ liệu cũ trước khi có tài khoản được chuyển vào hồ sơ trải nghiệm để không mất điểm/bài viết cũ. Tài khoản mới có hồ sơ riêng.
- Ảnh/ghi âm trên điện thoại được chép vào thư mục tài liệu của ứng dụng để không phụ thuộc bộ nhớ tạm của trình chọn ảnh.
- Khi lưu thất bại, app báo lỗi và có nút thử lưu lại. Các thao tác đổi điểm kiểm tra ID để tránh nhận/trừ trùng.

## 4. Kiểm tra và build

```bash
npm test
npm run check:expo
npm run build:mobile
npm run build:web
```

`npm test` gồm cú pháp, hồi quy import native/Fast Refresh, SQLite/migration, quy tắc điểm-ngày-thống kê, trò chơi/tra cứu, tài khoản, bản đồ/mạng/cảm ứng, dữ liệu thùng và người dùng mẫu, gom cụm marker, client Gemini, gateway HTTP, xác minh Google bằng token có chữ ký thử nghiệm, chuẩn bị ảnh và nhận diện ảnh client/server; tài khoản, phiên, phân quyền tin nhắn, tệp chat và lưu trữ máy chủ. Các bài kiểm tra tự động dùng upstream mô phỏng; lệnh `check:gemini` gọi Google thật.

`build:mobile` tạo **bundle Android/iOS**, không phải APK/IPA. Việc xuất bundle thành công không thay thế kiểm tra camera, micro, GPS, nút Back và quyền trên điện thoại thật. APK/IPA cần quy trình development/production build và cấu hình ký ứng dụng riêng.

Bản bàn giao đã được kiểm tra thao tác trên Chromium ở khung điện thoại. Chi tiết và phạm vi nghiệm thu xem `IMPLEMENTATION_STATUS.md`.

## 5. Cấu trúc

```text
App.jsx                     49 route, khóa app, bảo vệ phiên, nhận nhắc lịch
src/nav.jsx                 Tài khoản/phiên, lưu trạng thái theo người dùng, giao dịch điểm
src/theme.js                Màu/kích thước, chế độ tối
src/primitives.jsx          Thành phần native có màu theo theme
src/ui.jsx                  Nút, header, điều hướng, ảnh, popup dùng chung
src/screens/                Các màn hình/biến thể
src/services/               Tài khoản, điểm, quét, địa điểm, media, nhắc lịch, trò chơi, bot
src/components/             Bản đồ OSM, icon thùng, bộ lọc và ghi nhận tình trạng
docs/                       Đặc tả tính năng tìm thùng rác và hướng phát triển
server/                     Gateway nhận diện/bot, xác minh Google, tài khoản và tin nhắn
server/data/                SQLite dùng chung, không đưa vào Git
src/config/google.json      OAuth Client ID công khai cho iOS/máy chủ
app.config.js               Bundle ID, URL scheme Google, chính sách mạng iOS
eas.json                    Cấu hình development, simulator, preview, production
src/database/               SQLite và adapter IndexedDB cho web
src/data/                   Nội dung thiết kế và khởi tạo/migration hồ sơ
assets/figma/               235 ảnh của dự án gốc
scripts/                    Kiểm tra, chạy đồng thời API/Expo, kiểm tra Gemini thật
reference/legacy-web/       Bản web nhỏ cũ để tham khảo
```

## 6. Nguồn kỹ thuật tham khảo

Các API được kiểm tra với package SDK 58 cài trong dự án và tài liệu chính thức:

- Camera: https://docs.expo.dev/versions/v58.0.0/sdk/camera/
- Image picker: https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/
- Location: https://docs.expo.dev/versions/v58.0.0/sdk/location/
- Audio: https://docs.expo.dev/versions/v58.0.0/sdk/audio/
- Local notifications: https://docs.expo.dev/versions/v58.0.0/sdk/notifications/
- Gemini model: https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite
- Gemini API keys: https://ai.google.dev/gemini-api/docs/api-key
- OSM waste basket: https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dwaste_basket
- OSM recycling: https://wiki.openstreetmap.org/wiki/Tag:amenity%3Drecycling
- OSM waste disposal: https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dwaste_disposal
- OSM tile policy: https://operations.osmfoundation.org/policies/tiles/
- OSRM API: https://github.com/Project-OSRM/osrm-backend/blob/master/docs/http.md
- Photon: https://github.com/komoot/photon
- Google iOS: https://developers.google.com/identity/sign-in/ios/start-integrating
- Xác minh Google token: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- Expo Google authentication: https://docs.expo.dev/guides/google-authentication/
- Bàn phím: https://docs.expo.dev/guides/keyboard-handling/
- SecureStore: https://docs.expo.dev/versions/latest/sdk/securestore/
- SQLite phía Node: https://nodejs.org/download/release/v22.13.0/docs/api/sqlite.html
- Google Maps URLs: https://developers.google.com/maps/documentation/urls/get-started
- Hướng dẫn xử lý pin dùng để sửa việc xếp pin vào rác thường: https://www.epa.gov/recycle/used-household-batteries

File thiết kế gốc: https://www.figma.com/design/qGgIvQeWcGFJmeuu7lo1HQ/UX-UI?node-id=481-7227


## Quản trị GreenSteps

Hệ thống có vai trò `admin/user`, Dashboard, khóa tài khoản, kiểm duyệt Cộng đồng, quản lý điểm thu gom và danh mục tin tức/sổ tay/quà tặng qua SQLite. Không có mật khẩu Admin mặc định; tạo quản trị viên đầu tiên bằng khóa môi trường phía máy chủ. Xem [hướng dẫn Admin](docs/ADMIN.md), thử `npm run test:admin`. Số lượt quét trên Dashboard là lượt AI nhận diện thành công qua API, không phải số lượt phân loại xác nhận đã đồng bộ.
