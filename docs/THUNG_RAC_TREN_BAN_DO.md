# Tìm thùng rác quanh đây — GreenSteps 1.3.1

## Mục tiêu và hành trình sử dụng

Người dùng cần biết **mang vật đang có đến đâu**, biết nơi đó nằm ở đâu và có thể đi tới bằng cách nào. Một icon thùng rác cần dẫn tới tên, địa chỉ, vật liệu tiếp nhận, nguồn thông tin và chỉ đường.

Hành trình chính: mở bản đồ → dùng GPS hoặc chọn khu vực → tìm vật liệu → chọn địa điểm → kiểm tra thông tin → đi đến. Hành trình bổ sung: tìm thấy thùng chưa có trên bản đồ → thêm vị trí riêng → ghi lại tình trạng nhìn thấy → lưu để dùng lại.

## Phạm vi đã triển khai

| Phần | Hành vi trong bản 1.3.1 |
|---|---|
| Icon địa điểm | Thùng công cộng, thùng tái chế, trung tâm tái chế, điểm tập kết và điểm thu gom chưa rõ dạng |
| Vật liệu đặc biệt | Pin, điện tử, hữu cơ, quần áo có ký hiệu giúp nhận biết nhanh; thẻ chi tiết giữ đầy đủ các vật liệu đã biết |
| Gom cụm | Các điểm sát nhau hiện thành số; chạm để phóng to. Điểm trùng tọa độ vẫn có danh sách chọn riêng ở mức zoom tối đa |
| Tìm thùng | Tìm không dấu theo tên, địa chỉ và từ khóa vật liệu như chai nhựa, giấy, pin, lon kim loại |
| Tìm địa chỉ | Chế độ riêng dùng Photon; kết quả chỉ di chuyển bản đồ, không tự tạo một địa điểm thu gom |
| Bộ lọc | Loại địa điểm, 9 nhóm vật liệu, khoảng cách, đã lưu, ghi nhận cá nhân và sắp xếp gần nhất/tên |
| Quanh tôi | Xin vị trí khi người dùng bấm, lấy GPS rồi tìm đúng tọa độ vừa nhận |
| Quanh bản đồ | Tìm khu vực đang xem; không mặc định Đà Nẵng là vị trí của người dùng |
| Thêm địa điểm | Tên/địa chỉ/loại/vật liệu/giờ/ghi chú; chọn trên map, GPS hoặc nhập tọa độ; sửa/xóa về sau |
| Tình trạng cá nhân | Có thể sử dụng, đầy, hỏng, không còn tại đây; thời gian, ghi chú, cập nhật và xóa |
| Lưu và chỉ đường | Lưu snapshot địa điểm, chỉ đường ô tô trong app, mở Google Maps với phương tiện phù hợp; tối đa 3 điểm dừng |

Chín nhóm vật liệu là giấy, nhựa, thủy tinh, kim loại, hữu cơ, pin, điện tử, quần áo và rác thường. Các nhóm giúp tìm nơi có thông tin phù hợp; chúng không thay thế loại nhựa, loại pin hoặc điều kiện tiếp nhận cụ thể tại địa điểm.

## Quy tắc dữ liệu

### Tách loại thùng và vật liệu nhận

`kind` mô tả dạng địa điểm. `materialIds` mô tả vật liệu được biết là tiếp nhận. Thùng công cộng không mặc định nhận pin; trung tâm tái chế không mặc định nhận mọi vật liệu. Thiếu thông tin giữ mảng vật liệu rỗng và hiển thị **Chưa rõ vật liệu tiếp nhận**.

OSM dùng `amenity=waste_basket` cho thùng nhỏ, `amenity=recycling` cho địa điểm tái chế và `amenity=waste_disposal` cho nơi đổ/tập kết rác. `recycling_type` giúp phân biệt thùng và trung tâm. Chất liệu làm thùng (`material=*`) không phải loại rác thùng nhận. Nguồn: [waste_basket](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dwaste_basket), [recycling](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Drecycling), [waste_disposal](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dwaste_disposal).

Địa điểm có tag hạn chế tiếp cận rõ ràng hoặc đã bỏ/ngừng hoạt động không được đưa vào gợi ý công cộng. Không có tag truy cập không có nghĩa là đã xác minh được quyền đi vào; người dùng vẫn cần xem hướng dẫn tại nơi đó.

### Khoảng cách và tìm quanh đây

Bán kính tải dữ liệu có các mức 1, 3 và 5 km (mặc định 1 km), tối đa 100 địa điểm/lần. Dữ liệu được cache 5 phút; nút tìm không tải lặp liên tục. Nếu chạm giới hạn, app đánh dấu dữ liệu một phần. Bộ lọc khoảng cách chỉ áp dụng trên những địa điểm đã tải hoặc đã lưu.

Khoảng cách trong thẻ và bộ lọc là đường chim bay. Nhãn chỉ rõ đang tính từ GPS, điểm xuất phát được chọn hoặc tâm bản đồ. Khoảng cách/thời gian tuyến ô tô từ OSRM là kết quả riêng; chưa gồm tình hình giao thông trực tiếp.

### Phân biệt dữ liệu nguồn và ghi nhận riêng

Địa điểm từ OSM giữ ID/URL nguồn. Địa điểm tự thêm giữ `source: custom`. Ghi nhận tình trạng nằm trong `binObservations[placeId]`, gồm `status`, `observedAt`, `note`. Giao diện dùng nhãn **Bạn ghi nhận** và hiển thị thời gian.

Ghi nhận không đổi dữ liệu OSM, không được gửi cho người khác và không có nghĩa thùng vẫn giữ tình trạng đó ở hiện tại. Khi xóa ghi nhận, app trở lại trạng thái chưa ghi nhận; không tự chuyển thành còn chỗ.

Tất cả địa điểm riêng, điểm đã lưu, ghi nhận và ghi chú thuộc hồ sơ hiện tại trên thiết bị. Chúng không đồng bộ sang điện thoại khác. Khi tìm vùng mới, địa điểm đã lưu và snapshot điểm dừng vẫn được giữ. Sửa/xóa địa điểm riêng cập nhật cả snapshot liên quan.

### Lớp minh họa Đà Nẵng

`src/data/sampleBins.js` chứa 40 điểm có ID ổn định, `source: demo`, `sample: true`, `verified: false`. Trong đó 12 quanh VKU, 16 khu Ngũ Hành Sơn khác và 12 khu đô thị Đà Nẵng khác. Vị trí/giờ/vật liệu được gắn nhãn minh họa, không xác nhận khả năng bỏ rác thực tế; không tạo mẫu nhận pin hay điện tử. Đây là lớp dữ liệu được yêu cầu riêng, không được dùng thay một phản hồi OSM lỗi hoặc trống.

Tên hiển thị dùng loại địa điểm và tên đường/khu vực, chẳng hạn **Thùng rác VKU – Trần Đại Nghĩa**, **Thùng rác Bạch Đằng**, **Thùng tái chế Khuê Mỹ** và **Điểm thu gom Nguyễn Văn Linh**. Không gắn tiền tố “Thùng mẫu” hoặc số thứ tự VKU vào tên. Nhãn nguồn minh họa và tình trạng chưa xác minh nằm ở thông tin địa điểm; ID giữ nguyên để bảo toàn điểm đã lưu, điểm dừng và ghi nhận riêng. Snapshot có tên cũ được cập nhật khi hiển thị; tên đã tự sửa và các trường khác được giữ nguyên, không cần xóa dữ liệu app.

Các nút vùng chỉ di chuyển bản đồ, không coi tọa độ VKU là vị trí GPS của người dùng. Lớp mẫu hiện ngay khi mở màn hình, có thể tắt và lưu tùy chọn theo hồ sơ. Không tự chép 40 điểm vào dữ liệu cá nhân; chỉ lưu snapshot khi người dùng bấm lưu. Mục Đã lưu vẫn xem các điểm mẫu đã lưu dù lớp mẫu bị tắt.

### Chọn tọa độ và thời gian chờ

Bấm **Thêm** mở bộ chọn vị trí trước biểu mẫu. Kéo hoặc chạm chọn điểm; chụm hai ngón zoom quanh điểm đang chạm. Tọa độ xem trước cập nhật trong lúc kéo, xác nhận dùng tọa độ mới nhất. Nhấn giữ bản đồ chính khoảng 0,55 giây mở biểu mẫu tại điểm đó. Nút dịch bốn hướng và nhập tọa độ là đường thao tác bổ sung.

Cử chỉ giữ nguyên tập ảnh nền đang hiển thị, chỉ dịch/thu phóng chúng; sau khi thả tay khoảng 120 ms mới yêu cầu các ô thuộc vùng cuối. Không tải ô ngoài màn hình. Lỗi ảnh nền không khóa thao tác chọn điểm.

Dịch vụ địa điểm giới hạn chờ 9 giây, địa chỉ 6 giây, tuyến 8 giây; deadline vẫn có hiệu lực khi transport bỏ qua abort. Có hủy yêu cầu và cooldown theo lỗi/Retry-After. Cache giữ thời điểm tải gốc, tính độ phủ thật khi tái dùng vùng gần; dữ liệu không đủ vùng được ghi một phần. Không đổi endpoint hoặc tự retry khi nguồn từ chối.

## Các tình huống đã xử lý

- Không có điểm: cho đổi vùng/bán kính, tìm trên Google Maps hoặc thêm địa điểm mình biết.
- Không có quyền GPS: bản đồ vẫn dùng được; biểu mẫu có thể chọn tọa độ bằng tay và hiển thị lỗi GPS ngay trong biểu mẫu.
- Nguồn dữ liệu từ chối, timeout hoặc JSON sai: báo lỗi, giữ dữ liệu đã có, không bổ sung điểm mẫu để giả kết quả.
- Nhập từ khóa mới khi tìm địa chỉ đang chờ: hủy yêu cầu cũ, không để kết quả cũ xuất hiện lại.
- Mở chi tiết trong lúc đang tải địa điểm: phản hồi đến sau không xóa điểm đang xem.
- Dùng GPS trong biểu mẫu rồi hủy: không tự đổi điểm xuất phát của lộ trình.
- Thùng ở cùng tọa độ: có bộ chọn thành viên cụm, tránh che mất một địa điểm.
- Lưu địa điểm thất bại rồi thử lại: giữ ID của phiên biểu mẫu, cập nhật cùng bản ghi thay vì thêm bản trùng.
- Bộ lọc không được tự xóa khi tải khu vực mới.

## Hướng phát triển tiếp theo — chưa triển khai

### 1. Bản đồ cộng đồng có kiểm duyệt

Cần backend và tài khoản đồng bộ để người dùng gửi vị trí, ảnh, loại vật liệu và nhận xét. Địa điểm mới nên ở trạng thái chờ xác minh; các báo cáo trùng tọa độ/tên được hợp nhất có kiểm soát. Có lịch sử sửa, người xác minh, phản hồi và xử lý báo cáo sai.

Nên lưu thời điểm quan sát và thời điểm xác minh riêng. Một báo cáo “đầy” hôm qua không đủ để hiện “đầy” hôm nay như thông tin hiện tại. Có thể làm nhạt ghi nhận cũ và khuyến khích xác nhận lại khi có người đến.

### 2. Dữ liệu đơn vị thu gom

Kết nối trường học, siêu thị, công ty môi trường hoặc đơn vị thu gom để bổ sung địa chỉ, lịch nhận, hotline, điều kiện tiếp nhận và người chịu trách nhiệm cập nhật. Phân biệt thông tin do đơn vị xác nhận với thông tin do cộng đồng báo.

### 3. Đề xuất nơi phù hợp với vật đang có

Từ màn phân loại hoặc RecycleBot, gửi loại vật liệu đã xác nhận sang bản đồ. Xếp hạng dựa trên khả năng tiếp nhận đã biết, khoảng cách, giờ có dữ liệu và mức độ mới của xác minh. Không chọn thùng thường làm phương án thay thế cho pin hoặc rác nguy hại khi không tìm được điểm thích hợp.

### 4. Tình trạng trực tiếp và lộ trình thu gom

Muốn hiển thị phần trăm đầy hoặc thời gian xe đến cần dữ liệu thật từ cảm biến/đơn vị vận hành. Khi có nguồn đó, bổ sung thời điểm cập nhật, trạng thái mất kết nối và ngưỡng dữ liệu cũ. Sau đó mới phát triển tối ưu lộ trình nhiều thùng cho đội thu gom.

### 5. Điểm thưởng đóng góp

Có thể thưởng cho địa điểm hoặc lần xác minh đã được duyệt; cần chống gửi lặp, kiểm tra ảnh/vị trí phù hợp, giới hạn lượt và cơ chế thu hồi báo cáo sai. Bản 1.3 chưa cộng điểm cho việc thêm thùng hay báo tình trạng.

## Kiểm chứng và giới hạn

Các bài test thuần dữ liệu chạy bằng `npm run test:map`, `npm run test:map-interaction`, `npm run test:sample-bins` và `npm run test:clusters`. Kiểm tra trình duyệt dùng tile và API mô phỏng có kiểm soát để tái hiện vật liệu, cụm trùng tọa độ, lỗi nguồn và GPS; các fixture API kiểm thử này không nằm trong dữ liệu phát hành. Lớp 40 điểm mẫu nêu trên là tính năng riêng được gắn nhãn trong app.

Môi trường kiểm tra bị nguồn Overpass từ chối IP nên chưa xác nhận tải địa điểm thật thành công ở đây. Không đổi endpoint để vượt chặn. Khi chạy trên thiết bị, ứng dụng dùng mạng của người dùng; khả năng tìm thấy thùng phụ thuộc dữ liệu OSM và tình trạng dịch vụ. GPS, gesture và quyền native còn cần nghiệm thu trên điện thoại thật.

### Khắc phục tải bản đồ trên iOS

- Nền bản đồ được yêu cầu ngay khi có kích thước hiển thị. Các ảnh tile đang xem có giới hạn chờ 10 giây; nút Tải lại chỉ yêu cầu các tile thất bại, không tạo URL phá bộ nhớ đệm. Không tải trước khu vực ngoài màn hình. Nhà cung cấp OSM công cộng không bảo đảm luôn khả dụng.
- Điểm thu gom vẫn hiển thị từ snapshot gần nhất hoặc dữ liệu mẫu khi máy chủ không phản hồi. Yêu cầu API có thời hạn chờ và chỉ lên lịch lần tiếp theo sau khi lần hiện tại kết thúc.
- Khi người dùng bấm Quanh tôi, iOS có thể sử dụng vị trí gần nhất tối đa 15 giây, độ chính xác trong 100 m; nếu không có, yêu cầu GPS mới với thời hạn chờ 12 giây.
- Expo Go: kiểm tra quyền Vị trí khi dùng ứng dụng, quyền Mạng cục bộ (khi API chạy LAN) và kết nối Internet. Không dùng localhost để trỏ iPhone tới máy tính. Kiểm tra `http://IP_MAY_TINH:8787/api/health` trên Safari. Tile bản đồ cần HTTPS và Internet, độc lập với API nội bộ.
- Giữ URL OSM mặc định, nhận diện ứng dụng bằng User-Agent, attribution và cơ chế cache mặc định của nền tảng. Nếu cần nguồn tile khác cho triển khai chính thức, cấu hình `EXPO_PUBLIC_MAP_TILE_URL` với dịch vụ được phép và attribution phù hợp, không đổi máy chủ để vượt chặn.
