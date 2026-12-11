# Trạng thái triển khai GreenSteps 1.3.1 — 12/12/2026

## Kết quả bản cập nhật

Bản 1.3.1 xử lý phản hồi mới về kéo/chọn điểm, tải bản đồ, dữ liệu Đà Nẵng, tên người dùng mẫu, icon thùng, nút quét giữa và đăng nhập Google iOS. Giữ nền mã nguồn 49 route cùng các chức năng trò chơi/Gemini của các bản trước.

Đợt này đối chiếu icon thùng với tài nguyên Figma đã có (`map_explore.jpg`, `bin_green.jpg`) và nút quét với ảnh tham chiếu người dùng gửi. **Chưa nghiệm thu 100% tất cả frame Figma hoặc từng pixel của toàn bộ ứng dụng.**

- Chạy app, cập nhật và cấu hình Gemini: [README](README.md).
- Cài bản iPhone để đăng nhập Google: [Hướng dẫn Google iOS](docs/GOOGLE_DANG_NHAP_IOS.md).
- Thiết kế tính năng bản đồ: [Thùng rác trên bản đồ](docs/THUNG_RAC_TREN_BAN_DO.md).
- Kết quả trước đây: [Bản 1.3](reference/IMPLEMENTATION_STATUS_1.3.md), [bản 1.2](reference/IMPLEMENTATION_STATUS_1.2.md).

## 1. Thay đổi đã thực hiện

| Phần | Hành vi của bản 1.3.1 |
|---|---|
| Kéo/chọn tọa độ | Bắt cử chỉ từ đầu, giữ ưu tiên nút/marker, xử lý kéo trong Modal/ScrollView, pinch quanh điểm neo, cập nhật tọa độ khi ngón tay còn đang giữ. Chạm để chọn, nhấn giữ để thêm, nút dịch bốn hướng, GPS và nhập tọa độ tay. |
| Luồng thêm thùng | **Thêm → chọn vị trí → Dùng vị trí đã chọn → nhập thông tin → Lưu địa điểm**. Có thể nhấn giữ trực tiếp bản đồ chính. Xác nhận dùng tọa độ mới nhất, không dùng camera cũ từ render trước. |
| Ảnh nền | Giữ tập tile đang hiển thị trong lúc kéo/zoom; chỉ tải ô thuộc vùng cuối sau 120 ms. Không tải trước ô ngoài màn hình. Thông báo riêng cho nền tải chậm/lỗi; thao tác chọn điểm vẫn hoạt động. |
| Tìm dữ liệu | Mặc định 1 km, có 3/5 km; deadline địa điểm 9 giây, địa chỉ 6 giây, tuyến 8 giây; hủy được yêu cầu. Cache vùng gần giữ thời điểm tải gốc/độ phủ thật. Cooldown cho lỗi nguồn/429; không đổi endpoint hay tự retry. |
| Thùng mẫu Đà Nẵng | 40 điểm cố định: 12 quanh VKU, 16 khu Ngũ Hành Sơn khác, 12 khu đô thị khác. Ba nút vùng, bật/tắt lớp mẫu, tìm không dấu và vật liệu. Tất cả ghi **Mẫu minh họa · chưa xác minh**. |
| Người dùng mẫu | Nhật Quang, Ka Bun, Bá Thiện, Chí Phước và **vule** dùng cùng ID ở giới thiệu/xếp hạng/chat/bài viết/thông báo/bạn bè. Tiểu sử và điểm minh họa được người dùng cho phép tạo. Giữ hồ sơ thật, các trường đã sửa, điểm, lịch sử và tin nhắn cũ. |
| Giao diện được yêu cầu | Riêng icon thùng thường dùng pin xanh/ảnh thùng gốc từ Figma; các nhóm icon khác giữ hình trước đó. Nút quét giữa trắng, khung quét đen, đường lõm tròn; bốn tab giữ vị trí. Khoảng trống dưới nội dung tính theo nút/khuyết và safe area iOS. |
| Google iOS | SDK native tải sau guard; Expo Go/web/Android không khởi tạo module không có. Hai Client ID cùng dự án đã cấu hình, Bundle ID `com.greenlife.coursework`, URL scheme đảo iOS Client ID và cấu hình EAS. |
| Xác minh Google | `/api/auth/google` dùng `google-auth-library`: chữ ký, issuer, audience, hạn token, authorized presenter và email đã xác minh. Không tin đối tượng tên/email thô từ SDK và không lưu token trong hồ sơ. |
| Hồ sơ Google | Khóa theo `google_<sub>`, không tự gộp local cùng email; đăng nhập lại giữ dữ liệu riêng. Mật khẩu do Google quản lý, PIN local chưa bật cho Google. Hủy/lỗi không tạo phiên; hàng đợi ghi có guard và khôi phục nếu hủy giữa lúc lưu. |

### Dữ liệu minh họa và dữ liệu thực

Lớp 40 điểm được tạo theo yêu cầu riêng, không phải kết quả OSM và không dùng để che lỗi tìm kiếm. Vị trí, giờ và vật liệu của các điểm này chỉ minh họa. Không tạo mẫu nhận pin/điện tử hoặc tự gán tình trạng đầy/trống. Tâm VKU gần đúng là mốc bố trí; các offset không phải tọa độ thùng được trường xác nhận. Nguồn/cách bố trí nằm trong [sampleBins.js](src/data/sampleBins.js).

Các điểm OSM vẫn chỉ dùng tag của nguồn, giữ vật liệu chưa rõ khi thiếu dữ liệu. Điểm tự thêm, ghi nhận và ghi chú thuộc hồ sơ hiện tại; chưa đăng công khai hay đồng bộ sang máy khác. Lớp mẫu không tự ghi 40 bản ghi vào tài khoản.

## 2. Kiểm chứng mã nguồn

`npm test` chạy thành công trên mã tích hợp cuối, gồm:

| Nhóm | Kết quả |
|---|---|
| Cú pháp/import/DB | 51 file nguồn parse; hồi quy native Metro/Fast Refresh trên Android/iOS; SQLite, Unicode, lưu trạng thái, khóa ngoại, migration v1/v2→v3 đạt. |
| Tài khoản cũ | Validation, PBKDF2 với tham chiếu độc lập, salt, mật khẩu sai, thay mã recovery, ẩn thông tin bí mật, PIN đạt. |
| Google client/store | 13 nhóm đạt: guard Expo Go, tách provider, danh tính đã xác minh, hủy/lỗi, timeout kể cả fetch/JSON bỏ qua abort, cleanup native theo phiên, giữ hồ sơ cũ, hủy trong hàng đợi/lúc ghi và khôi phục lưu trữ. |
| Google máy chủ | 7 nhóm đạt; dùng chữ ký RSA thật tạo trong test và thư viện Google với chứng chỉ fixture. Kiểm tra sai chữ ký/issuer/audience/presenter/hạn, dữ liệu lỗi, không lộ token, deadline và HTTP/CORS/rate limit. |
| Bản đồ | 26 nhóm mạng/dữ liệu, 7 nhóm toán cảm ứng/tile, 6 nhóm thùng mẫu, 5 nhóm gom cụm đều đạt. |
| Danh tính mẫu | 6 nhóm migration/ranking đạt, bao gồm dữ liệu cá nhân đã sửa và hội thoại cũ. |
| Các luồng kế thừa | 7 nhóm điểm, 613 kết cục XO phòng thủ, 300 vòng phân loại, tiến độ đua vịt, lịch/khử trùng lặp, 8 nhóm client Gemini và 7 nhóm gateway đạt. |
| Bundle | Export Android/iOS/web thành công từ mã cuối. Android/iOS là Hermes bundle, **không phải APK/IPA đã ký**. |
| Cấu hình native iOS | `expo prebuild --platform ios --no-install` trong bản sao riêng đạt; đã kiểm tra Bundle ID, hai GID Client ID, callback Google URL scheme và cấu hình LAN của bản development. Không build Xcode/CocoaPods hoặc ký IPA. |
| Phiên bản phụ thuộc | Kiểm tra SDK dùng dữ liệu cục bộ báo dependencies phù hợp; kiểm tra trực tuyến bị proxy timeout. Chưa coi đây là kiểm tra registry trực tuyến thành công. |

Các bài Node có báo cáo TAP tổng cộng **92 test** đạt, ngoài các gate riêng về cú pháp, native import, database, auth và trò chơi nói trên. Không dùng token Google thật, không gọi OAuth/AI trong bộ test.

## 3. Kiểm tra giao diện

- **11 tình huống cảm ứng CDP** trên Chromium: kéo đang giữ, commit cuối, chạm, pinch hai ngón, ưu tiên nút/marker, Modal/ScrollView, nền lỗi, xác nhận tọa độ, nhấn giữ. Khung 375 × 667 vẫn bấm được xác nhận/nút dịch/attribution.
- **7 nhóm mạng bản đồ**: bật/tắt 40 mẫu không gọi nguồn; GPS; cache cùng/vùng gần; hủy và bỏ phản hồi muộn; deadline; reload; HTTP 429/cooldown/phục hồi. Trong fixture, hủy khoảng 55 ms, deadline khoảng 9,42 giây, Retry-After 4 giây phục hồi khoảng 4,15 giây. Đây không phải đo tốc độ Internet thực tế.
- **7 luồng danh tính mẫu**: tên/giới thiệu/xếp hạng/bạn bè/chat/thông báo/bài mẫu, sửa tên demo với email trống, nâng cấp IndexedDB giữ điểm/lịch sử/tin nhắn.
- **3 luồng auth web**: guard Google, đăng ký/đăng nhập local/ghi nhớ phiên, đổi mã khôi phục và từ chối mật khẩu cũ.
- Icon Figma và nút quét đạt kiểm tra ở 375 × 667 và 390 × 844: pin dùng đúng asset gốc, đường lõm liền mạch, vòng trắng/khung quét đen ở cả theme sáng và tối. Bốn tab giữ nguyên vị trí và chuyển đúng màn. Card địa điểm/nút chỉ đường cách phần lõm hơn 12 px; chạm sát chân nút vẫn hoạt động, không bị nút quét che. Không có lỗi JavaScript trong các lượt kiểm tra này.

Các lượt UI dùng tile/API fixture và chặn request công khai; không có lỗi JavaScript chưa xử lý trong các lượt đạt. Kiểm tra cảm ứng CDP là mô phỏng cảm ứng trình duyệt, **chưa phải thử trực tiếp trên iPhone/Android thật**.

## 4. Những phần cần nghiệm thu trên thiết bị/dịch vụ thật

- Cần tạo/cài development build iOS bằng tài khoản Expo/Apple của người dùng rồi thử consent/redirect Google thật. Chưa tạo IPA hay đăng nhập Apple Developer trong đợt này. Hướng dẫn thao tác đã có trong repository.
- Nguồn Overpass trước đó đã từ chối IP môi trường kiểm tra; đợt này không gọi lại hoặc đổi host để vượt chặn. Dữ liệu OSM thực tế vẫn phụ thuộc khu vực/mạng/dịch vụ; ảnh nền và kết quả địa điểm là hai nguồn độc lập.
- Chưa kiểm tra camera, micro, quyền GPS, background notification hay lifecycle native bằng máy thật trong đợt này.
- Hồ sơ và nội dung GreenSteps vẫn lưu trên thiết bị, cả khi dùng Google. Endpoint xác minh Google chưa phải máy chủ đồng bộ hay cơ chế bảo vệ toàn bộ API Gemini; triển khai công khai cần backend/HTTPS/xác thực theo phạm vi sử dụng.
- Đợt này không gọi lại Gemini thật; kết quả gọi Google AI thật thuộc nghiệm thu 1.2. Khóa Gemini không thuộc mã bàn giao, tiếp tục đọc từ `.env.local` phía máy chủ.
