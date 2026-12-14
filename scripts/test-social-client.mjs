import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSocialClient, normalizeSocialAccount, normalizeSocialAuth, socialRequest, SocialClientError } from '../src/services/social.js';
import { createSocialSessionVault } from '../src/services/socialSession.js';

const baseUrl = 'https://greensteps.example.test';
const token = 'synthetic_test_bearer_0123456789abcdef';
const account = { id: 'usr_a', provider: 'local', email: 'a@example.test', name: 'Nhật Quang', avatar: 'av_nonla_big', createdAt: new Date().toISOString() };
const session = { token, accountId: account.id, baseUrl, expiresAt: new Date(Date.now() + 60000).toISOString() };
const response = (data, status = 200) => ({ ok: status === 200, status, headers: { get: () => null }, text: async () => JSON.stringify(data) });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

// Load the actual Expo-facing preparer with only platform bindings replaced.
// Data-URI tests exercise the same browser-recording path used by FriendsChat.
let runtimeSource = await readFile(new URL('../src/services/socialRuntime.js', import.meta.url), 'utf8');
runtimeSource = runtimeSource
  .replace("import Constants from 'expo-constants';", 'const Constants = {};')
  .replace("import { Platform } from 'react-native';", "const Platform = {OS:'web'};")
  .replace("import * as Crypto from 'expo-crypto';", 'const Crypto = {};')
  .replace("import * as SecureStore from 'expo-secure-store';", 'const SecureStore = {};');
for (const name of ['gemini.js', 'socialSession.js', 'social.js']) runtimeSource = runtimeSource.replace(`'./${name}'`, JSON.stringify(new URL(`../src/services/${name}`, import.meta.url).href));
const runtime = await import(`data:text/javascript;base64,${Buffer.from(runtimeSource).toString('base64')}`);

test('Account normalization preserves the server-assigned Admin role, never trusts a peer role', () => {
  const admin = normalizeSocialAccount({...account, role:'admin', blocked:false});
  assert.equal(admin.role,'admin');
  assert.equal(admin.blocked,false);
  const standard = normalizeSocialAccount(account);
  assert.equal(standard.role,'user');
  assert.equal(normalizeSocialAccount({...account, role:'admin'}, {peer:true}).role,undefined);
});

test('Session material is allowlisted and bearer is sent only in an authorization header', async () => {
  const auth = normalizeSocialAuth({ account: { ...account, password: 'must-not-copy' }, session: { token, expiresAt: session.expiresAt, secret: 'must-not-copy' } }, { baseUrl });
  assert.equal(JSON.stringify(auth).includes('must-not-copy'), false);
  let request;
  await socialRequest('/api/social/me', { baseUrl, token, fetchImpl: async (url, options) => { request = { url, options }; return response({ account }); } });
  assert.equal(request.url, baseUrl + '/api/social/me');
  assert.equal(request.options.headers.Authorization, `Bearer ${token}`);
  assert.equal(request.options.credentials, 'omit'); assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.body, undefined);
  assert.throws(() => normalizeSocialAuth({ account, session: { token, expiresAt: 'invalid' } }, { baseUrl }), e => e.code === 'BAD_RESPONSE');
});

test('Malformed/oversized response and server diagnostic are replaced by fixed errors', async () => {
  await assert.rejects(socialRequest('/api/social/me', { baseUrl, token, fetchImpl: async () => ({ ok: true, headers: { get: () => '1048577' }, text: async () => '{}' }) }), e => e.code === 'BAD_RESPONSE');
  await assert.rejects(socialRequest('/api/social/me', { baseUrl, token, fetchImpl: async () => ({ ok: true, text: async () => 'not-json' }) }), e => e.code === 'BAD_RESPONSE');
  await assert.rejects(socialRequest('/api/social/messages', { baseUrl, token, fetchImpl: async () => response({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'private server dump' } }, 409) }), e => e.code === 'CONFLICT' && !e.message.includes('private'));
  await assert.rejects(socialRequest('/api/social/../admin', { baseUrl }), e => e.code === 'INVALID_REQUEST');
});

test('Hard deadlines and cancellation cover a fetch or body reader that ignores abort', async () => {
  await assert.rejects(socialRequest('/api/social/me', { baseUrl, token, timeoutMs: 8, fetchImpl: () => new Promise(() => {}) }), e => e.code === 'TIMEOUT');
  await assert.rejects(socialRequest('/api/social/me', { baseUrl, token, timeoutMs: 8, fetchImpl: async () => ({ ok: true, text: () => new Promise(() => {}) }) }), e => e.code === 'TIMEOUT');
  const controller = new AbortController();
  const pending = socialRequest('/api/social/me', { baseUrl, token, signal: controller.signal, fetchImpl: () => new Promise(() => {}) });
  controller.abort(); await assert.rejects(pending, e => e.code === 'CANCELLED');
});

test('Disposing a session cancels pending sends and refuses late results in a new identity', async () => {
  const gate = deferred(); let epoch = 1;
  const client = createSocialClient({ baseUrl, session, assertCurrent: () => { if (epoch !== 1) throw new SocialClientError('CANCELLED'); }, fetchImpl: () => gate.promise });
  const sending = client.sendMessage('usr_b', { clientId: 'message-1', type: 'text', text: 'Xin chào' });
  epoch++; client.dispose(); gate.resolve(response({ message: { id: 'msg_1' } }));
  await assert.rejects(sending, e => e.code === 'CANCELLED');
  await assert.rejects(client.listThreads(), e => e.code === 'CANCELLED');
});

test('Requests preserve idempotency keys and never trust a caller-supplied sender', async () => {
  const requests = [];
  const client = createSocialClient({ baseUrl, session, fetchImpl: async (url, options) => { requests.push({ url, body: options.body && JSON.parse(options.body) }); return response({ message: { id: 'msg_1' } }); } });
  await client.sendMessage('usr_b', { clientId: 'pending-abc', type: 'text', text: 'Xin chào', senderId: 'usr_admin' });
  await client.sendMessage('usr_b', { clientId: 'pending-abc', type: 'text', text: 'Xin chào' });
  assert.deepEqual(requests[0].body, requests[1].body); assert.equal('senderId' in requests[0].body, false);
  await client.listMessages('usr_b', { before: 42, limit: 20 });
  assert.match(requests[2].url, /peerId=usr_b&before=42&limit=20$/);
  client.dispose();
});

test('Whole media preparation/download tasks are scoped and cancelled on logout', async () => {
  const client = createSocialClient({ baseUrl, session }); const gate = deferred(); let signal;
  const media = client.runScoped(async s => { signal = s; await gate.promise; return 'file:///old-account.m4a'; });
  await Promise.resolve(); client.dispose(); gate.resolve();
  await assert.rejects(media, e => e.code === 'CANCELLED'); assert.equal(signal.aborted, true);
});

test('Vault metadata has no bearer and cannot load a different account, server or invalid expiry', async () => {
  const storage = new Map(); const vault = createSocialSessionVault({ read: key => storage.get(key), write: (key, value) => storage.set(key, value), remove: key => storage.delete(key), randomId: async () => '1'.repeat(32) });
  const binding = await vault.save({ account, session });
  assert.equal('token' in binding, false); assert.equal(JSON.stringify(binding).includes(token), false);
  assert.equal((await vault.load(binding)).token, token);
  assert.equal(await vault.load({ ...binding, accountId: 'usr_b' }), null);
  assert.equal(await vault.load({ ...binding, baseUrl: 'https://other.example.test' }), null);
  storage.set(binding.key, JSON.stringify({ ...session, expiresAt: 'invalid' }));
  assert.equal(await vault.load({ ...binding, expiresAt: 'invalid' }), null);
  await vault.clear(binding); assert.equal(storage.size, 0);
});

test('Invalid or expired session never sends a request', async () => {
  let requests = 0;
  for (const bad of [{ ...session, baseUrl: 'https://other.example.test' }, { ...session, expiresAt: 'invalid' }, { ...session, expiresAt: '2000-01-01' }]) {
    const client = createSocialClient({ baseUrl, session: bad, fetchImpl: async () => { requests++; return response({}); } });
    await assert.rejects(client.me(), e => e.code === 'SESSION_EXPIRED');
  }
  assert.equal(requests, 0);
});

test('Browser recorded audio accepts MIME parameters and preserves the original encoded bytes', async () => {
  const data = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x81, 0x01, 0x02, 0x03]).toString('base64');
  for (const descriptor of ['audio/webm;codecs=opus', 'audio/webm;codecs="opus"', 'AUDIO/WEBM;codecs=opus', 'audio/webm']) {
    const result = await runtime.prepareSocialMedia({ uri: `data:${descriptor};base64,${data}`, kind: 'audio', duration: 2.4, clientId: 'browser-audio-1' });
    assert.deepEqual(result, { clientId: 'browser-audio-1', kind: 'audio', mimeType: 'audio/webm', data, duration: 2.4 });
  }
  const ogg = await runtime.prepareSocialMedia({ uri: `data:audio/ogg;codecs=opus;base64,${data}`, kind: 'audio', duration: 1, clientId: 'browser-audio-2' });
  assert.equal(ogg.mimeType, 'audio/ogg'); assert.equal(ogg.data, data);
});

test('Audio MIME parameters do not bypass allowlists, encoding validation, duration or cancellation', async () => {
  const valid = 'GkXfo4EBAgM=';
  for (const uri of [`data:application/javascript;codecs=opus;base64,${valid}`, `data:audio/webm;codecs;base64,${valid}`, `data:audio/webm;codecs=opus,${valid}`, `data:audio/webm;codecs=opus\n;base64,${valid}`, 'data:audio/webm;codecs=opus;base64,not base64']) {
    await assert.rejects(runtime.prepareSocialMedia({ uri, kind: 'audio', duration: 2, clientId: 'rejected-audio' }), e => e.code === 'INVALID_MEDIA');
  }
  await assert.rejects(runtime.prepareSocialMedia({ uri: `data:audio/webm;codecs=opus;base64,${valid}`, kind: 'audio', duration: 121, clientId: 'long-audio' }), e => e.code === 'INVALID_MEDIA');
  const controller = new AbortController(); controller.abort();
  await assert.rejects(runtime.prepareSocialMedia({ uri: `data:audio/webm;codecs=opus;base64,${valid}`, kind: 'audio', duration: 2, clientId: 'cancelled-audio' }, { signal: controller.signal }), e => e.code === 'CANCELLED');
});


test('Admin setup errors provide actionable messages without exposing private server diagnostics', async () => {
  for(const [code,status,text] of [
    ['BOOTSTRAP_DISABLED',503,'ADMIN_BOOTSTRAP_TOKEN'],
    ['ALREADY_INITIALIZED',409,'đã có tài khoản Admin'],
    ['ADMIN_UNAVAILABLE',503,'chưa bật chức năng quản trị'],
  ]){
    await assert.rejects(socialRequest('/api/admin/bootstrap', {
      baseUrl, token,method:'POST',payload:{setupToken:'some-user-supplied-secret'},
      fetchImpl:async()=>response({error:{code,message:'DO_NOT_EXPOSE_INTERNAL_INFORMATION'}},status),
    }),err=>err.code===code&&err.message.includes(text)&&!err.message.includes('DO_NOT_EXPOSE'));
  }
});
