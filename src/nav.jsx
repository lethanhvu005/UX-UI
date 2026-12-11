import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Platform, Text, TouchableOpacity, View } from 'react-native';
import { loadAppState, saveAppState } from './database';
import { createProfile, mergeProfile, migrateEnvelope } from './data/state';
import { GIFTS } from './data/content';
import { checkIn, claimReward, redeem, saveScan } from './services/progress';
import { createAccount, verifyPassword, recoverAccount, changeAccountPassword, setAccountPasscode, verifyPasscode, publicAccount, normalizeEmail, validEmail, accountProvider, findLocalAccount, googleAccountId, createGoogleAccount } from './services/auth';
import { signInWithGoogle, signOutGoogle } from './services/googleSignIn';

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
  const redeemGift = useCallback(({ giftId, requestId }) => transaction(s => redeem(s, Object.values(GIFTS).flat().find(g => g.id === giftId), requestId)), [transaction]);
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
  const registerAccount = useCallback(input => withAuth(async () => {
    if (findLocalAccount(ref.current.accounts, input.email)) throw new Error('Email này đã có tài khoản bằng mật khẩu trên thiết bị. Hãy đăng nhập.');
    const { account, recoveryCode } = await createAccount(input);
    const env = ref.current;
    await commitAuth({ ...env, accounts: { ...env.accounts, [account.id]: account }, profiles: { ...env.profiles, [account.id]: createProfile(account) } });
    return { ok: true, account: publicAccount(account), recoveryCode };
  }), [withAuth, commitAuth]);
  const loginAccount = useCallback(input => withAuth(async () => {
    const email = normalizeEmail(input.email);
    const rate = attempts.current[email];
    if (rate?.until > Date.now()) throw new Error('Bạn nhập sai nhiều lần. Vui lòng thử lại sau một phút.');
    const account = findLocalAccount(ref.current.accounts, email);
    if (!account || !await verifyPassword(account, input.password)) {
      const count = (rate?.count ?? 0) + 1; attempts.current[email] = { count, until: count >= 5 ? Date.now() + 60000 : 0 };
      throw new Error('Email hoặc mật khẩu chưa đúng. Tài khoản được lưu riêng trên thiết bị này.');
    }
    delete attempts.current[email];
    const signed = { ...account, loginHistory: [{ at: new Date().toISOString(), platform: Platform.OS, provider: 'local' }, ...(account.loginHistory ?? [])].slice(0, 50) };
    await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [account.id]: signed }, activeAccountId: account.id, rememberSession: !!input.remember, hasOnboarded: true });
    epoch.current++; session.current = 'account'; setSessionKind('account'); setLocked(false);
    return { ok: true, account: publicAccount(signed) };
  }), [withAuth, commitAuth]);
  const loginGoogle = useCallback((input = {}) => withAuth(async () => {
    const requestedEpoch = epoch.current;
    const assertCurrent = () => {
      if (epoch.current !== requestedEpoch || input.signal?.aborted) {
        const error = new Error('Đã dừng đăng nhập Google vì phiên làm việc đã thay đổi.'); error.code = 'CANCELLED'; throw error;
      }
    };
    const identity = await signInWithGoogle({ signal: input.signal });
    assertCurrent();
    const env = ref.current;
    const id = googleAccountId(identity.sub);
    const account = createGoogleAccount(identity, env.accounts[id], { platform: Platform.OS });
    const previous = env.profiles[id];
    const profile = previous || createProfile(account);
    // Provider identity and verified email can change at Google; user-edited
    // name/avatar and all private GreenSteps history remain on their own profile.
    const nextProfile = { ...profile, user: { ...profile.user, id, email: account.email,
      ...(previous ? {} : { name: account.name, avatar: identity.picture || profile.user.avatar, birth: '', country: '' }) } };
    await commitAuth({ ...env, accounts: { ...env.accounts, [id]: account }, profiles: { ...env.profiles, [id]: nextProfile }, activeAccountId: id, rememberSession: input.remember !== false, hasOnboarded: true }, assertCurrent, () => {
      epoch.current++; session.current = 'account'; setSessionKind('account'); setLocked(false);
    });
    return { ok: true, account: publicAccount(account) };
  }), [withAuth, commitAuth]);
  const enterDemo = useCallback(async () => {
    epoch.current++; session.current = 'demo'; setSessionKind('demo'); setLocked(false);
    await commit({ ...ref.current, activeAccountId: null, rememberSession: false, hasOnboarded: true }).catch(() => {});
    return { ok: true };
  }, [commit]);
  const logout = useCallback(async () => {
    const google = accountProvider(ref.current.accounts[ref.current.activeAccountId]) === 'google';
    epoch.current++; session.current = null; setSessionKind(null); setLocked(false);
    const logoutEpoch = epoch.current;
    const cleanup = google ? signOutGoogle({ isCurrent: () => epoch.current === logoutEpoch }) : Promise.resolve();
    await commit({ ...ref.current, activeAccountId: null, rememberSession: false }).catch(() => {});
    await cleanup;
    return { ok: true };
  }, [commit]);
  const resetAccountPassword = useCallback(input => withAuth(async () => {
    const account = findLocalAccount(ref.current.accounts, input.email);
    if (!account && Object.values(ref.current.accounts).some(a => accountProvider(a) === 'google' && a.email === normalizeEmail(input.email))) throw new Error('Tài khoản này đăng nhập bằng Google. Hãy khôi phục mật khẩu trong tài khoản Google của bạn.');
    const { account: changed, recoveryCode } = await recoverAccount(account, input.recoveryCode, input.password);
    await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [changed.id]: changed } });
    return { ok: true, recoveryCode };
  }), [commitAuth, withAuth]);
  const changePassword = useCallback(input => withAuth(async () => {
    const account = ref.current.accounts[ref.current.activeAccountId];
    const changed = await changeAccountPassword(account, input.currentPassword, input.password);
    await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [changed.id]: changed } });
    return { ok: true };
  }), [commitAuth, withAuth]);
  const updateProfile = useCallback(input => withAuth(async () => {
    const name = String(input.name ?? '').trim(); const email = normalizeEmail(input.email);
    if (!name || name.length > 60 || (!validEmail(email) && !(session.current === 'demo' && email === ''))) throw new Error('Kiểm tra lại tên và email của bạn.');
    const env = ref.current; const account = env.accounts[env.activeAccountId];
    if (account && email !== account.email) throw new Error('Email đăng nhập được giữ nguyên. Bạn có thể sửa tên, ảnh và thông tin khác.');
    const safe = { ...input, name, email }; delete safe.pass; delete safe.password; delete safe.id;
    const profile = { ...currentProfile(), user: { ...currentProfile().user, ...safe } };
    if (session.current === 'account') await commitAuth({ ...env, accounts: { ...env.accounts, [account.id]: { ...account, name } }, profiles: { ...env.profiles, [account.id]: profile } });
    else await commitAuth({ ...env, guest: profile });
    return { ok: true };
  }), [commitAuth, withAuth, currentProfile]);
  const setPasscode = useCallback(input => withAuth(async () => {
    const changed = await setAccountPasscode(ref.current.accounts[ref.current.activeAccountId], input.currentPassword, input.passcode);
    await commitAuth({ ...ref.current, accounts: { ...ref.current.accounts, [changed.id]: changed } }); return { ok: true };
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
  const binding = epoch.current;
  const scoped = fn => (...args) => binding === epoch.current && !authBusy.current
    ? fn(...args)
    : Promise.resolve({ok:false,reason:'Phiên đăng nhập đã thay đổi. Vui lòng mở lại màn hình.',message:'Phiên đăng nhập đã thay đổi.'});
  const value = { ...profile, account: sessionKind === 'account' ? publicAccount(envelope.accounts[envelope.activeAccountId]) : null, sessionKind, locked, hasOnboarded: envelope.hasOnboarded, storageError, update: scoped(update), claimPoints: scoped(claimPoints), recordScan: scoped(recordScan), checkin: scoped(checkin), redeemGift: scoped(redeemGift), addPoints: scoped(addPoints), toggleFavorite: scoped(toggleFavorite), registerAccount, loginAccount, loginGoogle, resetAccountPassword, enterDemo, logout, changePassword, updateProfile, setPasscode, unlock, finishOnboarding, retrySave: () => persist(ref.current).catch(() => {}), ready };
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, backgroundColor: '#f5faf3' }}>{readError ? <><Text style={{ textAlign: 'center', color: '#9b3030', marginBottom: 16 }}>{readError}</Text><TouchableOpacity onPress={hydrate}><Text style={{ color: '#2e7d32', fontWeight: '700' }}>Thử lại</Text></TouchableOpacity></> : <ActivityIndicator color="#58b05c" accessibilityLabel="Đang đọc dữ liệu" />}</View>;
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
