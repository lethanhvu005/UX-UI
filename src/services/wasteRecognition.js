import Constants from 'expo-constants';
import { conciseWasteItemName } from './itemName';
import { Platform } from 'react-native';
import { resolveGatewayUrl } from './gemini.js';
import { prepareScanImage, validateScanPhoto, validatePreparedScanImage } from './scanImage.js';
import { getTrainedWasteModel } from './trainedWasteModel.js';

const MATERIAL_IDS = new Set(['plastic', 'paper', 'glass', 'carton', 'organic', 'battery', 'clothes', 'unknown']);
const STATUSES = new Set(['identified', 'uncertain', 'not_waste']);
const CONFIDENCE = new Set(['high', 'medium', 'low']);
const FALLBACK_CODES = new Set(['CONFIGURATION', 'NETWORK', 'TIMEOUT', 'KEY_MISSING', 'AUTH_FAILED', 'PERMISSION_DENIED', 'MODEL_NOT_FOUND', 'RATE_LIMITED', 'UPSTREAM_UNAVAILABLE', 'EMPTY_RESPONSE', 'BAD_RESPONSE']);
const MESSAGES = {
  CANCELLED: 'Đã dừng nhận diện ảnh.',
  TIMEOUT: 'Nhận diện đang mất nhiều thời gian. Bạn có thể thử lại hoặc chọn loại rác thủ công.',
  INVALID_IMAGE: 'Ảnh chưa hợp lệ. Hãy chụp lại hoặc chọn một ảnh từ thư viện.',
  IMAGE_TOO_LARGE: 'Ảnh vẫn quá lớn để nhận diện. Hãy chọn ảnh nhỏ hơn hoặc chụp lại gần vật cần phân loại.',
  IMAGE_PREPARATION: 'Chưa đọc được ảnh để nhận diện. Hãy chọn lại ảnh hoặc chụp lại.',
  INVALID_REQUEST: 'Yêu cầu nhận diện chưa hợp lệ. Hãy chọn lại ảnh và thử quét lại.',
  CONFIGURATION: 'Chưa xác định được máy chủ nhận diện. Giữ máy tính chạy GreenSteps và kết nối cùng mạng Wi-Fi.',
  NETWORK: 'Chưa kết nối được máy chủ nhận diện. Kiểm tra mạng rồi thử lại hoặc chọn thủ công.',
  KEY_MISSING: 'Dịch vụ nhận diện chưa được cấu hình. Bạn có thể chọn loại rác thủ công.',
  AUTH_FAILED: 'Dịch vụ nhận diện chưa xác thực được. Vui lòng thử lại sau hoặc chọn thủ công.',
  PERMISSION_DENIED: 'Dịch vụ nhận diện chưa được cấp quyền truy cập. Bạn có thể chọn loại rác thủ công.',
  MODEL_NOT_FOUND: 'Dịch vụ nhận diện hiện chưa sẵn sàng. Vui lòng thử lại sau hoặc chọn thủ công.',
  RATE_LIMITED: 'Đã chạm giới hạn nhận diện. Chờ một chút rồi thử lại hoặc chọn thủ công.',
  CONTENT_BLOCKED: 'Ảnh này chưa thể được xử lý. Hãy chụp riêng vật cần phân loại hoặc chọn thủ công.',
  UPSTREAM_UNAVAILABLE: 'Dịch vụ nhận diện tạm thời chưa khả dụng. Hãy thử lại hoặc chọn thủ công.',
  EMPTY_RESPONSE: 'Chưa nhận được kết quả cho ảnh này. Hãy thử lại hoặc chụp rõ vật hơn.',
  BAD_RESPONSE: 'Kết quả nhận diện chưa hợp lệ. Hãy thử lại hoặc chọn loại rác thủ công.',
};

export class WasteRecognitionError extends Error {
  constructor(code = 'UPSTREAM_UNAVAILABLE', { status = 0, retryAfter = 0 } = {}) {
    const known = MESSAGES[code] ? code : 'UPSTREAM_UNAVAILABLE';
    super(MESSAGES[known]); this.name = 'WasteRecognitionError'; this.code = known;
    this.status = Number.isInteger(status) ? status : 0;
    this.retryAfter = Number.isFinite(Number(retryAfter)) ? Math.max(0, Math.min(3600, Number(retryAfter))) : 0;
  }
}

const cancelled = signal => { if (signal?.aborted) throw new WasteRecognitionError('CANCELLED'); };
const safeError = error => error instanceof WasteRecognitionError ? error : new WasteRecognitionError(MESSAGES[error?.code] ? error.code : 'NETWORK');

export function scanGatewayUrl() {
  try {
    return resolveGatewayUrl({
      configuredUrl: process.env.EXPO_PUBLIC_API_URL, apiPort: process.env.EXPO_PUBLIC_API_PORT, platform: Platform.OS,
      hostUri: Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoClient?.hostUri,
      debuggerHost: Constants.manifest?.debuggerHost,
      webHostname: typeof window !== 'undefined' ? window.location?.hostname : undefined,
      webOrigin: typeof window !== 'undefined' ? window.location?.origin : undefined,
      webProtocol: typeof window !== 'undefined' ? window.location?.protocol : undefined,
    });
  } catch { throw new WasteRecognitionError('CONFIGURATION'); }
}

function boundedText(value, limit, required = true) {
  if (typeof value !== 'string' || value.length > limit) throw new WasteRecognitionError('BAD_RESPONSE');
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (required && !text) throw new WasteRecognitionError('BAD_RESPONSE');
  return text;
}

export function normalizeWasteRecognitionResult(value) {
  if (!value || !STATUSES.has(value.status) || !MATERIAL_IDS.has(value.materialId) || !CONFIDENCE.has(value.confidence)) throw new WasteRecognitionError('BAD_RESPONSE');
  const status = value.status === 'identified' && (value.confidence === 'low' || value.materialId === 'unknown') ? 'uncertain' : value.status;
  const lines = (items, max) => {
    if (!Array.isArray(items) || items.length > max) throw new WasteRecognitionError('BAD_RESPONSE');
    return items.map(item => boundedText(item, 300));
  };
  return {
    status, itemName: conciseWasteItemName(boundedText(value.itemName, 120)), materialId: status === 'identified' ? value.materialId : 'unknown',
    confidence: value.confidence, reason: boundedText(value.reason, 600),
    instructions: lines(value.instructions, 5), warnings: lines(value.warnings, 4),
  };
}

async function boundedOperation(work, { signal, timeoutMs }) {
  cancelled(signal);
  const controller = new AbortController(); let expired = false, rejectStopped;
  const stopped = new Promise((_, reject) => { rejectStopped = reject; });
  const cancel = () => { rejectStopped(new WasteRecognitionError('CANCELLED')); controller.abort(); };
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { expired = true; rejectStopped(new WasteRecognitionError('TIMEOUT')); controller.abort(); }, timeoutMs);
  try {
    return await Promise.race([Promise.resolve().then(() => { cancelled(controller.signal); return work(controller.signal); }), stopped]);
  } catch (error) {
    cancelled(signal);
    if (expired) throw new WasteRecognitionError('TIMEOUT');
    throw safeError(error);
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); controller.abort(); }
}

async function requestGemini(image, { requestId, baseUrl, fetchImpl, signal, timeoutMs }) {
  let base;
  try { base = resolveGatewayUrl({ configuredUrl: baseUrl ?? scanGatewayUrl() }); }
  catch { throw new WasteRecognitionError('CONFIGURATION'); }
  return boundedOperation(async operationSignal => {
    const response = await fetchImpl(`${base}/api/scan`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ requestId, image: { mimeType: image.mimeType, data: image.data } }),
      signal: operationSignal, credentials: 'omit', redirect: 'error', cache: 'no-store',
    });
    cancelled(operationSignal);
    if (Number(response.headers?.get?.('content-length')) > 32768) throw new WasteRecognitionError('BAD_RESPONSE');
    const raw = await response.text(); cancelled(operationSignal);
    if (typeof raw !== 'string' || raw.length > 32768) throw new WasteRecognitionError('BAD_RESPONSE');
    let data;
    try { data = JSON.parse(raw); } catch { throw new WasteRecognitionError('BAD_RESPONSE'); }
    if (!response.ok) {
      const statusCode = ({ 400: 'INVALID_REQUEST', 401: 'AUTH_FAILED', 403: 'PERMISSION_DENIED', 404: 'MODEL_NOT_FOUND', 413: 'IMAGE_TOO_LARGE', 422: 'CONTENT_BLOCKED', 429: 'RATE_LIMITED', 499: 'CANCELLED', 504: 'TIMEOUT' })[response.status];
      throw new WasteRecognitionError(MESSAGES[data?.error?.code] ? data.error.code : statusCode || 'UPSTREAM_UNAVAILABLE', { status: response.status, retryAfter: data?.error?.retryAfter });
    }
    if (data?.requestId !== requestId || data.provider !== 'gemini' || typeof data.model !== 'string' || !/^gemini-[A-Za-z0-9.-]{1,90}$/.test(data.model)) throw new WasteRecognitionError('BAD_RESPONSE');
    return { requestId, provider: 'gemini', model: data.model, result: normalizeWasteRecognitionResult(data.result) };
  }, { signal, timeoutMs });
}

/** The original photo is retained by the caller. Only a resized JPEG is sent to
 * the gateway. A future trained model is optional and never overrides any valid
 * Gemini answer, including an uncertain/not-waste answer. No result saves points. */
export async function recognizeWastePhoto(photo, {
  signal, requestId, timeoutMs = 45000, geminiTimeoutMs = 32000, baseUrl,
  fetchImpl = globalThis.fetch, prepareImage = prepareScanImage, trainedModel,
} = {}) {
  cancelled(signal);
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(requestId)) throw new WasteRecognitionError('INVALID_REQUEST');
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 || !Number.isFinite(geminiTimeoutMs) || geminiTimeoutMs < 1) throw new WasteRecognitionError('CONFIGURATION');
  try { validateScanPhoto(photo); } catch (error) { throw safeError(error); }
  const fallback = trainedModel === undefined ? getTrainedWasteModel() : trainedModel;
  return boundedOperation(async operationSignal => {
    // Preparation failures are not eligible for a trained-model fallback.
    const image = validatePreparedScanImage(await prepareImage(photo, { signal: operationSignal, timeoutMs: Math.min(12000, timeoutMs) }));
    cancelled(operationSignal);
    try {
      return await requestGemini(image, { requestId, baseUrl, fetchImpl, signal: operationSignal, timeoutMs: Math.min(geminiTimeoutMs, timeoutMs) });
    } catch (error) {
      cancelled(operationSignal);
      const primaryError = safeError(error);
      if (!FALLBACK_CODES.has(primaryError.code) || typeof fallback?.predict !== 'function' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(fallback.id || '')) throw primaryError;
      try {
        const prediction = await fallback.predict({ photo: { uri: photo.uri }, image }, { signal: operationSignal, requestId });
        cancelled(operationSignal);
        return { requestId, provider: 'trained-model', model: fallback.id, result: normalizeWasteRecognitionResult(prediction) };
      } catch {
        cancelled(operationSignal);
        // Do not forward model-runtime errors, file paths, tensors or image data.
        throw primaryError;
      }
    }
  }, { signal, timeoutMs });
}
