import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Platform, Text, TouchableOpacity, View } from 'react-native';
import { loadAppState, saveAppState } from './database';
import { createProfile, mergeProfile, migrateEnvelope } from './data/state';
import { GIFTS } from './data/content';
import { getCatalogGift } from './services/catalog';
import { checkIn, claimReward, redeem, saveScan } from './services/progress';
import { syncServerAccount, serverAccountId, verifyPassword, recoverAccount, changeAccountPassword, setAccountPasscode, setVerifiedServerPasscode, verifyPasscode, publicAccount, normalizeEmail, validEmail, accountProvider, googleAccountId, createGoogleAccount } from './services/auth';
import { signInWithGoogle, signOutGoogle } from './services/googleSignIn';
import { isSocialOfflineError, normalizeSocialAuth, publicSocialAvatar, SocialClientError } from './services/social';
import { socialAuthRequest, socialGatewayUrl, socialSessionVault, prepareSocialMedia } from './services/socialRuntime';
import { useSocialConnection } from './services/useSocialConnection';

const NavContext = createContext(null);
export const useNav = () => useContext(NavContext);
let routeId = 0;
const entry = (name, params = {}) => ({ name, params, id: ++routeId });
export function NavProvider({ initial = 'splash', children }) {
  const [stack, setStack] = useState(() => [entry(initial)]);
  const go = useCallback((name, params = {}) => setStack(s => {
    const last = s[s.length - 1];
    if (last.name === name && JSON.stringify(last.params) === JSON.stringify(params)) return s;
    return [...s, entry(name, params)];
  }), []);
  const replace = useCallback((name, params = {}) => setStack(s => [...s.slice(0, -1), entry(name, params)]), []);
  const reset = useCallback((name, params = {}) => setStack(['home', 'login', 'register', 'onboarding', 'splash'].includes(name) ? [entry(name, params)] : [entry('home'), entry(name, params)]), []);
  const back = useCallback(() => setStack(s => s.length > 1 ? s.slice(0, -1) : s), []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) { back(); return true; }
      return false;
    }); return () => sub.remove();
  }, [stack.length, back]);
  const value = useMemo(() => ({ route: stack[stack.length - 1], go, back, replace, reset, depth: stack.length }), [stack, go, back, replace, reset]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}
const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);
export const DEFAULT_STATE = createProfile(null, true);

export function StoreProvider({ children }) {
  const [envelope, setEnvelope] = useState(() => migrateEnvelope(null));
  const ref = useRef(envelope);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [readError, setReadError] = useState('');
  const [sessionKind, setSessionKind] = useState(null);
  const session = useRef(null);
  const epoch = useRef(0);
  const [locked, setLocked] = useState(false);
  const writes = useRef(Promise.resolve());
  const authBusy = useRef(false);
  const attempts = useRef({});
  const mounted = useRef(true);

  const persist = useCallback((next, { assertCurrent, onCommitted } = {}) => {
    const snapshot = value => ({ ...value, activeAccountId: value.rememberSession ? value.activeAccountId : null });
    const task = writes.current.catch(() => {}).then(async () => {
      assertCurrent?.();
      await saveAppState(snapshot(next));
      if (assertCurrent) {
        try { assertCurrent(); }
        catch (error) {
          // A cancelled sign-in must not survive a restart. Restore the latest
          // published envelope inside this same queue task; later queued writes
          // still run after the restoration and therefore cannot be overwritten.
          try { await saveAppState(snapshot(ref.current)); }
          catch {
            const restoreError = new Error('Phiên đăng nhập đã dừng nhưng chưa hoàn tất khôi phục dữ liệu lưu. Giữ ứng dụng mở và thử lưu lại.');
            restoreError.code = 'STORAGE_RESTORE_FAILED'; throw restoreError;
          }
          throw error;
        }
      }
      onCommitted?.();
    });
    writes.current = task;
    task.then(() => { if (mounted.current) setStorageError(''); }).catch(error => { if (mounted.current && error.code !== 'CANCELLED') setStorageError('Chưa lưu được thay đổi. Giữ ứng dụng mở và thử lưu lại.'); });
    return task;
  }, []);
  const commit = useCallback(next => { ref.current = next; setEnvelope(next); return persist(next); }, [persist]);
  // Credentials are published only once the durable write succeeds. A failed
  // registration/recovery must not install an undisclosed recovery secret.
  const commitAuth = useCallback(async (next, assertCurrent, onCommitted) => {
    await persist(next, { assertCurrent, onCommitted: () => {
      ref.current = next; setEnvelope(next); onCommitted?.();
    } });
  }, [persist]);
  const hydrate = useCallback(async () => {
    setReadError('');
    try {
      const next = migrateEnvelope(await loadAppState());
      for (const [id, profile] of Object.entries(next.profiles)) next.profiles[id] = mergeProfile(profile, next.accounts[id]);
      next.guest = mergeProfile(next.guest, null, true);
      const signed = next.rememberSession && next.accounts[next.activeAccountId];
      if (!signed) next.activeAccountId = null;
      ref.current = next; setEnvelope(next);
      session.current = signed ? 'account' : null; setSessionKind(session.current);
      setLocked(!!signed?.passcode); setReady(true);
    } catch { setReadError('Không đọc được dữ liệu đã lưu. Dữ liệu chưa bị ghi đè; hãy thử mở lại.'); }
  }, []);
  useEffect(() => { mounted.current = true; hydrate(); return () => { mounted.current = false; }; }, [hydrate]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        const account = ref.current.accounts[ref.current.activeAccountId];
        if (session.current === 'account' && account?.passcode) setLocked(true);
      }
    }); return () => sub.remove();
  }, []);
  const currentProfile = useCallback(() => {
    const env = ref.current;
    return session.current === 'account' ? env.profiles[env.activeAccountId] ?? createProfile(env.accounts[env.activeAccountId]) : env.guest;
  }, []);
  const applyProfile = useCallback(fn => {
    const env = ref.current;
    const nextProfile = fn(currentProfile());
    const next = session.current === 'account'
      ? { ...env, profiles: { ...env.profiles, [env.activeAccountId]: nextProfile } }
      : { ...env, guest: nextProfile };
    return commit(next);
  }, [commit, currentProfile]);
  const update = useCallback(fn => applyProfile(s => ({ ...s, ...fn(s) })).then(() => ({ok:true}), () => ({ok:false,message:'Chưa lưu được thay đổi vào thiết bị. Hãy thử lưu lại.'})), [applyProfile]);
  const transaction = useCallback(async fn => {
    const result = fn(currentProfile());
    if (!result.ok) return { ...result, state: undefined, message: result.reason };
    try { await applyProfile(() => result.state); return { ...result, state: undefined }; }
    catch { return { ...result, state: undefined, persisted: false, message: 'Đã cập nhật trong phiên này, nhưng chưa lưu được vào thiết bị.' }; }
  }, [applyProfile, currentProfile]);
  const claimPoints = useCallback(input => transaction(s => claimReward(s, input)), [transaction]);
  const recordScan = useCallback(scan => transaction(s => {
    const result = saveScan(s, scan);
    if (result.ok && s.settings.notif) {
      const now = new Date();
      result.state.notifications = [{ id: `scan-${scan.id}`, sec: `Ngày ${now.toLocaleDateString('vi-VN')}`, ic: 'ic_recycle', text: `Đã lưu lượt phân loại ${scan.label}.`, link: '+5 điểm xanh · Xem lịch sử', to: 'history', params: {}, time: now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) }, ...s.notifications];
    }
    return result;
  }), [transaction]);
  const checkin = useCallback(() => transaction(s => checkIn(s)), [transaction]);
  const redeemGift = useCallback(({ giftId, requestId }) => transaction(s => redeem(s, getCatalogGift(giftId), requestId)), [transaction]);
  const addPoints = useCallback((n, label) => {
    if (n > 0) return claimPoints({ id: `legacy-${Date.now()}-${Math.random()}`, points: n, label });
    return Promise.resolve({ ok: false, reason: 'Hãy đổi quà qua màn hình Phần thưởng.' });
  }, [claimPoints]);
  const toggleFavorite = useCallback(id => update(s => ({ favorites: s.favorites.includes(id) ? s.favorites.filter(x => x !== id) : [...s.favorites, id] })), [update]);
  const withAuth = useCallback(async callback => {
    if (authBusy.current) return { ok: false, message: 'Đang xử lý, vui lòng đợi một chút.' };
    authBusy.current = true;
    try { return await callback(); }
    catch (error) { return { ok: false, code: error.code, cancelled: error.code === 'CANCELLED', message: error.message || 'Không hoàn tất được yêu cầu. Hãy thử lại.' }; }
    finally { authBusy.current = false; }
  }, []);
  const authGuard = input => {
    const requestedEpoch = epoch.current;
    return () => { if (!mounted.current || requestedEpoch !== epoch.current || input?.signal?.aborted) throw new SocialClientError('CANCELLED'); };
  };
  const revokeSocial = async server => {
    if (!server?.session) return;
    const token = await socialSessionVault.load(server.session);
    await socialSessionVault.clear(server.session);
    if (token) await socialAuthRequest('logout', {}, { baseUrl: token.baseUrl, token: token.token, timeoutMs: 3000 }).catch(() => {});
  };
  const discardSocial = remote => remote?.session ? socialAuthRequest('logout', {}, { baseUrl: remote.session.baseUrl, token: remote.session.token, timeoutMs: 3000 }).catch(() => {}) : Promise.resolve();
  const checkRemote = (remote, assertCurrent) => { try { assertCurrent(); } catch (error) { void discardSocial(remote); throw error; } };
  const bindSocial = async (account, remote, assertCurrent) => {
    let binding;
    try {
      binding = await socialSessionVault.save(remote); assertCurrent();
      return { ...account, server: { baseUrl: remote.session.baseUrl, account: remote.account, session: binding } };
    } catch (error) { if (binding) await socialSessionVault.clear(binding); void discardSocial(remote); throw error; }
  };
  const localForGateway = email => {
    let baseUrl; try { baseUrl = socialGatewayUrl(); } catch {}
    const matches = Object.values(ref.current.accounts).filter(a => accountProvider(a) === 'local' && a.email === normalizeEmail(email));
    return matches.find(a => a.server?.baseUrl === baseUrl) || matches.find(a => !a.server);
  };
  const registerAccount = useCallback(input => withAuth(async () => {
    if (localForGateway(input.email)) throw new Error('Email này đã có tài khoản bằng mật khẩu trên thiết bị. Hãy đăng nhập.');
    const assertCurrent = authGuard(input);
    // The server already hashes passwords and issues a one-time recovery code.
    // Do not perform two 210,000-round JavaScript PBKDF2 operations on the
    // phone before making the request: they can freeze slower Android devices.
    const remote = await socialAuthRequest('register', {
      name: String(input.name || '').trim(), email: normalizeEmail(input.email), password: input.password,
    }, { signal: input.signal, timeoutMs: 12000 });
    checkRemote(remote, assertCurrent);
    if (!remote.recoveryCode) {
      void discardSocial(remote);
      throw new SocialClientError('BAD_RESPONSE');
    }
    // This is a signed-out registration record. A local password verifier is
    // created at first successful login, not during registration. Keeping the
    // recovery code server-side prevents duplicating a device-only secret.
    const account = {
      id: serverAccountId(remote.session.baseUrl, remote.account.id),
      provider: 'local', name: remote.account.name, email: remote.account.email,
      password: null, recovery: null, createdAt: new Date().toISOString(),
      loginHistory: [], server: { baseUrl: remote.session.baseUrl, account: remote.account },
    };
    const env = ref.current;
    let notice = '';
    try { await commitAuth({ ...env, accounts: { ...env.accounts, [account.id]: account }, profiles: { ...env.profiles, [account.id]: createProfile(account) } }, assertCurrent); }
    catch (error) { assertCurrent(); notice = 'Tài khoản đã được tạo trên máy chủ. Chưa lưu được hồ sơ trên thiết bị; hãy lưu mã khôi phục rồi đăng nhập lại.'; }
    finally { void discardSocial(remote); }
    return { ok: true, account: publicAccount(account), recoveryCode: remote.recoveryCode, notice };
  }), [withAuth, commitAuth]);
  const loginAccount = useCallback(input => withAuth(async () => {
    const assertCurrent = authGuard(input);
    const email = normalizeEmail(input.email);
    const rate = attempts.current[email];
    if (rate?.until > Date.now()) throw new Error('Bạn nhập sai nhiều lần. Vui lòng thử lại sau một phút.');
    const local = localForGateway(email);
    const legacy = local && !local.server;
    let localProof = false, remote, offline = false;
    if (legacy) { localProof = await verifyPassword(local, input.password); assertCurrent(); }
    try {
      try { remote = await socialAuthRequest('login', { email, password: input.password }, { signal: input.signal, timeoutMs: 12000 }); }
      catch (error) {
        if (legacy && localProof && error.code === 'INVALID_CREDENTIALS') {
          remote = await socialAuthRequest('register', { name: ref.current.profiles[local.id]?.user?.name || local.name, email, password: input.password, recoveryVerifier: local.recovery }, { signal: input.signal, timeoutMs: 12000 });
        } else throw error;
      }
    } catch (error) {
      assertCurrent();
      if (legacy && localProof && isSocialOfflineError(error)) offline = true;
      else {
        if (error.code === 'INVALID_CREDENTIALS') { const count = (rate?.count ?? 0) + 1; attempts.current[email] = { count, until: count >= 5 ? Date.now() + 60000 : 0 }; }
        throw error;
      }
    }
    let committed = false;
    try {
    checkRemote(remote, assertCurrent);
    let existing = offline ? local : Object.values(ref.current.accounts).find(a => accountProvider(a) === 'local' && a.server?.baseUrl === remote.session.baseUrl && a.server?.account?.id === remote.account.id);
    if (!existing && legacy && localProof) existing = local;
    let account = offline ? local : await syncServerAccount(remote.account, input.password, existing, { baseUrl: remote.session.baseUrl });
    checkRemote(remote, assertCurrent);
    if (remote) account = await bindSocial(account, remote, assertCurrent);
    delete attempts.current[email];
    const signed = { ...account, loginHistory: [{ at: new Date().toISOString(), platform: Platform.OS, provider: 'local' }, ...(account.loginHistory ?? [])].slice(0, 50) };
    const env = ref.current;
    const previous = env.profiles[account.id];
    const profile = previous || { ...createProfile(account), user: { ...createProfile(account).user, avatar: remote?.account.avatar || 'av_nonla_big' } };
    try {
      await commitAuth({ ...env, accounts: { ...env.accounts, [account.id]: signed }, profiles: { ...env.profiles, [account.id]: profile }, activeAccountId: account.id, rememberSession: !!input.remember, hasOnboarded: true }, assertCurrent, () => {
        epoch.current++; session.current = 'account'; setSessionKind('account'); setLocked(false);
      });
    } catch (error) { if (remote) await revokeSocial(account.server); throw error; }
    committed = true;
    if (remote && existing?.server?.session) void revokeSocial(existing.server);
    return { ok: true, account: publicAccount(signed), offline };
    } finally { if (remote && !committed) void discardSocial(remote); }
  }), [withAuth, commitAuth]);
  const loginGoogle = useCallback((input = {}) => withAuth(async () => {
    const requestedEpoch = epoch.current;
    const assertCurrent = () => {
      if (!mounted.current || epoch.current !== requestedEpoch || input.signal?.aborted) {
        const error = new Error('Đã dừng đăng nhập Google vì phiên làm việc đã thay đổi.'); error.code = 'CANCELLED'; throw error;
      }
    };
    const identity = await signInWithGoogle({ signal: input.signal });
    let committed = false;
    try {
    checkRemote(identity.social, assertCurrent);
    const env = ref.current;
    const id = googleAccountId(identity.sub);
    let account = createGoogleAccount(identity, env.accounts[id], { platform: Platform.OS });
    if (identity.social) account = await bindSocial(account, normalizeSocialAuth(identity.social, { baseUrl: identity.social.session.baseUrl || socialGatewayUrl() }), assertCurrent);
    const previous = env.profiles[id];
    const profile = previous || createProfile(account);
    // Provider identity and verified email can change at Google; user-edited
    // name/avatar and all private GreenSteps history remain on their own profile.
    const nextProfile = { ...profile, user: { ...profile.user, id, email: account.email,
      ...(previous ? {} : { name: account.name, avatar: identity.picture || profile.user.avatar, birth: '', country: '' }) } };
    try { await commitAuth({ ...env, accounts: { ...env.accounts, [id]: account }, profiles: { ...env.profiles, [id]: nextProfile }, activeAccountId: id, rememberSession: input.remember !== false, hasOnboarded: true }, assertCurrent, () => {
        epoch.current++; session.current = 'account'; setSessionKind('account'); setLocked(false);
      });
    } catch (error) { if (account.server) await revokeSocial(account.server); throw error; }
    committed = true;
    if (identity.social && env.accounts[id]?.server?.session) void revokeSocial(env.accounts[id].server);
    return { ok: true, account: publicAccount(account) };
    } finally { if (identity.social && !committed) void discardSocial(identity.social); }
  }), [withAuth, commitAuth]);
  const enterDemo = useCallback(async () => {
    epoch.current++; session.current = 'demo'; setSessionKind('demo'); setLocked(false);
    await commit({ ...ref.current, activeAccountId: null, rememberSession: false, hasOnboarded: true }).catch(() => {});
    return { ok: true };
  }, [commit]);
  const logout = useCallback(async () => {
    const account = ref.current.accounts[ref.current.activeAccountId];
    const google = accountProvider(account) === 'google';
    epoch.current++; session.current = null; setSessionKind(null); setLocked(false);
    const logoutEpoch = epoch.current;
    const cleanup = google ? signOutGoogle({ isCurrent: () => epoch.current === logoutEpoch }) : Promise.resolve();
    const env = ref.current;
    const accounts = account?.server?.session ? { ...env.accounts, [account.id]: { ...account, server: { ...account.server, session: undefined } } } : env.accounts;
    await commit({ ...env, accounts, activeAccountId: null, rememberSession: false }).catch(() => {});
    await Promise.all([cleanup, revokeSocial(account?.server)]);
    return { ok: true };
  }, [commit]);
  const resetAccountPassword = useCallback(input => withAuth(async () => {
    const assertCurrent = authGuard(input);
    const account = localForGateway(input.email);
    let changed, recoveryCode, recoveredOnServer = false, notice = '';
    if (account && !account.server) ({ account: changed, recoveryCode } = await recoverAccount(account, input.recoveryCode, input.password));
    else {
      const remote = await socialAuthRequest('recover', { email: normalizeEmail(input.email), recoveryCode: input.recoveryCode, password: input.password }, { signal: input.signal });
      recoveredOnServer = true;
      assertCurrent();
      const baseUrl = socialGatewayUrl();
      const existing = account?.server?.baseUrl === baseUrl && account?.server?.account?.id === remote.account.id ? account : null;
      changed = { ...await syncServerAccount(remote.account, input.password, existing, { baseUrl }), passcode: null, server: { baseUrl, account: remote.account } };
      recoveryCode = remote.recoveryCode;
    }
    assertCurrent();
    try { await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [changed.id]: changed } }, assertCurrent); }
    catch (error) { assertCurrent(); if (!recoveredOnServer) throw error; notice = 'Mật khẩu đã đổi trên máy chủ. Chưa lưu được trên thiết bị; lưu mã khôi phục mới rồi đăng nhập lại.'; }
    if (account?.server?.session) void revokeSocial(account.server);
    return { ok: true, recoveryCode, notice };
  }), [commitAuth, withAuth]);
  const changePassword = useCallback(input => withAuth(async () => {
    const assertCurrent = authGuard(input);
    const account = ref.current.accounts[ref.current.activeAccountId];
    let changed, remote, committed = false;
    try {
    if (account?.server) {
      const token = await socialSessionVault.load(account.server.session); if (!token || token.baseUrl !== socialGatewayUrl()) throw new SocialClientError('AUTH_REQUIRED');
      remote = await socialAuthRequest('password', { currentPassword: input.currentPassword, password: input.password }, { baseUrl: token.baseUrl, token: token.token, signal: input.signal });
      checkRemote(remote, assertCurrent); changed = await bindSocial(await syncServerAccount(remote.account, input.password, account), remote, assertCurrent);
    } else changed = await changeAccountPassword(account, input.currentPassword, input.password);
    try { await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [changed.id]: changed } }, assertCurrent); }
    catch (error) { if (changed?.server?.session && changed.server.session.key !== account?.server?.session?.key) await revokeSocial(changed.server); throw error; }
    committed = true;
    if (account?.server?.session) void revokeSocial(account.server);
    return { ok: true };
    } catch (error) {
      assertCurrent();
      if (remote) throw new Error('Mật khẩu đã đổi trên máy chủ nhưng chưa lưu được phiên mới. Hãy đăng xuất rồi đăng nhập bằng mật khẩu mới.');
      throw error;
    } finally { if (remote && !committed) void discardSocial(remote); }
  }), [commitAuth, withAuth]);
  const updateProfile = useCallback(input => withAuth(async () => {
    const assertCurrent = authGuard(input);
    const name = String(input.name ?? '').trim(); const email = normalizeEmail(input.email);
    if (!name || name.length > 60 || (!validEmail(email) && !(session.current === 'demo' && email === ''))) throw new Error('Kiểm tra lại tên và email của bạn.');
    const env = ref.current; const account = env.accounts[env.activeAccountId];
    if (account && email !== account.email) throw new Error('Email đăng nhập được giữ nguyên. Bạn có thể sửa tên, ảnh và thông tin khác.');
    const safe = { ...input, name, email }; delete safe.pass; delete safe.password; delete safe.id;
    const profile = { ...currentProfile(), user: { ...currentProfile().user, ...safe } };
    if (session.current === 'account') {
      let server = account.server;
      if (server?.session) {
        const token = await socialSessionVault.load(server.session);
        if (!token || token.baseUrl !== socialGatewayUrl()) throw new SocialClientError('AUTH_REQUIRED');
        let publicAvatar = publicSocialAvatar(safe.avatar);
        if(typeof safe.avatar==='string' && /^(file:|content:|blob:|data:)/i.test(safe.avatar)) {
          const prepared=await prepareSocialMedia({kind:'image',uri:safe.avatar});
          assertCurrent();
          const uploaded=await socialAuthRequest('media',prepared,{baseUrl:token.baseUrl,token:token.token,timeoutMs:45000});
          if(!/^media_[a-f0-9]{24}$/.test(uploaded?.media?.id||''))throw new SocialClientError('BAD_RESPONSE');
          publicAvatar='avatar_'+uploaded.media.id.slice(6);
          safe.avatar=publicAvatar;
        }
        const remote=await socialAuthRequest('profile',{name,avatar:publicAvatar},{baseUrl:token.baseUrl,token:token.token});
        assertCurrent();server={...server,account:remote.account};
      }
      await commitAuth({ ...env, accounts: { ...env.accounts, [account.id]: { ...account, name, ...(server ? { server } : {}) } }, profiles: { ...env.profiles, [account.id]: { ...profile, user: { ...profile.user, avatar: safe.avatar } } } }, assertCurrent);
    }
    else await commitAuth({ ...env, guest: profile });
    return { ok: true };
  }), [commitAuth, withAuth, currentProfile]);
  const setPasscode = useCallback(input => withAuth(async () => {
    const assertCurrent = authGuard(input);
    const account = ref.current.accounts[ref.current.activeAccountId];
    let changed;
    if (account?.server?.account?.id) {
      // Do not cache the server password verifier on-device. Recheck the
      // supplied password against the server only when changing the local PIN.
      const verified = await socialAuthRequest('login', {
        email: account.email, password: input.currentPassword,
      }, { baseUrl: account.server.baseUrl, signal: input.signal, timeoutMs: 12000 });
      try {
        checkRemote(verified, assertCurrent);
        if (verified.account?.id !== account.server.account.id) throw new SocialClientError('AUTH_REQUIRED');
        changed = await setVerifiedServerPasscode(account, input.passcode);
        assertCurrent();
      } finally {
        // The one-time verification session is never stored in the app.
        void discardSocial(verified);
      }
    } else {
      changed = await setAccountPasscode(account, input.currentPassword, input.passcode);
    }
    await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [changed.id]: changed } }, assertCurrent);
    return { ok: true };
  }), [commitAuth, withAuth]);
  const unlock = useCallback(passcode => withAuth(async () => {
    const rate = attempts.current.unlock;
    if (rate?.until > Date.now()) throw new Error('Vui lòng đợi một phút rồi thử lại.');
    if (!await verifyPasscode(ref.current.accounts[ref.current.activeAccountId], passcode)) {
      const count = (rate?.count ?? 0) + 1; attempts.current.unlock = { count, until: count >= 5 ? Date.now() + 60000 : 0 };
      throw new Error('Mật mã chưa đúng.');
    }
    delete attempts.current.unlock; setLocked(false); return { ok: true };
  }), [withAuth]);
  const finishOnboarding = useCallback(() => { commit({ ...ref.current, hasOnboarded: true }).catch(() => {}); }, [commit]);
  const profile = sessionKind === 'account' ? envelope.profiles[envelope.activeAccountId] ?? createProfile(envelope.accounts[envelope.activeAccountId]) : envelope.guest;
  const social = useSocialConnection({ ready, sessionKind, locked, account: sessionKind === 'account' ? envelope.accounts[envelope.activeAccountId] : null, epochRef: epoch });
  const binding = epoch.current;
  const scoped = fn => (...args) => binding === epoch.current && !authBusy.current
    ? fn(...args)
    : Promise.resolve({ok:false,reason:'Phiên đăng nhập đã thay đổi. Vui lòng mở lại màn hình.',message:'Phiên đăng nhập đã thay đổi.'});
  const value = { ...profile, account: sessionKind === 'account' ? publicAccount(envelope.accounts[envelope.activeAccountId]) : null, social, sessionKind, locked, hasOnboarded: envelope.hasOnboarded, storageError, update: scoped(update), claimPoints: scoped(claimPoints), recordScan: scoped(recordScan), checkin: scoped(checkin), redeemGift: scoped(redeemGift), addPoints: scoped(addPoints), toggleFavorite: scoped(toggleFavorite), registerAccount, loginAccount, loginGoogle, resetAccountPassword, enterDemo, logout, changePassword, updateProfile, setPasscode, unlock, finishOnboarding, retrySave: () => persist(ref.current).catch(() => {}), ready };
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, backgroundColor: '#f5faf3' }}>{readError ? <><Text style={{ textAlign: 'center', color: '#9b3030', marginBottom: 16 }}>{readError}</Text><TouchableOpacity onPress={hydrate}><Text style={{ color: '#2e7d32', fontWeight: '700' }}>Thử lại</Text></TouchableOpacity></> : <ActivityIndicator color="#58b05c" accessibilityLabel="Đang đọc dữ liệu" />}</View>;
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
