import { BIN_MATERIALS } from '../services/binCatalog.js';

// Optional illustrative map layer. These coordinates are NOT surveyed bins.
// VKU address: https://vku.udn.vn/vi/lien-he/ (470 Trần Đại Nghĩa).
// Approximate campus centre: https://mapcarta.com/W338489785 (OSM way 338489785),
// cross-checked against the VKU business listing at the same address.
// Only the campus is the geographic anchor; every bin below is an invented
// demonstration position/material combination, not a real collection claim.
// Keep this layer out of profile seeds/migrations and live discovery caches.
const VKU_ANCHOR = { latitude: 15.97504, longitude: 108.25236 };

export const MAP_SAMPLE_REGIONS = Object.freeze([
  Object.freeze({ id: 'vku', label: 'Gần VKU', viewport: Object.freeze({ ...VKU_ANCHOR, zoom: 15 }) }),
  Object.freeze({ id: 'ngu-hanh-son', label: 'Ngũ Hành Sơn', viewport: Object.freeze({ latitude: 16.008, longitude: 108.25, zoom: 12 }) }),
  Object.freeze({ id: 'da-nang', label: 'Toàn Đà Nẵng', viewport: Object.freeze({ latitude: 16.035, longitude: 108.2115, zoom: 11 }) }),
]);

const materialLabels = Object.fromEntries(BIN_MATERIALS.map(item => [item.id, item.label]));
const materialCategories = { paper: 'recycle', plastic: 'recycle', glass: 'recycle', metal: 'recycle', organic: 'organic', textiles: 'reuse', general: 'general' };
const namePrefixes = {
  litter_bin: 'Thùng rác',
  recycling_container: 'Thùng tái chế',
  recycling_centre: 'Điểm tái chế',
  waste_disposal: 'Điểm tập kết rác',
  collection_point: 'Điểm thu gom',
};

function sampleBin(id, area, title, locality, latitude, longitude, kind, materialIds) {
  return Object.freeze({
    id: `demo-bin-${id}`, source: 'demo', sample: true, demoArea: area,
    name: `${namePrefixes[kind]} ${title}`,
    addr: `Vị trí minh họa ${locality}, Đà Nẵng`,
    coords: Object.freeze({ latitude, longitude }), kind,
    materialIds: Object.freeze([...materialIds]),
    categories: Object.freeze([...new Set(materialIds.map(material => materialCategories[material]))]),
    acceptedMaterials: Object.freeze(materialIds.map(material => `Minh họa: ${materialLabels[material]}`)),
    acceptanceKnown: false, verified: false,
    coordinateEvidence: 'illustrative', materialEvidence: 'illustrative', hoursVerified: false,
    hours: 'Chưa xác minh — điểm mẫu', access: null,
    note: 'Dữ liệu mẫu để trải nghiệm bản đồ. Vị trí và nhóm vật liệu chỉ minh họa; chưa xác minh có thùng rác tại đây. Kiểm tra điểm thật và nhãn tiếp nhận trước khi mang rác đến.',
  });
}

// Twelve fixed offsets within roughly 500 m of the campus anchor. Directional
// names identify the demonstration layout, not actual campus facilities.
const vkuOffsets = [
  ['01', 'Trần Đại Nghĩa', 0.00065, 0.00115, 'litter_bin', ['general']],
  ['02', 'Phía bắc', 0.00115, 0.00025, 'recycling_container', ['paper', 'plastic']],
  ['03', 'Phía tây', 0.00035, -0.00105, 'recycling_container', ['glass', 'metal']],
  ['04', 'Phía đông nam', -0.00055, 0.00065, 'collection_point', ['textiles']],
  ['05', 'Phía tây nam', -0.00105, -0.00045, 'litter_bin', ['organic']],
  ['06', 'Phía tây bắc', 0.00165, -0.00125, 'recycling_container', ['paper']],
  ['07', 'Phía đông bắc', 0.00225, 0.00165, 'litter_bin', ['general']],
  ['08', 'Vòng ngoài phía nam', -0.00215, 0.00115, 'recycling_container', ['plastic', 'metal']],
  ['09', 'Vòng ngoài phía tây', -0.00255, -0.00205, 'collection_point', ['paper']],
  ['10', 'Vòng ngoài phía bắc', 0.00325, -0.00035, 'litter_bin', ['general']],
  ['11', 'Vòng ngoài đông nam', -0.00335, 0.00225, 'recycling_container', ['paper', 'plastic']],
  ['12', 'Vòng ngoài phía đông', 0.00095, 0.00325, 'litter_bin', ['general']],
];

// Wider Ngũ Hành Sơn and urban Đà Nẵng points are deliberately illustrative,
// placed near broad locality anchors rather than claiming a bin at an address.
const neighborhoodPoints = [
  ['nhs-01', 'ngu-hanh-son', 'Trần Đại Nghĩa phía bắc', 15.9843, 108.2517, 'litter_bin', ['general']],
  ['nhs-02', 'ngu-hanh-son', 'Nam Kỳ Khởi Nghĩa', 15.9810, 108.2468, 'recycling_container', ['paper', 'plastic']],
  ['nhs-03', 'ngu-hanh-son', 'Hòa Quý', 15.9876, 108.2408, 'litter_bin', ['organic']],
  ['nhs-04', 'ngu-hanh-son', 'Võ Chí Công', 15.9942, 108.2436, 'collection_point', ['textiles']],
  ['nhs-05', 'ngu-hanh-son', 'Minh Mạng', 16.0084, 108.2558, 'recycling_container', ['glass']],
  ['nhs-06', 'ngu-hanh-son', 'Lê Văn Hiến', 16.0056, 108.2566, 'recycling_centre', ['paper', 'plastic', 'glass', 'metal']],
  ['nhs-07', 'ngu-hanh-son', 'Non Nước', 15.9955, 108.2671, 'litter_bin', ['general']],
  ['nhs-08', 'ngu-hanh-son', 'Hòa Hải', 15.9868, 108.2611, 'recycling_container', ['plastic', 'metal']],
  ['nhs-09', 'ngu-hanh-son', 'Nguyễn Duy Trinh', 15.9957, 108.2565, 'waste_disposal', ['general']],
  ['nhs-10', 'ngu-hanh-son', 'Khuê Mỹ', 16.0245, 108.2501, 'recycling_container', ['paper', 'plastic']],
  ['nhs-11', 'ngu-hanh-son', 'Vạn Tiến Dũng', 16.0168, 108.2481, 'litter_bin', ['organic']],
  ['nhs-12', 'ngu-hanh-son', 'Chương Dương', 16.0291, 108.2434, 'litter_bin', ['general']],
  ['nhs-13', 'ngu-hanh-son', 'Trần Văn Dư', 16.0345, 108.2524, 'collection_point', ['textiles']],
  ['nhs-14', 'ngu-hanh-son', 'Mỹ An', 16.0405, 108.2470, 'recycling_container', ['glass', 'metal']],
  ['nhs-15', 'ngu-hanh-son', 'Hoàng Kế Viêm', 16.0422, 108.2468, 'litter_bin', ['general']],
  ['nhs-16', 'ngu-hanh-son', 'Trục Ngũ Hành Sơn', 16.0325, 108.2398, 'recycling_container', ['paper', 'plastic']],
  ['dn-01', 'da-nang', 'Hải Châu trung tâm', 16.0604, 108.2197, 'recycling_centre', ['paper', 'plastic', 'glass', 'metal']],
  ['dn-02', 'da-nang', 'Bạch Đằng', 16.0684, 108.2242, 'litter_bin', ['general']],
  ['dn-03', 'da-nang', 'Trần Phú', 16.0740, 108.2213, 'recycling_container', ['paper', 'plastic']],
  ['dn-04', 'da-nang', 'Nguyễn Văn Linh', 16.0617, 108.2108, 'collection_point', ['textiles']],
  ['dn-05', 'da-nang', 'Thanh Khê', 16.0665, 108.1900, 'litter_bin', ['general']],
  ['dn-06', 'da-nang', 'Hà Huy Tập', 16.0628, 108.1807, 'recycling_container', ['metal', 'glass']],
  ['dn-07', 'da-nang', 'Điện Biên Phủ', 16.0669, 108.1696, 'waste_disposal', ['general']],
  ['dn-08', 'da-nang', 'Liên Chiểu', 16.0758, 108.1498, 'recycling_container', ['paper', 'plastic']],
  ['dn-09', 'da-nang', 'Nguyễn Lương Bằng', 16.0917, 108.1489, 'collection_point', ['organic']],
  ['dn-10', 'da-nang', 'Sơn Trà', 16.0837, 108.2397, 'litter_bin', ['general']],
  ['dn-11', 'da-nang', 'Phạm Văn Đồng', 16.0726, 108.2436, 'recycling_container', ['plastic', 'metal']],
  ['dn-12', 'da-nang', 'Cẩm Lệ', 16.0193, 108.1993, 'collection_point', ['paper', 'textiles']],
];

export const DA_NANG_SAMPLE_BINS = Object.freeze([
  ...vkuOffsets.map(([id, title, latitudeOffset, longitudeOffset, kind, materials]) => sampleBin(
    `vku-${id}`, 'vku', `VKU – ${title}`, 'gần VKU, 470 Trần Đại Nghĩa, Ngũ Hành Sơn',
    Number((VKU_ANCHOR.latitude + latitudeOffset).toFixed(6)), Number((VKU_ANCHOR.longitude + longitudeOffset).toFixed(6)), kind, materials,
  )),
  ...neighborhoodPoints.map(([id, area, title, latitude, longitude, kind, materials]) => sampleBin(
    id, area, title, `khu vực ${title}${area === 'ngu-hanh-son' && !title.includes('Ngũ Hành Sơn') ? ', Ngũ Hành Sơn' : ''}`,
    latitude, longitude, kind, materials,
  )),
]);

const namesById = new Map(DA_NANG_SAMPLE_BINS.map(place => [place.id, place.name]));
const legacyNamesById = new Map([
  ...vkuOffsets.map(([id, title]) => [`demo-bin-vku-${id}`, `Thùng mẫu VKU ${id} · ${title}`]),
  ...neighborhoodPoints.map(([id, , title]) => [`demo-bin-${id}`, `Thùng mẫu ${title}`]),
]);

// Saved places and route stops keep snapshots. Refresh only an untouched legacy
// title; preserve every other field and any name the user has customized.
export function refreshSampleBinName(place) {
  const name = namesById.get(place?.id);
  if (!name || place.source !== 'demo' || place.sample !== true || place.name !== legacyNamesById.get(place.id)) return place;
  return { ...place, name };
}
