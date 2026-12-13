export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
export const MAX_MESSAGES = 24;
export const MAX_HISTORY_CHARS = 32000;

export class ApiError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    this.status = status;
    this.code = code;
    if (Number.isFinite(retryAfter)) this.retryAfter = Math.max(1, Math.min(3600, Math.ceil(retryAfter)));
  }
}

export function validateChat(body) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.messages) || !body.messages.length || body.messages.length > MAX_MESSAGES) {
    throw new ApiError(400, 'INVALID_REQUEST', 'Gửi từ 1 đến 24 tin nhắn để bắt đầu hội thoại.');
  }
  if (typeof body.requestId !== 'string' || !/^[a-zA-Z0-9_.:-]{1,100}$/.test(body.requestId)) {
    throw new ApiError(400, 'INVALID_REQUEST', 'Mã yêu cầu không hợp lệ. Hãy gửi lại câu hỏi.');
  }
  let total = 0;
  const messages = body.messages.map(item => {
    if (!item || !['user', 'model'].includes(item.role) || typeof item.text !== 'string') throw new ApiError(400, 'INVALID_REQUEST', 'Nội dung hội thoại không hợp lệ.');
    const text = item.text.trim();
    if (!text || text.length > 6000) throw new ApiError(400, 'INVALID_REQUEST', 'Mỗi tin nhắn cần có nội dung và tối đa 6.000 ký tự.');
    total += text.length;
    return { role: item.role, parts: [{ text }] };
  });
  if (total > MAX_HISTORY_CHARS) throw new ApiError(413, 'INVALID_REQUEST', 'Hội thoại quá dài. Hãy bắt đầu cuộc trò chuyện mới.');
  while (messages[0]?.role === 'model') messages.shift();
  if (!messages.length || messages.at(-1).role !== 'user') throw new ApiError(400, 'INVALID_REQUEST', 'Tin cuối cần là câu hỏi của bạn.');
  return { contents: messages, requestId: body.requestId };
}

const SYSTEM_INSTRUCTION = `Bạn là RecycleBot, trợ lý tiếng Việt của ứng dụng GreenSteps.
Ưu tiên giúp phân loại rác, tái sử dụng, tái chế, giảm rác và giải thích cách dùng ứng dụng. Trả lời đúng câu hỏi, tự nhiên, ngắn gọn và dễ hiểu; câu hỏi thông thường vẫn được hỗ trợ.
Dùng văn bản thuần, đi thẳng vào câu trả lời, chỉ liệt kê bước cần làm; tránh chào hỏi, câu đệm, nhắc lại câu hỏi, lời kết và cảnh báo chung lặp đi lặp lại. Chỉ nêu lưu ý khi thực sự liên quan câu hỏi và cần để tránh phân loại hoặc xử lý sai. Không dùng bảng Markdown hay cú pháp in đậm vì ứng dụng hiển thị văn bản thuần.
Đối với pin, điện tử, hóa chất, vật sắc nhọn và rác y tế, nêu cách lưu giữ an toàn, đưa đến điểm thu gom phù hợp; không chỉ người dùng đốt, tháo pin hoặc trộn chất nguy hiểm. Màu thùng và loại rác được nhận tùy địa phương, không khẳng định một màu thùng dùng ở mọi nơi.
Không tự bịa địa chỉ, giờ mở cửa, khoảng cách, đánh giá, nguồn trích dẫn hoặc dữ liệu thời gian thực. Nếu cần vị trí, hỏi khu vực hoặc hướng dẫn mở mục Bản đồ trong app. Bạn không có quyền truy cập GPS, tài khoản, điểm, camera hay dữ liệu cá nhân khác; không nói đã đổi điểm, đặt lịch, gửi tin hoặc phân loại ảnh khi chưa được cung cấp.
Nếu không chắc, nói rõ và đề xuất cách kiểm tra. Không nhắc đến khóa API hoặc cấu hình nội bộ trừ khi người dùng hỏi cách xử lý lỗi kết nối.`;

function retrySeconds(response) {
  const value = response.headers?.get?.('retry-after');
  const seconds = Number(value);
  if (value && Number.isFinite(seconds)) return seconds;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(1, (date - Date.now()) / 1000) : 30;
}

function upstreamError(response, payload) {
  const status = response.status;
  const code = payload?.error?.status;
  if (status === 401 || code === 'UNAUTHENTICATED' || (status === 400 && /api.?key/i.test(payload?.error?.message ?? ''))) {
    return new ApiError(401, 'AUTH_FAILED', 'Dịch vụ trò chuyện chưa chấp nhận khóa truy cập. Kiểm tra cấu hình riêng rồi khởi động lại máy chủ.');
  }
  if (status === 403) return new ApiError(403, 'PERMISSION_DENIED', 'Khóa hiện chưa có quyền gọi dịch vụ trò chuyện. Kiểm tra quyền truy cập của máy chủ.');
  if (status === 404) return new ApiError(404, 'MODEL_NOT_FOUND', 'Máy chủ hiện chưa truy cập được dịch vụ trò chuyện đã cấu hình.');
  if (status === 429) return new ApiError(429, 'RATE_LIMITED', 'Dịch vụ trò chuyện đang giới hạn lượt gọi hoặc đã hết hạn mức. Chờ một chút rồi thử lại.', retrySeconds(response));
  return new ApiError(502, 'UPSTREAM_UNAVAILABLE', 'Trợ lý chưa trả lời được lúc này. Hãy thử lại sau.');
}

export async function generateReply(body, { apiKey, model = DEFAULT_MODEL, fetchImpl = globalThis.fetch, timeoutMs = 30000, signal } = {}) {
  const { contents, requestId } = validateChat(body);
  if (!apiKey?.trim()) throw new ApiError(503, 'KEY_MISSING', 'Máy chủ chưa có khóa dịch vụ trò chuyện. Kiểm tra cấu hình riêng rồi khởi động lại.');
  if (!/^gemini-[a-zA-Z0-9.-]{1,90}$/.test(model)) throw new ApiError(500, 'MODEL_NOT_FOUND', 'Tên model trên máy chủ không hợp lệ.');
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey.trim() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] }, contents,
        generationConfig: { temperature: 0.45, maxOutputTokens: 1800 },
      }),
      signal: controller.signal,
    });
    const raw = await response.text();
    if (raw.length > 1000000) throw new ApiError(502, 'UPSTREAM_UNAVAILABLE', 'Câu trả lời quá dài. Hãy thử câu hỏi ngắn hơn.');
    let payload;
    try { payload = JSON.parse(raw); }
    catch { throw new ApiError(502, 'UPSTREAM_UNAVAILABLE', 'Dịch vụ trò chuyện trả về dữ liệu không hợp lệ.'); }
    if (!response.ok) throw upstreamError(response, payload);
    const candidate = payload.candidates?.[0];
    if (payload.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST'].includes(candidate?.finishReason)) {
      throw new ApiError(422, 'CONTENT_BLOCKED', 'Trợ lý không trả lời được nội dung này. Bạn hãy diễn đạt lại câu hỏi.');
    }
    const text = (candidate?.content?.parts ?? []).filter(part => !part.thought && typeof part.text === 'string').map(part => part.text).join('').trim();
    if (!text) throw new ApiError(502, 'EMPTY_RESPONSE', 'Trợ lý chưa trả về nội dung. Hãy thử lại câu hỏi.');
    return { text, model, requestId, truncated: candidate?.finishReason === 'MAX_TOKENS' };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (timedOut) throw new ApiError(504, 'TIMEOUT', 'Trợ lý phản hồi quá lâu. Hãy kiểm tra mạng rồi thử lại.');
    if (signal?.aborted) throw new ApiError(499, 'CANCELLED', 'Đã dừng câu trả lời.');
    // Never forward raw fetch errors: request headers may contain credentials.
    throw new ApiError(502, 'UPSTREAM_UNAVAILABLE', 'Không kết nối được dịch vụ trò chuyện. Kiểm tra Internet trên máy đang chạy máy chủ.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
