import { DEFAULT_NOTIFICATIONS } from './content.js';
const DEMO_STATE = {
  points: 180,
  total: 348,
  favorites: ['act1', 'act2', 'act3', 'act4'],
  following: [],
  checkinDay: 0,
  lastCheckin: '',
  reminder: false,
  history: [
    ['29/10/2025', 'Phân loại rác nhựa', 10], ['25/10/2025', 'Phân loại rác giấy', 5],
    ['22/10/2025', 'Phân loại rác nhựa', 15], ['13/10/2025', 'Đổi quà “Chậu cây tái chế”', -80],
    ['08/10/2025', 'Phân loại rác giấy', 15], ['02/10/2025', 'Phân loại rác nhựa', 15],
    ['27/09/2025', 'Phân loại rác giấy', 15], ['21/09/2025', 'Phân loại rác nhựa', 15],
    ['12/09/2025', 'Phân loại rác nhựa', 15], ['05/09/2025', 'Phân loại rác giấy', 15],
  ],
  posts: [],
  notifications: DEFAULT_NOTIFICATIONS,
  likedNews: ['n1', 'n2', 'n3', 'n4'],
  savedPosts: [],
  postLikes: {},
  postComments: {
    p1: [
      { name: 'Vũ Lê', text: 'Tuyệt vời quá, cùng lan tỏa lối sống xanh nhé! 🌱' },
      { name: 'Thu Phương', text: 'Mình cũng vừa phân loại rác tại nhà xong 💚' },
    ],
  },
  conversations: {},
  moodNote: 'Tâm trạng\nngày hôm nay?',
  settings: { dark: false, sound: true, notif: true },
  user: { name: 'Healing', email: 'vule@gmail.com', birth: '30/10/2005', country: 'VietNam' },
};

export function createProfile(user = null, demo = false) {
  const base = JSON.parse(JSON.stringify(DEMO_STATE));
  return {
    ...base,
    ...(demo ? {} : { points: 0, total: 0, favorites: [], following: [], history: [], notifications: [], likedNews: [], postComments: {} }),
    user: demo ? { ...base.user, id: 'demo', avatar: 'av_nonla_big' } : { id: user?.id ?? '', name: user?.name ?? '', email: user?.email ?? '', avatar: 'av_nonla_big', birth: '', country: 'Việt Nam' },
    claimedRewards: {}, scans: [], redemptions: [], checkinStreak: 0,
    gameResults: [], gameSchedules: [], botMessages: [], customPlaces: [],
    mapPreferences: { mode: 'walking', avoid: [], stops: [], savedPlaceIds: [] },
    joinedActivities: [], activityPlans: {}, activityReminders: {}, placeNotes: {}, binObservations: {}, handbookBookmarks: [], commitment: false, weeklyGoal: 7,
    savedArticles: [], notificationReadIds: [],
  };
}
export function mergeProfile(saved, user = null, demo = false) {
  const base = createProfile(user, demo);
  if (!saved || typeof saved !== 'object') return base;
  const next = { ...base, ...saved, user: { ...base.user, ...saved.user }, settings: { ...base.settings, ...saved.settings } };
  for (const key of ['history', 'favorites', 'following', 'notifications', 'posts', 'scans', 'redemptions', 'gameResults', 'gameSchedules', 'botMessages', 'joinedActivities', 'customPlaces']) if (!Array.isArray(next[key])) next[key] = base[key];
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  next.mapPreferences = { ...base.mapPreferences, ...(record(next.mapPreferences) ? next.mapPreferences : {}) };
  for (const key of ['avoid', 'stops', 'savedPlaceIds', 'savedPlaces', 'stopPlaces']) if (!Array.isArray(next.mapPreferences[key])) next.mapPreferences[key] = [];
  if (!record(next.placeNotes)) next.placeNotes = {};
  if (!record(next.binObservations)) next.binObservations = {};
  next.points = Math.max(0, Number.isFinite(next.points) ? Math.floor(next.points) : 0);
  next.total = Math.max(next.points, Number.isFinite(next.total) ? Math.floor(next.total) : 0);
  // A previous UI stored the password field on the profile; never retain that field.
  delete next.user.pass; delete next.user.password;
  return next;
}
export function migrateEnvelope(saved) {
  if (saved?.schemaVersion === 3 && saved.accounts && saved.profiles) return saved;
  return { schemaVersion: 3, accounts: {}, profiles: {}, guest: mergeProfile(saved, null, true), activeAccountId: null, rememberSession: false, hasOnboarded: !!saved };
}
