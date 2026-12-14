import { resolveGatewayUrl } from './gemini.js';

const MESSAGES = {
  CANCELLED: 'Yêu cầu đã dừng vì bạn rời màn hình hoặc đổi tài khoản.',
  CONFIGURATION: 'Chưa xác định được máy chủ trò chuyện. Giữ máy tính chạy GreenSteps và dùng cùng mạng Wi-Fi.',
  NETWORK: 'Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
  TIMEOUT: 'Máy chủ phản hồi chậm. Bạn có thể thử lại.',
  BAD_RESPONSE: 'Máy chủ trả về dữ liệu chưa hợp lệ. Hãy thử lại.',
  INVALID_REQUEST: 'Thông tin chưa hợp lệ. Kiểm tra rồi thử lại.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng.',
  INVALID_RECOVERY: 'Email hoặc mã khôi phục chưa đúng.',
  EMAIL_EXISTS: 'Email này đã có tài khoản trên máy chủ. Hãy đăng nhập bằng mật khẩu của tài khoản đó.',
  AUTH_REQUIRED: 'Phiên trò chuyện đã hết hạn. Đăng nhập lại để tiếp tục.',
  UNAUTHORIZED: 'Phiên trò chuyện đã hết hạn. Đăng nhập lại để tiếp tục.',
  SESSION_EXPIRED: 'Phiên trò chuyện đã hết hạn. Đăng nhập lại để tiếp tục.',
  FORBIDDEN: 'Bạn không có quyền xem nội dung này.',
  NOT_FOUND: 'Không tìm thấy tài khoản hoặc nội dung này.',
  RATE_LIMITED: 'Có nhiều yêu cầu liên tiếp. Chờ một chút rồi thử lại.',
  CONFLICT: 'Yêu cầu này đã được dùng cho một nội dung khác. Hãy gửi lại với lượt mới.',
  MEDIA_TOO_LARGE: 'Tệp quá lớn. Chọn ảnh nhỏ hơn hoặc ghi âm ngắn hơn.',
  INVALID_MEDIA: 'Tệp đính kèm chưa hợp lệ. Hãy chọn lại ảnh hoặc ghi âm lại.',
  STORAGE: 'Chưa lưu được phiên đăng nhập trên thiết bị. Hãy thử lại.',
  UNAVAILABLE: 'Máy chủ GreenSteps chưa sẵn sàng. Kiểm tra API và thử lại.',
  BOOTSTRAP_DISABLED: 'Máy chủ chưa cấu hình ADMIN_BOOTSTRAP_TOKEN (ít nhất 32 ký tự). Hãy thêm vào .env.local trên máy chủ và khởi động lại API.',
  ALREADY_INITIALIZED: 'Máy chủ đã có tài khoản Admin. Hãy đăng nhập bằng Admin hiện tại hoặc nhờ Admin cấp quyền cho tài khoản này.',
  ADMIN_UNAVAILABLE: 'Máy chủ chưa bật chức năng quản trị. Cập nhật mã nguồn backend và khởi động lại API.',
  ADMIN_ERROR: 'Máy chủ không xử lý được yêu cầu quản trị. Kiểm tra log API.',
  ACCOUNT_BLOCKED: 'Tài khoản đã bị khóa. Liên hệ quản trị viên.',
};
const ALIASES = { INVALID_PASSWORD: 'INVALID_REQUEST', PASSWORD_WEAK: 'INVALID_REQUEST', PASSWORD_UNCHANGED: 'INVALID_REQUEST', PASSWORD_PROVIDER: 'INVALID_REQUEST', INVALID_AVATAR: 'INVALID_REQUEST', VALIDATION_ERROR: 'INVALID_REQUEST', USER_NOT_FOUND: 'NOT_FOUND', INVALID_TOKEN: 'AUTH_REQUIRED', INVALID_SESSION: 'AUTH_REQUIRED', TOKEN_EXPIRED: 'SESSION_EXPIRED', UNAUTHENTICATED: 'AUTH_REQUIRED', RECOVERY_FAILED: 'INVALID_RECOVERY', MEDIA_NOT_FOUND: 'NOT_FOUND', IDEMPOTENCY_CONFLICT: 'CONFLICT', BODY_TOO_LARGE: 'MEDIA_TOO_LARGE', STORAGE_LIMIT: 'MEDIA_TOO_LARGE', INVALID_IMAGE: 'INVALID_MEDIA', SOCIAL_UNAVAILABLE: 'UNAVAILABLE' };
export class SocialClientError extends Error {
  constructor(code = 'UNAVAILABLE', { status = 0, retryAfter = 0 } = {}) {
    const normalized = ALIASES[code] || code;
    const known = MESSAGES[normalized] ? normalized : 'UNAVAILABLE';
    super(MESSAGES[known]); this.name = 'SocialClientError'; this.code = known; this.status = status;
    this.retryAfter = Math.min(3600, Math.max(0, Number(retryAfter) || 0));
  }
}
const cancelled = signal => { if (signal?.aborted) throw new SocialClientError('CANCELLED'); };
export const isSocialOfflineError = error => ['NETWORK', 'TIMEOUT', 'CONFIGURATION', 'UNAVAILABLE', 'ADMIN_UNAVAILABLE'].includes(error?.code);
export const isSocialExpiredError = error => ['AUTH_REQUIRED', 'UNAUTHORIZED', 'SESSION_EXPIRED'].includes(error?.code);
const id = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(value);
export function socialBaseUrl(configuredUrl) {
  try { return resolveGatewayUrl({ configuredUrl }); }
  catch { throw new SocialClientError('CONFIGURATION'); }
}
export function publicSocialAvatar(value) {
  if (typeof value !== 'string' || value.length > 2048) return 'av_nonla_big';
  if (/^[A-Za-z0-9_]{1,80}$/.test(value)) return value;
  try { const u = new URL(value); if (u.protocol === 'https:' && !u.username && !u.password) return u.href; } catch {}
  return 'av_nonla_big';
}
export function normalizeSocialAccount(value, { peer = false } = {}) {
  if (!value || !id(value.id) || !['local', 'google'].includes(value.provider) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 60) throw new SocialClientError('BAD_RESPONSE');
  const result = { id: value.id, provider: value.provider, name: value.name.trim(), avatar: publicSocialAvatar(value.avatar) };
  if (!peer) {
    if (typeof value.email !== 'string' || value.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) throw new SocialClientError('BAD_RESPONSE');
    result.email = value.email.trim().toLowerCase(); result.createdAt = value.createdAt;
    result.role = value.role === 'admin' ? 'admin' : 'user';
    result.blocked = value.blocked === true;
  }
  return result;
}
export function normalizeSocialAuth(value, { baseUrl, requireSession = true } = {}) {
  const account = normalizeSocialAccount(value?.account);
  const result = { account };
  if (requireSession || value?.session) {
    if (!/^[A-Za-z0-9_-]{32,256}$/.test(value?.session?.token || '') || !Number.isFinite(Date.parse(value.session.expiresAt))) throw new SocialClientError('BAD_RESPONSE');
    result.session = { token: value.session.token, expiresAt: value.session.expiresAt, baseUrl: socialBaseUrl(baseUrl), accountId: account.id };
  }
  if (value?.recoveryCode !== undefined) {
    if (typeof value.recoveryCode !== 'string' || !/^[A-Fa-f0-9-]{32,100}$/.test(value.recoveryCode)) throw new SocialClientError('BAD_RESPONSE');
    result.recoveryCode = value.recoveryCode;
  }
  return result;
}

/** Only fixed errors escape this boundary. No bearer, password, image bytes or
 * raw server diagnostics are copied into an Error, console or query string. */
export async function socialRequest(path, { baseUrl, token, method = 'GET', payload, signal, timeoutMs = 15000, fetchImpl = globalThis.fetch, responseLimit = 1024 * 1024 } = {}) {
  cancelled(signal);
  if (!/^\/api\/(?:social|admin)\/[a-z-]+(?:\?[^\r\n]*)?$/.test(path)) throw new SocialClientError('INVALID_REQUEST');
  const base = socialBaseUrl(baseUrl);
  if (token !== undefined && !/^[A-Za-z0-9_-]{32,256}$/.test(token)) throw new SocialClientError('AUTH_REQUIRED');
  const controller = new AbortController(); let expired = false, rejectStopped;
  const stopped = new Promise((_, reject) => { rejectStopped = reject; });
  const cancel = () => { rejectStopped(new SocialClientError('CANCELLED')); controller.abort(); };
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { expired = true; rejectStopped(new SocialClientError('TIMEOUT')); controller.abort(); }, Math.max(1, Math.min(60000, Number(timeoutMs) || 15000)));
  try {
    const work = (async () => {
      const response = await fetchImpl(`${base}${path}`, {
        method, headers: { Accept: 'application/json', ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }), signal: controller.signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
      });
      cancelled(controller.signal);
      if (Number(response.headers?.get?.('content-length')) > responseLimit) throw new SocialClientError('BAD_RESPONSE');
      const raw = await response.text(); cancelled(controller.signal);
      if (typeof raw !== 'string' || raw.length > responseLimit) throw new SocialClientError('BAD_RESPONSE');
      let data; try { data = JSON.parse(raw); } catch { throw new SocialClientError('BAD_RESPONSE'); }
      if (!response.ok) throw new SocialClientError(data?.error?.code || ({ 400: 'INVALID_REQUEST', 401: 'AUTH_REQUIRED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 413: 'MEDIA_TOO_LARGE', 429: 'RATE_LIMITED' })[response.status] || 'UNAVAILABLE', { status: response.status, retryAfter: data?.error?.retryAfter });
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new SocialClientError('BAD_RESPONSE');
      return data;
    })();
    return await Promise.race([work, stopped]);
  } catch (error) {
    cancelled(signal);
    if (expired) throw new SocialClientError('TIMEOUT');
    if (error instanceof SocialClientError) throw error;
    throw new SocialClientError('NETWORK');
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); controller.abort(); }
}

export function createSocialClient({ baseUrl, session, assertCurrent = () => {}, onError = () => {}, fetchImpl } = {}) {
  const base = socialBaseUrl(baseUrl); const active = new Set(); let disposed = false;
  const check = () => {
    if (disposed) throw new SocialClientError('CANCELLED');
    assertCurrent();
    if (!session?.token || session.baseUrl !== base || !id(session.accountId) || !Number.isFinite(Date.parse(session.expiresAt)) || Date.parse(session.expiresAt) <= Date.now()) {
      const error = new SocialClientError('SESSION_EXPIRED'); onError(error); throw error;
    }
  };
  const request = async (endpoint, { signal, ...options } = {}) => {
    check(); cancelled(signal); const controller = new AbortController(); const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true }); active.add(controller);
    try { const result = await socialRequest(endpoint.startsWith('admin:')?`/api/admin/${endpoint.slice(6)}`:`/api/social/${endpoint}`, { ...options, baseUrl: base, token: session.token, fetchImpl, signal: controller.signal }); check(); return result; }
    catch (error) { try { check(); } catch (obsolete) { throw obsolete; } onError(error); throw error; }
    finally { active.delete(controller); signal?.removeEventListener('abort', cancel); }
  };
  const query = fields => new URLSearchParams(Object.entries(fields).filter(([, value]) => value !== undefined && value !== null).map(([key, value]) => [key, String(value)])).toString();
  return {
    request,
    assertActive: check,
    async runScoped(work, { signal, timeoutMs = 60000 } = {}) {
      check(); cancelled(signal); const controller = new AbortController(); let rejectStopped;
      const stopped = new Promise((_, reject) => { rejectStopped = reject; });
      const cancel = () => { rejectStopped(new SocialClientError('CANCELLED')); controller.abort(); };
      const abort = () => rejectStopped(new SocialClientError('CANCELLED'));
      signal?.addEventListener('abort', cancel, { once: true }); controller.signal.addEventListener('abort', abort, { once: true }); active.add(controller);
      const timer = setTimeout(() => { rejectStopped(new SocialClientError('TIMEOUT')); controller.abort(); }, timeoutMs);
      try { const value = await Promise.race([Promise.resolve().then(() => work(controller.signal)), stopped]); check(); return value; }
      finally { clearTimeout(timer); active.delete(controller); signal?.removeEventListener('abort', cancel); controller.signal.removeEventListener('abort', abort); controller.abort(); }
    },
    dispose() { disposed = true; for (const c of active) c.abort(); active.clear(); },
    me: options => request('me', options),
    admin: (endpoint,body,options={}) => request('admin:'+endpoint,{...options,...(body===undefined?{}:{method:'POST',payload:body})}),
    searchUsers: (q, { limit = 30, ...options } = {}) => request(`users?${query({ q, limit })}`, options),
    listFriends: options => request('friends',options),
    friendAction: (peerId,action,options) => request('friend',{...options,method:'POST',payload:{peerId,action}}),
    heartbeat: options => request('presence',{...options,method:'POST',payload:{}}),
    listThreads: options => request('threads', options),
    listMessages: (peerId, { after, before, limit = 50, ...options } = {}) => request(`messages?${query({ peerId, after, before, limit })}`, options),
    sendMessage: (peerId, body, options) => request('messages', { ...options, method: 'POST', payload: { peerId, clientId: body.clientId, type: body.type, text: body.text, mediaId: body.mediaId, post: body.post } }),
    markRead: (peerId, throughSeq, options) => request('read', { ...options, method: 'POST', payload: { peerId, throughSeq } }),
    uploadMedia: (body, options) => request('media', { ...options, method: 'POST', timeoutMs: 45000, payload: body }),
    loadMedia: (mediaId, options) => request(`media?${query({ id: mediaId })}`, { ...options, timeoutMs: 45000, responseLimit: 9 * 1024 * 1024 }),
    // Shared community: all mutations use the current bearer, never a caller-supplied owner ID.
    listPosts: ({ before, limit = 40, ...options } = {}) => request(`posts?${query({ before, limit })}`, options),
    createPost: (body, options) => request('posts', { ...options, method: 'POST', payload: body }),
    editPost: (body, options) => request('postedit', { ...options, method: 'POST', payload: body }),
    deletePost: (id, options) => request('postdelete', { ...options, method: 'POST', payload: { id } }),
    listComments: (postId, options) => request(`comments?${query({ postId })}`, options),
    createComment: (postId, text, options = {}) => request('comment', { ...options, method: 'POST', payload: { action: 'create', postId, text, ...(options.parentId ? { parentId: options.parentId } : {}) } }),
    editComment: (id, text, options) => request('comment', { ...options, method: 'POST', payload: { action: 'edit', id, text } }),
    deleteComment: (id, options) => request('comment', { ...options, method: 'POST', payload: { action: 'delete', id } }),
    likeComment: (id, liked, options) => request('commentlike', { ...options, method: 'POST', payload: { id, liked } }),
    setLike: (postId, liked, options) => request('like', { ...options, method: 'POST', payload: { postId, liked } }),
    uploadPostImage: (body, options) => request('postimage', { ...options, method: 'POST', timeoutMs: 45000, payload: body }),
    loadPostImage: (imageId, options) => request(`postimage?${query({ id: imageId })}`, { ...options, timeoutMs: 45000, responseLimit: 5 * 1024 * 1024 }),
  };
}
