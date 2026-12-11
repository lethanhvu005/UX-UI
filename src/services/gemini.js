// The mobile/web client talks only to the GreenSteps gateway. The Gemini API
// key stays on that server and is never part of the JavaScript app bundle.
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_LABEL = 'Gemini 3.5 Flash-Lite';
const API_PORT = 8787;
const MAX_CONTEXT_CHARS = 12000;
const MESSAGES = {
  CONFIGURATION: 'Chưa có địa chỉ máy chủ bot phù hợp. Kiểm tra cấu hình kết nối của ứng dụng.',
  NETWORK: 'Chưa kết nối được máy chủ bot. Kiểm tra mạng, giữ máy tính chạy GreenSteps rồi thử lại.',
  TIMEOUT: 'Gemini đang phản hồi chậm. Bạn có thể thử gửi lại câu hỏi.',
  ABORTED: 'Đã dừng lượt trả lời này.',
  CANCELLED: 'Đã dừng lượt trả lời này.',
  CONTENT_BLOCKED: 'Gemini chưa thể trả lời câu hỏi này. Hãy mô tả rõ vật liệu và cách bạn muốn xử lý.',
  KEY_MISSING: 'Máy chủ chưa có khóa Gemini. Thêm khóa vào cấu hình riêng của máy chủ rồi thử lại.',
  AUTH_FAILED: 'Khóa Gemini trên máy chủ chưa được chấp nhận. Kiểm tra lại khóa trong cấu hình riêng.',
  PERMISSION_DENIED: 'Dự án Gemini chưa được phép gửi yêu cầu này. Kiểm tra quyền truy cập của khóa và dự án.',
  MODEL_NOT_FOUND: 'Dự án Gemini chưa truy cập được Gemini 3.5 Flash-Lite. Kiểm tra quyền sử dụng model.',
  RATE_LIMITED: 'Đã chạm giới hạn lượt gọi Gemini. Chờ một chút rồi thử lại.',
  UPSTREAM_UNAVAILABLE: 'Dịch vụ Gemini đang tạm thời không khả dụng. Vui lòng thử lại sau.',
  EMPTY_RESPONSE: 'Gemini chưa trả về nội dung. Thử diễn đạt câu hỏi rõ hơn hoặc gửi lại.',
  BAD_RESPONSE: 'Máy chủ bot trả về dữ liệu chưa hợp lệ. Vui lòng thử lại.',
  INVALID_REQUEST: 'Câu hỏi hoặc lịch sử hội thoại chưa hợp lệ. Hãy rút ngắn câu hỏi và thử lại.',
};

export class GeminiClientError extends Error {
  constructor(code, { status = 0, retryAfter = 0 } = {}) {
    super(MESSAGES[code] || MESSAGES.UPSTREAM_UNAVAILABLE);
    this.name = 'GeminiClientError';
    this.code = MESSAGES[code] ? code : 'UPSTREAM_UNAVAILABLE';
    this.status = status;
    this.retryAfter = Number.isFinite(Number(retryAfter)) ? Math.max(0, Math.min(3600, Number(retryAfter))) : 0;
  }
}

export function isLocalGatewayHost(hostname) {
  const host = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '::1' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return parts[0] === 127 || parts[0] === 10 || (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 169 && parts[1] === 254);
}

function safeBaseUrl(value) {
  try {
    const parsed = new URL(String(value).trim());
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error();
    if (parsed.protocol === 'http:' && !isLocalGatewayHost(parsed.hostname)) throw new Error();
    return parsed.toString().replace(/\/+$/, '');
  } catch { throw new GeminiClientError('CONFIGURATION'); }
}

export function resolveGatewayUrl({ configuredUrl, apiPort, platform, hostUri, debuggerHost, webHostname, webOrigin, webProtocol } = {}) {
  const port = apiPort == null || apiPort === '' ? API_PORT : Number(apiPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new GeminiClientError('CONFIGURATION');
  if (String(configuredUrl || '').trim()) return safeBaseUrl(configuredUrl);
  if (platform === 'web') {
    if (isLocalGatewayHost(webHostname)) {
      // An HTTPS page cannot call an unencrypted local gateway.
      if (webProtocol === 'https:') throw new GeminiClientError('CONFIGURATION');
      return safeBaseUrl(`http://${webHostname.includes(':') && !webHostname.startsWith('[') ? `[${webHostname}]` : webHostname}:${port}`);
    }
    // A deployed web app can proxy /api on the same HTTPS origin.
    if (webProtocol === 'https:' && webOrigin) return safeBaseUrl(webOrigin);
    throw new GeminiClientError('CONFIGURATION');
  }
  const candidate = String(hostUri || debuggerHost || '').trim();
  try {
    const parsed = new URL(candidate.includes('://') ? candidate.replace(/^[a-z][a-z\d+.-]*:\/\//i, 'http://') : `http://${candidate}`);
    if (!isLocalGatewayHost(parsed.hostname)) throw new Error();
    return safeBaseUrl(`http://${parsed.hostname}:${port}`);
  } catch { throw new GeminiClientError('CONFIGURATION'); }
}

export function buildGeminiMessages(items) {
  const normalized = (Array.isArray(items) ? items : []).map(item => ({
    role: item?.role === 'user' || item?.role === 'me' ? 'user' : item?.role === 'model' || item?.role === 'bot' ? 'model' : null,
    text: typeof item?.text === 'string' ? item.text.trim().slice(0, 6000) : '',
  })).filter(item => item.role && item.text);
  const kept = [];
  let count = 0;
  for (let i = normalized.length - 1; i >= 0 && kept.length < 20; i--) {
    const item = normalized[i];
    if (count + item.text.length > MAX_CONTEXT_CHARS) break;
    kept.unshift(item); count += item.text.length;
  }
  while (kept[0]?.role === 'model') kept.shift();
  if (!kept.length || kept.at(-1)?.role !== 'user') throw new GeminiClientError('INVALID_REQUEST');
  return kept;
}

async function gatewayFetch(path, { baseUrl, fetchImpl = globalThis.fetch, signal, timeoutMs = 45000, method = 'GET', payload } = {}) {
  const base = safeBaseUrl(baseUrl);
  if (typeof fetchImpl !== 'function') throw new GeminiClientError('NETWORK');
  if (signal?.aborted) throw new GeminiClientError('ABORTED');
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetchImpl(`${base}${path}`, {
      method,
      headers: payload ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: controller.signal,
      credentials: 'omit',
    });
    let data;
    try { data = await response.json(); }
    catch { throw new GeminiClientError(response.ok ? 'BAD_RESPONSE' : 'UPSTREAM_UNAVAILABLE', { status: response.status }); }
    if (!response.ok) {
      const code = data?.error?.code || ({ 400: 'INVALID_REQUEST', 401: 'AUTH_FAILED', 403: 'PERMISSION_DENIED', 404: 'MODEL_NOT_FOUND', 413: 'INVALID_REQUEST', 422: 'CONTENT_BLOCKED', 429: 'RATE_LIMITED', 499: 'CANCELLED', 504: 'TIMEOUT' })[response.status] || 'UPSTREAM_UNAVAILABLE';
      throw new GeminiClientError(code, { status: response.status, retryAfter: data?.error?.retryAfter ?? response.headers?.get?.('retry-after') });
    }
    return data;
  } catch (error) {
    if (signal?.aborted) throw new GeminiClientError('ABORTED');
    if (timedOut) throw new GeminiClientError('TIMEOUT');
    if (error instanceof GeminiClientError) throw error;
    throw new GeminiClientError('NETWORK');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function checkGeminiGateway(options = {}) {
  const data = await gatewayFetch('/api/health', { ...options, timeoutMs: options.timeoutMs ?? 8000 });
  if (!data || data.ok !== true || typeof data.configured !== 'boolean') throw new GeminiClientError('BAD_RESPONSE');
  if (!data.configured) throw new GeminiClientError('KEY_MISSING');
  if (data.model && data.model !== GEMINI_MODEL) throw new GeminiClientError('MODEL_NOT_FOUND');
  return { configured: true, model: data.model || GEMINI_MODEL };
}

export async function requestGeminiReply({ messages, requestId, ...options }) {
  if (typeof requestId !== 'string' || !/^[a-zA-Z0-9_.:-]{1,100}$/.test(requestId)) throw new GeminiClientError('INVALID_REQUEST');
  const data = await gatewayFetch('/api/chat', { ...options, method: 'POST', payload: { messages: buildGeminiMessages(messages), requestId } });
  if (!data || typeof data.text !== 'string' || !data.text.trim()) throw new GeminiClientError('EMPTY_RESPONSE');
  if ((data.requestId && data.requestId !== requestId) || (data.model && data.model !== GEMINI_MODEL)) throw new GeminiClientError('BAD_RESPONSE');
  return { text: data.text.trim().slice(0, 24000), model: data.model || GEMINI_MODEL, requestId, ...(data.truncated ? { truncated: true } : {}) };
}

export function geminiErrorMessage(error) {
  return error instanceof GeminiClientError ? error.message : MESSAGES.UPSTREAM_UNAVAILABLE;
}
