import test from 'node:test';
import assert from 'node:assert/strict';
import { clusterMapMarkers, focusMarkerCluster, separateSelectedMarkers } from '../src/services/markerClusters.js';
import { screenPosition } from '../src/services/mapMath.js';

const center = { latitude: 16.0544, longitude: 108.2022, zoom: 13 };
const point = (id, lat = center.latitude, lon = center.longitude) => ({ id, name: `Thùng ${id}`, coords: { latitude: lat, longitude: lon } });
const options = { viewport: center, width: 390, height: 320 };

test('Nearby real bins cluster deterministically; separated bins retain distinct targets', () => {
  const places = [point('b', 16.0545, 108.2023), point('a'), point('c', 16.0594, 108.2122)];
  const forward = clusterMapMarkers(places, options);
  const reverse = clusterMapMarkers([...places].reverse(), options);
  assert.deepEqual(forward.map(group => group.id), reverse.map(group => group.id));
  assert.deepEqual(forward.map(group => group.count).sort(), [1, 2]);
  assert.deepEqual(forward.flatMap(group => group.places.map(place => place.id)).sort(), ['a', 'b', 'c']);
});

test('Selected marker is never swallowed by a cluster, duplicated, or hidden by an overlapping target', () => {
  const places = [point('a'), point('b'), point('c')];
  const groups = clusterMapMarkers(places, { ...options, selectedId: 'b' });
  assert.equal(groups.filter(group => group.selected).length, 1);
  assert.equal(groups.find(group => group.selected).places[0].id, 'b');
  assert.equal(groups.find(group => group.type === 'cluster').count, 2);
  assert.equal(new Set(groups.flatMap(group => group.places.map(place => place.id))).size, 3);
  const layout = separateSelectedMarkers(groups, 390, 320);
  assert.equal(layout.find(group => group.selected).displayX, 195);
  assert.ok(layout.find(group => !group.selected).displaced);
  assert.ok(Math.abs(layout[0].displayX - layout[1].displayX) >= 48);
});

test('Invalid, duplicate, and distant offscreen coordinates do not create markers', () => {
  const result = clusterMapMarkers([point('a'), point('a'), { id: 'bad', coords: { latitude: 100, longitude: 108 } }, point('far', -30, -40), null], options);
  assert.equal(result.length, 1);
  assert.equal(result[0].count, 1);
  assert.equal(result[0].places[0].id, 'a');
});

test('Cluster focus recenters on real members, increases zoom and remains capped', () => {
  const groups = clusterMapMarkers([point('a', 16.055, 108.203), point('b', 16.0552, 108.2032)], options);
  const focused = focusMarkerCluster(groups[0], center, 390, 320);
  assert.ok(focused.zoom > center.zoom && focused.zoom <= 19);
  const positions = groups[0].places.map(place => screenPosition(place.coords, focused, focused.zoom, 390, 320));
  assert.ok(positions.every(p => p.x > 0 && p.x < 390 && p.y > 0 && p.y < 320));
  const stacked = clusterMapMarkers([point('a'), point('b')], { ...options, viewport: { ...center, zoom: 19 } });
  assert.equal(focusMarkerCluster(stacked[0], { ...center, zoom: 19 }).zoom, 19);
});

test('Grouping/focus across the antimeridian uses the nearby copy of each coordinate', () => {
  const view = { latitude: 0, longitude: 179.999, zoom: 13 };
  const groups = clusterMapMarkers([point('east', 0, 179.9995), point('west', 0, -179.9995)], { ...options, viewport: view });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].count, 2);
  const focus = focusMarkerCluster(groups[0], view, 390, 320);
  assert.ok(Math.abs(focus.longitude) > 179);
});
