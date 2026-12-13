import test from 'node:test';
import assert from 'node:assert/strict';
import { createSocialService } from '../server/social.mjs';
import { auth, state, harness, deferred } from './helpers/social-store-harness.mjs';

const password = 'GreenSteps123!';
const user = (id, name = 'Nhật Quang') => ({ name, email: `${id}@example.test`, password });
const setup = t => { const server = createSocialService(); t.after(() => server.close()); return server; };
const open = async (t, options) => { const h = harness(options); t.after(() => h.unmount()); await h.flush(); return h; };
const ready = h => h.until(s => s.social.status === 'ready');

test('Signup uses server-generated recovery and never hashes a password on the phone before registration', async t => {
  const server = setup(t), h = await open(t, { server });
  const result = await h.store.registerAccount(user('fast-signup'));
  assert.equal(result.ok, true);
  assert.match(result.recoveryCode, /^[A-F0-9]{8}(?:-[A-F0-9]{8}){3}$/);
  const registration = h.calls.find(call => call.action === 'register');
  assert.ok(registration);
  assert.equal(registration.body.recoveryVerifier, undefined, 'server generates the recovery verifier');
  assert.deepEqual(Object.keys(registration.body).sort(), ['email', 'name', 'password']);
  const saved = Object.values(h.disk.accounts).find(account => account.email === 'fast-signup@example.test');
  assert.ok(saved?.server?.account?.id);
  assert.equal(saved.password, null, 'registration does not block the device with PBKDF2');
  assert.equal(saved.recovery, null, 'server owns the recovery secret');
  assert.equal((await h.store.loginAccount(user('fast-signup'))).ok, true);
  await ready(h);
  assert.equal(h.store.account.email, 'fast-signup@example.test');
  assert.equal(Object.values(h.disk.accounts).find(account => account.email === 'fast-signup@example.test')?.password, null,
    'server sign-in succeeds without rehashing or caching the password on the device');
  const codeResult = await h.store.setPasscode({ currentPassword: password, passcode:'123456' });
  assert.equal(codeResult.ok,true,'server-verified password can still enable local PIN');
  assert.equal(await auth.verifyPasscode(h.disk.accounts[h.store.account.id],'123456'),true);
  const badPINUpdate = await h.store.setPasscode({ currentPassword:'WrongPassword123', passcode:'654321' });
  assert.equal(badPINUpdate.ok,false,'server rejects wrong password when changing PIN');
  assert.equal(await auth.verifyPasscode(h.disk.accounts[h.store.account.id],'123456'),true,'wrong password leaves PIN unchanged');
  assert.equal(Object.values(h.disk.accounts).find(account => account.email === 'fast-signup@example.test')?.password, null);
  const recovered = await h.store.resetAccountPassword({
    email:'fast-signup@example.test', recoveryCode:result.recoveryCode, password:'NewPassword123!',
  });
  assert.equal(recovered.ok,true);
  assert.ok(recovered.recoveryCode);
});

test('Two independent devices register, discover each other, send actual messages and sync read receipts', async t => {
  const server = setup(t), a = await open(t, { server }), b = await open(t, { server });
  const ar = await a.store.registerAccount(user('quang')), br = await b.store.registerAccount(user('kabun', 'Ka Bun'));
  assert.equal(ar.ok, true); assert.ok(ar.recoveryCode); assert.equal(br.ok, true);
  await a.flush(); await b.flush();
  assert.equal((await a.store.loginAccount({ ...user('quang'), remember: true })).ok, true);
  assert.equal((await b.store.loginAccount({ ...user('kabun'), remember: true })).ok, true);
  await ready(a); await ready(b);
  const aa = a.store.social.accountId, bb = b.store.social.accountId;
  assert.notEqual(aa, bb); assert.notEqual(a.store.account.id, aa);
  const users = await a.store.social.searchUsers('Ka Bun'); assert.equal(users.users[0].id, bb); assert.equal('email' in users.users[0], false);
  const sent = await a.store.social.sendMessage(bb, { clientId: 'hello-001', type: 'text', text: 'Chào Ka Bun' });
  const received = await b.store.social.listMessages(aa); assert.equal(received.messages[0].text, 'Chào Ka Bun'); assert.equal(received.messages[0].senderId, aa);
  await b.store.social.markRead(aa, sent.message.seq);
  const acknowledged = await a.store.social.listMessages(bb, { after: sent.message.seq }); assert.equal(acknowledged.messages.length, 0); assert.equal(acknowledged.peerReadSeq, sent.message.seq);
  const thread = (await b.store.social.listThreads()).threads[0]; assert.equal(thread.unreadCount, 0);
  assert.equal(JSON.stringify(a.store.account).includes('token'), false); assert.equal(JSON.stringify(a.disk).includes('"token"'), false); assert.equal(a.secrets.size, 1);
  const second = await open(t, { server }); assert.equal((await second.store.loginAccount(user('quang'))).ok, true); await ready(second); assert.equal(second.store.social.accountId, aa);
  assert.equal((await second.store.social.listMessages(bb)).messages[0].id, sent.message.id);
  const oldScreen = a.store, oldFacade = a.store.social;
  await a.store.logout(); await a.flush();
  assert.equal((await a.store.loginAccount(user('kabun'))).ok, true); await ready(a);
  assert.equal(a.store.social.accountId, bb);
  await assert.rejects(oldFacade.listThreads(), e => ['AUTH_REQUIRED', 'CANCELLED'].includes(e.code));
  assert.equal((await oldScreen.update(() => ({ points: 999999 }))).ok, false);
  assert.notEqual(a.store.points, 999999);
});

test('Legacy enrollment preserves points, custom avatar, scans, PIN and old recovery verifier', async t => {
  const server = setup(t), legacy = await auth.createAccount(user('legacy', 'Tên cũ'));
  legacy.account = await auth.setAccountPasscode(legacy.account, password, '123456');
  const saved = state.migrateEnvelope(null); saved.accounts[legacy.account.id] = legacy.account;
  saved.profiles[legacy.account.id] = { ...state.createProfile(legacy.account), points: 264, total: 348, scanHistory: [{ id: 'old-scan' }], history: [['Hôm qua', 'Đã phân loại', 5]], user: { ...state.createProfile(legacy.account).user, name: 'vũ', avatar: 'file:///custom-photo.jpg' } };
  const h = await open(t, { server, saved }); assert.equal((await h.store.loginAccount(user('legacy'))).ok, true); await ready(h);
  assert.equal(h.store.account.id, legacy.account.id); assert.equal(h.store.points, 264); assert.equal(h.store.total, 348); assert.equal(h.store.user.avatar, 'file:///custom-photo.jpg'); assert.equal(h.store.user.name, 'vũ'); assert.equal(h.store.scanHistory[0].id, 'old-scan');
  assert.deepEqual(h.disk.accounts[legacy.account.id].recovery, legacy.account.recovery);
  assert.deepEqual(h.disk.accounts[legacy.account.id].passcode, legacy.account.passcode);
  assert.equal(await auth.verifyPasscode(h.disk.accounts[legacy.account.id], '123456'), true);
  const register = h.calls.find(c => c.action === 'register'); assert.deepEqual(register.body.recoveryVerifier, legacy.account.recovery);
  await h.store.logout(); await h.flush();
  const recovered = await h.store.resetAccountPassword({ email: legacy.account.email, recoveryCode: legacy.recoveryCode, password: 'ChangedPassword123!' });
  assert.equal(recovered.ok, true); assert.notEqual(recovered.recoveryCode, legacy.recoveryCode); assert.equal(h.disk.accounts[legacy.account.id].passcode, null);
  assert.equal((await h.store.loginAccount({ email: legacy.account.email, password: 'ChangedPassword123!' })).ok, true); await ready(h); assert.equal(h.store.points, 264);
});

test('Distinct local and Google identities with the same email are never merged', async t => {
  const server = setup(t), identity = { provider: 'google', sub: 'same-google-sub', email: 'same@example.test', emailVerified: true, name: 'Google Quang', picture: '' };
  const h = await open(t, { server });
  const local = await h.store.registerAccount(user('same')); assert.equal(local.ok, true);
  assert.equal((await h.store.loginAccount(user('same'))).ok, true); await ready(h);
  const localId = h.store.account.id; await h.store.update(() => ({ points: 99 })); await h.store.logout(); await h.flush();
  const google = server.googleSession(identity);
  const g = await open(t, { server, saved: h.disk, signIn: async () => ({ ...identity, social: { ...google, session: { ...google.session, baseUrl: 'http://localhost:3001' } } }) });
  assert.equal((await g.store.loginGoogle()).ok, true); await ready(g);
  assert.notEqual(g.store.account.id, localId); assert.equal(g.store.account.provider, 'google'); assert.equal(g.store.points, 0); assert.equal(g.disk.profiles[localId].points, 99);
});

test('A conflicting server password cannot enroll over another account or fall back to a linked local verifier', async t => {
  const server = setup(t);
  await server.handle({ method: 'POST', pathname: '/api/social/register', body: { ...user('conflict'), password: 'RemotePassword123!' } });
  const legacy = await auth.createAccount(user('conflict')); const saved = state.migrateEnvelope(null); saved.accounts[legacy.account.id] = legacy.account; saved.profiles[legacy.account.id] = { ...state.createProfile(legacy.account), points: 264 };
  const h = await open(t, { server, saved }); const conflict = await h.store.loginAccount(user('conflict'));
  assert.equal(conflict.ok, false); assert.equal(conflict.code, 'EMAIL_EXISTS'); assert.equal(h.store.sessionKind, null); assert.equal(h.disk.profiles[legacy.account.id].points, 264); assert.equal(h.secrets.size, 0);
  assert.equal((await h.store.loginAccount({ ...user('conflict'), password: 'RemotePassword123!' })).ok, true); await ready(h);
  assert.notEqual(h.store.account.id, legacy.account.id, 'legacy data needs successful local password proof before linking');
});

test('New signups need a server, legacy offline access is explicit and linked accounts do not authenticate offline', async t => {
  const server = setup(t); let disconnected = true;
  const legacy = await auth.createAccount(user('offline')); const saved = state.migrateEnvelope(null); saved.accounts[legacy.account.id] = legacy.account; saved.profiles[legacy.account.id] = state.createProfile(legacy.account);
  const h = await open(t, { server, saved, requestHook: async () => { if (disconnected) throw new Error('network'); } });
  assert.equal((await h.store.registerAccount(user('new-offline'))).ok, false);
  assert.equal((await h.store.loginAccount(user('offline'))).offline, true); await h.flush(); assert.equal(h.store.social.status, 'needs-login');
  await h.store.logout(); disconnected = false; await h.flush(); assert.equal((await h.store.loginAccount(user('offline'))).ok, true); await ready(h);
  await h.store.logout(); await h.flush(); disconnected = true;
  const refused = await h.store.loginAccount(user('offline')); assert.equal(refused.ok, false); assert.equal(refused.code, 'NETWORK'); assert.equal(h.store.sessionKind, null);
});

test('Logout or cancellation during a durable login write prevents account activation and clears private session', async t => {
  const server = setup(t); await server.handle({ method: 'POST', pathname: '/api/social/register', body: user('cancel') });
  const started = deferred(), release = deferred(); let block = true;
  const h = await open(t, { server, saveHook: async next => { if (block && next.activeAccountId) { started.resolve(); await release.promise; } } });
  const controller = new AbortController(), signing = h.store.loginAccount({ ...user('cancel'), signal: controller.signal, remember: true });
  await started.promise; const loggingOut = h.store.logout(); controller.abort(); block = false; release.resolve();
  assert.equal((await signing).cancelled, true); await loggingOut; await h.flush();
  assert.equal(h.store.sessionKind, null); assert.equal(h.disk.activeAccountId, null); assert.equal(h.secrets.size, 0);
  await new Promise(resolve => setImmediate(resolve));
  const bearer = h.calls.find(c => c.action === 'logout')?.options.headers.Authorization;
  assert.ok(bearer); assert.throws(() => server.authorize(bearer), e => e.code === 'INVALID_SESSION');
});

test('Server-created registration and recovered codes remain visible when local durable writes fail', async t => {
  const server = setup(t); let failSave = true;
  const h = await open(t, { server, saveHook: async () => { if (failSave) throw new Error('disk full'); } });
  const registered = await h.store.registerAccount(user('storage')); assert.equal(registered.ok, true); assert.ok(registered.recoveryCode); assert.match(registered.notice, /máy chủ/); assert.equal(Object.keys(h.disk.accounts).length, 0);
  failSave = false; assert.equal((await h.store.loginAccount(user('storage'))).ok, true); await ready(h); await h.store.logout(); await h.flush();
  failSave = true;
  const recovered = await h.store.resetAccountPassword({ email: 'storage@example.test', recoveryCode: registered.recoveryCode, password: 'AfterRecovery123!' });
  assert.equal(recovered.ok, true); assert.ok(recovered.recoveryCode); assert.notEqual(recovered.recoveryCode, registered.recoveryCode); assert.match(recovered.notice, /máy chủ/);
  const second = await open(t, { server }); assert.equal((await second.store.loginAccount({ email: 'storage@example.test', password: 'AfterRecovery123!' })).ok, true); await ready(second);
  await assert.rejects(server.handle({ method: 'POST', pathname: '/api/social/recover', body: { email: 'storage@example.test', recoveryCode: registered.recoveryCode, password: 'NoLongerWorks123!' } }), e => e.code === 'RECOVERY_FAILED');
  const again = await server.handle({ method: 'POST', pathname: '/api/social/recover', body: { email: 'storage@example.test', recoveryCode: recovered.recoveryCode, password: 'NextPassword123!' } }); assert.ok(again.recoveryCode);
});

test('A failed vault write revokes the newly issued remote session without persisting bearer material', async t => {
  const server = setup(t); await server.handle({ method: 'POST', pathname: '/api/social/register', body: user('vault') });
  const h = await open(t, { server, vaultWriteHook: async () => { throw new Error('keychain full'); } });
  const result = await h.store.loginAccount(user('vault')); assert.equal(result.ok, false); assert.equal(result.code, 'STORAGE');
  await h.flush(); assert.equal(h.store.sessionKind, null); assert.equal(h.secrets.size, 0); assert.equal(Object.keys(h.disk.accounts).length, 0);
  const calls = h.calls.filter(c => c.action === 'logout'); assert.ok(calls.length); for (const call of calls) assert.throws(() => server.authorize(call.options.headers.Authorization), e => e.code === 'INVALID_SESSION');
});

test('A password changed on the server remains authoritative when saving its new local session fails', async t => {
  const server = setup(t); let failSave = false;
  const h = await open(t, { server, saveHook: async () => { if (failSave) throw new Error('disk full'); } });
  assert.equal((await h.store.registerAccount(user('password-save'))).ok, true); await h.flush();
  assert.equal((await h.store.loginAccount(user('password-save'))).ok, true); await ready(h);
  const oldKeys = [...h.secrets.keys()]; failSave = true;
  const changed = await h.store.changePassword({ currentPassword: password, password: 'ChangedServer123!' });
  assert.equal(changed.ok, false); assert.match(changed.message, /đã đổi trên máy chủ/);
  assert.deepEqual([...h.secrets.keys()], oldKeys, 'newly issued bearer is removed after a failed durable commit');
  await new Promise(resolve => setImmediate(resolve));
  for (const call of h.calls.filter(c => c.action === 'logout')) assert.throws(() => server.authorize(call.options.headers.Authorization), e => e.code === 'INVALID_SESSION');
  const other = await open(t, { server });
  assert.equal((await other.store.loginAccount(user('password-save'))).ok, false);
  assert.equal((await other.store.loginAccount({ email: 'password-save@example.test', password: 'ChangedServer123!' })).ok, true); await ready(other);
});
