import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, TextInput, View } from '../primitives';
import { LinearGradient } from '../primitives';
import { C, z, shadow } from '../theme';
import { Btn, Icon, Img, Overlay, Press, Screen, Scroll, Txt } from '../ui';
import { useNav, useStore } from '../nav';
import { ACTIVITIES } from '../data/content';
import { WorkCard } from './Home';
import { normalizePlaceText } from '../services/places';

const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });

// Popup "Đã Thêm Vào Yêu Thích" (205:5509 — có nút "Đi đến mục yêu thích" -> 205:19634)
// và popup "Hoạt động yêu thích đã xóa" (205:5518 — thẻ hồng san hô dấu X đỏ).
export function Toast({ mode, onHide, onGoFavorites }) {
  useEffect(() => {
    if (mode !== 'removed') return;
    const t = setTimeout(onHide, 1800);
    return () => clearTimeout(t);
  }, [mode, onHide]);
  if (!mode) return null;
  if (mode === 'added') {
    return (
      <Overlay visible onClose={onHide} dim="rgba(0,0,0,0.22)">
        <LinearGradient colors={['#fdf3f3', '#edf5fc']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={st.favPop}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(12) }}>
            <View style={st.favHeartCircle}><Icon name="heart" size={18} color="#f55858" /></View>
            <Txt s={20} w="700" c="#1f2937">Đã Thêm Vào Yêu Thích</Txt>
          </View>
          <Btn title="Đi đến mục yêu thích" onPress={() => { onHide(); onGoFavorites?.(); }} bg="#238827" h={52} radius={26} s={18} style={{ marginTop: z(22), width: z(240) }} />
        </LinearGradient>
      </Overlay>
    );
  }
  return (
    <Overlay visible onClose={onHide} dim="rgba(0,0,0,0.12)">
      <Press label="Đóng" onPress={onHide} style={st.delToast}>
        <Icon name="close" size={30} color="#ef1c1c" />
        <Txt s={18} w="700" c={C.black}>Hoạt động yêu thích đã xóa</Txt>
      </Press>
    </Overlay>
  );
}

// Chi tiết hoạt động (205:4513, 5413, 4607, 4712) — trạng thái "Đã Quan Tâm" (205:2087, 18809…).
export function Activity() {
  const nav = useNav();
  const store = useStore();
  const a = ACTIVITIES.find(x => x.id === nav.route.params?.id);
  const [planModal, setPlanModal] = useState(null);
  const [actionError, setActionError] = useState('');
  const planned = !!store.activityPlans?.[a?.id];
  const fav = (store.favorites ?? []).includes(a?.id);
  const following = (store.following ?? []).includes(a?.id);
  const [toast, setToast] = useState(null); // 'added' | 'removed' | null
  const toggleFav = () => {
    store.toggleFavorite(a.id);
    setToast(fav ? 'removed' : 'added');
  };
  const follow = () => store.update(s => ({ following: (s.following ?? []).includes(a.id) ? s.following.filter(f => f !== a.id) : [...(s.following ?? []), a.id] }));
  const savePlan = () => {
    store.update(s => {
      const plans = { ...(s.activityPlans ?? {}) };
      if (planned) delete plans[a.id];
      else plans[a.id] = { activityId: a.id, createdAt: new Date().toISOString(), status: 'planned' };
      return { activityPlans: plans, joinedActivities: planned ? (s.joinedActivities ?? []).filter(id => id !== a.id) : [...new Set([...(s.joinedActivities ?? []), a.id])] };
    });
    setPlanModal(planned ? 'cancelled' : 'saved');
  };
  const share = async () => {
    try { await Share.share({ title: a.short, message: `${a.short}\n${a.place}\n${a.heading}\n\nHoạt động mẫu trong thiết kế GreenSteps. Cần xác nhận lịch và đăng ký với đơn vị tổ chức nếu muốn tham gia thực tế.` }); }
    catch { setActionError('Chưa mở được bảng chia sẻ. Hãy thử lại.'); }
  };
  if (!a) return <Screen active="home"><View style={{ padding: z(30), alignItems: 'center', gap: z(20), marginTop: z(70) }}><Icon name="calendar-outline" size={52} color={C.green} /><Txt s={21} w="700" center>Không tìm thấy hoạt động</Txt><Btn title="Xem tất cả hoạt động" onPress={() => nav.replace('activities')} /></View></Screen>;
  return (
    <Screen bg={C.white} topBg="rgba(217,217,217,0.8)" active="home">
      <View style={[st.blob, { right: z(-150), top: z(320) }]} />
      <Scroll>
        <View style={st.hero}>
          <Img name={a.hero} style={StyleSheet.absoluteFill} />
          <Press label="Quay lại" onPress={nav.back} style={st.back}><Icon name="chevron-back" size={25} /></Press>
          <Press label="Yêu thích" onPress={toggleFav} style={st.heart}>
            <Icon name={fav ? 'heart' : 'heart-outline'} size={18} color={C.red} />
          </Press>
        </View>
        <View style={{ paddingHorizontal: z(26) }}>
          <Txt s={22} w="700" c={C.navy} numberOfLines={2} style={{ fontFamily: SERIF, marginTop: z(14) }}>{a.title}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(6), marginTop: z(6) }}>
            <Icon name="location-outline" size={18} color="#f0a050" />
            <Txt s={15} c={C.blue}>{a.place}</Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: z(20) }}>
            {['ppl1', 'ppl2', 'ppl3', 'ppl4', 'ppl5'].map((p, i) => (
              <Img key={p} name={p} style={[st.ppl, { marginLeft: i ? z(-20) : 0 }]} />
            ))}
            <View style={[st.ppl, { marginLeft: z(-20), backgroundColor: '#cde9cc', alignItems: 'center', justifyContent: 'center' }]}>
              <Txt s={8} w="700" c="#42b850">{a.count}</Txt>
            </View>
            <View style={{ flex: 1 }} />
            <Press label="Quan tâm" onPress={follow} style={[st.follow, following && { backgroundColor: C.green, borderColor: C.green }]}>
              <Txt s={12} w="700" c={following ? C.white : C.black}>{following ? 'Đã Quan Tâm' : 'Quan tâm'}</Txt>
            </Press>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: z(26) }}>
            {a.stats.map(([b, t], i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: z(8) }}>
                <View style={st.iconCircle}>
                  {i === 2 ? <Img name="clock" style={{ width: z(25), height: z(25) }} /> : <Icon name={i ? 'person-outline' : 'people-outline'} size={20} color={i ? C.green : '#e05a5a'} />}
                </View>
                <View><Txt s={12} w="700">{b}</Txt><Txt s={12}>{t}</Txt></View>
              </View>
            ))}
          </View>
          <View style={st.sampleTag}><Txt s={11} c="#8b713b">Hoạt động mẫu từ thiết kế Figma</Txt></View>
          <Txt s={15} w="700" style={{ marginTop: z(24) }}>{a.heading}</Txt>
          {a.body.map((p, i) => <Txt key={i} s={12} style={{ marginTop: z(i ? 2 : 10), lineHeight: z(16) }}>{p}</Txt>)}
          <View style={{ gap: z(10), marginTop: z(24) }}>
            <Btn title={planned ? 'Đã lưu kế hoạch · Hủy tham gia' : 'Lưu kế hoạch tham gia'} onPress={() => setPlanModal('confirm')} bg={planned ? '#deedd5' : C.green} color={planned ? C.greenDeep : C.white} h={48} s={14} />
            <Press label="Chia sẻ hoạt động" onPress={share} style={st.shareButton}><Icon name="share-social-outline" size={20} color={C.greenDeep} /><Txt s={14} c={C.greenDeep}>Chia sẻ hoạt động</Txt></Press>
            {planned && <Txt s={12} center c={C.greenDeep}>Kế hoạch đã lưu trong mục Hoạt động → Đã lên kế hoạch.</Txt>}
            {actionError ? <Txt s={12} c="#ac3b29" accessibilityRole="alert">{actionError}</Txt> : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: z(28) }}>
            <Txt s={20} w="700">Hoạt động khác</Txt>
            <Press label="Tất cả" onPress={() => nav.go('activities')}><Txt s={14} w="700" c="#575757">Tất cả</Txt></Press>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: z(16), padding: z(24), paddingTop: z(14) }}>
          {ACTIVITIES.filter(x => x.id !== a.id).map(x => <WorkCard key={x.id} a={x} w={135} />)}
        </ScrollView>
      </Scroll>
      <Toast mode={toast} onHide={() => setToast(null)} onGoFavorites={() => nav.go('favorites')} />
      <Overlay visible={!!planModal} onClose={() => setPlanModal(null)}><View style={st.planCard}>
        <Icon name={planModal === 'cancelled' ? 'calendar-clear-outline' : 'calendar-outline'} size={42} color={C.green} />
        <Txt s={22} w="700" center style={{ marginTop: z(14) }}>{planModal === 'saved' ? 'Đã lưu kế hoạch' : planModal === 'cancelled' ? 'Đã hủy kế hoạch' : planned ? 'Hủy kế hoạch tham gia?' : 'Lưu kế hoạch tham gia?'}</Txt>
        <Txt s={15} w="600" center style={{ marginTop: z(14) }}>{a.short}</Txt><Txt s={13} c="#64705e" center style={{ marginTop: z(8), lineHeight: z(19) }}>{a.place}</Txt>
        <Txt s={12} c="#7a846e" center style={{ marginTop: z(16), lineHeight: z(19) }}>Đây là hoạt động mẫu. Kế hoạch chỉ được lưu trên thiết bị; chưa có đăng ký gửi đến đơn vị tổ chức.</Txt>
        {planModal === 'confirm' ? <><Btn title={planned ? 'Hủy kế hoạch' : 'Xác nhận lưu kế hoạch'} onPress={savePlan} bg={planned ? '#b84e46' : C.green} h={46} s={14} style={{ marginTop: z(20), alignSelf: 'stretch' }} /><Press label="Để sau" onPress={() => setPlanModal(null)} style={{ padding: z(14) }}><Txt s={13} c={C.greenDeep}>Để sau</Txt></Press></> : <Btn title="Hoàn tất" onPress={() => setPlanModal(null)} h={46} s={14} style={{ marginTop: z(20), alignSelf: 'stretch' }} />}
      </View></Overlay>
    </Screen>
  );
}

// Hoạt động yêu thích (205:19634).
export function Favorites() {
  const nav = useNav();
  const store = useStore();
  const [toast, setToast] = useState(null);
  const list = ACTIVITIES.filter(a => store.favorites.includes(a.id));
  return (
    <Screen active="home">
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(16), height: z(64) }}>
        <Press label="Quay lại" onPress={nav.back} style={{ padding: z(4) }}><Icon name="chevron-back" size={24} /></Press>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginRight: z(28) }}>
          <Icon name="heart" size={30} color="#ef4b4b" />
          <Txt s={24} w="700" style={{ marginLeft: z(10) }}>Hoạt động yêu thích</Txt>
        </View>
      </View>
      <Scroll contentStyle={{ paddingHorizontal: z(20) }}>
        {list.length === 0 && <View style={{ gap: z(18), marginTop: z(40) }}><Txt s={14} c={C.grey} center>Chưa có hoạt động yêu thích. Nhấn ♥ ở một hoạt động để lưu lại nhé!</Txt><Btn title="Khám phá hoạt động" onPress={() => nav.go('activities')} h={44} s={14} /></View>}
        {list.map(a => (
          <Press key={a.id} label={a.title} onPress={() => nav.go('activity', { id: a.id })} style={st.favRow}>
            <Img name={a.favImg ?? a.card} style={{ width: z(72), height: z(72), borderRadius: z(12) }} />
            <View style={{ flex: 1, marginLeft: z(18) }}>
              <Txt s={16} w="700" c={C.navy} numberOfLines={1} style={{ fontFamily: SERIF }}>{a.title}</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(4), marginTop: z(10) }}>
                <Icon name="location-outline" size={16} color="#f0a050" />
                <Txt s={11} c={C.blue} numberOfLines={1} style={{ flex: 1 }}>{a.place}</Txt>
              </View>
            </View>
            <Press label="Xóa" onPress={() => { store.toggleFavorite(a.id); setToast('removed'); }} style={st.del}>
              <Txt s={10} w="700" c={C.white}>Xóa</Txt>
            </Press>
          </Press>
        ))}
      </Scroll>
      <Toast mode={toast} onHide={() => setToast(null)} />
    </Screen>
  );
}


// Browsable collection separates all activities from favorites and saved plans.
export function ActivityList() {
  const nav = useNav();
  const store = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const list = ACTIVITIES.filter(item => normalizePlaceText(`${item.title} ${item.short} ${item.place}`).includes(normalizePlaceText(query)) && (filter === 'all' || filter === 'following' && (store.following ?? []).includes(item.id) || filter === 'planned' && store.activityPlans?.[item.id]));
  return <Screen active="home"><View style={{ flexDirection: 'row', alignItems: 'center', gap: z(12), padding: z(18) }}><Press label="Quay lại" onPress={nav.back} style={{ padding: z(6) }}><Icon name="chevron-back" size={25} /></Press><Txt s={26} w="700" c={C.greenDeep} style={{ flex: 1 }}>Hoạt động xanh</Txt><Press label="Hoạt động yêu thích" onPress={() => nav.go('favorites')} style={{ padding: z(8) }}><Icon name="heart-outline" size={24} color={C.green} /></Press></View>
    <View style={st.listSearch}><Icon name="search-outline" size={22} color={C.greenDeep} /><TextInput value={query} onChangeText={setQuery} placeholder="Tìm hoạt động hoặc địa điểm…" placeholderTextColor="#87967b" accessibilityLabel="Tìm hoạt động" style={{ flex: 1, minHeight: z(48), color: C.black, fontSize: z(14) }} />{query ? <Press label="Xóa tìm kiếm" onPress={() => setQuery('')}><Icon name="close-circle" size={20} color="#859279" /></Press> : null}</View>
    <View style={{ flexDirection: 'row', gap: z(8), marginHorizontal: z(22), marginBottom: z(16) }}>{[['all', 'Tất cả'], ['following', 'Quan tâm'], ['planned', 'Đã lên kế hoạch']].map(([id, label]) => <Press key={id} label={label} onPress={() => setFilter(id)} style={[st.listTab, filter === id && { backgroundColor: C.green }]}><Txt s={12} w="600" c={filter === id ? C.white : C.greenDeep}>{label}</Txt></Press>)}</View>
    <Scroll contentStyle={{ paddingHorizontal: z(22) }} keyboardShouldPersistTaps="handled"><Txt s={11} c="#7d896f" style={{ marginBottom: z(14) }}>Nội dung hoạt động mẫu từ thiết kế · {list.length} kết quả</Txt>{list.length === 0 && <View style={{ alignItems: 'center', paddingVertical: z(50), gap: z(16) }}><Icon name="leaf-outline" size={48} color={C.green} /><Txt s={17} w="600" center>Chưa có hoạt động phù hợp</Txt><Txt s={13} c="#75836b" center>Đổi từ khóa hoặc xem tất cả để tìm hoạt động bạn quan tâm.</Txt><Btn title="Xem tất cả" onPress={() => { setQuery(''); setFilter('all'); }} h={42} s={14} /></View>}{list.map(item => <Press key={item.id} label={item.short} onPress={() => nav.go('activity', { id: item.id })} style={st.listCard}><Img name={item.card} style={{ width: '100%', height: z(145) }} /><View style={{ padding: z(16) }}><Txt s={18} w="700" c={C.navy}>{item.short}</Txt><View style={{ flexDirection: 'row', gap: z(8), marginTop: z(10) }}><Icon name="location-outline" size={18} color={C.green} /><Txt s={13} c="#6c7962" style={{ flex: 1 }}>{item.place}</Txt></View><View style={{ flexDirection: 'row', alignItems: 'center', marginTop: z(16), gap: z(8) }}><Txt s={12} c={store.activityPlans?.[item.id] ? C.greenDeep : '#849079'} style={{ flex: 1 }}>{store.activityPlans?.[item.id] ? '✓ Đã lưu kế hoạch tham gia' : (store.following ?? []).includes(item.id) ? 'Đang quan tâm' : 'Xem chi tiết hoạt động'}</Txt><Icon name="arrow-forward" size={20} color={C.greenDeep} /></View></View></Press>)}</Scroll>
  </Screen>;
}

const st = StyleSheet.create({
  sampleTag: { alignSelf: 'flex-start', marginTop: z(22), backgroundColor: '#fff3dc', paddingVertical: z(6), paddingHorizontal: z(10), borderRadius: z(9) },
  shareButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(8), padding: z(14), borderWidth: 1, borderColor: '#d4e6c9', borderRadius: z(12) },
  planCard: { width: '100%', maxWidth: z(370), borderRadius: z(24), backgroundColor: C.white, alignItems: 'center', padding: z(24) },
  listSearch: { flexDirection: 'row', alignItems: 'center', gap: z(10), backgroundColor: '#f4f9ee', borderWidth: 1, borderColor: '#dae6d0', paddingHorizontal: z(14), borderRadius: z(14), marginHorizontal: z(22), marginBottom: z(16) },
  listTab: { backgroundColor: '#f0f6eb', borderRadius: z(20), paddingHorizontal: z(14), paddingVertical: z(10) },
  listCard: { backgroundColor: C.white, borderRadius: z(18), borderWidth: 1, borderColor: '#e0e8d9', overflow: 'hidden', marginBottom: z(18), ...shadow(2, 5, .12) },
  blob: { position: 'absolute', width: z(260), height: z(264), borderRadius: z(132), backgroundColor: 'rgba(88,176,92,0.08)' },
  hero: { height: z(352), borderBottomLeftRadius: z(35), borderBottomRightRadius: z(35), overflow: 'hidden', ...shadow(15, 10, 0.25) },
  back: { position: 'absolute', left: z(14), top: z(12), width: z(42), height: z(42), borderRadius: z(21), backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  heart: { position: 'absolute', right: z(16), bottom: z(16), width: z(34), height: z(34), borderRadius: z(17), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  ppl: { width: z(40), height: z(40), borderRadius: z(20), borderWidth: 1, borderColor: C.white },
  follow: { width: z(84), height: z(35), borderRadius: z(10), backgroundColor: C.white, borderWidth: 1, borderColor: '#59b760', alignItems: 'center', justifyContent: 'center', ...shadow(4, 4, 0.25) },
  iconCircle: { width: z(40), height: z(40), borderRadius: z(20), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', ...shadow(4, 6, 0.2) },
  favPop: { width: z(359), minHeight: z(162), borderRadius: z(26), alignItems: 'center', justifyContent: 'center', paddingVertical: z(22), paddingHorizontal: z(16), ...shadow(4, 12, 0.25) },
  favHeartCircle: { width: z(34), height: z(34), borderRadius: z(17), backgroundColor: '#fde2e2', alignItems: 'center', justifyContent: 'center' },
  delToast: { width: z(359), minHeight: z(95), borderRadius: z(34), backgroundColor: '#f3827c', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(10), paddingHorizontal: z(16), ...shadow(4, 12, 0.25) },
  favRow: { flexDirection: 'row', alignItems: 'center', height: z(101) },
  del: { backgroundColor: '#f31d1d', borderRadius: z(12), paddingHorizontal: z(14), height: z(26), justifyContent: 'center' },
});
