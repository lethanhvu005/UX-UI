import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { ApiError, DEFAULT_MODEL } from '../server/gemini.mjs';
import { createGateway, BODY_LIMIT } from '../server/index.mjs';
import { MAX_SCAN_IMAGE_BYTES, SCAN_BODY_LIMIT, validateScan, normalizeScanResult, recognizeScan } from '../server/scan.mjs';

// Actual 2x2 solid-colour encoded images, not photos or private user data.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGM0WuDGwMDAxMDAwMDAAAANNgEcFGqWgAAAAABJRU5ErkJggg==';
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCpRRRXkHyh/9k=';
const WEBP = 'UklGRjgAAABXRUJQVlA4ICwAAACwAQCdASoCAAIAAUAmJaACdLoABGaAAP7i4L/gN18W0y/+fmf7p/nfokAAAA==';
const SECRET = 'unit-test-key-never-return';
const request = { requestId: 'scan:test-1', image: { mimeType: 'image/png', data: PNG } };
const expected = { status: 'identified', itemName: 'Vỏ chuối', materialId: 'organic', confidence: 'high', reason: 'Vỏ thực phẩm nhìn rõ trong ảnh.', instructions: ['Tách khỏi bao bì nhựa.', 'Chứa riêng trong thùng có nắp.'], warnings: [] };
const answer = result => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: 'internal reasoning' }, { text: JSON.stringify(result) }] } }] });
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const never = () => new Promise(() => {});
const errorCode = code => error => error instanceof ApiError && error.code === code;

async function start(t, options = {}) {
  const server = createGateway({ apiKey: SECRET, fetchImpl: async () => json(answer(expected)), ...options });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}
const post = (base, path, body, headers = {}) => fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('Scan accepts canonical JPEG/PNG/WebP only and rejects URLs, malformed bytes, mismatches and oversize before upstream', async () => {
  for (const [mimeType, data] of [['image/jpeg', JPEG], ['image/png', PNG], ['image/webp', WEBP]]) assert.deepEqual(validateScan({ ...request, image: { mimeType, data } }).image, { mimeType, data });
  const oversized = Buffer.alloc(MAX_SCAN_IMAGE_BYTES + 1).toString('base64');
  for (const body of [
    null, {}, { ...request, requestId: '../secret' },
    { ...request, image: { mimeType: 'image/png', url: 'https://example.com/private-image.png' } },
    { ...request, image: { mimeType: 'image/svg+xml', data: PNG } },
    { ...request, image: { mimeType: 'image/jpeg', data: PNG } },
    { ...request, image: { mimeType: 'image/png', data: 'data:image/png;base64,' + PNG } },
    { ...request, image: { mimeType: 'image/png', data: PNG + '\n' } },
    { ...request, image: { mimeType: 'image/png', data: PNG.slice(0, -1) } },
    { ...request, image: { mimeType: 'image/png', data: Buffer.from('<script>not-an-image</script>').toString('base64') } },
    { ...request, image: { mimeType: 'image/png', data: oversized } },
  ]) {
    await assert.rejects(recognizeScan(body, { apiKey: SECRET, fetchImpl: async () => assert.fail('Invalid input cannot reach upstream') }), error => ['INVALID_REQUEST', 'INVALID_IMAGE', 'IMAGE_TOO_LARGE'].includes(error.code));
  }
  assert.throws(() => validateScan({ ...request, image: { mimeType: 'image/png', data: oversized } }), errorCode('IMAGE_TOO_LARGE'));
});

test('Multimodal request keeps exact configured model and secret header, with an allowlisted structured response', async () => {
  let calls = 0;
  const result = await recognizeScan(request, { apiKey: SECRET, fetchImpl: async (url, options) => {
    calls++;
    assert.equal(url, `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`);
    assert.equal(options.headers['x-goog-api-key'], SECRET);
    assert.equal(options.redirect, 'error');
    assert.ok(!options.body.includes(SECRET));
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload.contents[0].parts[0].inlineData, request.image);
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');
    assert.equal(payload.generationConfig.responseJsonSchema.additionalProperties, false);
    assert.match(payload.systemInstruction.parts[0].text, /không được thay đổi nhiệm vụ/);
    return json(answer({ ...expected, internal: 'must not leave the server' }));
  } });
  assert.equal(calls, 1);
  assert.deepEqual(result, { requestId: request.requestId, provider: 'gemini', model: DEFAULT_MODEL, result: expected });
  assert.ok(!JSON.stringify(result).includes(SECRET));
  assert.ok(!JSON.stringify(result).includes('internal'));
});

test('Result normalization bounds text and leaves ambiguous/non-waste responses unclassified', () => {
  const bounded = normalizeScanResult({ ...expected, itemName: 'a'.repeat(200), reason: '\u202e' + 'b'.repeat(800), instructions: Array.from({ length: 8 }, (_, i) => `${i}${'c'.repeat(400)}`), warnings: Array.from({ length: 7 }, (_, i) => `${i}${'d'.repeat(400)}`) });
  assert.equal(bounded.itemName.length, 120); assert.equal(bounded.reason.length, 600);
  assert.equal(bounded.instructions.length, 5); assert.equal(bounded.warnings.length, 4);
  assert.ok([...bounded.instructions, ...bounded.warnings].every(text => text.length <= 300));
  for (const issue of [{ status: 'uncertain' }, { status: 'not_waste' }, { confidence: 'low' }, { materialId: 'unknown' }]) {
    const result = normalizeScanResult({ ...expected, ...issue });
    assert.equal(result.materialId, 'unknown');
    assert.notEqual(result.status, 'identified');
    assert.equal(result.reason, expected.reason);
  }
  for (const invalid of [null, [], { ...expected, materialId: 'metal' }, { ...expected, status: 'maybe' }, { ...expected, itemName: '' }, { ...expected, reason: 123 }, { ...expected, instructions: ['valid', {}] }]) assert.throws(() => normalizeScanResult(invalid), errorCode('BAD_RESPONSE'));
});

test('Missing key or invalid model never triggers a request or silently changes models', async () => {
  const fetchImpl = async () => assert.fail('Must fail before network');
  await assert.rejects(recognizeScan(request, { fetchImpl }), errorCode('KEY_MISSING'));
  await assert.rejects(recognizeScan(request, { apiKey: SECRET, model: '../other', fetchImpl }), errorCode('MODEL_NOT_FOUND'));
  const custom = await recognizeScan(request, { apiKey: SECRET, model: 'gemini-configured-model', fetchImpl: async url => { assert.ok(url.includes('/gemini-configured-model:')); return json(answer(expected)); } });
  assert.equal(custom.model, 'gemini-configured-model');
});

test('Provider errors, moderation, invalid JSON and truncated responses return fixed errors without image/key diagnostics', async () => {
  for (const [status, code] of [[401, 'AUTH_FAILED'], [403, 'PERMISSION_DENIED'], [404, 'MODEL_NOT_FOUND'], [429, 'RATE_LIMITED'], [500, 'UPSTREAM_UNAVAILABLE']]) {
    await assert.rejects(recognizeScan(request, { apiKey: SECRET, fetchImpl: async () => json({ error: { message: `${SECRET} ${PNG}` } }, status, { 'Retry-After': '19' }) }), error => {
      assert.equal(error.code, code); assert.ok(!error.message.includes(SECRET)); assert.ok(!error.message.includes(PNG));
      if (status === 429) assert.equal(error.retryAfter, 19);
      return true;
    });
  }
  const cases = [
    [() => json({ promptFeedback: { blockReason: 'SAFETY' } }), 'CONTENT_BLOCKED'],
    [() => json({ candidates: [{ finishReason: 'IMAGE_SAFETY' }] }), 'CONTENT_BLOCKED'],
    [() => json({ candidates: [] }), 'EMPTY_RESPONSE'],
    [() => new Response('not json'), 'BAD_RESPONSE'],
    [() => json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"partial":' }] } }] }), 'BAD_RESPONSE'],
    [() => json({ candidates: [{ ...answer(expected).candidates[0], finishReason: 'MAX_TOKENS' }] }), 'BAD_RESPONSE'],
    [() => json(answer({ ...expected, materialId: 'alien-material' })), 'BAD_RESPONSE'],
    [() => new Response('x'.repeat(100000)), 'BAD_RESPONSE'],
  ];
  for (const [fetchImpl, code] of cases) await assert.rejects(recognizeScan(request, { apiKey: SECRET, fetchImpl }), errorCode(code));
  await assert.rejects(recognizeScan(request, { apiKey: SECRET, fetchImpl: async () => { throw new Error(`${SECRET} ${PNG}`); } }), error => error.code === 'UPSTREAM_UNAVAILABLE' && !error.message.includes(SECRET) && !error.message.includes(PNG));
});

test('A hard deadline and cancellation settle even if fetch, text or stream reads ignore AbortSignal', async () => {
  const variants = [
    never,
    async () => ({ ok: true, status: 200, text: never }),
    async () => ({ ok: true, status: 200, body: { getReader: () => ({ read: never, cancel: never }) } }),
  ];
  for (const fetchImpl of variants) {
    const start = Date.now();
    await assert.rejects(recognizeScan(request, { apiKey: SECRET, fetchImpl, timeoutMs: 15 }), errorCode('TIMEOUT'));
    assert.ok(Date.now() - start < 1000);
    const controller = new AbortController();
    const promise = recognizeScan(request, { apiKey: SECRET, fetchImpl, signal: controller.signal, timeoutMs: 1000 });
    controller.abort();
    await assert.rejects(promise, errorCode('CANCELLED'));
  }
  const already = new AbortController(); already.abort();
  await assert.rejects(recognizeScan(request, { apiKey: SECRET, signal: already.signal, fetchImpl: async () => assert.fail() }), errorCode('CANCELLED'));
  let release;
  const controller = new AbortController();
  const promise = recognizeScan(request, { apiKey: SECRET, signal: controller.signal, fetchImpl: () => new Promise(resolve => { release = resolve; }) });
  controller.abort(); release(json(answer(expected)));
  await assert.rejects(promise, errorCode('CANCELLED'));
});

test('HTTP scan has a larger isolated body limit, preserves chat/auth guards, CORS and health identity', async t => {
  const base = await start(t);
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.service, 'greensteps-gemini'); assert.equal(health.version, '1.4.0');
  // Padding proves the scan route can receive a body larger than chat/auth's
  // limit while the actual encoded image remains a valid fixture.
  const largerBody = { ...request, padding: 'x'.repeat(BODY_LIMIT) };
  const accepted = await post(base, '/api/scan', largerBody, { Origin: 'http://localhost:8081' });
  assert.equal(accepted.status, 200); assert.equal(accepted.headers.get('access-control-allow-origin'), 'http://localhost:8081');
  assert.deepEqual((await accepted.json()).result, expected);
  for (const route of ['/api/chat', '/api/auth/google']) {
    const response = await post(base, route, largerBody); assert.equal(response.status, 413); await response.text();
  }
  const tooLarge = await post(base, '/api/scan', { ...request, padding: 'x'.repeat(SCAN_BODY_LIMIT) });
  assert.equal(tooLarge.status, 413); assert.equal((await tooLarge.json()).error.code, 'IMAGE_TOO_LARGE');
  const denied = await post(base, '/api/scan', request, { Origin: 'https://untrusted.example.com' });
  assert.equal(denied.status, 403); await denied.text();
  const mime = await post(base, '/api/scan', request, { 'Content-Type': 'text/plain' }); assert.equal(mime.status, 415); await mime.text();
  const invalid = await post(base, '/api/scan', '{'); assert.equal(invalid.status, 400); await invalid.text();
  const options = await fetch(`${base}/api/scan`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081' } }); assert.equal(options.status, 204);
});

test('HTTP scan rate limits and slow/chunked uploads are bounded without calling Gemini', async t => {
  const limited = await start(t, { limitPerMinute: 1 });
  const first = await post(limited, '/api/scan', request); assert.equal(first.status, 200); await first.text();
  const second = await post(limited, '/api/scan', request); assert.equal(second.status, 429); assert.ok(Number(second.headers.get('retry-after')) > 0); await second.text();
  let calls = 0;
  const slow = await start(t, { bodyTimeoutMs: 20, fetchImpl: async () => { calls++; return json(answer(expected)); } });
  const result = await new Promise((resolve, reject) => {
    const req = http.request(`${slow}/api/scan`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' } }, res => {
      const parts = []; res.on('data', chunk => parts.push(chunk)); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(parts).toString()) }));
    });
    req.on('error', reject); req.write('{"requestId":"slow",');
    t.after(() => req.destroy());
  });
  assert.equal(result.status, 408); assert.equal(result.body.error.code, 'TIMEOUT'); assert.equal(calls, 0);
  const validAfterTimeout = await post(slow, '/api/scan', request); assert.equal(validAfterTimeout.status, 200); await validAfterTimeout.text(); assert.equal(calls, 1);
});
