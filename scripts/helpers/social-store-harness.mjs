import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import babel from '@babel/core';
import * as state from '../../src/data/state.js';
import * as progress from '../../src/services/progress.js';
import * as social from '../../src/services/social.js';
import { createSocialSessionVault } from '../../src/services/socialSession.js';
import { GIFTS } from '../../src/data/content.js';

let authSource = await readFile(new URL('../../src/services/auth.js', import.meta.url), 'utf8');
authSource = authSource.replace("import * as Crypto from 'expo-crypto';", 'const Crypto = globalThis.__socialStoreCrypto;');
for (const module of ['@noble/hashes/pbkdf2.js', '@noble/hashes/sha2.js', '@noble/hashes/utils.js']) authSource = authSource.replace(`'${module}'`, JSON.stringify(import.meta.resolve(module)));
globalThis.__socialStoreCrypto = { getRandomBytesAsync: async n => webcrypto.getRandomValues(new Uint8Array(n)) };
export const auth = await import(`data:text/javascript;base64,${Buffer.from(authSource).toString('base64')}`);
export { state, social };
export const clone = value => JSON.parse(JSON.stringify(value));
export const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const compile = source => babel.transformSync(source, { filename: 'store.jsx', configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
const storeCode = compile(await readFile(new URL('../../src/nav.jsx', import.meta.url), 'utf8'));
const hookCode = compile(await readFile(new URL('../../src/services/useSocialConnection.js', import.meta.url), 'utf8'));

// Real StoreProvider, connection hook, password derivation, HTTP client and
// SQLite service. Only rendering/platform storage/transport are adapters.
export function harness({ server, saved = state.migrateEnvelope(null), baseUrl = 'http://localhost:3001', saveHook, requestHook, signIn, vaultWriteHook } = {}) {
  const slots = [], effects = [], secrets = new Map(), calls = [];
  let cursor = 0, dirty = false, disk = clone(saved), latest, active = true;
  const react = {
    createContext: () => ({ Provider: () => null }),
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; dirty = true; }]; },
    useRef(value) { const i = cursor++; if (!(i in slots)) slots[i] = { current: value }; return slots[i]; },
    useCallback(callback, deps) { const i = cursor++, previous = slots[i]; if (!previous || !deps || deps.some((v, j) => v !== previous.deps?.[j])) slots[i] = { deps, value: callback }; return slots[i].value; },
    useMemo(callback, deps) { const i = cursor++, previous = slots[i]; if (!previous || !deps || deps.some((v, j) => v !== previous.deps?.[j])) slots[i] = { deps, value: callback() }; return slots[i].value; },
    useContext: () => null,
    useEffect(callback, deps) { const i = cursor++, previous = slots[i]; if (!previous || !deps || deps.some((v, j) => v !== previous.deps?.[j])) { slots[i] = { deps }; effects.push(() => { previous?.cleanup?.(); slots[i].cleanup = callback(); }); } },
  };
  const fetchImpl = async (url, options) => {
    const parsed = new URL(url), body = options.body === undefined ? undefined : JSON.parse(options.body);
    const call = { action: parsed.pathname.split('/').at(-1), url, body, options }; calls.push(call);
    await requestHook?.(call);
    try {
      const value = await server.handle({ method: options.method, pathname: parsed.pathname, query: parsed.searchParams, body, authorization: options.headers.Authorization, signal: options.signal });
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(value) };
    } catch (error) {
      return { ok: false, status: error.status || 500, headers: { get: () => null }, text: async () => JSON.stringify({ error: { code: error.code || 'UNAVAILABLE' } }) };
    }
  };
  const vault = createSocialSessionVault({ randomId: async () => Buffer.from(webcrypto.getRandomValues(new Uint8Array(16))).toString('hex'), read: async key => secrets.get(key), write: async (key, value) => { await vaultWriteHook?.(key, value); secrets.set(key, value); }, remove: async key => secrets.delete(key) });
  const runtime = {
    socialGatewayUrl: () => baseUrl,
    socialSessionVault: vault,
    socialAuthRequest: async (action, input, options = {}) => {
      const base = options.baseUrl || baseUrl;
      const data = await social.socialRequest(`/api/social/${action}`, { ...options, baseUrl: base, method: 'POST', payload: input, fetchImpl });
      return ['register', 'login', 'password', 'recover'].includes(action) ? social.normalizeSocialAuth(data, { baseUrl: base, requireSession: action !== 'recover' }) : data;
    },
    prepareSocialMedia: async () => { throw new Error('media adapter is tested separately'); },
    socialMediaUri: async () => { throw new Error('media adapter is tested separately'); },
  };
  const common = { react: { __esModule: true, default: react, ...react }, 'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } }, './social.js': { ...social, createSocialClient: options => social.createSocialClient({ ...options, fetchImpl }) }, './socialRuntime.js': runtime };
  const load = (code, dependencies) => { const exports = {}; vm.runInNewContext(code, { exports, require: id => { if (!(id in dependencies)) throw new Error('Unexpected dependency ' + id); return dependencies[id]; }, console, Date, Promise, setInterval: () => 1, clearInterval: () => {} }, { filename: 'social-store-test.js' }); return exports; };
  const hook = load(hookCode, common);
  const exports = load(storeCode, { ...common, 'react-native': { Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) }, BackHandler: { addEventListener: () => ({ remove() {} }) } }, './database': { loadAppState: async () => clone(disk), saveAppState: async next => { await saveHook?.(next); disk = clone(next); } }, './data/state': state, './data/content': { GIFTS }, './services/catalog': { getCatalogGift: id => Object.values(GIFTS).flat().find(gift=>gift.id===id) }, './services/progress': progress, './services/auth': auth, './services/googleSignIn': { signInWithGoogle: signIn || (async () => { throw new Error('Google not configured in test'); }), signOutGoogle: async () => {} }, './services/social': social, './services/socialRuntime': runtime, './services/useSocialConnection': hook });
  const render = () => { if (!active) return latest; cursor = 0; dirty = false; const tree = exports.StoreProvider({ children: null }); if (tree?.props?.value) latest = tree.props.value; for (const effect of effects.splice(0)) effect(); return latest; };
  const flush = async () => { for (let i = 0; i < 30; i++) { render(); await new Promise(resolve => setImmediate(resolve)); if (!dirty && !effects.length) return latest; } throw new Error('Store did not settle'); };
  const until = async predicate => { for (let i = 0; i < 100; i++) { await flush(); if (predicate(latest)) return latest; await new Promise(resolve => setTimeout(resolve, 2)); } throw new Error('Expected store state not reached: ' + latest?.social?.status); };
  return { flush, until, get store() { return latest; }, get disk() { return disk; }, calls, secrets, vault, unmount() { active = false; for (const slot of slots) slot?.cleanup?.(); } };
}
