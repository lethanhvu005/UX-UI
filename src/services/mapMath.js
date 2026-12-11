// Web Mercator projection for the interactive OSM map. Only visible tiles render.
export const TILE_SIZE = 256;
export const DEFAULT_VIEW = { latitude: 16.0544, longitude: 108.2022, zoom: 13 };
export const clampZoom = value => Math.max(3, Math.min(19, Math.round(Number(value) || 13)));
export function projectCoordinate({ latitude, longitude }, zoom) {
  const size = TILE_SIZE * 2 ** clampZoom(zoom);
  const lat = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const sin = Math.sin(lat * Math.PI / 180);
  return { x: (longitude + 180) / 360 * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}
export function unprojectCoordinate({ x, y }, zoom) {
  const size = TILE_SIZE * 2 ** clampZoom(zoom);
  const longitude = ((x / size * 360) % 360 + 360) % 360 - 180;
  const limitedY = Math.max(0, Math.min(size, y));
  return { latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * limitedY / size))) * 180 / Math.PI, longitude };
}
export function shiftCenter(center, zoom, dx, dy) {
  const p = projectCoordinate(center, zoom);
  return unprojectCoordinate({ x: p.x - dx, y: p.y - dy }, zoom);
}
export function screenPosition(coordinate, center, zoom, width, height) {
  const p = projectCoordinate(coordinate, zoom), c = projectCoordinate(center, zoom);
  const size = TILE_SIZE * 2 ** clampZoom(zoom);
  let dx = p.x - c.x;
  if (dx > size / 2) dx -= size;
  if (dx < -size / 2) dx += size;
  return { x: width / 2 + dx, y: height / 2 + p.y - c.y };
}
export function visibleTiles(center, zoom, width, height) {
  if (!width || !height) return [];
  const z = clampZoom(zoom), p = projectCoordinate(center, z), count = 2 ** z;
  const left = p.x - width / 2, top = p.y - height / 2;
  const result = [];
  for (let y = Math.max(0, Math.floor(top / TILE_SIZE)); y <= Math.min(count - 1, Math.floor((top + height) / TILE_SIZE)); y++) {
    for (let x = Math.floor(left / TILE_SIZE); x <= Math.floor((left + width) / TILE_SIZE); x++) {
      const wrappedX = ((x % count) + count) % count;
      result.push({ key: `${z}-${x}-${y}`, z, x: wrappedX, y, left: x * TILE_SIZE - left, top: y * TILE_SIZE - top });
    }
  }
  return result;
}
export function fitCoordinates(coordinates, width = 390, height = 360, padding = 64) {
  if (!coordinates.length) return DEFAULT_VIEW;
  if (coordinates.length === 1) return { ...coordinates[0], zoom: 16 };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const coords of coordinates) {
    const p = projectCoordinate(coords, 19);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const ratio = Math.max((maxX - minX) / Math.max(80, width - padding * 2), (maxY - minY) / Math.max(80, height - padding * 2));
  const zoom = clampZoom(19 - Math.max(0, Math.ceil(Math.log2(ratio || 1))));
  return { ...unprojectCoordinate({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, 19), zoom };
}
