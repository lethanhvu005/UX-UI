import { distanceMeters, normalizePlaceText, validCoordinates } from './places.js';
import { BIN_KINDS, getPlaceKind } from './binCatalog.js';

const ENDPOINTS = {
  overpass: process.env.EXPO_PUBLIC_OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
  route: process.env.EXPO_PUBLIC_OSRM_URL || 'https://router.project-osrm.org',
  search: process.env.EXPO_PUBLIC_PHOTON_URL || 'https://photon.komoot.io/api/',
};
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_PLACES = 100;
const CACHE_TTL = 5 * 60 * 1000;
const DISCOVERY_TIMEOUT = 9000;
const ADDRESS_TIMEOUT = 6000;
const ROUTE_TIMEOUT = 8000;
const MIN_DISCOVERY_INTERVAL = 3000;
const createDiscoveryState = () => ({ cache: new Map(), pending: new Map(), lastStartedAt: -Infinity, retryAt: 0, error: null });
const defaultDiscoveryState = createDiscoveryState();
// Alternate injected transports have independent state (also keeps fixtures
// isolated); the app always uses one configured Overpass endpoint, never failover.
const injectedDiscoveryStates = new WeakMap();
const addressCache = new Map();
let lastSearchAt = 0;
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
const serviceLabels = { discovery: 'Nguồn điểm thu gom OSM', address: 'Dịch vụ tìm địa chỉ', route: 'Dịch vụ vẽ đường', map: 'Dịch vụ bản đồ' };
const timeNow = options => typeof options?.now === 'function' ? options.now() : Date.now();
const boundedTimeout = (value, fallback) => Number.isFinite(Number(value)) && Number(value) > 0 ? Math.max(1, Math.min(Math.round(Number(value)), fallback)) : fallback;

function mapError(code, service = 'map', extra = {}) {
  const label = serviceLabels[service] || serviceLabels.map;
  const messages = {
    aborted: `Đã hủy yêu cầu ${service === 'discovery' ? 'tìm điểm thu gom' : service === 'address' ? 'tìm địa chỉ' : service === 'route' ? 'vẽ đường' : 'bản đồ'}.`,
    timeout: `${label} phản hồi quá lâu. Yêu cầu đã dừng; dữ liệu đã lưu vẫn được giữ.`,
    network: `Không kết nối được ${label.toLowerCase()}. Kiểm tra Internet rồi thử lại.`,
    denied: `${label} đang từ chối yêu cầu từ mạng này. Bạn vẫn có thể xem điểm đã lưu, thêm địa điểm riêng hoặc mở Google Maps.`,
    rate_limit: `${label} đang giới hạn lượt gọi. Vui lòng chờ trước khi thử lại.`,
    upstream: `${label} tạm thời không phản hồi. Dữ liệu đã lưu vẫn được giữ.`,
    invalid_response: `${label} trả dữ liệu không hợp lệ. Chưa thể xác định địa điểm từ phản hồi này.`,
    too_large: `${label} trả quá nhiều dữ liệu. Hãy tìm trong bán kính nhỏ hơn.`,
    cooldown: `${label} đang tạm nghỉ giữa các yêu cầu. Vui lòng chờ một chút rồi thử lại.`,
    no_route: 'Không tìm thấy tuyến đường phù hợp giữa các điểm này. Thử chọn điểm khác hoặc mở Google Maps.',
  };
  const error = new Error(messages[code] || messages.upstream);
  error.name = code === 'aborted' ? 'AbortError' : code === 'timeout' ? 'TimeoutError' : 'MapServiceError';
  Object.assign(error, { code, service }, extra);
  return error;
}

function retryAfterMilliseconds(value, now) {
  if (value == null || String(value).trim() === '') return null;
  const text = String(value).trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const milliseconds = Number(text) * 1000;
    return Number.isSafeInteger(Math.ceil(milliseconds)) ? milliseconds : null;
  }
  const when = Date.parse(text);
  return Number.isFinite(when) ? Math.max(0, when - now) : null;
}

export async function fetchMapJson(url, { signal, timeout = 9000, fetcher = fetch, service = 'map', now, jsonBody, headers = {} } = {}) {
  if (signal?.aborted) throw mapError('aborted', service);
  const controller = new AbortController();
  let reader, interrupted, rejectInterrupted, finished = false;
  const interruption = new Promise((_, reject) => { rejectInterrupted = reject; });
  const stop = code => {
    if (interrupted || finished) return;
    interrupted = mapError(code, service);
    // Reject explicitly: some transports ignore AbortSignal or hang in read().
    rejectInterrupted(interrupted);
    controller.abort();
    try { Promise.resolve(reader?.cancel()).catch(() => {}); } catch {}
  };
  const cancel = () => stop('aborted');
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => stop('timeout'), boundedTimeout(timeout, 15000));
  const read = async () => {
    if (interrupted) throw interrupted;
    const request = { signal: controller.signal, headers: { Accept: 'application/json', ...headers } };
    if (jsonBody !== undefined) {
      request.method = 'POST';
      request.headers['Content-Type'] = 'application/json';
      request.body = JSON.stringify(jsonBody);
    }
    const response = await fetcher(url, request);
    if (interrupted) throw interrupted;
    if (!response?.ok) {
      const status = Number(response?.status) || 0;
      const clock = timeNow({ now });
      const retryAfterMs = retryAfterMilliseconds(response?.headers?.get?.('retry-after'), clock);
      const code = status === 429 ? 'rate_limit' : [401, 403].includes(status) ? 'denied' : 'upstream';
      throw mapError(code, service, { status, retryAfterMs, retryAt: retryAfterMs == null ? null : clock + retryAfterMs });
    }
    if (Number(response.headers?.get?.('content-length')) > MAX_BYTES) throw mapError('too_large', service);
    let raw = '';
    if (response.body?.getReader && typeof TextDecoder !== 'undefined') {
      reader = response.body.getReader();
      const decoder = new TextDecoder(); let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (interrupted) throw interrupted;
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) throw mapError('too_large', service);
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
    } else raw = await response.text();
    if (interrupted) throw interrupted;
    if (raw.length > MAX_BYTES) throw mapError('too_large', service);
    try { return JSON.parse(raw); } catch { throw mapError('invalid_response', service); }
  };
  try {
    return await Promise.race([read(), interruption]);
  } catch (error) {
    if (interrupted) throw interrupted;
    if (error?.service) throw error;
    throw mapError('network', service);
  } finally {
    finished = true;
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    controller.abort();
    try { reader?.releaseLock(); } catch {}
  }
}

function sourceResponseError(data, service = 'discovery') {
  const detail = String(data?.error?.message || data?.error || data?.remark || '');
  const code = /denied|forbidden|blocked|banned|unauthori[sz]ed|not allowed/i.test(detail) ? 'denied' :
    /timed?\s*out|timeout/i.test(detail) ? 'timeout' : /rate.?limit|too many requests/i.test(detail) ? 'rate_limit' : 'upstream';
  return mapError(code, service);
}
export function parseRecyclingPlaces(data) {
  if (data?.error || (data?.remark && /denied|forbidden|blocked|banned|unauthori[sz]ed/i.test(String(data.remark)))) throw sourceResponseError(data);
  if (!Array.isArray(data?.elements)) throw mapError('invalid_response', 'discovery');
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
  if (!result.length && data.remark) throw sourceResponseError(data);
  return result;
}
export function recyclingQuery(center, radius = 3000) {
  if (!validCoordinates(center)) throw new Error('Chọn một khu vực hợp lệ trên bản đồ.');
  const distance = Math.max(500, Math.min(5000, Math.round(Number(radius) || 3000)));
  return `[out:json][timeout:7];nwr["amenity"~"^(waste_basket|recycling|waste_disposal)$"](around:${distance},${center.latitude.toFixed(6)},${center.longitude.toFixed(6)});out center tags ${MAX_PLACES};`;
}

function discoveryState(options = {}) {
  if (typeof options.fetcher !== 'function') return defaultDiscoveryState;
  let state = injectedDiscoveryStates.get(options.fetcher);
  if (!state) { state = createDiscoveryState(); injectedDiscoveryStates.set(options.fetcher, state); }
  return state;
}

export function getDiscoveryStatus(options = {}) {
  const state = discoveryState(options), now = timeNow(options);
  const serviceBlocked = state.retryAt > now;
  const retryAt = Math.max(state.retryAt, state.lastStartedAt + MIN_DISCOVERY_INTERVAL);
  if (retryAt <= now) return { blocked: false, retryAt: 0, retryAfterMs: 0, code: null, message: '' };
  return { blocked: true, retryAt, retryAfterMs: retryAt - now,
    code: serviceBlocked ? state.error?.code || 'cooldown' : 'cooldown',
    message: serviceBlocked ? state.error?.message || mapError('cooldown', 'discovery').message : mapError('cooldown', 'discovery').message };
}

function retainFailure(state, error, now) {
  if (error.name === 'AbortError') return;
  const defaults = { denied: 5 * 60 * 1000, rate_limit: 60000, timeout: 20000, network: 10000, invalid_response: 30000, too_large: 10000, upstream: 30000 };
  const requestedDelay = Number.isFinite(error.retryAt) ? Math.max(0, error.retryAt - now) : null;
  const delay = Math.max(1000, requestedDelay ?? defaults[error.code] ?? 30000);
  state.retryAt = Math.max(state.retryAt, now + delay, state.lastStartedAt + MIN_DISCOVERY_INTERVAL);
  state.error = error;
  error.retryAt = state.retryAt;
  error.retryAfterMs = state.retryAt - now;
}

function cacheCoverage(entry, center, radius) {
  const sameCenter = entry.center.latitude === center.latitude && entry.center.longitude === center.longitude;
  // distanceMeters rounds. Add one metre for shifted centres so the guaranteed
  // covered radius never relies on rounding down an uncovered sliver.
  const offset = sameCenter ? 0 : distanceMeters(entry.center, center) + 1;
  const coveredRadius = Math.max(0, Math.min(radius, entry.radius - offset));
  return { complete: coveredRadius >= radius, radius: coveredRadius, requestedRadius: radius,
    center: { ...center }, sourceCenter: { ...entry.center }, sourceRadius: entry.radius, offset };
}

function discoveryResult(entry, center, radius, { cached = false, deduplicated = false } = {}) {
  const coverage = cacheCoverage(entry, center, radius);
  const places = entry.places.filter(place => distanceMeters(center, place.coords) <= radius);
  const partial = entry.partial || !coverage.complete;
  const cacheReason = !cached ? null : coverage.offset === 0 && entry.radius === radius ? 'exact' : coverage.complete ? 'covered' : 'nearby';
  const notice = cached && !coverage.complete ? `Dùng ${places.length} điểm đã tải gần khu vực này; phạm vi mới chưa được tải đầy đủ. Chọn “Tải mới khu vực này” để bổ sung.` :
    partial ? `Nguồn điểm thu gom chỉ trả một phần dữ liệu; hiện có ${places.length} điểm trong phần đã nhận.` :
      cached ? `Dùng ${places.length} điểm đã tải cho khu vực này, không cần chờ nguồn trực tuyến.` : '';
  return { places, center: { ...center }, radius, fetchedAt: entry.fetchedAt, cached, partial, coverage, cacheReason, notice, deduplicated };
}

function cachedDiscovery(state, center, radius, now) {
  const candidates = [];
  for (const [key, entry] of state.cache) {
    if (now - entry.fetchedAt >= CACHE_TTL || entry.fetchedAt > now + 60000) { state.cache.delete(key); continue; }
    const result = discoveryResult(entry, center, radius, { cached: true });
    const closeEnough = result.coverage.offset <= Math.min(250, radius * 0.15) && entry.radius >= radius * 0.85;
    // An empty result is reusable only when the old search covered the whole
    // requested area and was complete; never turn partial coverage into 'no bins'.
    if ((result.coverage.complete || closeEnough) && (result.places.length > 0 || (result.coverage.complete && !entry.partial))) candidates.push(result);
  }
  candidates.sort((a, b) => Number(a.partial) - Number(b.partial) || Number(b.coverage.complete) - Number(a.coverage.complete) || b.fetchedAt - a.fetchedAt || a.coverage.offset - b.coverage.offset);
  return candidates[0] || null;
}

function subscribeDiscovery(entry, signal) {
  if (signal?.aborted) return Promise.reject(mapError('aborted', 'discovery'));
  return new Promise((resolve, reject) => {
    const token = {}; let done = false;
    const finish = (callback, value) => {
      if (done) return;
      done = true; signal?.removeEventListener('abort', cancel); entry.subscribers.delete(token);
      callback(value);
      // One caller cancelling must not cancel another caller's identical search.
      if (!entry.settled && entry.subscribers.size === 0) entry.controller.abort();
    };
    const cancel = () => finish(reject, mapError('aborted', 'discovery'));
    entry.subscribers.add(token);
    signal?.addEventListener('abort', cancel, { once: true });
    entry.promise.then(value => finish(resolve, value), error => finish(reject, error));
  });
}

export async function discoverRecycling(center, radius = 3000, options = {}) {
  if (options.signal?.aborted) throw mapError('aborted', 'discovery');
  const boundedRadius = Math.max(500, Math.min(5000, Math.round(Number(radius) || 3000)));
  const query = recyclingQuery(center, boundedRadius);
  const position = { latitude: center.latitude, longitude: center.longitude };
  const state = discoveryState(options), now = timeNow(options);
  if (!options.forceRefresh) {
    const cached = cachedDiscovery(state, position, boundedRadius, now);
    if (cached) return cached;
  }
  const timeout = boundedTimeout(options.timeout, DISCOVERY_TIMEOUT);
  const requestKey = `${query}|${timeout}`;
  const current = state.pending.get(requestKey);
  if (current && !current.controller.signal.aborted) {
    return discoveryResult(await subscribeDiscovery(current, options.signal), position, boundedRadius, { deduplicated: true });
  }
  const status = getDiscoveryStatus(options);
  if (status.blocked) throw mapError('cooldown', 'discovery', { ...status, reason: status.code, code: 'cooldown' });
  state.lastStartedAt = now;
  const entry = { controller: new AbortController(), subscribers: new Set(), settled: false, promise: null };
  entry.promise = Promise.resolve().then(async () => {
    try {
      const json = await fetchMapJson(`${ENDPOINTS.overpass}?data=${encodeURIComponent(query)}`, { ...options, signal: entry.controller.signal, timeout, service: 'discovery' });
      const places = parseRecyclingPlaces(json).filter(place => distanceMeters(position, place.coords) <= boundedRadius);
      const partial = !!json.remark || json.elements.length >= MAX_PLACES;
      if (!places.length && partial) throw sourceResponseError(json);
      const result = { places, center: position, radius: boundedRadius, fetchedAt: timeNow(options), partial };
      state.cache.set(query, result);
      if (state.cache.size > 10) state.cache.delete(state.cache.keys().next().value);
      state.retryAt = 0; state.error = null;
      return result;
    } catch (error) {
      retainFailure(state, error, timeNow(options));
      throw error;
    } finally {
      entry.settled = true;
      if (state.pending.get(requestKey) === entry) state.pending.delete(requestKey);
    }
  });
  state.pending.set(requestKey, entry);
  return discoveryResult(await subscribeDiscovery(entry, options.signal), position, boundedRadius);
}
export function parseAddressResults(data) {
  if (data?.error) throw sourceResponseError(data, 'address');
  if (!Array.isArray(data?.features)) throw mapError('invalid_response', 'address');
  return data.features.filter(f => f?.geometry?.type === 'Point' && validCoordinates({ latitude: f.geometry.coordinates?.[1], longitude: f.geometry.coordinates?.[0] })).slice(0, 5).map((f, i) => {
    const p = f.properties ?? {};
    return { id: `address-${p.osm_type || ''}-${p.osm_id || i}`, name: p.name || p.street || p.city || 'Vị trí tìm được',
      addr: [...new Set([p.housenumber, p.street, p.district, p.city, p.state, p.country].filter(Boolean))].join(', '),
      coords: { latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0] }, source: 'photon' };
  });
}
export async function searchMapAddress(query, options = {}) {
  if (options.signal?.aborted) throw mapError('aborted', 'address');
  const text = String(query || '').trim().slice(0, 200);
  if (text.length < 3) throw new Error('Nhập ít nhất 3 ký tự để tìm địa chỉ.');
  const key = normalizePlaceText(text), cached = addressCache.get(key);
  if (cached) return cached;
  if (!options.fetcher && Date.now() - lastSearchAt < 1200) throw new Error('Vui lòng chờ một chút trước khi tìm tiếp.');
  lastSearchAt = Date.now();
  const data = await fetchMapJson(`${ENDPOINTS.search}?q=${encodeURIComponent(text)}&limit=5&lang=en`, { ...options, timeout: boundedTimeout(options.timeout, ADDRESS_TIMEOUT), service: 'address' });
  const result = parseAddressResults(data); addressCache.set(key, result);
  if (addressCache.size > 30) addressCache.delete(addressCache.keys().next().value);
  return result;
}
// The route profile must be selected by server, not only the /route/v1/ URL
// segment: a car-only OSRM server will otherwise return car routes for walkers.
const ROUTE_PROFILE_BASES = {
  driving: process.env.EXPO_PUBLIC_OSRM_DRIVING_URL || ENDPOINTS.route,
  walking: process.env.EXPO_PUBLIC_OSRM_WALKING_URL || 'https://routing.openstreetmap.de/routed-foot',
};
const MOTORCYCLE_BASE = process.env.EXPO_PUBLIC_VALHALLA_URL || 'https://valhalla1.openstreetmap.de';
function routePositions(origin, destination, stops) {
  const positions = [origin, ...stops.slice(0,3).map(p => p.coords || p), destination];
  if (!positions.every(validCoordinates)) throw new Error('Cần tọa độ điểm xuất phát, điểm dừng và điểm đến để vẽ đường.');
  return positions;
}
export function motorcycleRouteBody(origin, destination, stops = []) {
  return {
    locations: routePositions(origin, destination, stops).map(c => ({ lat: c.latitude, lon: c.longitude, type: 'break' })),
    costing: 'motorcycle',
    costing_options: { motorcycle: { use_highways: 0, use_trails: 0 } },
    format: 'osrm', shape_format: 'geojson', units: 'kilometers',
  };
}
export function transportRouteUrl(origin, destination, stops = [], mode = 'driving') {
  if (mode !== 'motorcycle' && !Object.hasOwn(ROUTE_PROFILE_BASES, mode)) throw new Error('Phương tiện chưa hỗ trợ vẽ tuyến trên bản đồ.');
  const positions = routePositions(origin, destination, stops);
  if (mode === 'motorcycle') return `${MOTORCYCLE_BASE.replace(/\/$/, '')}/route`;
  const endpoint = ROUTE_PROFILE_BASES[mode].replace(/\/$/,'');
  return `${endpoint}/route/v1/driving/${positions.map(c => `${c.longitude.toFixed(6)},${c.latitude.toFixed(6)}`).join(';')}?overview=full&geometries=geojson&steps=true&alternatives=false`;
}
export function drivingRouteUrl(origin, destination, stops = []) {
  return transportRouteUrl(origin, destination, stops, 'driving');
}
export function routeInstruction(step) {
  const type = step.maneuver?.type, modifier = step.maneuver?.modifier, road = step.name ? ` vào ${step.name}` : '';
  if (type === 'depart') return `Xuất phát${road}`;
  if (type === 'arrive') return 'Đến điểm dừng';
  if (type === 'roundabout' || type === 'rotary') return `Vào vòng xuyến${step.maneuver.exit ? `, đi lối ra ${step.maneuver.exit}` : ''}${road}`;
  const directions = { left:'Rẽ trái',right:'Rẽ phải','slight left':'Chếch trái','slight right':'Chếch phải','sharp left':'Ngoặt trái','sharp right':'Ngoặt phải',uturn:'Quay đầu',straight:'Đi thẳng' };
  return `${directions[modifier] || (type === 'merge' ? 'Nhập làn' : 'Đi tiếp')}${road}`;
}
export function parseDrivingRoute(data, mode = 'driving') {
  const route = data?.routes?.[0];
  if (['NoRoute', 'NoSegment'].includes(data?.code)) throw mapError('no_route', 'route');
  if (data?.code !== 'Ok' || !route || !Array.isArray(route.geometry?.coordinates)) throw mapError('invalid_response', 'route');
  const rawCoordinates = route.geometry.coordinates.filter(Array.isArray).map(c => ({ latitude:c[1], longitude:c[0] })).filter(validCoordinates);
  if (rawCoordinates.length < 2 || !Number.isFinite(route.distance) || route.distance < 0 || !Number.isFinite(route.duration) || route.duration < 0) throw mapError('invalid_response', 'route');
  const stride = Math.max(1, Math.ceil(rawCoordinates.length / 3000));
  const coordinates = rawCoordinates.filter((_, i) => i % stride === 0 || i === rawCoordinates.length - 1);
  return { coordinates, distance: route.distance, duration: route.duration,
    steps: (route.legs || []).flatMap(leg => (leg.steps || []).map(step => ({ text:routeInstruction(step), distance:step.distance, duration:step.duration }))),
    fetchedAt:Date.now(), source:mode === 'motorcycle' ? 'Valhalla / OpenStreetMap' : 'OSRM / OpenStreetMap', mode };
}
export async function fetchTransportRoute(origin, destination, stops = [], mode = 'driving', options = {}) {
  const url = transportRouteUrl(origin, destination, stops, mode);
  const request = { ...options, timeout: boundedTimeout(options.timeout, ROUTE_TIMEOUT), service: 'route' };
  if (mode === 'motorcycle') {
    request.jsonBody = motorcycleRouteBody(origin, destination, stops);
    request.headers = { ...options.headers, 'X-Client-Id': 'github.com/lethanhvu005/UX-UI' };
  }
  return parseDrivingRoute(await fetchMapJson(url, request), mode);
}
export async function fetchDrivingRoute(origin, destination, stops = [], options = {}) {
  return fetchTransportRoute(origin, destination, stops, 'driving', options);
}
export const routeDistanceLabel = distance => distance < 1000 ? `${Math.round(distance)} m` : `${(distance / 1000).toFixed(1).replace('.',',')} km`;
export function durationLabel(seconds) {
  const minutes = Math.max(1,Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
}
