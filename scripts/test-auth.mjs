import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { webcrypto, pbkdf2Sync } from 'node:crypto';

// The only test adapter is Expo's random-byte API. Production uses the OS RNG.
// Run the actual account service with the same @noble/hashes implementation.
let source = await readFile(new URL('../src/services/auth.js', import.meta.url), 'utf8');
source = source.replace("import * as Crypto from 'expo-crypto';", 'const Crypto = globalThis.__authTestCrypto;');
for (const module of ['@noble/hashes/pbkdf2.js', '@noble/hashes/sha2.js', '@noble/hashes/utils.js']) source = source.replace(`'${module}'`, JSON.stringify(import.meta.resolve(module)));
globalThis.__authTestCrypto = { getRandomBytesAsync: async n => webcrypto.getRandomValues(new Uint8Array(n)) };
const auth = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
try {
  assert.equal(auth.normalizeEmail(' VuLe@Example.COM '), 'vule@example.com');
  assert.equal(auth.validEmail('bad mail'), false);
  assert.ok(auth.passwordError('short'));
  assert.equal(auth.passwordError('GreenSteps9!'), '');
  assert.equal(auth.registrationErrors({ name: '', email: '', password: '', confirm: 'different' }).confirm, 'Mật khẩu nhập lại chưa khớp.');
  await assert.rejects(auth.createAccount({ name: 'Vũ', email: 'wrong', password: 'Goodpassword9' }));
  const { account, recoveryCode } = await auth.createAccount({ name: '  Vũ Lê  ', email: ' USER@EXAMPLE.COM ', password: 'GreenSteps9!' });
  assert.equal(account.email, 'user@example.com');
  assert.equal(account.name, 'Vũ Lê');
  assert.match(recoveryCode, /^[A-F0-9]{8}(?:-[A-F0-9]{8}){3}$/);
  assert.equal(account.password.hash, pbkdf2Sync('GreenSteps9!', Buffer.from(account.password.salt, 'hex'), account.password.iterations, 32, 'sha256').toString('hex'), 'KDF matches independent Node implementation');
  assert.equal(JSON.stringify(account).includes('GreenSteps9!'), false);
  assert.equal(JSON.stringify(account).includes(recoveryCode), false);
  assert.equal(await auth.verifyPassword(account, 'GreenSteps9!'), true);
  assert.equal(await auth.verifyPassword(account, 'WrongPassword9!'), false);
  assert.equal(await auth.verifyPassword({ password: { algorithm: 'invalid' } }, 'x'), false);
  const publicView = auth.publicAccount(account);
  assert.equal('password' in publicView, false);
  assert.equal('recovery' in publicView, false);
  await assert.rejects(auth.changeAccountPassword(account, 'WrongPassword9', 'NewPassword8!'));
  const changed = await auth.changeAccountPassword(account, 'GreenSteps9!', 'NewPassword8!');
  assert.notEqual(changed.password.salt, account.password.salt);
  assert.equal(await auth.verifyPassword(changed, 'GreenSteps9!'), false);
  assert.equal(await auth.verifyPassword(changed, 'NewPassword8!'), true);
  const locked = await auth.setAccountPasscode(changed, 'NewPassword8!', '103948');
  assert.equal(await auth.verifyPasscode(locked, '103948'), true);
  assert.equal(await auth.verifyPasscode(locked, '103949'), false);
  assert.equal(await auth.verifyPasscode(locked, 'x'), false);
  assert.equal(auth.publicAccount(locked).hasPasscode, true);
  await assert.rejects(auth.recoverAccount(account, 'BAD-CODE', 'Recovered9!'));
  const recovered = await auth.recoverAccount(locked, recoveryCode, 'Recovered9!');
  assert.equal(await auth.verifyPassword(recovered.account, 'Recovered9!'), true);
  assert.equal(recovered.account.passcode, null);
  assert.notEqual(recovered.recoveryCode, recoveryCode);
  await assert.rejects(auth.recoverAccount(recovered.account, recoveryCode, 'Another9!'), /khôi phục/);
  const disabled = await auth.setAccountPasscode(locked, 'NewPassword8!', '');
  assert.equal(disabled.passcode, null);
  console.log('AUTH_TEST_SUCCESS: validation, PBKDF2 independent reference, salted credentials, wrong password, recovery rotation, public-account redaction, PIN enable/verify/disable.');
} finally { delete globalThis.__authTestCrypto; }
