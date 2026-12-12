import React, { useState } from 'react';
import { ActivityIndicator, View } from '../primitives';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { C, z } from '../theme';
import { Icon, Press, Txt } from '../ui';

export const chatDuration = value => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function ChatAudio({ uri, duration = 0 }) {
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
  return <View style={{ width: z(230), maxWidth: '100%', padding: z(12), backgroundColor: '#e3f0dc', borderRadius: z(16) }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(12) }}>
      <Press label={status.playing ? 'Tạm dừng bản ghi' : 'Phát bản ghi'} onPress={play} disabled={!uri || !status.isLoaded} style={{ width: z(36), height: z(36), borderRadius: z(18), backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}>
        {status.isLoaded ? <Icon name={status.playing ? 'pause' : 'play'} size={19} color="#fff" /> : <ActivityIndicator size="small" color="#fff" />}
      </Press>
      <View style={{ flex: 1 }}><View style={{ height: z(5), borderRadius: z(3), backgroundColor: '#c3dcba', overflow: 'hidden' }}><View style={{ height: '100%', width: `${Math.min(100, status.duration ? (status.currentTime / status.duration) * 100 : 0)}%`, backgroundColor: C.green }} /></View><Txt s={11} c={C.greenDark} style={{ marginTop: z(6) }}>{chatDuration(status.currentTime)} / {chatDuration(status.duration || duration)}</Txt></View>
    </View>
    {!!(error || status.error) && <Txt s={11} c="#b1303a" style={{ marginTop: z(8) }}>{error || 'Chưa phát được bản ghi này.'}</Txt>}
  </View>;
}
