# Database Cộng đồng dùng chung – GreenSteps

## 1. File SQLite riêng, có thể chỉnh sửa bằng DB Browser

Khi chạy API GreenSteps phiên bản mới, máy chủ tự tạo **`server/data/community.sqlite`** nếu chưa có. Đây là database của Cộng đồng, **tách biệt** với `server/data/social.sqlite` (tài khoản, phiên đăng nhập và tin nhắn).

- Có thể đổi nơi lưu bằng `COMMUNITY_DB_PATH`, ví dụ: `COMMUNITY_DB_PATH=D:/GreenStepsData/community.sqlite`.
- Hai file ở **máy chủ API chung**, không phải trên từng điện thoại. Các điện thoại phải dùng **cùng EXPO_PUBLIC_API_URL** hoặc địa chỉ IP của cùng máy chủ.
- Database được tạo lần đầu khi API khởi động. `server/data/` bị loại khỏi Git nên **không có dữ liệu tài khoản hay bài viết riêng tư trong repo**.
- Nên dùng [DB Browser for SQLite](https://sqlitebrowser.org/) để xem/chỉnh sửa. Trên cùng máy đang chạy API, mở file `community.sqlite`, sửa trong **Browse Data**, sau đó bấm **Write Changes / Ghi thay đổi** để COMMIT.
- App **đọc dữ liệu từ database mỗi lần gọi API**, không cần build lại. Màn Cộng đồng tải lại khi mở và khoảng **12 giây/lần** khi app đang hoạt động, hoặc bấm **Làm mới bài viết**. Cửa sổ bình luận đang mở cũng kiểm tra lại sau khoảng 12 giây.
- Với ảnh, app sử dụng bộ nhớ đệm trong một phiên để giảm tải. Thay **dữ liệu nhị phân BLOB** của ảnh thủ công có thể cần mở lại màn hình/xóa bộ nhớ đệm để thấy thay đổi; cách chuẩn là tải ảnh qua ứng dụng.
- SQLite bật WAL; thao tác ghi bằng DB Browser phải được COMMIT. Nếu DB Browser đang giữ khóa ghi, API có thể phản hồi chậm hoặc báo lỗi đến khi khóa được nhả.

## 2. Các bảng

| Bảng | Ý nghĩa | Cột nên chỉnh thủ công |
|---|---|---|
| `posts` | Nội dung, người tạo, ngày tạo, quyền riêng tư | `text`, `name`, `place`, `feeling`, `privacy`, `edited_at` |
| `post_images` | Ảnh bài viết (BLOB JPEG/PNG/WEBP), vị trí ảnh trong bài | `position` (đổi thứ tự), không sửa ID/bytes tùy tiện |
| `comments` | Bình luận, người viết và thời gian | `text`, `edited_at` |
| `likes` | Mỗi cặp tài khoản/bài viết một lượt thích | Thêm/xóa bản ghi hợp lệ |

ID, `owner_id`, `client_id` và khóa ngoại nên **giữ nguyên** để không hỏng liên kết. `owner_id` trỏ tới tài khoản đã xác thực ở **database social.sqlite khác**. Vì là hai file tách biệt, SQLite không tạo khóa ngoại trực tiếp giữa chúng; quyền sở hữu được kiểm tra tại API.

Ví dụ khi muốn sửa nội dung một bài đã đăng qua DB Browser:

```sql
SELECT id, name, text, privacy, created_at
FROM posts ORDER BY seq DESC LIMIT 30;

UPDATE posts
SET text = 'Nội dung mới từ database',
    edited_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = 'post_<ID_THUC_TE>';
```

Thay `post_<ID_THUC_TE>` bằng ID thực tế ở bảng `posts` (dạng `post_` cộng 24 ký tự hex). Sau khi **Write Changes**, mở mục Cộng đồng trên các thiết bị hoặc bấm **Làm mới bài viết** để thấy nội dung mới.

## 3. Luồng API

Các endpoint dưới `/api/social/` dùng **Bearer session** hiện có của GreenSteps:

| Phương thức | Đường dẫn | Chức năng |
|---|---|---|
| GET | `posts?limit=40&before=<cursor>` | Danh sách bài công khai + bài của chính mình |
| POST | `posts` | Đăng bài |
| POST | `postedit` | Sửa bài của mình |
| POST | `postdelete` | Xóa bài của mình, cascade ảnh/bình luận/lượt thích |
| POST | `postimage` | Tải ảnh vào database (JPEG/PNG/WEBP, tối đa 3 MiB/ảnh) |
| GET | `postimage?id=cimg_...` | Tải ảnh với kiểm tra quyền xem |
| GET | `comments?postId=post_...` | Đọc bình luận |
| POST | `comment` | Thêm/sửa/xóa bình luận |
| POST | `like` | Đặt hoặc bỏ lượt thích; idempotent |

Giới hạn **9 ảnh/bài**, tối đa **60 MiB ảnh trên mỗi tài khoản** trong database Cộng đồng. Ảnh gửi qua JSON base64 với yêu cầu có bearer; token không nằm trong URL ảnh.

## 4. Quyền riêng tư và quyền sở hữu

- **Công khai**: các tài khoản đã đăng nhập cùng server có thể đọc bài, xem ảnh, thích và bình luận.
- **Chỉ mình tôi**: chỉ tác giả có thể đọc.
- **Bạn bè**: hiện **chỉ tác giả có thể đọc**, cho tới khi bổ sung danh sách quan hệ bạn bè xác thực trên server. Không tự động biến chế độ này thành công khai.
- Chỉ chủ bài được sửa/xóa bài; chỉ chủ bình luận được sửa/xóa bình luận. Chủ sở hữu được lấy từ phiên đã xác thực, **không tin ownerId mà ứng dụng gửi lên**.

## 5. Lưu ý triển khai nhiều thiết bị

**Hai điện thoại phải kết nối tới CÙNG một API / database**. Nếu mỗi máy tự chạy API riêng, mỗi máy sẽ có `community.sqlite` riêng và không đồng bộ.

Ví dụ chạy trong cùng mạng Wi-Fi:
1. Máy tính máy chủ chạy `npm start -- --clear` hoặc `npm run api`; cổng API mặc định `8787`.
2. App điện thoại kết nối máy chủ ở `http://<IP_LAN_MAY_CHU>:8787`, không phải `localhost`.
3. Đăng nhập **hai tài khoản khác nhau** trên hai điện thoại; A đăng bài Công khai, B mở Cộng đồng.
4. B thích/bình luận. A mở lại hoặc chờ đồng bộ; số lượt thích/bình luận sẽ cập nhật.
5. Với máy ở các mạng khác nhau, triển khai API bằng HTTPS và dùng chung URL qua `EXPO_PUBLIC_API_URL`.

**Bài viết cũ trên từng điện thoại** (trước khi chuyển sang DB chung) được giữ trong SQLite cục bộ để không mất dữ liệu, **chưa tự động công khai hoặc di chuyển** lên server. Cần nhập lại hoặc xây dựng chức năng di chuyển bài có xác nhận quyền riêng tư nếu muốn đăng chúng lên Cộng đồng chung.

## 6. Sao lưu và chạy test

Trước khi sửa trực tiếp file DB, **sao lưu** `community.sqlite`, `community.sqlite-wal`, `community.sqlite-shm` (nên dừng API và dùng công cụ SQLite backup để có ảnh chụp nhất quán). Không đưa file database có dữ liệu cá nhân lên GitHub.

```powershell
npm run test:community-server
npm test
```

Các test mô phỏng hai tài khoản, CRUD bài viết, upload/đọc ảnh, quyền sở hữu, bình luận, lượt thích, riêng tư và kiểm tra thay đổi SQL có thể đọc lại ngay qua API.

**Tình trạng kiểm chứng:** Đã bổ sung test vào repo, nhưng chưa chạy được trên môi trường của trợ lý do không tải được bản sao GitHub để thực thi Node. Cần chạy các lệnh trên với Node.js 22.13+ ở máy bạn trước khi dùng trong môi trường công khai.
