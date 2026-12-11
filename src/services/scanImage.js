export const MAX_SCAN_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_SCAN_IMAGE_EDGE = 1600;
const MAX_SOURCE_DATA_CHARS = 32 * 1024 * 1024;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

const IMAGE_MESSAGES = {
  INVALID_IMAGE: 'Ảnh chưa hợp lệ. Hãy chụp lại hoặc chọn một ảnh từ thư viện.',
  IMAGE_TOO_LARGE: 'Ảnh vẫn quá lớn để nhận diện. Hãy chọn ảnh nhỏ hơn hoặc chụp lại gần vật cần phân loại.',
  IMAGE_PREPARATION: 'Chưa đọc được ảnh để nhận diện. Hãy chọn lại ảnh hoặc chụp lại.',
  CANCELLED: 'Đã dừng nhận diện ảnh.',
};

export class ScanImageError extends Error {
  constructor(code = 'IMAGE_PREPARATION') {
    const known = IMAGE_MESSAGES[code] ? code : 'IMAGE_PREPARATION';
    super(IMAGE_MESSAGES[known]); this.name = 'ScanImageError'; this.code = known;
  }
}

function checkCancelled(signal) {
  if (signal?.aborted) throw new ScanImageError('CANCELLED');
}

export function validateScanPhoto(photo) {
  const uri = photo?.uri;
  if (typeof uri !== 'string' || !uri || /[\r\n\u0000]/.test(uri)) throw new ScanImageError('INVALID_IMAGE');
  if (uri.startsWith('data:')) {
    if (uri.length > MAX_SOURCE_DATA_CHARS) throw new ScanImageError('IMAGE_TOO_LARGE');
    if (!/^data:image\/(?:jpe?g|png|webp|heic|heif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(uri)) throw new ScanImageError('INVALID_IMAGE');
  } else if (uri.length > 8192 || !/^(?:file|content|ph|assets-library|blob):/i.test(uri)) {
    // Upload only the local image the user selected, never fetch a remote URL.
    throw new ScanImageError('INVALID_IMAGE');
  }
  return { uri };
}

export function validatePreparedScanImage(image) {
  const data = image?.data;
  if (image?.mimeType !== 'image/jpeg' || typeof data !== 'string' || data.length < 8 || data.length % 4 || !BASE64.test(data)) {
    throw new ScanImageError('INVALID_IMAGE');
  }
  const bytes = data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
  if (bytes > MAX_SCAN_IMAGE_BYTES) throw new ScanImageError('IMAGE_TOO_LARGE');
  // JPEG SOI plus marker prefix. The server independently validates the bytes.
  if (!data.startsWith('/9j/')) throw new ScanImageError('INVALID_IMAGE');
  for (const side of [image.width, image.height]) {
    if (!Number.isInteger(side) || side < 1 || side > MAX_SCAN_IMAGE_EDGE) throw new ScanImageError('INVALID_IMAGE');
  }
  return { mimeType: 'image/jpeg', data, width: image.width, height: image.height };
}

const loadManipulator = () => import('expo-image-manipulator');

async function discardTemporaryImage(uri, originalUri) {
  if (typeof uri !== 'string' || uri === originalUri) return;
  try {
    if (uri.startsWith('blob:')) {
      globalThis.URL?.revokeObjectURL?.(uri);
    } else if (uri.startsWith('file:')) {
      const files = await import('expo-file-system/legacy');
      if (files.cacheDirectory && uri.startsWith(files.cacheDirectory)) await files.deleteAsync(uri, { idempotent: true });
    }
  } catch { /* Temporary cache cleanup must not replace the recognition result. */ }
}

/** Re-encode the chosen image, excluding source metadata and without changing
 * the original URI used by preview/history. SDK 58 bounds decoding itself, so
 * a high-resolution native photo need not be loaded at its full resolution. */
export async function prepareScanImage(photo, { signal, timeoutMs = 12000, loadImpl = loadManipulator, discardImpl = discardTemporaryImage } = {}) {
  checkCancelled(signal);
  const { uri } = validateScanPhoto(photo);
  let context, rendered, timer, rejectStopped;
  let stopped = false;
  const stoppedPromise = new Promise((_, reject) => { rejectStopped = reject; });
  const stop = code => { stopped = true; rejectStopped(new ScanImageError(code)); };
  const cancel = () => stop('CANCELLED');
  signal?.addEventListener('abort', cancel, { once: true });
  timer = setTimeout(() => stop('IMAGE_PREPARATION'), Math.max(1, Number(timeoutMs) || 12000));
  const check = () => { checkCancelled(signal); if (stopped) throw new ScanImageError('IMAGE_PREPARATION'); };
  const work = (async () => {
    try {
      const module = await loadImpl(); check();
      if (typeof module.ImageManipulator?.manipulate !== 'function') throw new ScanImageError('IMAGE_PREPARATION');
      context = module.ImageManipulator.manipulate(uri, { maxWidth: MAX_SCAN_IMAGE_EDGE, maxHeight: MAX_SCAN_IMAGE_EDGE });
      rendered = await context.renderAsync(); check();
      let width = rendered.width, height = rendered.height;
      if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new ScanImageError('INVALID_IMAGE');
      if (Math.max(width, height) > MAX_SCAN_IMAGE_EDGE) {
        // Keep the output bound even if a platform decoder rounded up.
        context.resize(width >= height ? { width: MAX_SCAN_IMAGE_EDGE } : { height: MAX_SCAN_IMAGE_EDGE });
        rendered.release?.();
        rendered = null;
        rendered = await context.renderAsync(); check();
      }
      for (const compress of [0.78, 0.55]) {
        let saved;
        try {
          saved = await rendered.saveAsync({ format: module.SaveFormat?.JPEG || 'jpeg', compress, base64: true }); check();
          const image = { mimeType: 'image/jpeg', data: saved.base64, width: saved.width, height: saved.height };
          try { return validatePreparedScanImage(image); }
          catch (error) { if (error.code !== 'IMAGE_TOO_LARGE' || compress === 0.55) throw error; }
        } finally { if (saved?.uri) void Promise.resolve().then(() => discardImpl(saved.uri, uri)).catch(() => {}); }
      }
      throw new ScanImageError('IMAGE_TOO_LARGE');
    } catch (error) {
      checkCancelled(signal);
      if (error instanceof ScanImageError) throw error;
      throw new ScanImageError('IMAGE_PREPARATION');
    } finally {
      try { rendered?.release?.(); } catch {}
      try { context?.release?.(); } catch {}
    }
  })();
  try { return await Promise.race([work, stoppedPromise]); }
  finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
}
