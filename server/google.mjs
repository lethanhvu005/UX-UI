import { readFileSync } from 'node:fs';
import { OAuth2Client } from 'google-auth-library';
import { ApiError } from './gemini.mjs';

export const GOOGLE_CLIENTS = Object.freeze(JSON.parse(readFileSync(new URL('../src/config/google.json', import.meta.url), 'utf8')));
const CLIENT_ID = /^\d+-[a-z\d]+\.apps\.googleusercontent\.com$/i;
const TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export function googleConfigurationReady(webClientId, iosClientId, androidClientId = '') {
  return CLIENT_ID.test(webClientId || '') && CLIENT_ID.test(iosClientId || '')
    && webClientId.split('-')[0] === iosClientId.split('-')[0]
    && (!androidClientId || (CLIENT_ID.test(androidClientId) && androidClientId.split('-')[0] === webClientId.split('-')[0]));
}

function bounded(task, { signal, timeoutMs }) {
  if (signal?.aborted) return Promise.reject(new ApiError(499, 'GOOGLE_CANCELLED', 'Đã dừng xác minh Google.'));
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', onAbort); fn(value);
    };
    const onAbort = () => finish(reject, new ApiError(499, 'GOOGLE_CANCELLED', 'Đã dừng xác minh Google.'));
    const timer = setTimeout(() => finish(reject, new ApiError(504, 'GOOGLE_TIMEOUT', 'Google xác minh quá lâu. Vui lòng thử đăng nhập lại.')), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    Promise.resolve().then(task).then(value => finish(resolve, value), error => finish(reject, error));
  });
}

/** Stateless identity verification. The gateway may issue its own shared-account
 * session only after this verifier succeeds; Google tokens are never persisted.
 * Google's library verifies the signature, certificate cache, issuer and audience.
 */
export function createGoogleVerifier({
  webClientId = GOOGLE_CLIENTS.webClientId,
  iosClientId = GOOGLE_CLIENTS.iosClientId,
  androidClientId = GOOGLE_CLIENTS.androidClientId || '',
  oauthClient = new OAuth2Client({ transporterOptions: { timeout: 8000 } }),
  timeoutMs = 10000,
} = {}) {
  const ready = googleConfigurationReady(webClientId, iosClientId, androidClientId);
  return async function verifyGoogleIdentity(body, { signal } = {}) {
    if (!ready) throw new ApiError(503, 'GOOGLE_CONFIG_REQUIRED', 'Đăng nhập Google chưa được cấu hình trên máy chủ.');
    const token = body?.idToken;
    if (typeof token !== 'string' || token.length > 16384 || !TOKEN.test(token)) {
      throw new ApiError(400, 'GOOGLE_INVALID_TOKEN', 'Thông tin đăng nhập Google chưa hợp lệ. Hãy đăng nhập lại.');
    }
    try {
      const header = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
      if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid || header.kid.length > 200) throw new Error();
    } catch {
      throw new ApiError(400, 'GOOGLE_INVALID_TOKEN', 'Thông tin đăng nhập Google chưa hợp lệ. Hãy đăng nhập lại.');
    }
    let ticket;
    try {
      ticket = await bounded(() => oauthClient.verifyIdToken({ idToken: token, audience: webClientId }), { signal, timeoutMs });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      // Never forward Google/library errors: some include the complete JWT.
      if (/verification certificates|ENOTFOUND|ECONN|ETIMEDOUT|fetch failed/i.test(String(error?.message))) {
        throw new ApiError(503, 'GOOGLE_UNAVAILABLE', 'Chưa kết nối được dịch vụ xác minh Google. Thử lại sau một chút.');
      }
      throw new ApiError(401, 'GOOGLE_INVALID_TOKEN', 'Google chưa xác minh được phiên đăng nhập. Hãy thử đăng nhập lại.');
    }
    const claims = ticket.getPayload();
    const now = Math.floor(Date.now() / 1000);
    if (!claims || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
      || claims.aud !== webClientId || !Number.isFinite(claims.exp) || claims.exp <= now
      || !Number.isFinite(claims.iat) || claims.iat > now + 60
      || (claims.azp && ![iosClientId, webClientId, ...(androidClientId ? [androidClientId] : [])].includes(claims.azp))
      || typeof claims.sub !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(claims.sub)) {
      throw new ApiError(401, 'GOOGLE_INVALID_TOKEN', 'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.');
    }
    const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
    if (claims.email_verified !== true || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(401, 'GOOGLE_EMAIL_UNVERIFIED', 'Tài khoản Google chưa cung cấp email đã xác minh.');
    }
    let picture = '';
    try {
      const url = new URL(claims.picture);
      if (url.protocol === 'https:' && !url.username && !url.password && url.toString().length <= 2048) picture = url.toString();
    } catch {}
    const name = (typeof claims.name === 'string' ? claims.name : email.split('@')[0]).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60) || 'Người dùng Google';
    return { user: { provider: 'google', sub: claims.sub, email, emailVerified: true, name, picture } };
  };
}
