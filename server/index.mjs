import http from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { ApiError, DEFAULT_MODEL, generateReply } from './gemini.mjs';
import { createGoogleVerifier, googleConfigurationReady, GOOGLE_CLIENTS } from './google.mjs';
import { recognizeScan, SCAN_BODY_LIMIT } from './scan.mjs';
import { createSocialService, isPublicSocialRoute, SOCIAL_MEDIA_BODY_LIMIT } from './social.mjs';
import { createCommunityService } from './community.mjs';
import { createCollectionPointService } from './collectionPoints.mjs';
import { createContentService } from './content.mjs';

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

async function readJson(req, { limit = BODY_LIMIT, timeoutMs = 15000, signal, limitCode = 'INVALID_REQUEST' } = {}) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new ApiError(415, 'INVALID_REQUEST', 'Yêu cầu phải có định dạng JSON.');
  if (Number(req.headers['content-length']) > limit) throw new ApiError(413, limitCode, 'Nội dung gửi lên quá dài.');
  if (signal?.aborted || req.aborted) throw new ApiError(499, 'CANCELLED', 'Yêu cầu đã dừng.');
  return new Promise((resolve, reject) => {
    let size = 0, settled = false;
    const chunks = [];
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
      if (error) { req.pause(); reject(error); }
      else resolve(value);
    };
    const onData = chunk => {
      size += chunk.length;
      if (size > limit) { finish(new ApiError(413, limitCode, 'Nội dung gửi lên quá dài.')); return; }
      chunks.push(chunk);
    };
    const onEnd = () => {
      try { finish(null, JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { finish(new ApiError(400, 'INVALID_REQUEST', 'Dữ liệu gửi lên không phải JSON hợp lệ.')); }
    };
    const onError = () => finish(new ApiError(400, 'INVALID_REQUEST', 'Chưa đọc được nội dung yêu cầu.'));
    const onAbort = () => finish(new ApiError(499, 'CANCELLED', 'Yêu cầu đã dừng.'));
    const timer = setTimeout(() => finish(new ApiError(408, 'TIMEOUT', 'Tải nội dung lên quá lâu. Hãy thử lại.')), Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000);
    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onError);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}

export function createGateway({ apiKey = '', model = DEFAULT_MODEL, fetchImpl = globalThis.fetch, timeoutMs = 30000, bodyTimeoutMs = 15000, allowedOrigins = [], limitPerMinute = 15, googleWebClientId = GOOGLE_CLIENTS.webClientId, googleIosClientId = GOOGLE_CLIENTS.iosClientId, googleAndroidClientId = GOOGLE_CLIENTS.androidClientId || '', googleVerifier, googleTimeoutMs = 10000, social = null, socialDbPath, community = null, communityDbPath, collectionPoints = null, collectionPointsDbPath, collectionPointsAdminToken = '', content = null, contentDbPath, adminBootstrapToken = '', socialLimitPerMinute = 240, socialAuthLimitPerMinute = 12 } = {}) {
  const verifyGoogle = googleVerifier || createGoogleVerifier({ webClientId: googleWebClientId, iosClientId: googleIosClientId, androidClientId: googleAndroidClientId, timeoutMs: googleTimeoutMs });
  const ownsSocial = !social && !!socialDbPath;
  const socialService = social || (ownsSocial ? createSocialService({ dbPath: socialDbPath }) : null);
  const ownsCommunity = !community && !!communityDbPath;
  const communityService = community || (ownsCommunity ? createCommunityService({ dbPath: communityDbPath }) : null);
  const ownsCollectionPoints = !collectionPoints && !!collectionPointsDbPath;
  const collectionPointService = collectionPoints || (ownsCollectionPoints ? createCollectionPointService({dbPath:collectionPointsDbPath,adminToken:collectionPointsAdminToken}) : null);
  const ownsContent = !content && !!contentDbPath;
  const contentService = content || (ownsContent ? createContentService({dbPath:contentDbPath}) : null);
  const adminWindows=new Map();
  const communityActions = new Set(['posts', 'postedit', 'postdelete', 'comments', 'comment', 'commentlike', 'like', 'postimage']);
  const rateWindows = new Map();
  const socialWindows = new Map();
  let socialConcurrent = 0;
  let concurrent = 0;
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!originAllowed(origin, allowedOrigins)) return send(res, 403, { error: { code: 'ORIGIN_NOT_ALLOWED', message: 'Trang web này chưa được phép dùng máy chủ GreenSteps.' } });
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch { return send(res, 400, { error: { code: 'INVALID_REQUEST', message: 'Đường dẫn chưa hợp lệ.' } }, origin); }
    const pathname = url.pathname;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}), 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600', Vary: 'Origin' });
      return res.end();
    }
    if (req.method === 'GET' && pathname === '/api/health') return send(res, 200, { ok: true, service: 'greensteps-gemini', version: '1.5.0', configured: !!apiKey.trim(), model, googleConfigured: googleConfigurationReady(googleWebClientId, googleIosClientId, googleAndroidClientId), googleAndroidConfigured: !!googleAndroidClientId && googleConfigurationReady(googleWebClientId, googleIosClientId, googleAndroidClientId), socialConfigured: !!socialService, communityConfigured: !!communityService }, origin);
    if(req.method==='GET'&&pathname==='/api/catalog'){
      if(!contentService)return send(res,503,{error:{code:'CONTENT_UNAVAILABLE',message:'Chưa có dữ liệu nội dung.'}},origin);
      return send(res,200,contentService.publicCatalog(),origin);
    }
    if(pathname==='/api/admin'||pathname.startsWith('/api/admin/')){
      try{
        if(!socialService)throw new ApiError(503,'ADMIN_UNAVAILABLE','Chưa bật máy chủ tài khoản.');
        const actor=socialService.authorize(req.headers.authorization);
        const now=Date.now();
        for(const [key,value] of adminWindows)if(value.until<=now)adminWindows.delete(key);
        const existing=adminWindows.get(actor.id)||{until:now+60000,count:0};
        if(existing.count>=120)throw new ApiError(429,'RATE_LIMITED','Quá nhiều yêu cầu quản trị.');
        existing.count++;adminWindows.set(actor.id,existing);
        if(req.method==='GET'&&pathname==='/api/admin/setup-status')return send(res,200,socialService.adminSetupStatus(actor),origin);
        if(req.method==='POST'&&pathname==='/api/admin/bootstrap'){
          const body=await readJson(req,{limit:4096,timeoutMs:bodyTimeoutMs});
          return send(res,200,socialService.adminBootstrap(actor,body?.setupToken,adminBootstrapToken),origin);
        }
        socialService.requireAdmin(actor);
        const body=['POST','PUT'].includes(req.method)?await readJson(req,{limit:BODY_LIMIT,timeoutMs:bodyTimeoutMs}):undefined;
        const command=pathname.slice('/api/admin/'.length);
        if(req.method==='GET'&&command==='me')return send(res,200,{account:{id:actor.id,name:actor.name,role:actor.role}},origin);
        if(req.method==='GET'&&command==='dashboard'){
          return send(res,200,{...socialService.adminStats(),...(communityService?.adminStats()||{}),...(collectionPointService?.adminStats()||{}),...(contentService?.stats()||{}),scansNote:'Đây là số lượt nhận diện AI thành công qua máy chủ kể từ khi lưu thống kê; không phải số lượt người dùng xác nhận phân loại trên từng thiết bị.'},origin);
        }
        if(req.method==='GET'&&command==='users')return send(res,200,socialService.adminUsers(url.searchParams.get('q')||''),origin);
        if(req.method==='POST'&&command==='user')return send(res,200,socialService.adminUpdateUser(actor,body),origin);
        if(req.method==='GET'&&['posts','comments'].includes(command)){
          if(!communityService)throw new ApiError(503,'COMMUNITY_UNAVAILABLE','Cộng đồng chưa bật.');
          return send(res,200,communityService.adminList(command),origin);
        }
        if(req.method==='POST'&&command==='moderate'){
          if(!communityService)throw new ApiError(503,'COMMUNITY_UNAVAILABLE','Cộng đồng chưa bật.');
          return send(res,200,communityService.adminRemove(body?.kind,body?.id),origin);
        }
        if(command==='points'){
          if(!collectionPointService)throw new ApiError(503,'COLLECTION_UNAVAILABLE','Điểm thu gom chưa bật.');
          if(req.method==='GET')return send(res,200,collectionPointService.handle({method:'GET',pathname:'/api/collection-points'}),origin);
          if(req.method==='POST'){
            if(!['create','update','delete'].includes(body?.action))throw new ApiError(400,'INVALID_REQUEST','Thao tác không hợp lệ.');
            const method=body.action==='create'?'POST':body.action==='update'?'PUT':'DELETE';
            const id=body.action==='create'?'':String(body?.id||'');
            const pathname='/api/collection-points'+(id?'/'+encodeURIComponent(id):'');
            return send(res,200,collectionPointService.handle({method,pathname,body:body?.point,adminAuthorized:true}),origin);
          }
        }
        if(command==='content'){
          if(!contentService)throw new ApiError(503,'CONTENT_UNAVAILABLE','Nội dung chưa bật.');
          if(req.method==='GET')return send(res,200,contentService.list(),origin);
          if(req.method==='POST'){
            if(body?.action==='create')return send(res,200,contentService.create(body?.item),origin);
            if(body?.action==='update')return send(res,200,contentService.update(body?.id,body?.item),origin);
            if(body?.action==='delete')return send(res,200,contentService.remove(body?.id),origin);
            throw new ApiError(400,'INVALID_REQUEST','Thao tác nội dung không hợp lệ.');
          }
        }
        throw new ApiError(404,'NOT_FOUND','Không tìm thấy chức năng quản trị.');
      }catch(error){
        const issue=error instanceof ApiError?error:new ApiError(500,'ADMIN_ERROR','Không hoàn tất được thao tác quản trị.');
        return send(res,issue.status,{error:{code:issue.code,message:issue.message}},origin);
      }
    }
    if (pathname === '/api/collection-points' || pathname.startsWith('/api/collection-points/')) {
      if (!collectionPointService) return send(res,503,{error:{code:'COLLECTION_UNAVAILABLE',message:'Chưa bật dữ liệu điểm thu gom.'}},origin);
      if (!['GET','POST','PUT','DELETE'].includes(req.method)) return send(res,405,{error:{code:'INVALID_REQUEST',message:'Phương thức chưa được hỗ trợ.'}},origin);
      try {
        const body = ['POST','PUT'].includes(req.method) ? await readJson(req,{limit:BODY_LIMIT,timeoutMs:bodyTimeoutMs}) : undefined;
        const result=collectionPointService.handle({method:req.method,pathname,body,authorization:req.headers.authorization});
        return send(res,200,result,origin);
      } catch(error) {
        const issue=error instanceof ApiError?error:new ApiError(500,'COLLECTION_UNAVAILABLE','Chưa đọc hoặc cập nhật được điểm thu gom.');
        return send(res,issue.status,{error:{code:issue.code,message:issue.message}},origin);
      }
    }
    if (pathname.startsWith('/api/social/')) {
      if (!socialService) return send(res, 503, { error: { code: 'SOCIAL_UNAVAILABLE', message: 'Máy chủ chưa bật tài khoản và tin nhắn chung. Hãy cập nhật máy chủ GreenSteps.' } }, origin);
      if (!['GET', 'POST'].includes(req.method)) return send(res, 405, { error: { code: 'INVALID_REQUEST', message: 'Phương thức chưa được hỗ trợ.' } }, origin);
      const abort = new AbortController();
      const cancel = () => { if (!res.writableEnded) abort.abort(); };
      req.once('aborted', cancel); res.once('close', cancel);
      let counted = false;
      try {
        const publicRoute = isPublicSocialRoute(req.method, pathname) || (req.method === 'GET' && pathname === '/api/social/avatar');
        // Validate protected requests before accepting their potentially large body.
        const actor = publicRoute ? null : socialService.authorize(req.headers.authorization);
        const at = Date.now();
        for (const [key, window] of socialWindows) if (window.until <= at) socialWindows.delete(key);
        const key = publicRoute ? `auth:${pathname}:${req.socket.remoteAddress || 'unknown'}` : `user:${actor.id}`;
        const window = socialWindows.get(key) || { count: 0, until: at + 60000 };
        const limit = publicRoute ? socialAuthLimitPerMinute : socialLimitPerMinute;
        if (window.count >= limit || socialConcurrent >= 12 || socialWindows.size >= 10000 && !socialWindows.has(key)) throw new ApiError(429, 'RATE_LIMITED', 'Đang có nhiều yêu cầu. Chờ một chút rồi thử lại.', Math.max(1, Math.ceil((window.until - at) / 1000)));
        window.count++; socialWindows.set(key, window); socialConcurrent++; counted = true;
        const mediaUpload = req.method === 'POST' && (pathname === '/api/social/media' || pathname === '/api/social/postimage');
        const body = req.method === 'POST' ? await readJson(req, { limit: mediaUpload ? SOCIAL_MEDIA_BODY_LIMIT : BODY_LIMIT, timeoutMs: bodyTimeoutMs, signal: abort.signal, limitCode: mediaUpload ? 'MEDIA_TOO_LARGE' : 'INVALID_REQUEST' }) : undefined;
        const action = pathname.slice('/api/social/'.length);
        const reply = communityActions.has(action)
          ? communityService
            ? communityService.handle({ method: req.method, pathname, query: url.searchParams, body, actor })
            : (() => { throw new ApiError(503, 'COMMUNITY_UNAVAILABLE', 'Máy chủ chưa bật cơ sở dữ liệu Cộng đồng.'); })()
          : await socialService.handle({ method: req.method, pathname, query: url.searchParams, body, authorization: req.headers.authorization, signal: abort.signal });
        if (!abort.signal.aborted) {
          if (action === 'profile' && communityService && reply?.account) communityService.syncProfile(reply.account.id,reply.account.name,reply.account.avatar);
          send(res,200,reply,origin);
        }
      } catch (error) {
        const communityRequest = communityActions.has(pathname.slice('/api/social/'.length));
        const issue = error instanceof ApiError ? error : new ApiError(500, communityRequest ? 'COMMUNITY_UNAVAILABLE' : 'SOCIAL_UNAVAILABLE', communityRequest ? 'Chưa xử lý được dữ liệu Cộng đồng. Hãy thử lại.' : 'Chưa lưu hoặc đọc được tin nhắn. Hãy thử lại.');
        if (!req.complete && !res.headersSent) { res.setHeader('Connection', 'close'); res.once('finish', () => req.destroy()); }
        send(res, issue.status, { error: { code: issue.code, message: issue.message, ...(issue.retryAfter ? { retryAfter: issue.retryAfter } : {}) } }, origin);
      } finally {
        if (counted) socialConcurrent--;
        req.removeListener('aborted', cancel); res.removeListener('close', cancel);
      }
      return;
    }
    if (req.method !== 'POST' || !['/api/chat', '/api/auth/google', '/api/scan'].includes(pathname)) return send(res, 404, { error: { code: 'NOT_FOUND', message: 'Đường dẫn không tồn tại.' } }, origin);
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
      const scanning = pathname === '/api/scan';
      const body = await readJson(req, { limit: scanning ? SCAN_BODY_LIMIT : BODY_LIMIT, timeoutMs: bodyTimeoutMs, signal: abort.signal, limitCode: scanning ? 'IMAGE_TOO_LARGE' : 'INVALID_REQUEST' });
      let reply = pathname === '/api/auth/google'
        ? await verifyGoogle(body, { signal: abort.signal })
        : scanning
          ? await recognizeScan(body, { apiKey, model, fetchImpl, timeoutMs, signal: abort.signal })
          : await generateReply(body, { apiKey, model, fetchImpl, timeoutMs, signal: abort.signal });
      if (abort.signal.aborted) return;
      if (pathname === '/api/auth/google' && socialService) reply = { ...reply, social: socialService.googleSession(reply.user, abort.signal) };
      if(scanning && contentService) contentService.recordScan();
      send(res, 200, reply, origin);
    } catch (error) {
      const issue = error instanceof ApiError ? error : new ApiError(500, 'UPSTREAM_UNAVAILABLE', 'Máy chủ chưa xử lý được yêu cầu. Hãy thử lại.');
      if (!req.complete && !res.headersSent) {
        // Finish the error response, then close a partial/oversized upload.
        res.setHeader('Connection', 'close');
        res.once('finish', () => req.destroy());
      }
      send(res, issue.status, { error: { code: issue.code, message: issue.message, ...(issue.retryAfter ? { retryAfter: issue.retryAfter } : {}) } }, origin);
    } finally {
      concurrent--;
      req.removeListener('aborted', cancel);
      res.removeListener('close', cancel);
    }
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 45000;
  if (ownsSocial) server.once('close', () => socialService.close());
  if (ownsCommunity) server.once('close', () => communityService.close());
  if (ownsCollectionPoints) server.once('close', () => collectionPointService.close());
  if (ownsContent) server.once('close',()=>contentService.close());
  return server;
}

export async function startGateway({ env = process.env } = {}) {
  if (existsSync(path.join(root, '.env.local'))) process.loadEnvFile(path.join(root, '.env.local'));
  const port = Number(env.API_PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('API_PORT phải là số từ 1 đến 65535.');
  const server = createGateway({ apiKey: env.GEMINI_API_KEY ?? '', model: env.GEMINI_MODEL || DEFAULT_MODEL, googleWebClientId: env.GOOGLE_WEB_CLIENT_ID || env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || GOOGLE_CLIENTS.webClientId, googleIosClientId: env.GOOGLE_IOS_CLIENT_ID || env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || GOOGLE_CLIENTS.iosClientId, googleAndroidClientId: env.GOOGLE_ANDROID_CLIENT_ID || env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || GOOGLE_CLIENTS.androidClientId || '', allowedOrigins: (env.API_ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean), socialDbPath: env.SOCIAL_DB_PATH || path.join(root, 'server', 'data', 'social.sqlite'), communityDbPath: env.COMMUNITY_DB_PATH || path.join(root, 'server', 'data', 'community.sqlite'), collectionPointsDbPath: env.COLLECTION_POINTS_DB_PATH || path.join(root,'server','data','collection_points.sqlite'), collectionPointsAdminToken:env.COLLECTION_POINTS_ADMIN_TOKEN || '', contentDbPath:env.CONTENT_DB_PATH || path.join(root,'server','data','content.sqlite'), adminBootstrapToken:env.ADMIN_BOOTSTRAP_TOKEN || '' });
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, env.API_HOST || '0.0.0.0', resolve); }); }
  catch (error) { server.close(); throw error; }
  return { server, port, configured: !!env.GEMINI_API_KEY?.trim(), model: env.GEMINI_MODEL || DEFAULT_MODEL };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startGateway().then(({ server, port }) => {
    console.log(`GreenSteps API đang chạy tại http://localhost:${port}`);
    for (const event of ['SIGINT', 'SIGTERM']) process.on(event, () => { server.close(); server.closeAllConnections(); });
  }).catch(error => { console.error(error.code === 'EADDRINUSE' ? 'Cổng API đang được dùng. Dừng phiên npm start cũ rồi thử lại.' : 'Không khởi động được GreenSteps API. Kiểm tra API_PORT và .env.local.'); process.exitCode = 1; });
}
