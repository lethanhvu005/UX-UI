import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeminiMessages, checkGeminiGateway, GEMINI_MODEL, GeminiClientError, geminiErrorMessage, isLocalGatewayHost, requestGeminiReply, resolveGatewayUrl } from '../src/services/gemini.js';

const baseUrl = 'http://127.0.0.1:8787';
const messages = [{ role: 'user', text: 'Phân loại pin cũ?' }];
const requestId = 'test-request-1';
const response = (body, status = 200, headers = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: key => headers[key] ?? null } });
const errorCode = code => error => error instanceof GeminiClientError && error.code === code;

test('Gateway auto-detection supports native LAN, web localhost, IPv6 and configured HTTPS', () => {
  assert.equal(resolveGatewayUrl({ platform: 'android', hostUri: '192.168.1.8:8081' }), 'http://192.168.1.8:8787');
  assert.equal(resolveGatewayUrl({ platform: 'ios', hostUri: 'exp://10.0.0.8:8081', apiPort: '8788' }), 'http://10.0.0.8:8788');
  assert.equal(resolveGatewayUrl({ platform: 'web', webHostname: 'localhost', webProtocol: 'http:' }), 'http://localhost:8787');
  assert.equal(resolveGatewayUrl({ platform: 'web', webHostname: '[::1]', webProtocol: 'http:' }), 'http://[::1]:8787');
  assert.equal(resolveGatewayUrl({ platform: 'web', webHostname: 'green.example.com', webProtocol: 'https:', webOrigin: 'https://green.example.com' }), 'https://green.example.com');
  assert.equal(resolveGatewayUrl({ configuredUrl: 'https://api.example.com/greensteps/' }), 'https://api.example.com/greensteps');
  assert.ok(isLocalGatewayHost('172.31.4.7'));
  assert.equal(isLocalGatewayHost('172.32.0.1'), false);
  assert.equal(isLocalGatewayHost('999.1.1.1'), false);
});

test('Gateway rejects remote HTTP, credentials, query secrets, mixed content and an uninferred tunnel', () => {
  for (const configuredUrl of ['http://api.example.com', 'https://name:secret@api.example.com', 'https://api.example.com?key=secret', 'file:///tmp/key', 'not a url']) {
    assert.throws(() => resolveGatewayUrl({ configuredUrl }), errorCode('CONFIGURATION'));
  }
  assert.throws(() => resolveGatewayUrl({ platform: 'android', hostUri: 'app.exp.direct:80' }), errorCode('CONFIGURATION'));
  assert.throws(() => resolveGatewayUrl({ platform: 'web', webHostname: 'localhost', webProtocol: 'https:' }), errorCode('CONFIGURATION'));
  assert.throws(() => resolveGatewayUrl({ platform: 'android', hostUri: '192.168.1.8:8081', apiPort: 'abc' }), errorCode('CONFIGURATION'));
});

test('Context is bounded, only role/text is sent, model-first content is removed and final user turn retained', () => {
  const source = [{ role: 'model', text: 'old reply' }, { role: 'user', text: 'hello', secret: 'never forward' }, { role: 'model', text: 'answer' }, { role: 'user', text: '  next question  ' }];
  assert.deepEqual(buildGeminiMessages(source), [{ role: 'user', text: 'hello' }, { role: 'model', text: 'answer' }, { role: 'user', text: 'next question' }]);
  const long = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? 'user' : 'model', text: 'x'.repeat(1100) }));
  const result = buildGeminiMessages(long);
  assert.equal(result[0].role, 'user'); assert.equal(result.at(-1).role, 'user');
  assert.ok(result.length <= 20 && result.reduce((n, item) => n + item.text.length, 0) <= 12000);
  assert.throws(() => buildGeminiMessages([]), errorCode('INVALID_REQUEST'));
  assert.throws(() => buildGeminiMessages([{ role: 'model', text: 'orphan' }]), errorCode('INVALID_REQUEST'));
});

test('Successful chat sends contract to gateway without a Gemini key or Authorization header', async () => {
  let observed;
  const result = await requestGeminiReply({ baseUrl, messages, requestId, fetchImpl: async (url, options) => { observed = { url, options }; return response({ text: '  Mang pin đến điểm thu gom riêng.  ', model: GEMINI_MODEL, requestId }); } });
  assert.equal(observed.url, `${baseUrl}/api/chat`);
  assert.equal(observed.options.method, 'POST');
  assert.deepEqual(JSON.parse(observed.options.body), { messages, requestId });
  assert.equal(observed.options.headers.Authorization, undefined);
  assert.equal(observed.options.headers['x-goog-api-key'], undefined);
  assert.deepEqual(result, { text: 'Mang pin đến điểm thu gom riêng.', model: GEMINI_MODEL, requestId });
});

test('Health reports server configuration only and rejects a mismatched model', async () => {
  assert.deepEqual(await checkGeminiGateway({ baseUrl, fetchImpl: async () => response({ ok: true, configured: true, model: GEMINI_MODEL }) }), { configured: true, model: GEMINI_MODEL });
  await assert.rejects(checkGeminiGateway({ baseUrl, fetchImpl: async () => response({ ok: true, configured: false, model: GEMINI_MODEL }) }), errorCode('KEY_MISSING'));
  await assert.rejects(checkGeminiGateway({ baseUrl, fetchImpl: async () => response({ ok: true, configured: true, model: 'different-model' }) }), errorCode('MODEL_NOT_FOUND'));
});

test('Quota/auth/oversize/blocked errors retain safe codes and retry interval without raw server details', async () => {
  await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, fetchImpl: async () => response({ error: { code: 'RATE_LIMITED', retryAfter: 30, message: 'secret-key-must-not-surface' } }, 429) }), error => error.code === 'RATE_LIMITED' && error.retryAfter === 30 && !error.message.includes('secret-key'));
  for (const [status, code] of [[401, 'AUTH_FAILED'], [403, 'PERMISSION_DENIED'], [404, 'MODEL_NOT_FOUND'], [413, 'INVALID_REQUEST'], [422, 'CONTENT_BLOCKED'], [499, 'CANCELLED'], [504, 'TIMEOUT']]) {
    await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, fetchImpl: async () => response({ error: {} }, status) }), errorCode(code));
  }
  assert.equal(geminiErrorMessage(new Error('private upstream details')).includes('private upstream'), false);
});

test('Empty, malformed, model-switched and mismatched-request responses never become an answer', async () => {
  for (const [body, code] of [[{ text: '' }, 'EMPTY_RESPONSE'], [{ text: 'answer', requestId: 'another-request' }, 'BAD_RESPONSE'], [{ text: 'answer', model: 'different-model' }, 'BAD_RESPONSE']]) {
    await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, fetchImpl: async () => response(body) }), errorCode(code));
  }
  await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('HTML'); } }) }), errorCode('BAD_RESPONSE'));
});

test('A network rejection is clear; timeout and user cancellation are distinguished', async () => {
  await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, fetchImpl: async () => { throw new TypeError('Failed to fetch private-host'); } }), errorCode('NETWORK'));
  const waitingFetch = (_, options) => new Promise((resolve, reject) => {
    if (options.signal.aborted) { reject(new Error('Aborted')); return; }
    options.signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
  });
  await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, timeoutMs: 10, fetchImpl: waitingFetch }), errorCode('TIMEOUT'));
  const controller = new AbortController();
  const pending = requestGeminiReply({ baseUrl, messages, requestId, signal: controller.signal, fetchImpl: waitingFetch });
  controller.abort();
  await assert.rejects(pending, errorCode('ABORTED'));
  await assert.rejects(requestGeminiReply({ baseUrl, messages, requestId, signal: controller.signal, fetchImpl: waitingFetch }), errorCode('ABORTED'));
});
