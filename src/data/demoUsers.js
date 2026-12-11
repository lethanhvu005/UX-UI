// Names supplied by the user. The user authorized fictional demo descriptions.
// Avatars, descriptions and peer scores illustrate the design, not real people.
export const DEMO_IDENTITY_VERSION = 1;
export const DEMO_USERS = Object.freeze([
  { id: 'demo-nhat-quang', name: 'Nhật Quang', avatar: 'av_girl_flag', avatarIsIllustration: true,
    role: 'Người khởi xướng', bio: 'Thích biến những ý tưởng nhỏ thành thói quen xanh dễ làm mỗi ngày.',
    habit: 'Mang bình nước cá nhân khi ra ngoài.', focus: 'Giảm nhựa dùng một lần', illustrativePoints: 520 },
  { id: 'demo-ka-bun', name: 'Ka Bun', avatar: 'av_boy1', avatarIsIllustration: true,
    role: 'Người kết nối', bio: 'Thích rủ bạn bè cùng thử thách giảm rác và chia sẻ mẹo phân loại.',
    habit: 'Chuẩn bị túi vải trước khi đi mua sắm.', focus: 'Sống xanh cùng bạn bè', illustrativePoints: 460 },
  { id: 'demo-ba-thien', name: 'Bá Thiện', avatar: 'av_red', avatarIsIllustration: true,
    role: 'Người tái chế', bio: 'Yêu những món đồ cũ và luôn tìm một cách sử dụng mới trước khi bỏ đi.',
    habit: 'Tách riêng giấy sạch và chai nhựa.', focus: 'Tái sử dụng sáng tạo', illustrativePoints: 405 },
  { id: 'demo-chi-phuoc', name: 'Chí Phước', avatar: 'av_boy2', avatarIsIllustration: true,
    role: 'Người gieo mầm', bio: 'Quan tâm tới mảng xanh và những góc sinh hoạt ngăn nắp, sạch sẽ.',
    habit: 'Chăm cây và dọn góc sinh hoạt mỗi tuần.', focus: 'Không gian xanh', illustrativePoints: 310 },
  { id: 'demo-vule', name: 'vule', avatar: 'av_nonla_big', avatarIsIllustration: true,
    role: 'Người giữ nhịp', bio: 'Theo dõi từng bước tiến nhỏ và lan tỏa tinh thần phân loại rác mỗi ngày.',
    habit: 'Ghi lại một hành động xanh mỗi ngày.', focus: 'Hành trình xanh bền bỉ', illustrativePoints: 348 },
].map(Object.freeze));
export const DEMO_USER_BY_ID = Object.freeze(Object.fromEntries(DEMO_USERS.map(user => [user.id, user])));
export const DEMO_SELF = DEMO_USER_BY_ID['demo-vule'];
export const DEMO_FRIENDS = Object.freeze(DEMO_USERS.map(user => Object.freeze({ ...user, status: `${user.role} · Hồ sơ minh họa` })));

// Existing chat keys were avatar asset names. Keep these identities stable when
// upgrading so an old conversation opens under its new display name.
export const LEGACY_DEMO_RECIPIENTS = Object.freeze({
  av_nonla: 'demo-vule', av_nonla_big: 'demo-vule',
  av_girl_flag: 'demo-nhat-quang', av_boy1: 'demo-ka-bun',
  av_red: 'demo-ba-thien', av_red_big: 'demo-ba-thien', av_boy2: 'demo-chi-phuoc',
  'Vũ Lê': 'demo-vule', Healing: 'demo-vule', Save: 'demo-nhat-quang',
  'Thu Phương': 'demo-ka-bun',
  mdyn_05: 'demo-nhat-quang', t_phuong: 'demo-ka-bun',
  bng_836: 'demo-ba-thien', my_linh: 'demo-chi-phuoc', linh_chi03: 'demo-vule',
});
export function resolveDemoUser(value) {
  if (typeof value !== 'string') return null;
  return DEMO_USER_BY_ID[value] || DEMO_USER_BY_ID[LEGACY_DEMO_RECIPIENTS[value]] || DEMO_USERS.find(user => user.name === value || user.avatar === value) || null;
}

export function getDemoMembers({ sessionKind, user, total } = {}) {
  // The fifth position represents the active profile. Identity must not depend
  // on an editable display name, and the ranking must use lifetime points rather
  // than the spendable balance. This view never writes peer scores to a profile.
  const hasProfile = ['demo', 'account'].includes(sessionKind)
    && typeof user?.name === 'string' && user.name.trim() && Number.isFinite(total);
  return DEMO_USERS.map(member => {
    if (!hasProfile || member.id !== DEMO_SELF.id) return {
      ...member, userId: member.id, sample: true, isCurrentUser: false,
      points: member.illustrativePoints, pointsSource: 'sample',
    };
    const id = sessionKind === 'account' ? user.id || 'current-account' : DEMO_SELF.id;
    return {
      ...member, id, userId: id, sample: false, isCurrentUser: true,
      name: user.name, avatar: user.avatar || DEMO_SELF.avatar,
      role: 'Thành viên GreenSteps', bio: 'Hồ sơ và thành tích của bạn trên thiết bị này.',
      focus: 'Hành trình xanh của bạn', habit: 'Mỗi lượt phân loại đã xác nhận góp thêm vào tổng điểm tích lũy.',
      points: Math.max(0, Math.floor(total)), pointsSource: 'local',
    };
  });
}
export function getDemoRanking(profile = {}) {
  return getDemoMembers(profile).sort((a, b) => b.points - a.points)
    .map((member, index) => ({ ...member, rank: index + 1 }));
}
export const DEMO_RANKING = Object.freeze(getDemoRanking().map(Object.freeze));

export const DEMO_POSTS = Object.freeze([
  { id: 'p1', seedId: 'community-p1', authorId: 'demo-vule', sample: true,
    name: DEMO_SELF.name, avatar: DEMO_SELF.avatar, time: 'Bài viết mẫu',
    text: 'Tôi vừa phân loại xong rác hôm nay! Cảm giác thật nhẹ lòng 💚',
    images: ['post_img1', 'post_img2', 'post_img3'], likes: 99, privacy: 'public' },
  { id: 'p2', seedId: 'community-p2', authorId: 'demo-nhat-quang', sample: true,
    name: DEMO_USER_BY_ID['demo-nhat-quang'].name, avatar: DEMO_USER_BY_ID['demo-nhat-quang'].avatar, time: 'Bài viết mẫu',
    text: 'Cùng nhau chia sẻ những cách sống xanh mỗi ngày nhé! 🌱',
    images: ['compose_1', 'compose_2'], likes: 42, privacy: 'public' },
].map(Object.freeze));
export const DEMO_COMMENTS = Object.freeze([
  { id: 'seed-comment-p1-1', seedId: 'comment-p1-1', sample: true, authorId: 'demo-vule', name: DEMO_SELF.name, avatar: DEMO_SELF.avatar, text: 'Tuyệt vời quá, cùng lan tỏa lối sống xanh nhé! 🌱' },
  { id: 'seed-comment-p1-2', seedId: 'comment-p1-2', sample: true, authorId: 'demo-ka-bun', name: DEMO_USER_BY_ID['demo-ka-bun'].name, avatar: DEMO_USER_BY_ID['demo-ka-bun'].avatar, text: 'Mình cũng vừa phân loại rác tại nhà xong 💚' },
].map(Object.freeze));
export const DEMO_COMMUNITY_NOTIFICATIONS = Object.freeze([
  { id: 'seed-social-1', userId: 'demo-nhat-quang', section: 'Ví dụ bài viết', text: ' chia sẻ một hành động xanh.', thumb: 'cn_thumb1' },
  { id: 'seed-social-2', userId: 'demo-ka-bun', section: 'Ví dụ bài viết', text: ' chia sẻ cách phân loại rác.', thumb: 'cn_thumb2' },
  { id: 'seed-social-3', userId: 'demo-ba-thien', section: 'Gợi ý kết nối', text: ' trong nhóm GreenSteps.', follow: true },
  { id: 'seed-social-4', userId: 'demo-chi-phuoc', section: 'Gợi ý kết nối', text: ' trong nhóm GreenSteps.', follow: true },
  { id: 'seed-social-5', userId: 'demo-vule', section: 'Gợi ý kết nối', text: ' trong nhóm GreenSteps.', follow: true },
].map(Object.freeze));

const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const sameArray = (a, b) => Array.isArray(a) && a.length === b.length && a.every((value, index) => value === b[index]);
function migrateSeedPost(post) {
  if (!record(post) || post.ownerId || post.createdAt || post.editedAt) return post;
  const target = DEMO_POSTS.find(sample => sample.id === post.id);
  if (!target) return post;
  const knownName = post.id === 'p1' ? 'Healing' : 'Save';
  const knownAvatar = post.id === 'p1' ? 'av_healing_post' : 'av_save';
  const knownTexts = post.id === 'p1' ? [target.text, 'Tôi vừa phân loại xong rác hôm nay!  Cảm giác thật nhẹ lòng 💚'] : [target.text];
  if (post.name !== knownName || post.avatar !== knownAvatar || !knownTexts.includes(post.text) || !sameArray(post.images, target.images)) return post;
  // Keep likes, privacy and every payload field; only the verified seed identity changes.
  return { ...post, sample: true, seedId: target.seedId, authorId: target.authorId, name: target.name, avatar: target.avatar };
}
function migrateSeedComment(comment) {
  if (!record(comment) || Object.keys(comment).some(key => !['name', 'text'].includes(key))) return comment;
  const index = DEMO_COMMENTS.findIndex((sample, i) => sample.text === comment.text && comment.name === ['Vũ Lê', 'Thu Phương'][i]);
  return index < 0 ? comment : { ...comment, ...DEMO_COMMENTS[index] };
}
function migrateMessage(message) {
  if (!Array.isArray(message) || message[0] !== 'post') return message;
  const post = migrateSeedPost(message[1]);
  return post === message[1] ? message : [message[0], post, ...message.slice(2)];
}
function migrateConversations(conversations) {
  if (!record(conversations)) return conversations;
  const next = Object.fromEntries(Object.entries(conversations).map(([key, value]) => [key, Array.isArray(value) ? value.map(migrateMessage) : value]));
  for (const [legacyKey, messages] of Object.entries(next)) {
    const target = LEGACY_DEMO_RECIPIENTS[legacyKey] || DEMO_USERS.find(user => user.name === legacyKey)?.id;
    if (!target || target === legacyKey || !Array.isArray(messages)) continue;
    // Concatenate without deduplicating: equal text or IDs can still be intentional
    // repeated messages. Remove only the old key, after every message was transferred.
    if (next[target] !== undefined && !Array.isArray(next[target])) continue;
    next[target] = [...messages, ...(next[target] || [])];
    delete next[legacyKey];
  }
  return next;
}
function migrateContacts(contacts) {
  if (!record(contacts)) return contacts;
  const next = { ...contacts };
  for (const [key, value] of Object.entries(contacts)) {
    const target = LEGACY_DEMO_RECIPIENTS[key];
    if (target && record(value)) {
      if (next[target] === undefined) next[target] = { ...value };
      else if (record(next[target])) next[target] = { ...value, ...next[target] };
    }
  }
  // Fill missing canonical fields without replacing newer values. Keep aliases
  // as well so conflicting manually entered phone/meeting URLs are not discarded.
  return next;
}
function isOriginalDemoUser(user) {
  return record(user) && (!user.id || user.id === 'demo') && user.name === 'Healing'
    && user.email === 'vule@gmail.com' && user.birth === '30/10/2005' && user.country === 'VietNam';
}
export function migrateDemoProfile(profile, { demo = false } = {}) {
  if (!record(profile) || profile.demoIdentityVersion >= DEMO_IDENTITY_VERSION) return profile;
  const next = { ...profile, demoIdentityVersion: DEMO_IDENTITY_VERSION };
  if (demo && isOriginalDemoUser(profile.user)) {
    next.user = { ...profile.user, name: DEMO_SELF.name, demoUserId: DEMO_SELF.id, email: '', birth: '', country: '' };
    if (!profile.user.avatar || ['av_nonla', 'av_nonla_big'].includes(profile.user.avatar)) next.user.avatar = DEMO_SELF.avatar;
  }
  if (Array.isArray(profile.posts)) next.posts = profile.posts.map(migrateSeedPost);
  if (record(profile.postComments)) next.postComments = Object.fromEntries(Object.entries(profile.postComments).map(([postId, comments]) => [postId, postId === 'p1' && Array.isArray(comments) ? comments.map(migrateSeedComment) : comments]));
  if (record(profile.conversations)) next.conversations = migrateConversations(profile.conversations);
  if (record(profile.contacts)) next.contacts = migrateContacts(profile.contacts);
  if (Array.isArray(profile.following)) next.following = [...new Set(profile.following.map(value => LEGACY_DEMO_RECIPIENTS[value] || value))];
  return next;
}
