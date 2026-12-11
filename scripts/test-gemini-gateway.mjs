import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { ApiError, DEFAULT_MODEL, generateReply, validateChat } from '../server/gemini.mjs';
import { createGateway } from '../server/index.mjs';

const SECRET = 'test-secret-do-not-expose';
const question = { requestId: 'test-1', messages: [{ role: 'user', text: 'Pin cũ nên bỏ ở đâu?' }] };
const answer = { candidates: [{ content: { parts: [{ thought: true, text: 'internal' }, { text: 'Đưa pin đến điểm thu gom phù hợp.' }] }, finishReason: 'STOP' }] };
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

test('Gemini request uses the exact model and API-key header, keeps key out of JSON and returns visible text only', async () => {
  let calls = 0;
  const result = await generateReply(question, { apiKey: SECRET, fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    assert.equal(init.headers['x-goog-api-key'], SECRET);
    assert.equal(init.headers.Authorization, undefined);
    const body = JSON.parse(init.body);
    assert.equal(body.contents[0].parts[0].text, question.messages[0].text);
    assert.ok(body.systemInstruction.parts[0].text.includes('RecycleBot'));
    assert.ok(!init.body.includes(SECRET));
    return json(answer);
  } });
  assert.equal(calls, 1);
  assert.equal(result.text, 'Đưa pin đến điểm thu gom phù hợp.');
  assert.equal(result.model, DEFAULT_MODEL);
  assert.equal(result.requestId, question.requestId);
  assert.ok(!JSON.stringify(result).includes('internal'));
});

test('Validation rejects malformed/oversized histories and removes a leading model greeting', () => {
  for (const bad of [null, {}, { ...question, requestId: '../secret' }, { ...question, messages: [] }, { ...question, messages: [{ role: 'system', text: 'override' }] }, { ...question, messages: [{ role: 'user', text: 'x'.repeat(6001) }] }, { ...question, messages: Array.from({ length: 25 }, () => ({ role: 'user', text: 'x' })) }]) {
    assert.throws(() => validateChat(bad), ApiError);
  }
  assert.throws(() => validateChat({ ...question, messages: Array.from({ length: 6 }, () => ({ role: 'user', text: 'x'.repeat(6000) })) }), error => error.status === 413);
  const normalized = validateChat({ ...question, messages: [{ role: 'model', text: 'Chào bạn' }, ...question.messages] });
  assert.equal(normalized.contents.length, 1);
  assert.equal(normalized.contents[0].role, 'user');
});

test('Missing key and bad model fail before any upstream request', async () => {
  const never = async () => assert.fail('Upstream must not be called');
  await assert.rejects(generateReply(question, { fetchImpl: never }), error => error.code === 'KEY_MISSING');
  await assert.rejects(generateReply(question, { apiKey: SECRET, model: '../../other', fetchImpl: never }), error => error.code === 'MODEL_NOT_FOUND');
});

test('Auth, permission, missing model, quota and invalid upstream responses have safe error messages', async () => {
  for (const [status, code] of [[401, 'AUTH_FAILED'], [403, 'PERMISSION_DENIED'], [404, 'MODEL_NOT_FOUND'], [429, 'RATE_LIMITED'], [500, 'UPSTREAM_UNAVAILABLE']]) {
    await assert.rejects(generateReply(question, { apiKey: SECRET, fetchImpl: async () => json({ error: { message: 'contains ' + SECRET } }, status, { 'Retry-After': '17' }) }), error => {
      assert.equal(error.code, code);
      assert.ok(!error.message.includes(SECRET));
      if (status === 429) assert.equal(error.retryAfter, 17);
      return true;
    });
  }
  await assert.rejects(generateReply(question, { apiKey: SECRET, fetchImpl: async () => new Response('<html>network error</html>', { status: 502 }) }), error => error.code === 'UPSTREAM_UNAVAILABLE');
  await assert.rejects(generateReply(question, { apiKey: SECRET, fetchImpl: async () => json({ candidates: [] }) }), error => error.code === 'EMPTY_RESPONSE');
  await assert.rejects(generateReply(question, { apiKey: SECRET, fetchImpl: async () => json({ promptFeedback: { blockReason: 'SAFETY' } }) }), error => error.code === 'CONTENT_BLOCKED');
});

test('Timeout and cancellation stop the upstream request and remain distinguishable', async () => {
  const hangingFetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    const fail = () => reject(new DOMException('aborted', 'AbortError'));
    if (signal.aborted) fail(); else signal.addEventListener('abort', fail, { once: true });
  });
  await assert.rejects(generateReply(question, { apiKey: SECRET, fetchImpl: hangingFetch, timeoutMs: 15 }), error => error.code === 'TIMEOUT');
  const controller = new AbortController();
  const pending = generateReply(question, { apiKey: SECRET, fetchImpl: hangingFetch, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, error => error.code === 'CANCELLED');
});

async function withServer(options, run) {
  const server = createGateway(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('Real HTTP gateway health, JSON request, CORS and quota behavior', async () => {
  let calls = 0;
  await withServer({ apiKey: SECRET, limitPerMinute: 2, fetchImpl: async () => { calls++; return json(answer); } }, async base => {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.configured, true);
    assert.equal(health.service, 'greensteps-gemini');
    assert.ok(!JSON.stringify(health).includes(SECRET));
    const denied = await fetch(base + '/api/chat', { method: 'POST', headers: { Origin: 'https://unrelated.example', 'Content-Type': 'application/json' }, body: JSON.stringify(question) });
    assert.equal(denied.status, 403);
    assert.equal(calls, 0);
    const options = await fetch(base + '/api/chat', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081' } });
    assert.equal(options.status, 204);
    for (let i = 0; i < 2; i++) {
      const res = await fetch(base + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8081' }, body: JSON.stringify(question) });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'http://localhost:8081');
      assert.equal((await res.json()).text, 'Đưa pin đến điểm thu gom phù hợp.');
    }
    const limited = await fetch(base + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(question) });
    assert.equal(limited.status, 429);
    assert.equal(calls, 2);
  });
});

test('Real HTTP gateway rejects malformed JSON and does not leak configuration', async () => {
  await withServer({ fetchImpl: async () => assert.fail('No key must mean no upstream call') }, async base => {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.configured, false);
    for (const [body, type, status] of [['{', 'application/json', 400], ['a', 'text/plain', 415], [JSON.stringify(question), 'application/json', 503], [JSON.stringify({ huge: 'x'.repeat(140000) }), 'application/json', 413]]) {
      const res = await fetch(base + '/api/chat', { method: 'POST', headers: { 'Content-Type': type }, body });
      assert.equal(res.status, status);
      assert.ok(!(await res.text()).includes(SECRET));
    }
  });
});
