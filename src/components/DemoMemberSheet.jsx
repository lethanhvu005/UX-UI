import React from 'react';
import { ScrollView, View } from '../primitives';
import { C, z } from '../theme';
import { Btn, Icon, Img, Overlay, Txt } from '../ui';
import { useStore } from '../nav';
import { getDemoRanking } from '../data/demoUsers';

// A single detail view keeps the About section and leaderboard consistent.
export function DemoMemberSheet({ member, onClose }) {
  const store = useStore();
  const ranking = getDemoRanking(store);
  const ranked = member ? ranking.find(row => row.id === member.id) : null;
  const profile = ranked || member;
  return <Overlay visible={!!member} onClose={onClose}>
    <View style={{ width: '100%', maxWidth: z(354), maxHeight: '88%', padding: z(24), borderRadius: z(24), backgroundColor: C.white }}>
      {member && <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center' }}>
        <Txt s={11} w="600" c={C.greenDark}>{profile.isCurrentUser ? 'HỒ SƠ CỦA BẠN' : 'HỒ SƠ MINH HỌA'}</Txt>
        <Img name={profile.avatar} style={{ width: z(90), height: z(90), borderRadius: z(45), marginTop: z(15) }} />
        <Txt s={23} w="700" center style={{ marginTop: z(12) }}>{profile.name}</Txt>
        <Txt s={14} w="600" c={C.greenDark} center style={{ marginTop: z(5) }}>{profile.role}</Txt>
        <Txt s={14} center style={{ marginTop: z(16), lineHeight: z(21) }}>{profile.bio}</Txt>
        <View style={{ width: '100%', marginTop: z(18), borderRadius: z(14), padding: z(16), backgroundColor: '#eef7e9' }}>
          <Txt s={12} w="700" c={C.greenDark}>{profile.focus}</Txt>
          <Txt s={13} style={{ marginTop: z(8), lineHeight: z(19) }}>{profile.habit}</Txt>
        </View>
        {ranked && <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(8), marginTop: z(18) }}>
          <Icon name="leaf" size={21} color={C.green} /><Txt s={14} w="700">{ranked.points} điểm · Hạng {ranked.rank}/{ranking.length}</Txt>
        </View>}
        <Txt s={11} c={C.grey} center style={{ marginTop: z(12), lineHeight: z(16) }}>{profile.isCurrentUser ? 'Tên và ảnh đồng bộ từ hồ sơ của bạn. Điểm là tổng tích lũy trên thiết bị, không phải số dư dùng đổi quà.' : 'Ảnh, phần giới thiệu và điểm của thành viên này là dữ liệu minh họa.'}</Txt>
        <Btn title="Đóng hồ sơ" onPress={onClose} h={42} s={14} style={{ width: '100%', marginTop: z(20) }} />
      </ScrollView>}
    </View>
  </Overlay>;
}
