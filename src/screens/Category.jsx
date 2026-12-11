import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from '../primitives';
import { C, z, shadow } from '../theme';
import { Btn, Icon, Img, Press, Screen, Scroll, Txt } from '../ui';
import { useNav } from '../nav';
import { loadAppData } from '../database';
import { groups as fallback, nextGroup } from '../groups';

// "Các loại … phổ biến" (205:15795, 16009, 15941, 15869). Dữ liệu đọc từ SQLite.
let cache = null;
export function Category() {
  const nav = useNav();
  const [groups, setGroups] = useState(cache);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (cache && !attempt) return;
    let active = true;
    setError('');
    loadAppData().then(data => {
      if (!Array.isArray(data.groups) || !data.groups.length) throw new Error('empty_data');
      cache = data.groups;
      if (active) setGroups(data.groups);
    }).catch(() => {
      if (active) { setGroups(fallback); setError('Đang hiển thị dữ liệu có sẵn vì chưa đọc được cơ sở dữ liệu.'); }
    });
    return () => { active = false; };
  }, [attempt]);
  const group = groups?.find(g => g.id === nav.route.params?.id);
  const next = group && nextGroup[group.id];
  return (
    <Screen active="home" topBg={C.green} light>
      <View style={st.greenTop} />
      <View style={st.header}>
        <Press label="Quay lại" onPress={nav.back} style={{ padding: z(4) }}><Icon name="chevron-back" size={28} color={C.white} /></Press>
        <Txt s={22} w="600" c={C.white} numberOfLines={1} style={{ flex: 1, marginLeft: z(4) }}>{group?.title ?? 'Phân loại rác'}</Txt>
        <Press label="Sổ tay rác" onPress={() => nav.go('handbookList')} style={{ padding: z(4) }}><Icon name="book-outline" size={24} color={C.white} /></Press>
      </View>
      {!groups ? <View style={{ alignItems: 'center', gap: z(12), marginTop: z(70) }}><ActivityIndicator color={C.green} accessibilityLabel="Đang tải nhóm rác" /><Txt s={14} c={C.grey}>Đang tải nhóm rác…</Txt></View> : !group ? <View style={{ padding: z(28), alignItems: 'center', gap: z(18), marginTop: z(70) }}><Icon name="leaf-outline" size={48} color={C.green} /><Txt s={21} w="700" center>Không tìm thấy nhóm rác</Txt><Txt s={14} c={C.grey} center>Nhóm được chọn không có trong sổ tay hiện tại.</Txt><Btn title="Mở sổ tay rác" onPress={() => nav.replace('handbook')} h={44} s={14} /></View> : (
        <Scroll contentStyle={{ paddingHorizontal: z(19), paddingTop: z(4) }}>
          {error ? <View style={{ backgroundColor: '#fff5df', padding: z(12), borderRadius: z(12), marginBottom: z(15) }}><Txt s={12} c="#8b6b30">{error}</Txt><Press label="Thử tải dữ liệu nhóm rác lại" onPress={() => setAttempt(value => value + 1)} style={{ paddingVertical: z(8) }}><Txt s={12} w="700" c={C.greenDeep}>Thử tải lại</Txt></Press></View> : null}
          {group.items.map(([name, time, img, progress]) => (
            <View key={name} style={st.card}>
              <Img name={img} style={{ width: z(98), height: z(90) }} mode="contain" />
              <View style={{ flex: 1, marginLeft: z(14) }}>
                <Txt s={22} w="600" numberOfLines={2}>{name}</Txt>
                <Txt s={14} w="600" style={{ marginTop: z(8) }}>{time}</Txt>
                <View style={st.track}><View style={[st.bar, { width: `${Math.max(0, Math.min(100, Number(progress) || 0))}%` }]} /></View>
              </View>
            </View>
          ))}
          <Txt s={11} c="#7b856f" style={{ lineHeight: z(17), marginBottom: z(16) }}>Thời gian phân hủy và thanh minh họa là nội dung tham khảo của thiết kế; thực tế phụ thuộc vật liệu và môi trường.</Txt>
          <Txt s={20} w="600" style={{ marginTop: z(10) }}>{group.noteTitle}</Txt>
          <View style={{ paddingLeft: z(group.id === 'medical' ? 22 : 28), marginTop: z(10), gap: z(2) }}>
            {group.notes.map(n => (
              <Txt key={n} s={15} w="500" style={{ lineHeight: z(21) }}>{group.id === 'medical' ? `•  ${n}` : n}</Txt>
            ))}
          </View>
          {next && (
            <Press label={next.label} onPress={() => nav.replace('category', { id: next.to })} style={[st.next, { backgroundColor: group.color, shadowColor: group.color }]}>
              <Img name={next.icon} style={{ width: z(40), height: z(40) }} mode="contain" />
              <Txt s={15} w="600" c={C.white}>{next.label}</Txt>
            </Press>
          )}
        </Scroll>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  greenTop: { position: 'absolute', top: 0, left: 0, right: 0, height: z(100), backgroundColor: C.green },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(16), height: z(56) },
  card: { flexDirection: 'row', alignItems: 'center', minHeight: z(110), paddingVertical: z(12), borderRadius: z(15), backgroundColor: C.greenLight, paddingHorizontal: z(14), marginBottom: z(18), ...shadow(4, 6, 0.2) },
  track: { alignSelf: 'flex-end', marginTop: z(8), width: z(100), height: z(10), borderRadius: z(5), backgroundColor: C.greenSoft, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: z(5), backgroundColor: C.green },
  next: { alignSelf: 'center', marginTop: z(26), height: z(50), minWidth: z(220), borderRadius: z(30), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: z(8), paddingHorizontal: z(20), shadowOpacity: 0.5, shadowRadius: 4, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
});
