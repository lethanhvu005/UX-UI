# Điểm thu gom rác dùng chung (SQLite)

Máy chủ tự tạo `server/data/collection_points.sqlite` khi khởi động. Tất cả điện thoại phải kết nối cùng một gateway GreenSteps. Bản đồ tải `GET /api/collection-points` khi mở và làm mới mỗi 15 giây; nếu mất mạng giữ bản đã tải hoặc hiển thị điểm mẫu cũ.

## Bảng dữ liệu
- `collection_points`: mã, tên, địa chỉ, latitude, longitude, loại điểm, ghi chú, giờ hoạt động, verified/sample, thời gian cập nhật.
- `waste_types`: danh mục loại rác.
- `point_waste_types`: liên kết điểm với các loại rác tiếp nhận.
- `point_reports`, `point_images`: bảng dự phòng cho ghi nhận và ảnh điểm thu gom; chưa có giao diện upload công khai.

Lần tạo DB đầu tiên tự nhập 40 điểm mẫu từ dữ liệu cũ. Tất cả đều mang `sample=1`, `verified=0`, không phải địa điểm thu gom được xác minh. Không tự khôi phục điểm đã xóa khi server restart.

## Chỉnh trực tiếp DB
Dừng API hoặc sử dụng DB Browser for SQLite với thao tác Write Changes. Ví dụ:
```sql
UPDATE collection_points SET name='Điểm thu gom mới', updated_at=unixepoch()
WHERE id='demo-bin-vku-01';
SELECT id,name,latitude,longitude,verified FROM collection_points;
SELECT * FROM point_waste_types;
```
Khi thêm point mới qua SQL, thêm mã hợp lệ vào `collection_points` và tạo dòng trong `point_waste_types`. App thấy thay đổi ở lượt tải tiếp theo.

## API quản trị
GET `/api/collection-points` công khai (đọc) để bản đồ hoạt động không cần đăng nhập.

POST `/api/collection-points`, PUT/DELETE `/api/collection-points/:id` yêu cầu `Authorization: Bearer <COLLECTION_POINTS_ADMIN_TOKEN>`. Đặt khóa dài, ngẫu nhiên trong `.env.local` trên máy chủ; tuyệt đối không đưa khóa vào Expo hoặc GitHub. Nếu không cấu hình, chỉ được đọc, không được sửa bằng API.

POST/PUT body:
```json
{"name":"Điểm thu gom","addr":"Đà Nẵng","latitude":16.0,"longitude":108.2,"kind":"collection_point","materialIds":["organic"],"note":"Đã khảo sát","hours":"","verified":false,"sample":false}
```
Bổ sung `COLLECTION_POINTS_DB_PATH` nếu cần đổi nơi lưu file SQLite. Không đưa file DB có dữ liệu thật lên Git.

Lưu ý: API cho CRUD quản trị, chưa có giao diện admin trong app. Điểm do người dùng thêm trên điện thoại vẫn thuộc dữ liệu cục bộ, không tự được công khai lên server. Chỉ đánh dấu verified sau khi có bằng chứng xác minh.
