import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pbkdf2Sync } from 'node:crypto';
import { createGateway } from '../server/index.mjs';
import { createSocialService, SOCIAL_IMAGE_BYTES, SOCIAL_MEDIA_BODY_LIMIT } from '../server/social.mjs';

const PASSWORD = 'LocalPassword123';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGM0WuDGwMDAxMDAwMDAAAANNgEcFGqWgAAAAABJRU5ErkJggg==';
const localUser = (id, extra = {}) => ({ name: `Thành viên ${id}`, email: `${id}@example.test`, password: PASSWORD, ...extra });
const auth = value => `Bearer ${value.session.token}`;
const callService = (service, action, { method = 'GET', body, token, query = {} , signal } = {}) => service.handle({ method, pathname: `/api/social/${action}`, body, query: new URLSearchParams(query), authorization: token, signal });
const code = expected => error => error?.code === expected;

async function start(t, options = {}) {
  const directory = await mkdtemp(path.join(tmpdir(), 'greensteps-social-'));
  const social = createSocialService({ dbPath: path.join(directory, 'social.sqlite'), ...options.serviceOptions });
  const server = createGateway({ social, socialAuthLimitPerMinute: 1000, socialLimitPerMinute: 2000, ...options });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); social.close(); await rm(directory, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (route, { method = 'GET', body, token, headers = {} } = {}) => {
    const response = await fetch(base + route, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: token } : {}), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
    return { status: response.status, headers: response.headers, data: response.status === 204 ? null : await response.json() };
  };
  const ok = async (route, options) => { const result = await request(route, options); assert.equal(result.status, 200, JSON.stringify(result.data)); return result.data; };
  const register = (id, extra) => ok('/api/social/register', { method: 'POST', body: localUser(id, extra) });
  return { social, directory, server, request, ok, register };
}

test('Shared registration/login preserve credentials on server; directory exposes public peers only', async t => {
  const { register, ok, request } = await start(t);
  const a = await register('alice', { name: 'Nhật Quang', id: 'forged-client-id', provider: 'google' });
  const b = await register('bob', { name: 'Bá Thiện' });
  assert.match(a.account.id, /^usr_[a-f0-9]{24}$/); assert.equal(a.account.provider, 'local');
  assert.match(a.recoveryCode, /^[A-F0-9]{8}(?:-[A-F0-9]{8}){3}$/);
  assert.deepEqual(Object.keys(a.account).sort(), ['avatar', 'blocked', 'createdAt', 'email', 'id', 'name', 'provider', 'role']);
  assert.ok(Date.parse(a.session.expiresAt) > Date.now());
  const login = await ok('/api/social/login', { method: 'POST', body: { email: ' ALICE@example.test ', password: PASSWORD } });
  assert.equal(login.account.id, a.account.id); assert.notEqual(login.session.token, a.session.token);
  const duplicate = await request('/api/social/register', { method: 'POST', body: localUser('alice', { name: 'Changed', password: 'DifferentPassword123' }) });
  assert.equal(duplicate.status, 409); assert.equal(duplicate.data.error.code, 'EMAIL_EXISTS');
  for (const email of ['alice@example.test', 'absent@example.test']) {
    const bad = await request('/api/social/login', { method: 'POST', body: { email, password: 'WrongPassword123' } });
    assert.equal(bad.status, 401); assert.equal(bad.data.error.code, 'INVALID_CREDENTIALS');
  }
  const directory = await ok('/api/social/users?q=ba%20thien', { token: auth(a) });
  assert.deepEqual(directory.users.map(({id,name,avatar,provider})=>({id,name,avatar,provider})), [{ id: b.account.id, name: 'Bá Thiện', avatar: 'av_nonla_big', provider: 'local' }]);
  assert.ok(!JSON.stringify(directory).includes('email'));
  const changed = await ok('/api/social/profile', { method: 'POST', token: auth(a), body: { name: 'Tên mới', avatar: 'av_boy1', id: b.account.id, email: b.account.email } });
  assert.equal(changed.account.id, a.account.id); assert.equal(changed.account.email, a.account.email);
  const badAvatar = await request('/api/social/profile', { method: 'POST', token: auth(a), body: { avatar: 'file:///private.jpg' } });
  assert.equal(badAvatar.data.error.code, 'INVALID_AVATAR');
});

test('Two accounts exchange real messages, retries are idempotent and a third account cannot read their thread', async t => {
  const { register, request, ok } = await start(t);
  const [a, b, c] = await Promise.all([register('a'), register('b'), register('c')]);
  const payload = { peerId: b.account.id, clientId: 'send-1', type: 'text', text: 'Chào bạn! 🌱' };
  const first = await ok('/api/social/messages', { method: 'POST', token: auth(a), body: payload });
  assert.equal(first.created, true); assert.equal(first.message.senderId, a.account.id); assert.equal(first.message.recipientId, b.account.id);
  const retry = await ok('/api/social/messages', { method: 'POST', token: auth(a), body: payload });
  assert.equal(retry.created, false); assert.deepEqual(retry.message, first.message);
  const conflict = await request('/api/social/messages', { method: 'POST', token: auth(a), body: { ...payload, text: 'Nội dung khác' } });
  assert.equal(conflict.status, 409); assert.equal(conflict.data.error.code, 'IDEMPOTENCY_CONFLICT');
  const spoof = await request('/api/social/messages', { method: 'POST', token: auth(a), body: { ...payload, clientId: 'spoof', senderId: c.account.id } });
  assert.equal(spoof.status, 400);
  const ownThread = await ok(`/api/social/messages?peerId=${a.account.id}`, { token: auth(b) });
  assert.deepEqual(ownThread.messages.map(row => row.text), ['Chào bạn! 🌱']);
  const outsider = await ok(`/api/social/messages?peerId=${a.account.id}&recipientId=${b.account.id}`, { token: auth(c) });
  assert.deepEqual(outsider.messages, []);
  assert.deepEqual((await ok('/api/social/threads', { token: auth(c) })).threads, []);
  const inbox = await ok('/api/social/threads', { token: auth(b) });
  assert.equal(inbox.threads[0].unreadCount, 1); assert.equal(inbox.threads[0].peer.id, a.account.id);
  const read = await ok('/api/social/read', { method: 'POST', token: auth(b), body: { peerId: a.account.id, throughSeq: first.message.seq } });
  assert.equal(read.readSeq, first.message.seq);
  const receipts = await ok(`/api/social/messages?peerId=${b.account.id}&after=${first.message.seq}`, { token: auth(a) });
  assert.deepEqual(receipts.messages, []); assert.equal(receipts.peerReadSeq, first.message.seq);
  assert.equal((await ok('/api/social/threads', { token: auth(b) })).threads[0].unreadCount, 0);
  const reply = await ok('/api/social/messages', { method: 'POST', token: auth(b), body: { peerId: a.account.id, clientId: 'send-1', type: 'text', text: 'Mình nhận được rồi.' } });
  assert.equal(reply.message.senderId, b.account.id);
  const concurrentPayload = { ...payload, clientId: 'concurrent' };
  const concurrent = await Promise.all([1, 2, 3].map(() => ok('/api/social/messages', { method: 'POST', token: auth(a), body: concurrentPayload })));
  assert.equal(new Set(concurrent.map(row => row.message.id)).size, 1); assert.equal(concurrent.filter(row => row.created).length, 1);
  assert.equal((await request('/api/social/messages', { method: 'POST', token: auth(a), body: { ...payload, peerId: a.account.id, clientId: 'self' } })).status, 400);
});

test('Message pagination is chronological and cursor bounds cannot select another pair', async t => {
  const { register, ok, request } = await start(t);
  const a = await register('page-a'), b = await register('page-b');
  const sent = [];
  for (let i = 0; i < 6; i++) sent.push((await ok('/api/social/messages', { method: 'POST', token: auth(a), body: { peerId: b.account.id, clientId: `p-${i}`, type: 'text', text: `Tin ${i}` } })).message);
  const latest = await ok(`/api/social/messages?peerId=${b.account.id}&limit=2`, { token: auth(a) });
  assert.deepEqual(latest.messages.map(x => x.seq), sent.slice(-2).map(x => x.seq)); assert.equal(latest.hasMore, true);
  const older = await ok(`/api/social/messages?peerId=${b.account.id}&limit=2&before=${latest.oldestSeq}`, { token: auth(a) });
  assert.deepEqual(older.messages.map(x => x.seq), sent.slice(2, 4).map(x => x.seq));
  const newer = await ok(`/api/social/messages?peerId=${b.account.id}&limit=2&after=${sent[0].seq}`, { token: auth(a) });
  assert.deepEqual(newer.messages.map(x => x.seq), sent.slice(1, 3).map(x => x.seq)); assert.equal(newer.hasMore, true);
  for (const query of [`peerId=${b.account.id}&after=-1`, `peerId=${b.account.id}&before=4&after=1`, `peerId=${b.account.id}&limit=101`, "peerId='OR1=1"]) assert.equal((await request(`/api/social/messages?${query}`, { token: auth(a) })).status, 400);
  const post = await ok('/api/social/messages', { method: 'POST', token: auth(a), body: { peerId: b.account.id, clientId: 'post', type: 'post', post: { id: 'p1', title: 'Bài viết', text: 'Nội dung chia sẻ', image: 'av_boy1', route: 'arbitrary-route' } } });
  assert.deepEqual(post.message.post, { id: 'p1', title: 'Bài viết', text: 'Nội dung chia sẻ', image: 'av_boy1' });
});

test('Photo/audio media require a session and message membership; upload retries do not duplicate data', async t => {
  const { register, ok, request } = await start(t);
  const [a, b, c] = await Promise.all([register('media-a'), register('media-b'), register('media-c')]);
  const body = { clientId: 'media-1', kind: 'image', mimeType: 'image/png', data: PNG };
  const uploaded = await ok('/api/social/media', { method: 'POST', token: auth(a), body });
  assert.deepEqual(Object.keys(uploaded.media).sort(), ['duration', 'id', 'kind', 'mimeType', 'size']);
  assert.deepEqual((await ok('/api/social/media', { method: 'POST', token: auth(a), body })).media, uploaded.media);
  assert.equal((await request(`/api/social/media?id=${uploaded.media.id}`, { token: auth(b) })).status, 404);
  assert.equal((await request(`/api/social/media?id=${uploaded.media.id}`)).status, 401);
  const sent = await ok('/api/social/messages', { method: 'POST', token: auth(a), body: { peerId: b.account.id, clientId: 'send-image', type: 'image', mediaId: uploaded.media.id } });
  assert.deepEqual(sent.message.media, uploaded.media); assert.ok(!JSON.stringify(sent).includes(PNG));
  const downloaded = await ok(`/api/social/media?id=${uploaded.media.id}`, { token: auth(b) }); assert.equal(downloaded.data, PNG);
  assert.equal((await request(`/api/social/media?id=${uploaded.media.id}`, { token: auth(c) })).status, 404);
  assert.equal((await request('/api/social/messages', { method: 'POST', token: auth(b), body: { peerId: c.account.id, clientId: 'steal', type: 'image', mediaId: uploaded.media.id } })).status, 404);
  const wav = Buffer.alloc(60); wav.write('RIFF', 0); wav.writeUInt32LE(52, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(16, 40);
  const voice = await ok('/api/social/media', { method: 'POST', token: auth(a), body: { clientId: 'audio', kind: 'audio', mimeType: 'audio/wav', data: wav.toString('base64'), duration: 0.001 } });
  const voiceMessage = await ok('/api/social/messages', { method: 'POST', token: auth(a), body: { peerId: b.account.id, clientId: 'send-audio', type: 'audio', mediaId: voice.media.id } });
  assert.equal(voiceMessage.message.media.kind, 'audio');
  assert.equal((await ok(`/api/social/media?id=${voice.media.id}`, { token: auth(b) })).data, wav.toString('base64'));
});

test('Media/input validation rejects URLs, mismatched bytes, oversize and forged metadata', async t => {
  const { register, request } = await start(t); const a = await register('invalid-media');
  for (const body of [
    { clientId: 'bad-1', kind: 'image', mimeType: 'image/svg+xml', data: PNG },
    { clientId: 'bad-2', kind: 'image', mimeType: 'image/jpeg', data: PNG },
    { clientId: 'bad-3', kind: 'image', mimeType: 'image/png', url: 'https://example.test/private.jpg' },
    { clientId: 'bad-4', kind: 'image', mimeType: 'image/png', data: PNG + '\n' },
    { clientId: 'bad-5', kind: 'image', mimeType: 'image/png', data: 'data:image/png;base64,' + PNG },
    { clientId: 'bad-6', kind: 'audio', mimeType: 'audio/mp4', data: PNG, duration: 1 },
  ]) assert.equal((await request('/api/social/media', { method: 'POST', token: auth(a), body })).status, 400);
  const large = { clientId: 'large', kind: 'image', mimeType: 'image/png', data: Buffer.alloc(SOCIAL_IMAGE_BYTES + 1).toString('base64') };
  assert.equal((await request('/api/social/media', { method: 'POST', token: auth(a), body: large })).status, 413);
  const unauthLarge = await request('/api/social/media', { method: 'POST', body: { anything: 'a'.repeat(1024 * 1024) } });
  assert.equal(unauthLarge.status, 401);
  assert.equal((await request('/api/social/messages?peerId=usr_aaaaaaaaaaaaaaaaaaaaaaaa', { token: auth(a) })).status, 404);
});

test('Recovery imports legacy verifier only on first enrollment, rotates codes and revokes every old session', async t => {
  const { register, ok, request } = await start(t);
  const oldCode = '11223344556677889900AABBCCDDEEFF', salt = '1'.repeat(32);
  const recoveryVerifier = { algorithm: 'PBKDF2-SHA256', iterations: 210000, salt, hash: pbkdf2Sync(oldCode, Buffer.from(salt, 'hex'), 210000, 32, 'sha256').toString('hex') };
  const a = await register('legacy', { recoveryVerifier }); assert.equal(a.recoveryCode, undefined);
  const second = await ok('/api/social/login', { method: 'POST', body: { email: a.account.email, password: PASSWORD } });
  const recovered = await ok('/api/social/recover', { method: 'POST', body: { email: a.account.email, recoveryCode: '11223344-55667788-9900AABB-CCDDEEFF', password: 'ChangedPassword456' } });
  assert.equal(recovered.account.id, a.account.id); assert.notEqual(recovered.recoveryCode.replaceAll('-', ''), oldCode);
  for (const value of [a, second]) assert.equal((await request('/api/social/me', { token: auth(value) })).data.error.code, 'INVALID_SESSION');
  assert.equal((await request('/api/social/recover', { method: 'POST', body: { email: a.account.email, recoveryCode: oldCode, password: PASSWORD } })).data.error.code, 'RECOVERY_FAILED');
  assert.equal((await request('/api/social/login', { method: 'POST', body: { email: a.account.email, password: PASSWORD } })).data.error.code, 'INVALID_CREDENTIALS');
  assert.equal((await ok('/api/social/login', { method: 'POST', body: { email: a.account.email, password: 'ChangedPassword456' } })).account.id, a.account.id);
  const invalidVerifier = await request('/api/social/register', { method: 'POST', body: localUser('bad-verifier', { recoveryVerifier: { ...recoveryVerifier, iterations: 1 } }) });
  assert.equal(invalidVerifier.status, 400);
});

test('Password change and logout revoke authorization without changing another account', async t => {
  const { register, ok, request } = await start(t); const a = await register('password-a'), b = await register('password-b');
  const second = await ok('/api/social/login', { method: 'POST', body: { email: a.account.email, password: PASSWORD } });
  const changed = await ok('/api/social/password', { method: 'POST', token: auth(a), body: { currentPassword: PASSWORD, password: 'NewPassword456', accountId: b.account.id } });
  assert.equal(changed.account.id, a.account.id);
  assert.equal((await request('/api/social/me', { token: auth(a) })).status, 401); assert.equal((await request('/api/social/me', { token: auth(second) })).status, 401);
  assert.equal((await ok('/api/social/me', { token: auth(changed) })).account.id, a.account.id);
  assert.equal((await ok('/api/social/login', { method: 'POST', body: { email: b.account.email, password: PASSWORD } })).account.id, b.account.id);
  await ok('/api/social/logout', { method: 'POST', token: auth(changed), body: {} });
  assert.equal((await request('/api/social/me', { token: auth(changed) })).status, 401);
});

test('Verified Google subjects get separate shared sessions; matching email does not merge local accounts', async t => {
  const identity = { provider: 'google', sub: 'verified-subject', email: 'same@example.test', emailVerified: true, name: 'Google name', picture: 'https://example.test/avatar.png' };
  const { register, ok, request } = await start(t, { googleVerifier: async () => ({ user: identity }) });
  const local = await register('same');
  const google = await ok('/api/auth/google', { method: 'POST', body: { idToken: 'fixture-verified-by-injected-verifier' } });
  assert.deepEqual(google.user, identity); assert.equal(google.social.account.provider, 'google'); assert.notEqual(google.social.account.id, local.account.id);
  await ok('/api/social/profile', { method: 'POST', token: auth(google.social), body: { name: 'Edited Google name' } });
  const repeat = await ok('/api/auth/google', { method: 'POST', body: { idToken: 'fixture' } });
  assert.equal(repeat.social.account.id, google.social.account.id); assert.equal(repeat.social.account.name, 'Edited Google name');
  const password = await request('/api/social/password', { method: 'POST', token: auth(google.social), body: { currentPassword: PASSWORD, password: 'NewPassword456' } });
  assert.equal(password.data.error.code, 'PASSWORD_PROVIDER');
  assert.ok(!JSON.stringify(google.social).includes('idToken'));
});

test('Persistent messages, media and receipts survive restart; tokens stay hashed and expire after reopening', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'greensteps-persistence-')); const file = path.join(directory, 'social.sqlite');
  let clock = Date.now(); let social = createSocialService({ dbPath: file, now: () => clock, sessionMs: 1000 });
  t.after(async () => { social.close(); await rm(directory, { recursive: true, force: true }); });
  const a = await callService(social, 'register', { method: 'POST', body: localUser('persistent-a') });
  const b = await callService(social, 'register', { method: 'POST', body: localUser('persistent-b') });
  const sent = await callService(social, 'messages', { method: 'POST', token: auth(a), body: { peerId: b.account.id, clientId: 'persisted-message', type: 'text', text: 'Tin nhắn còn sau khởi động lại' } });
  const attachment = await callService(social, 'media', { method: 'POST', token: auth(a), body: { clientId: 'persisted-image', kind: 'image', mimeType: 'image/png', data: PNG } });
  const photo = await callService(social, 'messages', { method: 'POST', token: auth(a), body: { peerId: b.account.id, clientId: 'persisted-photo', type: 'image', mediaId: attachment.media.id } });
  await callService(social, 'read', { method: 'POST', token: auth(b), body: { peerId: a.account.id, throughSeq: photo.message.seq } });
  social.close();
  const bytes = await readFile(file); assert.equal(bytes.includes(Buffer.from(a.session.token)), false); assert.equal(bytes.includes(Buffer.from(PASSWORD)), false);
  social = createSocialService({ dbPath: file, now: () => clock, sessionMs: 1000 });
  const history = await callService(social, 'messages', { token: auth(b), query: { peerId: a.account.id } }); assert.equal(history.messages[0].id, sent.message.id);
  assert.equal(history.messages[1].media.id, attachment.media.id); assert.ok(history.messages.every(message => message.readAt)); assert.equal(history.readSeq, photo.message.seq);
  const peerView = await callService(social, 'messages', { token: auth(a), query: { peerId: b.account.id } }); assert.equal(peerView.peerReadSeq, photo.message.seq);
  const downloaded = await callService(social, 'media', { token: auth(b), query: { id: attachment.media.id } }); assert.equal(downloaded.data, PNG);
  clock += 1001; await assert.rejects(callService(social, 'me', { token: auth(a) }), code('INVALID_SESSION'));
  const login = await callService(social, 'login', { method: 'POST', body: { email: a.account.email, password: PASSWORD } });
  assert.equal(login.account.id, a.account.id);
});

test('Cancellation before a credential write creates no hidden account; concurrent duplicate registration has one winner', async t => {
  const social = createSocialService(); t.after(() => social.close());
  const abort = new AbortController();
  const promise = callService(social, 'register', { method: 'POST', body: localUser('cancelled'), signal: abort.signal }); abort.abort();
  await assert.rejects(promise, code('CANCELLED'));
  await assert.rejects(callService(social, 'login', { method: 'POST', body: { email: 'cancelled@example.test', password: PASSWORD } }), code('INVALID_CREDENTIALS'));
  const settled = await Promise.allSettled([1, 2].map(() => callService(social, 'register', { method: 'POST', body: localUser('same-race') })));
  assert.equal(settled.filter(x => x.status === 'fulfilled').length, 1); assert.equal(settled.find(x => x.status === 'rejected').reason.code, 'EMAIL_EXISTS');
});

test('HTTP social guards permit polling independently from AI limits and bound auth, JSON, CORS and uploads', async t => {
  const { register, ok, request } = await start(t, { limitPerMinute: 1, socialAuthLimitPerMinute: 2, socialLimitPerMinute: 4 });
  const health = await ok('/api/health'); assert.equal(health.socialConfigured, true); assert.equal(health.version, '1.5.0');
  const preflight = await request('/api/social/messages', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081' } });
  assert.equal(preflight.status, 204); assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
  assert.equal((await request('/api/social/users', { headers: { Origin: 'https://untrusted.example.test' } })).status, 403);
  const a = await register('guard-a');
  await register('guard-b');
  assert.equal((await request('/api/social/register', { method: 'POST', body: localUser('guard-c') })).status, 429);
  assert.equal((await request('/api/social/profile', { method: 'POST', token: auth(a), body: '{broken' })).status, 400);
  assert.equal((await request('/api/social/profile', { method: 'POST', token: auth(a), body: '{}', headers: { 'Content-Type': 'text/plain' } })).status, 415);
  await ok('/api/social/me', { token: auth(a) }); await ok('/api/social/me', { token: auth(a) });
  assert.equal((await request('/api/social/me', { token: auth(a) })).status, 429);
  const invalid = await request('/api/social/me', { token: 'Bearer made-up-token' }); assert.equal(invalid.status, 401);
  assert.equal((await request('/api/social/me', { method: 'DELETE', token: auth(a) })).status, 405);
  assert.ok(SOCIAL_MEDIA_BODY_LIMIT > 8 * 1024 * 1024);
});

test('Service-owned gateway closes the persistent DB and disabled gateways report unavailable explicitly', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'greensteps-owned-')); const file = path.join(directory, 'social.sqlite');
  t.after(() => rm(directory, { recursive: true, force: true }));
  let server = createGateway({ socialDbPath: file }); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const registered = await (await fetch(base + '/api/social/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(localUser('owned')) })).json();
  assert.ok(registered.session.token);
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  const reopened = createSocialService({ dbPath: file });
  assert.equal((await callService(reopened, 'me', { token: auth(registered) })).account.id, registered.account.id); reopened.close();
  server = createGateway(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const disabledBase = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await (await fetch(disabledBase + '/api/health')).json()).socialConfigured, false);
  const unavailable = await fetch(disabledBase + '/api/social/users'); assert.equal(unavailable.status, 503); assert.equal((await unavailable.json()).error.code, 'SOCIAL_UNAVAILABLE');
});
