# Bình luận Cộng đồng

Giao diện hiển thị bong bóng bình luận, ảnh đại diện, tên, thời gian, lượt thích và nút Trả lời. Hỗ trợ trả lời một cấp, sửa/xóa bình luận của bản thân và xem thay đổi giữa các thiết bị.

Migration SQLite tự tạo `comment_likes` và thêm cột `comments.parent_id` mà không xóa bình luận cũ. Gửi `POST /api/social/commentlike` với `{id,liked}`; gửi `POST /api/social/comment` với `{action:'create',postId,text,parentId?}`. Mỗi tài khoản chỉ thích một lần; người dùng chỉ sửa/xóa bình luận do chính mình tạo.

Màn Cộng đồng tải lại các bình luận khi đang mở, mỗi 12 giây. Các thiết bị phải dùng chung máy chủ.
