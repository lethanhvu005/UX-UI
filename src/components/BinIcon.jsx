import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Path } from 'react-native-svg';
import { Icon } from '../ui';
import { IMG } from '../assets';
import { getBinVisual } from '../services/binCatalog';

const OBSERVATIONS = {
  full: { icon: 'alert', color: '#b86411', label: 'Bạn ghi nhận thùng đầy' },
  damaged: { icon: 'construct', color: '#b54635', label: 'Bạn ghi nhận bị hỏng' },
  removed: { icon: 'close', color: '#675d73', label: 'Bạn ghi nhận không còn tại đây' },
};
export const binObservationLabel = observation => OBSERVATIONS[observation?.status]?.label || '';

// The pin proportions/green come from assets/figma/map_explore.jpg. The bin
// itself is the original bin_green.jpg, clipped to its observed silhouette so
// the JPEG's white background does not become a square inside the pin.
// No raster asset is edited or replaced. Both branches keep a size × size box.
const FIGMA_PIN = 'M19 0.8C11.4 0.8 6 6.8 6 14.7C6 24.8 14.9 36.2 19 38C23.1 36.2 32 24.8 32 14.7C32 6.8 26.6 0.8 19 0.8Z';
const BIN_SILHOUETTE = 'M27 10L98 23L102 53L106 55L104 67L99 67L76 177L72 178L0 163L12 54L8 52L10 40L16 41Z';

// Symbols classify places in GreenSteps, not physical bin colours or source
// verification. Parent buttons retain the place/source/observation labels.
export function BinIcon({ place, size = 38, selected = false, observation, style }) {
  const clipId = `figma-bin-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const visual = getBinVisual(place);
  const noted = OBSERVATIONS[observation?.status];
  const badge = noted && <View style={[styles.badge, { backgroundColor: noted.color }]}><Icon name={noted.icon} size={10} color="#fff" /></View>;
  if (visual.icon === 'trash-outline') return <View pointerEvents="none" style={[styles.figmaShell, { width: size, height: size }, style]}>
    <Svg width={size} height={size} viewBox="0 0 38 38" accessible={false}>
      <Path d={FIGMA_PIN} fill="#62DE70" stroke={selected ? '#fff' : 'none'} strokeWidth={selected ? 1.8 : 0} />
      <G transform="translate(13.7 6) scale(0.1)">
        <Defs><ClipPath id={clipId}><Path d={BIN_SILHOUETTE} /></ClipPath></Defs>
        <SvgImage href={IMG.bin_green} x={0} y={0} width={138} height={185} clipPath={`url(#${clipId})`} />
      </G>
    </Svg>
    {badge}
  </View>;
  return <View pointerEvents="none" style={[styles.shell, { width: size, height: size, borderRadius: size / 2, backgroundColor: visual.color, borderWidth: selected ? 3 : 2 }, style]}>
    <Icon name={visual.icon} mc={!!visual.mc} size={size * 0.55} color="#fff" />
    {badge}
  </View>;
}

const styles = StyleSheet.create({
  figmaShell: { alignItems: 'center', justifyContent: 'center' },
  shell: { borderColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 3 },
  badge: { position: 'absolute', right: -5, top: -5, width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
