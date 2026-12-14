# Quản trị GreenSteps (Admin)

Các thao tác quản trị dùng tài khoản GreenSteps đang đăng nhập. Máy chủ xác thực phiên hiện tại, kiểm tra vai trò `admin` trong `social.sqlite.social_accounts.role`, sau đó mới xử lý yêu cầu. Người dùng thường không thể đổi vai trò hoặc tự mở quyền quản trị.

## Khởi tạo Admin đầu tiên

1. Chạy `git pull origin main`, `npm ci`.
2. Trong `.env.local` **trên máy chủ**, đặt `ADMIN_BOOTSTRAP_TOKEN` là chuỗi bí mật ngẫu nhiên **ít nhất 32 ký tự**. Tuyệt đối không đưa vào `EXPO_PUBLIC_*` hoặc commit.
3. Khởi động lại bằng `npm start -- --clear`.
4. Đăng ký/đăng nhập tài khoản bạn sẽ dùng làm quản trị viên.
5. Mở **Cài đặt → Quản trị GreenSteps**, nhập khóa khởi tạo, chọn **Kích hoạt tài khoản Admin**.
6. Khóa chỉ sử dụng được khi chưa có tài khoản Admin nào. Sau khi thiết lập, xóa `ADMIN_BOOTSTRAP_TOKEN` khỏi môi trường máy chủ và khởi động lại. Admin có thể cấp quyền cho tài khoản khác trong tab Phân quyền.

Không có tài khoản/mật khẩu admin mặc định. Không cấp quyền cho người dùng chỉ vì email hoặc tên trùng người quản trị.

## API

- `GET /api/admin/me`: quyền phiên.
- `POST /api/admin/bootstrap`: lần đầu với `{setupToken}` và Bearer phiên.
- `GET /api/admin/dashboard`: người dùng, Admin, bài viết, bình luận, địa điểm, nội dung và số lượt **nhận diện AI thành công trên máy chủ**.
- `GET /api/admin/users?q=...`, `POST /api/admin/user` với `{id,blocked}` hoặc `{id,role:'admin'|'user'}`.
- `GET /api/admin/posts`, `GET /api/admin/comments`, `POST /api/admin/moderate` với `{kind:'posts'|'comments',id}`.
- `GET /api/admin/points`, `POST /api/admin/points` với `{action:'create'|'update'|'delete',id?,point?}`.
- `GET /api/admin/content`, `POST /api/admin/content` với `{action:'create'|'update'|'delete',id?,item?}`.
- `GET /api/catalog`: công khai danh mục đã xuất bản cho màn Tin tức, Sổ tay, Phần thưởng.

## Database

- `social.sqlite`: vai trò `user/admin`, trạng thái khóa; khóa tài khoản thu hồi phiên cũ.
- `community.sqlite`: nội dung được kiểm duyệt; xóa theo ID.
- `collection_points.sqlite`: tọa độ và loại rác tiếp nhận.
- `content.sqlite`: danh mục quản lý và số lượt yêu cầu nhận diện AI thành công.

Nội dung gốc của app được nhập vào `content.sqlite` đúng một lần; những thay đổi sau đó không bị khôi phục khi restart. App tải lại danh mục khi mở màn và kiểm tra mỗi 30 giây. Khi API tạm mất mạng, nội dung đã tải trước đó hoặc danh mục ban đầu có thể được sử dụng.

**Giới hạn thống kê:** số lượt nhận diện AI trên server khác với số lượt **đã xác nhận phân loại** trên từng điện thoại; điểm và lịch sử quét vẫn được lưu cục bộ. Vì vậy Dashboard chưa thể tính tổng số lượt phân loại đã xác nhận, tổng điểm và các lượt đổi quà toàn hệ thống.

Thử các API bằng `npm run test:admin`. Sao lưu SQLite trước khi thao tác xóa dữ liệu thật. Chỉ bật máy chủ API trên mạng tin cậy hoặc bảo vệ HTTPS khi đưa ra Internet.
