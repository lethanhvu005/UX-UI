import Constants from 'expo-constants';
import { Platform } from 'react-native';
import googleConfig from '../config/google.json';
import { resolveGatewayUrl } from './gemini';
import { normalizeGoogleIdentity } from './auth';
import { normalizeSocialAuth } from './social.js';

const MESSAGES = {
  EXPO_GO: 'Google Sign-In không chạy trong Expo Go. Hãy cài development build GreenSteps trên Android hoặc iPhone.',
  WEB_UNSUPPORTED: 'Đăng nhập Google native chỉ hỗ trợ bản cài GreenSteps dành cho Android hoặc iOS. Trên web, hãy dùng tài khoản email.',
  ANDROID_CONFIG_REQUIRED: 'Android chưa có OAuth Client ID hợp lệ. Cần tạo Android OAuth client đúng package com.greenlife.coursework và SHA-1 của bản build, rồi thêm EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID.',
  CONFIGURATION: 'Đăng nhập Google chưa được cấu hình đầy đủ. Hãy kiểm tra OAuth Client ID, package hoặc bundle ID của bản cài.',
  NATIVE_MODULE_MISSING: 'Bản cài này chưa tích hợp Google Sign-In native. Hãy tạo và cài development build mới của GreenSteps.',
  CANCELLED: 'Đã hủy đăng nhập Google.',
  IN_PROGRESS: 'Đăng nhập Google đang được xử lý. Vui lòng đợi một chút.',
  NATIVE_FAILED: 'Chưa đăng nhập được với Google. Vui lòng thử lại.',
  TOKEN_MISSING: 'Google chưa trả về thông tin xác thực. Vui lòng đăng nhập lại.',
  NETWORK: 'Chưa kết nối được máy chủ xác thực GreenSteps. Kiểm tra kết nối rồi thử lại.',
  TIMEOUT: 'Máy chủ xác thực phản hồi chậm. Vui lòng thử lại.',
  SERVER_NOT_CONFIGURED: 'Máy chủ GreenSteps chưa sẵn sàng cho đăng nhập Google.',
  VERIFICATION_FAILED: 'Chưa xác minh được tài khoản Google. Vui lòng đăng nhập lại.',
  EMAIL_UNVERIFIED: 'Google chưa xác minh địa chỉ email của tài khoản này.',
  RATE_LIMITED: 'Bạn đã thử nhiều lần. Chờ một chút rồi đăng nhập lại.',
};
export class GoogleSignInError extends Error {
  constructor(code) {
    const known = MESSAGES[code] ? code : 'VERIFICATION_FAILED';
    super(MESSAGES[known]); this.name = 'GoogleSignInError'; this.code = known;
  }
}
export function googleRuntime() {
  return {
    platform: Platform.OS, executionEnvironment: Constants.executionEnvironment, appOwnership: Constants.appOwnership,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || googleConfig.iosClientId,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || googleConfig.webClientId,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || googleConfig.androidClientId || '',
    bundleIdentifier: Constants.expoConfig?.ios?.bundleIdentifier,
    expectedBundleIdentifier: googleConfig.iosBundleIdentifier,
    androidPackage: Constants.expoConfig?.android?.package,
    expectedAndroidPackage: googleConfig.androidPackageName || 'com.greenlife.coursework',
  };
}
export function googleSignInAvailability(runtime = googleRuntime()) {
  let code = null;
  if (runtime.platform === 'web') code = 'WEB_UNSUPPORTED';
  else if (runtime.executionEnvironment === 'storeClient' || runtime.appOwnership === 'expo') code = 'EXPO_GO';
  else if (runtime.platform !== 'ios' && runtime.platform !== 'android') code = 'WEB_UNSUPPORTED';
  else {
    const clientId = /^\d+-[A-Za-z0-9-]+\.apps\.googleusercontent\.com$/;
    if (!clientId.test(runtime.iosClientId || '') || !clientId.test(runtime.webClientId || '')
        || runtime.iosClientId.split('-')[0] !== runtime.webClientId.split('-')[0]) code = 'CONFIGURATION';
    else if (runtime.platform === 'ios' && runtime.bundleIdentifier && runtime.expectedBundleIdentifier
      && runtime.bundleIdentifier !== runtime.expectedBundleIdentifier) code = 'CONFIGURATION';
    else if (runtime.platform === 'android' &&
      (!clientId.test(runtime.androidClientId || '')
      || runtime.androidClientId.split('-')[0] !== runtime.webClientId.split('-')[0]
      || (runtime.androidPackage && runtime.expectedAndroidPackage && runtime.androidPackage !== runtime.expectedAndroidPackage))) code = 'ANDROID_CONFIG_REQUIRED';
  }
  return { available: !code, code, message: code ? MESSAGES[code] : 'Đăng nhập bằng Google để kết nối tài khoản GreenSteps và trò chuyện.' };
}
export function googleGatewayUrl() {
  try {
    return resolveGatewayUrl({
      configuredUrl: process.env.EXPO_PUBLIC_API_URL, apiPort: process.env.EXPO_PUBLIC_API_PORT, platform: Platform.OS,
      hostUri: Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoClient?.hostUri,
      debuggerHost: Constants.manifest?.debuggerHost,
      webHostname: typeof window !== 'undefined' ? window.location?.hostname : undefined,
      webOrigin: typeof window !== 'undefined' ? window.location?.origin : undefined,
      webProtocol: typeof window !== 'undefined' ? window.location?.protocol : undefined,
    });
  } catch { throw new GoogleSignInError('CONFIGURATION'); }
}
const checkCancelled = signal => { if (signal?.aborted) throw new GoogleSignInError('CANCELLED'); };

export async function verifyGoogleIdToken(idToken, { baseUrl = googleGatewayUrl(), fetchImpl = globalThis.fetch, signal, timeoutMs = 15000 } = {}) {
  if (typeof idToken !== 'string' || idToken.length > 20000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken)) throw new GoogleSignInError('TOKEN_MISSING');
  checkCancelled(signal);
  let base;
  try { base = resolveGatewayUrl({ configuredUrl: baseUrl }); } catch { throw new GoogleSignInError('CONFIGURATION'); }
  const controller = new AbortController(); let timedOut = false;
  let rejectStopped;
  const stopped = new Promise((_, reject) => { rejectStopped = reject; });
  const cancel = () => { controller.abort(); rejectStopped(new GoogleSignInError('CANCELLED')); };
  signal?.addEventListener('abort', cancel, { once: true });
  // The deadline covers fetch AND response.json. Some native/network adapters
  // do not settle on abort; racing still releases the login UI in that case.
  const timer = setTimeout(() => { timedOut = true; controller.abort(); rejectStopped(new GoogleSignInError('TIMEOUT')); }, timeoutMs);
  try {
    const request = (async () => {
      const response = await fetchImpl(`${base}/api/auth/google`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ idToken }), signal: controller.signal, credentials: 'omit', redirect: 'error',
      });
      checkCancelled(signal);
      let data;
      try { data = await response.json(); } catch { throw new GoogleSignInError('VERIFICATION_FAILED'); }
      checkCancelled(signal);
      if (!response.ok) {
        const serverCode = String(data?.error?.code || '');
        const code = response.status === 429 ? 'RATE_LIMITED'
          : /NOT_CONFIGURED|CONFIGURATION|CONFIG_MISSING|CONFIG_REQUIRED/.test(serverCode) ? 'SERVER_NOT_CONFIGURED'
          : /EMAIL.*UNVERIFIED|UNVERIFIED.*EMAIL/.test(serverCode) ? 'EMAIL_UNVERIFIED'
          : serverCode === 'GOOGLE_TIMEOUT' ? 'TIMEOUT' : serverCode === 'GOOGLE_CANCELLED' ? 'CANCELLED'
          : serverCode === 'GOOGLE_UNAVAILABLE' ? 'NETWORK' : 'VERIFICATION_FAILED';
        throw new GoogleSignInError(code);
      }
      try {
        const identity = normalizeGoogleIdentity(data?.user);
        if (!data?.social) return identity;
        // The server creates this session only after it has verified the ID
        // token. It is kept separate from Google's identity and SDK tokens.
        const social = normalizeSocialAuth(data.social, { baseUrl: base });
        if (social.account.provider !== 'google' || social.account.email !== identity.email.toLowerCase()) throw new Error('identity mismatch');
        return { ...identity, social };
      }
      catch { throw new GoogleSignInError('VERIFICATION_FAILED'); }
    })();
    return await Promise.race([request, stopped]);
  } catch (error) {
    checkCancelled(signal);
    if (timedOut) throw new GoogleSignInError('TIMEOUT');
    if (error instanceof GoogleSignInError) throw error;
    throw new GoogleSignInError('NETWORK');
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
}

// Never statically import the native SDK: its module initialization requires
// native bindings that do not exist in Expo Go. The guard runs before loading it.
const loadNativeSDK = () => import('@react-native-google-signin/google-signin');
let nativeCleanup = Promise.resolve();
export async function signInWithGoogle({ runtime = googleRuntime(), loadSDK = loadNativeSDK, fetchImpl, baseUrl, signal, timeoutMs } = {}) {
  const availability = googleSignInAvailability(runtime);
  if (!availability.available) throw new GoogleSignInError(availability.code);
  checkCancelled(signal);
  // Resolve the verifier before presenting Google's sheet, so a missing API
  // address cannot leave a user completing a sign-in that cannot be verified.
  let verifierBase;
  try { verifierBase = resolveGatewayUrl({ configuredUrl: baseUrl ?? googleGatewayUrl() }); }
  catch { throw new GoogleSignInError('CONFIGURATION'); }
  await nativeCleanup;
  checkCancelled(signal);
  let sdk;
  try { sdk = await loadSDK(); } catch { throw new GoogleSignInError('NATIVE_MODULE_MISSING'); }
  checkCancelled(signal);
  if (!sdk.GoogleSignin?.configure || !sdk.GoogleSignin?.signIn) throw new GoogleSignInError('NATIVE_MODULE_MISSING');
  try {
    sdk.GoogleSignin.configure({ ...(runtime.platform === 'ios' ? { iosClientId: runtime.iosClientId } : {}), webClientId: runtime.webClientId, offlineAccess: false });
    const result = await sdk.GoogleSignin.signIn();
    checkCancelled(signal);
    if (result?.type === 'cancelled') throw new GoogleSignInError('CANCELLED');
    if (result?.type !== 'success' || !result.data?.idToken) throw new GoogleSignInError('TOKEN_MISSING');
    // Ignore the SDK's raw user object. Only the verifier's allowlisted identity
    // reaches the account store. No SDK token is copied into the account store.
    return await verifyGoogleIdToken(result.data.idToken, { baseUrl: verifierBase, fetchImpl, signal, timeoutMs });
  } catch (error) {
    if (error instanceof GoogleSignInError) throw error;
    if (error?.code !== undefined && error.code === sdk.statusCodes?.SIGN_IN_CANCELLED) throw new GoogleSignInError('CANCELLED');
    if (error?.code !== undefined && error.code === sdk.statusCodes?.IN_PROGRESS) throw new GoogleSignInError('IN_PROGRESS');
    throw new GoogleSignInError('NATIVE_FAILED');
  }
}
export function signOutGoogle({ runtime = googleRuntime(), loadSDK = loadNativeSDK, isCurrent = () => true } = {}) {
  if (!['ios', 'android'].includes(runtime.platform) || runtime.executionEnvironment === 'storeClient' || runtime.appOwnership === 'expo') return Promise.resolve();
  // Schedule before returning. A subsequent Google sign-in waits for cleanup,
  // and an obsolete logout never calls native signOut for a newer app session.
  nativeCleanup = nativeCleanup.then(async () => {
    try {
      if (!isCurrent()) return;
      const sdk = await loadSDK();
      if (!isCurrent()) return;
      await sdk.GoogleSignin?.signOut?.();
    } catch {}
  });
  return nativeCleanup;
}
