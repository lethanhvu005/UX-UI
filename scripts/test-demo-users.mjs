import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_USERS, DEMO_SELF, DEMO_FRIENDS, DEMO_RANKING, DEMO_POSTS, DEMO_COMMENTS, getDemoMembers, getDemoRanking, migrateDemoProfile, resolveDemoUser } from '../src/data/demoUsers.js';
import { createProfile, mergeProfile, migrateEnvelope } from '../src/data/state.js';

const oldUser = () => ({ id: 'demo', name: 'Healing', email: 'vule@gmail.com', birth: '30/10/2005', country: 'VietNam', avatar: 'av_nonla_big' });
const oldPost = () => ({ id: 'p1', name: 'Healing', avatar: 'av_healing_post', time: 'Bài viết mẫu', text: 'Tôi vừa phân loại xong rác hôm nay! Cảm giác thật nhẹ lòng 💚', images: ['post_img1', 'post_img2', 'post_img3'], likes: 99, privacy: 'public' });
const oldComments = () => [{ name: 'Vũ Lê', text: 'Tuyệt vời quá, cùng lan tỏa lối sống xanh nhé! 🌱' }, { name: 'Thu Phương', text: 'Mình cũng vừa phân loại rác tại nhà xong 💚' }];
const totalMessages = conversations => Object.values(conversations).reduce((n, items) => n + (Array.isArray(items) ? items.length : 0), 0);

test('Exactly the five supplied names have distinct stable identities across fixtures', () => {
  assert.deepEqual(DEMO_USERS.map(user => user.name), ['Nhật Quang', 'Ka Bun', 'Bá Thiện', 'Chí Phước', 'vule']);
  assert.equal(new Set(DEMO_USERS.map(user => user.id)).size, 5);
  assert.deepEqual(DEMO_FRIENDS.map(user => user.id), DEMO_USERS.map(user => user.id));
  assert.equal(new Set(DEMO_RANKING.map(user => user.id)).size, 5);
  assert.equal(DEMO_RANKING.length, 5);
  assert.ok(DEMO_RANKING.every(row => row.sample && Number.isInteger(row.illustrativePoints)));
  for (const user of DEMO_USERS) { assert.equal(user.email, undefined); assert.equal(user.birth, undefined); assert.equal(user.phone, undefined); assert.equal(user.avatarIsIllustration, true); assert.ok(user.role && user.bio && user.habit && user.focus); }
  assert.equal(createProfile(null, true).user.name, 'vule');
  assert.equal(createProfile(null, true).user.email, '');
  assert.equal(createProfile(null, true).user.birth, '');
});

test('Ranking and member details track the active profile identity and lifetime points after edits or account changes', () => {
  const profile = createProfile(null, true);
  const ranking = getDemoRanking({ ...profile, sessionKind: 'demo' });
  const self = ranking.find(row => row.id === DEMO_SELF.id);
  assert.equal(self.points, profile.total); assert.equal(self.points, 348); assert.equal(self.pointsSource, 'local');
  const earned = getDemoRanking({ ...profile, total: 900, sessionKind: 'demo' });
  assert.equal(earned[0].id, DEMO_SELF.id); assert.equal(earned[0].points, 900); assert.equal(earned[0].rank, 1);
  assert.equal(new Set(earned.map(row => row.id)).size, 5); assert.equal(earned.length, 5);
  assert.ok(earned.every((row, i, rows) => i === 0 || rows[i - 1].points >= row.points));
  const editedProfile = { ...profile, sessionKind: 'demo', user: { ...profile.user, name: 'vũ', avatar: 'file:///my-photo.jpg' }, points: 10, total: 264 };
  const custom = getDemoRanking(editedProfile);
  const editedSelf = custom.find(row => row.isCurrentUser);
  assert.equal(editedSelf.id, DEMO_SELF.id); assert.equal(editedSelf.name, 'vũ');
  assert.equal(editedSelf.avatar, 'file:///my-photo.jpg'); assert.equal(editedSelf.points, 264);
  assert.equal(editedSelf.rank, 5); assert.equal(editedSelf.pointsSource, 'local');
  assert.equal(custom.some(row => row.name === 'vule'), false);
  const { rank, ...editedMember } = editedSelf;
  assert.deepEqual(getDemoMembers(editedProfile).find(row => row.isCurrentUser), editedMember);
  const registered = getDemoRanking({ sessionKind: 'account', user: { id: 'account-real', name: 'Tên tài khoản', avatar: 'file:///account.jpg' }, total: 9999 });
  assert.equal(registered.length, 5); assert.equal(new Set(registered.map(row => row.id)).size, 5);
  assert.equal(registered[0].id, 'account-real'); assert.equal(registered[0].name, 'Tên tài khoản');
  assert.equal(registered[0].points, 9999); assert.equal(registered[0].isCurrentUser, true);
  assert.equal(registered.some(row => row.id === DEMO_SELF.id), false);
  const switched = getDemoRanking({ sessionKind: 'account', user: { id: 'account-other', name: 'Tài khoản khác' }, total: 0 });
  assert.equal(switched.find(row => row.isCurrentUser).points, 0);
  assert.equal(switched.some(row => row.id === 'account-real'), false);
  assert.equal(profile.total, 348); assert.equal(DEMO_SELF.illustrativePoints, 348);
});

test('Only the full original demo identity tuple is renamed; custom and registered names remain', () => {
  const original = { user: oldUser(), points: 783, total: 905, history: [['11/12/2026', 'Tự tích điểm', 6]], favorites: ['act4'], custom: { retained: true } };
  const snapshot = structuredClone(original);
  const updated = mergeProfile(original, null, true);
  assert.equal(updated.user.name, 'vule'); assert.equal(updated.user.id, 'demo');
  assert.equal(updated.user.email, ''); assert.equal(updated.user.birth, ''); assert.equal(updated.user.country, '');
  assert.equal(updated.points, 783); assert.equal(updated.total, 905); assert.deepEqual(updated.history, original.history); assert.deepEqual(updated.custom, original.custom);
  assert.deepEqual(original, snapshot, 'migration must not mutate its input');
  for (const user of [
    { ...oldUser(), name: 'Tên tôi tự chọn' },
    { ...oldUser(), email: 'mine@example.com' },
    { ...oldUser(), birth: '01/02/2000' },
    { ...oldUser(), country: 'Lào' },
  ]) assert.deepEqual(migrateDemoProfile({ user }, { demo: true }).user, user);
  const registered = { ...oldUser(), id: 'account-real' };
  assert.deepEqual(migrateDemoProfile({ user: registered }, { demo: false }).user, registered);
  const withPhoto = migrateDemoProfile({ user: { ...oldUser(), avatar: 'file:///my-photo.jpg' } }, { demo: true });
  assert.equal(withPhoto.user.name, 'vule'); assert.equal(withPhoto.user.avatar, 'file:///my-photo.jpg');
});

test('Only verified seed posts/comments change; user-created content and message text are preserved', () => {
  const userPost = { id: 'u123', ownerId: 'demo', name: 'Healing', text: 'Đây là bài tôi viết về Vũ Lê.', images: [], createdAt: '2026-12-11T12:00:00Z' };
  const sameIdButUserCreated = { ...oldPost(), ownerId: 'account-real', createdAt: '2026-12-11T12:00:00Z' };
  const customComment = { id: 'comment-user', ownerId: 'demo', name: 'Vũ Lê', text: oldComments()[0].text, createdAt: '2026-12-11T12:00:00Z' };
  const typedMessage = ['me', 'Tôi đã gọi Vũ Lê và Healing, không được sửa câu này.', { id: 'msg-own' }];
  const old = { posts: [oldPost(), userPost, sameIdButUserCreated], postComments: { p1: [...oldComments(), customComment], custom: [oldComments()[0]] }, conversations: { av_nonla: [typedMessage, ['post', { ...oldPost(), likes: 155 }, { id: 'share-1' }], ['post', userPost, { id: 'share-own' }]] } };
  const updated = migrateDemoProfile(old, { demo: true });
  assert.equal(updated.posts[0].name, DEMO_SELF.name); assert.equal(updated.posts[0].likes, 99);
  assert.deepEqual(updated.posts[1], userPost); assert.deepEqual(updated.posts[2], sameIdButUserCreated);
  assert.deepEqual(updated.postComments.p1.slice(0, 2), DEMO_COMMENTS);
  assert.deepEqual(updated.postComments.p1[2], customComment);
  assert.deepEqual(updated.postComments.custom, old.postComments.custom, 'only p1 seed comments are migrated');
  const messages = updated.conversations['demo-vule'];
  assert.deepEqual(messages[0], typedMessage); assert.equal(messages[1][1].name, DEMO_SELF.name); assert.equal(messages[1][1].likes, 155);
  assert.deepEqual(messages[1][2], { id: 'share-1' }); assert.deepEqual(messages[2][1], userPost);
});

test('Avatar/name aliases migrate losslessly into canonical conversations and remain idempotent', () => {
  const conversations = {
    av_nonla: [['me', 'Một tin'], ['me', 'Một tin']],
    'Vũ Lê': [['image', 'file:///saved-photo.png', { id: 'image-1' }]],
    'demo-vule': [['audio', { uri: 'file:///record.m4a', duration: 4 }, { id: 'audio-1' }]],
    av_girl_flag: [['me', 'Nhật Quang trước nâng cấp']],
    av_boy1: [['me', 'Ka Bun trước nâng cấp']],
    av_red: [['me', 'Bá Thiện trước nâng cấp']],
    av_boy2: [['me', 'Chí Phước trước nâng cấp']],
    'private-person': [['me', 'Giữ nguyên người nhận riêng']],
  };
  const old = { user: oldUser(), conversations, contacts: { av_red: { phone: '+84123456789' }, 'demo-ba-thien': { videoUrl: 'https://example.com/own-meeting' }, untouched: { name: 'Healing', note: 'Nội dung tự nhập' } }, following: ['bng_836', 'my_linh', 'custom-person'] };
  const updated = migrateDemoProfile(old, { demo: true });
  assert.equal(totalMessages(updated.conversations), totalMessages(conversations));
  assert.equal(updated.conversations['demo-vule'].length, 4, 'intentional identical messages are not deduplicated');
  assert.deepEqual(updated.conversations['private-person'], conversations['private-person']);
  assert.equal(updated.conversations.av_nonla, undefined);
  assert.equal(updated.conversations['demo-ba-thien'][0][1], 'Bá Thiện trước nâng cấp');
  assert.deepEqual(updated.contacts.av_red, old.contacts.av_red); assert.deepEqual(updated.contacts['demo-ba-thien'], { phone: old.contacts.av_red.phone, ...old.contacts['demo-ba-thien'] }); assert.deepEqual(updated.contacts.untouched, old.contacts.untouched);
  assert.deepEqual(updated.following, ['demo-ba-thien', 'demo-chi-phuoc', 'custom-person']);
  assert.deepEqual(migrateDemoProfile(updated, { demo: true }), updated);
  assert.equal(resolveDemoUser('av_red').name, 'Bá Thiện'); assert.equal(resolveDemoUser('Vũ Lê').name, 'vule'); assert.equal(resolveDemoUser('private-person'), null);
});

test('Version-3 and legacy envelopes upgrade without touching registered credentials or account data', () => {
  const realUser = { id: 'account-a', name: 'Healing', email: 'my@example.com', birth: '01/01/2000', country: 'Việt Nam', avatar: 'file:///real-avatar.png' };
  const account = { ...realUser, password: { salt: 'private', hash: 'private' }, recovery: { hash: 'keep' } };
  const saved = { schemaVersion: 3, accounts: { 'account-a': account }, profiles: { 'account-a': { user: realUser, points: 416, total: 580, posts: [{ id: 'own1', name: 'Healing', ownerId: 'account-a', text: 'My own post' }], conversations: { av_boy1: [['me', 'My private history']] } } }, guest: { user: oldUser(), points: 205, total: 370 }, activeAccountId: 'account-a', rememberSession: true, hasOnboarded: true };
  const snapshot = structuredClone(saved);
  const updated = migrateEnvelope(saved);
  assert.deepEqual(updated.accounts, saved.accounts); assert.deepEqual(updated.profiles['account-a'].user, realUser);
  assert.equal(updated.profiles['account-a'].points, 416); assert.equal(updated.profiles['account-a'].total, 580); assert.deepEqual(updated.profiles['account-a'].posts, saved.profiles['account-a'].posts);
  assert.equal(updated.profiles['account-a'].conversations['demo-ka-bun'][0][1], 'My private history');
  assert.equal(updated.guest.user.name, 'vule'); assert.equal(updated.guest.points, 205); assert.equal(updated.activeAccountId, 'account-a'); assert.equal(updated.rememberSession, true);
  assert.deepEqual(saved, snapshot); assert.deepEqual(migrateEnvelope(updated), updated);
  const legacy = migrateEnvelope({ user: oldUser(), points: 299, total: 400 });
  assert.equal(legacy.guest.user.name, 'vule'); assert.equal(legacy.guest.points, 299);
});
