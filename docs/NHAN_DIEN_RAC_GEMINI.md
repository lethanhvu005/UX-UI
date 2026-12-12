# Nhận diện rác bằng Gemini — GreenSteps 1.4.1

## 1. Cách sử dụng

Mở nút **Quét** ở giữa thanh điều hướng, rồi chụp ảnh hoặc chọn ảnh từ thư viện. App hiện ảnh xem trước. **Chỉ khi nhấn “Quét nhận diện”, ảnh mới được gửi để phân tích.** Việc chụp/chọn ảnh không tự gọi Gemini.

Luồng sử dụng:

1. **Chụp/chọn ảnh → xem trước → Quét nhận diện.** Trong lúc xử lý, app hiển thị trạng thái chờ và có nút **Dừng nhận diện**.
2. Khi nhận diện được một vật rõ và vật liệu được app hỗ trợ, app mở màn kết quả chỉ gồm **Tên vật** và **Loại rác**. Không hiển thị nhãn nhà cung cấp/model, lý do, hướng dẫn dài hoặc độ tin cậy; metadata API vẫn được giữ cho việc xử lý nội bộ.
3. Nếu ảnh mờ, có nhiều vật, không có rác cần phân loại hoặc vật ngoài nhóm hiện hỗ trợ, app giữ kết quả chưa rõ; bạn có thể chụp lại, chọn ảnh khác hoặc chọn vật liệu thủ công.
4. Kiểm tra tên vật và loại rác; dùng **Chọn lại vật liệu** nếu cần. Luồng mới không nhập hoặc đoán khối lượng; bản ghi cũ đã có khối lượng được giữ nguyên.
5. Nhấn **Xác nhận phân loại · +5 điểm** để lưu. Mỗi ID lượt phân loại chỉ được cộng điểm một lần. Chụp ảnh, gọi Gemini hoặc mở màn kết quả chưa cộng điểm.

Khi đổi ảnh, rời màn hoặc dừng nhận diện, yêu cầu hiện tại được hủy; phản hồi về muộn không thay kết quả của ảnh mới. Chọn thủ công vẫn dùng được khi không có Internet hoặc khi máy chủ không nhận diện được ảnh.

Kết quả AI là gợi ý để người dùng kiểm tra. `confidence` chỉ là mức định tính `high`, `medium`, `low`, không phải phần trăm độ chính xác đã được đo trên một bộ dữ liệu kiểm định.

## 2. Chạy trên máy của bạn

Dùng mã nguồn 1.4.1. Giữ file **`.env.local`** đã được cấu hình ở cùng cấp với `package.json`; file đã dùng cho bot vẫn dùng cho nhận diện ảnh, không cần khóa API khác.

Dừng terminal cũ bằng `Ctrl+C`, rồi chạy:

```powershell
npm ci
npm start -- --clear
```

`npm ci` cần chạy khi lấy bản 1.4.0 vì app có thêm thư viện xử lý ảnh. `npm start` khởi động gateway Node và Metro; giữ terminal mở khi sử dụng. Điện thoại và máy tính dùng cùng mạng Wi-Fi; gateway mặc định ở cổng **8787**. Nếu Metro hỏi dùng 8082 thay 8081, có thể chọn `Y`; đây là cổng phục vụ app, không đổi cổng gateway.

Các biến chính:

| Biến | Vai trò |
| --- | --- |
| `GEMINI_API_KEY` | Khóa riêng do máy chủ Node đọc |
| `GEMINI_MODEL` | Mặc định `gemini-3.5-flash-lite`, dùng chung cho bot và nhận diện ảnh |
| `API_PORT` | Mặc định `8787` |
| `EXPO_PUBLIC_API_URL` | Chỉ đặt khi dùng gateway riêng mà điện thoại truy cập được; không thêm `/api/scan` vào cuối |

App tự suy ra địa chỉ máy tính từ Metro khi chạy cùng LAN. Metro tunnel không tự chuyển tiếp gateway 8787. Nếu dùng mạng khác, cần gateway HTTPS và cấu hình URL tương ứng. Xem thêm [README](../README.md).

**Nhận diện bằng Gemini không yêu cầu đăng nhập tài khoản Google trong app.** Bạn có thể dùng hồ sơ cục bộ hoặc bản trải nghiệm. Nút đăng nhập Google là một luồng OAuth riêng; thư viện native này cần bản cài iOS development và không chạy trong Expo Go, theo [hướng dẫn Google authentication của Expo](https://docs.expo.dev/guides/google-authentication/). Xem [hướng dẫn cài iPhone](GOOGLE_DANG_NHAP_IOS.md).

## 3. Ảnh đi qua những bước nào?

App giữ ảnh gốc để xem trước/lưu lịch sử. Khi người dùng nhấn Quét, `scanImage.js` đọc ảnh được chọn trên thiết bị, giới hạn cạnh tối đa **1600 px**, tạo JPEG mới và kiểm tra kích thước tối đa **3 MiB**. Ảnh được mã hóa lại; app không gửi URI file, tên file, EXIF nguồn hoặc dữ liệu tài khoản cùng yêu cầu nhận diện.

Ảnh JPEG nhỏ được gửi tới **gateway GreenSteps**, rồi gateway gọi Google Gemini. Khóa API chỉ nằm ở gateway, không nằm trong JavaScript app, cấu hình Expo công khai hoặc GitHub. Không dùng biến `EXPO_PUBLIC_GEMINI_API_KEY`.

Gateway không lưu ảnh vào tệp hay ghi ảnh/khóa vào log. Khi bạn xác nhận lưu lượt phân loại, ứng dụng lưu ảnh lịch sử và một bản ghi kết quả nhỏ trong hồ sơ trên thiết bị. Bản ghi này có nguồn dự đoán, tên model, tên vật, vật liệu, lý do và hướng dẫn; không lưu riêng payload upload hoặc khóa API.

Google xác nhận [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) hỗ trợ đầu vào ảnh và structured outputs. Tích hợp dùng [generateContent REST](https://ai.google.dev/api/generate-content) với `inlineData`, `responseMimeType: application/json` và `responseJsonSchema`. Máy chủ vẫn kiểm tra dữ liệu trả về sau bước JSON schema.

## 4. Quy tắc ưu tiên Gemini và mô hình sẽ bổ sung

**Mọi kết quả Gemini hợp lệ đều được ưu tiên**, kể cả kết quả `uncertain` hoặc `not_waste`. App không gọi một mô hình khác để biến câu trả lời “chưa chắc” thành kết luận chắc chắn. Nếu Gemini có kết quả hợp lệ, mô hình dự phòng không được gọi.

Mô hình đã train chỉ được dùng khi:

- Thực sự có runtime/model được tải và đăng ký trong app.
- Gemini gặp lỗi dịch vụ, kết nối, timeout, cấu hình/khóa, giới hạn lượt gọi hoặc kết quả không đúng cấu trúc.
- Yêu cầu chưa bị người dùng hủy và vẫn còn trong thời gian xử lý cho phép.

Không chuyển sang mô hình dự phòng khi ảnh/yêu cầu không hợp lệ, ảnh quá lớn, bước chuẩn bị ảnh thất bại, nội dung bị chặn hoặc người dùng đã hủy. Nếu không có mô hình đăng ký, app báo lỗi phù hợp và cho thử lại/chọn thủ công; không tạo một kết quả giả.

**Hiện chưa có file mô hình đã train trong bản bàn giao.** Không có suy luận local từ ONNX/TFLite/PyTorch được tuyên bố đang hoạt động. Phần đã chuẩn bị là điểm tích hợp dưới đây.

### Hợp đồng đăng ký mô hình

File: [`src/services/trainedWasteModel.js`](../src/services/trainedWasteModel.js).

```js
const unregister = registerTrainedWasteModel({
  id: 'waste-model-v1',
  predict,
});
```

`id` dài 1–80 ký tự; bắt đầu bằng chữ/số, chỉ dùng chữ/số, dấu chấm, gạch dưới hoặc gạch ngang. `predict` phải là hàm của runtime đã tải model thật. Hàm đăng ký trả về `unregister()` để gỡ đúng đăng ký đó; không gỡ nhầm model mới được đăng ký sau.

Chữ ký của hàm dự đoán:

```js
predict(
  { photo: { uri }, image: { mimeType, data, width, height } },
  { signal, requestId }
)
```

Hàm này trả về hoặc resolve **đối tượng `result`** theo bảng ở phần API bên dưới, không trả cả envelope `{ provider, model, result }`. Adapter có trách nhiệm đọc tensor/kết quả của model thật và đổi nhãn sang các material ID GreenSteps. Dùng `signal` để dừng nếu runtime hỗ trợ; bên ngoài vẫn có deadline và bỏ phản hồi muộn nếu runtime không dừng được ngay.

Khi gửi model để tích hợp, cần kèm định dạng file, danh sách nhãn đúng thứ tự, kích thước input, thứ tự kênh màu, cách chuẩn hóa dữ liệu và thông tin output. Nếu file chỉ là weights/checkpoint, cần cả kiến trúc hoặc mã chạy tương ứng. Định dạng thực tế sẽ quyết định runtime và khả năng chạy trên bản cài hiện tại; chưa chọn runtime khi chưa có file.

Mô hình được đăng ký chỉ là dự phòng. Kết quả mô hình được lưu metadata `provider: trained-model`; giao diện vẫn chỉ hiển thị tên vật và loại rác, rồi chờ người dùng xác nhận trước khi lưu/cộng điểm.

## 5. API nhận diện

### Yêu cầu

`POST /api/scan`, `Content-Type: application/json`:

```json
{
  "requestId": "scan-unique-id:1",
  "image": {
    "mimeType": "image/jpeg",
    "data": "BASE64_CUA_ANH"
  }
}
```

Gateway nhận JPEG, PNG hoặc WebP dưới dạng base64 chuẩn và kiểm tra chữ ký định dạng; client hiện gửi JPEG đã xử lý. Không nhận URL ảnh để máy chủ tải về. `requestId` dài 1–100 ký tự, chỉ dùng chữ/số và `_.:-`.

### Phản hồi thành công

```json
{
  "requestId": "scan-unique-id:1",
  "provider": "gemini",
  "model": "gemini-3.5-flash-lite",
  "result": {
    "status": "identified",
    "itemName": "Vỏ chuối",
    "materialId": "organic",
    "confidence": "high",
    "reason": "Đặc điểm nhìn thấy phù hợp với vỏ thực phẩm.",
    "instructions": ["Tách khỏi bao bì nhựa."],
    "warnings": []
  }
}
```

Ví dụ trên minh họa cấu trúc, không phải kết quả đo độ chính xác.

| Trường | Giá trị/giới hạn |
| --- | --- |
| `status` | `identified`, `uncertain`, `not_waste` |
| `itemName` | Chuỗi không rỗng, tối đa 120 ký tự |
| `materialId` | `plastic`, `paper`, `glass`, `carton`, `organic`, `battery`, `clothes`, `unknown` |
| `confidence` | `high`, `medium`, `low` |
| `reason` | Chuỗi không rỗng, tối đa 600 ký tự |
| `instructions` | Tối đa 5 dòng; mỗi dòng tối đa 300 ký tự |
| `warnings` | Tối đa 4 dòng; mỗi dòng tối đa 300 ký tự |

Bảy material ID cụ thể tương ứng các nhóm ứng dụng hiện có. Vật ngoài các nhóm này có thể được nêu tên nhưng dùng `unknown`, không ép vào một nhóm sai. Kết quả `identified` với độ chắc chắn thấp hoặc vật liệu `unknown` được chuyển thành `uncertain`. Kết quả `uncertain`/`not_waste` không tự chọn vật liệu để cộng điểm.

### Giới hạn và thời gian chờ

| Bước | Giới hạn mặc định |
| --- | --- |
| Cạnh ảnh đã xử lý | 1600 px |
| Ảnh gửi lên, sau giải mã base64 | 3 MiB |
| JSON body `/api/scan` | 4 MiB + 16 KiB |
| Body các endpoint chat/Google auth | Giữ nguyên 128 KiB |
| Chuẩn bị ảnh phía app | Tối đa 12 giây, nằm trong deadline toàn lượt |
| App chờ gateway nhận diện | Tối đa 32 giây, nằm trong deadline toàn lượt |
| Toàn lượt phía app, gồm mô hình dự phòng | Tối đa 45 giây |
| Gateway nhận body upload | Tối đa 15 giây |
| Gateway gọi và đọc phản hồi Gemini | Tối đa 30 giây |

Các deadline được bảo vệ bằng race, nên phía gọi kết thúc ngay cả khi một adapter không phản ứng với abort. Không có retry Gemini tự động trong luồng này; người dùng chọn **Quét lại** nếu muốn gửi lượt mới.

Lỗi trả về theo dạng `{ "error": { "code": "…", "message": "…" } }`, có thể thêm `retryAfter` khi bị giới hạn. App xử lý các nhóm `INVALID_IMAGE`, `IMAGE_TOO_LARGE`, `INVALID_REQUEST`, `CONTENT_BLOCKED`, `TIMEOUT`, `CANCELLED`, lỗi khóa/quyền/model, `RATE_LIMITED`, `UPSTREAM_UNAVAILABLE`, `EMPTY_RESPONSE` và `BAD_RESPONSE`. Lỗi thô của nhà cung cấp, headers và dữ liệu ảnh không được đưa vào thông báo.

## 6. Dữ liệu cá nhân và phạm vi hiện tại

Lịch sử quét, điểm tích lũy, số dư điểm và biểu đồ lấy từ hồ sơ đang dùng trên thiết bị. Android/iOS dùng SQLite; web dùng IndexedDB. Bảng xếp hạng thể hiện hồ sơ hiện tại cùng **bốn người minh họa**: Nhật Quang, Ka Bun, Bá Thiện và Chí Phước. Phần điểm của hồ sơ hiện tại dùng tổng điểm tích lũy; điểm của bốn người còn lại là dữ liệu mẫu. Chưa có đồng bộ thành tích/cộng đồng giữa các điện thoại.

Tên 40 điểm thùng rác trên bản đồ đã đổi sang tên đường/khu vực, ví dụ “Thùng rác VKU – Trần Đại Nghĩa”. Nguồn các điểm này vẫn là minh họa, chưa xác minh ngoài thực tế. Nhận diện một vật trong ảnh không xác nhận một địa điểm trên bản đồ có tiếp nhận vật đó.

Nhận diện không tự lưu, không tự đăng bài, không tự đăng ký hoạt động hoặc đổi điểm thành quà. Các thao tác lưu/cộng điểm vẫn cần người dùng xác nhận.

## 7. Kiểm chứng và giới hạn

Các kiểm tra theo phần đã ghi nhận gồm **8 nhóm server scan** và **10 nhóm client/chuẩn bị ảnh/quy tắc ưu tiên**. Chúng dùng ảnh tổng hợp nhỏ và upstream/runtime mô phỏng để kiểm tra dữ liệu, giới hạn, timeout, hủy và ưu tiên Gemini; không phải benchmark độ chính xác nhận diện trên ảnh thực tế.

Nguồn tích hợp đã qua **110 Node tests**, xuất bundle Android/iOS/web và kiểm tra luồng giao diện trên Chromium. Đã gọi Gemini thật một lần với ảnh chai nhựa đi kèm dự án, nhận `identified`, `plastic`, `high` trong khoảng 14,2 giây. Chi tiết và giới hạn của từng kiểm tra có trong [trạng thái triển khai](../IMPLEMENTATION_STATUS.md).

Không suy ra khả năng hoạt động trên mọi iPhone từ việc xuất bundle hoặc chạy test trong môi trường phát triển. Camera, quyền ảnh, lifecycle native và Google OAuth vẫn cần nghiệm thu trên bản cài/thiết bị thật.
