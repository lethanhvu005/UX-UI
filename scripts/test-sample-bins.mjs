import test from 'node:test';
import assert from 'node:assert/strict';
import { DA_NANG_SAMPLE_BINS, MAP_SAMPLE_REGIONS, refreshSampleBinName } from '../src/data/sampleBins.js';
import { BIN_KINDS, BIN_MATERIALS, filterBinPlaces } from '../src/services/binCatalog.js';
import { distanceMeters, validCoordinates } from '../src/services/places.js';
import { createProfile, mergeProfile, migrateEnvelope } from '../src/data/state.js';

const bins = DA_NANG_SAMPLE_BINS;
const vku = MAP_SAMPLE_REGIONS.find(region => region.id === 'vku').viewport;

test('Forty stable sample records have unique IDs and valid illustrative Da Nang coordinates', async () => {
  assert.equal(bins.length, 40);
  assert.equal(new Set(bins.map(bin => bin.id)).size, bins.length);
  assert.equal(new Set(bins.map(bin => bin.name)).size, bins.length);
  assert.equal(new Set(bins.map(bin => `${bin.coords.latitude},${bin.coords.longitude}`)).size, bins.length);
  for (const bin of bins) {
    assert.match(bin.id, /^demo-bin-(?:vku|nhs|dn)-\d{2}$/);
    assert.ok(validCoordinates(bin.coords));
    assert.ok(bin.coords.latitude >= 15.95 && bin.coords.latitude <= 16.13, bin.id);
    assert.ok(bin.coords.longitude >= 108.13 && bin.coords.longitude <= 108.29, bin.id);
    assert.doesNotMatch(bin.name, /mẫu|demo|VKU\s+\d{2}/i);
    assert.match(bin.addr, /Vị trí minh họa.*Đà Nẵng/);
  }
  const reloaded = await import('../src/data/sampleBins.js?stable-record-check');
  assert.deepEqual(reloaded.DA_NANG_SAMPLE_BINS, bins);
});

test('Regional coverage prioritizes Ngu Hanh Son and places twelve demo bins near the VKU anchor', () => {
  const nearCampus = bins.filter(bin => bin.demoArea === 'vku');
  const neighborhood = bins.filter(bin => bin.demoArea === 'ngu-hanh-son');
  const otherCity = bins.filter(bin => bin.demoArea === 'da-nang');
  assert.equal(nearCampus.length, 12);
  assert.equal(neighborhood.length, 16);
  assert.equal(otherCity.length, 12);
  assert.ok(nearCampus.length + neighborhood.length >= 22);
  for (const bin of nearCampus) {
    assert.ok(distanceMeters(vku, bin.coords) <= 550, bin.id);
    assert.match(bin.addr, /VKU.*470 Trần Đại Nghĩa.*Ngũ Hành Sơn/);
  }
  for (const bin of neighborhood) {
    assert.ok(distanceMeters(vku, bin.coords) < 9000, bin.id);
    assert.match(bin.addr, /Ngũ Hành Sơn/);
  }
  assert.ok(otherCity.some(bin => bin.addr.includes('Liên Chiểu')));
  assert.ok(otherCity.some(bin => bin.addr.includes('Sơn Trà')));
  assert.ok(otherCity.some(bin => bin.addr.includes('Cẩm Lệ')));
});

test('Every record labels location, materials and hours as illustrative without real-world acceptance claims', () => {
  const validKinds = new Set(BIN_KINDS.map(kind => kind.id));
  const validMaterials = new Set(BIN_MATERIALS.map(material => material.id));
  assert.equal(new Set(bins.map(bin => bin.kind)).size, 5);
  for (const bin of bins) {
    assert.equal(bin.source, 'demo');
    assert.equal(bin.sample, true);
    assert.equal(bin.verified, false);
    assert.equal(bin.acceptanceKnown, false);
    assert.equal(bin.coordinateEvidence, 'illustrative');
    assert.equal(bin.materialEvidence, 'illustrative');
    assert.equal(bin.hoursVerified, false);
    assert.match(bin.hours, /Chưa xác minh.*điểm mẫu/);
    assert.match(bin.note, /chưa xác minh có thùng rác/i);
    assert.ok(validKinds.has(bin.kind));
    assert.ok(bin.materialIds.length > 0 && bin.materialIds.every(material => validMaterials.has(material)));
    assert.ok(bin.acceptedMaterials.every(label => label.startsWith('Minh họa: ')));
    assert.equal(bin.access, null);
    assert.equal(bin.sourceUrl, undefined);
    assert.equal(bin.status, undefined);
    assert.equal(bin.fullness, undefined);
    assert.equal(bin.rating, undefined);
    assert.equal(bin.categories.includes('hazardous'), false);
    assert.equal(bin.materialIds.some(material => ['batteries', 'electronics'].includes(material)), false);
  }
});

test('Illustrative locations support accent-insensitive locality and material filters, with no battery fallback', () => {
  assert.equal(filterBinPlaces(bins, { query: 'VKU' }).length, 12);
  assert.equal(filterBinPlaces(bins, { query: 'ngu hanh son' }).length, 28);
  const plasticNearCampus = filterBinPlaces(bins, { query: 'chai nhua VKU', origin: vku, maxDistance: 1000 });
  assert.ok(plasticNearCampus.length >= 3);
  assert.ok(plasticNearCampus.every(bin => bin.demoArea === 'vku' && bin.materialIds.includes('plastic')));
  assert.equal(filterBinPlaces(bins, { query: 'Khue My' }).length, 1);
  assert.ok(filterBinPlaces(bins, { query: 'quan ao' }).length >= 4);
  assert.deepEqual(filterBinPlaces(bins, { query: 'pin' }), []);
  assert.deepEqual(filterBinPlaces(bins, { material: 'batteries' }), []);
  assert.deepEqual(filterBinPlaces(bins, { query: 'nguy hai' }), []);
  const closest = filterBinPlaces(bins, { origin: vku, maxDistance: 550 });
  assert.equal(closest.length, 12);
  assert.ok(closest.every(bin => bin.demoArea === 'vku'));
});

test('Quick regions and records remain immutable when filtered or annotated', () => {
  assert.deepEqual(MAP_SAMPLE_REGIONS.map(region => [region.id, region.label]), [
    ['vku', 'Gần VKU'], ['ngu-hanh-son', 'Ngũ Hành Sơn'], ['da-nang', 'Toàn Đà Nẵng'],
  ]);
  for (const region of MAP_SAMPLE_REGIONS) {
    assert.ok(validCoordinates(region.viewport));
    assert.ok(region.viewport.zoom >= 3 && region.viewport.zoom <= 19);
    assert.ok(Object.isFrozen(region.viewport));
  }
  const before = JSON.stringify(bins);
  const observation = { status: 'full', note: 'Ghi nhận riêng để thử giao diện', observedAt: '2026-12-11T10:00:00.000Z' };
  const result = filterBinPlaces(bins, { savedOnly: true, savedIds: [bins[0].id], observations: { [bins[0].id]: observation } });
  assert.equal(result.length, 1);
  assert.equal(result[0].observation.status, 'full');
  assert.equal(JSON.stringify(bins), before);
  assert.ok(Object.isFrozen(bins) && Object.isFrozen(bins[0]) && Object.isFrozen(bins[0].coords));
});

test('Sample bins remain separate from profiles and saved snapshots refresh only untouched legacy names', () => {
  for (const demo of [false, true]) {
    const profile = createProfile({ id: 'account-test', name: 'Người thử' }, demo);
    assert.deepEqual(profile.customPlaces, []);
    assert.deepEqual(profile.mapPreferences.savedPlaceIds, []);
    assert.equal(JSON.stringify(profile).includes('demo-bin-'), false);
    const existing = { id: 'place-owned', source: 'custom', name: 'Điểm của tôi', addr: 'Địa chỉ riêng', coords: { latitude: 16.02, longitude: 108.24 } };
    const merged = mergeProfile({ ...profile, customPlaces: [existing] }, null, demo);
    assert.deepEqual(merged.customPlaces, [existing]);
    assert.equal(JSON.stringify(merged).includes('demo-bin-'), false);
  }
  const envelope = migrateEnvelope(null);
  assert.equal(JSON.stringify(envelope).includes('demo-bin-'), false);
  assert.deepEqual(envelope.guest.customPlaces, []);

  const oldSaved = {
    ...bins[0], name: 'Thùng mẫu VKU 01 · Trần Đại Nghĩa',
    note: 'Ghi chú đã lưu', coords: { latitude: 15.97569, longitude: 108.25351 },
  };
  const refreshed = refreshSampleBinName(oldSaved);
  assert.equal(refreshed.name, 'Thùng rác VKU – Trần Đại Nghĩa');
  assert.deepEqual({ ...refreshed, name: oldSaved.name }, oldSaved);
  assert.equal(oldSaved.name, 'Thùng mẫu VKU 01 · Trần Đại Nghĩa');
  const oldStop = { ...bins.find(bin => bin.id === 'demo-bin-dn-02'), name: 'Thùng mẫu Bạch Đằng' };
  assert.equal(refreshSampleBinName(oldStop).name, 'Thùng rác Bạch Đằng');
  for (const unchanged of [
    { ...oldSaved, name: 'Điểm quen của tôi' },
    { ...oldSaved, source: 'custom', sample: false },
    { ...oldSaved, id: 'place-owned' },
    bins[0],
  ]) assert.equal(refreshSampleBinName(unchanged), unchanged);
});
