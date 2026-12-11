# Bàn giao GreenSteps 1.2 — 11/12/2026

## Phạm vi

Hoàn thiện ba nhóm người dùng yêu cầu: bản đồ, trò chơi và RecycleBot gọi Gemini. Giữ 49 route, dữ liệu cục bộ và các tính năng từ bản 1.1.1. Giữ bản sửa lỗi wildcard import React Native gây crash Expo Go khi chạy development.

Chưa đối chiếu 100% toàn bộ frame Figma: canvas thiết kế không dựng được trong môi trường đối chiếu. Những phần mới dùng tài nguyên và phong cách hiện có, chưa được nghiệm thu từng pixel. Lịch sử bản trước nằm trong `reference/IMPLEMENTATION_STATUS_1.1.1.md`.

## 1. Bản đồ

Ảnh nền cũ được thay bằng viewport OpenStreetMap thật: kéo, pinch zoom, phóng to/thu nhỏ, marker, vị trí xuất phát/GPS và đường đi. Chỉ tải tile nhìn thấy, có attribution và cache HTTP.

- Truy vấn điểm thu gom qua Overpass theo khu vực, tối đa 5 km/100 điểm; có timeout, hủy, cache và thông báo khi nguồn từ chối.
- Vật liệu tiếp nhận lấy từ tag OSM, không suy ra một điểm nhận pin/nguy hại khi thiếu thông tin.
- Tìm địa chỉ bằng Photon để di chuyển bản đồ. Địa chỉ tìm thấy không tự trở thành điểm thu gom.
- Bản đồ/danh sách, lọc vật liệu/đã lưu, snapshot địa điểm, ghi chú cá nhân và liên kết nguồn OSM.
- Thêm/sửa/xóa điểm riêng, chọn tọa độ trên bản đồ, nhập tọa độ hoặc dùng GPS.
- Chọn xuất phát và tối đa ba điểm dừng; OSRM trả tuyến ô tô, khoảng cách, thời gian ước tính và các bước rẽ.
- Đi bộ/xe đạp/xe buýt và tùy chọn tránh đường dùng Google Maps. ETA ô tô trong app không gồm tình hình giao thông.
- Lỗi nguồn vẫn giữ bản đồ/điểm đã lưu và có tìm Google Maps/thêm điểm riêng.

File chính: `MapScreen.jsx`, `components/RecyclingMap.jsx`, `services/mapMath.js`, `services/mapNetwork.js`.

## 2. Trò chơi

### Sứ mệnh xanh

16 loại vật phẩm; mỗi vòng chọn tám món khác nhau, đủ bốn nhóm. Làm quen: một vòng không giới hạn thời gian. Thử thách: hai vòng/120 giây/năm lượt sai. Cao thủ: ba vòng/150 giây/ba lượt sai. Có giải thích lỗi, sửa lựa chọn, giữ lựa chọn đúng, điểm ván, đồng hồ, kết quả, kỷ lục, chơi lại và tạm dừng.

### XO

Chọn X/O, máy hoặc hai người cùng thiết bị. Máy có ba mức: ngẫu nhiên, tìm thắng/chặn và minimax. Máy đi trước khi người chơi chọn O. Có khóa lượt, đếm ngược, tạm dừng, đường thắng, kết quả và lịch sử. Đã sửa lỗi bàn 3×3 bị xuống hai cột ở màn hình 390 px.

### Đua vịt

Ba đường đua 40/55/70 nhịp chèo, tốc độ đối thủ khác nhau, animation, đích, thanh tiến độ, tốc độ chèo và đồng hồ. Có đếm ngược, tạm dừng, thắng/thua, điểm ván, kỷ lục và chơi lại. Kiểm tra thời gian ngay lúc chạm để không cho thắng muộn khi interval trễ.

### Phần chung

Khu trò chơi có tìm kiếm, lịch sử, kỷ lục và tiến độ thưởng trong ngày. Mỗi trò tối đa ba điểm/ngày, chống nhận trùng. Tự tạm dừng khi app vào nền. Lịch chơi tạo/sửa/xóa, chặn trùng, sắp tới/đã qua, thay/hủy nhắc lịch native. Kết quả lưu theo tài khoản. Chưa có multiplayer qua Internet.

File chính: `screens/Games.jsx`, `services/gameLogic.js`.

## 3. RecycleBot với Gemini thật

Model **`gemini-3.5-flash-lite`**. Luồng: app → gateway Node trên máy tính → Google Gemini → app. Khóa đọc từ `.env.local` trên máy chủ, không nằm trong mã app, URL, request client, state hoặc log. ZIP mã nguồn không kèm khóa; cấu hình riêng được giao ở file khác.

- Gemini là chế độ mặc định, có tên model và trạng thái máy chủ.
- Câu hỏi đi cùng ngữ cảnh Gemini trước đó, tối đa 20 tin/12.000 ký tự ở client.
- Sổ tay ngoại tuyến là chế độ riêng; nội dung sổ tay không gửi cho Gemini.
- Chờ, dừng, thử lại; lỗi mạng, timeout, khóa sai, quyền, quota, nội dung bị chặn và phản hồi rỗng.
- Thử lại giữ ID, không nhân đôi nội dung. Hủy khi đóng màn, đổi phiên hoặc xóa hội thoại; chặn phản hồi đến muộn.
- Lưu hội thoại, đọc giọng nói thiết bị, chia sẻ câu trả lời và báo phản hồi bị cắt.
- Gateway kiểm tra JSON/độ dài/role/model, CORS, giới hạn lượt gọi và số yêu cầu đồng thời; không chuyển tiếp lỗi thô có thông tin xác thực.
- `npm start`/`npm run web` tự chạy API và Expo; app tự lấy địa chỉ LAN. Tunnel cần API HTTPS riêng.

File chính: `screens/Chatbot.jsx`, `services/gemini.js`, `server/gemini.mjs`, `server/index.mjs`, `scripts/start-dev.cjs`.

## 4. Kiểm chứng

### Tự động

`npm test` kiểm tra cú pháp, native import/Fast Refresh, SQLite/migration, điểm/ngày/thống kê, trò chơi/sổ tay, tài khoản, bản đồ, client Gemini và gateway HTTP. Tất cả đạt trong lần chạy cuối.

- 41 file source app được parser kiểm tra.
- 613 nhánh XO ở cả hai bên; 300 vòng phân loại đủ nhóm/không trùng; chấm điểm, ba tốc độ vịt, kỷ lục và lịch.
- Bảy nhóm bản đồ: phép chiếu/pan/tile bounds, nguồn dữ liệu, cache/giới hạn, tuyến, địa chỉ, lỗi/timeout/abort và chia sẻ.
- Tám nhóm client Gemini: URL/LAN, context, hợp đồng API, health, lỗi, timeout/cancel và dữ liệu trả về.
- Bảy nhóm gateway: model/header, khóa không trong JSON, validation, lỗi Google, timeout/cancel, HTTP/CORS/quota và cấu hình riêng.
- Xuất bundle Android/iOS/web; đối chiếu dependency với SDK cài trong dự án. Bundle không phải APK/IPA.

### Giao diện Chromium 390 × 844

- Bản đồ: chín nhóm thao tác đạt, gồm kéo/zoom, điểm/chi tiết/lưu/ghi chú, chọn tọa độ, tuyến, tìm địa chỉ và lưu sau tải lại. Tile/API trong lượt kiểm tra UI là fixture có kiểm soát, không phải dữ liệu mẫu giao trong app.
- Trò chơi: mười nhóm đạt; thắng cả ba, điểm/chặn thưởng lặp, tạm dừng, hai vòng phân loại, thua do hết lượt, XO chọn O/bố cục 3×3, tạo/sửa/xóa lịch, giữ dữ liệu sau tải lại.
- Bot: tám nhóm qua gateway HTTP thật với Google mô phỏng, gồm context, sổ tay riêng, 429/thử lại, hủy, lỗi khóa, lưu và xóa khi đang chờ.
- Không có lỗi JavaScript chưa xử lý trong các lượt trên.

### Dịch vụ thật và khởi chạy

- **Gemini:** khóa gửi bằng văn bản gọi thành công 3.5 Flash-Lite. Kiểm tra thêm trọn luồng qua UI: gửi câu hỏi, nhận câu trả lời từ Google, hiển thị, tải lại còn hội thoại; request client không chứa khóa, không có lỗi JS.
- **Khởi chạy:** một lệnh mở được đồng thời gateway có cấu hình và Metro.
- **OSRM:** một yêu cầu tuyến với tọa độ kiểm thử Đà Nẵng thành công, có khoảng cách/thời gian.
- **Photon:** một yêu cầu địa chỉ thật thành công.
- **Overpass:** endpoint từ chối IP môi trường kiểm tra. Không đổi host để vượt chặn. Chưa xác nhận discovery thật thành công tại đây; app dùng mạng của người dùng và đã có xử lý từ chối.
- Tile công cộng không được tải tự động khi kiểm tra pan/zoom headless; dùng fixture theo chính sách dịch vụ.

## 5. Còn cần nghiệm thu

GPS, pinch/gesture, quyền, thông báo nền và Expo Go cần kiểm tra trên điện thoại thật. Nguồn cộng đồng có thể thiếu dữ liệu hoặc ngắt dịch vụ. Khi phát hành rộng cần nhà cung cấp bản đồ phù hợp và gateway Gemini HTTPS có xác thực người dùng.

Tài khoản, bài viết, hội thoại giữa người dùng, điểm và trò chơi vẫn lưu trên thiết bị. Camera phân loại vẫn chọn vật liệu thủ công; lần cập nhật này nối Gemini cho RecycleBot, chưa chuyển camera sang nhận diện ảnh.

## Nguồn

- https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite
- https://ai.google.dev/gemini-api/docs/api-key
- https://ai.google.dev/api/generate-content
- https://operations.osmfoundation.org/policies/tiles/
- https://github.com/Project-OSRM/osrm-backend/blob/master/docs/http.md
- https://github.com/komoot/photon
- https://wiki.openstreetmap.org/wiki/Tag:amenity%3Drecycling
