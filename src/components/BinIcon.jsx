import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../ui';
import { getBinVisual } from '../services/binCatalog';

const OBSERVATIONS = {
  full: { icon: 'alert', color: '#b86411', label: 'Bạn ghi nhận thùng đầy' },
  damaged: { icon: 'construct', color: '#b54635', label: 'Bạn ghi nhận bị hỏng' },
  removed: { icon: 'close', color: '#675d73', label: 'Bạn ghi nhận không còn tại đây' },
};
export const binObservationLabel = observation => OBSERVATIONS[observation?.status]?.label || '';

// The colors classify markers in GreenSteps, not physical bin colors.
export function BinIcon({ place, size = 38, selected = false, observation, style }) {
  const visual = getBinVisual(place);
  const noted = OBSERVATIONS[observation?.status];
  return <View pointerEvents="none" style={[styles.shell, { width: size, height: size, borderRadius: size / 2, backgroundColor: visual.color, borderWidth: selected ? 3 : 2 }, style]}>
    <Icon name={visual.icon} mc={!!visual.mc} size={size * 0.55} color="#fff" />
    {noted && <View style={[styles.badge, { backgroundColor: noted.color }]}><Icon name={noted.icon} size={10} color="#fff" /></View>}
  </View>;
}

const styles = StyleSheet.create({
  shell: { borderColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 3 },
  badge: { position: 'absolute', right: -5, top: -5, width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
