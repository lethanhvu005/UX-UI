import React from 'react';
import { ScrollView, View } from '../primitives';
import { C, z } from '../theme';
import { Btn, Icon, Img, Overlay, Txt } from '../ui';
import { useStore } from '../nav';
import { getDemoRanking } from '../data/demoUsers';

// A single detail view keeps the About section and leaderboard consistent.
export function DemoMemberSheet({ member, onClose }) {
  const store = useStore();
  const ranked = member ? getDemoRanking(store).find(row => row.id === member.id) : null;
  return <Overlay visible={!!member} onClose={onClose}>
    <View style={{ width: '100%', maxWidth: z(354), maxHeight: '88%', padding: z(24), borderRadius: z(24), backgroundColor: C.white }}>
      {member && <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center' }}>
        <Txt s={11} w="600" c={C.greenDark}>HỒ SƠ MINH HỌA</Txt>
        <Img name={member.avatar} style={{ width: z(90), height: z(90), borderRadius: z(45), marginTop: z(15) }} />
        <Txt s={23} w="700" center style={{ marginTop: z(12) }}>{member.name}</Txt>
        <Txt s={14} w="600" c={C.greenDark} center style={{ marginTop: z(5) }}>{member.role}</Txt>
        <Txt s={14} center style={{ marginTop: z(16), lineHeight: z(21) }}>{member.bio}</Txt>
        <View style={{ width: '100%', marginTop: z(18), borderRadius: z(14), padding: z(16), backgroundColor: '#eef7e9' }}>
          <Txt s={12} w="700" c={C.greenDark}>{member.focus}</Txt>
          <Txt s={13} style={{ marginTop: z(8), lineHeight: z(19) }}>{member.habit}</Txt>
        </View>
        {ranked && <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), marginTop: z(18) }}>
          <Icon name="leaf" size={21} color={C.green} /><Txt s={14} w="700">{ranked.points} điểm · Hạng {ranked.rank}/5</Txt>
        </View>}
        <Txt s={11} c={C.grey} center style={{ marginTop: z(12), lineHeight: z(16) }}>Ảnh, phần giới thiệu và điểm của nhóm là dữ liệu minh họa.{ranked?.pointsSource === 'local' ? ' Điểm của vule lấy từ tổng tích lũy trên thiết bị này.' : ''}</Txt>
        <Btn title="Đóng hồ sơ" onPress={onClose} h={42} s={14} style={{ width: '100%', marginTop: z(20) }} />
      </ScrollView>}
    </View>
  </Overlay>;
}
