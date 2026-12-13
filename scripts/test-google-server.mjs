import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { OAuth2Client } from 'google-auth-library';
import { createGoogleVerifier, googleConfigurationReady, GOOGLE_CLIENTS } from '../server/google.mjs';
import { createGateway } from '../server/index.mjs';

// Actual RSA signatures and Google's own verifier, with local fixture certificates.
// No request to Google, no live account, and no persistent credential is used.
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const certificate = publicKey.export({ type: 'spki', format: 'pem' });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (overrides = {}, header = {}, signingKey = privateKey) => {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: 'https://accounts.google.com', aud: GOOGLE_CLIENTS.webClientId, azp: GOOGLE_CLIENTS.iosClientId,
    sub: '100000000001', iat: now - 10, exp: now + 3600, email: 'Member@example.com', email_verified: true,
    name: 'Tên Google', picture: 'https://example.com/avatar.png', ...overrides };
  const body = `${encode({ alg: 'RS256', kid: 'fixture-key', typ: 'JWT', ...header })}.${encode(payload)}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), signingKey).toString('base64url')}`;
};
const oauth = new OAuth2Client();
let certificateCalls = 0;
oauth.getFederatedSignonCertsAsync = async () => { certificateCalls++; return { certs: { 'fixture-key': certificate } }; };
const verify = createGoogleVerifier({ oauthClient: oauth });

test('Real signed Google fixture verifies against the configured server audience and returns only public identity', async () => {
  const idToken = token();
  const value = await verify({ idToken, name: 'Untrusted override', email: 'wrong@example.com', accessToken: 'must-not-persist' });
  assert.deepEqual(value, { user: { provider: 'google', sub: '100000000001', email: 'member@example.com', emailVerified: true, name: 'Tên Google', picture: 'https://example.com/avatar.png' } });
  assert.ok(certificateCalls > 0);
  assert.ok(!JSON.stringify(value).includes(idToken));
  assert.ok(!JSON.stringify(value).includes('must-not-persist'));
});

test('Verification rejects tampering, foreign audience/issuer/presenter, expired and future tokens', async () => {
  const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const now = Math.floor(Date.now() / 1000);
  for (const bad of [
    token({}, {}, otherKey), token({ aud: 'another-client.apps.googleusercontent.com' }), token({ iss: 'https://attacker.example' }),
    token({ azp: 'another-client.apps.googleusercontent.com' }), token({ exp: now - 1 }), token({ iat: now + 120 }),
    token({ sub: '' }), token({ sub: '../identity' }), token({}, { kid: 'unknown' }), token({}, { alg: 'HS256' }),
  ]) await assert.rejects(verify({ idToken: bad }), error => error.code === 'GOOGLE_INVALID_TOKEN');
});

test('Android Google presenter is accepted only when explicitly allowlisted on the server', async () => {
  const androidClientId = GOOGLE_CLIENTS.webClientId.split('-')[0] + '-androidtest.apps.googleusercontent.com';
  const androidToken = token({ azp:androidClientId });
  await assert.rejects(verify({ idToken:androidToken }), error => error.code==='GOOGLE_INVALID_TOKEN');
  const allowlisted = createGoogleVerifier({ oauthClient:oauth, androidClientId });
  assert.equal((await allowlisted({ idToken:androidToken })).user.provider,'google');
  assert.equal(googleConfigurationReady(GOOGLE_CLIENTS.webClientId,GOOGLE_CLIENTS.iosClientId,androidClientId),true);
  assert.equal(googleConfigurationReady(GOOGLE_CLIENTS.webClientId,GOOGLE_CLIENTS.iosClientId,'999-foreign.apps.googleusercontent.com'),false);
  await assert.rejects(createGoogleVerifier({ oauthClient:oauth, androidClientId:'999-foreign.apps.googleusercontent.com' })({ idToken:androidToken }), error=>error.code==='GOOGLE_CONFIG_REQUIRED');
});

test('Google email proof is required and unsafe profile URLs are discarded', async () => {
  for (const claims of [{ email_verified: false }, { email_verified: 'true' }, { email: 'broken' }]) {
    await assert.rejects(verify({ idToken: token(claims) }), error => error.code === 'GOOGLE_EMAIL_UNVERIFIED');
  }
  const user = (await verify({ idToken: token({ name: '\u0000' + 'A'.repeat(90), picture: 'javascript:alert(1)' }) })).user;
  assert.equal(user.name.length, 60); assert.equal(user.picture, '');
});

test('Malformed requests and missing/mismatched client config fail without certificate requests', async () => {
  const before = certificateCalls;
  for (const body of [null, {}, { idToken: 'abc' }, { idToken: 'x'.repeat(20000) }, { idToken: token({}, { alg: 'none' }) }]) {
    await assert.rejects(verify(body), error => error.code === 'GOOGLE_INVALID_TOKEN');
  }
  assert.equal(certificateCalls, before);
  assert.equal(googleConfigurationReady(GOOGLE_CLIENTS.webClientId, GOOGLE_CLIENTS.iosClientId), true);
  assert.equal(googleConfigurationReady('1-other.apps.googleusercontent.com', GOOGLE_CLIENTS.iosClientId), false);
  await assert.rejects(createGoogleVerifier({ webClientId: '', oauthClient: oauth })({ idToken: token() }), error => error.code === 'GOOGLE_CONFIG_REQUIRED');
});

test('Hard timeout and caller cancellation settle even when the verifier ignores cancellation', async () => {
  const hanging = createGoogleVerifier({ oauthClient: { verifyIdToken: () => new Promise(() => {}) }, timeoutMs: 15 });
  await assert.rejects(hanging({ idToken: token() }), error => error.code === 'GOOGLE_TIMEOUT');
  const abort = new AbortController();
  const pending = hanging({ idToken: token() }, { signal: abort.signal }); abort.abort();
  await assert.rejects(pending, error => error.code === 'GOOGLE_CANCELLED');
});

test('Certificate/network and library errors never disclose a token', async () => {
  const idToken = token();
  for (const [message, expected] of [[`Failed to retrieve verification certificates: ${idToken}`, 'GOOGLE_UNAVAILABLE'], [`invalid JWT ${idToken}`, 'GOOGLE_INVALID_TOKEN']]) {
    const fail = createGoogleVerifier({ oauthClient: { verifyIdToken: async () => { throw new Error(message); } } });
    await assert.rejects(fail({ idToken }), error => error.code === expected && !error.message.includes(idToken));
  }
});

test('HTTP Google login works without Gemini credentials; CORS, JSON and rate guards still apply', async () => {
  const server = createGateway({ googleVerifier: verify, limitPerMinute: 2 });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (body, headers = {}) => fetch(base + '/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.configured, false); assert.equal(health.googleConfigured, true);
    const denied = await send({ idToken: token() }, { Origin: 'https://unrelated.example' }); assert.equal(denied.status, 403);
    const response = await send({ idToken: token() }); assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store'); assert.equal(response.headers.get('Set-Cookie'), null);
    assert.equal((await response.json()).user.sub, '100000000001');
    const invalid = await send({ idToken: 'malformed' }); assert.equal(invalid.status, 400);
    const limited = await send({ idToken: token() }); assert.equal(limited.status, 429);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
