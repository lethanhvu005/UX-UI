import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, TextInput, View } from '../primitives';
import { LinearGradient } from '../primitives';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C, z, shadow } from '../theme';
import { Btn, Icon, Overlay, Press, Txt, Screen, WhiteHeader } from '../ui';
import { useNav, useStore } from '../nav';
import { passwordError, registrationErrors, validEmail } from '../services/auth';
import { googleSignInAvailability } from '../services/googleSignIn';
import { socialGatewayUrl } from '../services/socialRuntime';

// Keep the original green card / pill tabs while using the shared account server.
export function Auth({ mode = 'login' }) {
  const nav = useNav();
  const store = useStore();
  const isLogin = mode === 'login';
  const [name, setName] = useState('');
  const [email, setEmail] = useState(nav.route.params?.email ?? '');
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleHelp, setGoogleHelp] = useState(false);
  const [googleHelpError, setGoogleHelpError] = useState('');
  const [checkingServer, setCheckingServer] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [recovery, setRecovery] = useState(null);
  const googleRequest = useRef(null);
  const passwordRequest = useRef(null);
  const mounted = useRef(true);
  const googleAvailability = googleSignInAvailability();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; googleRequest.current?.abort(); passwordRequest.current?.abort(); }; }, []);
  const submit = async () => {
    if (busy) return;
    const next = isLogin ? {
      ...(!validEmail(email) ? { email: 'Nhập địa chỉ email hợp lệ.' } : {}),
      ...(!pass ? { password: 'Nhập mật khẩu của bạn.' } : {}),
    } : registrationErrors({ name, email, password: pass, confirm });
    setErrors(next); setMessage(''); setServerReady(false);
    if (Object.keys(next).length) return;
    const controller = new AbortController(); passwordRequest.current = controller;
    setBusy(true);
    try {
      const result = isLogin
        ? await store.loginAccount({ email, password: pass, remember, signal: controller.signal })
        : await store.registerAccount({ name, email, password: pass, signal: controller.signal });
      if (controller.signal.aborted || !mounted.current) return;
      if (!result?.ok) {
        const connectionProblem = ['NETWORK', 'TIMEOUT', 'CONFIGURATION', 'UNAVAILABLE'].includes(result?.code);
        setMessage(connectionProblem
          ? 'Không kết nối được máy chủ tài khoản GreenSteps. Hãy chạy npm start trên máy tính, kết nối điện thoại và máy tính cùng Wi-Fi, rồi kiểm tra địa chỉ API. Nếu dùng Expo tunnel, cần đặt EXPO_PUBLIC_API_URL tới máy chủ HTTPS.'
          : result?.message ?? 'Chưa hoàn tất. Vui lòng thử lại.');
        return;
      }
      setPass(''); setConfirm('');
      if (isLogin) nav.reset('home');
      else { setRecovery(result.recoveryCode); setMessage(result.notice || ''); }
    } catch (error) { if (mounted.current && !controller.signal.aborted) setMessage(error.message || 'Không lưu được tài khoản. Vui lòng thử lại.'); }
    finally { passwordRequest.current = null; if (mounted.current) setBusy(false); }
  };
  const checkAccountServer = async () => {
    if (busy || checkingServer) return;
    setCheckingServer(true); setMessage(''); setServerReady(false);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const base = socialGatewayUrl();
      const response = await fetch(`${base}/api/health`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      const status = await response.json();
      if (response.ok && status?.ok === true && status?.socialConfigured === true) {
        setServerReady(true);
        setMessage('Máy chủ tài khoản đang hoạt động. Bạn có thể đăng ký hoặc đăng nhập.');
      } else setMessage('Đã kết nối máy chủ nhưng dịch vụ tài khoản chưa sẵn sàng. Hãy khởi động lại GreenSteps API phiên bản mới nhất.');
    } catch {
      setMessage('Điện thoại chưa kết nối được máy chủ tài khoản. Hãy chạy npm start trên máy tính và dùng cùng Wi-Fi; nếu dùng tunnel hoặc mạng khác, cấu hình EXPO_PUBLIC_API_URL tới máy chủ HTTPS.');
    } finally { clearTimeout(timeout); if (mounted.current) setCheckingServer(false); }
  };
  const googleLogin = async () => {
    if (busy) return;
    if (!googleAvailability.available) {
      Keyboard.dismiss(); setMessage(''); setGoogleHelpError(''); setGoogleHelp(true);
      return;
    }
    const controller = new AbortController(); googleRequest.current = controller;
    setBusy(true); setGoogleBusy(true); setMessage(''); setErrors({});
    try {
      const result = await store.loginGoogle({ remember, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!result?.ok) { if (!result?.cancelled) setMessage(result?.message || 'Chưa đăng nhập được với Google.'); return; }
      nav.reset('home');
    } catch { if (!controller.signal.aborted) setMessage('Chưa đăng nhập được với Google. Vui lòng thử lại.'); }
    finally { googleRequest.current = null; if (mounted.current) { setBusy(false); setGoogleBusy(false); } }
  };
  const openGoogleGuide = async () => {
    setGoogleHelpError('');
    try { await Linking.openURL(Platform.OS === 'android'
      ? 'https://github.com/lethanhvu005/UX-UI/blob/main/docs/GOOGLE_DANG_NHAP_ANDROID.md'
      : 'https://github.com/lethanhvu005/UX-UI/blob/main/docs/GOOGLE_DANG_NHAP_IOS.md'); }
    catch { setGoogleHelpError('Chưa mở được hướng dẫn. Vui lòng thử lại.'); }
  };
  return (
    <LinearGradient colors={[C.green, '#c1fd67']} style={{ flex: 1 }}>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
            <View style={s.card}>
              {recovery ? <RecoveryCode code={recovery} notice={message} onDone={() => nav.replace('login', { email: email.trim(), created: true })} /> : <>
                <Txt s={34} w="700" c={C.green} center>{isLogin ? 'Đăng nhập' : 'Đăng ký'}</Txt>
                <View style={s.tabs}>
                  <Tab title="Đăng nhập" active={isLogin} disabled={busy} onPress={() => !isLogin && nav.replace('login')} />
                  <Tab title="Đăng ký" active={!isLogin} disabled={busy} onPress={() => isLogin && nav.replace('register')} />
                </View>
                <Txt s={11} c="#648064" center style={{ marginTop: z(18) }}>Đăng nhập cùng tài khoản trên các thiết bị để trò chuyện. Điểm và lịch sử hoạt động vẫn lưu trên thiết bị.</Txt>
                {isLogin && nav.route.params?.created && <Notice text="Tạo tài khoản thành công. Bạn có thể đăng nhập ngay." success />}
                {!isLogin && <Field label="Tên" value={name} onChangeText={setName} placeholder="Tên của bạn" error={errors.name} editable={!busy} autoCapitalize="words" />}
                <Field label="Email" value={email} onChangeText={setEmail} placeholder="ban@example.com" keyboardType="email-address" error={errors.email} editable={!busy} />
                <Field label="Mật khẩu" value={pass} onChangeText={setPass} placeholder={isLogin ? 'Nhập mật khẩu' : 'Ít nhất 8 ký tự, có chữ và số'} secure={!show} error={errors.password} editable={!busy}
                  onSubmitEditing={isLogin ? submit : undefined} right={<Press label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onPress={() => setShow(v => !v)} style={s.eye}><Icon name={show ? 'eye-outline' : 'eye-off-outline'} size={21} color="#718171" /></Press>} />
                {!isLogin && <Field label="Nhập lại mật khẩu" value={confirm} onChangeText={setConfirm} placeholder="Nhập lại mật khẩu" secure={!show} error={errors.confirm} editable={!busy} onSubmitEditing={submit} />}
                {isLogin && <View style={s.row}>
                  <Press label="Ghi nhớ đăng nhập" onPress={() => setRemember(v => !v)} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', gap: z(7), minHeight: z(40) }}>
                    <Icon name={remember ? 'checkbox' : 'square-outline'} size={20} color={C.lime} /><Txt s={12}>Ghi nhớ</Txt>
                  </Press>
                  <Press label="Quên mật khẩu" onPress={() => nav.go('forgotPassword', { email })} disabled={busy} style={{ paddingVertical: z(10) }}><Txt s={12} c={C.greenDark} style={{ textDecorationLine: 'underline' }}>Quên mật khẩu?</Txt></Press>
                </View>}
                {!!message && <Notice text={message} success={serverReady} />}
                <Action title={isLogin ? 'Đăng nhập' : 'Tạo tài khoản'} busy={busy && !googleBusy} disabled={busy} onPress={submit} />
                <Press label="Kiểm tra kết nối máy chủ tài khoản" onPress={checkAccountServer} disabled={busy || checkingServer} style={{ marginTop: z(14), alignSelf: 'center', padding: z(8) }}><Txt s={12} w="600" c={C.greenDark}>{checkingServer ? 'Đang kiểm tra máy chủ…' : 'Kiểm tra kết nối máy chủ'}</Txt></Press>
                {isLogin && <>
                  <View style={s.orRow}><View style={s.line} /><Txt s={12} c="#889688">Hoặc</Txt><View style={s.line} /></View>
                  <Press label="Đăng nhập với Google" onPress={googleLogin} disabled={busy} style={[s.google, busy && { opacity: 0.55 }]}>{googleBusy ? <ActivityIndicator size="small" color="#4285F4" /> : <Icon name="logo-google" size={18} color="#4285F4" />}<Txt s={14}>{googleBusy ? 'Đang xác thực…' : 'Đăng nhập với Google'}</Txt></Press>
                  <Txt s={10} c="#748174" center style={{ marginTop: z(6), lineHeight: z(15) }}>{googleAvailability.message}</Txt>
                  {googleAvailability.available && <Txt s={10} c="#748174" center style={{ marginTop: z(6) }}>Hồ sơ Google và hồ sơ đăng ký bằng mật khẩu được lưu riêng.</Txt>}
                </>}
                <Press label={isLogin ? 'Mở đăng ký' : 'Mở đăng nhập'} onPress={() => nav.replace(isLogin ? 'register' : 'login')} disabled={busy} style={{ marginTop: z(20), alignSelf: 'center', paddingVertical: z(8) }}>
                  <Txt s={12} center>{isLogin ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}<Txt s={12} w="600" c={C.greenDark}>{isLogin ? 'Đăng ký ngay' : 'Đăng nhập ngay'}</Txt></Txt>
                </Press>
              </>}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <Overlay visible={googleHelp} onClose={() => setGoogleHelp(false)}>
        <View style={s.googleHelp}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={{ alignItems: 'center', marginBottom: z(14) }}><Icon name="logo-google" size={30} color="#4285F4" /></View>
            <Txt s={21} w="700" center>Đăng nhập Google</Txt>
            <Txt s={14} center style={{ marginTop: z(14), lineHeight: z(21) }}>{googleAvailability.message}</Txt>
            {googleAvailability.code === 'EXPO_GO' && <Txt s={13} c="#648064" center style={{ marginTop: z(10), lineHeight: z(20) }}>Expo Go không hỗ trợ đăng nhập Google native. Hãy cài bản development build của GreenSteps trên Android hoặc iPhone.</Txt>}
            {googleAvailability.code === 'ANDROID_CONFIG_REQUIRED' && Platform.OS === 'android' && <Txt s={13} c="#648064" center style={{ marginTop: z(10), lineHeight: z(20) }}>Android cần OAuth Client ID dành cho Android, đúng package và SHA-1 của bản cài. Xem hướng dẫn cấu hình trước khi thử lại.</Txt>}
            {!!googleHelpError && <Notice text={googleHelpError} />}
            <Btn title="Xem hướng dẫn cài Google" onPress={openGoogleGuide} s={13} style={{ marginTop: z(20) }} />
            <Press label="Đóng hướng dẫn Google" onPress={() => setGoogleHelp(false)} style={{ alignSelf: 'center', padding: z(14), marginTop: z(4) }}><Txt s={14} c={C.greenDark}>Đóng</Txt></Press>
          </ScrollView>
        </View>
      </Overlay>
    </LinearGradient>
  );
}

export function ForgotPassword() {
  const nav = useNav();
  const store = useStore();
  const [email, setEmail] = useState(nav.route.params?.email ?? '');
  const [code, setCode] = useState('');
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [recovery, setRecovery] = useState(null);
  const save = async () => {
    if (busy) return;
    if (!validEmail(email)) { setMessage('Nhập email tài khoản GreenSteps.'); return; }
    if (!/^[A-Fa-f0-9\s-]{32,40}$/.test(code.trim())) { setMessage('Nhập đầy đủ mã khôi phục đã lưu khi đăng ký.'); return; }
    const issue = passwordError(pass);
    if (issue || pass !== confirm) { setMessage(issue || 'Mật khẩu nhập lại chưa khớp.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = await store.resetAccountPassword({ email, recoveryCode: code, password: pass });
      if (!result?.ok) setMessage(result?.message ?? 'Không khôi phục được tài khoản.');
      else { setPass(''); setConfirm(''); setCode(''); setRecovery(result.recoveryCode); setMessage(result.notice || ''); }
    } catch (error) { setMessage(error.message || 'Không lưu được mật khẩu mới.'); }
    finally { setBusy(false); }
  };
  return <Screen nav={false}>
    <WhiteHeader title="Khôi phục tài khoản" size={24} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: z(28), paddingBottom: z(50) }} keyboardShouldPersistTaps="handled">
        {recovery ? <RecoveryCode code={recovery} notice={message} onDone={() => nav.reset('login', { email })} title="Đã đổi mật khẩu" /> : <>
          <View style={s.illustration}><Icon name="key-outline" size={42} color={C.greenDark} /></View>
          <Txt s={15} center style={{ marginBottom: z(8) }}>Dùng mã khôi phục bạn đã lưu khi tạo tài khoản.</Txt>
          <Txt s={12} c="#6a786a" center>Mã khôi phục đặt lại mật khẩu trên máy chủ đã đăng ký tài khoản; không gửi email đặt lại mật khẩu. Tài khoản cũ chưa kết nối máy chủ dùng mã trên thiết bị. Đăng nhập bằng Google thì dùng chức năng khôi phục của Google.</Txt>
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="ban@example.com" keyboardType="email-address" editable={!busy} />
          <Field label="Mã khôi phục" value={code} onChangeText={setCode} placeholder="XXXXXXXX-XXXXXXXX-…" autoCapitalize="characters" editable={!busy} />
          <Field label="Mật khẩu mới" value={pass} onChangeText={setPass} secure={!show} editable={!busy} placeholder="Ít nhất 8 ký tự, có chữ và số" right={<Press label="Hiện hoặc ẩn mật khẩu" onPress={() => setShow(v => !v)} style={s.eye}><Icon name={show ? 'eye-outline' : 'eye-off-outline'} size={20} /></Press>} />
          <Field label="Nhập lại mật khẩu" value={confirm} onChangeText={setConfirm} secure={!show} editable={!busy} placeholder="Nhập lại mật khẩu mới" onSubmitEditing={save} />
          {!!message && <Notice text={message} />}
          <Action title="Đặt lại mật khẩu" busy={busy} onPress={save} />
          <Txt s={12} c="#738173" style={{ marginTop: z(20) }}>Nếu không còn mã khôi phục, bạn có thể tạo tài khoản mới. Dữ liệu tài khoản cũ không tự chuyển sang tài khoản mới.</Txt>
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </Screen>;
}

export function ChangePassword() {
  const nav = useNav(); const store = useStore();
  const [old, setOld] = useState(''); const [pass, setPass] = useState(''); const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [done, setDone] = useState(false);
  const save = async () => {
    if (busy) return;
    const issue = passwordError(pass);
    if (!old || issue || pass !== confirm) { setMessage(!old ? 'Nhập mật khẩu hiện tại.' : issue || 'Mật khẩu nhập lại chưa khớp.'); return; }
    setBusy(true); setMessage('');
    try { const result = await store.changePassword({ currentPassword: old, password: pass }); if (!result?.ok) setMessage(result?.message ?? 'Không đổi được mật khẩu.'); else { setOld(''); setPass(''); setConfirm(''); setDone(true); } }
    catch (error) { setMessage(error.message || 'Không lưu được thay đổi.'); }
    finally { setBusy(false); }
  };
  return <Screen nav={false}><WhiteHeader title={store.account?.provider === 'google' ? 'Bảo mật tài khoản' : 'Thay đổi mật khẩu'} size={25} /><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={{ padding: z(28) }} keyboardShouldPersistTaps="handled">
    {!store.account ? <><Notice text="Tạo hoặc đăng nhập tài khoản GreenSteps để sử dụng tính năng này." /><Action title="Đến đăng nhập" onPress={() => nav.reset('login')} /></> : store.account.provider === 'google' ? <>
      <View style={s.illustration}><Icon name="logo-google" size={42} color="#4285F4" /></View>
      <Txt s={19} w="700" center>Bạn đăng nhập bằng Google</Txt><Txt s={14} center style={{ marginTop: z(14), lineHeight: z(21) }}>Google quản lý mật khẩu của tài khoản này. GreenSteps không lưu mật khẩu Google và không đổi mật khẩu đó trong ứng dụng.</Txt>
      {!!message && <Notice text={message} />}<Action title="Mở bảo mật Google" onPress={() => Linking.openURL('https://myaccount.google.com/security').catch(() => setMessage('Chưa mở được trang Google. Vui lòng thử lại.'))} />
    </> : done ? <><View style={s.illustration}><Icon name="checkmark-circle" size={48} color={C.green} /></View><Txt s={20} w="700" center>Đã đổi mật khẩu</Txt><Txt s={14} center style={{ marginTop: z(10) }}>Lần đăng nhập sau, hãy dùng mật khẩu mới.</Txt><Action title="Hoàn tất" onPress={nav.back} /></> : <>
      <Field label="Mật khẩu hiện tại" value={old} onChangeText={setOld} secure placeholder="Nhập mật khẩu hiện tại" editable={!busy} />
      <Field label="Mật khẩu mới" value={pass} onChangeText={setPass} secure placeholder="Ít nhất 8 ký tự, có chữ và số" editable={!busy} />
      <Field label="Nhập lại mật khẩu mới" value={confirm} onChangeText={setConfirm} secure placeholder="Nhập lại mật khẩu mới" editable={!busy} onSubmitEditing={save} />
      {!!message && <Notice text={message} />}<Action title="Lưu mật khẩu" onPress={save} busy={busy} />
    </>}
  </ScrollView></KeyboardAvoidingView></Screen>;
}

function RecoveryCode({ code, onDone, title = 'Tạo tài khoản thành công', notice = '' }) {
  const [saved, setSaved] = useState(false);
  return <View>
    <View style={s.illustration}><Icon name="shield-checkmark-outline" size={42} color={C.greenDark} /></View>
    <Txt s={24} w="700" c={C.greenDark} center>{title}</Txt>
    {!!notice && <Notice text={notice} />}
    <Txt s={14} center style={{ marginTop: z(16) }}>Lưu mã dưới đây để lấy lại tài khoản nếu quên mật khẩu.</Txt>
    <View style={s.code}><Txt s={15} w="700" selectable center style={{ letterSpacing: 1 }}>{code}</Txt></View>
    <Txt s={12} c="#667466">Mã chỉ hiển thị ở bước này. Chạm giữ để sao chép và cất ở nơi riêng tư. Mã khôi phục cũ (nếu có) đã hết hiệu lực.</Txt>
    <Press label="Tôi đã lưu mã khôi phục" onPress={() => setSaved(v => !v)} style={[s.row, { justifyContent: 'flex-start', gap: z(8) }]}><Icon name={saved ? 'checkbox' : 'square-outline'} size={22} color={C.green} /><Txt s={13}>Tôi đã lưu mã khôi phục</Txt></Press>
    <Action title="Đến đăng nhập" onPress={onDone} disabled={!saved} />
  </View>;
}
function Tab({ title, active, disabled, onPress }) { return <Press label={title} onPress={onPress} disabled={disabled} style={[s.tab, { backgroundColor: active ? C.lime : C.white }]}><Txt s={13} w="600" c={active ? C.white : C.black}>{title}</Txt></Press>; }
function Notice({ text, success }) { return <View accessibilityRole="alert" style={[s.notice, success && { backgroundColor: '#eaf6e9', borderColor: '#b6dcae' }]}><Txt s={12} c={success ? '#285c2b' : '#ad2831'}>{text}</Txt></View>; }
function Action({ title, onPress, busy, disabled }) { return <Press label={title} onPress={onPress} disabled={busy || disabled} style={[s.primary, (busy || disabled) && { opacity: 0.6 }]}>{busy ? <><ActivityIndicator color="#fff" size="small" /><Txt s={15} c="#fff">Đang xử lý…</Txt></> : <Txt s={16} w="600" c="#fff">{title}</Txt>}</Press>; }
function Field({ label, value, onChangeText, secure, right, keyboardType, placeholder, error, editable = true, autoCapitalize = 'none', onSubmitEditing }) {
  return <View style={{ marginTop: z(17) }}>
    <Txt s={14} w="500" style={{ marginBottom: z(7) }}>{label}</Txt>
    <View style={[s.input, error && { borderColor: '#c53d47' }]}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#97a397" secureTextEntry={!!secure} autoCapitalize={autoCapitalize} autoCorrect={false} keyboardType={keyboardType} editable={editable} onSubmitEditing={onSubmitEditing} maxLength={label === 'Mã khôi phục' ? 40 : 256} style={{ flex: 1, minWidth: 0, fontSize: z(14), color: C.black, paddingVertical: z(10) }} />
      {right}
    </View>
    {!!error && <Txt s={11} c="#b3313b" style={{ marginTop: z(5) }}>{error}</Txt>}
  </View>;
}
const s = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: z(24), paddingVertical: z(32) },
  card: { backgroundColor: C.white, borderRadius: z(36), paddingHorizontal: z(28), paddingTop: z(24), paddingBottom: z(20), width: '100%', maxWidth: z(440), alignSelf: 'center', ...shadow(5, 12, 0.14) },
  tabs: { flexDirection: 'row', justifyContent: 'space-between', gap: z(16), marginTop: z(18) },
  tab: { flex: 1, minHeight: z(38), borderRadius: z(30), alignItems: 'center', justifyContent: 'center', ...shadow(2, 5, 0.13) },
  input: { flexDirection: 'row', alignItems: 'center', minHeight: z(46), borderRadius: z(10), borderWidth: 1, borderColor: '#cfdacf', paddingHorizontal: z(12), backgroundColor: '#fafdfa' },
  eye: { padding: z(8), marginRight: z(-6) },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: z(12), minHeight: z(44) },
  primary: { marginTop: z(20), minHeight: z(48), borderRadius: z(12), backgroundColor: C.lime, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: z(10), paddingHorizontal: z(12) },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: z(10), marginTop: z(20) },
  line: { flex: 1, height: 1, backgroundColor: '#dbe4db' },
  google: { marginTop: z(15), height: z(44), borderRadius: z(10), backgroundColor: '#f2f5f2', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(10), borderWidth: 1, borderColor: '#dde5dd' },
  googleHelp: { width: '100%', maxWidth: z(390), maxHeight: '86%', padding: z(24), borderRadius: z(24), backgroundColor: C.white },
  notice: { marginTop: z(14), borderRadius: z(10), padding: z(12), borderWidth: 1, borderColor: '#f0c5c8', backgroundColor: '#fff2f2' },
  illustration: { alignItems: 'center', marginVertical: z(20) },
  code: { backgroundColor: '#edf7e9', borderWidth: 1, borderStyle: 'dashed', borderColor: '#a0c99a', borderRadius: z(14), paddingVertical: z(22), paddingHorizontal: z(12), marginVertical: z(20) },
});
