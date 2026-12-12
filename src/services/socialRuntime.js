import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { resolveGatewayUrl } from './gemini.js';
import { createSocialSessionVault } from './socialSession.js';
import { SocialClientError, normalizeSocialAccount, normalizeSocialAuth, socialRequest } from './social.js';

export function socialGatewayUrl() {
  try {
    return resolveGatewayUrl({
      configuredUrl: process.env.EXPO_PUBLIC_API_URL, apiPort: process.env.EXPO_PUBLIC_API_PORT, platform: Platform.OS,
      hostUri: Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoClient?.hostUri,
      debuggerHost: Constants.manifest?.debuggerHost,
      webHostname: typeof window !== 'undefined' ? window.location?.hostname : undefined,
      webOrigin: typeof window !== 'undefined' ? window.location?.origin : undefined,
      webProtocol: typeof window !== 'undefined' ? window.location?.protocol : undefined,
    });
  } catch { throw new SocialClientError('CONFIGURATION'); }
}

const secureOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const socialSessionVault = createSocialSessionVault({
  randomId: async () => Array.from(await Crypto.getRandomBytesAsync(16), byte => byte.toString(16).padStart(2, '0')).join(''),
  read: key => Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) : SecureStore.getItemAsync(key, secureOptions),
  write: (key, value) => {
    if (Platform.OS !== 'web') return SecureStore.setItemAsync(key, value, secureOptions);
    if (!globalThis.localStorage) throw new Error('storage unavailable');
    globalThis.localStorage.setItem(key, value);
  },
  remove: key => Platform.OS === 'web' ? globalThis.localStorage?.removeItem(key) : SecureStore.deleteItemAsync(key, secureOptions),
});

export async function socialAuthRequest(action, input, { baseUrl = socialGatewayUrl(), token, signal, timeoutMs = 20000 } = {}) {
  const data = await socialRequest(`/api/social/${action}`, { baseUrl, method: 'POST', token, signal, timeoutMs, payload: input });
  if (['register', 'login', 'password'].includes(action)) return normalizeSocialAuth(data, { baseUrl });
  if (action === 'recover') return normalizeSocialAuth(data, { baseUrl, requireSession: false });
  if (action === 'profile') return { account: normalizeSocialAccount(data.account) };
  return data;
}

const audioTypes = new Set(['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm']);
const inferAudioMime = uri => /\.wav(?:\?|$)/i.test(uri) ? 'audio/wav' : /\.ogg(?:\?|$)/i.test(uri) ? 'audio/ogg' : /\.webm(?:\?|$)/i.test(uri) ? 'audio/webm' : /\.aac(?:\?|$)/i.test(uri) ? 'audio/aac' : 'audio/mp4';
const throwIfCancelled = signal => { if (signal?.aborted) throw new SocialClientError('CANCELLED'); };

export async function prepareSocialMedia(input, { signal } = {}) {
  throwIfCancelled(signal);
  const clientId = input.clientId || `media-${Date.now()}-${Array.from(await Crypto.getRandomBytesAsync(8), v => v.toString(16).padStart(2, '0')).join('')}`;
  if (input.kind === 'image') {
    try {
      const { prepareScanImage } = await import('./scanImage.js');
      const image = await prepareScanImage({ uri: input.uri }, { signal });
      return { clientId, kind: 'image', mimeType: image.mimeType, data: image.data };
    } catch (error) { throwIfCancelled(signal); throw new SocialClientError(error.code === 'IMAGE_TOO_LARGE' ? 'MEDIA_TOO_LARGE' : 'INVALID_MEDIA'); }
  }
  if (input.kind !== 'audio' || typeof input.uri !== 'string' || !/^(?:file|content|blob|data):/i.test(input.uri)) throw new SocialClientError('INVALID_MEDIA');
  const duration = Number(input.duration);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 120) throw new SocialClientError('INVALID_MEDIA');
  let data, mimeType = input.mimeType || inferAudioMime(input.uri);
  try {
    if (/^data:/i.test(input.uri)) {
      // MediaRecorder/FileReader can produce e.g.
      // data:audio/webm;codecs=opus;base64,... . Parameters describe the codec;
      // the gateway expects the allowlisted container MIME and unchanged bytes.
      const comma = input.uri.indexOf(',');
      if (comma < 6 || comma > 1024) throw new SocialClientError('INVALID_MEDIA');
      const fields = input.uri.slice(5, comma).split(';');
      mimeType = fields.shift();
      if (fields.pop()?.trim().toLowerCase() !== 'base64' || fields.some(field => !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+=[^\r\n]+$/.test(field))) throw new SocialClientError('INVALID_MEDIA');
      data = input.uri.slice(comma + 1);
    } else if (Platform.OS === 'web') {
      const response = await fetch(input.uri, { signal }); const blob = await response.blob();
      if (blob.size > 6 * 1024 * 1024) throw new SocialClientError('MEDIA_TOO_LARGE');
      mimeType = blob.type || mimeType;
      const encoded = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('read')); reader.readAsDataURL(blob); });
      data = String(encoded).split(',')[1];
    } else {
      const fs = await import('expo-file-system/legacy');
      const info = await fs.getInfoAsync(input.uri); if (!info.exists || info.size > 6 * 1024 * 1024) throw new SocialClientError('MEDIA_TOO_LARGE');
      data = await fs.readAsStringAsync(input.uri, { encoding: fs.EncodingType.Base64 });
    }
    throwIfCancelled(signal);
    mimeType = String(mimeType).split(';')[0].trim().toLowerCase();
    if (typeof data === 'string' && data.length > 8 * 1024 * 1024) throw new SocialClientError('MEDIA_TOO_LARGE');
    if (!audioTypes.has(mimeType) || typeof data !== 'string' || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new SocialClientError('INVALID_MEDIA');
    return { clientId, kind: 'audio', mimeType, data, duration };
  } catch (error) { throwIfCancelled(signal); if (error instanceof SocialClientError) throw error; throw new SocialClientError('INVALID_MEDIA'); }
}

export async function socialMediaUri(value, { signal, cacheKey = 'session' } = {}) {
  throwIfCancelled(signal);
  const { media, data } = value || {};
  if (!media || !/^[A-Za-z0-9_.:-]{1,160}$/.test(media.id || '') || !['image', 'audio'].includes(media.kind) || typeof data !== 'string' || data.length > 8 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new SocialClientError('BAD_RESPONSE');
  if (media.kind === 'image') {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(media.mimeType)) throw new SocialClientError('BAD_RESPONSE');
    return `data:${media.mimeType};base64,${data}`;
  }
  if (!audioTypes.has(media.mimeType)) throw new SocialClientError('BAD_RESPONSE');
  if (Platform.OS === 'web') return `data:${media.mimeType};base64,${data}`;
  const fs = await import('expo-file-system/legacy');
  const dir = `${fs.cacheDirectory}greensteps-chat-${cacheKey.replace(/[^A-Za-z0-9_-]/g, '').slice(-64)}/`;
  const extension = media.mimeType.includes('wav') ? 'wav' : media.mimeType.includes('ogg') ? 'ogg' : media.mimeType.includes('webm') ? 'webm' : media.mimeType.includes('aac') ? 'aac' : 'm4a';
  const uri = `${dir}${media.id.replace(/[^A-Za-z0-9_-]/g, '')}.${extension}`;
  try { await fs.makeDirectoryAsync(dir, { intermediates: true }); await fs.writeAsStringAsync(uri, data, { encoding: fs.EncodingType.Base64 }); }
  catch { throw new SocialClientError('STORAGE'); }
  throwIfCancelled(signal); return uri;
}
