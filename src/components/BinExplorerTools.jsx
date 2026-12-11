import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from '../primitives';
import { Btn, Icon, Press, Txt } from '../ui';
import { C } from '../theme';
import { BIN_KINDS, BIN_MATERIALS, getPlaceMaterialIds } from '../services/binCatalog';
import { BinIcon } from './BinIcon';

export const BIN_OBSERVATION_STATUSES = [
  { id: 'available', label: 'Có thể sử dụng', icon: 'checkmark-circle-outline', color: '#377D4A' },
  { id: 'full', label: 'Đầy', icon: 'alert-circle-outline', color: '#AB6E14' },
  { id: 'damaged', label: 'Hỏng', icon: 'construct-outline', color: '#B64E38' },
  { id: 'removed', label: 'Không còn tại đây', icon: 'close-circle-outline', color: '#7B6D83' },
];

export function materialSummary(place) {
  const materials = getPlaceMaterialIds(place);
  return materials.length
    ? `${place.sample ? 'Mẫu: ' : ''}${materials.map(id => BIN_MATERIALS.find(item => item.id === id)?.label).filter(Boolean).join(' · ')}`
    : 'Chưa rõ vật liệu tiếp nhận';
}

export function BinChoice({ label, active, onPress, accessibilityLabel, icon, color }) {
  return <Press label={accessibilityLabel || label} accessibilityState={{ selected: !!active }} onPress={onPress} style={[styles.choice, active && styles.choiceActive]}>
    {icon && <Icon name={icon} size={15} color={active ? '#fff' : color || C.greenDeep} />}
    <Txt s={11} w={active ? '700' : '500'} c={active ? '#fff' : C.greenDeep}>{label}</Txt>
  </Press>;
}

function ModalHeading({ title, onClose }) {
  return <View style={styles.heading}><Txt s={20} w="700" style={{ flex: 1 }}>{title}</Txt><Press label="Đóng" onPress={onClose} style={{ padding: 7 }}><Icon name="close" size={23} /></Press></View>;
}

export function BinFilters({ filters, onApply, onClose, distanceBasis, searchRadius }) {
  const [draft, setDraft] = useState(filters);
  const patch = value => setDraft(previous => ({ ...previous, ...value }));
  const clear = () => setDraft({ kind: 'all', material: 'all', maxDistance: null, sort: 'distance', observedStatus: 'all', category: 'all', savedOnly: false });
  return <View style={styles.modal}>
    <ModalHeading title="Bộ lọc thùng rác" onClose={onClose} />
    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 480 }} contentContainerStyle={{ paddingVertical: 8 }}>
      <Txt s={11} c="#718366" style={{ lineHeight: 17 }}>Lọc các địa điểm đã tải hoặc đã lưu. Đang tìm dữ liệu trong bán kính {searchRadius / 1000} km quanh tâm bản đồ.</Txt>
      <Txt s={13} w="700" style={styles.section}>Loại địa điểm</Txt>
      <View style={styles.choices}><BinChoice label="Tất cả loại" active={draft.kind === 'all'} onPress={() => patch({ kind: 'all' })} />{BIN_KINDS.map(item => <BinChoice key={item.id} {...item} active={draft.kind === item.id} onPress={() => patch({ kind: item.id })} accessibilityLabel={`Loại ${item.label}`} />)}</View>
      <Txt s={13} w="700" style={styles.section}>Vật liệu tiếp nhận</Txt>
      <View style={styles.choices}><BinChoice label="Tất cả vật liệu" active={draft.material === 'all'} onPress={() => patch({ material: 'all', category: 'all' })} />{BIN_MATERIALS.map(item => <BinChoice key={item.id} {...item} active={draft.material === item.id} onPress={() => patch({ material: item.id, category: 'all' })} accessibilityLabel={`Vật liệu ${item.label}`} />)}</View>
      <Txt s={13} w="700" style={styles.section}>Khoảng cách</Txt>
      <Txt s={11} c="#73836A" style={{ marginTop: 4 }}>Đường chim bay từ {distanceBasis.toLocaleLowerCase('vi-VN')}.</Txt>
      <View style={styles.choices}>{[[null, 'Không giới hạn'], [500, '500 m'], [1000, '1 km'], [3000, '3 km'], [5000, '5 km']].map(([value, label]) => <BinChoice key={String(value)} label={label} active={draft.maxDistance === value} onPress={() => patch({ maxDistance: value })} accessibilityLabel={`Khoảng cách ${label}`} />)}</View>
      <Txt s={13} w="700" style={styles.section}>Tình trạng tôi ghi nhận</Txt>
      <Txt s={11} c="#73836A" style={{ marginTop: 4 }}>Ghi nhận riêng, không phải tình trạng trực tiếp.</Txt>
      <View style={styles.choices}><BinChoice label="Mọi ghi nhận" active={draft.observedStatus === 'all'} onPress={() => patch({ observedStatus: 'all' })} />{BIN_OBSERVATION_STATUSES.map(item => <BinChoice key={item.id} {...item} active={draft.observedStatus === item.id} onPress={() => patch({ observedStatus: item.id })} accessibilityLabel={`Lọc ghi nhận ${item.label}`} />)}</View>
      <Txt s={13} w="700" style={styles.section}>Sắp xếp</Txt>
      <View style={styles.choices}><BinChoice label="Khoảng cách gần nhất" active={draft.sort === 'distance'} onPress={() => patch({ sort: 'distance' })} /><BinChoice label="Tên A–Z" active={draft.sort === 'name'} onPress={() => patch({ sort: 'name' })} /><BinChoice label="Chỉ điểm đã lưu" active={draft.savedOnly} onPress={() => patch({ savedOnly: !draft.savedOnly })} /></View>
    </ScrollView>
    <Btn title="Áp dụng bộ lọc" onPress={() => onApply(draft)} style={{ marginTop: 12 }} s={14} />
    <Press label="Đặt lại bộ lọc" onPress={clear} style={{ padding: 13 }}><Txt s={12} w="600" center c={C.greenDeep}>Đặt lại bộ lọc</Txt></Press>
  </View>;
}

export function BinLegend({ onClose }) {
  return <View style={styles.modal}><ModalHeading title="Ký hiệu trên bản đồ" onClose={onClose} /><ScrollView style={{ maxHeight: 490 }} contentContainerStyle={{ paddingVertical: 12, gap: 15 }}>
    {BIN_KINDS.map(item => <View key={item.id} style={styles.legendRow}><BinIcon place={{ kind: item.id }} size={37} /><View style={{ flex: 1 }}><Txt s={13} w="700">{item.label}</Txt><Txt s={11} c="#728469" style={{ lineHeight: 16, marginTop: 3 }}>{item.description}</Txt></View></View>)}
    <View style={styles.legendRow}><View style={styles.cluster}><Txt s={14} w="800" c="#fff">3</Txt></View><View style={{ flex: 1 }}><Txt s={13} w="700">Cụm nhiều địa điểm</Txt><Txt s={11} c="#728469" style={{ lineHeight: 16, marginTop: 3 }}>Chạm số để phóng to. Các điểm trùng vị trí có danh sách để chọn riêng.</Txt></View></View>
    <Txt s={12} c="#677D5B" style={{ lineHeight: 18 }}>Biểu tượng pin, điện tử, lá hoặc áo giúp nhận ra vật liệu đặc biệt. Màu sắc là quy ước của GreenSteps; luôn xem nhãn tại nơi tiếp nhận.</Txt>
    <Txt s={11} c="#728469" style={{ lineHeight: 17 }}>Dấu cảnh báo cạnh thùng là ghi nhận của bạn. Nhãn OpenStreetMap chỉ dữ liệu cộng đồng; nhãn Địa điểm của bạn chỉ điểm tự thêm.</Txt>
    <Txt s={11} c="#8b6a37" style={{ lineHeight: 17 }}>Lớp Điểm mẫu gồm 40 thùng minh họa tại Đà Nẵng, tập trung quanh VKU và Ngũ Hành Sơn. Tọa độ và vật liệu chỉ dùng thử tính năng, chưa xác minh ngoài thực tế. Bật/tắt lớp bằng nút Điểm mẫu; điểm mẫu đã lưu vẫn xem được trong mục Đã lưu.</Txt>
  </ScrollView><Btn title="Đã hiểu" onPress={onClose} s={14} /></View>;
}

export function ObservationBadge({ observation, compact = false }) {
  const status = BIN_OBSERVATION_STATUSES.find(item => item.id === observation?.status);
  if (!status) return null;
  const date = new Date(observation.observedAt);
  return <View style={[styles.observationBadge, { backgroundColor: `${status.color}13` }]}><Icon name={status.icon} size={14} color={status.color} /><Txt s={10} c={status.color} style={{ flexShrink: 1 }}>Bạn ghi nhận: {status.label}{!compact && !Number.isNaN(date.getTime()) ? ` · ${date.toLocaleString('vi-VN')}` : ''}</Txt></View>;
}

export function BinObservationEditor({ observation, onSave }) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState(observation?.status || 'available');
  const [note, setNote] = useState(observation?.note || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { setStatus(observation?.status || 'available'); setNote(observation?.note || ''); }, [observation?.status, observation?.note]);
  const save = async clear => {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const failure = await onSave(clear ? null : { status, note: note.trim().slice(0, 400), observedAt: new Date().toISOString() });
      if (failure) setMessage(failure);
      else { setExpanded(false); setMessage(clear ? 'Đã xóa ghi nhận của bạn.' : 'Đã lưu ghi nhận riêng của bạn.'); }
    } catch { setMessage('Chưa lưu được ghi nhận. Hãy thử lại.'); }
    finally { setBusy(false); }
  };
  return <View style={styles.observationPanel}>
    <View style={styles.heading}><Icon name="clipboard-outline" size={18} color={C.greenDeep} /><Txt s={14} w="700" style={{ flex: 1 }}>Tình trạng tôi ghi nhận</Txt></View>
    <Txt s={11} c="#73836A" style={{ marginTop: 6, lineHeight: 17 }}>Ghi lại điều bạn nhìn thấy tại đây. Chỉ lưu trên thiết bị, không cập nhật cho người khác.</Txt>
    {observation ? <><ObservationBadge observation={observation} />{!!observation.note && <Txt s={12} style={{ marginTop: 5, lineHeight: 18 }}>{observation.note}</Txt>}</> : <Txt s={12} c="#718366" style={{ marginTop: 10 }}>Bạn chưa ghi nhận tình trạng địa điểm này.</Txt>}
    {expanded && <>
      <View style={styles.choices}>{BIN_OBSERVATION_STATUSES.map(item => <BinChoice key={item.id} {...item} active={status === item.id} onPress={() => setStatus(item.id)} accessibilityLabel={`Ghi nhận ${item.label}`} />)}</View>
      <TextInput accessibilityLabel="Ghi chú tình trạng thùng rác" value={note} onChangeText={setNote} placeholder="Ví dụ: đã đầy vào chiều nay…" maxLength={400} multiline style={styles.input} />
      <Btn title={busy ? 'Đang lưu…' : 'Lưu ghi nhận tình trạng'} onPress={() => save(false)} disabled={busy} s={12} h={40} style={{ marginTop: 10 }} />
    </>}
    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 11 }}>
      <Press label={expanded ? 'Hủy ghi nhận tình trạng' : 'Ghi nhận tình trạng'} onPress={() => { setStatus(observation?.status || 'available'); setNote(observation?.note || ''); setExpanded(!expanded); setMessage(''); }} disabled={busy} style={{ paddingVertical: 6 }}><Txt s={12} w="700" c={C.greenDeep}>{expanded ? 'Hủy' : observation ? 'Cập nhật ghi nhận' : 'Ghi nhận tình trạng'}</Txt></Press>
      {!!observation && <Press label="Xóa ghi nhận tình trạng" onPress={() => save(true)} disabled={busy} style={{ paddingVertical: 6 }}><Txt s={12} c="#9C5145">Xóa ghi nhận</Txt></Press>}
    </View>
    {!!message && <Txt s={11} c={C.greenDeep} accessibilityLiveRegion="polite" style={{ marginTop: 6 }}>{message}</Txt>}
  </View>;
}

const styles = StyleSheet.create({
  modal: { width: '100%', maxWidth: 430, maxHeight: '96%', backgroundColor: '#fff', borderRadius: 22, padding: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { marginTop: 18 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 9, backgroundColor: '#E8F2E1' },
  choiceActive: { backgroundColor: C.greenDeep },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cluster: { width: 37, height: 37, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.greenDeep, borderWidth: 3, borderColor: '#D3E5CC' },
  observationPanel: { marginTop: 16, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#DCE8D4', padding: 14 },
  observationBadge: { marginTop: 8, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 8, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5 },
  input: { backgroundColor: '#F6FAF2', borderRadius: 10, borderWidth: 1, borderColor: '#D8E5CF', padding: 11, marginTop: 10, color: '#20311D', fontSize: 13, minHeight: 70, textAlignVertical: 'top' },
});
