import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, Image, Linking, Platform, ScrollView, StyleSheet, TextInput, View } from '../primitives';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from '../primitives';
import { C, z, shadow } from '../theme';
import { Btn, Congrats, Icon, Img, Overlay, Press, Screen, Scroll, Txt, YellowText } from '../ui';
import { useNav, useStore } from '../nav';
import { persistMedia } from '../services/media';
import { materialFor, newScanId, parseWeight, SCAN_MATERIALS } from '../services/scanning';
import { recognizeWastePhoto } from '../services/wasteRecognition';

// Scan introduction (205:9581). Original Figma artwork and green card retained.
export function ScanIntro() {
  const nav = useNav();
  const store = useStore();
  const recent = (store.scans ?? []).slice(0, 3);
  return (
    <Screen bg={C.white} topBg="#eef6fb" active={null}>
      <View style={st.introHead}>
        <Img name="scan_leaf" style={{ position: 'absolute', left: 0, top: z(-20), width: z(75), height: z(115) }} />
        <Press label="Quay lại" onPress={nav.back} style={{ padding: z(8), marginLeft: z(14) }}><Icon name="chevron-back" size={24} /></Press>
        <Txt s={26} w="700" style={{ flex: 1, textAlign: 'center' }}>Scan your item</Txt>
        <Press label="Sổ tay rác" onPress={() => nav.go('handbookList')} style={{ padding: z(10) }}><Icon name="book-outline" size={23} /></Press>
      </View>
      <Scroll>
        <View style={st.scanCard}>
          <Icon name="scan-helper" mc size={130} color="#214a29" />
          <Btn title="Scan your waste" onPress={() => nav.go('camera')} h={58} radius={30} s={16} style={{ width: '84%', marginTop: z(30), ...shadow(4, 6, 0.2) }} />
          <Press label="Chọn loại rác thủ công" onPress={() => nav.go('camera', { manual: true })} style={{ padding: z(14) }}><Txt s={14} w="600" c={C.greenDeep}>Chọn loại rác thủ công</Txt></Press>
        </View>
        <View style={st.bubble}>
          <Txt s={14} center>Chụp hoặc chọn ảnh, nhấn Quét để nhận diện và xem hướng dẫn phân loại.</Txt>
          <View style={st.bubbleTail} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: z(34), marginTop: z(24), gap: z(14) }}>
          <Img name="mascot_bin" style={{ width: z(52), height: z(66) }} mode="contain" />
          <Txt s={12} c="#51624e" style={{ flex: 1, lineHeight: z(18) }}>Ảnh được gửi tới Google Gemini khi bạn nhấn Quét. Bạn kiểm tra kết quả và xác nhận trước khi lưu.</Txt>
        </View>
        {recent.length > 0 && <View style={{ marginHorizontal: z(24), marginTop: z(26) }}>
          <Txt s={18} w="700" c={C.greenDeep}>Lần phân loại gần đây</Txt>
          {recent.map(scan => {
            const material = materialFor(scan.materialId);
            if (!material) return null;
            return <Press key={scan.id} label={`Xem ${scan.label || material.name}`} onPress={() => nav.go('scanResult', { scanId: scan.id, materialId: scan.materialId, imageUri: scan.imageUri, weightKg: scan.weightKg, recognition: scan.recognition, source: 'history' })} style={st.recentRow}>
              <Img name={material.img} style={{ width: z(44), height: z(44), borderRadius: z(8) }} />
              <View style={{ flex: 1 }}><Txt s={14} w="600">{scan.recognition?.result?.status === 'identified' && scan.recognition.result.materialId === scan.materialId ? scan.recognition.result.itemName || material.name : material.name}</Txt><Txt s={11} c="#687766" style={{ marginTop: z(3) }}>{material.categoryLabel}{scan.weightKg ? ` · ${scan.weightKg} kg` : ''}</Txt></View>
              <Icon name="checkmark-circle" size={20} color={C.green} /><Icon name="chevron-forward" size={18} color="#888" />
            </Press>;
          })}
        </View>}
      </Scroll>
    </Screen>
  );
}

// A photo is uploaded only after an explicit scan action. Each request belongs
// to the current photo; cancelling, leaving, or replacing it invalidates results.
export function Camera() {
  const nav = useNav();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [state, setState] = useState(nav.route.params?.manual ? 'choose' : 'aim');
  const [photo, setPhoto] = useState(null);
  const imageUri = photo?.uri ?? null;
  const [source, setSource] = useState(nav.route.params?.manual ? 'manual' : 'camera');
  const [flash, setFlash] = useState(false);
  const [facing, setFacing] = useState('back');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [recognition, setRecognition] = useState(null);
  const [error, setError] = useState('');
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background');
  const [cameraFailed, setCameraFailed] = useState(false);
  const [filter, setFilter] = useState('');
  const camera = useRef(null);
  const mounted = useRef(true);
  const operation = useRef(false);
  const scanId = useRef(newScanId());
  const recognitionRequest = useRef(null);
  const recognitionVersion = useRef(0);
  const abortRecognition = () => {
    recognitionVersion.current += 1;
    recognitionRequest.current?.abort();
    recognitionRequest.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', next => {
      setAppActive(next === 'active');
      if (next !== 'active') {
        setReady(false);
        if (recognitionRequest.current) {
          abortRecognition(); setAnalyzing(false); setState('preview');
          setError('Đã dừng nhận diện khi rời ứng dụng. Nhấn Quét để thử lại.');
        }
      }
      if (next === 'active') getPermission?.().catch(() => {});
    });
    return () => { mounted.current = false; abortRecognition(); sub.remove(); };
  }, [getPermission]);
  const choose = (asset, method) => {
    if (!mounted.current) return;
    abortRecognition();
    scanId.current = newScanId();
    setPhoto(asset?.uri ? { uri: asset.uri, width: asset.width, height: asset.height } : null);
    setSource(method); setRecognition(null); setAnalyzing(false);
    setState(asset?.uri ? 'preview' : 'choose');
    setFilter(''); setError(''); setFlash(false); setReady(false);
  };
  const returnToCamera = () => {
    abortRecognition(); setAnalyzing(false); setState('aim'); setReady(false); setError('');
  };
  const chooseManually = () => {
    abortRecognition(); setAnalyzing(false); setState('choose'); setFilter(''); setError('');
  };
  const cancelRecognition = () => {
    abortRecognition(); setAnalyzing(false); setState('preview');
    setError('Đã dừng nhận diện. Bạn có thể quét lại hoặc chọn vật liệu thủ công.');
  };
  const allowCamera = async () => {
    setError('');
    try {
      if (permission && !permission.canAskAgain && !permission.granted) await Linking.openSettings();
      else {
        const result = await requestPermission();
        if (!result.granted && mounted.current) setError('Bạn vẫn có thể chọn ảnh hoặc phân loại thủ công khi không cấp quyền camera.');
      }
    } catch { if (mounted.current) setError('Không mở được quyền camera. Bạn có thể chọn ảnh từ thư viện.'); }
  };
  const pickImage = async () => {
    if (operation.current) return;
    abortRecognition(); setAnalyzing(false);
    if (state === 'scanning') setState('preview');
    operation.current = true; setBusy(true); setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85, selectionLimit: 1 });
      if (!result.canceled && result.assets?.[0]?.uri) choose(result.assets[0], 'gallery');
    } catch { if (mounted.current) setError('Không mở được thư viện ảnh. Kiểm tra quyền truy cập ảnh trong Cài đặt hoặc thử chọn thủ công.'); }
    finally { operation.current = false; if (mounted.current) setBusy(false); }
  };
  const shoot = async () => {
    if (operation.current || !ready || !camera.current) return;
    operation.current = true; setBusy(true); setError('');
    try {
      const result = await camera.current.takePictureAsync({ quality: 0.85, skipProcessing: false });
      if (result?.uri) choose(result, 'camera');
      else throw new Error('empty_photo');
    } catch { if (mounted.current) setError('Chưa chụp được ảnh. Giữ máy ổn định rồi thử lại, hoặc chọn ảnh có sẵn.'); }
    finally { operation.current = false; if (mounted.current) setBusy(false); }
  };
  const scanPhoto = async () => {
    if (!photo?.uri || operation.current || recognitionRequest.current) return;
    const controller = new AbortController();
    const version = ++recognitionVersion.current;
    const requestId = `${scanId.current}:${version}`;
    recognitionRequest.current = controller;
    setAnalyzing(true); setState('scanning'); setRecognition(null); setError('');
    try {
      const response = await recognizeWastePhoto(photo, { signal: controller.signal, requestId });
      if (!mounted.current || controller.signal.aborted || version !== recognitionVersion.current) return;
      const next = recognitionSnapshot(response);
      if (!next) throw new Error('invalid_recognition');
      setRecognition(next);
      const recognizedMaterial = materialFor(next.result.materialId);
      if (next.result.status === 'identified' && next.result.confidence !== 'low' && recognizedMaterial) {
        recognitionRequest.current = null; setAnalyzing(false);
        nav.replace('scanResult', { scanId: scanId.current, materialId: recognizedMaterial.id, imageUri: photo.uri, source, recognition: next });
      } else setState('review');
    } catch (cause) {
      if (!mounted.current || controller.signal.aborted || version !== recognitionVersion.current) return;
      setState('preview');
      setError(cause?.name === 'WasteRecognitionError' ? cause.message : 'Chưa nhận diện được ảnh. Bạn có thể thử lại hoặc chọn vật liệu thủ công.');
    } finally {
      if (recognitionRequest.current === controller) {
        recognitionRequest.current = null;
        if (mounted.current) setAnalyzing(false);
      }
    }
  };
  const confirmMaterial = material => {
    abortRecognition();
    nav.replace('scanResult', { scanId: scanId.current, materialId: material.id, imageUri, source, recognition });
  };
  const normalizedFilter = filter.toLocaleLowerCase('vi').trim();
  const materials = SCAN_MATERIALS.filter(item => `${item.name} ${item.categoryLabel}`.toLocaleLowerCase('vi').includes(normalizedFilter));
  const cameraAvailable = permission?.granted && !cameraFailed;
  const previewVisible = ['preview', 'scanning', 'review'].includes(state);
  return (
    <View style={{ flex: 1, backgroundColor: '#15341f' }}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} />
      <View style={{ flex: 1, overflow: 'hidden' }}>
        {state === 'aim' && cameraAvailable && appActive ? <CameraView key={facing} ref={camera} style={StyleSheet.absoluteFill} facing={facing} flash={flash ? 'on' : 'off'} onCameraReady={() => setReady(true)} onMountError={() => { setCameraFailed(true); setReady(false); setError('Camera hiện không khả dụng. Chọn ảnh hoặc phân loại thủ công để tiếp tục.'); }} /> :
          imageUri ? <Image source={{ uri: imageUri }} resizeMode="contain" style={StyleSheet.absoluteFill} onError={() => setError('Ảnh không còn khả dụng. Chọn ảnh khác hoặc chọn loại vật liệu thủ công.')} /> : <Img name="cam_bg" style={[StyleSheet.absoluteFill, { opacity: 0.18 }]} />}
        <View style={st.camTop}>
          <Press label="Quay lại" onPress={() => { abortRecognition(); nav.back(); }} style={st.cameraControl}><Icon name="arrow-back" size={26} color={C.white} /></Press>
          <View style={{ flex: 1 }} />
          {state === 'aim' && cameraAvailable && <Press label={flash ? 'Tắt đèn flash' : 'Bật đèn flash'} onPress={() => setFlash(f => !f)} style={st.cameraControl}><Icon name={flash ? 'flash' : 'flash-off'} size={23} color={flash ? '#f2e600' : C.white} /></Press>}
          <Press label="Sổ tay rác" onPress={() => { abortRecognition(); nav.go('handbookList'); }} style={st.cameraControl}><Icon name="book-outline" size={23} color={C.white} /></Press>
        </View>
        {state === 'aim' && !cameraAvailable && <ScrollView contentContainerStyle={st.permissionContent}>
          <Icon name="camera-outline" size={68} color={C.white} />
          <Txt s={23} w="700" c={C.white} center style={{ marginTop: z(18) }}>Chụp ảnh vật cần phân loại</Txt>
          <Txt s={14} c="#e3efdf" center style={{ marginTop: z(12), lineHeight: z(21) }}>Cho phép camera để chụp ảnh. Bạn cũng có thể chọn ảnh có sẵn hoặc chọn vật liệu trực tiếp.</Txt>
          {!cameraFailed && <Btn title={permission && !permission.canAskAgain ? 'Mở cài đặt camera' : 'Cho phép camera'} onPress={allowCamera} h={48} style={{ marginTop: z(24), width: '100%' }} />}
          {cameraFailed && <Btn title="Thử mở lại camera" onPress={() => { setCameraFailed(false); setReady(false); setError(''); }} h={48} style={{ marginTop: z(24), width: '100%' }} />}
          <Btn title="Chọn ảnh từ thư viện" onPress={pickImage} disabled={busy} h={46} bg="#e5f3df" color={C.greenDeep} style={{ marginTop: z(12), width: '100%' }} />
          <Press label="Chọn loại rác thủ công" onPress={() => choose(null, 'manual')} disabled={busy} style={{ padding: z(20) }}><Txt s={14} w="600" c={C.white}>Chọn loại rác thủ công</Txt></Press>
        </ScrollView>}
        {state === 'aim' && cameraAvailable && <>
          <View pointerEvents="none" style={st.viewFinder}><View style={st.finderCorner} /><View style={[st.finderCorner, { right: 0, left: undefined, transform: [{ rotate: '90deg' }] }]} /><View style={[st.finderCorner, { bottom: 0, top: undefined, transform: [{ rotate: '-90deg' }] }]} /><View style={[st.finderCorner, { right: 0, left: undefined, bottom: 0, top: undefined, transform: [{ rotate: '180deg' }] }]} /></View>
          <Txt s={13} c={C.white} center style={{ position: 'absolute', bottom: z(160), left: z(28), right: z(28), backgroundColor: 'rgba(0,0,0,.45)', padding: z(10), borderRadius: z(12) }}>Đặt một vật vào giữa khung. Chụp ảnh rồi nhấn Quét để nhận diện.</Txt>
          <View style={st.camBottom}>
            <Press label="Chọn ảnh từ thư viện" onPress={pickImage} disabled={busy} style={st.cameraControl}><Icon name="images-outline" size={30} color={C.white} /></Press>
            <Press label="Chụp ảnh" onPress={shoot} disabled={busy || !ready} style={[st.shutter, (busy || !ready) && { opacity: 0.45 }]}>{busy && <ActivityIndicator color={C.green} />}</Press>
            <Press label="Đổi camera" onPress={() => { setReady(false); setFacing(f => f === 'back' ? 'front' : 'back'); }} disabled={busy} style={st.cameraControl}><Icon name="camera-reverse-outline" size={32} color={C.white} /></Press>
          </View>
          <Press label="Không chụp, chọn thủ công" onPress={() => choose(null, 'manual')} disabled={busy} style={{ position: 'absolute', alignSelf: 'center', bottom: z(12), padding: z(8) }}><Txt s={12} c={C.white}>Chọn thủ công</Txt></Press>
        </>}
        {error && state === 'aim' ? <View accessibilityRole="alert" style={st.errorBanner}><Txt s={13} c="#7b2a17" center>{error}</Txt></View> : null}
      </View>
      <SafeAreaView edges={['bottom']} />
      <Overlay visible={previewVisible} onClose={analyzing ? cancelRecognition : returnToCamera} dim="rgba(0,0,0,0.48)">
        <View style={st.chooseCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10) }}>
            <Txt s={21} w="700" c={C.greenDeep} style={{ flex: 1 }}>{analyzing ? 'Đang nhận diện' : state === 'review' ? 'Kiểm tra lại vật cần quét' : 'Quét nhận diện rác'}</Txt>
            <Press label={analyzing ? 'Đóng ảnh và dừng nhận diện' : 'Đóng ảnh xem trước'} onPress={analyzing ? cancelRecognition : returnToCamera} disabled={busy} style={{ padding: z(8) }}><Icon name="close" size={22} /></Press>
          </View>
          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: z(8) }}>
            {imageUri && <Image source={{ uri: imageUri }} style={st.previewThumb} resizeMode="contain" />}
            {analyzing ? <View accessibilityRole="progressbar" accessibilityLabel="Đang nhận diện ảnh" style={st.recognitionProgress}><ActivityIndicator size="large" color={C.green} /><Txt s={14} center style={{ marginTop: z(12), lineHeight: z(21) }}>Đang xem ảnh và tìm cách phân loại phù hợp…</Txt></View> : recognition ? <>
              <Txt s={14} w="600" style={{ marginTop: z(12), lineHeight: z(21) }}>{recognition.result.status === 'not_waste' ? 'Ảnh chưa cho thấy rác cần phân loại.' : 'Chưa đủ thông tin để chọn vật liệu chính xác.'}</Txt>
              <RecognitionDetails recognition={recognition} showItem />
            </> : <Txt s={13} c="#586653" style={{ marginTop: z(12), lineHeight: z(19) }}>Để một vật rõ trong ảnh, đủ ánh sáng và ít vật che khuất.</Txt>}
            {error ? <Txt s={12} c="#a73d27" accessibilityRole="alert" style={{ marginTop: z(10), lineHeight: z(18) }}>{error}</Txt> : null}
            <Txt s={11} c="#687766" center style={{ marginTop: z(12), lineHeight: z(17) }}>Ảnh được gửi tới Google Gemini khi bạn nhấn Quét. Bạn xác nhận kết quả trước khi lưu.</Txt>
          </ScrollView>
          {analyzing ? <Btn title="Dừng nhận diện" onPress={cancelRecognition} bg="#e5f3df" color={C.greenDeep} h={46} s={14} style={{ marginTop: z(12) }} /> : <Btn title={recognition || error ? 'Quét lại' : 'Quét nhận diện'} onPress={scanPhoto} disabled={busy || !imageUri} h={48} s={15} icon={<Icon name="scan-outline" size={20} color={C.white} />} style={{ marginTop: z(12) }} />}
          <View style={st.previewActions}><Press label="Chọn ảnh khác" onPress={pickImage} disabled={busy} style={st.previewAction}><Txt s={12} w="600" c={C.greenDeep} center>{busy ? 'Đang mở…' : 'Chọn ảnh khác'}</Txt></Press><Press label="Chụp lại ảnh" onPress={returnToCamera} disabled={busy} style={st.previewAction}><Txt s={12} w="600" c={C.greenDeep} center>Chụp lại</Txt></Press></View>
          <Press label="Chọn loại rác thủ công" onPress={chooseManually} disabled={busy} style={{ padding: z(12) }}><Txt s={13} c={C.greenDeep} center>Chọn vật liệu thủ công</Txt></Press>
        </View>
      </Overlay>
      <Overlay visible={state === 'choose'} onClose={() => { setState(imageUri ? 'preview' : 'aim'); setReady(false); setError(''); }} dim="rgba(0,0,0,0.42)">
        <View style={st.chooseCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(10) }}>
            <Txt s={21} w="700" c={C.greenDeep} style={{ flex: 1 }}>Vật này làm từ gì?</Txt>
            <Press label="Đóng chọn vật liệu" onPress={() => { setState(imageUri ? 'preview' : 'aim'); setReady(false); setError(''); }} style={{ padding: z(8) }}><Icon name="close" size={22} /></Press>
          </View>
          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: z(6) }}>
            {imageUri && <Image source={{ uri: imageUri }} style={st.photoThumb} resizeMode="cover" />}
            <Txt s={13} c="#586653" style={{ marginTop: z(10), lineHeight: z(19) }}>Chọn vật liệu bạn nhìn thấy để nhận hướng dẫn phù hợp.</Txt>
            {error ? <Txt s={12} c="#a73d27" accessibilityRole="alert" style={{ marginTop: z(8) }}>{error}</Txt> : null}
            <TextInput value={filter} onChangeText={setFilter} placeholder="Tìm nhựa, giấy, pin…" placeholderTextColor="#81917c" style={st.searchInput} accessibilityLabel="Tìm loại vật liệu" />
            {materials.map(item => <Press key={item.id} label={`Chọn ${item.name}`} onPress={() => confirmMaterial(item)} disabled={busy} style={st.materialRow}>
              <Img name={item.img} style={{ width: z(44), height: z(44), borderRadius: z(9) }} />
              <View style={{ flex: 1 }}><Txt s={15} w="600">{item.name}</Txt><Txt s={11} c="#687a60" style={{ marginTop: z(3) }}>{item.categoryLabel}</Txt></View><Icon name="chevron-forward" size={20} color={C.greenDeep} />
            </Press>)}
            {materials.length === 0 && <View style={{ padding: z(20) }}><Txt s={14} center>Chưa tìm thấy vật liệu phù hợp.</Txt><Press label="Mở sổ tay rác" onPress={() => nav.replace('handbookList')} style={{ padding: z(15) }}><Txt s={14} center c={C.greenDeep}>Tra cứu trong sổ tay rác</Txt></Press></View>}
          </ScrollView>
          <Press label="Chọn ảnh khác" onPress={pickImage} disabled={busy} style={{ paddingTop: z(14), paddingBottom: z(6) }}><Txt s={13} c={C.greenDeep} center>{busy ? 'Đang mở thư viện…' : imageUri ? 'Chọn ảnh khác' : 'Thêm ảnh từ thư viện'}</Txt></Press>
        </View>
      </Overlay>
    </View>
  );
}

// Persist only the small public recognition record, never an upload payload.
function recognitionSnapshot(value) {
  const result = value?.result;
  if (!['gemini', 'trained-model'].includes(value?.provider) || !result || !['identified', 'uncertain', 'not_waste'].includes(result.status)) return null;
  const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
  const lines = (value, count) => Array.isArray(value) ? value.filter(line => typeof line === 'string').map(line => text(line, 300)).filter(Boolean).slice(0, count) : [];
  return {
    requestId: text(value.requestId, 100), provider: value.provider, model: text(value.model, 100),
    result: {
      status: result.status, itemName: text(result.itemName, 120), materialId: materialFor(result.materialId) ? result.materialId : 'unknown',
      confidence: ['high', 'medium', 'low'].includes(result.confidence) ? result.confidence : 'low',
      reason: text(result.reason, 600), instructions: lines(result.instructions, 5), warnings: lines(result.warnings, 4),
    },
  };
}

function RecognitionDetails({ recognition, showItem = false, showInstructions = true }) {
  if (!recognition) return null;
  const result = recognition.result;
  return <View style={st.aiDetails}>
    <Txt s={12} w="600" c={C.greenDeep}>{recognition.provider === 'gemini' ? 'Gợi ý từ Gemini' : 'Gợi ý từ mô hình nhận diện'}</Txt>
    {showItem && !!result.itemName && <Txt s={17} w="700" style={{ marginTop: z(7) }}>{result.itemName}</Txt>}
    {!!result.reason && <Txt s={13} style={{ marginTop: z(8), lineHeight: z(20) }}>{result.reason}</Txt>}
    {showInstructions && result.instructions.map((line, index) => <Txt key={`step-${index}`} s={13} style={{ marginTop: z(7), lineHeight: z(20) }}>{index + 1}. {line}</Txt>)}
    {showInstructions && result.warnings.map((line, index) => <Txt key={`warning-${index}`} s={12} c="#9d3d22" style={{ marginTop: z(8), lineHeight: z(19) }}>Lưu ý: {line}</Txt>)}
    <Txt s={11} c="#687766" style={{ marginTop: z(10), lineHeight: z(17) }}>{result.confidence === 'low' ? 'Ảnh chưa đủ rõ; hãy kiểm tra lại vật liệu hoặc chụp ảnh khác.' : 'Kết quả AI là gợi ý. Kiểm tra vật liệu và nhãn tiếp nhận trước khi lưu.'}</Txt>
  </View>;
}

// Shared loading artwork is also used by CreatePost; preserve its export.
export function Loading({ style, label = 'Đang xử lý…' }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    animation.start();
    return () => animation.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const dots = [[0, -42, 26, '#1f4d1f'], [42, 0, 28, '#1f4d1f'], [0, 42, 34, '#7cc07c'], [-42, 0, 40, '#7cc07c']];
  return <View accessibilityRole="progressbar" accessibilityLabel={label} style={[st.loading, style]}>
    <Animated.View style={{ width: z(130), height: z(130), transform: [{ rotate }] }}>{dots.map(([x, y, d, color], i) => <View key={i} style={{ position: 'absolute', left: z(65 + x - d / 2), top: z(65 + y - d / 2), width: z(d), height: z(d), borderRadius: z(d), backgroundColor: color }} />)}</Animated.View>
    <Txt s={20} w="500" c="#444" style={{ marginTop: z(30) }}>{label}</Txt>
  </View>;
}

// Results (205:9734) and congratulations (205:9767) are data driven.
export function ScanResult() {
  const nav = useNav();
  const store = useStore();
  const params = nav.route.params ?? {};
  const savedScan = (store.scans ?? []).find(scan => scan.id === params.scanId);
  const [chosenMaterialId, setMaterialId] = useState(savedScan?.materialId ?? params.materialId);
  // Once confirmed, the stored scan is authoritative when this screen is
  // remounted from an older navigation entry (for example after opening Map).
  const materialId = savedScan?.materialId ?? chosenMaterialId;
  const imageUri = savedScan ? savedScan.imageUri : params.imageUri;
  const [changingMaterial, setChangingMaterial] = useState(false);
  const material = materialFor(materialId);
  const recognition = recognitionSnapshot(savedScan ? savedScan.recognition : params.recognition);
  const followsSuggestion = recognition?.result.status === 'identified' && recognition.result.confidence !== 'low' && recognition.result.materialId === materialId;
  const itemTitle = followsSuggestion && recognition.result.itemName ? recognition.result.itemName : material?.name;
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);
  const initialWeight = savedScan ? savedScan.weightKg : params.weightKg;
  const [weight, setWeight] = useState(initialWeight != null ? String(initialWeight) : '');
  const claimed = !!savedScan;
  const operation = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const claim = async () => {
    if (operation.current || claimed || !material || !params.scanId) return;
    const parsed = parseWeight(weight);
    if (!parsed.ok) { setError(parsed.error); return; }
    operation.current = true;
    setBusy(true);
    setError('');
    try {
      const savedImageUri = imageUri ? await persistMedia(imageUri) : null;
      if (!mounted.current) return;
      const result = await store.recordScan({ id: params.scanId, materialId: material.id, label: (itemTitle || material.name).toLocaleLowerCase('vi'), category: material.category, weightKg: parsed.value, imageUri: savedImageUri, source: params.source ?? 'manual', ...(recognition ? { recognition, materialCorrected: !followsSuggestion } : {}) });
      if (!mounted.current) return;
      if (result?.ok && result.persisted !== false) setDone(true);
      else setError(result?.message || result?.reason || 'Chưa lưu được lần phân loại. Hãy thử lại.');
    } catch { if (mounted.current) setError('Không lưu được dữ liệu. Vui lòng thử lại.'); }
    finally { operation.current = false; if (mounted.current) setBusy(false); }
  };
  if (!material || !params.scanId) return <Screen active={null}><View style={{ padding: z(30), alignItems: 'center', gap: z(18), marginTop: z(60) }}><Icon name="scan-outline" size={60} color={C.green} /><Txt s={22} w="700" center>Chưa có kết quả phân loại</Txt><Txt s={14} center>Chụp ảnh hoặc chọn vật liệu để xem hướng dẫn.</Txt><Btn title="Bắt đầu phân loại" onPress={() => nav.replace('camera')} /></View></Screen>;
  return (
    <Screen bg="#d6f0b8" topBg={C.green} light active={null}>
      <LinearGradient colors={[C.green, '#d6f0b8', '#eefbdc']} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(18), minHeight: z(64) }}>
        <Press label="Quay lại" onPress={nav.back} style={{ padding: z(8) }}><Icon name="chevron-back" size={26} color={C.white} /></Press>
        <Txt s={26} w="700" c={C.white} style={{ flex: 1, textAlign: 'center', marginRight: z(32) }}>Kết quả phân loại</Txt>
      </View>
      <Scroll contentStyle={{ paddingHorizontal: z(18), alignItems: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={st.product}>
          {imageUri && !photoFailed ? <Image source={{ uri: imageUri }} onError={() => setPhotoFailed(true)} style={{ width: z(78), height: z(88), borderRadius: z(8) }} resizeMode="cover" /> : <Img name={material.img} style={{ width: z(78), height: z(88) }} mode="contain" />}
          <View style={{ flex: 1, marginLeft: z(18) }}><Txt s={22} w="700">{itemTitle}</Txt><Txt s={15} c={material.category === 'hazardous' ? '#b24021' : C.greenDeep} style={{ marginTop: z(7) }}>{material.name} · {material.categoryLabel}</Txt><Txt s={11} c="#75836c" style={{ marginTop: z(7) }}>{claimed ? 'Đã được bạn xác nhận' : recognition ? 'Kiểm tra kết quả trước khi xác nhận' : 'Vật liệu bạn đã chọn'}</Txt></View>
        </View>
        {recognition && <View style={st.aiCard}><RecognitionDetails recognition={recognition} showItem={!followsSuggestion} showInstructions={followsSuggestion} />{!followsSuggestion && <Txt s={12} c="#687766" style={{ marginTop: z(10), lineHeight: z(18) }}>Bạn đã chọn lại vật liệu: {material.name}. Hướng dẫn bên dưới dùng theo lựa chọn của bạn.</Txt>}</View>}
        {!claimed && <Press label="Sửa loại vật liệu" onPress={() => setChangingMaterial(true)} disabled={busy} style={{ padding: z(12), alignSelf: 'flex-end' }}><Txt s={13} w="600" c={C.greenDeep}>Chọn lại vật liệu</Txt></Press>}
        {[['leaf-outline', followsSuggestion ? 'Lưu ý theo vật liệu' : 'Phân loại', material.handling], ['water-outline', 'Chuẩn bị', material.desc], ['bulb-outline', 'Mẹo hữu ích', material.tips.join('\n')]].map(([icon, label, text]) => <View key={label} style={st.tip}><View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), marginBottom: z(7) }}><Icon name={icon} size={20} color={C.greenDeep} /><Txt s={15} w="700" c={C.greenDeep}>{label}</Txt></View><Txt s={13} style={{ lineHeight: z(20) }}>{text}</Txt></View>)}
        <Txt s={11} c="#56684d" center style={{ marginTop: z(14), lineHeight: z(17) }}>Làm theo nhãn phân loại tại nơi thu gom; màu thùng có thể khác giữa các địa điểm.</Txt>
        <View style={st.weightCard}><Txt s={14} w="600">Khối lượng thực tế (không bắt buộc)</Txt><View style={{ flexDirection: 'row', alignItems: 'center', gap: z(12), marginTop: z(10) }}><TextInput value={weight} onChangeText={value => { setWeight(value); setError(''); }} editable={!claimed && !busy} keyboardType="decimal-pad" placeholder="Ví dụ 0,25" placeholderTextColor="#86927f" accessibilityLabel="Khối lượng rác tính bằng kg" style={[st.searchInput, { flex: 1, marginTop: 0 }]} /><Txt s={15}>kg</Txt></View><Txt s={11} c="#718368" style={{ marginTop: z(6) }}>Để trống nếu chưa cân. Khối lượng không được tự ước tính từ ảnh.</Txt></View>
        {error ? <Txt s={13} c="#9f3020" accessibilityRole="alert" style={{ marginTop: z(12) }}>{error}</Txt> : null}
        <Btn title={busy ? 'Đang lưu…' : claimed ? 'Đã ghi nhận lần phân loại này' : 'Xác nhận phân loại · +5 điểm'} onPress={claim} disabled={busy || claimed} radius={12} h={52} s={14} w="700" style={st.actionBtn} />
        <Btn title="Tìm điểm thu gom" onPress={() => nav.go('map', { category: material.category })} bg="#f3fae8" color={C.greenDeep} radius={12} h={46} s={14} style={[st.actionBtn, { marginTop: z(12) }]} />
        <View style={{ flexDirection: 'row', gap: z(8), marginTop: z(10) }}><Press label="Xem sổ tay" onPress={() => nav.go('handbookItem', { id: material.id })} style={{ padding: z(14) }}><Txt s={13} w="600" c={C.greenDeep}>Xem sổ tay</Txt></Press><Press label="Phân loại tiếp" onPress={() => nav.replace('camera')} style={{ padding: z(14) }}><Txt s={13} w="600" c={C.greenDeep}>Phân loại tiếp</Txt></Press></View>
      </Scroll>
      <Overlay visible={changingMaterial} onClose={() => setChangingMaterial(false)}>
        <View style={st.chooseCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8) }}><Txt s={21} w="700" c={C.greenDeep} style={{ flex: 1 }}>Chọn lại vật liệu</Txt><Press label="Đóng sửa vật liệu" onPress={() => setChangingMaterial(false)} style={{ padding: z(8) }}><Icon name="close" size={22} /></Press></View>
          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
            {SCAN_MATERIALS.map(item => <Press key={item.id} label={`Đổi thành ${item.name}`} disabled={busy || claimed} onPress={() => { setMaterialId(item.id); setChangingMaterial(false); setError(''); }} style={st.materialRow}><Img name={item.img} style={{ width: z(42), height: z(42), borderRadius: z(8) }} /><View style={{ flex: 1 }}><Txt s={15} w="600">{item.name}</Txt><Txt s={11} c="#687766">{item.categoryLabel}</Txt></View>{item.id === materialId && <Icon name="checkmark-circle" size={22} color={C.green} />}</Press>)}
          </ScrollView>
        </View>
      </Overlay>
      <Overlay visible={done} onClose={() => setDone(false)} dim="rgba(255,255,255,0.45)"><View style={st.congrats}>
        <Press label="Đóng" onPress={() => setDone(false)} style={{ position: 'absolute', right: z(12), top: z(10), padding: z(8) }}><Icon name="close" size={20} /></Press>
        <Congrats /><Txt s={14} center style={{ marginTop: z(12) }}>Đã ghi nhận lần phân loại{'\n'}{material.name.toLocaleLowerCase('vi')} của bạn!</Txt>
        <Img name="leaf_big" style={{ width: z(74), height: z(90), marginVertical: z(16) }} mode="contain" /><Txt s={15}>Bạn nhận được <YellowText s={17}>5</YellowText> điểm</Txt>
        <Btn title="Đến trang tích điểm" onPress={() => nav.reset('rewards')} h={42} s={13} w="700" style={{ width: '95%', marginTop: z(18) }} />
        <Btn title="Phân loại tiếp" onPress={() => nav.replace('camera')} h={40} s={13} bg="#dcefcf" color={C.greenDeep} style={{ width: '95%', marginTop: z(10) }} />
      </View></Overlay>
    </Screen>
  );
}

const st = StyleSheet.create({
  introHead: { flexDirection: 'row', alignItems: 'center', minHeight: z(100), backgroundColor: '#eef6fb', paddingRight: z(8) },
  scanCard: { marginTop: z(30), marginHorizontal: z(28), minHeight: z(330), paddingVertical: z(30), borderRadius: z(24), backgroundColor: '#d7eed2', alignItems: 'center', justifyContent: 'center' },
  bubble: { marginTop: z(24), alignSelf: 'center', width: '72%', borderWidth: 1, borderColor: '#78916f', borderRadius: z(10), backgroundColor: C.white, padding: z(14) },
  bubbleTail: { position: 'absolute', left: z(30), bottom: z(-9), width: z(16), height: z(16), backgroundColor: C.white, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#78916f', transform: [{ rotate: '45deg' }] },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: z(12), paddingVertical: z(12), borderBottomWidth: 1, borderBottomColor: '#e5eddf' },
  camTop: { flexDirection: 'row', alignItems: 'center', gap: z(10), paddingHorizontal: z(14), paddingTop: z(14) },
  cameraControl: { padding: z(10), borderRadius: z(28), minWidth: z(44), minHeight: z(44), alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.3)' },
  permissionContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: z(34), paddingBottom: z(100) },
  camBottom: { position: 'absolute', left: z(40), right: z(40), bottom: z(58), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shutter: { width: z(76), height: z(76), borderRadius: z(38), backgroundColor: C.white, borderWidth: z(5), borderColor: '#cddfc6', alignItems: 'center', justifyContent: 'center' },
  viewFinder: { position: 'absolute', left: '15%', right: '15%', top: '25%', height: '35%' },
  finderCorner: { position: 'absolute', left: 0, top: 0, width: z(32), height: z(32), borderLeftWidth: z(4), borderTopWidth: z(4), borderColor: '#c5f2a5', borderTopLeftRadius: z(10) },
  errorBanner: { position: 'absolute', left: z(16), right: z(16), bottom: z(210), backgroundColor: '#fff3e8', borderRadius: z(12), padding: z(12) },
  chooseCard: { width: '100%', maxWidth: z(390), maxHeight: '92%', borderRadius: z(24), backgroundColor: C.white, padding: z(20) },
  photoThumb: { width: '100%', height: z(110), borderRadius: z(12), marginTop: z(10) },
  previewThumb: { width: '100%', height: z(150), borderRadius: z(12), marginTop: z(10), backgroundColor: '#edf3e8' },
  recognitionProgress: { alignItems: 'center', paddingVertical: z(18), paddingHorizontal: z(8) },
  previewActions: { flexDirection: 'row', gap: z(8), marginTop: z(8) },
  previewAction: { flex: 1, minHeight: z(40), padding: z(10), justifyContent: 'center', borderWidth: 1, borderColor: '#dce8d4', borderRadius: z(12) },
  aiDetails: { width: '100%', marginTop: z(10) },
  aiCard: { width: '100%', borderRadius: z(15), backgroundColor: '#f7fff0', borderWidth: 1, borderColor: '#c8d8c0', padding: z(16), marginTop: z(8) },
  materialRow: { flexDirection: 'row', gap: z(12), alignItems: 'center', minHeight: z(66), paddingVertical: z(8), borderBottomWidth: 1, borderBottomColor: '#e7eddf' },
  searchInput: { minHeight: z(46), borderWidth: 1, borderColor: '#cadbc1', backgroundColor: '#f7fbf3', borderRadius: z(10), paddingHorizontal: z(13), paddingVertical: z(10), fontSize: z(14), color: '#23321c', marginTop: z(14) },
  loading: { width: z(311), maxWidth: '100%', height: z(370), borderRadius: z(20), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  product: { width: '100%', minHeight: z(120), marginTop: z(12), marginBottom: z(8), borderRadius: z(14), backgroundColor: C.white, borderWidth: 1, borderColor: '#bdd5a9', flexDirection: 'row', alignItems: 'center', padding: z(18) },
  tip: { width: '100%', minHeight: z(78), borderRadius: z(15), backgroundColor: '#f2fbea', borderWidth: 1, borderColor: '#c8d8c0', padding: z(16), marginTop: z(14) },
  weightCard: { width: '100%', backgroundColor: '#f5fbed', borderRadius: z(14), padding: z(16), marginTop: z(20) },
  actionBtn: { width: '100%', marginTop: z(20), ...shadow(3, 4, 0.15) },
  congrats: { width: z(320), maxWidth: '100%', borderRadius: z(30), backgroundColor: '#f6fde8', alignItems: 'center', paddingVertical: z(36), paddingHorizontal: z(24) },
});
