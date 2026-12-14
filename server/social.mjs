import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHash, pbkdf2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ApiError } from './gemini.mjs';

const derive = promisify(pbkdf2);
const PASSWORD_ITERATIONS = 210000;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const SOCIAL_IMAGE_BYTES = 3 * 1024 * 1024;
export const SOCIAL_AUDIO_BYTES = 6 * 1024 * 1024;
export const SOCIAL_MEDIA_BODY_LIMIT = SOCIAL_AUDIO_BYTES / 3 * 4 + 16 * 1024;
const ACCOUNT_MEDIA_QUOTA = 100 * 1024 * 1024;
const PUBLIC_ROUTES = new Set(['register', 'login', 'recover']);
const DUMMY_PASSWORD = { algorithm: 'PBKDF2-SHA256', iterations: PASSWORD_ITERATIONS, salt: '0'.repeat(32), hash: '0'.repeat(64) };
const sha = value => createHash('sha256').update(value).digest('hex');
const randomId = prefix => `${prefix}_${randomBytes(12).toString('hex')}`;
const iso = value => new Date(value).toISOString();
const normalizedEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const normalizeName = value => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const fail = (status, code, message) => { throw new ApiError(status, code, message); };
const ensureActive = signal => { if (signal?.aborted) fail(499, 'CANCELLED', 'Yêu cầu đã dừng.'); };
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const invalid = () => fail(400, 'INVALID_REQUEST', 'Thông tin gửi lên chưa hợp lệ.');
const cleanText = (value, limit, { required = true } = {}) => {
  if (typeof value !== 'string' || value.length > limit) invalid();
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (required && !text) invalid();
  return text;
};
function emailInput(value) {
  const email = normalizedEmail(value);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid();
  return email;
}
function passwordInput(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 256 || !/[A-Za-zÀ-ỹ]/.test(value) || !/\d/.test(value)) {
    fail(400, 'PASSWORD_WEAK', 'Mật khẩu cần 8–256 ký tự, có cả chữ và số.');
  }
  return value;
}
function publicAvatar(value, fallback = 'av_nonla_big') {
  if (!value) return fallback;
  if (typeof value !== 'string' || value.length > 2048) invalid();
  if (/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(value)) return value;
  try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) return url.href; } catch {}
  // Private device paths cannot serve as another person's avatar.
  fail(400, 'INVALID_AVATAR', 'Ảnh đại diện chia sẻ cần dùng ảnh có sẵn hoặc liên kết HTTPS.');
}
function recoveryVerifier(value) {
  if (!object(value) || value.algorithm !== 'PBKDF2-SHA256' || value.iterations !== PASSWORD_ITERATIONS
    || !/^[a-f0-9]{32}$/.test(value.salt || '') || !/^[a-f0-9]{64}$/.test(value.hash || '')) invalid();
  return { algorithm: value.algorithm, iterations: value.iterations, salt: value.salt, hash: value.hash };
}
async function hashSecret(secret) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(secret, Buffer.from(salt, 'hex'), PASSWORD_ITERATIONS, 32, 'sha256');
  return { algorithm: 'PBKDF2-SHA256', iterations: PASSWORD_ITERATIONS, salt, hash: hash.toString('hex') };
}
async function verifySecret(record, secret) {
  if (!object(record) || typeof secret !== 'string' || secret.length > 256) return false;
  let validated;
  try { validated = recoveryVerifier(record); } catch { return false; }
  const actual = await derive(secret, Buffer.from(validated.salt, 'hex'), validated.iterations, 32, 'sha256');
  return timingSafeEqual(actual, Buffer.from(validated.hash, 'hex'));
}
async function makeRecovery() {
  const code = randomBytes(16).toString('hex').toUpperCase();
  return { recoveryCode: code.match(/.{1,8}/g).join('-'), verifier: await hashSecret(code) };
}
function cursor(value, fallback = 0) {
  if (value == null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) invalid();
  return number;
}
function pageLimit(value, fallback = 50, max = 100) {
  const size = cursor(value, fallback);
  if (size < 1 || size > max) invalid();
  return size;
}
function clientIdInput(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(value)) invalid();
  return value;
}
export function decodeMedia(body) {
  if (!object(body) || !['image', 'audio'].includes(body.kind) || typeof body.mimeType !== 'string' || typeof body.data !== 'string') invalid();
  const mime = body.mimeType.toLowerCase().split(';')[0].trim();
  const aliases = { 'audio/m4a': 'audio/mp4', 'audio/x-m4a': 'audio/mp4', 'audio/x-wav': 'audio/wav' };
  const mimeType = aliases[mime] || mime;
  const kinds = { 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'audio/mp4': 'audio', 'audio/aac': 'audio', 'audio/wav': 'audio', 'audio/ogg': 'audio', 'audio/webm': 'audio', 'audio/mpeg': 'audio' };
  if (kinds[mimeType] !== body.kind) fail(400, 'INVALID_MEDIA', 'Định dạng ảnh hoặc ghi âm chưa được hỗ trợ.');
  const maximum = body.kind === 'image' ? SOCIAL_IMAGE_BYTES : SOCIAL_AUDIO_BYTES;
  if (body.data.length > Math.ceil(maximum / 3) * 4) fail(413, 'MEDIA_TOO_LARGE', 'Ảnh tối đa 3 MB, ghi âm tối đa 6 MB.');
  if (!body.data || body.data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.data)) fail(400, 'INVALID_MEDIA', 'Dữ liệu ảnh hoặc ghi âm chưa hợp lệ.');
  const bytes = Buffer.from(body.data, 'base64');
  if (!bytes.length || bytes.length > maximum || bytes.toString('base64') !== body.data) fail(400, 'INVALID_MEDIA', 'Dữ liệu ảnh hoặc ghi âm chưa hợp lệ.');
  const ascii = (start, end) => bytes.subarray(start, end).toString('ascii');
  const magic = {
    'image/jpeg': bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    'image/png': bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/webp': ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP',
    'audio/mp4': bytes.length >= 12 && ascii(4, 8) === 'ftyp',
    'audio/aac': bytes.length >= 7 && bytes[0] === 255 && (bytes[1] & 0xf6) === 0xf0,
    'audio/wav': ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE',
    'audio/ogg': ascii(0, 4) === 'OggS',
    'audio/webm': bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
    'audio/mpeg': ascii(0, 3) === 'ID3' || (bytes.length >= 3 && bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0),
  };
  if (!magic[mimeType]) fail(400, 'INVALID_MEDIA', 'Nội dung không khớp định dạng ảnh hoặc ghi âm.');
  const duration = body.kind === 'audio' ? Number(body.duration ?? 0) : null;
  if (duration !== null && (!Number.isFinite(duration) || duration < 0 || duration > 120)) fail(400, 'INVALID_MEDIA', 'Ghi âm tối đa 120 giây.');
  return { kind: body.kind, mimeType, bytes, duration };
}

export const isPublicSocialRoute = (method, pathname) => method === 'POST' && PUBLIC_ROUTES.has(pathname.replace('/api/social/', ''));

/** Shared application accounts and one-to-one chat. No user-provided sender ID
 * authorizes a request. Every read/write uses the account from a stored session.
 */
export function createSocialService({ dbPath = ':memory:', now = () => Date.now(), sessionMs = SESSION_MS } = {}) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS social_accounts (
        id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_key TEXT NOT NULL,
        name TEXT NOT NULL, search_name TEXT NOT NULL, email TEXT NOT NULL, avatar TEXT NOT NULL,
        password TEXT, recovery TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        UNIQUE(provider,provider_key)
      );
      CREATE TABLE IF NOT EXISTS social_sessions (
        token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS social_sessions_account ON social_sessions(account_id,created_at);
      CREATE TABLE IF NOT EXISTS social_media (
        id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES social_accounts(id), client_id TEXT NOT NULL,
        kind TEXT NOT NULL, mime_type TEXT NOT NULL, size INTEGER NOT NULL, duration REAL,
        bytes BLOB NOT NULL, digest TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(owner_id,client_id)
      );
      CREATE TABLE IF NOT EXISTS social_messages (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT NOT NULL,
        sender_id TEXT NOT NULL REFERENCES social_accounts(id), recipient_id TEXT NOT NULL REFERENCES social_accounts(id),
        type TEXT NOT NULL, text TEXT NOT NULL, media_id TEXT REFERENCES social_media(id), post TEXT,
        digest TEXT NOT NULL, created_at INTEGER NOT NULL, read_at INTEGER,
        UNIQUE(sender_id,client_id), CHECK(sender_id<>recipient_id)
      );
      CREATE TABLE IF NOT EXISTS friendships (
        low_id TEXT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
        high_id TEXT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
        requested_by TEXT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
        state TEXT NOT NULL CHECK(state IN ('pending','accepted')),
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        PRIMARY KEY(low_id,high_id), CHECK(low_id<high_id)
      );
      CREATE INDEX IF NOT EXISTS friendships_high ON friendships(high_id,state);
      CREATE TABLE IF NOT EXISTS social_presence (
        account_id TEXT PRIMARY KEY REFERENCES social_accounts(id) ON DELETE CASCADE,
        last_seen INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS social_messages_pair ON social_messages(sender_id,recipient_id,seq);
      CREATE INDEX IF NOT EXISTS social_messages_recipient ON social_messages(recipient_id,sender_id,read_at,seq);
    `);
    const columns=db.prepare('PRAGMA table_info(social_accounts)').all().map(c=>c.name);
    if(!columns.includes('role')) db.exec("ALTER TABLE social_accounts ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))");
    if(!columns.includes('blocked')) db.exec('ALTER TABLE social_accounts ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0');
  } catch (error) { db.close(); throw error; }
  let closed = false;
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const ownAccount = row => ({ id: row.id, provider: row.provider, name: row.name, email: row.email, avatar: row.avatar, createdAt: iso(row.created_at), role: row.role || 'user', blocked: !!row.blocked });
  const peerAccount = row => ({ id: row.id, provider: row.provider, name: row.name, avatar: row.avatar });
  const pair = (a,b) => a < b ? [a,b] : [b,a];
  const friendship = (a,b) => {
    const [low,high]=pair(a,b);
    return one('SELECT * FROM friendships WHERE low_id=? AND high_id=?',low,high);
  };
  const statusFor = (a,b) => {
    const relation=friendship(a,b);
    return !relation?'none':relation.state==='accepted'?'friends':relation.requested_by===a?'sent':'received';
  };
  const onlineFor = id => {
    const presence=one('SELECT last_seen FROM social_presence WHERE account_id=?',id);
    return !!presence && now()-presence.last_seen < 65000;
  };
  const decoratedPeer = (actor,row) => ({...peerAccount(row),friendStatus:statusFor(actor.id,row.id),online:onlineFor(row.id)});
  const touch = actor => run('INSERT INTO social_presence(account_id,last_seen) VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET last_seen=excluded.last_seen',actor.id,now());
  function friends(actor) {
    const relations=all("SELECT * FROM friendships WHERE low_id=? OR high_id=? ORDER BY updated_at DESC LIMIT 200",actor.id,actor.id);
    const accepted=[],incoming=[],outgoing=[];
    for(const row of relations){
      const id=row.low_id===actor.id?row.high_id:row.low_id;
      const peer=accountRow(id);if(!peer)continue;
      const data=decoratedPeer(actor,peer);
      if(row.state==='accepted')accepted.push(data);
      else if(row.requested_by===actor.id)outgoing.push(data);
      else incoming.push(data);
    }
    return {friends:accepted,incoming,outgoing};
  }
  function friendAction(actor,body) {
    if(!object(body)||!['send','accept','decline','cancel','remove'].includes(body.action))invalid();
    const peer=peerFor(actor,body.peerId),[low,high]=pair(actor.id,peer.id),old=friendship(actor.id,peer.id);
    const action=body.action;
    if(action==='send') {
      if(old?.state==='accepted')return {status:'friends'};
      if(old?.state==='pending')return {status:statusFor(actor.id,peer.id)};
      run("INSERT INTO friendships(low_id,high_id,requested_by,state,created_at,updated_at) VALUES (?,?,?,'pending',?,?)",low,high,actor.id,now(),now());
    }else if(action==='accept') {
      if(!old||old.state!=='pending'||old.requested_by===actor.id)fail(409,'CONFLICT','Không có lời mời kết bạn hợp lệ.');
      run("UPDATE friendships SET state='accepted',updated_at=? WHERE low_id=? AND high_id=?",now(),low,high);
    }else if(action==='decline') {
      if(!old||old.state!=='pending'||old.requested_by===actor.id)fail(409,'CONFLICT','Không có lời mời để từ chối.');
      run('DELETE FROM friendships WHERE low_id=? AND high_id=?',low,high);
    }else if(action==='cancel') {
      if(!old||old.state!=='pending'||old.requested_by!==actor.id)fail(409,'CONFLICT','Không có lời mời đã gửi.');
      run('DELETE FROM friendships WHERE low_id=? AND high_id=?',low,high);
    }else{
      if(!old||old.state!=='accepted')fail(409,'CONFLICT','Hai tài khoản chưa là bạn bè.');
      run('DELETE FROM friendships WHERE low_id=? AND high_id=?',low,high);
    }
    return {status:statusFor(actor.id,peer.id)};
  }
  const accountRow = id => one('SELECT * FROM social_accounts WHERE id=?', id);
  const mediaView = row => row ? ({ id: row.id, kind: row.kind, mimeType: row.mime_type, size: row.size, duration: row.duration }) : null;
  const messageView = row => row ? ({ id: `msg_${row.seq}`, seq: row.seq, clientId: row.client_id, senderId: row.sender_id, recipientId: row.recipient_id,
    type: row.type, text: row.text, media: row.media_id ? mediaView(one('SELECT id,kind,mime_type,size,duration FROM social_media WHERE id=?', row.media_id)) : null,
    post: row.post ? JSON.parse(row.post) : null, createdAt: iso(row.created_at), readAt: row.read_at == null ? null : iso(row.read_at) }) : null;
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function prune() {
    run('DELETE FROM social_sessions WHERE expires_at<=?', now());
    run("DELETE FROM social_media WHERE created_at<? AND NOT EXISTS (SELECT 1 FROM social_messages WHERE media_id=social_media.id) AND NOT EXISTS (SELECT 1 FROM social_accounts WHERE avatar='avatar_' || substr(social_media.id,7))", now() - 24 * 60 * 60 * 1000);
  }
  // A failed persistent-store cleanup must fail startup and release the handle.
  // Never substitute a fresh in-memory store for an unavailable database.
  try { prune(); } catch (error) { db.close(); throw error; }
  function issueSession(account) {
    const created = now(), expires = created + sessionMs;
    const token = randomBytes(32).toString('base64url');
    run('DELETE FROM social_sessions WHERE expires_at<=?', created);
    run('INSERT INTO social_sessions(token_hash,account_id,created_at,expires_at) VALUES(?,?,?,?)', sha(token), account.id, created, expires);
    run('DELETE FROM social_sessions WHERE account_id=? AND token_hash NOT IN (SELECT token_hash FROM social_sessions WHERE account_id=? ORDER BY created_at DESC,rowid DESC LIMIT 16)', account.id, account.id);
    return { account: ownAccount(account), session: { token, expiresAt: iso(expires) } };
  }
  function authorize(authorization) {
    const match = typeof authorization === 'string' && authorization.match(/^Bearer ([A-Za-z0-9_-]{43})$/i);
    if (!match) fail(401, 'INVALID_SESSION', 'Đăng nhập lại để dùng tin nhắn.');
    const row = one('SELECT a.*,s.token_hash,s.expires_at FROM social_sessions s JOIN social_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?', sha(match[1]), now());
    if (!row) fail(401, 'INVALID_SESSION', 'Phiên tin nhắn đã hết hạn. Vui lòng đăng nhập lại.');
    if(row.blocked) fail(403,'ACCOUNT_BLOCKED','Tài khoản của bạn đã bị khóa.');
    return row;
  }
  function peerFor(actor, id) {
    if (typeof id !== 'string' || !/^usr_[a-f0-9]{24}$/.test(id) || id === actor.id) invalid();
    const peer = accountRow(id);
    if (!peer) fail(404, 'USER_NOT_FOUND', 'Không tìm thấy người nhận.');
    return peer;
  }
  function reads(actorId, peerId) {
    return {
      readSeq: one('SELECT COALESCE(MAX(seq),0) n FROM social_messages WHERE sender_id=? AND recipient_id=? AND read_at IS NOT NULL', peerId, actorId).n,
      peerReadSeq: one('SELECT COALESCE(MAX(seq),0) n FROM social_messages WHERE sender_id=? AND recipient_id=? AND read_at IS NOT NULL', actorId, peerId).n,
    };
  }
  async function register(body, signal) {
    if (!object(body)) invalid();
    const email = emailInput(body.email), name = cleanText(body.name, 60), password = passwordInput(body.password), avatar = publicAvatar(body.avatar);
    const importedRecovery = body.recoveryVerifier === undefined ? null : recoveryVerifier(body.recoveryVerifier);
    if (one("SELECT id FROM social_accounts WHERE provider='local' AND provider_key=?", email)) fail(409, 'EMAIL_EXISTS', 'Email này đã có tài khoản. Hãy đăng nhập bằng mật khẩu của tài khoản đó.');
    const [passwordRecord, recovery] = await Promise.all([hashSecret(password), importedRecovery ? Promise.resolve({ verifier: importedRecovery }) : makeRecovery()]);
    ensureActive(signal);
    const at = now(), id = randomId('usr');
    return atomic(() => {
      if (one("SELECT id FROM social_accounts WHERE provider='local' AND provider_key=?", email)) fail(409, 'EMAIL_EXISTS', 'Email này đã có tài khoản. Hãy đăng nhập bằng mật khẩu của tài khoản đó.');
      run('INSERT INTO social_accounts(id,provider,provider_key,name,search_name,email,avatar,password,recovery,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, 'local', email, name, normalizeName(name), email, avatar, JSON.stringify(passwordRecord), JSON.stringify(recovery.verifier), at, at);
      return { ...issueSession(accountRow(id)), ...(recovery.recoveryCode ? { recoveryCode: recovery.recoveryCode } : {}) };
    });
  }
  async function login(body, signal) {
    if (!object(body)) invalid();
    const email = emailInput(body.email);
    if (typeof body.password !== 'string' || body.password.length > 256) invalid();
    const account = one("SELECT * FROM social_accounts WHERE provider='local' AND provider_key=?", email);
    const valid = await verifySecret(account?.password ? JSON.parse(account.password) : DUMMY_PASSWORD, body.password);
    ensureActive(signal);
    if (!account || !valid || accountRow(account.id)?.password !== account.password) fail(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu chưa đúng.');
    if(account.blocked) fail(403,'ACCOUNT_BLOCKED','Tài khoản của bạn đã bị khóa.');
    return issueSession(account);
  }
  async function recover(body, signal) {
    if (!object(body)) invalid();
    const email = emailInput(body.email), password = passwordInput(body.password);
    const code = typeof body.recoveryCode === 'string' ? body.recoveryCode.replace(/[\s-]/g, '').toUpperCase() : '';
    if (!/^[A-F0-9]{32}$/.test(code)) fail(401, 'RECOVERY_FAILED', 'Email hoặc mã khôi phục chưa đúng.');
    const account = one("SELECT * FROM social_accounts WHERE provider='local' AND provider_key=?", email);
    const valid = await verifySecret(account?.recovery ? JSON.parse(account.recovery) : DUMMY_PASSWORD, code);
    if (!account || !valid) fail(401, 'RECOVERY_FAILED', 'Email hoặc mã khôi phục chưa đúng.');
    const [passwordRecord, recovery] = await Promise.all([hashSecret(password), makeRecovery()]);
    ensureActive(signal);
    return atomic(() => {
      if (accountRow(account.id)?.recovery !== account.recovery) fail(401, 'RECOVERY_FAILED', 'Email hoặc mã khôi phục chưa đúng.');
      run('UPDATE social_accounts SET password=?,recovery=?,updated_at=? WHERE id=?', JSON.stringify(passwordRecord), JSON.stringify(recovery.verifier), now(), account.id);
      run('DELETE FROM social_sessions WHERE account_id=?', account.id);
      return { account: ownAccount(accountRow(account.id)), recoveryCode: recovery.recoveryCode };
    });
  }
  async function changePassword(actor, body, authorization, signal) {
    if (!object(body) || actor.provider !== 'local') fail(400, 'PASSWORD_PROVIDER', 'Mật khẩu tài khoản này do nhà cung cấp đăng nhập quản lý.');
    const password = passwordInput(body.password);
    if (!await verifySecret(JSON.parse(actor.password), body.currentPassword)) fail(401, 'INVALID_CREDENTIALS', 'Mật khẩu hiện tại chưa đúng.');
    if (password === body.currentPassword) fail(400, 'PASSWORD_UNCHANGED', 'Mật khẩu mới cần khác mật khẩu hiện tại.');
    const record = await hashSecret(password); ensureActive(signal);
    return atomic(() => {
      const current = authorize(authorization);
      if (current.password !== actor.password) fail(401, 'INVALID_SESSION', 'Tài khoản đã thay đổi. Vui lòng đăng nhập lại.');
      run('UPDATE social_accounts SET password=?,updated_at=? WHERE id=?', JSON.stringify(record), now(), actor.id);
      run('DELETE FROM social_sessions WHERE account_id=?', actor.id);
      return issueSession(accountRow(actor.id));
    });
  }
  function users(actor, query) {
    const limit = pageLimit(query.get('limit'), 30, 100), q = cleanText(query.get('q') || '', 254, { required: false });
    const normalized = normalizeName(q), email = normalizedEmail(q);
    const rows = all('SELECT * FROM social_accounts WHERE id<>? AND (?=\'\' OR instr(search_name,?)>0 OR email=?) ORDER BY search_name,id LIMIT ?', actor.id, q, normalized, email, limit + 1);
    return { users: rows.slice(0, limit).map(row=>decoratedPeer(actor,row)), hasMore: rows.length > limit };
  }
  function threads(actor, query) {
    const limit = pageLimit(query.get('limit'), 50, 100), before = cursor(query.get('before'), Number.MAX_SAFE_INTEGER);
    const rows = all(`SELECT CASE WHEN sender_id=? THEN recipient_id ELSE sender_id END peer_id,MAX(seq) last_seq
      FROM social_messages WHERE sender_id=? OR recipient_id=? GROUP BY peer_id HAVING MAX(seq)<? ORDER BY last_seq DESC LIMIT ?`, actor.id, actor.id, actor.id, before, limit + 1);
    return { threads: rows.slice(0, limit).map(row => ({ peer: decoratedPeer(actor,accountRow(row.peer_id)), lastMessage: messageView(one('SELECT * FROM social_messages WHERE seq=?', row.last_seq)),
      unreadCount: one('SELECT COUNT(*) n FROM social_messages WHERE sender_id=? AND recipient_id=? AND read_at IS NULL', row.peer_id, actor.id).n,
      ...reads(actor.id, row.peer_id) })), hasMore: rows.length > limit };
  }
  function messages(actor, query) {
    const peer = peerFor(actor, query.get('peerId')), limit = pageLimit(query.get('limit'));
    const after = query.has('after') ? cursor(query.get('after')) : null, before = query.has('before') ? cursor(query.get('before')) : null;
    if (after !== null && before !== null) invalid();
    const bound = after !== null ? after : before ?? Number.MAX_SAFE_INTEGER;
    const rows = all(`SELECT * FROM social_messages WHERE ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?))
      AND seq${after !== null ? '>' : '<'}? ORDER BY seq ${after !== null ? 'ASC' : 'DESC'} LIMIT ?`, actor.id, peer.id, peer.id, actor.id, bound, limit + 1);
    const page = rows.slice(0, limit); if (after === null) page.reverse();
    return { peer: peerAccount(peer), messages: page.map(messageView), hasMore: rows.length > limit,
      oldestSeq: page[0]?.seq ?? null, latestSeq: page.at(-1)?.seq ?? null, ...reads(actor.id, peer.id) };
  }
  function sendMessage(actor, body) {
    if (!object(body) || body.senderId !== undefined || body.recipientId !== undefined) invalid();
    const peer = peerFor(actor, body.peerId), clientId = clientIdInput(body.clientId), type = body.type;
    if (!['text', 'image', 'audio', 'post'].includes(type)) invalid();
    const text = cleanText(body.text ?? '', 4000, { required: type === 'text' });
    let mediaId = null, post = null;
    if (type === 'image' || type === 'audio') {
      if (typeof body.mediaId !== 'string') invalid();
      const media = one('SELECT id,owner_id,kind FROM social_media WHERE id=?', body.mediaId);
      if (!media || media.owner_id !== actor.id || media.kind !== type) fail(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp đính kèm của bạn. Hãy chọn lại tệp.');
      mediaId = media.id;
    }
    if (type === 'post') {
      if (!object(body.post)) invalid();
      post = { id: cleanText(body.post.id, 100), title: cleanText(body.post.title || 'Bài viết', 200), text: cleanText(body.post.text || '', 2000, { required: false }) };
      if (body.post.image) post.image = publicAvatar(body.post.image);
    }
    const digest = sha(JSON.stringify({ peerId: peer.id, type, text, mediaId, post }));
    return atomic(() => {
      const previous = one('SELECT * FROM social_messages WHERE sender_id=? AND client_id=?', actor.id, clientId);
      if (previous) {
        if (previous.digest !== digest) fail(409, 'IDEMPOTENCY_CONFLICT', 'Mã gửi này đã dùng cho nội dung khác. Hãy gửi một tin nhắn mới.');
        return { message: messageView(previous), created: false };
      }
      const saved = run('INSERT INTO social_messages(client_id,sender_id,recipient_id,type,text,media_id,post,digest,created_at) VALUES(?,?,?,?,?,?,?,?,?)', clientId, actor.id, peer.id, type, text, mediaId, post ? JSON.stringify(post) : null, digest, now());
      return { message: messageView(one('SELECT * FROM social_messages WHERE seq=?', Number(saved.lastInsertRowid))), created: true };
    });
  }
  function readMessages(actor, body) {
    if (!object(body)) invalid();
    const peer = peerFor(actor, body.peerId), through = cursor(body.throughSeq);
    run('UPDATE social_messages SET read_at=? WHERE sender_id=? AND recipient_id=? AND seq<=? AND read_at IS NULL', now(), peer.id, actor.id, through);
    return { readSeq: reads(actor.id, peer.id).readSeq };
  }
  function uploadMedia(actor, body) {
    const clientId = clientIdInput(body?.clientId), media = decodeMedia(body), digest = sha(Buffer.concat([Buffer.from(`${media.kind}:${media.mimeType}:${media.duration}:`), media.bytes]));
    prune();
    return atomic(() => {
      const previous = one('SELECT * FROM social_media WHERE owner_id=? AND client_id=?', actor.id, clientId);
      if (previous) {
        if (previous.digest !== digest) fail(409, 'IDEMPOTENCY_CONFLICT', 'Mã tải tệp đã dùng cho nội dung khác. Hãy chọn lại tệp.');
        return { media: mediaView(previous) };
      }
      const size = one('SELECT COALESCE(SUM(size),0) n FROM social_media WHERE owner_id=?', actor.id).n;
      if (size + media.bytes.length > ACCOUNT_MEDIA_QUOTA) fail(413, 'STORAGE_LIMIT', 'Dung lượng tệp của tài khoản đã đầy. Bạn vẫn có thể gửi tin nhắn văn bản.');
      const id = randomId('media');
      run('INSERT INTO social_media VALUES(?,?,?,?,?,?,?,?,?,?)', id, actor.id, clientId, media.kind, media.mimeType, media.bytes.length, media.duration, media.bytes, digest, now());
      return { media: mediaView(one('SELECT * FROM social_media WHERE id=?', id)) };
    });
  }
  function downloadMedia(actor, query) {
    const id = query.get('id');
    if (typeof id !== 'string' || !/^media_[a-f0-9]{24}$/.test(id)) invalid();
    const row = one(`SELECT * FROM social_media WHERE id=? AND (owner_id=? OR EXISTS
      (SELECT 1 FROM social_messages WHERE media_id=social_media.id AND (sender_id=? OR recipient_id=?)))`, id, actor.id, actor.id, actor.id);
    if (!row) fail(404, 'MEDIA_NOT_FOUND', 'Không tìm thấy tệp đính kèm trong hội thoại của bạn.');
    return { media: mediaView(row), data: Buffer.from(row.bytes).toString('base64') };
  }
  function googleSession(identity, signal) {
    ensureActive(signal);
    if (!identity || identity.provider !== 'google' || identity.emailVerified !== true || typeof identity.sub !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(identity.sub)) fail(401, 'GOOGLE_INVALID_TOKEN', 'Danh tính Google chưa được xác minh.');
    const email = emailInput(identity.email), name = cleanText(identity.name || 'Người dùng Google', 60), avatar = publicAvatar(identity.picture);
    return atomic(() => {
      let account = one("SELECT * FROM social_accounts WHERE provider='google' AND provider_key=?", identity.sub);
      if (!account) {
        const at = now(), id = randomId('usr');
        run('INSERT INTO social_accounts(id,provider,provider_key,name,search_name,email,avatar,password,recovery,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, 'google', identity.sub, name, normalizeName(name), email, avatar, null, null, at, at);
        account = accountRow(id);
      } else {
        // Preserve edits, update only verified email; never merge by email.
        run('UPDATE social_accounts SET email=?,updated_at=? WHERE id=?', email, now(), account.id);
        account = accountRow(account.id);
      }
      if(account.blocked) fail(403,'ACCOUNT_BLOCKED','Tài khoản của bạn đã bị khóa.');
      return issueSession(account);
    });
  }
  function requireAdmin(actor) {
    if(!actor||actor.role!=='admin'||actor.blocked)fail(403,'FORBIDDEN','Chỉ quản trị viên được thực hiện thao tác này.');
  }
  function adminBootstrap(actor,supplied,configured) {
    if(one("SELECT 1 FROM social_accounts WHERE role='admin' LIMIT 1"))fail(409,'ALREADY_INITIALIZED','Hệ thống đã có quản trị viên.');
    if(typeof configured!=='string'||configured.length<32)fail(503,'BOOTSTRAP_DISABLED','Chưa cấu hình khóa tạo quản trị viên.');
    const a=Buffer.from(String(supplied||'')),b=Buffer.from(configured);
    if(a.length!==b.length||!timingSafeEqual(a,b))fail(403,'FORBIDDEN','Khóa khởi tạo không hợp lệ.');
    run("UPDATE social_accounts SET role='admin',updated_at=? WHERE id=?",now(),actor.id);
    return {account:ownAccount(accountRow(actor.id))};
  }
  function adminSetupStatus(actor) {
    return { account: ownAccount(actor), initialized: !!one("SELECT 1 FROM social_accounts WHERE role='admin' LIMIT 1") };
  }
  function adminUsers(search='') {
    const q=typeof search==='string'?search.trim().slice(0,80):'';
    return {users:all("SELECT id,name,email,provider,role,blocked,created_at FROM social_accounts WHERE (?='' OR search_name LIKE ? OR email LIKE ?) ORDER BY created_at DESC LIMIT 300",q,'%'+normalizeName(q)+'%','%'+q.toLowerCase()+'%').map(row=>({id:row.id,name:row.name,email:row.email,provider:row.provider,role:row.role,blocked:!!row.blocked,createdAt:iso(row.created_at)}))};
  }
  function adminUpdateUser(actor,body){
    requireAdmin(actor);
    if(!object(body)||typeof body.id!=='string'||!/^usr_[a-f0-9]{24}$/.test(body.id)||!accountRow(body.id))invalid();
    const target=accountRow(body.id);
    if(body.role!==undefined&&!['admin','user'].includes(body.role))invalid();
    if(body.blocked!==undefined&&typeof body.blocked!=='boolean')invalid();
    if(body.role===undefined&&body.blocked===undefined)invalid();
    if(target.id===actor.id&&(body.blocked===true||body.role==='user'))fail(409,'LAST_ADMIN','Bạn không thể tự khóa hoặc hạ quyền tài khoản đang sử dụng.');
    const nextRole=body.role??target.role, nextBlocked=body.blocked===undefined?!!target.blocked:body.blocked;
    if(target.role==='admin'&&(nextRole!=='admin'||nextBlocked)){
      const count=one("SELECT COUNT(*) n FROM social_accounts WHERE role='admin' AND blocked=0").n;
      if(count<=1)fail(409,'LAST_ADMIN','Phải giữ ít nhất một quản trị viên hoạt động.');
    }
    run('UPDATE social_accounts SET role=?,blocked=?,updated_at=? WHERE id=?',nextRole,Number(nextBlocked),now(),target.id);
    if(nextBlocked)run('DELETE FROM social_sessions WHERE account_id=?',target.id);
    return {account:ownAccount(accountRow(target.id))};
  }
  function adminStats(){return {users:one('SELECT COUNT(*) n FROM social_accounts').n,blockedUsers:one('SELECT COUNT(*) n FROM social_accounts WHERE blocked=1').n,admins:one("SELECT COUNT(*) n FROM social_accounts WHERE role='admin'").n};}
  function publicAvatarImage(query) {
    const id=query.get('id');
    if(typeof id!=='string'||!/^avatar_[a-f0-9]{24}$/.test(id))invalid();
    const row=one("SELECT m.mime_type,m.bytes FROM social_media m JOIN social_accounts a ON a.id=m.owner_id AND a.avatar=? WHERE m.id=? AND m.kind='image'",id,'media_'+id.slice(7));
    if(!row)fail(404,'MEDIA_NOT_FOUND','Ảnh đại diện không còn khả dụng.');
    return {mimeType:row.mime_type,data:Buffer.from(row.bytes).toString('base64')};
  }
  async function handle({ method, pathname, query = new URLSearchParams(), body, authorization, signal } = {}) {
    ensureActive(signal);
    const action = pathname.replace('/api/social/', '');
    if (method === 'POST' && action === 'register') return register(body, signal);
    if (method === 'POST' && action === 'login') return login(body, signal);
    if (method === 'POST' && action === 'recover') return recover(body, signal);
    if (method === 'GET' && action === 'avatar') return publicAvatarImage(query);
    const actor = authorize(authorization);
    if(action==='presence' && method==='POST'){touch(actor);return {ok:true};}
    if(action==='friends' && method==='GET')return friends(actor);
    if(action==='friend' && method==='POST')return friendAction(actor,body);
    if (method === 'GET' && action === 'me') return { account: ownAccount(actor) };
    if (method === 'POST' && action === 'logout') { run('DELETE FROM social_sessions WHERE token_hash=?', actor.token_hash);run('DELETE FROM social_presence WHERE account_id=?',actor.id); return { ok: true }; }
    if (method === 'POST' && action === 'password') return changePassword(actor, body, authorization, signal);
    if (method === 'POST' && action === 'profile') {
      if (!object(body)) invalid();
      const name = body.name === undefined ? actor.name : cleanText(body.name, 60), avatar = body.avatar === undefined ? actor.avatar : publicAvatar(body.avatar);
      if (/^avatar_[a-f0-9]{24}$/.test(avatar) && !one("SELECT 1 FROM social_media WHERE id=? AND owner_id=? AND kind='image'",'media_'+avatar.slice(7),actor.id)) fail(403,'FORBIDDEN','Ảnh đại diện không thuộc tài khoản của bạn.');
      run('UPDATE social_accounts SET name=?,search_name=?,avatar=?,updated_at=? WHERE id=?', name, normalizeName(name), avatar, now(), actor.id);
      return { account: ownAccount(accountRow(actor.id)) };
    }
    if (method === 'GET' && action === 'users') return users(actor, query);
    if (method === 'GET' && action === 'threads') return threads(actor, query);
    if (method === 'GET' && action === 'messages') return messages(actor, query);
    if (method === 'POST' && action === 'messages') return sendMessage(actor, body);
    if (method === 'POST' && action === 'read') return readMessages(actor, body);
    if (method === 'POST' && action === 'media') return uploadMedia(actor, body);
    if (method === 'GET' && action === 'media') return downloadMedia(actor, query);
    fail(404, 'NOT_FOUND', 'Đường dẫn tin nhắn không tồn tại.');
  }
  return { handle, authorize, googleSession, requireAdmin, adminBootstrap, adminSetupStatus, adminUsers, adminUpdateUser, adminStats, close: () => { if (!closed) { closed = true; db.close(); } }, dbPath };
}
