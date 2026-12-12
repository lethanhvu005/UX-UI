# Trạng thái triển khai GreenSteps 1.5.0 — 12/12/2026

## Kết quả bản cập nhật

Bản **1.5.0** thêm lưu ý xử lý theo vật liệu, sửa khung chat tránh bàn phím và triển khai đăng ký/đăng nhập cùng tin nhắn giữa các tài khoản trên một máy chủ. Tài khoản, tin nhắn, tệp và trạng thái đọc lưu bằng SQLite phía Node. Danh sách bạn bè mới lấy tài khoản đã đăng ký; hội thoại mẫu/cũ giữ trong lối mở riêng. Điểm, lượt quét và bài viết cộng đồng vẫn thuộc hồ sơ từng thiết bị.

Bản **1.4.1** rút gọn kết quả quét còn **Tên vật** và **Loại rác**, bỏ nhãn nhà cung cấp/model cùng các phần giải thích dài và nhập khối lượng khỏi luồng quét. Nhãn, lời chào và lỗi cố định của RecycleBot cũng dùng tên chung. Giữ xử lý nhận diện, hủy/thử lại, sửa loại vật liệu, lưu lịch sử và cộng điểm; không thay metadata kỹ thuật/API hoặc nội dung người dùng đã viết.

Bản 1.4.0 bổ sung **nhận diện ảnh rác qua Gemini**, chuẩn bị điểm tích hợp mô hình được train sau này, đổi 40 tên địa điểm trên bản đồ và làm nút Google có thể bấm để xử lý đúng môi trường chạy app. Giữ các luồng tài khoản, bản đồ, trò chơi và RecycleBot đã triển khai trước đó.

Các phần đối chiếu thiết kế gần nhất là icon thùng từ tài nguyên Figma gốc và nút quét giữa từ ảnh người dùng gửi. **Chưa nghiệm thu 100% tất cả frame/pixel của toàn bộ Figma.**

- Chạy/cập nhật app: [README](README.md).
- Tài khoản dùng chung, tin nhắn và sao lưu: [Hướng dẫn tin nhắn](docs/TAI_KHOAN_VA_TIN_NHAN.md).
- Nhận diện ảnh và điểm tích hợp model: [Hướng dẫn Gemini](docs/NHAN_DIEN_RAC_GEMINI.md).
- Google trên iPhone: [Hướng dẫn Google iOS](docs/GOOGLE_DANG_NHAP_IOS.md).
- Bản đồ: [Thùng rác trên bản đồ](docs/THUNG_RAC_TREN_BAN_DO.md).
- Báo cáo các nền trước: [1.3](reference/IMPLEMENTATION_STATUS_1.3.md), [1.2](reference/IMPLEMENTATION_STATUS_1.2.md).

## 1. Nhận diện ảnh đã triển khai

| Phần | Hành vi hiện tại |
| --- | --- |
| Chụp/chọn ảnh | Camera hoặc thư viện ảnh thật; mở ảnh xem trước. Chưa gửi ảnh chỉ vì chụp/chọn. |
| Quét | Người dùng bấm **Quét nhận diện**, app xử lý ảnh và gọi gateway; có trạng thái chờ, dừng nhận diện, đổi ảnh, chụp lại và chọn thủ công. |
| Xử lý ảnh | Giới hạn cạnh 1600 px, mã hóa lại thành JPEG tối đa 3 MiB; giữ ảnh gốc cho preview/lịch sử. Không chuyển URI/EXIF nguồn vào yêu cầu API. |
| Gemini | `/api/scan` dùng khóa riêng phía Node, model mặc định `gemini-3.5-flash-lite`, inline image và JSON schema. Kiểm tra độc lập định dạng ảnh và cấu trúc kết quả. |
| Kết quả | Tên vật, loại rác và lưu ý ngắn về tách/chuẩn bị vật liệu. Sửa vật liệu sẽ đổi lưu ý và bỏ cảnh báo dành cho kết quả cũ. Giữ nút xác nhận; không hiển thị model/nhà cung cấp, lý do nhận diện hoặc ô nhập khối lượng. Metadata nguồn vẫn lưu nội bộ, khối lượng lịch sử cũ không bị xóa. |
| Ảnh chưa rõ/ngoài nhóm | Giữ `uncertain`, `not_waste` hoặc `unknown`; không ép vào vật liệu cụ thể. Có chụp lại/chọn thủ công. |
| Ưu tiên | Mọi kết quả Gemini hợp lệ được giữ, kể cả “chưa chắc” hoặc “không có rác”. Mô hình dự phòng không ghi đè và không được gọi trong trường hợp này. |
| Model được train sau | Có `registerTrainedWasteModel({ id, predict })`; chỉ gọi model thực sự đã đăng ký khi Gemini gặp lỗi thuộc nhóm được phép dự phòng. **Chưa có file model/runtime local thực tế trong bản bàn giao.** |
| Xác nhận | Người dùng kiểm tra hoặc chọn lại vật liệu rồi bấm **Xác nhận phân loại · +5 điểm**. Lưu lịch sử và cộng điểm một lần theo ID; nhận diện thành công chưa tự cộng điểm. |
| Hủy và phản hồi muộn | Hủy khi dừng/đổi ảnh/rời màn; phiên yêu cầu cũ không thay kết quả của ảnh mới. Không dùng dự phòng sau hủy hoặc để vượt qua lỗi ảnh/nội dung bị chặn. |
| Lưu trữ | Lưu kết quả nhỏ và ảnh lịch sử sau xác nhận; không lưu khóa hay payload upload riêng trong hồ sơ. Có thông tin nguồn và trường ghi nhận người dùng đã sửa vật liệu. |

[Google xác nhận model 3.5 Flash-Lite hỗ trợ ảnh và structured outputs](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite). Điều này xác nhận khả năng của model, không phải bảo đảm độ chính xác cho mọi ảnh rác.

### Giới hạn mạng

Ảnh raw tối đa 3 MiB; `/api/scan` có body tối đa 4 MiB + 16 KiB. Chat và Google auth giữ body 128 KiB. Gateway nhận body tối đa 15 giây và gọi/đọc Gemini tối đa 30 giây. Phía app có deadline toàn lượt 45 giây, gồm chuẩn bị ảnh tối đa 12 giây và một lượt chờ gateway tối đa 32 giây; thời gian dự phòng nằm trong cùng deadline toàn lượt. Không retry Gemini tự động.

## 2. Bản đồ, tên địa điểm và Google

**40 tên địa điểm** đã dùng tên đường/khu vực, như **Thùng rác VKU – Trần Đại Nghĩa**, **Thùng rác Bạch Đằng**, **Thùng tái chế Khuê Mỹ**, **Điểm thu gom Nguyễn Văn Linh**. Không còn tiền tố “Thùng mẫu” hoặc số VKU trong tên hiển thị. Snapshot điểm đã lưu/điểm dừng có tên legacy được làm mới khi hiển thị; giữ ID, ghi chú, tọa độ và tên người dùng đã sửa.

Số lượng vẫn là 12 điểm quanh VKU, 16 khu Ngũ Hành Sơn khác và 12 khu đô thị Đà Nẵng khác. Đây vẫn là **nguồn minh họa chưa xác minh**; đổi tên không biến các tọa độ thành thùng đã khảo sát. Điểm OSM vẫn dùng tag nguồn; điểm tự thêm, ghi nhận và ghi chú thuộc hồ sơ hiện tại.

Giữ phần sửa cử chỉ kéo/chạm/pinch/nhấn giữ và bộ chọn tọa độ. Ảnh nền dùng lại tile đang có trong lúc kéo, tải vùng cuối sau khi thả; lỗi nền không khóa việc chọn điểm. Tìm địa điểm có deadline 9 giây, cache theo độ phủ, hủy, cooldown và giữ dữ liệu trước khi nguồn lỗi.

**Nút Đăng nhập với Google bấm được** khi không có lượt đăng nhập đang xử lý. Trong Expo Go, thao tác mở hộp hướng dẫn cài GreenSteps iOS, không tải native module còn thiếu và không tạo phiên giả. Trên bản cài iOS phù hợp, nút gọi SDK rồi máy chủ xác minh ID token. Hai Google Client ID công khai đã cấu hình; Bundle ID là `com.greenlife.coursework`.

Expo xác nhận thư viện Google Sign-In dùng native code cần development build và [không hoạt động trong Expo Go](https://docs.expo.dev/guides/google-authentication/). Luồng nhận diện ảnh Gemini không phụ thuộc vào đăng nhập Google OAuth trong app.

## 3. Dữ liệu tài khoản và các chức năng kế thừa

- Lượt quét đã xác nhận, lịch sử, điểm tích lũy, số dư điểm và thống kê lấy từ hồ sơ đang dùng. Android/iOS lưu SQLite, web lưu IndexedDB; chưa đồng bộ cloud.
- Bảng xếp hạng có hồ sơ hiện tại và bốn người minh họa **Nhật Quang, Ka Bun, Bá Thiện, Chí Phước**. Điểm của hồ sơ hiện tại dùng tổng điểm tích lũy thật trên thiết bị; điểm của bốn người mẫu là số minh họa. `vule` là danh tính mặc định của hồ sơ trải nghiệm, không được dùng thay tên một tài khoản thật đã đăng nhập.
- Tiểu sử, bài viết/hội thoại mẫu và avatar minh họa là dữ liệu giao diện. Bài viết vẫn lưu cục bộ. Tin nhắn mới giữa tài khoản đăng ký được gửi/lưu trên máy chủ chung; hội thoại cũ không tự gửi lên server.
- Tài khoản local giữ kiểm tra email/mật khẩu, PBKDF2/salt, khôi phục và PIN. Tài khoản Google tách theo `sub`, không tự gộp theo email; mật khẩu do Google quản lý, PIN local chưa bật cho Google.
- Giữ ba trò chơi, quy tắc cộng điểm, phần thưởng minh họa, hoạt động, sổ tay, tin tức, thông báo cục bộ, ảnh và ghi âm. Trò chơi chưa có multiplayer qua mạng; phiếu quà chưa kết nối nhà cung cấp thật.
- Giữ icon thùng Figma và nút quét trắng/khung đen với đường lõm, khoảng đệm safe area cho thẻ và nút chỉ đường.

## 4. Tài khoản và tin nhắn bản 1.5.0

- Server cung cấp đăng ký/đăng nhập, khôi phục bằng mã, đổi mật khẩu, sửa tên/avatar, phiên có hạn và thu hồi. Mật khẩu/mã khôi phục được băm; server chỉ lưu hash bearer, không lưu token gốc.
- Người gửi lấy từ phiên đã xác thực. Tải hội thoại/tệp cần là người tham gia; không có URL tệp công khai. Gửi lại cùng mã không tạo bản sao.
- Có tìm tên không dấu/email đầy đủ, danh sách hội thoại, số chưa đọc, lịch sử phân trang, văn bản/ảnh/ghi âm, trạng thái gửi/đọc và lưu nháp theo tài khoản/người nhận/máy chủ.
- Poll khi foreground; dừng khi rời màn hình hoặc đổi phiên. Tin đã đọc dựa trên xác nhận của thiết bị người nhận, không tạo phản hồi hay trạng thái online giả.
- Token thiết bị lưu bằng SecureStore trên native, bộ nhớ theo origin trên web; không đưa vào public store/profile. Tài khoản cũ chỉ liên kết sau khi kiểm tra mật khẩu, không ghi đè tài khoản server trùng email.
- Khung chat bù safe area và dùng `KeyboardAvoidingView` cho iOS/Android, Android dùng resize. Web theo dõi visual viewport; ô nhập nhiều dòng có giới hạn chiều cao.
- DB mặc định `server/data/social.sqlite`, cấu hình qua `SOCIAL_DB_PATH`. Ảnh tối đa 3 MiB, ghi âm tối đa 6 MiB/120 giây theo metadata; tổng tệp 100 MiB/tài khoản. Server giữ dữ liệu khi khởi động lại; không tự chuyển sang bộ nhớ tạm nếu mở DB lỗi.

### Kiểm chứng bản 1.5.0

- `npm test` đạt **144 Node tests** cùng các kiểm tra cú pháp, native import, database, trò chơi và xác thực. Sau lỗi ghi âm được phát hiện bằng browser, bổ sung 2 bài kiểm tra MIME audio; chạy lại nhóm HTTP/media client và cursor đạt **14/14**, gồm cả 2 bài mới.
- Kiểm tra cú pháp nguồn cuối đạt **63 tệp**. Xuất bundle **Android, iOS và web thành công** từ source cuối. `expo install --check` ở chế độ offline khớp manifest SDK đã cài; không coi đó là kiểm tra phiên bản mới nhất qua mạng.
- Backend social có 12 nhóm kiểm tra: hai tài khoản/người thứ ba, giả mạo sender, retry đồng thời, lịch sử/đã đọc, quyền tải media, khôi phục và đổi mật khẩu, Google tách danh tính, hủy, persistence sau mở lại DB, token đã băm/hết hạn, CORS/giới hạn request.
- Client/store kiểm tra bằng hai StoreProvider độc lập và backend SQLite: giữ điểm **264**, avatar, lịch sử và PIN khi liên kết tài khoản cũ; không ghi đè mật khẩu server; hủy/đổi tài khoản; thu hồi bearer mới khi lưu thất bại; vẫn trả mã khôi phục mới khi server đã đổi nhưng DB thiết bị lỗi.
- Chromium **375 × 667**, hai browser context riêng với API HTTP và SQLite thật: đăng ký/đăng nhập, directory, số chưa đọc, văn bản hai chiều, tin gửi xen giữa GET và ACK, xác nhận đã đọc, gửi/nhận/xem ảnh, lưu bản nháp, ghi âm/gửi/tải/phát âm thanh, phản hồi bị mất sau commit không tạo tin trùng, ghi nhớ phiên và lịch sử sau reload. Không có JavaScript exception trong lượt cuối.
- Kiểm tra ghi âm trên browser dùng micro giả của Chromium để tạo bản ghi thật trong pipeline; không thay bằng dữ liệu hội thoại giả và không coi là nghiệm thu micro iPhone/Android.
- Ô nhập bốn dòng nằm trọn trong vùng **375 × 360** và visual viewport cao 360 px; đã xem screenshot để xác nhận không còn cắt dòng đầu. Đây là kiểm tra bố cục trình duyệt, **chưa phải bàn phím iOS/Android vật lý**.
- Kết quả quét kiểm tra bằng phản hồi cố định: lưu ý ngắn, không có nhãn nhà cung cấp/model; đổi nhựa sang hữu cơ đổi lưu ý và bỏ cảnh báo cũ; xác nhận cộng **5 điểm đúng một lần**. Không gọi lại API nhận diện thật trong bản cập nhật này.
- Đã quét các file nguồn dự kiến đưa vào Git và bundle: không chứa khóa API riêng. Cơ sở dữ liệu, phiên và `.env.local` không đưa vào bản commit.


### Kiểm chứng bản sửa giao diện 1.4.1 trước đó

- Kiểm tra cú pháp đạt cho 54 file nguồn; xuất web thành công.
- 40 kiểm tra liên quan về điểm, client/server nhận diện và client/gateway trò chuyện đã đạt. Kiểm tra health được cập nhật theo phiên bản 1.4.1 và chạy lại nhóm server đạt 8/8.
- Chromium 375 × 667: kết quả chỉ có tên vật/loại rác, không hiện nhãn nhà cung cấp/model hoặc nội dung lý do/hướng dẫn dài từ phản hồi. Kiểm tra ảnh chưa rõ và lỗi cấu hình dùng thông báo chung.
- Chọn ảnh chưa upload; bấm Quét mới gửi. Sửa vật liệu, lưu cộng 5 điểm một lần, đi bản đồ/quay lại và mở lịch sử vẫn đúng. Bản ghi lịch sử cũ có khối lượng được giữ nguyên; bản ghi mới không nhập hay đoán khối lượng.
- RecycleBot dùng nhãn chung; lời chào/lỗi có mã lỗi lưu từ bản cũ được hiển thị bằng chữ mới, nội dung người dùng viết được giữ nguyên.
- Kiểm tra giao diện dùng phản hồi API mô phỏng. Bản sửa chữ/giao diện này không gọi lại API thật hoặc nghiệm thu thiết bị native; kiểm chứng nền bên dưới vẫn được ghi đúng phiên bản.

### Kiểm chứng nền 1.4.0 trước bản sửa giao diện

| Nhóm | Kết quả đã ghi nhận |
| --- | --- |
| Toàn bộ kiểm tra tự động | `npm test` đạt **110 Node tests**, cùng các cổng kiểm tra syntax, native import, database, trò chơi và xác thực. |
| Server nhận diện | Trong bộ kiểm tra có **8 nhóm scan**: ảnh và giới hạn, cấu trúc multimodal/model/khóa, JSON đầu ra, ảnh chưa rõ, lỗi nhà cung cấp, hủy/deadline, HTTP/CORS/body limit/rate limit và upload chậm. |
| Client/chuẩn bị ảnh | Có **10 nhóm**: ảnh JPEG có giới hạn, ưu tiên Gemini, kết quả chưa rõ, model thật đăng ký, điều kiện dự phòng, phản hồi sai, hủy/timeout, chuẩn bị ảnh và dọn cache. |
| Hồi quy server liên quan | 7 nhóm gateway Gemini và 7 nhóm Google server đạt; giới hạn body chat/auth và xác minh Google được giữ. Các nhóm này nằm trong tổng kiểm tra ở trên. |
| Xuất bundle | Nguồn cuối xuất **Android, iOS và web thành công**. Đây là kết quả xuất bundle, không phải APK/IPA đã ký. |
| Giao diện Chromium | Đã kiểm tra ở **375 × 667** và **390 × 844**: Google mở hướng dẫn/link/đóng; điểm tích lũy và số dư tách đúng; xếp hạng, Giới thiệu và popup dùng cùng hồ sơ; tên thùng đã lưu trước đây được làm mới. |
| Luồng quét trên Chromium | Chọn ảnh chưa upload; nhấn Quét mới chuẩn bị JPEG thật và gọi endpoint thử nghiệm trả fixture. Sửa nhựa thành hữu cơ, xác nhận cộng 5 điểm một lần, xem lại ảnh/vật liệu/khối lượng; tổng điểm 264 → 269 nhất quán. Đã kiểm tra `uncertain`, `not_waste`, lỗi/thử lại, hủy/bỏ phản hồi muộn, chọn thủ công và lịch sử sau tải lại. |
| Một lượt Gemini thật | Dùng ảnh chai nhựa đi kèm dự án, model **`gemini-3.5-flash-lite`** trả `identified`, **Chai nước nhựa**, `plastic`, `high` trong khoảng **14,2 giây**. Chỉ là một kiểm tra kết nối và cấu trúc/kết quả cụ thể; chưa đo độ chính xác trên tập ảnh rác. |

Test tự động dùng ảnh tổng hợp và upstream/runtime mô phỏng để kiểm tra logic, giới hạn, timeout, hủy và điều kiện dự phòng. Kiểm tra luồng giao diện dùng phản hồi fixture để tái hiện các trạng thái. Lượt Gemini thật được chạy riêng; không dùng một ảnh thành công để tuyên bố accuracy hoặc khả năng hoạt động trên mọi thiết bị.

Kiểm tra phiên bản SDK trực tuyến của Expo bị timeout qua proxy môi trường; kiểm tra offline theo SDK đã cài báo phụ thuộc đang phù hợp. Kết quả offline không xác minh được danh sách phiên bản mới nhất từ Expo.

Camera, quyền ảnh và các hành vi native trên iPhone thật, cũng như consent/redirect đăng nhập Google thật, **chưa được nghiệm thu trên thiết bị người dùng**. Các kiểm tra browser và bundle không thay thế bước này.

## 5. Phạm vi còn cần kiểm chứng hoặc tích hợp thật

- Chưa có file model đã train và runtime thực tế của người dùng. Cần model, labels và mô tả preprocessing/output để kết nối; không coi callback dự phòng là một mô hình đã hoạt động.
- Chưa có benchmark nhận diện rác thực tế, đo accuracy hay xác nhận hoạt động trên mọi loại ảnh/máy ảnh. Các trường hợp ngoài 7 nhóm, ảnh lẫn nhiều vật và ảnh mờ vẫn cần người dùng kiểm tra.
- Camera, quyền ảnh, GPS, micro, lifecycle native và thông báo nền cần kiểm tra trên thiết bị thật. Export JavaScript/Hermes bundle không phải APK/IPA đã ký.
- Chưa tạo IPA hoặc đăng nhập Apple Developer; cần cài development build iOS và nghiệm thu consent/redirect Google thật bằng tài khoản/thiết bị người dùng.
- Nguồn Overpass từng từ chối IP môi trường kiểm tra; không đổi host để vượt chặn. Tốc độ và dữ liệu OSM thực tế phụ thuộc mạng/khu vực/dịch vụ; lớp địa điểm minh họa không thay thế kết quả OSM.
- Gateway chạy được trong LAN với phiên và phân quyền cho API tài khoản/tin nhắn. Chưa triển khai dịch vụ Internet, thông báo đẩy, nhóm chat, thoại/video trực tiếp hay đồng bộ toàn bộ hồ sơ/điểm. Dùng ngoài LAN cần gateway HTTPS chung, lưu trữ bền và cấu hình vận hành phù hợp; API nhận diện/bot giữ cơ chế bản trước.
- Khóa Gemini tiếp tục đọc từ `.env.local` riêng phía máy chủ, không nằm trong GitHub hay app bundle. Cấu hình đã điền trước vẫn dùng được; cập nhật bằng `npm ci` rồi `npm start -- --clear` theo [README](README.md).
