import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
let configured = false;
async function prepare() {
  if (Platform.OS === 'web') return { ok: false, message: 'Nhắc nhở hệ thống dùng trên ứng dụng điện thoại. Lịch của bạn vẫn có thể lưu trong app.' };
  if (!configured) {
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
    configured = true;
  }
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('greensteps', { name: 'Nhắc nhở sống xanh', importance: Notifications.AndroidImportance.DEFAULT });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return { ok: false, message: 'Chưa được cấp quyền thông báo. Bạn có thể bật quyền trong Cài đặt của điện thoại.' };
  return { ok: true };
}
async function schedule(input, trigger) {
  try {
    const access = await prepare();
    if (!access.ok) return access;
    const notificationId = await Notifications.scheduleNotificationAsync({
      identifier: input.id,
      content: { title: input.title, body: input.body, data: { route: input.route ?? 'home', params: input.params ?? {} }, sound: false },
      trigger: { ...trigger, channelId: Platform.OS === 'android' ? 'greensteps' : undefined },
    });
    return { ok: true, notificationId };
  } catch (error) { return { ok: false, message: 'Chưa đặt được thông báo trên thiết bị này. Hãy thử lại trong bản cài ứng dụng.', detail: error.message }; }
}
export function scheduleReminder(input) {
  const date = new Date(input.date);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) return Promise.resolve({ ok: false, message: 'Chọn thời gian trong tương lai.' });
  return schedule(input, { type: Notifications.SchedulableTriggerInputTypes.DATE, date });
}
export function scheduleDailyReminder(input) {
  return schedule(input, { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: input.hour ?? 20, minute: input.minute ?? 0 });
}
export async function cancelReminder(notificationId) {
  if (!notificationId || Platform.OS === 'web') return { ok: true };
  try { await Notifications.cancelScheduledNotificationAsync(notificationId); return { ok: true }; }
  catch { return { ok: false, message: 'Không hủy được thông báo. Vui lòng thử lại.' }; }
}
