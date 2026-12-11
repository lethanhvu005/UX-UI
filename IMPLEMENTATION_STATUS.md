# Trạng thái triển khai GreenSteps 1.3 — 11/12/2026

## Phạm vi bản cập nhật

Bản 1.3 bổ sung **tìm thùng rác và điểm tiếp nhận theo vật liệu**. Mã nguồn này cập nhật dự án gốc v1.0, bao gồm các cải tiến 1.1, bản sửa khởi động Expo Go 1.1.1, bản đồ/trò chơi/Gemini của 1.2 và tính năng mới 1.3. Giữ 49 route và dữ liệu theo hồ sơ trên thiết bị.

Chưa xác nhận giống 100% toàn bộ Figma: canvas thiết kế chưa dựng được trong môi trường đối chiếu. Phần mới dùng tài nguyên và phong cách của dự án; chưa nghiệm thu từng frame, từng pixel.

- Chạy app và cấu hình Gemini: [README.md](README.md).
- Ý tưởng, cách sử dụng, mô hình dữ liệu và hướng phát triển: [Thùng rác trên bản đồ](docs/THUNG_RAC_TREN_BAN_DO.md).
- Kết quả bản trước: [Báo cáo 1.2](reference/IMPLEMENTATION_STATUS_1.2.md) và [Báo cáo 1.1.1](reference/IMPLEMENTATION_STATUS_1.1.1.md).

## 1. Đã triển khai trong 1.3

| Nhóm | Hành vi đã có |
|---|---|
| Icon địa điểm | Năm loại: thùng công cộng, thùng tái chế, trung tâm tái chế, điểm tập kết và điểm thu gom chưa rõ dạng. Màu là quy ước UI, không khẳng định màu thùng thực tế. |
| Nguồn OSM | Tìm `waste_basket`, `recycling`, `waste_disposal`; bán kính tối đa 5 km/100 địa điểm, cache, hủy yêu cầu và thông báo dữ liệu một phần. Loại mục bị hạn chế tiếp cận rõ ràng hoặc đã ngừng sử dụng. |
| Vật liệu | Chín nhóm: giấy, nhựa, thủy tinh, kim loại, hữu cơ, pin, điện tử, quần áo và rác thường. Giữ nhãn tiếp nhận cụ thể từ nguồn. |
| Tìm và lọc | Tìm không dấu theo tên, địa chỉ, vật liệu; hiểu các cụm như “chai nhựa”, “pin”, “thùng rác gần tôi”. Lọc loại địa điểm, vật liệu, khoảng cách, đã lưu, ghi nhận riêng; sắp xếp gần nhất hoặc tên. |
| Bản đồ và danh sách | Icon mở thẻ địa điểm; cụm điểm phóng to, các điểm trùng tọa độ có danh sách chọn riêng. Đồng bộ lựa chọn với danh sách và bộ lọc. |
| Vị trí | “Quanh tôi” dùng quyền GPS; “Tìm quanh đây” dùng khu vực bản đồ. Khoảng cách đường thẳng ghi rõ tính từ GPS, điểm xuất phát hay tâm bản đồ. |
| Điểm riêng | Thêm/sửa/xóa tên, địa chỉ, loại điểm, vật liệu, ghi chú và tọa độ. Chọn trên bản đồ, dùng GPS hoặc nhập tay; cho phép vật liệu “Chưa rõ”. |
| Ghi nhận | Có thể sử dụng, đầy, hỏng hoặc không còn; kèm thời gian, ghi chú và thao tác xóa. Lưu riêng theo hồ sơ, hiển thị “Bạn ghi nhận”. |
| Luồng kế thừa | Giữ tìm địa chỉ Photon, lưu địa điểm/ghi chú, liên kết nguồn OSM, tuyến ô tô OSRM, tối đa ba điểm dừng và mở Google Maps. |

### Quy tắc dữ liệu

Không tạo tọa độ, đánh giá, độ đầy hoặc giờ mở cửa để lấp dữ liệu thiếu. Thiếu tag tiếp nhận thì giữ **chưa rõ**; không suy khả năng nhận pin từ tên địa điểm, thùng thường hoặc nhóm nguy hại chung. Chất liệu làm thùng không được dùng làm bằng chứng về rác được nhận. Việc nhận thủy tinh/nhựa tại điểm đổ rác cũng không tự chứng minh nơi đó tái chế.

Địa chỉ tìm bằng Photon chưa phải điểm thu gom. Điểm do người dùng thêm không tự đăng lên OSM. Ghi nhận riêng không phải dữ liệu cảm biến, báo cáo cộng đồng hoặc xác nhận tình trạng hiện tại. Bản tải mới có thể cập nhật thông tin OSM đã lưu; ghi nhận riêng vẫn nằm tách biệt theo ID địa điểm.

## 2. Kiểm chứng bản 1.3

| Hạng mục | Kết quả ghi nhận |
|---|---|
| `npm test` | Đạt trong lượt chạy gần nhất: kiểm tra cú pháp 45 file source; hồi quy import native/Fast Refresh; SQLite/migration; tài khoản; điểm/ngày/thống kê; trò chơi/sổ tay; client Gemini và gateway. |
| Dữ liệu bản đồ | 14 nhóm đạt: dữ liệu OSM, loại trừ quyền truy cập, vật liệu chưa rõ, alias tiếng Việt, pin, legacy, lọc/radius/sort, ghi nhận, cache, tuyến, địa chỉ, lỗi và hủy yêu cầu. |
| Cụm marker | Năm nhóm đạt, gồm nhóm điểm và xử lý các địa điểm gần/trùng tọa độ. |
| Bundle | Android, iOS và web đã xuất thành công từ mã nguồn cuối, gồm các sửa lỗi GPS và popup cụm trên màn hình nhỏ. Bundle không phải APK/IPA. |
| Trình duyệt | 15 nhóm thao tác đã đạt, gồm địa điểm/vật liệu, GPS, ghi nhận/lưu sau tải lại, chỉ đường, lỗi nguồn và hủy yêu cầu. Không có lỗi JavaScript chưa xử lý. |
| Trường hợp lỗi và màn hình nhỏ | Từ chối GPS → chọn vị trí thủ công → vẽ đường đã đạt, không còn banner cũ che nút. Hủy ghi nhận và sửa/xóa từ khóa đang tìm đều đạt. Cả 390 × 844 và 375 × 667 có chip, nút chỉ đường và attribution bấm được. Cụm 5 địa điểm trùng tọa độ cuộn/chọn được từng điểm ở màn hình nhỏ. |

Các lượt kiểm tra bản đồ tự động/UI dùng **fixture có kiểm soát**, không phải dữ liệu giả được giao trong app. Không gọi Overpass trực tiếp trong đợt 1.3 vì dịch vụ đã từ chối IP môi trường; không đổi host để vượt chặn. Vì vậy chưa xác nhận lượt tìm địa điểm OSM thật thành công tại đây. Tile công cộng không được tải tự động trong kiểm thử headless.

Lần gọi Gemini thật thành công thuộc nghiệm thu **1.2**, được ghi trong báo cáo lưu trữ. Đợt bản đồ 1.3 không gọi thêm Google; các kiểm tra hồi quy bot/gateway dùng upstream mô phỏng. Khóa API không thuộc mã nguồn bàn giao; chỉ cấu hình phía máy chủ qua `.env.local` theo README.

## 3. Giới hạn và phần cần nghiệm thu tiếp

- Chưa kiểm thử bản 1.3 trên điện thoại thật: cần xác nhận Expo Go, GPS/quyền, pinch/gesture, nút Back, camera/micro và thông báo nền.
- Dữ liệu OSM có thể thiếu hoặc cũ; nguồn bản đồ công cộng có thể giới hạn truy cập. App giữ điểm đã lưu và cho tìm Google Maps hoặc thêm địa điểm riêng.
- Tài khoản, bài viết, hội thoại, điểm, địa điểm và ghi nhận vẫn lưu trên thiết bị; chưa có hệ thống đồng bộ/duyệt đóng góp cộng đồng hay cảm biến độ đầy.
- Ba trò chơi kế thừa 1.2 chạy cùng thiết bị/đấu máy; chưa có multiplayer trực tuyến. Camera chụp thật nhưng người dùng vẫn chọn vật liệu; chưa có nhận diện ảnh AI.
- Phát hành công khai cần dịch vụ bản đồ phù hợp và gateway Gemini HTTPS có xác thực. Thời gian tuyến ô tô trong app là ước tính, không gồm tình hình giao thông.
