import http from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { ApiError, DEFAULT_MODEL, generateReply } from './gemini.mjs';
import { createGoogleVerifier, googleConfigurationReady, GOOGLE_CLIENTS } from './google.mjs';

export const BODY_LIMIT = 128 * 1024;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function localHost(hostname) {
  const host = String(hostname).toLowerCase().replace(/^\[|\]$/g, '');
  if (['localhost', '127.0.0.1', '::1'].includes(host)) return true;
  const parts = host.split('.').map(Number);
  return parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (parts[0] === 10 || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31));
}

function originAllowed(origin, allowedOrigins) {
  if (!origin) return true; // Native Expo clients do not send a browser Origin.
  try {
    const url = new URL(origin);
    return ['http:', 'https:'].includes(url.protocol) && (localHost(url.hostname) || allowedOrigins.includes(url.origin));
  } catch { return false; }
}

function send(res, status, value, origin) {
  if (res.writableEnded || res.destroyed) return;
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  if (value?.error?.retryAfter) headers['Retry-After'] = String(value.error.retryAfter);
  res.writeHead(status, headers);
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new ApiError(415, 'INVALID_REQUEST', 'Yêu cầu phải có định dạng JSON.');
  if (Number(req.headers['content-length']) > BODY_LIMIT) throw new ApiError(413, 'INVALID_REQUEST', 'Nội dung gửi lên quá dài.');
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw new ApiError(413, 'INVALID_REQUEST', 'Nội dung gửi lên quá dài.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ApiError(400, 'INVALID_REQUEST', 'Dữ liệu gửi lên không phải JSON hợp lệ.'); }
}

export function createGateway({ apiKey = '', model = DEFAULT_MODEL, fetchImpl = globalThis.fetch, timeoutMs = 30000, allowedOrigins = [], limitPerMinute = 15, googleWebClientId = GOOGLE_CLIENTS.webClientId, googleIosClientId = GOOGLE_CLIENTS.iosClientId, googleVerifier, googleTimeoutMs = 10000 } = {}) {
  const verifyGoogle = googleVerifier || createGoogleVerifier({ webClientId: googleWebClientId, iosClientId: googleIosClientId, timeoutMs: googleTimeoutMs });
  const rateWindows = new Map();
  let concurrent = 0;
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!originAllowed(origin, allowedOrigins)) return send(res, 403, { error: { code: 'ORIGIN_NOT_ALLOWED', message: 'Trang web này chưa được phép dùng máy chủ GreenSteps.' } });
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}), 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', Vary: 'Origin' });
      return res.end();
    }
    if (req.method === 'GET' && pathname === '/api/health') return send(res, 200, { ok: true, service: 'greensteps-gemini', version: '1.3.1', configured: !!apiKey.trim(), model, googleConfigured: googleConfigurationReady(googleWebClientId, googleIosClientId) }, origin);
    if (req.method !== 'POST' || !['/api/chat', '/api/auth/google'].includes(pathname)) return send(res, 404, { error: { code: 'NOT_FOUND', message: 'Đường dẫn không tồn tại.' } }, origin);
    const now = Date.now();
    for (const [key, window] of rateWindows) if (window.until <= now) rateWindows.delete(key);
    const ip = `${pathname}:${req.socket.remoteAddress ?? 'unknown'}`;
    const window = rateWindows.get(ip) ?? { count: 0, until: now + 60000 };
    if (window.count >= limitPerMinute || concurrent >= 3) return send(res, 429, { error: { code: 'RATE_LIMITED', message: 'Đang có nhiều yêu cầu. Chờ một chút rồi gửi lại.', retryAfter: Math.max(1, Math.ceil((window.until - now) / 1000)) } }, origin);
    window.count++;
    rateWindows.set(ip, window);
    concurrent++;
    const abort = new AbortController();
    const cancel = () => { if (!res.writableEnded) abort.abort(); };
    req.once('aborted', cancel);
    res.once('close', cancel);
    try {
      const body = await readJson(req);
      const reply = pathname === '/api/auth/google'
        ? await verifyGoogle(body, { signal: abort.signal })
        : await generateReply(body, { apiKey, model, fetchImpl, timeoutMs, signal: abort.signal });
      send(res, 200, reply, origin);
    } catch (error) {
      const issue = error instanceof ApiError ? error : new ApiError(500, 'UPSTREAM_UNAVAILABLE', 'Máy chủ chưa xử lý được yêu cầu. Hãy thử lại.');
      send(res, issue.status, { error: { code: issue.code, message: issue.message, ...(issue.retryAfter ? { retryAfter: issue.retryAfter } : {}) } }, origin);
    } finally {
      concurrent--;
      req.removeListener('aborted', cancel);
      res.removeListener('close', cancel);
    }
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 45000;
  return server;
}

export async function startGateway({ env = process.env } = {}) {
  if (existsSync(path.join(root, '.env.local'))) process.loadEnvFile(path.join(root, '.env.local'));
  const port = Number(env.API_PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('API_PORT phải là số từ 1 đến 65535.');
  const server = createGateway({ apiKey: env.GEMINI_API_KEY ?? '', model: env.GEMINI_MODEL || DEFAULT_MODEL, googleWebClientId: env.GOOGLE_WEB_CLIENT_ID || env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || GOOGLE_CLIENTS.webClientId, googleIosClientId: env.GOOGLE_IOS_CLIENT_ID || env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || GOOGLE_CLIENTS.iosClientId, allowedOrigins: (env.API_ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean) });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, env.API_HOST || '0.0.0.0', resolve); });
  return { server, port, configured: !!env.GEMINI_API_KEY?.trim(), model: env.GEMINI_MODEL || DEFAULT_MODEL };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startGateway().then(({ server, port, configured, model }) => {
    console.log(`GreenSteps API: http://localhost:${port} · ${model}`);
    console.log(configured ? 'Đã đọc cấu hình khóa Gemini.' : 'Chưa có GEMINI_API_KEY. Thêm khóa vào .env.local rồi khởi động lại.');
    for (const event of ['SIGINT', 'SIGTERM']) process.on(event, () => { server.close(); server.closeAllConnections(); });
  }).catch(error => { console.error(error.code === 'EADDRINUSE' ? 'Cổng API đang được dùng. Dừng phiên npm start cũ rồi thử lại.' : 'Không khởi động được GreenSteps API. Kiểm tra API_PORT và .env.local.'); process.exitCode = 1; });
}
