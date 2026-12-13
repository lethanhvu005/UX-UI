import * as Crypto from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

// Device credential records and legacy recovery/PIN support. Linked accounts
// authenticate with the server before refreshing this local password verifier.
// PBKDF2 is provided by @noble/hashes; random salts and recovery codes use the OS RNG.
export const PASSWORD_ITERATIONS = 210000;
export const normalizeEmail = value => String(value ?? '').trim().toLowerCase();
export const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
export const accountProvider = account => account?.provider || 'local';
export const isLocalAccount = account => !!account && accountProvider(account) === 'local';
export const findLocalAccount = (accounts, email) => Object.values(accounts || {}).find(account => isLocalAccount(account) && account.email === normalizeEmail(email));
export function passwordError(value) {
  if (typeof value !== 'string' || value.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.';
  if (value.length > 256) return 'Mật khẩu tối đa 256 ký tự.';
  if (!/[A-Za-zÀ-ỹ]/.test(value) || !/\d/.test(value)) return 'Mật khẩu cần có cả chữ và số.';
  return '';
}
export function registrationErrors({ name, email, password, confirm }) {
  const errors = {};
  if (!String(name ?? '').trim()) errors.name = 'Nhập tên của bạn.';
  else if (String(name).trim().length > 60) errors.name = 'Tên tối đa 60 ký tự.';
  if (!validEmail(email)) errors.email = 'Nhập địa chỉ email hợp lệ.';
  const issue = passwordError(password);
  if (issue) errors.password = issue;
  if (confirm !== undefined && password !== confirm) errors.confirm = 'Mật khẩu nhập lại chưa khớp.';
  return errors;
}
const newHex = async size => bytesToHex(await Crypto.getRandomBytesAsync(size));
async function hashSecret(secret, salt = null) {
  const actualSalt = salt ?? await newHex(16);
  const hash = await pbkdf2Async(sha256, utf8ToBytes(secret), hexToBytes(actualSalt), {
    c: PASSWORD_ITERATIONS, dkLen: 32, asyncTick: 10,
  });
  return { algorithm: 'PBKDF2-SHA256', iterations: PASSWORD_ITERATIONS, salt: actualSalt, hash: bytesToHex(hash) };
}
async function verifySecret(record, secret) {
  if (!record || record.algorithm !== 'PBKDF2-SHA256' || typeof secret !== 'string') return false;
  if (!Number.isInteger(record.iterations) || record.iterations < 10000 || record.iterations > 1000000) return false;
  if (!/^[a-f0-9]{32}$/.test(record.salt ?? '') || !/^[a-f0-9]{64}$/.test(record.hash ?? '')) return false;
  const derived = await pbkdf2Async(sha256, utf8ToBytes(secret), hexToBytes(record.salt), {
    c: record.iterations, dkLen: 32, asyncTick: 10,
  });
  const expected = hexToBytes(record.hash);
  let difference = derived.length ^ expected.length;
  for (let i = 0; i < derived.length; i++) difference |= derived[i] ^ expected[i];
  return difference === 0;
}
const normalizeRecovery = code => String(code ?? '').replace(/[\s-]/g, '').toUpperCase();
async function newRecovery() {
  const code = (await newHex(16)).toUpperCase();
  return { recoveryCode: code.match(/.{1,8}/g).join('-'), recovery: await hashSecret(code) };
}
export function publicAccount(account) {
  if (!account) return null;
  return {
    id: account.id, name: account.name, email: account.email, createdAt: account.createdAt,
    provider: accountProvider(account), hasLocalPassword: isLocalAccount(account) && !!account.password,
    loginHistory: account.loginHistory ?? [], hasPasscode: !!account.passcode,
  };
}
export async function createAccount({ name, email, password }) {
  const errors = registrationErrors({ name, email, password });
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
  const passwordRecord = await hashSecret(password);
  const { recoveryCode, recovery } = await newRecovery();
  const account = {
    id: `account_${await newHex(12)}`, provider: 'local', name: name.trim(), email: normalizeEmail(email),
    password: passwordRecord, recovery, createdAt: new Date().toISOString(), loginHistory: [],
  };
  return { account, recoveryCode };
}
// A server-verified account must not run slow mobile PBKDF2 merely to sign in.
// Server accounts authenticate with the gateway; the PIN is hashed separately
// and setting/changing a PIN rechecks the account password on the server.
// Never merge a Google identity with a password account based on email.
export const serverAccountId = (baseUrl, remoteId) => `server_${bytesToHex(sha256(utf8ToBytes(`${baseUrl}|${remoteId}`))).slice(0, 40)}`;
export async function syncServerAccount(remote, password, existing = null, { baseUrl } = {}) {
  if (remote?.provider !== 'local' || !validEmail(remote.email) || typeof remote.id !== 'string' || !/^[A-Za-z0-9_.:-]{1,160}$/.test(remote.id) || passwordError(password)) throw new Error('Tài khoản máy chủ chưa hợp lệ.');
  if (existing && (!isLocalAccount(existing) || existing.email !== normalizeEmail(remote.email))) throw new Error('Không thể ghép tài khoản này với hồ sơ hiện tại.');
  return {
    ...(existing || {}), id: existing?.id || (baseUrl ? serverAccountId(baseUrl, remote.id) : remote.id), provider: 'local',
    name: existing?.name || remote.name, email: normalizeEmail(remote.email), password: null,
    recovery: existing?.recovery || null, createdAt: existing?.createdAt || remote.createdAt || new Date().toISOString(), loginHistory: existing?.loginHistory || [],
  };
}
export const verifyPassword = (account, password) => isLocalAccount(account) && verifySecret(account?.password, password);
const requireLocalAccount = account => {
  if (account && !isLocalAccount(account)) throw new Error('Tài khoản này đăng nhập bằng Google. Mật khẩu được quản lý trong tài khoản Google của bạn.');
};
export async function recoverAccount(account, code, newPassword) {
  requireLocalAccount(account);
  if (!account || !await verifySecret(account.recovery, normalizeRecovery(code))) throw new Error('Email hoặc mã khôi phục chưa đúng.');
  const issue = passwordError(newPassword);
  if (issue) throw new Error(issue);
  const password = await hashSecret(newPassword);
  const { recoveryCode, recovery } = await newRecovery();
  return { account: { ...account, password, recovery, passcode: null, passwordChangedAt: new Date().toISOString() }, recoveryCode };
}
export async function changeAccountPassword(account, currentPassword, newPassword) {
  requireLocalAccount(account);
  if (!account || !await verifyPassword(account, currentPassword)) throw new Error('Mật khẩu hiện tại chưa đúng.');
  const issue = passwordError(newPassword);
  if (issue) throw new Error(issue);
  if (currentPassword === newPassword) throw new Error('Mật khẩu mới cần khác mật khẩu hiện tại.');
  return { ...account, password: await hashSecret(newPassword), passwordChangedAt: new Date().toISOString() };
}
export async function setAccountPasscode(account, currentPassword, passcode) {
  if (account && !isLocalAccount(account)) throw new Error('Thiết lập mật mã hiện chỉ hỗ trợ tài khoản tạo bằng email và mật khẩu trong ứng dụng.');
  if (!account || !await verifyPassword(account, currentPassword)) throw new Error('Mật khẩu tài khoản chưa đúng.');
  if (passcode && !/^\d{6}$/.test(passcode)) throw new Error('Mật mã gồm đúng 6 chữ số.');
  return { ...account, passcode: passcode ? await hashSecret(passcode) : null };
}
// Only call after a fresh, successful server password verification matching
// this specific linked account. Legacy/offline accounts use setAccountPasscode.
export async function setVerifiedServerPasscode(account, passcode) {
  if (!isLocalAccount(account) || !account?.server?.account?.id) throw new Error('Tài khoản máy chủ chưa hợp lệ.');
  if (passcode && !/^\d{6}$/.test(passcode)) throw new Error('Mật mã gồm đúng 6 chữ số.');
  return { ...account, password: null, passcode: passcode ? await hashSecret(passcode) : null };
}
export const verifyPasscode = (account, passcode) => /^\d{6}$/.test(String(passcode)) && verifySecret(account?.passcode, passcode);

// Only pass a user returned by the trusted gateway after ID-token verification.
// Client-side shape checks do not replace Google's signature/audience checks.
export function normalizeGoogleIdentity(value) {
  if (!value || value.provider !== 'google' || typeof value.sub !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(value.sub)
      || value.emailVerified !== true || !validEmail(value.email)) throw new Error('Máy chủ chưa xác minh được tài khoản Google. Vui lòng thử lại.');
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 60) : '';
  let picture = '';
  try {
    const url = new URL(value.picture);
    if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2048) picture = url.href;
  } catch {}
  return { provider: 'google', sub: value.sub, email: normalizeEmail(value.email), emailVerified: true,
    name: name || 'Người dùng Google', picture };
}
export function googleAccountId(subject) {
  if (typeof subject !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(subject)) throw new Error('Danh tính Google chưa hợp lệ.');
  return `google_${subject}`;
}
export function createGoogleAccount(identity, existing = null, { platform = 'ios', at = new Date().toISOString() } = {}) {
  const user = normalizeGoogleIdentity(identity);
  const id = googleAccountId(user.sub);
  if (existing && (existing.id !== id || accountProvider(existing) !== 'google' || existing.providerSubject !== user.sub)) throw new Error('Không thể ghép danh tính Google với hồ sơ này.');
  // Explicitly select fields: no ID/access/refresh tokens, password or recovery
  // material from the SDK, gateway response or old object enter local storage.
  return {
    id, provider: 'google', providerSubject: user.sub, name: existing?.name || user.name,
    email: user.email, createdAt: existing?.createdAt || at, lastVerifiedAt: at,
    loginHistory: [{ at, platform, provider: 'google' }, ...(existing?.loginHistory ?? [])].slice(0, 50),
  };
}
