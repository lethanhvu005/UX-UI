import { distanceMeters, normalizePlaceText, validCoordinates } from './places.js';
import { BIN_KINDS, getPlaceKind } from './binCatalog.js';

const ENDPOINTS = {
  overpass: process.env.EXPO_PUBLIC_OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
  route: process.env.EXPO_PUBLIC_OSRM_URL || 'https://router.project-osrm.org',
  search: process.env.EXPO_PUBLIC_PHOTON_URL || 'https://photon.komoot.io/api/',
};
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_PLACES = 100;
const discoveryCache = new Map();
const addressCache = new Map();
let lastSearchAt = 0;
let lastDiscoveryAt = 0;
const knownMaterials = [
  ['paper','Giấy','recycle','paper'],['cardboard','Bìa carton','recycle','paper'],['cartons','Hộp carton','recycle','paper'],
  ['glass','Thủy tinh','recycle','glass'],['glass_bottles','Chai thủy tinh','recycle','glass'],
  ['plastic','Nhựa','recycle','plastic'],['plastic_bottles','Chai nhựa','recycle','plastic'],['plastic_packaging','Bao bì nhựa','recycle','plastic'],
  ['plastic_bags','Túi nhựa','recycle','plastic'],['PET','Nhựa PET','recycle','plastic'],
  ['cans','Lon','recycle','metal'],['metal','Kim loại','recycle','metal'],['scrap_metal','Sắt vụn','recycle','metal'],
  ['aluminium','Nhôm','recycle','metal'],['batteries','Pin','hazardous','batteries'],['car_batteries','Ắc quy xe','hazardous','batteries'],
  ['small_electrical_appliances','Thiết bị điện nhỏ','hazardous','electronics'],['small_appliances','Thiết bị điện nhỏ','hazardous','electronics'],
  ['electrical_appliances','Thiết bị điện','hazardous','electronics'],['electronics','Điện tử','hazardous','electronics'],
  ['computers','Máy tính','hazardous','electronics'],['mobile_phones','Điện thoại','hazardous','electronics'],['tv_monitor','TV / màn hình','hazardous','electronics'],
  ['waste_oil','Dầu thải','hazardous',null],['fluorescent_tubes','Đèn huỳnh quang','hazardous',null],
  ['organic','Hữu cơ','organic','organic'],['green_waste','Cành lá','organic','organic'],['garden_waste','Rác vườn','organic','organic'],
  ['food_waste','Thức ăn thừa','organic','organic'],['textiles','Vải / dệt may','reuse','textiles'],
  ['clothes','Quần áo','reuse','textiles'],['shoes','Giày dép','reuse','textiles'],['books','Sách','reuse','paper'],
];
const wasteAliases = {
  trash: ['Rác thường','general','general'], general: ['Rác thường','general','general'], rubbish: ['Rác thường','general','general'],
  mixed: ['Rác hỗn hợp','general','general'], residual: ['Rác còn lại','general','general'],
  household: ['Rác sinh hoạt','general','general'], domestic: ['Rác sinh hoạt','general','general'],
  food: ['Thức ăn thừa','organic','organic'], bio: ['Hữu cơ','organic','organic'],
  cigarettes: ['Đầu lọc thuốc lá',null,null], dog_excrement: ['Chất thải thú cưng',null,null],
  sharps: ['Vật sắc nhọn y tế','hazardous',null], needles: ['Kim tiêm','hazardous',null],
};
const publicAccessValues = new Set(['yes', 'public', 'permissive']);
const inactiveTags = ['disused', 'abandoned', 'demolished', 'removed', 'destroyed', 'construction', 'proposed'];

function taggedMaterials(tags) {
  // recycling:* and waste describe acceptance. material=* only describes what
  // the container is made of and must never be used as acceptance evidence.
  const accepted = knownMaterials.filter(([tag]) => String(tags[`recycling:${tag}`]).toLowerCase() === 'yes');
  const wasteValues = String(tags.waste || '').split(';').map(value => value.trim().toLowerCase()).filter(Boolean);
  for (const value of wasteValues) {
    const known = knownMaterials.find(([tag]) => tag.toLowerCase() === value);
    if (known && String(tags[`recycling:${known[0]}`]).toLowerCase() !== 'no') {
      // Accepting glass/plastic as waste is not evidence that a general bin
      // sends it for recycling. Preserve the material without promising reuse.
      const recyclingKnown = tags.amenity === 'recycling' || String(tags[`recycling:${known[0]}`]).toLowerCase() === 'yes';
      accepted.push(recyclingKnown || !['recycle', 'reuse'].includes(known[2]) ? known : [known[0], known[1], null, known[3]]);
    }
    else if (wasteAliases[value]) accepted.push([value, ...wasteAliases[value]]);
  }
  return accepted;
}
export async function fetchMapJson(url, { signal, timeout = 20000, fetcher = fetch } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (signal?.aborted) controller.abort(); else signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
  try {
    const response = await fetcher(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (response.status === 429) throw new Error('Dịch vụ bản đồ đang giới hạn lượt gọi. Vui lòng chờ một lát rồi thử lại.');
    if (!response.ok) throw new Error(`Dịch vụ bản đồ tạm không phản hồi (${response.status}). Vui lòng thử lại.`);
    const length = Number(response.headers?.get?.('content-length'));
    if (length > MAX_BYTES) throw new Error('Khu vực có quá nhiều dữ liệu. Hãy tìm trong bán kính nhỏ hơn.');
    let raw = '';
    if (response.body?.getReader && typeof TextDecoder !== 'undefined') {
      const reader = response.body.getReader(), decoder = new TextDecoder(); let bytes = 0;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) { await reader.cancel(); throw new Error('Khu vực có quá nhiều dữ liệu. Hãy tìm trong bán kính nhỏ hơn.'); }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
    } else raw = await response.text();
    if (raw.length > MAX_BYTES) throw new Error('Khu vực có quá nhiều dữ liệu. Hãy tìm trong bán kính nhỏ hơn.');
    try { return JSON.parse(raw); } catch { throw new Error('Dịch vụ bản đồ trả dữ liệu không hợp lệ. Vui lòng thử lại.'); }
  } catch (error) {
    if (controller.signal.aborted) {
      const canceled = new Error(timedOut ? 'Kết nối bản đồ quá lâu. Kiểm tra mạng rồi thử lại.' : 'Đã hủy yêu cầu bản đồ.');
      canceled.name = timedOut ? 'TimeoutError' : 'AbortError'; throw canceled;
    }
    if (/fetch|network|Failed|Network/i.test(error.message)) throw new Error('Không kết nối được bản đồ trực tuyến. Kiểm tra Internet rồi thử lại.');
    throw error;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
}
export function parseRecyclingPlaces(data) {
  if (data?.error) throw new Error('Nguồn điểm thu gom đang từ chối yêu cầu từ mạng này. Bạn vẫn có thể dùng bản đồ, tìm địa chỉ, mở Google Maps hoặc thêm địa điểm riêng.');
  if (!Array.isArray(data?.elements)) throw new Error('Không nhận được danh sách điểm thu gom hợp lệ.');
  const result = [], ids = new Set();
  for (const element of data.elements) {
    if (!element || typeof element !== 'object') continue;
    const tags = element.tags ?? {}, access = String(tags.access || '').trim().toLowerCase();
    if (!['recycling', 'waste_basket', 'waste_disposal'].includes(tags.amenity)) continue;
    // Explicitly restricted sites are not a public-bin suggestion. Missing
    // access information remains unknown; absence is not proof of public access.
    if (access && !publicAccessValues.has(access)) continue;
    if (inactiveTags.some(key => (tags[key] && !['no', 'false', '0'].includes(String(tags[key]).toLowerCase())) || tags[`${key}:amenity`])) continue;
    if (!['node','way','relation'].includes(element.type) || !Number.isSafeInteger(element.id) || element.id <= 0) continue;
    const coords = { latitude: element.lat ?? element.center?.lat, longitude: element.lon ?? element.center?.lon };
    if (!validCoordinates(coords)) continue;
    const id = `osm-${element.type}-${element.id}`;
    if (ids.has(id)) continue; ids.add(id);
    const accepted = taggedMaterials(tags);
    const categories = [...new Set(accepted.map(row => row[2]).filter(Boolean))];
    const materialIds = [...new Set(accepted.map(row => row[3]).filter(Boolean))];
    const kind = getPlaceKind({ amenity: tags.amenity, recyclingType: tags.recycling_type });
    const label = BIN_KINDS.find(item => item.id === kind).label;
    const address = tags['addr:full'] || [tags['addr:housenumber'],tags['addr:street'],tags['addr:suburb'],tags['addr:city']].filter(Boolean).join(', ');
    result.push({ id, source: 'osm', sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`, sample: false,
      name: String(tags['name:vi'] || tags.name || tags.operator || label).slice(0, 160),
      addr: String(address || `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`).slice(0, 250), coords, categories,
      kind, amenity: tags.amenity, recyclingType: tags.recycling_type || null, materialIds,
      acceptedMaterials: [...new Set(accepted.map(row => row[1]))], acceptanceKnown: accepted.length > 0,
      materialTags: accepted.map(row => row[0]), access: access || null,
      hours: String(tags.opening_hours || '').slice(0, 200),
      note: `Địa điểm do cộng đồng đánh dấu trên OpenStreetMap. ${accepted.length ? 'Xem đúng loại vật liệu được ghi nhận trước khi mang đến.' : 'Chưa có thông tin vật liệu tiếp nhận.'}${access ? '' : ' Quyền tiếp cận chưa được ghi nhận.'}`,
    });
    if (result.length >= MAX_PLACES) break;
  }
  return result;
}
export function recyclingQuery(center, radius = 3000) {
  if (!validCoordinates(center)) throw new Error('Chọn một khu vực hợp lệ trên bản đồ.');
  const distance = Math.max(500, Math.min(5000, Math.round(Number(radius) || 3000)));
  return `[out:json][timeout:15];nwr["amenity"~"^(waste_basket|recycling|waste_disposal)$"](around:${distance},${center.latitude.toFixed(6)},${center.longitude.toFixed(6)});out center tags ${MAX_PLACES};`;
}
export async function discoverRecycling(center, radius = 3000, options = {}) {
  const boundedRadius = Math.max(500, Math.min(5000, Math.round(Number(radius) || 3000)));
  const query = recyclingQuery(center, boundedRadius), key = query;
  const cached = discoveryCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) return { ...cached, cached: true };
  if (!options.fetcher && Date.now() - lastDiscoveryAt < 3000) throw new Error('Vui lòng chờ vài giây trước khi tìm khu vực tiếp theo.');
  lastDiscoveryAt = Date.now();
  const json = await fetchMapJson(`${ENDPOINTS.overpass}?data=${encodeURIComponent(query)}`, options);
  const places = parseRecyclingPlaces(json).filter(place => distanceMeters(center, place.coords) <= boundedRadius);
  const result = { places, center, radius: boundedRadius, fetchedAt: Date.now(), cached: false, partial: !!json.remark || json.elements.length >= MAX_PLACES };
  discoveryCache.set(key, result); if (discoveryCache.size > 10) discoveryCache.delete(discoveryCache.keys().next().value);
  return result;
}
export function parseAddressResults(data) {
  return (Array.isArray(data?.features) ? data.features : []).filter(f => f.geometry?.type === 'Point' && validCoordinates({ latitude: f.geometry.coordinates?.[1], longitude: f.geometry.coordinates?.[0] })).slice(0, 5).map((f, i) => {
    const p = f.properties ?? {};
    return { id: `address-${p.osm_type || ''}-${p.osm_id || i}`, name: p.name || p.street || p.city || 'Vị trí tìm được',
      addr: [...new Set([p.housenumber, p.street, p.district, p.city, p.state, p.country].filter(Boolean))].join(', '),
      coords: { latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0] }, source: 'photon' };
  });
}
export async function searchMapAddress(query, options = {}) {
  const text = String(query || '').trim().slice(0, 200);
  if (text.length < 3) throw new Error('Nhập ít nhất 3 ký tự để tìm địa chỉ.');
  const key = normalizePlaceText(text), cached = addressCache.get(key);
  if (cached) return cached;
  if (!options.fetcher && Date.now() - lastSearchAt < 1200) throw new Error('Vui lòng chờ một chút trước khi tìm tiếp.');
  lastSearchAt = Date.now();
  const data = await fetchMapJson(`${ENDPOINTS.search}?q=${encodeURIComponent(text)}&limit=5&lang=en`, options);
  const result = parseAddressResults(data); addressCache.set(key, result);
  if (addressCache.size > 30) addressCache.delete(addressCache.keys().next().value);
  return result;
}
export function drivingRouteUrl(origin, destination, stops = []) {
  const positions = [origin,...stops.slice(0,3).map(p => p.coords || p),destination];
  if (!positions.every(validCoordinates)) throw new Error('Cần tọa độ điểm xuất phát, điểm dừng và điểm đến để vẽ đường.');
  return `${ENDPOINTS.route.replace(/\/$/,'')}/route/v1/driving/${positions.map(c => `${c.longitude.toFixed(6)},${c.latitude.toFixed(6)}`).join(';')}?overview=full&geometries=geojson&steps=true&alternatives=false`;
}
export function routeInstruction(step) {
  const type = step.maneuver?.type, modifier = step.maneuver?.modifier, road = step.name ? ` vào ${step.name}` : '';
  if (type === 'depart') return `Xuất phát${road}`;
  if (type === 'arrive') return 'Đến điểm dừng';
  if (type === 'roundabout' || type === 'rotary') return `Vào vòng xuyến${step.maneuver.exit ? `, đi lối ra ${step.maneuver.exit}` : ''}${road}`;
  const directions = { left:'Rẽ trái',right:'Rẽ phải','slight left':'Chếch trái','slight right':'Chếch phải','sharp left':'Ngoặt trái','sharp right':'Ngoặt phải',uturn:'Quay đầu',straight:'Đi thẳng' };
  return `${directions[modifier] || (type === 'merge' ? 'Nhập làn' : 'Đi tiếp')}${road}`;
}
export function parseDrivingRoute(data) {
  const route = data?.routes?.[0];
  if (data?.code !== 'Ok' || !route || !Array.isArray(route.geometry?.coordinates)) throw new Error('Không tìm thấy đường ô tô giữa các điểm này. Thử chọn điểm khác hoặc mở Google Maps.');
  const rawCoordinates = route.geometry.coordinates.map(c => ({ latitude:c[1], longitude:c[0] })).filter(validCoordinates);
  if (rawCoordinates.length < 2 || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) throw new Error('Dữ liệu lộ trình không hợp lệ. Vui lòng thử lại.');
  const stride = Math.max(1, Math.ceil(rawCoordinates.length / 3000));
  const coordinates = rawCoordinates.filter((_, i) => i % stride === 0 || i === rawCoordinates.length - 1);
  return { coordinates, distance: route.distance, duration: route.duration,
    steps: (route.legs || []).flatMap(leg => (leg.steps || []).map(step => ({ text:routeInstruction(step), distance:step.distance, duration:step.duration }))),
    fetchedAt:Date.now(), source:'OSRM', mode:'driving' };
}
export async function fetchDrivingRoute(origin, destination, stops = [], options = {}) {
  return parseDrivingRoute(await fetchMapJson(drivingRouteUrl(origin,destination,stops),options));
}
export const routeDistanceLabel = distance => distance < 1000 ? `${Math.round(distance)} m` : `${(distance / 1000).toFixed(1).replace('.',',')} km`;
export function durationLabel(seconds) {
  const minutes = Math.max(1,Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
}
