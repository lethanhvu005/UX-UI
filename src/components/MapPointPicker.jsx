import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from '../primitives';
import { Btn, Icon, Press, Txt } from '../ui';
import { C } from '../theme';
import { RecyclingMap } from './RecyclingMap';
import { DEFAULT_VIEW, shiftCenter } from '../services/mapMath';
import { validCoordinates } from '../services/places';

/** Keep preview and committed camera separate: echoing a live drag into viewport
 * resets the gesture on native devices. Confirmation always reads the latest ref. */
export function MapPointPicker({ title = 'Chọn vị trí thùng rác', viewport, onClose, onConfirm, onManual, locate, locating, confirmTitle = 'Dùng vị trí đã chọn' }) {
  const { height } = useWindowDimensions();
  const initial = validCoordinates(viewport) ? viewport : DEFAULT_VIEW;
  const [position, setPosition] = useState(initial);
  const [preview, setPreview] = useState(initial);
  const [gpsError, setGpsError] = useState('');
  const current = useRef(initial), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const previewCamera = next => { current.current = next; setPreview(next); };
  const commitCamera = next => { previewCamera(next); setPosition(next); };
  const nudge = (dx, dy) => {
    const camera = current.current;
    commitCamera({ ...shiftCenter(camera, camera.zoom, dx, dy), zoom: camera.zoom });
  };
  const confirm = () => onConfirm({
    latitude: Number(current.current.latitude.toFixed(6)),
    longitude: Number(current.current.longitude.toFixed(6)),
  });
  return <View style={[styles.panel, { maxHeight: height - 48 }]}>
    <View style={styles.title}><Txt s={18} w="700" style={{ flex: 1 }}>{title}</Txt><Press label="Đóng" onPress={onClose} style={{ padding: 6 }}><Icon name="close" size={23}/></Press></View>
    <Txt s={11} c="#657d5c" style={styles.instructions}>Kéo bản đồ để đặt tâm đỏ, hoặc chạm vào vị trí muốn chọn. Bạn có thể chọn ngay khi nền đang tải.</Txt>
    <RecyclingMap viewport={position} onCameraMove={previewCamera} onViewportChange={commitCamera} onPick={point => commitCamera({ ...point, zoom: current.current.zoom })} pickMode style={{ height: Math.min(300, Math.max(160, height - 400)), minHeight: 160, flexShrink: 1, borderRadius: 12 }}/>
    <View style={styles.readout}>
      <Txt s={11} c="#476b3e" accessibilityLabel="Tọa độ đang chọn" style={{ flex: 1 }}>{preview.latitude.toFixed(6)}, {preview.longitude.toFixed(6)}</Txt>
      <Txt s={10} c="#75826d">Z{preview.zoom}</Txt>
    </View>
    <View style={styles.nudges}>
      <Txt s={10} c="#75826d" style={{ flex: 1 }}>Dịch điểm</Txt>
      {[['trái', 'arrow-back', 40, 0], ['lên', 'arrow-up', 0, 40], ['xuống', 'arrow-down', 0, -40], ['phải', 'arrow-forward', -40, 0]].map(([label, icon, dx, dy]) => <Press key={label} label={`Dịch điểm ${label}`} onPress={() => nudge(dx, dy)} style={styles.nudge}><Icon name={icon} size={17} color={C.greenDeep}/></Press>)}
    </View>
    <Btn title={confirmTitle} onPress={confirm} s={13} h={42} style={{ marginTop: 10 }}/>
    {locate && <Btn title={locating ? 'Đang lấy GPS…' : 'Dùng GPS của tôi'} disabled={locating} onPress={async () => {
      const coords = await locate();
      if (!mounted.current) return;
      if (coords) { commitCamera({ ...coords, zoom: 16 }); setGpsError(''); }
      else setGpsError('Chưa lấy được GPS. Bạn vẫn có thể kéo hoặc chạm để chọn vị trí.');
    }} s={12} h={36} bg="#e6f1dd" color={C.greenDeep} style={{ marginTop: 7 }}/>}
    {!!gpsError && <Txt s={10} c="#b24335" accessibilityRole="alert" style={{ marginTop: 7, lineHeight: 15 }}>{gpsError}</Txt>}
    {onManual && <Press label="Nhập tọa độ thủ công" onPress={onManual} style={{ paddingTop: 10, paddingBottom: 3 }}><Txt s={11} center c={C.greenDeep}>Nhập tọa độ thủ công</Txt></Press>}
  </View>;
}
const styles = StyleSheet.create({
  panel: { width: '100%', maxWidth: 430, backgroundColor: '#fff', borderRadius: 20, padding: 16 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  instructions: { marginTop: 5, marginBottom: 10, lineHeight: 16 },
  readout: { flexDirection: 'row', alignItems: 'center', marginTop: 9, marginBottom: 7 },
  nudges: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  nudge: { width: 37, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eef5e8', borderRadius: 9 },
});
