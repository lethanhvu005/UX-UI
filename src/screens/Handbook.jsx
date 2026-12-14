import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from '../primitives';
import { C, z, shadow } from '../theme';
import { Btn, Icon, Img, Overlay, Press, Screen, Scroll, SearchBox, Txt } from '../ui';
import { useNav, useStore } from '../nav';
import { ALL_ITEMS, HANDBOOK, WASTE_GROUPS } from '../data/content';
import { useCatalog } from '../services/catalog';
import { normalizePlaceText } from '../services/places';

function itemRoute(name, group) {
  const value = normalizePlaceText(name);
  if (group === 'inorganic') return ['wasteGroup', { id: group }];
  if (/giay an|khan giay|y te|bong den|ni long/.test(value)) return ['wasteGroup', { id: group }];
  const pairs = [['pin', 'battery'], ['carton', 'carton'], ['thuy tinh', 'glass'], ['ao quan', 'clothes'], ['nhua', 'plastic'], ['giay', 'paper'], ['do an', 'organic'], ['vo trai', 'organic'], ['la cay', 'organic'], ['ca phe', 'organic']];
  const hit = pairs.find(([word]) => value.includes(word));
  return hit ? ['handbookItem', { id: hit[1] }] : ['wasteGroup', { id: group }];
}
function MissingHandbook({ title }) {
  const nav = useNav();
  return <Screen active={null}><View style={{ marginTop: z(70), padding: z(28), alignItems: 'center', gap: z(18) }}><Icon name="book-outline" size={54} color={C.green} /><Txt s={21} w="700" center>{title}</Txt><Txt s={14} c={C.grey} center>Chọn một vật liệu hoặc nhóm rác trong sổ tay để tiếp tục.</Txt><Btn title="Mở sổ tay rác" onPress={() => nav.replace('handbook')} /></View></Screen>;
}

const OUTLINE = { textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 1, height: 2 }, textShadowRadius: 3 };

function Header({ search, setSearch, mascot = true, onTitlePress }) {
  const nav = useNav();
  return (
    <View style={st.head}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: z(70) }}>
        <Press label="Quay lại" onPress={nav.back} style={{ padding: z(6) }}><Icon name="chevron-back" size={26} color={C.white} /></Press>
        <Press label="Sổ tay rác" disabled={!onTitlePress} onPress={onTitlePress} style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginRight: z(30) }}>
          <Txt s={30} w="800" c={C.white} style={OUTLINE}>Sổ tay rác</Txt>
          {mascot && <Img name="mascot_title" style={{ width: z(62), height: z(60), marginLeft: z(4) }} mode="contain" />}
        </Press>
      </View>
      {setSearch && <SearchBox value={search} onChangeText={setSearch} style={{ marginHorizontal: z(10), marginBottom: z(10) }} />}
    </View>
  );
}

// Sổ tay rác (205:8650) + nhóm nguy hại tách riêng để tránh bỏ chung pin/rác y tế.
export function Handbook() {
  const nav = useNav();
  const [q, setQ] = useState('');
  const hits = q.trim() ? ALL_ITEMS.filter(i => normalizePlaceText(i[0]).includes(normalizePlaceText(q))) : [];
  return (
    <Screen bg={C.white} topBg={C.green} light active={null}>
      <Header search={q} setSearch={setQ} />
      <Scroll contentStyle={{ alignItems: 'center', paddingTop: z(24) }}>
        {q.trim() ? (
          <View style={{ width: z(340), marginBottom: z(16), gap: z(8) }}>
            {hits.length === 0 ? (
              <Txt s={13} c={C.grey} center>Không tìm thấy loại rác phù hợp với “{q}”.</Txt>
            ) : hits.map(([name, img, group]) => (
              <Press key={name} label={name} onPress={() => nav.go(...itemRoute(name, group))} style={st.searchHit}>
                <Img name={img} style={{ width: z(34), height: z(34), borderRadius: z(17) }} />
                <Txt s={14} w="600" style={{ flex: 1, marginLeft: z(10) }}>{name.replace('\n', ' ')}</Txt>
                <Icon name="chevron-forward" size={18} color={C.green} />
              </Press>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: z(26) }}>
          <BigCard label="Rác tái chế" bg="#3aa6f2" img="sc_recycle" color={C.white} onPress={() => nav.go('wasteGroup', { id: 'recycle' })} />
          <BigCard label="Rác hữu cơ" bg="#eeb1b3" img="sc_leaf" color="#555" onPress={() => nav.go('wasteGroup', { id: 'organic' })} />
        </View>
        <View style={{ flexDirection: 'row', gap: z(26), marginTop: z(26) }}><BigCard label="Rác vô cơ" bg="#b7b29a" img="sc_bulb" color="#555" onPress={() => nav.go('wasteGroup', { id: 'inorganic' })} /><BigCard label="Rác nguy hại" bg="#ffe3dc" img="hb_ic_battery" color="#a3432c" onPress={() => nav.go('wasteGroup', { id: 'hazardous' })} /></View>
        <Img name="bubble_hint" style={{ alignSelf: 'flex-end', marginRight: z(30), marginTop: z(24), width: z(110), height: z(86) }} mode="contain" />
        <Press label="Xem tất cả" onPress={() => nav.go('handbookAll')} style={st.seeAll}>
          <Icon name="apps" size={22} color={C.green} />
          <Txt s={16} w="600">Xem tất cả</Txt>
        </Press><Press label="Hướng dẫn đã lưu" onPress={() => nav.go('handbookList', { saved: true })} style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), padding: z(18) }}><Icon name="bookmark-outline" size={20} color={C.greenDeep} /><Txt s={14} w="600" c={C.greenDeep}>Hướng dẫn đã lưu</Txt></Press>
      </Scroll>
      <Img name="mascot_seed" style={{ position: 'absolute', left: 0, bottom: z(90), width: z(82), height: z(100) }} mode="contain" />
    </Screen>
  );
}

function BigCard({ label, bg, img, color, onPress, big, style }) {
  return (
    <Press label={label} onPress={onPress} style={[st.big, { backgroundColor: bg, width: z(big ? 171 : 150), height: z(big ? 138 : 135) }, style]}>
      <Img name={img} style={{ width: z(62), height: z(62), borderRadius: z(10) }} mode="contain" />
      <Txt s={14} w="700" c={color} style={{ marginTop: z(12) }}>{label}</Txt>
    </Press>
  );
}

// Tất cả (205:8751).
export function HandbookAll() {
  const nav = useNav();
  const [q, setQ] = useState('');
  const items = ALL_ITEMS.filter(i => normalizePlaceText(i[0]).includes(normalizePlaceText(q)));
  const bins = { recycle: 'minibin_green', organic: 'minibin_yellow', inorganic: 'minibin_red', hazardous: 'hb_ic_battery' };
  return (
    <Screen bg="#e6f4e1" topBg={C.green} light active={null}>
      <Header search={q} setSearch={setQ} />
      <Scroll contentStyle={{ paddingHorizontal: z(38) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: z(30) }}>
          {[['recycle', 'Rác tái\nchế'], ['organic', 'Rác hữu\ncơ'], ['inorganic', 'Rác vô\ncơ'], ['hazardous', 'Rác nguy\nhại']].map(([id, label]) => (
            <Press key={id} label={label} onPress={() => nav.go('wasteGroup', { id })} style={{ alignItems: 'center' }}>
              <Img name={bins[id]} style={{ width: z(52), height: z(72) }} mode="contain" />
              <Txt s={15} center>{label}</Txt>
            </Press>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), marginTop: z(16), marginBottom: z(14) }}>
          <Img name="ic_plant" style={{ width: z(44), height: z(40) }} mode="contain" />
          <Txt s={15} center style={{ flex: 1 }}>Hãy để rác vào đúng thùng – Giữ môi trường luôn xanh sạch nhé!</Txt>
        </View>
        {items.length === 0 && <View style={{ paddingVertical: z(30), gap: z(16) }}><Txt s={14} center c={C.grey}>Không tìm thấy vật liệu phù hợp với “{q}”.</Txt><Btn title="Xóa tìm kiếm" onPress={() => setQ('')} h={42} s={13} /></View>}
        {items.map(([name, img, group]) => (
          <ItemRow key={name} name={name} img={img} color={{ recycle: '#327fba', organic: '#66a343', inorganic: '#8c8676', hazardous: '#dc5d41' }[group]} bin={bins[group]}
            onPress={() => nav.go(...itemRoute(name, group))} />
        ))}
      </Scroll>
    </Screen>
  );
}

function ItemRow({ name, img, color, bin, onPress, dim }) {
  return (
    <Press label={name} onPress={onPress} style={[st.itemRow, dim && { opacity: 0.6 }]}>
      <View style={{ width: z(4), height: z(52), borderRadius: 2, backgroundColor: color, marginLeft: z(26) }} />
      <View style={st.itemCircle}><Img name={img} style={{ width: z(56), height: z(56), borderRadius: z(28) }} /></View>
      <Txt s={15} center={!!bin} style={{ flex: 1, marginLeft: z(14) }}>{name}</Txt>
      {bin && <Img name={bin} style={{ width: z(44), height: z(62), marginRight: z(10) }} mode="contain" />}
    </Press>
  );
}

// Nhóm rác (205:9316 / 9169 / 8980) + mở rộng "Cách xử lý" (205:9424 / 9225 / 9072) khi chạm tiêu đề hoặc mục rác.
export function WasteGroup() {
  const nav = useNav();
  const g = WASTE_GROUPS[nav.route.params?.id];
  const [q, setQ] = useState('');
  const [how, setHow] = useState(false);
  const items = (g?.items ?? []).filter(i => normalizePlaceText(i[0]).includes(normalizePlaceText(q)));
  if (!g) return <MissingHandbook title="Không tìm thấy nhóm rác" />;
  return (
    <Screen bg="#e6f4e1" topBg={C.green} light active={null}>
      <Header search={q} setSearch={setQ} onTitlePress={() => nav.go('handbookAll')} />
      <Scroll contentStyle={{ paddingHorizontal: z(38) }}>
        <Press label={g.title} onPress={() => setHow(h => !h)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(10), marginTop: z(22) }}>
          <Img name={g.icon} style={{ width: z(46), height: z(46) }} mode="contain" />
          <Txt s={20} w="600" c="#555">{g.title}</Txt>
          <Icon name={how ? 'caret-down' : 'caret-up'} size={16} color="#555" />
        </Press>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: z(8), marginHorizontal: z(-26) }}>
          <Icon name="checkmark" size={30} color={C.greenText} />
          <Txt s={15} center style={{ flex: 1, marginHorizontal: z(6) }}>{g.intro}</Txt>
          <Img name={g.bin} style={{ width: z(42), height: z(62) }} mode="contain" />
        </View>
        <Press label="Xem cách xử lý nhóm rác" onPress={() => setHow(true)} style={st.howButton}><Icon name="information-circle-outline" size={20} color={C.greenDeep} /><Txt s={14} w="600" c={C.greenDeep}>Cách xử lý nhóm rác này</Txt></Press>
        <View style={{ marginTop: z(20) }}>
          {items.length === 0 && <View style={{ paddingVertical: z(24), gap: z(16) }}><Txt s={14} center c={C.grey}>Không tìm thấy vật liệu trong nhóm này.</Txt><Btn title="Xóa tìm kiếm" onPress={() => setQ('')} h={42} s={13} /></View>}
          {items.map(([name, img, color]) => <ItemRow key={name} name={name} img={img} color={color} onPress={() => { const target = itemRoute(name, nav.route.params.id); target[0] === 'handbookItem' ? nav.go(...target) : setHow(true); }} />)}
        </View>
      </Scroll>
      <Overlay visible={how} onClose={() => setHow(false)} dim="rgba(120,140,120,0.45)">
        <View style={st.how}><Press label="Đóng hướng dẫn" onPress={() => setHow(false)} style={{ position: 'absolute', right: z(10), top: z(10), padding: z(8) }}><Icon name="close" size={20} /></Press>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10) }}>
            <Img name={g.icon} style={{ width: z(44), height: z(44) }} mode="contain" />
            <Txt s={20} w="600" c="#555">{g.title}</Txt>
          </View>
          <Icon name="caret-down" size={16} color="#555" style={{ marginTop: z(4) }} />
          <Txt s={15} w="700" style={{ marginTop: z(10) }}>Cách xử lý:</Txt>
          <ScrollView style={{ alignSelf: 'stretch', marginTop: z(10), maxHeight: z(390) }}>
            {g.how.map(t => <Txt key={t} s={13} style={{ marginBottom: z(4), lineHeight: z(18) }}>•  {t}</Txt>)}
            <Txt s={13} style={{ marginTop: z(14), lineHeight: z(18) }}><Txt s={13} w="700" c={C.greenDeep}>➔ </Txt>{g.example}</Txt>
          </ScrollView>
        </View>
      </Overlay>
    </Screen>
  );
}

// Sổ tay rác dạng danh sách (205:9842).
export function HandbookList() {
  const nav = useNav();
  const store = useStore();
  const [q, setQ] = useState('');
  const [savedOnly, setSavedOnly] = useState(!!nav.route.params?.saved);
  const catalog=useCatalog();
  const items = catalog.knowledge.filter(item => normalizePlaceText(`${item.name} ${item.desc}`).includes(normalizePlaceText(q)) && (!savedOnly || (store.handbookBookmarks ?? []).includes(item.id)));
  return (
    <Screen bg={C.white} topBg={C.green} light active={null}>
      <View style={[st.head, { paddingBottom: z(70) }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: z(64) }}>
          <Press label="Quay lại" onPress={nav.back} style={{ padding: z(6) }}><Icon name="chevron-back" size={24} color={C.white} /></Press>
          <Press label="Sổ tay rác" onPress={() => nav.go('handbook')} style={{ flex: 1 }}>
            <Txt s={30} w="700" c={C.white} style={{ textAlign: 'center' }}>Sổ tay rác</Txt>
          </Press>
          <Press label="Các nhóm rác" onPress={() => nav.go('handbook')} style={{ padding: z(6) }}><Icon name="ellipsis-vertical" size={22} color={C.white} /></Press>
        </View>
      </View>
      <View style={st.introCard}>
        <Img name="mascot_wave" style={{ width: z(62), height: z(70) }} mode="contain" />
        <Txt s={11} c="#555" center style={{ flex: 1 }}>Phân loại rác không chỉ giúp giảm ô nhiễm mà còn giúp tái chế tài nguyên hiệu quả. Hãy chọn loại rác để xem hướng dẫn chi tiết.</Txt>
      </View>
      <Scroll contentStyle={{ paddingHorizontal: z(38), paddingTop: z(70) }} style={{ marginTop: z(-70) }}>
        <SearchBox value={q} onChangeText={setQ} placeholder="Tìm vật liệu trong sổ tay…" style={{ height: z(48), marginBottom: z(16) }} />
        <Press label="Chỉ xem hướng dẫn đã lưu" onPress={() => setSavedOnly(value => !value)} style={[st.howButton, { marginTop: 0, marginBottom: z(18), backgroundColor: savedOnly ? C.green : '#e4f0db' }]}><Icon name={savedOnly ? 'bookmark' : 'bookmark-outline'} size={20} color={savedOnly ? C.white : C.greenDeep} /><Txt s={13} c={savedOnly ? C.white : C.greenDeep}>{savedOnly ? 'Đang xem hướng dẫn đã lưu' : 'Hướng dẫn đã lưu'}</Txt></Press>
        {items.length === 0 && <View style={{ alignItems: 'center', gap: z(16), paddingVertical: z(30) }}><Icon name="book-outline" size={40} color={C.green} /><Txt s={14} center c={C.grey}>{savedOnly ? 'Bạn chưa lưu hướng dẫn phù hợp. Nhấn biểu tượng đánh dấu trong trang chi tiết để lưu.' : 'Không tìm thấy vật liệu phù hợp.'}</Txt><Btn title="Xem tất cả hướng dẫn" onPress={() => { setSavedOnly(false); setQ(''); }} h={42} s={13} /></View>}
        {items.map(h => (
          <Press key={h.id} label={h.name} onPress={() => nav.go('handbookItem', { id: h.id })} style={st.hbRow}>
            <Img name={h.icon} style={{ width: z(46), height: z(46) }} mode="contain" />
            <View style={{ flex: 1, marginLeft: z(8) }}>
              <Txt s={15} w="500">{h.name}</Txt>
              <Txt s={13} c="#888" style={{ marginTop: z(4) }}>{h.desc}</Txt>
            </View>
            <Icon name="chevron-forward" size={22} />
          </Press>
        ))}
      </Scroll>
    </Screen>
  );
}

// Chi tiết vật liệu (205:9909 nhựa, 10358 giấy, 10283 thủy tinh, 10208 hữu cơ, 10133 pin, 10058 áo quần, 9983 carton).
export function HandbookItem() {
  const nav = useNav();
  const store = useStore();
  const catalog=useCatalog();
  const h = catalog.knowledge.find(x => x.id === nav.route.params?.id);
  const [dos, setDos] = useState(true);
  const saved = (store.handbookBookmarks ?? []).includes(h?.id);
  const toggleSaved = () => store.update(s => ({ handbookBookmarks: (s.handbookBookmarks ?? []).includes(h.id) ? s.handbookBookmarks.filter(id => id !== h.id) : [...(s.handbookBookmarks ?? []), h.id] }));
  if (!h) return <MissingHandbook title="Không tìm thấy vật liệu" />;
  const rules = dos ? h.rules : (h.donts ?? h.rules);
  return (
    <Screen bg="#f6fbee" topBg={C.green} light active={null}>
      <View style={{ backgroundColor: C.green }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: z(56), paddingHorizontal: z(16) }}>
          <Press label="Quay lại" onPress={nav.back} style={{ padding: z(6) }}><Icon name="chevron-back" size={24} color={C.white} /></Press>
          <Txt s={30} w="700" c={C.white} style={{ flex: 1, textAlign: 'center' }}>GreenSteps</Txt>
          <Press label={saved ? 'Bỏ lưu hướng dẫn' : 'Lưu hướng dẫn'} onPress={toggleSaved} style={{ padding: z(8) }}><Icon name={saved ? 'bookmark' : 'bookmark-outline'} size={22} color={C.white} /></Press>
          <Press label="Danh sách" onPress={() => nav.go('handbookList')} style={{ padding: z(6) }}><Icon name="ellipsis-vertical" size={22} color={C.white} /></Press>
        </View>
        <Img name={h.img} style={{ width: z(250), height: z(150), alignSelf: 'center' }} mode="contain" />
      </View>
      <View style={st.band}>
        <Txt s={22} w="500" style={{ flex: 1 }}>{h.title}</Txt>
        <Press label={dos ? "Chuyển sang Don'ts" : 'Chuyển sang Dos'} onPress={() => setDos(d => !d)} style={[st.dos, !dos && { flexDirection: 'row-reverse', paddingLeft: z(12), paddingRight: z(4) }]}>
          <View style={[st.dosKnob, !dos && { backgroundColor: '#e05a5a' }]} />
          <Txt s={10} w="600" c={dos ? C.black : '#c62828'}>{dos ? 'Dos' : "Don'ts"}</Txt>
        </Press>
      </View>
      <Scroll contentStyle={{ paddingHorizontal: z(16), paddingTop: z(22) }}>
        <Txt s={12} c={saved ? C.greenDeep : '#6f7d64'} style={{ marginBottom: z(20) }}>{saved ? '✓ Đã lưu hướng dẫn này' : 'Chạm biểu tượng đánh dấu để lưu đọc lại.'}</Txt>
        {rules.map(r => (
          <View key={r} style={{ flexDirection: 'row', gap: z(18), marginBottom: z(22), alignItems: 'flex-start' }}>
            {dos ? <Img name="ic_recycle_small" style={{ width: z(24), height: z(24) }} mode="contain" /> : <Icon name="close-circle" size={24} color="#e05a5a" />}
            <Txt s={14} c="#555" style={{ flex: 1, lineHeight: z(20) }}>{r}</Txt>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: z(10) }}>
          <View style={{ flex: 1, gap: z(22), paddingLeft: z(8) }}>
            {h.tips.map(t => <Txt key={t} s={12} c="#666" style={{ lineHeight: z(17) }}>{t}</Txt>)}
          </View>
          <Img name={h.bin} style={{ width: z(150), height: z(190) }} mode="contain" />
        </View><Txt s={11} center c="#7b856e" style={{ marginTop: z(18), lineHeight: z(17) }}>Màu thùng minh họa theo thiết kế. Hãy làm theo nhãn và hướng dẫn của nơi thu gom.</Txt><Btn title="Tìm điểm thu gom phù hợp" onPress={() => nav.go('map', { category: h.id === 'battery' ? 'hazardous' : h.id === 'organic' ? 'organic' : h.id === 'clothes' ? 'reuse' : 'recycle' })} h={46} s={14} style={{ marginTop: z(22) }} /><Btn title="Phân loại một vật liệu" onPress={() => nav.go('camera', { manual: true })} h={44} s={14} bg="#deedcf" color={C.greenDeep} style={{ marginTop: z(10) }} />
      </Scroll>
    </Screen>
  );
}

const st = StyleSheet.create({
  howButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(8), padding: z(13), backgroundColor: '#d9e9cd', borderRadius: z(12), marginTop: z(18) },
  head: { backgroundColor: C.green, paddingHorizontal: z(16), paddingBottom: z(4) },
  big: { borderRadius: z(15), alignItems: 'center', justifyContent: 'center', ...shadow(6, 8, 0.3) },
  seeAll: { marginTop: z(8), width: z(316), height: z(60), borderRadius: z(5), backgroundColor: C.white, borderWidth: 1, borderColor: '#999', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(14), ...shadow(4, 4, 0.25) },
  itemRow: { flexDirection: 'row', alignItems: 'center', minHeight: z(78), paddingVertical: z(10), borderRadius: z(4), backgroundColor: C.white, marginBottom: z(24), marginHorizontal: z(-12) },
  itemCircle: { width: z(60), height: z(60), borderRadius: z(30), marginLeft: z(20), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#eee' },
  how: { width: z(340), maxWidth: '100%', maxHeight: '90%', borderRadius: z(30), backgroundColor: '#f4f9f2', alignItems: 'center', padding: z(20), paddingBottom: z(40) },
  introCard: { marginTop: z(-60), marginHorizontal: z(26), borderRadius: z(25), backgroundColor: '#f8fbf3', flexDirection: 'row', alignItems: 'center', padding: z(14), gap: z(6), zIndex: 2, ...shadow(4, 8, 0.25) },
  hbRow: { flexDirection: 'row', alignItems: 'center', minHeight: z(98), borderRadius: z(15), borderWidth: 1, borderColor: C.green, backgroundColor: '#f6fbf3', padding: z(10), marginBottom: z(16) },
  band: { flexDirection: 'row', alignItems: 'center', height: z(74), backgroundColor: '#9fd59f', borderTopLeftRadius: z(40), borderTopRightRadius: z(40), marginTop: z(-28), paddingHorizontal: z(26) },
  dos: { flexDirection: 'row', alignItems: 'center', gap: z(8), backgroundColor: C.white, borderRadius: z(20), paddingRight: z(14), paddingLeft: z(4), height: z(28) },
  dosKnob: { width: z(20), height: z(20), borderRadius: z(10), backgroundColor: '#9bd35a' },
  searchHit: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f3fbf1', borderRadius: z(12), borderWidth: 1, borderColor: '#cfe8cb', padding: z(10) },
});
