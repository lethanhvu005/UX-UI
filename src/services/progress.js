// Pure business rules, shared by UI and regression tests. Dates use local calendar days.
export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const displayDate = (date = new Date()) => `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
export function parseHistoryDate(row) {
  if (row[4]) return new Date(row[4]);
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(row[0] ?? '');
  if (!match) return new Date(NaN);
  const date = new Date(+match[3], +match[2] - 1, +match[1]);
  return date.getDate() === +match[1] && date.getMonth() === +match[2] - 1 ? date : new Date(NaN);
}
export function filterHistory(history, period, now = new Date()) {
  if (period === 'all') return history;
  const start = new Date(now.getFullYear(), now.getMonth(), period === 'month' ? 1 : now.getDate());
  if (period === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return history.filter(row => { const date = parseHistoryDate(row); return date >= start && date < end; });
}
export const earned = rows => rows.reduce((sum, row) => sum + Math.max(0, Number(row[2]) || 0), 0);
export function claimReward(state, { id, points, label }, now = new Date()) {
  if (!id || typeof id !== 'string' || !Number.isInteger(points) || points <= 0 || points > 1000) return { ok: false, reason: 'Phần thưởng không hợp lệ.', state };
  if (state.claimedRewards?.[id]) return { ok: false, reason: 'Bạn đã nhận điểm cho hoạt động này.', state, duplicate: true };
  return { ok: true, points, state: {
    ...state, points: state.points + points, total: state.total + points,
    claimedRewards: { ...(state.claimedRewards ?? {}), [id]: now.toISOString() },
    history: [[displayDate(now), label, points, id, now.toISOString(), 'earned'], ...state.history],
  } };
}
export const CHECKIN_POINTS = [2, 2, 3, 5, 3, 5, 10];
export function nextCheckin(state, now = new Date()) {
  const today = localDay(now);
  let last = state.lastCheckin ?? '';
  if (last && !/^\d{4}-\d{2}-\d{2}$/.test(last)) {
    const legacy = new Date(last); last = Number.isNaN(legacy.getTime()) ? '' : localDay(legacy);
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const checkedToday = last === today;
  const index = checkedToday ? (Math.max(1, state.checkinStreak ?? state.checkinDay ?? 1) - 1) % 7 : (last === localDay(yesterday) ? (state.checkinStreak ?? state.checkinDay ?? 0) % 7 : 0);
  return { today, last, checkedToday, index, points: CHECKIN_POINTS[index], consecutive: last === localDay(yesterday) };
}
export function checkIn(state, now = new Date()) {
  const next = nextCheckin(state, now);
  if (next.checkedToday || next.last > next.today) return { ok: false, state, reason: 'Bạn đã điểm danh hôm nay. Hẹn bạn vào ngày mai!' };
  const result = claimReward(state, { id: `checkin:${next.today}`, points: next.points, label: 'Điểm danh hằng ngày' }, now);
  if (!result.ok) return result;
  return { ...result, state: { ...result.state, lastCheckin: next.today, checkinStreak: next.consecutive ? (state.checkinStreak ?? state.checkinDay ?? 0) + 1 : 1, checkinDay: (next.index + 1) % 7 } };
}
export function redeem(state, gift, requestId, now = new Date()) {
  if (!gift || !requestId || !Number.isInteger(gift.cost) || gift.cost <= 0) return { ok: false, state, reason: 'Quà tặng không hợp lệ.' };
  if (state.redemptions?.some(r => r.id === requestId)) return { ok: false, state, reason: 'Yêu cầu này đã được ghi nhận.', duplicate: true };
  if (state.points < gift.cost) return { ok: false, state, reason: `Bạn cần thêm ${gift.cost - state.points} điểm để đổi quà này.` };
  const redemption = { id: requestId, giftId: gift.id, name: gift.name, img: gift.img, cost: gift.cost, createdAt: now.toISOString(), status: 'saved', code: `GS-${requestId.replace(/[^a-z0-9]/gi, '').slice(-10).toUpperCase()}` };
  return { ok: true, gift, redemption, state: {
    ...state, points: state.points - gift.cost,
    redemptions: [redemption, ...(state.redemptions ?? [])],
    history: [[displayDate(now), `Đổi quà “${gift.name}”`, -gift.cost, requestId, now.toISOString(), 'redeemed'], ...state.history],
  } };
}
export function saveScan(state, scan, now = new Date()) {
  const categories = { plastic: 'recycle', paper: 'recycle', glass: 'recycle', organic: 'organic', battery: 'hazardous', clothes: 'reuse', carton: 'recycle' };
  if (!scan?.id || !categories[scan.materialId]) return { ok: false, state, reason: 'Chọn loại vật liệu trước khi xác nhận.' };
  if ((state.scans ?? []).some(s => s.id === scan.id)) return { ok: false, state, duplicate: true, reason: 'Lượt phân loại này đã được lưu.' };
  const weight = scan.weightKg == null || scan.weightKg === '' ? null : Number(scan.weightKg);
  if (weight != null && (!Number.isFinite(weight) || weight <= 0 || weight > 1000)) return { ok: false, state, reason: 'Khối lượng cần lớn hơn 0 và không quá 1.000 kg.' };
  const result = claimReward(state, { id: `scan:${scan.id}`, points: 5, label: `Phân loại ${scan.label ?? 'rác'}` }, now);
  if (!result.ok) return result;
  return { ...result, state: { ...result.state, scans: [{ ...scan, category: categories[scan.materialId], weightKg: weight, createdAt: now.toISOString() }, ...(state.scans ?? [])] } };
}
export function scanSummary(scans, now = new Date()) {
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()); weekStart.setDate(weekStart.getDate() - (weekStart.getDay() + 6) % 7);
  const totals = { recycle: 0, organic: 0, hazardous: 0, reuse: 0 };
  let weight = 0, weighed = 0;
  for (const scan of scans) { totals[scan.category] = (totals[scan.category] ?? 0) + 1; if (Number.isFinite(scan.weightKg) && scan.weightKg > 0) { weight += scan.weightKg; weighed++; } }
  const week = scans.filter(s => new Date(s.createdAt) >= weekStart && new Date(s.createdAt) <= now);
  const daily = Array.from({ length: 7 }, (_, i) => { const date = new Date(weekStart); date.setDate(date.getDate() + i); return { day: localDay(date), label: i === 6 ? 'CN' : `T${i + 2}`, count: week.filter(s => localDay(new Date(s.createdAt)) === localDay(date)).length }; });
  return { totals, count: scans.length, weekCount: week.length, weight, weighed, daily };
}
