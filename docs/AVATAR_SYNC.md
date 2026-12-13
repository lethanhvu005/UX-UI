# Đồng bộ avatar GreenSteps

Khi người dùng đăng nhập và đổi ảnh đại diện từ thư viện, ứng dụng tải JPEG lên API media của máy chủ rồi lưu mã `avatar_...` vào hồ sơ trên `social.sqlite`. Không gửi đường dẫn file:// riêng của điện thoại sang các tài khoản khác.

Máy chủ chỉ cung cấp ảnh hiện đang được tài khoản chọn làm avatar qua GET `/api/social/avatar?id=avatar_...`, không cho phép truy cập media trò chuyện riêng tư. Thành phần `Img` hiển thị ảnh được tải từ server. Cập nhật hồ sơ cũng đồng bộ tên và avatar tới `posts` và `comments` trong `community.sqlite`. Màn Cộng đồng tải lại khoảng 12 giây một lần khi đang hoạt động.

Tài khoản demo vẫn dùng ảnh trên máy. Nếu đã chọn avatar cũ bằng file://, vào Chỉnh sửa hồ sơ và nhấn Lưu để tải ảnh lên máy chủ. Các thiết bị phải kết nối cùng API.

Ảnh được lưu dưới dạng BLOB trong SQLite, không đưa file database có dữ liệu cá nhân lên GitHub.
