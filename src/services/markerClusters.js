import { DEFAULT_VIEW, clampZoom, screenPosition, shiftCenter } from './mapMath.js';
import { validCoordinates } from './places.js';

// Group nearby screen positions, rather than drawing overlapping hit targets.
// Only real input places appear in a group; grouping never invents a location.
export function clusterMapMarkers(markers, { viewport = DEFAULT_VIEW, width = 390, height = 320, selectedId, radius = 44, padding = 52 } = {}) {
  const camera = validCoordinates(viewport) ? viewport : DEFAULT_VIEW;
  const size = { width: Math.max(1, Number(width) || 390), height: Math.max(1, Number(height) || 320) };
  const range = Math.max(20, Math.min(80, Number(radius) || 44));
  const unique = new Map();
  for (const place of Array.isArray(markers) ? markers : []) {
    if (!place || place.id == null || !validCoordinates(place.coords)) continue;
    const key = String(place.id);
    if (!unique.has(key)) unique.set(key, place);
  }
  const positions = [...unique.values()].map(place => ({
    place, ...screenPosition(place.coords, camera, camera.zoom, size.width, size.height),
  })).filter(point => point.x >= -padding && point.x <= size.width + padding && point.y >= -padding && point.y <= size.height + padding)
    .sort((a, b) => a.x - b.x || a.y - b.y || String(a.place.id).localeCompare(String(b.place.id)));
  const selected = positions.find(point => String(point.place.id) === String(selectedId));
  let pending = positions.filter(point => point !== selected);
  const groups = [];
  while (pending.length) {
    const first = pending[0];
    const members = [], remaining = [];
    for (const point of pending) {
      (Math.hypot(point.x - first.x, point.y - first.y) <= range ? members : remaining).push(point);
    }
    pending = remaining;
    const places = members.map(point => point.place);
    const ids = places.map(place => String(place.id)).sort();
    groups.push({
      id: places.length === 1 ? `place:${ids[0]}` : `cluster:${ids.join('|')}`,
      type: places.length === 1 ? 'marker' : 'cluster',
      places, points: members, count: places.length,
      x: members.reduce((sum, point) => sum + point.x, 0) / members.length,
      y: members.reduce((sum, point) => sum + point.y, 0) / members.length,
      selected: false,
    });
  }
  if (selected) {
    groups.push({ id: `place:${selected.place.id}`, type: 'marker', places: [selected.place], points: [selected], count: 1, x: selected.x, y: selected.y, selected: true });
  }
  return groups;
}

// Use projected positions relative to the viewport so antimeridian groups
// focus on their local cluster, not the opposite side of the world.
export function focusMarkerCluster(group, viewport = DEFAULT_VIEW, width = 390, height = 320) {
  if (!group?.points?.length || !validCoordinates(viewport)) return viewport;
  const xs = group.points.map(point => point.x), ys = group.points.map(point => point.y);
  const spanX = Math.max(1, Math.max(...xs) - Math.min(...xs));
  const spanY = Math.max(1, Math.max(...ys) - Math.min(...ys));
  const room = Math.min(Math.max(80, width - 100) / spanX, Math.max(80, height - 100) / spanY);
  const increase = Math.max(1, Math.min(3, Math.floor(Math.log2(Math.max(1, room)))));
  return {
    ...shiftCenter(viewport, viewport.zoom, width / 2 - group.x, height / 2 - group.y),
    zoom: clampZoom(clampZoom(viewport.zoom) + increase),
  };
}

// A selected place remains a separate hit target. If another marker/group
// shares its coordinate, offset that target and draw a leader to the real point.
export function separateSelectedMarkers(groups, width = 390, height = 320) {
  const selected = groups.find(group => group.selected);
  return groups.map(group => {
    if (!selected || group === selected || Math.hypot(group.x - selected.x, group.y - selected.y) >= 48) return { ...group, displayX: group.x, displayY: group.y };
    const direction = selected.x > width / 2 ? -1 : 1;
    const displayX = Math.max(27, Math.min(width - 27, selected.x + 60 * direction));
    const displayY = Math.max(48, Math.min(height - 28, group.y));
    return { ...group, displayX, displayY, displaced: Math.hypot(displayX - group.x, displayY - group.y) > 1 };
  });
}
