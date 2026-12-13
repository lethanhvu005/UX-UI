# Kết bạn và hiển thị trạng thái hoạt động

Màn Bạn bè không hiển thị danh mục toàn bộ tài khoản hoặc nút hội thoại cũ. Người dùng nhập tên để tìm, gửi lời mời; chỉ khi người nhận chọn Đồng ý thì cặp tài khoản xuất hiện trong danh sách Bạn bè. Người nhận có thể Từ chối, người gửi có thể Hủy lời mời.

API xác thực phiên: GET /api/social/friends; POST /api/social/friend với {peerId, action:'send'|'accept'|'decline'|'cancel'|'remove'}; POST /api/social/presence. Mối quan hệ được lưu trong `social.sqlite.friendships`; thời điểm hoạt động trong `social_presence`. Mỗi 25 giây khi app ở foreground gửi heartbeat; chấm xanh nghĩa là server nhận heartbeat trong 65 giây vừa qua, không đảm bảo người đó đang nhìn màn hình. Màn Bạn bè tải mới mỗi 6 giây.

Không hiển thị email của tài khoản khác; tìm theo tên hoặc email cũ vẫn do backend hỗ trợ. Tin nhắn cũ không bị xóa.
