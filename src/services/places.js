// Existing Figma sample cards are retained as examples, not a verified directory.
export const SAMPLE_PLACES = [
  { id: 'figma-A', name: 'Công viên cộng đồng A', addr: '460 Trần Đại Nghĩa, Ngũ Hành Sơn, TP. Đà Nẵng', categories: ['organic', 'recycle'], sample: true },
  { id: 'figma-B', name: 'Công viên cộng đồng B', addr: '120 Lê Văn Hiến, Ngũ Hành Sơn, TP. Đà Nẵng', categories: ['organic', 'recycle'], sample: true },
  { id: 'figma-C', name: 'Công viên cộng đồng C', addr: '85 Võ Nguyên Giáp, Sơn Trà, TP. Đà Nẵng', categories: ['recycle'], sample: true },
];

export const PLACE_CATEGORIES = [
  ['all', 'Tất cả'], ['recycle', 'Tái chế'], ['organic', 'Hữu cơ'], ['hazardous', 'Pin / nguy hại'], ['reuse', 'Tái sử dụng'], ['general', 'Rác thường'],
];

export const TRAVEL_MODES = [
  { id: 'driving', icon: 'car-outline', label: 'Ô tô' },
  { id: 'motorcycle', icon: 'motorbike', mc: true, label: 'Xe máy' },
  { id: 'transit', icon: 'bus-outline', label: 'Xe buýt' },
  { id: 'walking', icon: 'walk-outline', label: 'Đi bộ' },
];

// Migrate saved transport preferences from earlier versions.
export function normalizeTravelMode(mode, fallback = 'walking') {
  const migrated = mode === 'bicycling' ? 'motorcycle' : mode;
  return TRAVEL_MODES.some(item => item.id === migrated) ? migrated : fallback;
}

export function normalizePlaceText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim().replace(/\s+/g, ' ');
}

export function validCoordinates(value) {
  return value && Number.isFinite(value.latitude) && Number.isFinite(value.longitude) && Math.abs(value.latitude) <= 90 && Math.abs(value.longitude) <= 180;
}

export function distanceMeters(a, b) {
  if (!validCoordinates(a) || !validCoordinates(b)) return null;
  const rad = n => n * Math.PI / 180;
  const deltaLat = rad(b.latitude - a.latitude);
  const deltaLon = rad(b.longitude - a.longitude);
  const term = Math.sin(deltaLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(deltaLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(term))));
}

export function distanceLabel(meters) {
  if (meters == null) return 'Chưa có tọa độ';
  return meters < 1000 ? `${meters} m đường thẳng` : `${(meters / 1000).toFixed(1).replace('.', ',')} km đường thẳng`;
}

export function filterPlaces(places, { query = '', category = 'all', savedOnly = false, savedIds = [], origin = null } = {}) {
  const search = normalizePlaceText(query);
  return places.filter(place => (!search || normalizePlaceText(`${place.name} ${place.addr}`).includes(search)) &&
    (category === 'all' || place.categories?.includes(category)) && (!savedOnly || savedIds.includes(place.id)))
    .map(place => ({ ...place, distance: distanceMeters(origin, place.coords) }))
    .sort((a, b) => (Number(!!a.sample) - Number(!!b.sample)) || ((a.distance ?? Infinity) - (b.distance ?? Infinity)) ||
      normalizePlaceText(a.name).localeCompare(normalizePlaceText(b.name)) || String(a.id).localeCompare(String(b.id)));
}

function destination(place) {
  if (validCoordinates(place?.coords)) return `${place.coords.latitude},${place.coords.longitude}`;
  return String(place?.addr || place?.name || '').trim();
}

export function mapsDirectionsUrl({ place, origin, mode = 'walking', stops = [], avoid = [] }) {
  mode = normalizeTravelMode(mode);
  const googleMode = mode === 'motorcycle' ? 'two-wheeler' : mode;
  const params = [['api', '1'], ['destination', destination(place)], ['travelmode', googleMode], ['dir_action', 'navigate']];
  if (validCoordinates(origin)) params.push(['origin', `${origin.latitude},${origin.longitude}`]);
  const waypoints = stops.filter(stop => stop?.id !== place?.id && destination(stop)).slice(0, 3).map(destination);
  if (waypoints.length && mode !== 'transit') params.push(['waypoints', waypoints.join('|')]);
  const allowedAvoid = avoid.filter(item => ['tolls', 'highways', 'ferries'].includes(item));
  if (allowedAvoid.length && mode === 'driving') params.push(['avoid', allowedAvoid.join(',')]);
  return `https://www.google.com/maps/dir/?${params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}`;
}

export function mapsSearchUrl(query, origin) {
  const term = String(query || 'điểm thu gom rác tái chế').trim();
  const near = validCoordinates(origin) ? ` gần ${origin.latitude},${origin.longitude}` : '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(term + near)}`;
}

export function validatePlace({ name, addr, categories, kind }) {
  if (!String(name ?? '').trim()) return 'Nhập tên điểm thu gom.';
  if (String(name).trim().length > 100) return 'Tên điểm thu gom tối đa 100 ký tự.';
  if (!String(addr ?? '').trim()) return 'Nhập địa chỉ để có thể mở chỉ đường.';
  if (String(addr).trim().length > 250) return 'Địa chỉ tối đa 250 ký tự.';
  const knownKind = ['litter_bin', 'recycling_container', 'recycling_centre', 'waste_disposal', 'collection_point'].includes(kind);
  if (!categories?.length && !knownKind) return 'Chọn ít nhất một loại vật liệu được thu gom.';
  return null;
}
