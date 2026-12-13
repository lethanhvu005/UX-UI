import React, { useEffect, useState } from 'react';
import { Platform, View as NativeView } from 'react-native';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from './primitives';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { C, z, shadow, useTheme, themeColor } from './theme';
import { IMG } from './assets';
import { useNav } from './nav';
import { socialGatewayUrl } from './services/socialRuntime';
import { loadSharedAvatar } from './services/sharedAvatar';

export function Txt({ s = 14, w = '400', c = C.black, center, style, children, ...rest }) {
  return <Text {...rest} style={[{ fontSize: z(s), fontWeight: w, color: c }, center && { textAlign: 'center' }, style]}>{children}</Text>;
}

export function Press({ style, children, label, onPress, disabled, ...rest }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={typeof label === 'string' ? label : undefined} accessibilityState={{ disabled: !!disabled }} hitSlop={8} disabled={disabled} onPress={onPress} {...rest}
      style={({ pressed }) => [typeof style === 'function' ? style(pressed) : style, pressed && { opacity: 0.7 }, disabled && { opacity: 0.45 }]}>
      {children}
    </Pressable>
  );
}

export function Img({ name, source, style, mode = 'cover', onError, ...rest }) {
  const [failed, setFailed] = useState(false);
  const [sharedUri, setSharedUri] = useState(null);
  useEffect(() => setFailed(false), [name, source]);
  useEffect(()=>{
    let live=true;setSharedUri(null);
    if(typeof name==='string'&&/^avatar_[a-f0-9]{24}$/.test(name)&&!source){
      try{loadSharedAvatar(name,socialGatewayUrl()).then(uri=>{if(live)setSharedUri(uri);}).catch(()=>{if(live)setFailed(true);});}
      catch{setFailed(true);}
    }
    return()=>{live=false;};
  },[name,source]);
  const flat = StyleSheet.flatten(style);
  const absoluteFill = flat?.position === 'absolute' && flat.top === 0 && flat.bottom === 0 && flat.left === 0 && flat.right === 0;
  const fill = absoluteFill ? [{ width: '100%', height: '100%' }, style] : style;
  const resolved = source ?? (typeof name === 'string' && /^avatar_[a-f0-9]{24}$/.test(name) ? (sharedUri ? {uri:sharedUri} : IMG.av_nonla_big) : typeof name === 'string' && /^(file:|content:|https?:|data:|blob:)/.test(name) ? { uri: name } : typeof name === 'object' ? name : IMG[name]);
  return <Image source={failed || !resolved ? IMG.logo : resolved} style={fill} resizeMode={mode} onError={event => { setFailed(true); onError?.(event); }} {...rest} />;
}
export function Icon({ name, size = 24, color = C.black, mc }) {
  const { dark } = useTheme();
  const resolved = themeColor(color,dark,'text');
  return mc ? <MaterialCommunityIcons name={name} size={z(size)} color={resolved} /> : <Ionicons name={name} size={z(size)} color={resolved} />;
}

// Thanh điều hướng dưới: 4 tab + nút quét ở giữa (theo component "Group 36934" / "481:7273" trong Figma).
const LEFT_TABS = [
  { id: 'home', icon: 'home-outline' },
  { id: 'map', icon: 'map-marker-radius-outline', mc: true },
];
const RIGHT_TABS = [
  { id: 'rewards', icon: 'storefront-outline' },
  { id: 'profile', icon: 'person-circle-outline' },
];
// Reserve the full circular notch plus safe area so scrollable actions finish
// above the raised scanner on both small screens and iPhones with a home inset.
export function useBottomNavPadding(extra = 12) {
  const { bottom } = useSafeAreaInsets();
  return Math.ceil(z(114)) + Math.max(bottom - 4, 6) + extra;
}
export function BottomNav({ active, dim, notchColor = C.white }) {
  const nav = useNav();
  const { dark } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom - 4, 6);
  const renderTab = (t, isEdgeLeft, isEdgeRight) => {
    const isActive = active === t.id;
    const label = {home:'Trang chủ', map:'Bản đồ', rewards:'Tích điểm', profile:'Cá nhân'}[t.id];
    return (
      <Press key={t.id} label={label} accessibilityState={{ selected: isActive }} onPress={() => nav.reset(t.id)}
        style={[st.tab, isActive && st.tabActive, isActive && isEdgeLeft && st.tabActiveLeft, isActive && isEdgeRight && st.tabActiveRight]}>
        <Icon name={t.icon} mc={t.mc} size={28} color={C.white} />
      </Press>
    );
  };
  return (
    <View style={[st.navWrap, dim && { opacity: 0.45 }]} pointerEvents={dim ? 'none' : 'box-none'}>
      <View style={st.navRow} pointerEvents="box-none">
        <View style={[st.wing, st.wingLeft, { paddingBottom: bottomPad }]}>
          {LEFT_TABS.map((t, i) => renderTab(t, i === 0, false))}
        </View>
        <View style={[st.centerBridge, { paddingBottom: bottomPad }]} pointerEvents="none" />
        <View style={[st.wing, st.wingRight, { paddingBottom: bottomPad }]}>
          {RIGHT_TABS.map((t, i) => renderTab(t, false, i === 1))}
        </View>
      </View>
      <View pointerEvents="none" style={[st.scanNotch, { bottom: z(26) + bottomPad, backgroundColor: themeColor(notchColor, dark) }]} />
      <Press label="Quét rác" accessibilityState={{ selected: active === 'scan' }} onPress={() => nav.reset('scan')} style={[st.scanBtn, { bottom: z(33) + bottomPad }]}>
        <NativeView pointerEvents="none" style={st.scanInner}>
          <Ionicons name="scan-outline" size={z(32)} color="#111111" />
        </NativeView>
      </Press>
    </View>
  );
}

// Khung màn hình chung: vùng an toàn + thanh trạng thái + bottom nav.
export function Screen({ children, bg = C.white, topBg, light, nav = true, active, notch, dimNav, overlay }) {
  const { dark } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar style={light || dark ? 'light' : 'dark'} />
      <SafeAreaView edges={['top']} style={{ backgroundColor: themeColor(topBg ?? bg, dark) }} />
      <View style={{ flex: 1 }}>{children}</View>
      {nav && <BottomNav active={active} notchColor={notch ?? bg} dim={dimNav} />}
      {overlay}
    </View>
  );
}

export function Scroll({ children, style, contentStyle, pad = 120, ...rest }) {
  const navPadding = useBottomNavPadding();
  return <ScrollView style={[{ flex: 1 }, style]} contentContainerStyle={[{ paddingBottom: Math.max(z(pad), navPadding) }, contentStyle]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} {...rest}>{children}</ScrollView>;
}

// Header nền xanh: nút back, tiêu đề, nút phải.
export function GreenHeader({ title, onBack, right, size = 32, align = 'center', style, children, color = C.green }) {
  const nav = useNav();
  return (
    <View style={[{ backgroundColor: color, paddingHorizontal: z(16), paddingTop: z(8), paddingBottom: z(14) }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: z(48) }}>
        <Press label="Quay lại" onPress={onBack ?? nav.back} style={{ padding: z(6) }}>
          <Icon name="chevron-back" size={26} color={C.white} />
        </Press>
        <Txt s={size} w="700" c={C.white} numberOfLines={1} style={{ flex: 1, textAlign: align, marginRight: right ? 0 : z(36) }}>{title}</Txt>
        {right}
      </View>
      {children}
    </View>
  );
}

export function WhiteHeader({ title, onBack, right, size = 26, center }) {
  const nav = useNav();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: z(16), height: z(64) }}>
      <Press label="Quay lại" onPress={onBack ?? nav.back} style={{ padding: z(6), marginRight: z(8) }}>
        <Icon name="chevron-back" size={26} />
      </Press>
      <Txt s={size} w="700" center={center} style={[{ flex: 1 }, center && !right && { marginRight: z(38) }]} numberOfLines={1}>{title}</Txt>
      {right}
    </View>
  );
}

export function Btn({ title, onPress, bg = C.green, color = C.white, style, s = 15, w = '700', icon, h = 44, radius = 30, outline, disabled, loading, ...rest }) {
  return (
    <Press label={title} onPress={onPress} disabled={disabled || loading} {...rest} style={[{ backgroundColor: bg, minHeight: z(h), borderRadius: z(radius), alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingHorizontal: z(18), paddingVertical: z(8), gap: z(8) }, outline && { borderWidth: 1, borderColor: outline }, style]}>
      {icon}
      <Txt s={s} w={w} c={color} center>{loading ? 'Đang xử lý…' : title}</Txt>
    </Press>
  );
}

export function Overlay({ visible, onClose, children, dim = 'rgba(0,0,0,0.35)', center = true }) {
  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dim, justifyContent: center ? 'center' : 'flex-end', alignItems: 'center', padding: z(20) }]} accessibilityViewIsModal>
        <Pressable accessibilityLabel="Đóng" style={StyleSheet.absoluteFill} onPress={onClose} />
        {children}
      </View>
    </Modal>
  );
}

export function CloseX({ onPress, style, size = 18 }) {
  return (
    <Press label="Đóng" onPress={onPress} style={[{ width: z(28), height: z(28), borderRadius: z(14), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', ...shadow(1, 3, 0.2) }, style]}>
      <Icon name="close" size={size} />
    </Press>
  );
}

export function SearchBox({ placeholder = 'Tìm kiếm.....', value, onChangeText, style, icon = true, right }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: z(15), height: z(56), paddingHorizontal: z(14), gap: z(10), ...shadow(4, 6, 0.2) }, style]}>
      {icon && <Icon name="search-outline" size={26} />}
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#9a9a9a" style={{ flex: 1, fontSize: z(13), color: C.black }} />
      {right}
    </View>
  );
}

// Chữ vàng viền đậm như "CHÚC MỪNG", số điểm thưởng trong thiết kế Figma.
export function YellowText({ s = 17, w = '900', style, children }) {
  return (
    <Txt s={s} w={w} c="#f2e600" style={[{ textShadowColor: '#5b4b00', textShadowRadius: 2, textShadowOffset: { width: 1, height: 1 } }, style]}>
      {children}
    </Txt>
  );
}

export function Congrats({ s = 22 }) {
  return <YellowText s={s} style={{ textAlign: 'center', letterSpacing: 0.5 }}>CHÚC MỪNG</YellowText>;
}

export function Dots({ count, index, active = C.lime, inactive = C.greyLight }) {
  return (
    <View style={{ flexDirection: 'row', gap: z(5), alignItems: 'center' }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ height: z(10), width: i === index ? z(40) : z(10), borderRadius: z(10), backgroundColor: i === index ? active : inactive }} />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  navWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  navRow: { flexDirection: 'row', alignItems: 'flex-end' },
  wing: { flex: 1, backgroundColor: C.green, minHeight: z(72), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', paddingTop: z(10) },
  wingLeft: { borderTopRightRadius: z(36), paddingRight: z(8) },
  wingRight: { borderTopLeftRadius: z(36), paddingLeft: z(8) },
  centerBridge: { width: z(72), height: z(72), backgroundColor: C.green, marginHorizontal: z(-18) },
  tab: { width: z(74), height: z(46), borderRadius: z(24), alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: '#258b28' },
  tabActiveLeft: { borderBottomLeftRadius: z(40) },
  tabActiveRight: { borderBottomRightRadius: z(40) },
  scanNotch: { position: 'absolute', alignSelf: 'center', width: z(88), height: z(88), borderRadius: z(44) },
  scanBtn: { position: 'absolute', alignSelf: 'center', width: z(74), height: z(74), borderRadius: z(37), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', ...(Platform.OS === 'web' ? { boxShadow: '0 2px 6px rgba(0,0,0,0.16)' } : shadow(2, 6, 0.16)) },
  scanInner: { width: '100%', height: '100%', borderRadius: z(37), backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});
