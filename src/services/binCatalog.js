import { distanceMeters, normalizePlaceText, validCoordinates } from './places.js';

// Colours are GreenSteps map symbols, not claims about a bin's physical colour.
export const BIN_KINDS = [
  { id: 'litter_bin', label: 'Thùng công cộng', icon: 'trash-outline', color: '#536975', description: 'Thùng rác nhỏ dành cho người đi bộ; xem vật liệu được ghi nhận tại từng điểm.' },
  { id: 'recycling_container', label: 'Thùng tái chế', icon: 'repeat-outline', color: '#247B62', description: 'Thùng tiếp nhận vật liệu tái chế theo thông tin tại địa điểm.' },
  { id: 'recycling_centre', label: 'Trung tâm tái chế', icon: 'business-outline', color: '#167C87', description: 'Cơ sở tiếp nhận tái chế; kiểm tra vật liệu, giờ mở cửa và điều kiện tiếp nhận.' },
  { id: 'waste_disposal', label: 'Điểm tập kết', icon: 'cube-outline', color: '#78604F', description: 'Vị trí đặt thùng hoặc tập kết rác; kiểm tra quyền tiếp cận và loại rác được nhận.' },
  { id: 'collection_point', label: 'Điểm thu gom', icon: 'location-outline', color: '#477958', description: 'Điểm thu gom chưa xác định dạng thùng hoặc cơ sở.' },
];

export const BIN_MATERIALS = [
  { id: 'paper', label: 'Giấy', icon: 'document-text-outline', color: '#3F76AE', description: 'Giấy, bìa hoặc carton được địa điểm ghi nhận tiếp nhận.' },
  { id: 'plastic', label: 'Nhựa', icon: 'water-outline', color: '#377DA5', description: 'Chỉ mang loại nhựa được ghi trong chi tiết địa điểm.' },
  { id: 'glass', label: 'Thủy tinh', icon: 'wine-outline', color: '#368B80', description: 'Thủy tinh hoặc chai thủy tinh theo thông tin tiếp nhận.' },
  { id: 'metal', label: 'Kim loại', icon: 'cube-outline', color: '#65798C', description: 'Lon, nhôm hoặc kim loại được ghi nhận tiếp nhận.' },
  { id: 'organic', label: 'Hữu cơ', icon: 'leaf-outline', color: '#55833D', description: 'Rác thực phẩm, cành lá hoặc hữu cơ theo thông tin tại điểm.' },
  { id: 'batteries', label: 'Pin', icon: 'battery-charging-outline', color: '#B57520', description: 'Điểm có ghi nhận nhận pin; kiểm tra loại pin cụ thể trước khi mang đến.' },
  { id: 'electronics', label: 'Điện tử', icon: 'hardware-chip-outline', color: '#8063A7', description: 'Thiết bị điện hoặc điện tử được địa điểm ghi nhận tiếp nhận.' },
  { id: 'textiles', label: 'Quần áo', icon: 'shirt-outline', color: '#A36D91', description: 'Quần áo, vải hoặc giày dép theo thông tin tiếp nhận.' },
  { id: 'general', label: 'Rác thường', icon: 'trash-outline', color: '#536975', description: 'Rác thông thường được ghi nhận; không bao gồm pin hay rác nguy hại.' },
];

const kindById = new Map(BIN_KINDS.map(item => [item.id, item]));
const materialById = new Map(BIN_MATERIALS.map(item => [item.id, item]));
const observationStatuses = new Set(['available', 'full', 'damaged', 'removed']);
const aliases = {
  paper: ['giay', 'bia carton', 'carton', 'cardboard', 'paper', 'sach'],
  plastic: ['chai nhua', 'vo chai nhua', 'nhua', 'plastic', 'pet'],
  glass: ['chai thuy tinh', 'thuy tinh', 'glass'],
  metal: ['kim loai', 'sat vun', 'vo lon', 'lon nhom', 'nhom', 'lon', 'metal', 'cans'],
  organic: ['rac thuc pham', 'thuc an thua', 'rac vuon', 'canh la', 'huu co', 'organic'],
  batteries: ['thu hoi pin', 'pin cu', 'binh ac quy', 'ac quy', 'batteries', 'battery', 'pin'],
  electronics: ['rac dien tu', 'do dien tu', 'thiet bi dien nho', 'thiet bi dien', 'dien tu', 'dien thoai', 'may tinh', 'man hinh', 'electronics'],
  textiles: ['quan ao', 'giay dep', 'vai det may', 'det may', 'vai soi', 'textiles', 'clothes'],
  general: ['rac sinh hoat', 'rac thong thuong', 'rac thuong', 'rac hon hop', 'general waste', 'trash'],
};

function words(value) {
  return normalizePlaceText(value).replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function hasPhrase(text, phrase) {
  return ` ${text} `.includes(` ${phrase} `);
}

function removePhrase(text, phrase) {
  return ` ${text} `.split(` ${phrase} `).join(' ').trim().replace(/\s+/g, ' ');
}

export function getPlaceKind(place) {
  if (kindById.has(place?.kind)) return place.kind;
  if (place?.amenity === 'waste_basket') return 'litter_bin';
  if (place?.amenity === 'waste_disposal') return 'waste_disposal';
  if (place?.recyclingType === 'centre' || place?.recycling_type === 'centre') return 'recycling_centre';
  if (place?.recyclingType === 'container' || place?.recycling_type === 'container') return 'recycling_container';
  // Legacy saved/custom places describe accepted categories, not a physical bin type.
  return 'collection_point';
}

export function getPlaceMaterialIds(place) {
  if (Array.isArray(place?.materialIds)) return [...new Set(place.materialIds.filter(id => materialById.has(id)))];
  // Recover precise acceptance from old saved records without turning 'hazardous'
  // into 'batteries', or 'recycle' into acceptance of every recyclable material.
  const labels = Array.isArray(place?.acceptedMaterials) ? place.acceptedMaterials.map(words) : [];
  const ids = labels.flatMap(label => parseSearch(label).materials);
  if (place?.categories?.includes('organic')) ids.push('organic');
  if (place?.categories?.includes('general')) ids.push('general');
  return [...new Set(ids)];
}

export function getBinVisual(place) {
  const kind = kindById.get(getPlaceKind(place));
  const materials = getPlaceMaterialIds(place);
  // Distinguish special handling at small bins/points; a centre stays a centre.
  const specific = kind.id === 'recycling_centre' ? null : ['batteries', 'electronics', 'organic', 'textiles'].find(id => materials.includes(id));
  const visual = specific ? materialById.get(specific) : kind;
  return { icon: visual.icon, color: visual.color, label: specific ? `${kind.label} · ${visual.label}` : kind.label };
}

function parseSearch(value) {
  let rest = words(String(value ?? '').slice(0, 300));
  for (const term of ['thung rac cong cong', 'diem thu gom', 'diem thu hoi', 'thung rac', 'gan vi tri cua toi', 'gan toi', 'quanh day', 'gan day', 'gan nhat', 'near me', 'public bin', 'waste bin', 'thu gom', 'thu hoi', 'thung', 'tim', 'va']) rest = removePhrase(rest, term);
  const materials = new Set();
  // Long phrases first: 'giày dép' must not be mistaken for unaccented 'giấy'.
  const terms = Object.entries(aliases).flatMap(([id, values]) => values.map(term => ({ id, term }))).sort((a, b) => b.term.length - a.term.length);
  for (const { id, term } of terms) {
    // 'Chợ Lớn' is a place-name search, not a request for metal cans.
    if (term === 'lon' && rest !== 'lon') continue;
    if (hasPhrase(rest, term)) { materials.add(id); rest = removePhrase(rest, term); }
  }
  const categories = [];
  for (const [term, category] of [['tai che', 'recycle'], ['recycling', 'recycle'], ['tai su dung', 'reuse'], ['nguy hai', 'hazardous']]) {
    if (hasPhrase(rest, term)) { categories.push(category); rest = removePhrase(rest, term); }
  }
  return { materials: [...materials], categories, tokens: rest.split(' ').filter(Boolean) };
}

function compareText(a, b) {
  const left = normalizePlaceText(a), right = normalizePlaceText(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Local filtering only. maxDistance is metres; distance is straight-line distance.
 * An absent/unknown material never matches a specific material request.
 * observations are private user notes, not current or community-verified status.
 */
export function filterBinPlaces(places, {
  query = '', kind = 'all', material = 'all', savedOnly = false, savedIds = [],
  origin = null, maxDistance = null, sort = 'distance', observations = {}, observedStatus = 'all',
} = {}) {
  const search = parseSearch(query);
  const saved = savedIds instanceof Set ? savedIds : new Set(Array.isArray(savedIds) ? savedIds : []);
  const radius = maxDistance != null && maxDistance !== '' && Number.isFinite(Number(maxDistance)) && Number(maxDistance) >= 0 ? Number(maxDistance) : null;
  const originKnown = validCoordinates(origin);
  return (Array.isArray(places) ? places : []).filter(place => place && typeof place === 'object').map(place => {
    const observation = observations instanceof Map ? observations.get(place.id) : observations?.[place.id];
    return { ...place, kind: getPlaceKind(place), materialIds: getPlaceMaterialIds(place), distance: distanceMeters(origin, place.coords),
      observation: observationStatuses.has(observation?.status) ? { ...observation } : null };
  }).filter(place => {
    if (kind !== 'all' && place.kind !== kind) return false;
    if (material !== 'all' && !place.materialIds.includes(material)) return false;
    if (savedOnly && !saved.has(place.id)) return false;
    if (originKnown && radius !== null && (place.distance === null || place.distance > radius)) return false;
    if (observedStatus !== 'all' && (place.observation?.status || 'unknown') !== observedStatus) return false;
    if (!search.materials.every(id => place.materialIds.includes(id))) return false;
    if (!search.categories.every(category => place.categories?.includes(category) || (category === 'recycle' && ['recycling_container', 'recycling_centre'].includes(place.kind)))) return false;
    const accepted = Array.isArray(place.acceptedMaterials) ? place.acceptedMaterials : [];
    const text = words(`${place.name || ''} ${place.addr || ''} ${accepted.join(' ')} ${kindById.get(place.kind).label}`);
    return search.tokens.every(token => text.includes(token));
  }).sort((a, b) => {
    const sampleOrder = Number(!!a.sample) - Number(!!b.sample);
    if (sampleOrder) return sampleOrder;
    if (!['name', 'alpha'].includes(sort)) {
      const distanceOrder = (a.distance ?? Infinity) - (b.distance ?? Infinity);
      if (Number.isFinite(distanceOrder) && distanceOrder !== 0) return distanceOrder;
      if (a.distance === null && b.distance !== null) return 1;
      if (b.distance === null && a.distance !== null) return -1;
    }
    return compareText(a.name, b.name) || compareText(a.addr, b.addr) || compareText(a.id, b.id);
  });
}
