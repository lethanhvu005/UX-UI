import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, ScrollView, Share, StyleSheet, Switch, TextInput, useWindowDimensions, View } from '../primitives';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { persistMedia } from '../services/media';
import { validEmail } from '../services/auth';
import { C, z, shadow } from '../theme';
import { Btn, GreenHeader, Icon, Img, Overlay, Press, Screen, Scroll, Txt, WhiteHeader } from '../ui';
import { useNav, useStore } from '../nav';
import { DEFAULT_NOTIFICATIONS, FRIENDS } from '../data/content';
import { DEMO_SELF, DEMO_USER_BY_ID, DEMO_COMMUNITY_NOTIFICATIONS, getDemoRanking, resolveDemoUser } from '../data/demoUsers';
import { DemoMemberSheet } from '../components/DemoMemberSheet';
import { ChatKeyboardFrame } from '../components/ChatKeyboardFrame';
import { ChatComposerInput } from '../components/ChatComposerInput';
import { RegisteredChat, RegisteredMessages } from './FriendsChat';

const PROFILE_TABS = [['history', 'Lịch sử'], ['achievements', 'Thành tích'], ['community', 'Cộng đồng'], ['messages', 'Bạn bè']];


// Hồ sơ cá nhân (205:2453).
export function Profile() {
  const nav = useNav();
  const store = useStore();
  const history = store.history ?? [];
  const dates = [...new Set(history.map(row => row[0]))];
  return <Screen bg={C.white} topBg="#cfe6d2" active="profile">
    <Scroll>
      <View style={{ height: z(213) }}>
        <Img name="profile_header" style={StyleSheet.absoluteFill} />
        <View style={st.nameOverride}><Txt s={21} w="700" center numberOfLines={1}>{store.user.name}</Txt></View>
        <Press label="Cài đặt" onPress={() => nav.go('settings')} style={[st.headBtn, { left: z(16) }]} />
        <Press label="Thông báo" onPress={() => nav.go('notifications', { from: 'profile' })} style={[st.headBtn, { right: z(20) }]} />
        <Press label="Chỉnh sửa hồ sơ" onPress={() => nav.go('editProfile')} style={{ position: 'absolute', left: z(56), top: z(82), width: z(112), height: z(112) }}>
          <Img name={store.user.avatar || 'av_nonla_big'} style={{ width: '100%', height: '100%', borderRadius: z(56), borderWidth: z(3), borderColor: '#f5fff3' }} />
          <View style={{ position: 'absolute', right: 0, bottom: z(7), backgroundColor: '#fff', padding: z(5), borderRadius: z(20) }}><Icon name="create-outline" size={17} color={C.green} /></View>
        </Press>
        <Press label="Thành tích" onPress={() => nav.go('achievements')} style={st.profilePill}><Icon name="trophy" size={23} color="#e9bb42" /><Txt s={14} w="600">Thành tích</Txt></Press>
        <Press label="Điểm xanh của bạn" onPress={() => nav.go('rewards')} style={[st.profilePill, { top: z(139) }]}><Icon name="leaf" size={23} color={C.lime} /><Txt s={16} w="700">{store.points} điểm</Txt></Press>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: z(18), padding: z(22), paddingBottom: z(16) }}>
        {[['Cùng hành động', 'Trồng cây xanh', 'av_girl_flag', 'act1'], ['Tham gia cộng đồng', 'Tình nguyện vì môi trường', 'av_nonla_red', 'act2'], ['Lối sống xanh', 'Nhặt rác bãi biển', 'av_boy1', 'act3']].map(([t, d, a, id]) => <Press key={id} label={d} onPress={() => nav.go('activity', { id })} style={st.story}><Img name={a} style={st.storyAv} /><View style={{ flex: 1, marginLeft: z(8) }}><Txt s={11} w="700" c={C.white}>{t}</Txt><Txt s={11} c={C.white} numberOfLines={1}>{d}</Txt></View><Icon name="chevron-forward" size={19} color="#fff" /></Press>)}
      </ScrollView>
      <View style={{ height: 1, backgroundColor: C.green }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: z(20), marginTop: z(20) }}>
        {PROFILE_TABS.map(([id, label], i) => <Press key={id} label={label} onPress={() => nav.go(id)} style={[st.ptab, i === 0 && { backgroundColor: C.green }]}><Txt s={11} c={i === 0 ? '#fff' : '#333'}>{label}</Txt></Press>)}
      </View>
      <View style={{ paddingHorizontal: z(26), marginTop: z(12) }}>
        <Txt s={15} w="700">Hành trình xanh của bạn</Txt>
        {history.length === 0 && <View style={st.emptyBox}><Icon name="leaf-outline" size={36} color={C.green} /><Txt s={14} center>Bắt đầu phân loại rác hoặc tham gia hoạt động để ghi lại hành trình.</Txt><Btn title="Khám phá hoạt động" onPress={() => nav.go('home')} h={40} s={13} /></View>}
        {dates.slice(0, 5).map(date => <View key={date}>
          <Txt s={13} w="700" c={C.greenDark} style={{ marginTop: z(20) }}>{date}</Txt>
          {history.filter(row => row[0] === date).map(([, label, points], i) => <View key={`${date}-${i}`} style={st.tl}>
            <View style={st.historyIcon}><Icon name={points >= 0 ? 'leaf-outline' : 'gift-outline'} size={23} color={C.greenDark} /></View>
            <Txt s={13} style={{ flex: 1, marginHorizontal: z(14) }} numberOfLines={2}>{label}</Txt><Txt s={13} w="600" c={points >= 0 ? C.greenDark : '#b56d22'}>{points > 0 ? '+' : ''}{points}</Txt>
          </View>)}
        </View>)}
      </View>
    </Scroll>
  </Screen>;
}

// Cài đặt (205:3484) — chạm "Thông báo" chuyển tới màn Thông báo (205:2946).
export function Settings() {
  const nav = useNav();
  const store = useStore();
  const settings = store.settings ?? { dark: false, sound: true, notif: true };
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const setSetting = (k, v) => store.update(s => ({ settings: { ...(s.settings ?? {}), [k]: v } }));
  const match = text => !q.trim() || text.toLowerCase().includes(q.trim().toLowerCase());
  const Row = ({ ic, title, sub, value, onChange, onPress, badge }) => {
    const Container = onPress ? Press : View;
    return (
    <Container {...(onPress ? { label: title, onPress } : {})} style={st.setRow}>
      <Img name={ic} style={{ width: z(40), height: z(40), borderRadius: z(8) }} />
      <View style={{ flex: 1, marginLeft: z(12) }}>
        <Txt s={16}>{title}</Txt>
        <Txt s={11} c="#999" style={{ marginTop: z(2) }}>{sub}</Txt>
      </View>
      {onChange && <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: '#5f9e00', false: '#ccc' }} thumbColor={C.white} />}
      {badge && <Txt s={12} c={C.greenDark} style={{ marginRight: z(4) }}>{badge}</Txt>}
    </Container>
  );
  };
  return (
    <Screen bg={C.green} topBg={C.green} light nav={false}>
      <GreenHeader title="Cài đặt" right={
        <Press label="Tìm kiếm cài đặt" onPress={() => { setSearching(v => !v); setQ(''); }} style={st.searchCircle}>
          <Icon name={searching ? 'close' : 'search'} size={22} />
        </Press>
      }>
        {searching && (
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder="Tìm cài đặt..." placeholderTextColor="#888" style={st.setSearch} />
        )}
      </GreenHeader>
      <Scroll pad={40} contentStyle={{ paddingHorizontal: z(18) }}>
        <Press label="Hồ sơ cá nhân" onPress={() => nav.go('editProfile')} style={[st.box, { flexDirection: 'row', alignItems: 'center', paddingVertical: z(10) }]}>
          <View style={{ flex: 1, paddingLeft: z(20) }}>
            <Txt s={16} w="600">{store.user.name}</Txt>
            <Txt s={16} style={{ marginTop: z(8) }}>{store.user.email || 'Hồ sơ trải nghiệm'}</Txt>
          </View>
          <Img name={store.user.avatar || 'av_nonla_big'} style={{ width: z(80), height: z(80), borderRadius: z(40) }} />
        </Press>
        {(match('Giao diện tối') || match('Giao diện sáng')) && (
          <View style={st.box}>
            {match('Giao diện tối') && <Row ic="set_ic1" title="Giao diện tối" sub="Chế độ ban đêm  •  Đỡ mỏi mắt" value={!!settings.dark} onChange={v => setSetting('dark', v)} />}
            {match('Giao diện sáng') && <Row ic="set_ic2" title="Giao diện sáng" sub="Chế độ ban ngày  •  Rõ ràng, sáng sủa" value={!settings.dark} onChange={v => setSetting('dark', !v)} />}
          </View>
        )}
        {(match('Âm thanh và rung') || match('Thông báo')) && (
          <View style={st.box}>
            {match('Âm thanh và rung') && <Row ic="set_ic3" title="Âm thanh và rung" sub="Chế độ âm thanh  •  Nhạc chuông" badge={settings.sound ? 'Bật' : 'Tắt'} onPress={() => setSetting('sound', !settings.sound)} />}
            {match('Thông báo') && <Row ic="set_ic4" title="Thông báo" sub="Thanh tâm trạng  •  Không làm phiền" onPress={() => nav.go('notifications', { from: 'settings' })} />}
          </View>
        )}
        <View style={[st.box, { paddingHorizontal: z(36) }]}>
          {[[store.account?.provider === 'google' ? 'Bảo mật tài khoản Google' : 'Thay đổi mật khẩu', () => nav.go('changePassword')],
            ['Sửa thông tin cá nhân', () => nav.go('editProfile')],
            ['Lịch sử đăng nhập', () => nav.go('loginHistory')],
            ['Thiết lập mật mã', () => nav.go('passcodeSettings')]].filter(([t]) => match(t)).map(([t, fn], i, arr) => (
            <Press key={t} label={t} onPress={fn} style={[st.linkRow, i < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: '#ddd' }]}>
              <Txt s={16} style={{ flex: 1 }}>{t}</Txt><Icon name="chevron-forward" size={20} />
            </Press>
          ))}
        </View>
        <Txt s={11} c="#234d27" center style={{ marginTop: z(24) }}>{store.account?.provider === 'google' ? 'Đăng nhập bằng Google • Dữ liệu lưu riêng trên thiết bị' : store.account ? 'Tài khoản trên thiết bị • Dữ liệu được lưu riêng' : 'Bạn đang dùng bản trải nghiệm'}</Txt>
        <Press label="Đăng xuất" onPress={async () => { await store.logout(); nav.reset('login'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: z(12), marginTop: z(40), marginLeft: z(14) }}>
          <Icon name="log-out-outline" size={24} color={C.red} />
          <Txt s={20} w="700">Đăng xuất</Txt>
        </Press>
      </Scroll>
    </Screen>
  );
}

// Chỉnh sửa (205:3549).
export function EditProfile() {
  const nav = useNav(); const store = useStore();
  const [form, setForm] = useState({ name: store.user.name ?? '', email: store.user.email ?? '', birth: store.user.birth ?? '', country: store.user.country ?? 'Việt Nam', avatar: store.user.avatar || 'av_nonla_big' });
  const [busy, setBusy] = useState(false); const [picking, setPicking] = useState(false); const [error, setError] = useState(''); const [showCountries, setShowCountries] = useState(false);
  const set = key => value => setForm(old => ({ ...old, [key]: value }));
  const pickAvatar = async () => {
    if (picking) return; setPicking(true); setError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { setError('Cho phép truy cập ảnh trong Cài đặt thiết bị để đổi ảnh đại diện.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled && result.assets?.[0]?.uri) set('avatar')(await persistMedia(result.assets[0].uri));
    } catch { setError('Không mở được thư viện ảnh. Vui lòng thử lại.'); }
    finally { setPicking(false); }
  };
  const save = async () => {
    if (busy) return;
    if (!form.name.trim() || form.name.trim().length > 60) { setError('Nhập tên từ 1 đến 60 ký tự.'); return; }
    if ((store.account || form.email.trim()) && !validEmail(form.email)) { setError('Nhập địa chỉ email hợp lệ.'); return; }
    if (form.birth.trim()) {
      const match = form.birth.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!match) { setError('Ngày sinh dùng định dạng DD/MM/YYYY.'); return; }
      const [, dd, mm, yyyy] = match; const date = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
      if (date.getFullYear() !== +yyyy || date.getMonth() !== +mm - 1 || date.getDate() !== +dd || date > new Date() || +yyyy < 1900) { setError('Ngày sinh chưa hợp lệ.'); return; }
    }
    if (store.account && store.account.provider !== 'google' && !form.country.trim()) { setError('Nhập hoặc chọn quốc gia.'); return; }
    setBusy(true); setError('');
    try {
      const result = await store.updateProfile({ ...form, name: form.name.trim(), email: form.email.trim().toLowerCase(), country: form.country.trim() });
      if (result?.ok === false) setError(result.message || 'Không lưu được hồ sơ.'); else nav.back();
    } catch (e) { setError(e.message || 'Không lưu được thay đổi.'); }
    finally { setBusy(false); }
  };
  return <Screen nav={false}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <WhiteHeader title="Chỉnh sửa" size={30} center />
    <Scroll pad={40} keyboardShouldPersistTaps="handled" contentStyle={{ paddingHorizontal: z(36) }}>
      <Press label="Đổi ảnh đại diện" onPress={pickAvatar} disabled={picking} style={{ alignSelf: 'center', marginTop: z(10) }}><Img name={form.avatar} style={{ width: z(120), height: z(120), borderRadius: z(60), borderWidth: z(4), borderColor: C.green }} /><View style={{ position: 'absolute', right: z(-3), bottom: z(6), padding: z(7), backgroundColor: '#fff', borderRadius: z(20) }}>{picking ? <ActivityIndicator color={C.green} /> : <Icon name="camera-outline" size={21} color={C.greenDark} />}</View></Press>
      {[['Tên', 'name', 'Tên của bạn'], ['Email', 'email', 'ban@example.com'], ['Ngày sinh', 'birth', 'DD/MM/YYYY']].map(([label, key, hint]) => <View key={key} style={{ marginTop: z(24) }}><Txt s={14} w="500">{label}</Txt><TextInput accessibilityLabel={label} value={form[key]} onChangeText={set(key)} placeholder={hint} placeholderTextColor="#8a998a" style={st.input} editable={!(key === 'email' && !!store.account)} autoCapitalize={key === 'name' ? 'words' : 'none'} keyboardType={key === 'email' ? 'email-address' : key === 'birth' ? 'numbers-and-punctuation' : 'default'} maxLength={key === 'name' ? 60 : key === 'birth' ? 10 : 254} />{key === 'email' && !!store.account && <Txt s={11} c="#819281" style={{ marginTop: z(6) }}>Email dùng để đăng nhập được giữ nguyên.</Txt>}</View>)}
      <View style={{ marginTop: z(24) }}><Txt s={14} w="500">Quốc gia</Txt><View style={{ flexDirection: 'row', gap: z(8), alignItems: 'center' }}><TextInput accessibilityLabel="Quốc gia" value={form.country} onChangeText={set('country')} style={[st.input, { flex: 1 }]} maxLength={60} /><Press label="Chọn quốc gia" onPress={() => setShowCountries(v => !v)} style={{ padding: z(10), marginTop: z(7) }}><Icon name={showCountries ? 'chevron-up' : 'chevron-down'} size={20} /></Press></View>{showCountries && ['Việt Nam', 'Lào', 'Campuchia', 'Thái Lan', 'Singapore'].map(country => <Press key={country} label={country} onPress={() => { set('country')(country); setShowCountries(false); }} style={{ padding: z(12), borderBottomWidth: 1, borderBottomColor: '#e3ebe3' }}><Txt s={14}>{country}</Txt></Press>)}</View>
      <Press label={store.account?.provider === 'google' ? 'Bảo mật tài khoản Google' : 'Thay đổi mật khẩu'} onPress={() => nav.go('changePassword')} style={[st.linkRow, { marginTop: z(14) }]}><Icon name="lock-closed-outline" size={20} color={C.greenDark} /><Txt s={14} style={{ flex: 1, marginLeft: z(10) }}>{store.account?.provider === 'google' ? 'Bảo mật tài khoản Google' : 'Thay đổi mật khẩu'}</Txt><Icon name="chevron-forward" size={20} /></Press>
      {!!error && <InlineNotice text={error} />}
      <Btn title={busy ? 'Đang lưu…' : 'Lưu thay đổi'} onPress={save} disabled={busy || picking} radius={12} h={48} style={{ marginTop: z(25) }} />
    </Scroll>
  </KeyboardAvoidingView></Screen>;
}

// Thành tích / bảng xếp hạng (205:2583).
export function Achievements() {
  const nav = useNav();
  const store = useStore();
  const [selectedMember, setSelectedMember] = useState(null);
  const ranking = getDemoRanking(store);
  const podium = [ranking[1], ranking[0], ranking[2]];
  const rest = ranking.slice(3);
  const localDemoPoints = ranking.some(member => member.pointsSource === 'local');
  return (
    <Screen bg="#a5d6a7" topBg={C.green} light active="profile">
      <Scroll>
        <View style={st.achTop}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Press label="Quay lại" onPress={nav.back} style={{ padding: z(4) }}><Icon name="chevron-back" size={24} color={C.white} /></Press>
            <Txt s={32} w="700" c={C.white} style={{ flex: 1, textAlign: 'center' }}>Thành tích</Txt>
            <Press label="Thông báo" onPress={() => nav.go('notifications')} style={st.bell}><Icon name="notifications-outline" size={18} /></Press>
          </View>
          <Img name={store.user.avatar || 'av_nonla_big'} style={{ width: z(110), height: z(110), borderRadius: z(55), alignSelf: 'center', marginTop: z(2) }} />
          <Txt s={20} w="700" center style={{ marginTop: z(4) }}>{store.user.name}</Txt>
          <Txt s={16} c="#1f3d1f" center style={{ marginTop: z(8) }}>{store.total} điểm xanh 🍃</Txt>
          <View style={st.achTrack}><View style={{ width: `${Math.min(100, (store.total % 200) / 2)}%`, height: '100%', borderRadius: z(15), backgroundColor: '#2e7d32' }} /></View>
        </View>
        <Txt s={14} w="700" c={C.greenDark} center style={{ marginTop: z(18) }}>Bảng xếp hạng minh họa · 5 thành viên</Txt>
        <Txt s={11} c={C.greenDark} center style={{ marginTop: z(7), marginHorizontal: z(25), lineHeight: z(16) }}>{localDemoPoints ? 'Tên, ảnh và điểm của bạn lấy từ hồ sơ hiện tại. Xếp hạng dùng tổng điểm tích lũy; điểm của các thành viên khác là minh họa.' : 'Ảnh, giới thiệu và điểm của nhóm là dữ liệu minh họa.'}</Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: z(30), marginTop: z(20) }}>
          {podium.map((member, i) => (
            <Press key={member.id} label={`Hạng ${member.rank}: ${member.name}, ${member.points} điểm`} onPress={() => setSelectedMember(member)} style={{ alignItems: 'center' }}>
              {i === 1 && <Txt s={22} style={{ marginBottom: z(-4) }}>👑</Txt>}
              <View style={[st.podium, i === 1 && { marginTop: 0 }, i !== 1 && { marginTop: z(26) }]}>
                <Img name={member.avatar} style={{ width: z(80), height: z(80), borderRadius: z(40) }} />
                <Txt s={14} w="600" center numberOfLines={2} style={{ marginTop: z(10), maxWidth: '100%' }}>{member.name}{member.isCurrentUser ? ' (Bạn)' : ''}</Txt>
                <Txt s={14} style={{ marginTop: z(10) }}>{member.points} 🍃</Txt>
                <Txt s={10} c={C.greenDark} style={{ marginTop: z(4) }}>Hạng {member.rank}</Txt>
              </View>
            </Press>
          ))}
        </View>
        <View style={st.board}>
          {rest.map(member => (
            <Press key={member.id} label={`Hạng ${member.rank}: ${member.name}, ${member.points} điểm`} onPress={() => setSelectedMember(member)} style={st.boardRow}>
              <Txt s={15} w="700" style={{ width: z(30) }}>{member.rank}</Txt>
              <Img name={member.avatar} style={{ width: z(42), height: z(42), borderRadius: z(21) }} />
              <Txt s={14} w="600" style={{ flex: 1, marginLeft: z(14) }}>{member.name}{member.isCurrentUser ? ' (Bạn)' : ''}</Txt>
              <Txt s={14}>{member.points} 🍃</Txt>
            </Press>
          ))}
        </View>
      </Scroll>
      <DemoMemberSheet member={selectedMember} onClose={() => setSelectedMember(null)} />
    </Screen>
  );
}

// Thông báo (481:6985 → 481:7075 → 481:7158 → 481:7227 và 205:2946..3413):
// Vuốt trái để hiện thùng rác đỏ (minibin_red), nhấn để xóa; nhóm ngày rỗng tự ẩn đi giống hệt 481:7227.
export function Notifications() {
  const nav = useNav(); const store = useStore();
  const [onlyUnread, setOnlyUnread] = useState(false); const [removed, setRemoved] = useState(null);
  const all = store.notifications ?? [];
  const items = onlyUnread ? all.filter(n => !n.read) : all;
  const unread = all.filter(n => !n.read).length;
  const sections = [...new Set(items.map(n => n.sec))];
  useEffect(() => { if (!removed) return; const timer = setTimeout(() => setRemoved(null), 8000); return () => clearTimeout(timer); }, [removed]);
  const remove = id => {
    const index = all.findIndex(n => n.id === id); if (index < 0) return;
    setRemoved({ item: all[index], index });
    store.update(s => ({ notifications: (s.notifications ?? []).filter(n => n.id !== id) }));
  };
  const undo = () => {
    if (!removed) return;
    store.update(s => { const list = [...(s.notifications ?? [])]; if (!list.some(n => n.id === removed.item.id)) list.splice(Math.min(removed.index, list.length), 0, removed.item); return { notifications: list }; }); setRemoved(null);
  };
  const open = n => { store.update(s => ({ notifications: (s.notifications ?? []).map(item => item.id === n.id ? { ...item, read: true } : item) })); if (n.to) nav.go(n.to, n.params ?? {}); };
  return <Screen bg={C.green} topBg={C.green} light active="profile">
    <GreenHeader title="Thông báo" right={<Press label="Thông báo cộng đồng" onPress={() => nav.go('communityNotifications')} style={{ padding: z(6) }}><Icon name="ellipsis-vertical" size={22} color="#fff" /></Press>} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10), paddingHorizontal: z(28), paddingBottom: z(12) }}>
      <Press label="Tất cả thông báo" onPress={() => setOnlyUnread(false)} style={{ paddingHorizontal: z(14), paddingVertical: z(9), borderRadius: z(18), backgroundColor: onlyUnread ? 'rgba(255,255,255,0.2)' : '#fff' }}><Txt s={12} w="600" c={onlyUnread ? '#fff' : C.greenDark}>Tất cả</Txt></Press>
      <Press label="Thông báo chưa đọc" onPress={() => setOnlyUnread(true)} style={{ paddingHorizontal: z(14), paddingVertical: z(9), borderRadius: z(18), backgroundColor: onlyUnread ? '#fff' : 'rgba(255,255,255,0.2)' }}><Txt s={12} w="600" c={onlyUnread ? C.greenDark : '#fff'}>Chưa đọc ({unread})</Txt></Press>
      {unread > 0 && <Press label="Đánh dấu tất cả đã đọc" onPress={() => store.update(s => ({ notifications: (s.notifications ?? []).map(n => ({ ...n, read: true })) }))} style={{ marginLeft: 'auto', padding: z(7) }}><Icon name="checkmark-done" size={23} color="#fff" /></Press>}
    </View>
    <Scroll>
      {sections.map(sec => <View key={sec}><Txt s={15} w="700" c="#143819" style={{ marginLeft: z(34), marginTop: z(14), marginBottom: z(6) }}>{sec}</Txt>{items.filter(n => n.sec === sec).map(n => <SwipeRow key={n.id} onDelete={() => remove(n.id)}><Press label={n.text} onPress={() => open(n)} style={[st.noti, n.read && { opacity: 0.78 }]}><Img name={n.ic} style={{ width: z(42), height: z(42) }} mode="contain" /><View style={{ flex: 1, marginLeft: z(12) }}><Txt s={14} w={n.read ? '400' : '600'}>{n.text}</Txt><Txt s={12} c="#1a691a" style={{ textDecorationLine: 'underline', marginTop: z(7) }}>{n.link}</Txt></View><View style={{ alignItems: 'center', marginLeft: z(7), gap: z(9) }}><Txt s={11}>{n.time}</Txt>{!n.read && <View style={{ width: z(7), height: z(7), borderRadius: z(4), backgroundColor: C.green }} />}</View></Press></SwipeRow>)}</View>)}
      {items.length === 0 && <View style={{ alignItems: 'center', marginTop: z(48), paddingHorizontal: z(32), gap: z(16) }}><Icon name="notifications-off-outline" size={42} color="#fff" /><Txt s={16} c="#fff" center>{onlyUnread ? 'Bạn đã đọc hết thông báo.' : 'Không còn thông báo nào.'}</Txt><Txt s={12} c="#fff" center>Những cập nhật về hành trình xanh sẽ xuất hiện tại đây.</Txt>{store.sessionKind === 'demo' && !onlyUnread && <Btn title="Khôi phục thông báo mẫu" onPress={() => store.update(() => ({ notifications: DEFAULT_NOTIFICATIONS }))} bg="#fff" color={C.greenDeep} h={40} s={13} />}</View>}
    </Scroll>
    {!!removed && <View style={{ position: 'absolute', bottom: z(108), left: z(24), right: z(24), backgroundColor: '#204f26', borderRadius: z(14), padding: z(15), flexDirection: 'row', alignItems: 'center', ...shadow(3, 6, 0.2) }}><Txt s={13} c="#fff" style={{ flex: 1 }}>Đã xóa thông báo</Txt><Press label="Hoàn tác xóa thông báo" onPress={undo} style={{ padding: z(6) }}><Txt s={13} w="700" c="#c5f291">Hoàn tác</Txt></Press></View>}
  </Screen>;
}

function SwipeRow({ children, onDelete }) {
  const ref = useRef(null);
  const { width: W } = useWindowDimensions();
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} snapToOffsets={[0, z(86)]} decelerationRate="fast" contentContainerStyle={{ alignItems: 'center' }}>
      <View style={{ width: W, paddingHorizontal: z(32), paddingVertical: z(8) }}>{children}</View>
      <Press label="Xóa thông báo" onPress={onDelete} style={st.trash}>
        <Img name="minibin_red" style={{ width: z(46), height: z(54) }} mode="contain" />
      </Press>
    </ScrollView>
  );
}

// Thông báo cộng đồng (205:3036).
export function CommunityNotifications() {
  const nav = useNav();
  const store = useStore();
  const rows = DEMO_COMMUNITY_NOTIFICATIONS;
  let last = '';
  return (
    <Screen bg={C.white} topBg={C.green} light active="profile">
      <GreenHeader title="Thông báo" align="left" right={<Press label="Thông báo hệ thống" onPress={() => nav.go('notifications')} style={{ padding: z(6) }}><Icon name="ellipsis-vertical" size={22} color={C.white} /></Press>} style={{ paddingBottom: z(20) }} />
      <Scroll contentStyle={{ paddingHorizontal: z(34) }}>
        <Txt s={11} c="#7a8c7a" style={{ marginTop: z(14) }}>Gợi ý và thông báo cộng đồng minh họa</Txt>
        {rows.map(({ id, userId, section: sec, text, thumb, follow }) => {
          const person = DEMO_USER_BY_ID[userId];
          const head = sec !== last; last = sec;
          const on = store.following.includes(userId);
          return (
            <View key={id}>
              {head && <Txt s={15} w="700" style={{ marginTop: z(18), marginBottom: z(10) }}>{sec}</Txt>}
              <View style={st.cnRow}>
                <Img name={person.avatar} style={{ width: z(52), height: z(52), borderRadius: z(26) }} />
                <View style={{ flex: 1, marginLeft: z(6) }}>
                  <Txt s={15}><Txt s={15} w="700">{person.name}</Txt>{text}</Txt>
                  <Txt s={11} c="#777" style={{ marginTop: z(10) }}>Thông báo minh họa</Txt>
                </View>
                {thumb && <Img name={thumb} style={{ width: z(48), height: z(56), borderRadius: z(6) }} />}
                {follow && (
                  <Press label={`${on ? 'Bỏ theo dõi' : 'Theo dõi'} ${person.name}`} onPress={() => store.update(s => ({ following: on ? s.following.filter(f => f !== userId) : [...s.following, userId] }))} style={[st.followBtn, on && { backgroundColor: '#bbb' }]}>
                    <Txt s={15} c={C.white}>{on ? 'Đã theo dõi' : 'Theo dõi'}</Txt>
                  </Press>
                )}
              </View>
            </View>
          );
        })}
      </Scroll>
    </Screen>
  );
}

// Tin nhắn (205:3119).
export function Messages() {
  const nav = useNav(); const store = useStore();
  return store.sessionKind === 'account' && !nav.route.params?.legacy
    ? <RegisteredMessages key={`${store.account?.id || ''}:${store.social?.scopeKey || ''}`} />
    : <LocalMessages />;
}

function LocalMessages() {
  const nav = useNav(); const store = useStore();
  const [q, setQ] = useState(''); const [editNote, setEditNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(store.moodNote ?? '');
  const matches = value => String(value).toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const shown = FRIENDS.filter(f => matches(f.name) || matches(f.status));
  const archived = Object.entries(store.conversations || {}).filter(([id, rows]) => Array.isArray(rows) && rows.length > 0 && !FRIENDS.some(friend => (friend.id || friend.avatar) === id));
  const openChat = f => nav.go('chat', { recipientId: f.id || f.avatar, name: f.name, avatar: f.avatar });
  const saveNote = () => { store.update(() => ({ moodNote: noteDraft.trim() })); setEditNote(false); };
  return <Screen nav={false}><WhiteHeader title={store.user.name} size={28} /><Scroll pad={40} keyboardShouldPersistTaps="handled">
    <View style={st.meta}><Icon name="search-outline" size={20} color={C.green} /><TextInput accessibilityLabel="Tìm bạn bè" value={q} onChangeText={setQ} placeholder="Tìm tên bạn bè…" placeholderTextColor="#879787" style={{ flex: 1, fontSize: z(14), color: C.black }} />{!!q && <Press label="Xóa tìm kiếm" onPress={() => setQ('')}><Icon name="close-circle" size={20} color="#7c8d7d" /></Press>}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: z(22), paddingHorizontal: z(26), paddingTop: z(24) }}>
      <Press label="Cập nhật ghi chú của bạn" onPress={() => { setNoteDraft(store.moodNote ?? ''); setEditNote(true); }} style={{ alignItems: 'center', width: z(85) }}><View style={st.note}><Txt s={11} center numberOfLines={2}>{store.moodNote || 'Chia sẻ tâm trạng'}</Txt></View><Img name={store.user.avatar || 'av_nonla'} style={{ width: z(76), height: z(76), borderRadius: z(38), marginTop: z(-7) }} /><Txt s={11} c="#7e8d7e" style={{ marginTop: z(4) }}>Ghi chú của bạn</Txt></Press>
      {FRIENDS.slice(0, 3).map(f => <Press key={f.id || f.avatar} label={f.name} onPress={() => openChat(f)} style={{ alignItems: 'center', width: z(80), paddingTop: z(28) }}><Img name={f.avatar} style={{ width: z(76), height: z(76), borderRadius: z(38) }} /><Txt s={13} style={{ marginTop: z(4) }}>{f.name}</Txt></Press>)}
    </ScrollView>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: z(26), marginTop: z(24), marginBottom: z(10) }}><Txt s={14} w="700">Tin nhắn</Txt><Press label="Trò chơi" onPress={() => nav.go('games')}><Txt s={14} w="700" c={C.green}>Trò chơi</Txt></Press></View>
    <Txt s={11} c="#788878" style={{ marginHorizontal: z(26), marginBottom: z(8) }}>5 hồ sơ minh họa. Hội thoại được lưu trên thiết bị, chưa kết nối gửi tin trực tuyến.</Txt>
    {shown.map(f => {
      const messages = store.conversations?.[f.id || f.avatar] ?? [];
      const last = messages.at(-1);
      const preview = last ? (last[0] === 'post' ? 'Bài viết đã chia sẻ' : last[0] === 'image' ? 'Ảnh đính kèm' : last[0] === 'audio' ? 'Tin nhắn thoại' : String(last[1])) : 'Bắt đầu cuộc trò chuyện';
      return <Press key={f.id || f.avatar} label={`Nhắn tin với ${f.name}`} onPress={() => openChat(f)} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(22), minHeight: z(90) }}><Img name={f.avatar} style={{ width: z(64), height: z(64), borderRadius: z(32) }} /><View style={{ marginLeft: z(14), flex: 1 }}><Txt s={15} w="600">{f.name}</Txt><Txt s={12} c="#7c897d" numberOfLines={1} style={{ marginTop: z(8) }}>{preview}</Txt></View><Icon name="chevron-forward" size={18} color="#8b9b8c" /></Press>;
    })}
    {shown.length === 0 && <View style={st.emptyBox}><Icon name="search-outline" size={32} color={C.green} /><Txt s={14}>Không tìm thấy bạn bè phù hợp.</Txt></View>}
    {archived.length > 0 && <View style={{ paddingHorizontal: z(24), marginTop: z(20) }}><Txt s={14} w="700">Hội thoại đã lưu khác</Txt>{archived.map(([id, rows], index) => <Press key={id} label={`Mở hội thoại đã lưu ${index + 1}`} onPress={() => nav.go('chat', { recipientId: id, name: `Hội thoại đã lưu ${index + 1}`, avatar: 'av_nonla' })} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: z(18) }}><Icon name="archive-outline" size={23} color={C.greenDeep} /><View style={{ flex: 1, marginLeft: z(14) }}><Txt s={14}>Hội thoại đã lưu {index + 1}</Txt><Txt s={11} c="#82917e" style={{ marginTop: z(5) }}>{rows.length} tin trên thiết bị</Txt></View><Icon name="chevron-forward" size={18} /></Press>)}</View>}
  </Scroll><Overlay visible={editNote} onClose={() => setEditNote(false)}><View style={st.noteModal}><Txt s={18} w="700">Cập nhật ghi chú</Txt><TextInput accessibilityLabel="Ghi chú tâm trạng" value={noteDraft} onChangeText={setNoteDraft} placeholder="Bạn đang cảm thấy thế nào?" maxLength={80} style={st.noteInput} /><Txt s={11} c="#849184" style={{ marginTop: z(6) }}>{noteDraft.length}/80 ký tự</Txt><View style={{ flexDirection: 'row', gap: z(12), marginTop: z(14) }}><Btn title="Lưu" onPress={saveNote} h={42} s={14} style={{ flex: 1 }} /><Btn title="Hủy" onPress={() => setEditNote(false)} bg="#e2e9e2" color={C.black} h={42} s={14} style={{ flex: 1 }} /></View></View></Overlay></Screen>;
}

export function Chat() {
  const nav = useNav(); const store = useStore();
  return nav.route.params?.channel === 'online'
    ? <RegisteredChat key={`${store.account?.id || ''}:${store.social?.scopeKey || ''}:${nav.route.params?.recipientId || ''}`} />
    : <LocalChat />;
}

function LocalChat() {
  const nav = useNav(); const store = useStore();
  const route = nav.route.params ?? {};
  const friend = route.recipientId ? resolveDemoUser(route.recipientId) : resolveDemoUser(route.avatar) || resolveDemoUser(route.name) || (!route.avatar && !route.name ? DEMO_SELF : null);
  const avatar = friend?.avatar ?? route.avatar ?? DEMO_SELF.avatar;
  const recipientId = friend?.id ?? route.recipientId ?? avatar;
  const name = friend?.name ?? route.name ?? 'Hội thoại đã lưu';
  const sharedPost = nav.route.params.sharedPost ?? null;
  const shareId = nav.route.params.shareId ?? (sharedPost ? `shared_${sharedPost.id || 'post'}` : null);
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [callMode, setCallMode] = useState(null); const [contact, setContact] = useState(''); const [imagePreview, setImagePreview] = useState(null); const [selected, setSelected] = useState(null);
  const scroll = useRef(null);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, directory: 'document' });
  const recording = useAudioRecorderState(recorder, 250);
  const [voiceOpen, setVoiceOpen] = useState(false); const [voiceBusy, setVoiceBusy] = useState(false); const [voiceDraft, setVoiceDraft] = useState(null);
  const base = store.sessionKind === 'demo' ? [['them', 'Xin chào, rất vui được làm quen'], ['me', 'Mình cũng rất vui'], ['me', 'Cùng chia sẻ cách phân loại rác nhé!']] : [];
  const msgs = store.conversations?.[recipientId] ?? base;
  const setMsgs = fn => store.update(s => ({ conversations: { ...s.conversations, [recipientId]: fn(s.conversations?.[recipientId] ?? base) } }));
  const append = (kind, payload) => setMsgs(m => [...m, [kind, payload, { id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`, createdAt: new Date().toISOString() }]]);
  useEffect(() => { if (!sharedPost) return; setMsgs(m => m.some(row => row[2]?.id === shareId) ? m : [...m, ['post', sharedPost, { id: shareId, createdAt: new Date().toISOString() }]]); }, [shareId]);
  const sendingText = useRef(false);
  const send = async () => {
    if (!text.trim() || sendingText.current) return;
    sendingText.current = true; const value = text;
    try {
      const result = await append('me', value.trim());
      if (result?.ok === false) { setError('Chưa lưu được tin nhắn. Hãy thử lại.'); return; }
      setText(current => current === value ? '' : current); setError('');
    } catch { setError('Chưa lưu được tin nhắn. Hãy thử lại.'); }
    finally { sendingText.current = false; }
  };
  const attach = async source => {
    if (busy) return; setBusy(true); setError('');
    try {
      const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { setError(source === 'camera' ? 'Cho phép truy cập camera trong Cài đặt thiết bị để chụp ảnh.' : 'Cho phép truy cập ảnh trong Cài đặt thiết bị để chọn ảnh.'); return; }
      const options = { mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: source !== 'camera', selectionLimit: 5 };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled) for (const asset of (result.assets ?? []).slice(0, 5)) append('image', await persistMedia(asset.uri));
    } catch { setError('Không thêm được ảnh. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  };
  useEffect(() => () => { if (recorder.isRecording) recorder.stop().catch(() => {}); setAudioModeAsync({ allowsRecording: false }).catch(() => {}); }, [recorder]);
  const recordVoice = async () => {
    if (voiceBusy) return; setVoiceBusy(true); setError('');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) { setError('Cho phép truy cập micro trong Cài đặt thiết bị để ghi âm.'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false });
      await recorder.prepareToRecordAsync(); recorder.record(); setVoiceDraft(null);
    } catch { setError('Không bắt đầu được bản ghi. Hãy kiểm tra quyền micro và thử lại.'); }
    finally { setVoiceBusy(false); }
  };
  const stopVoice = async () => {
    if (voiceBusy) return; setVoiceBusy(true); setError('');
    try {
      const duration = recording.durationMillis;
      await recorder.stop(); await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri || duration < 500) { setError('Bản ghi quá ngắn. Hãy thử ghi âm lại.'); return; }
      setVoiceDraft({ uri: await persistMedia(recorder.uri), duration: Math.round(duration / 1000) });
    } catch { setError('Không lưu được bản ghi. Vui lòng thử lại.'); }
    finally { setVoiceBusy(false); }
  };
  const cancelVoice = async () => {
    try { if (recorder.isRecording) await recorder.stop(); await setAudioModeAsync({ allowsRecording: false }); } catch {}
    setVoiceOpen(false); setVoiceDraft(null); setError('');
  };
  const showCall = mode => { setCallMode(mode); setError(''); setContact(store.contacts?.[recipientId]?.[mode === 'phone' ? 'phone' : 'videoUrl'] ?? ''); };
  const openCall = async () => {
    const value = contact.trim();
    if (callMode === 'phone' && !/^\+?[0-9\s()-]{7,20}$/.test(value)) { setError('Nhập số điện thoại hợp lệ của người nhận.'); return; }
    if (callMode === 'video') { try { const parsed = new URL(value); if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) throw Error(); } catch { setError('Nhập liên kết cuộc gọi bắt đầu bằng https://.'); return; } }
    try {
      store.update(s => ({ contacts: { ...(s.contacts ?? {}), [recipientId]: { ...(s.contacts?.[recipientId] ?? {}), [callMode === 'phone' ? 'phone' : 'videoUrl']: value } } }));
      await Linking.openURL(callMode === 'phone' ? `tel:${value.replace(/[^+\d]/g, '')}` : value); setCallMode(null);
    } catch { setError('Thiết bị chưa có ứng dụng phù hợp để mở cuộc gọi này.'); }
  };
  const shareMessage = async () => { const message = msgs[selected]; if (!message) return; try { await Share.share(['image', 'audio'].includes(message[0]) ? { url: message[0] === 'audio' ? message[1].uri : message[1], message: Platform.OS === 'android' ? (message[0] === 'audio' ? message[1].uri : message[1]) : undefined } : { message: message[0] === 'post' ? `${message[1]?.name || ''}: ${message[1]?.text || ''}` : String(message[1]) }); setSelected(null); } catch { setError('Không mở được bảng chia sẻ.'); } };
  return <Screen nav={false}><ChatKeyboardFrame>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(14), height: z(68), borderBottomWidth: 1, borderBottomColor: '#edf1ed' }}><Press label="Quay lại" onPress={nav.back} style={{ padding: z(5) }}><Icon name="chevron-back" size={24} /></Press><Img name={avatar} style={{ width: z(46), height: z(46), borderRadius: z(23), marginLeft: z(5) }} /><View style={{ flex: 1, marginLeft: z(10) }}><Txt s={15} w="700">{name}</Txt><Txt s={11} c="#849184" style={{ marginTop: z(3) }}>Hội thoại trên thiết bị</Txt></View><Press label="Mở cuộc gọi điện thoại" onPress={() => showCall('phone')} style={{ padding: z(8) }}><Icon name="call-outline" size={22} color={C.greenDark} /></Press><Press label="Mở liên kết gọi video" onPress={() => showCall('video')} style={{ padding: z(8) }}><Icon name="videocam-outline" size={24} color={C.greenDark} /></Press></View>
    <ScrollView ref={scroll} testID="friend-chat-transcript" style={{ flex: 1, minHeight: 0 }} onLayout={() => scroll.current?.scrollToEnd({ animated: false })} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} contentContainerStyle={{ paddingHorizontal: z(18), paddingBottom: z(20) }} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
      <View style={{ alignItems: 'center', paddingTop: z(24), paddingBottom: z(12) }}><Img name={avatar === 'av_red' ? 'av_red_big' : avatar} style={{ width: z(100), height: z(100), borderRadius: z(50) }} /><Txt s={17} w="700" style={{ marginTop: z(10) }}>{name}</Txt>{friend && <Txt s={12} c={C.greenDark} style={{ marginTop: z(6) }}>{friend.role} · Hồ sơ minh họa</Txt>}<Txt s={11} c="#819181" center style={{ marginTop: z(8), maxWidth: z(290) }}>Tin nhắn và ảnh được lưu ở đây, chưa gửi đến thiết bị khác.</Txt></View>
      {msgs.length === 0 && <View style={st.emptyBox}><Txt s={14} c="#7b8b7c">Viết lời chào đầu tiên 🌱</Txt></View>}
      {msgs.map(([kind, payload, metadata], i) => {
        const me = !['them', 'them-link'].includes(kind);
        return <View key={metadata?.id || `seed_${i}`} style={{ alignItems: me ? 'flex-end' : 'flex-start', marginTop: z(14) }}>
          <Press label="Tùy chọn tin nhắn" onLongPress={() => setSelected(i)} onPress={kind === 'image' ? () => setImagePreview(payload) : undefined} style={{ maxWidth: '82%' }}>
            {kind === 'post' ? <View style={[st.postCard, { width: z(260), borderRadius: z(14), padding: z(12), backgroundColor: '#edf7e9' }]}><View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8) }}><Img name={payload?.avatar || 'av_healing_post'} style={{ width: z(28), height: z(28), borderRadius: z(14) }} /><Txt s={12} w="700">{payload?.name || 'Bài viết'}</Txt></View><Txt s={13} style={{ marginVertical: z(10) }}>{payload?.text || 'Bài viết được chia sẻ'}</Txt>{payload?.images?.[0] && <Img name={payload.images[0]} style={{ width: '100%', height: z(150), borderRadius: z(10) }} />}<Press label="Mở cộng đồng" onPress={() => nav.go('community')} style={{ paddingTop: z(10) }}><Txt s={12} c={C.greenDark} w="600">Xem trong cộng đồng →</Txt></Press></View>
            : kind === 'image' ? <Img name={payload} style={{ width: z(220), height: z(220), borderRadius: z(16) }} />
            : kind === 'audio' ? <VoiceNote uri={payload?.uri} duration={payload?.duration} />
            : <View style={[me ? st.meBubble : st.linkBubble, { maxWidth: '100%', minWidth: z(40), paddingVertical: z(11) }]}><Txt s={14} selectable c={me ? '#fff' : C.black}>{typeof payload === 'string' ? payload : ''}</Txt></View>}
          </Press>
          {metadata?.createdAt && <Txt s={9} c="#92a193" style={{ marginTop: z(4), marginHorizontal: z(5) }}>{new Date(metadata.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · Đã lưu</Txt>}
        </View>;
      })}
    </ScrollView>
    {!!error && !callMode && !voiceOpen && <View style={{ paddingHorizontal: z(18), paddingBottom: z(5) }}><InlineNotice text={error} /></View>}
    <View testID="friend-chat-composer" style={[st.inputBar, { minHeight: z(56), height: undefined, paddingVertical: z(6), marginBottom: z(7), flexShrink: 0 }]}><Press label="Chụp ảnh gửi trong hội thoại" onPress={() => attach('camera')} disabled={busy} style={st.camBtn}>{busy ? <ActivityIndicator color="#fff" /> : <Icon name="camera" size={20} color="#fff" />}</Press><ChatComposerInput accessibilityLabel="Tin nhắn" value={text} onChangeText={setText} maxLength={4000} placeholder="Nhắn tin…" placeholderTextColor="#8a9a8a" style={{ flex: 1, fontSize: z(14), marginHorizontal: z(10), paddingVertical: z(8), color: C.black }} />{text.trim() ? <Press label="Gửi tin nhắn" onPress={send} style={{ padding: z(8) }}><Icon name="send" size={23} color={C.green} /></Press> : <Press label="Chọn ảnh gửi trong hội thoại" onPress={() => attach('gallery')} disabled={busy} style={{ padding: z(8) }}><Icon name="images-outline" size={24} color={C.greenDark} /></Press>}{!text.trim() && <Press label="Ghi tin nhắn thoại" onPress={() => { setVoiceOpen(true); setVoiceDraft(null); setError(''); }} disabled={busy} style={{ padding: z(8) }}><Icon name="mic-outline" size={23} color={C.greenDark} /></Press>}</View>
  </ChatKeyboardFrame>
    <Overlay visible={voiceOpen} onClose={cancelVoice}><View style={st.noteModal}><Txt s={20} w="700">Tin nhắn thoại</Txt><Txt s={12} c="#788a78" style={{ marginTop: z(10) }}>Ghi âm, nghe lại rồi lưu vào hội thoại.</Txt><View style={{ alignItems: 'center', marginVertical: z(24) }}><Icon name={recording.isRecording ? 'radio-button-on' : 'mic-outline'} size={50} color={recording.isRecording ? '#d23f4b' : C.green} /><Txt s={24} w="600" style={{ marginTop: z(14) }}>{formatDuration((recording.durationMillis || 0) / 1000)}</Txt>{recording.isRecording && <Txt s={12} c="#c43946" style={{ marginTop: z(7) }}>Đang ghi âm…</Txt>}</View>{voiceDraft && <VoiceNote uri={voiceDraft.uri} duration={voiceDraft.duration} />}{!!error && <InlineNotice text={error} />}<Btn title={voiceBusy ? 'Đang xử lý…' : recording.isRecording ? 'Dừng ghi âm' : voiceDraft ? 'Ghi âm lại' : 'Bắt đầu ghi âm'} onPress={recording.isRecording ? stopVoice : recordVoice} disabled={voiceBusy} bg={recording.isRecording ? '#d23f4b' : C.green} h={46} s={14} style={{ marginTop: z(16) }} />{voiceDraft && !recording.isRecording && <Btn title="Lưu tin nhắn thoại" onPress={() => { append('audio', voiceDraft); setVoiceDraft(null); setVoiceOpen(false); }} h={44} s={14} bg={C.greenDark} style={{ marginTop: z(12) }} />}<Press label="Hủy bản ghi" onPress={cancelVoice} disabled={voiceBusy} style={{ alignSelf: 'center', padding: z(15) }}><Txt s={14}>Hủy</Txt></Press></View></Overlay>
    <Overlay visible={!!callMode} onClose={() => { setCallMode(null); setError(''); }}><View style={st.noteModal}><Txt s={20} w="700">{callMode === 'phone' ? 'Gọi điện thoại' : 'Cuộc gọi video'}</Txt><Txt s={13} c="#768676" style={{ marginTop: z(12) }}>{callMode === 'phone' ? `Nhập số điện thoại của ${name}. Ứng dụng sẽ mở trình gọi điện của thiết bị.` : 'Thêm liên kết phòng gọi của người nhận, ví dụ Google Meet hoặc Zoom. Ứng dụng sẽ mở liên kết đó.'}</Txt><TextInput accessibilityLabel={callMode === 'phone' ? 'Số điện thoại người nhận' : 'Liên kết phòng gọi'} value={contact} onChangeText={setContact} placeholder={callMode === 'phone' ? '+84…' : 'https://…'} autoCapitalize="none" keyboardType={callMode === 'phone' ? 'phone-pad' : 'url'} style={st.noteInput} />{!!error && <InlineNotice text={error} />}<Btn title={callMode === 'phone' ? 'Mở trình gọi điện' : 'Mở cuộc gọi video'} onPress={openCall} h={44} s={14} style={{ marginTop: z(18) }} /><Press label="Hủy cuộc gọi" onPress={() => { setCallMode(null); setError(''); }} style={{ alignSelf: 'center', padding: z(14) }}><Txt s={14}>Hủy</Txt></Press></View></Overlay>
    <Overlay visible={!!imagePreview} onClose={() => setImagePreview(null)}><View style={{ width: '94%', alignItems: 'center' }}><Img name={imagePreview} style={{ width: '100%', height: z(430) }} mode="contain" /><Btn title="Đóng ảnh" onPress={() => setImagePreview(null)} h={42} s={14} style={{ marginTop: z(14), width: z(140) }} /></View></Overlay>
    <Overlay visible={selected !== null} onClose={() => setSelected(null)}><View style={st.noteModal}><Txt s={18} w="700">Tin nhắn</Txt><Btn title="Chia sẻ ra ứng dụng khác" onPress={shareMessage} h={44} s={14} style={{ marginTop: z(20) }} /><Btn title="Xóa trên thiết bị" onPress={() => { setMsgs(m => m.filter((_, i) => i !== selected)); setSelected(null); }} h={44} s={14} bg="#fff0f0" color="#b9323d" style={{ marginTop: z(12) }} /><Press label="Đóng tùy chọn" onPress={() => setSelected(null)} style={{ alignSelf: 'center', padding: z(14) }}><Txt s={14}>Đóng</Txt></Press></View></Overlay>
  </Screen>;
}

function formatDuration(seconds = 0) { const n = Math.max(0, Math.floor(seconds)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; }
function VoiceNote({ uri, duration = 0 }) {
  const player = useAudioPlayer(uri || null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [error, setError] = useState('');
  const play = async () => {
    try {
      if (status.playing) { player.pause(); return; }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) await player.seekTo(0);
      player.play(); setError('');
    } catch { setError('Không phát được bản ghi.'); }
  };
  return <View style={{ width: z(240), maxWidth: '100%', padding: z(12), backgroundColor: '#e3f0dc', borderRadius: z(16) }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: z(12) }}><Press label={status.playing ? 'Tạm dừng bản ghi' : 'Phát bản ghi'} onPress={play} disabled={!uri || !status.isLoaded} style={{ width: z(36), height: z(36), borderRadius: z(18), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}>{status.isLoaded ? <Icon name={status.playing ? 'pause' : 'play'} size={19} color="#fff" /> : <ActivityIndicator size="small" color="#fff" />}</Press><View style={{ flex: 1 }}><View style={{ height: z(5), borderRadius: z(3), backgroundColor: '#c3dcba', overflow: 'hidden' }}><View style={{ height: '100%', width: `${Math.min(100, status.duration ? (status.currentTime / status.duration) * 100 : 0)}%`, backgroundColor: C.green }} /></View><Txt s={11} c={C.greenDark} style={{ marginTop: z(6) }}>{formatDuration(status.currentTime)} / {formatDuration(status.duration || duration)}</Txt></View><Icon name="mic-outline" size={18} color={C.greenDark} /></View>{!!(error || status.error) && <Txt s={11} c="#b1303a" style={{ marginTop: z(8) }}>{error || 'Bản ghi không còn khả dụng trên thiết bị.'}</Txt>}</View>;
}

export function LoginHistory() {
  const nav = useNav(); const store = useStore();
  const history = store.account?.loginHistory ?? [];
  return <Screen nav={false}><WhiteHeader title="Lịch sử đăng nhập" size={25} /><Scroll pad={40} contentStyle={{ paddingHorizontal: z(24) }}>
    <Txt s={13} c="#778777" style={{ marginVertical: z(16) }}>Các lần đăng nhập thành công của tài khoản trên thiết bị này.</Txt>
    {history.length === 0 ? <View style={st.emptyBox}><Icon name="time-outline" size={42} color={C.green} /><Txt s={14} center>{store.account ? 'Chưa có lịch sử đăng nhập.' : 'Đăng nhập bằng tài khoản để xem lịch sử.'}</Txt>{!store.account && <Btn title="Đến đăng nhập" onPress={() => nav.reset('login')} h={42} s={14} />}</View> : history.map((item, i) => <View key={`${item.at}-${i}`} style={[st.box, { marginTop: z(12), flexDirection: 'row', alignItems: 'center', gap: z(14), paddingVertical: z(18), borderRadius: z(18) }]}><View style={st.historyIcon}><Icon name={item.platform === 'web' ? 'desktop-outline' : 'phone-portrait-outline'} size={24} color={C.greenDark} /></View><View style={{ flex: 1 }}><Txt s={15} w="600">{item.platform === 'ios' ? 'iPhone / iPad' : item.platform === 'android' ? 'Android' : 'Trình duyệt web'}</Txt><Txt s={12} c="#6f806f" style={{ marginTop: z(6) }}>{new Date(item.at).toLocaleString('vi-VN')}</Txt></View>{i === 0 && <Txt s={11} w="600" c={C.greenDark}>Mới nhất</Txt>}</View>)}
  </Scroll></Screen>;
}

export function PasscodeSettings() {
  const nav = useNav(); const store = useStore();
  const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const save = async disable => {
    if (busy) return;
    if (!password) { setError('Nhập mật khẩu tài khoản để xác nhận.'); return; }
    if (!disable && (!/^\d{6}$/.test(code) || code !== confirm)) { setError(!/^\d{6}$/.test(code) ? 'Mật mã gồm đúng 6 chữ số.' : 'Mật mã nhập lại chưa khớp.'); return; }
    setBusy(true); setError(''); setSuccess('');
    try { const result = await store.setPasscode({ currentPassword: password, passcode: disable ? '' : code }); if (!result?.ok) setError(result?.message || 'Không lưu được mật mã.'); else { setPassword(''); setCode(''); setConfirm(''); setSuccess(disable ? 'Đã tắt khóa ứng dụng.' : 'Đã bật khóa bằng mật mã. Ứng dụng sẽ khóa khi bạn rời đi rồi quay lại.'); } }
    catch (e) { setError(e.message || 'Không lưu được mật mã.'); }
    finally { setBusy(false); }
  };
  return <Screen nav={false}><WhiteHeader title="Mật mã ứng dụng" size={25} /><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Scroll pad={45} keyboardShouldPersistTaps="handled" contentStyle={{ paddingHorizontal: z(28) }}>
    <View style={{ alignItems: 'center', marginVertical: z(24) }}><Icon name="lock-closed-outline" size={44} color={C.green} /><Txt s={18} w="600" style={{ marginTop: z(14) }}>{store.account?.hasPasscode ? 'Khóa ứng dụng đang bật' : 'Khóa ứng dụng đang tắt'}</Txt></View>
    {!store.account ? <><InlineNotice text="Đăng nhập tài khoản trên thiết bị để thiết lập mật mã." /><Btn title="Đến đăng nhập" onPress={() => nav.reset('login')} h={44} s={14} style={{ marginTop: z(20) }} /></> : store.account.provider === 'google' ? <>
      <Txt s={15} w="600" center>Đăng nhập bằng Google</Txt><Txt s={13} c="#718371" center style={{ marginTop: z(14), lineHeight: z(20) }}>Khóa bằng mật mã hiện chỉ dùng với tài khoản tạo bằng email và mật khẩu trong ứng dụng. Tài khoản Google chưa hỗ trợ thiết lập này.</Txt>
      <Btn title="Quay lại cài đặt" onPress={nav.back} h={44} s={14} style={{ marginTop: z(22) }} />
    </> : <>
      <Txt s={13} c="#718371">Dùng 6 chữ số để mở lại ứng dụng. Nếu quên mật mã, bạn có thể đăng nhập lại bằng mật khẩu tài khoản.</Txt>
      <LocalField label="Mật khẩu tài khoản" value={password} onChangeText={setPassword} secureTextEntry placeholder="Mật khẩu hiện tại" editable={!busy} />
      <LocalField label="Mật mã mới" value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="6 chữ số" editable={!busy} />
      <LocalField label="Nhập lại mật mã" value={confirm} onChangeText={value => setConfirm(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="Nhập lại 6 chữ số" editable={!busy} />
      {!!error && <InlineNotice text={error} />}{!!success && <InlineNotice text={success} success />}
      <Btn title={busy ? 'Đang lưu…' : store.account.hasPasscode ? 'Đổi mật mã' : 'Bật khóa ứng dụng'} onPress={() => save(false)} disabled={busy} h={48} s={15} style={{ marginTop: z(24) }} />
      {store.account.hasPasscode && <Btn title="Tắt khóa ứng dụng" onPress={() => save(true)} disabled={busy} bg="#edf4eb" color={C.greenDark} h={44} s={14} style={{ marginTop: z(12) }} />}
    </>}
  </Scroll></KeyboardAvoidingView></Screen>;
}

export function UnlockScreen() {
  const nav = useNav(); const store = useStore();
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const unlock = async () => { if (busy || code.length !== 6) return; setBusy(true); setError(''); try { const result = await store.unlock(code); if (!result?.ok) { setError(result?.message || 'Mật mã chưa đúng.'); setCode(''); } } catch (e) { setError(e.message || 'Không mở được khóa.'); } finally { setBusy(false); } };
  return <Screen nav={false} bg="#edf7e9"><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Scroll pad={30} keyboardShouldPersistTaps="handled" contentStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: z(38) }}>
    <View style={{ alignItems: 'center', marginBottom: z(24) }}><View style={{ width: z(88), height: z(88), borderRadius: z(28), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Icon name="leaf" size={48} color="#fff" /></View><Txt s={27} w="700" c={C.greenDark} style={{ marginTop: z(20) }}>Chào {store.user.name}</Txt><Txt s={14} c="#6e816e" center style={{ marginTop: z(10) }}>Nhập mật mã để tiếp tục hành trình xanh.</Txt></View>
    <TextInput accessibilityLabel="Mật mã mở khóa" value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} autoFocus placeholder="••••••" placeholderTextColor="#abc2aa" style={[st.input, { height: z(60), fontSize: z(26), textAlign: 'center', letterSpacing: z(12), borderRadius: z(16), borderColor: '#b1d1a5' }]} onSubmitEditing={unlock} editable={!busy} />
    {!!error && <InlineNotice text={error} />}<Btn title={busy ? 'Đang mở…' : 'Mở khóa'} onPress={unlock} disabled={busy || code.length !== 6} h={48} s={16} style={{ marginTop: z(20) }} />
    <Press label={store.account?.provider === 'google' ? 'Đăng nhập lại bằng Google' : 'Đăng nhập lại bằng mật khẩu'} onPress={async () => { await store.logout(); nav.reset('login'); }} disabled={busy} style={{ alignSelf: 'center', padding: z(20), marginTop: z(10) }}><Txt s={13} c={C.greenDark}>Quên mật mã? Đăng nhập lại</Txt></Press>
  </Scroll></KeyboardAvoidingView></Screen>;
}
function LocalField({ label, ...props }) { return <View style={{ marginTop: z(22) }}><Txt s={14} w="500">{label}</Txt><TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} placeholderTextColor="#91a091" style={st.input} {...props} /></View>; }
function InlineNotice({ text, success }) { return <View accessibilityRole="alert" style={{ padding: z(12), borderRadius: z(10), marginTop: z(14), backgroundColor: success ? '#e8f5e5' : '#fff0f0', borderWidth: 1, borderColor: success ? '#b7dbaf' : '#efc4c7' }}><Txt s={12} c={success ? '#2d6a31' : '#b02b36'}>{text}</Txt></View>; }

const st = StyleSheet.create({
  profilePill: { position: 'absolute', left: z(225), top: z(78), width: z(150), height: z(42), backgroundColor: '#f5f7f3', borderRadius: z(25), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(12) },
  emptyBox: { paddingVertical: z(30), alignItems: 'center', gap: z(16) },
  historyIcon: { width: z(40), height: z(40), borderRadius: z(20), alignItems: 'center', justifyContent: 'center', backgroundColor: '#d0e9c9' },
  headBtn: { position: 'absolute', top: z(14), width: z(44), height: z(44) },
  nameOverride: { position: 'absolute', alignSelf: 'center', top: z(20), backgroundColor: '#cfe6d2', width: z(205), paddingHorizontal: z(12), paddingVertical: z(5), borderRadius: z(16) },
  story: { width: z(230), height: z(64), borderRadius: z(32), backgroundColor: C.green, flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(10), ...shadow(4, 6, 0.25) },
  storyAv: { width: z(42), height: z(42), borderRadius: z(21), borderWidth: 1, borderColor: C.white },
  ptab: { height: z(38), borderRadius: z(20), backgroundColor: '#a5d6a7', paddingHorizontal: z(14), justifyContent: 'center' },
  tl: { flexDirection: 'row', alignItems: 'center', height: z(60), borderRadius: z(5), backgroundColor: '#e8f5e9', paddingHorizontal: z(10), marginTop: z(20) },
  searchCircle: { width: z(40), height: z(40), borderRadius: z(20), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  setSearch: { marginTop: z(10), height: z(40), borderRadius: z(12), backgroundColor: C.white, paddingHorizontal: z(14), fontSize: z(14), color: C.black },
  box: { backgroundColor: '#f2f2f2', borderRadius: z(30), marginTop: z(22), paddingHorizontal: z(18), paddingVertical: z(8) },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: z(8) },
  linkRow: { flexDirection: 'row', alignItems: 'center', height: z(56) },
  input: { marginTop: z(8), height: z(42), borderRadius: z(5), borderWidth: 1.5, borderColor: '#333', paddingHorizontal: z(12), fontSize: z(14), ...shadow(2, 3, 0.2), backgroundColor: C.white },
  achTop: { backgroundColor: C.green, borderBottomLeftRadius: z(40), borderBottomRightRadius: z(40), paddingHorizontal: z(16), paddingBottom: z(26) },
  bell: { width: z(28), height: z(28), borderRadius: z(14), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  achTrack: { alignSelf: 'center', marginTop: z(10), width: z(234), height: z(26), borderRadius: z(15), backgroundColor: '#a5d6a7', overflow: 'hidden' },
  podium: { width: z(108), height: z(190), borderRadius: z(30), borderWidth: 1, borderColor: '#222', alignItems: 'center', justifyContent: 'center' },
  board: { marginTop: z(24), marginHorizontal: z(20), borderRadius: z(20), backgroundColor: '#f6f6f6', paddingHorizontal: z(28), paddingVertical: z(10) },
  boardRow: { flexDirection: 'row', alignItems: 'center', height: z(76) },
  noti: { flexDirection: 'row', alignItems: 'center', minHeight: z(85), borderRadius: z(20), backgroundColor: '#f2f2f2', paddingHorizontal: z(12), paddingVertical: z(10) },
  trash: { width: z(62), height: z(62), borderRadius: z(18), backgroundColor: C.green, borderWidth: 1.2, borderColor: '#1a2e1a', alignItems: 'center', justifyContent: 'center', marginLeft: z(-14), marginRight: z(26) },
  cnRow: { flexDirection: 'row', alignItems: 'center', minHeight: z(78), borderRadius: z(15), backgroundColor: '#f2f2f2', paddingHorizontal: z(6), paddingVertical: z(8), marginBottom: z(16), gap: z(4) },
  followBtn: { backgroundColor: '#1f5bf0', borderRadius: z(6), paddingHorizontal: z(8), height: z(30), justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: z(10), marginHorizontal: z(22), height: z(50), borderRadius: z(25), backgroundColor: C.white, paddingHorizontal: z(18), ...shadow(4, 8, 0.25) },
  metaRing: { width: z(18), height: z(18), borderRadius: z(9), borderWidth: 2, borderColor: '#5b3fd0' },
  note: { backgroundColor: C.white, borderRadius: z(16), paddingHorizontal: z(8), paddingVertical: z(6), zIndex: 2, ...shadow(2, 6, 0.2) },
  noteModal: { width: z(320), borderRadius: z(20), backgroundColor: C.white, padding: z(20) },
  noteInput: { marginTop: z(12), borderWidth: 1, borderColor: '#ccc', borderRadius: z(10), paddingHorizontal: z(12), height: z(44), fontSize: z(14), color: C.black },
  viewProfile: { marginTop: z(8), borderWidth: 1, borderColor: '#ddd', borderRadius: z(6), paddingHorizontal: z(20), paddingVertical: z(8) },
  chatAv: { width: z(52), height: z(52), borderRadius: z(26), marginRight: z(12) },
  meBubble: { maxWidth: z(240), backgroundColor: C.green, borderRadius: z(15), paddingHorizontal: z(14), paddingVertical: z(8) },
  linkBubble: { backgroundColor: '#f0f0f0', borderRadius: z(15), paddingHorizontal: z(10), paddingVertical: z(8) },
  postCard: { width: z(210), borderRadius: z(6), backgroundColor: C.white, padding: z(6), ...shadow(2, 6, 0.25) },
  inputBar: { flexDirection: 'row', alignItems: 'center', margin: z(14), marginBottom: z(24), height: z(56), borderRadius: z(15), backgroundColor: '#f2f2f2', paddingHorizontal: z(8) },
  camBtn: { width: z(42), height: z(42), borderRadius: z(21), backgroundColor: '#2e7d32', alignItems: 'center', justifyContent: 'center' },
});
