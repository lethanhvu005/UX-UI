import { DEFAULT_VIEW, clampZoom, screenPosition, shiftCenter, visibleTiles } from './mapMath.js';
import { validCoordinates } from './places.js';

export function normalizeMapCamera(camera) {
  const point = validCoordinates(camera) ? camera : DEFAULT_VIEW;
  return { latitude: point.latitude, longitude: point.longitude, zoom: clampZoom(point.zoom) };
}

export function coordinateAtPoint(camera, point, width, height) {
  const view = normalizeMapCamera(camera);
  return shiftCenter(view, view.zoom, width / 2 - point.x, height / 2 - point.y);
}

export function cameraAtAnchor(coordinate, zoom, point, width, height) {
  const level = clampZoom(zoom);
  return { ...shiftCenter(coordinate, level, point.x - width / 2, point.y - height / 2), zoom: level };
}

export function touchGeometry(points) {
  if (!points?.length) return null;
  const first = points.slice(0, 2);
  return {
    x: first.reduce((sum, point) => sum + point.x, 0) / first.length,
    y: first.reduce((sum, point) => sum + point.y, 0) / first.length,
    distance: first.length > 1 ? Math.hypot(first[1].x - first[0].x, first[1].y - first[0].y) : 0,
    count: first.length,
  };
}

// A geographic anchor stays beneath the finger/pinch midpoint. Rebase this
// snapshot whenever fingers are added or removed to avoid a camera jump.
export function beginMapGesture(camera, points, width, height) {
  const geometry = touchGeometry(points);
  if (!geometry) return null;
  const view = normalizeMapCamera(camera);
  return { camera: view, geometry, anchor: coordinateAtPoint(view, geometry, width, height) };
}

export function moveMapGesture(start, points, width, height) {
  const geometry = touchGeometry(points);
  if (!start || !geometry || geometry.count !== start.geometry.count) return null;
  const ratio = geometry.count > 1 && start.geometry.distance > 0 ? geometry.distance / start.geometry.distance : 1;
  const zoom = clampZoom(start.camera.zoom + Math.log2(Math.max(0.01, ratio)));
  return cameraAtAnchor(start.anchor, zoom, geometry, width, height);
}

// This snapshot contains only tiles visible when the camera settles. During a
// gesture the existing images are transformed, never expanded or prefetched.
export function visibleTileSnapshot(camera, width, height) {
  const view = normalizeMapCamera(camera);
  const tiles = visibleTiles(view, view.zoom, width, height).filter(tile => tile.left < width && tile.top < height && tile.left + 256 > 0 && tile.top + 256 > 0);
  return { camera: view, width, height, tiles };
}

export function tileSnapshotLayout(snapshot, camera, width, height) {
  if (!snapshot) return null;
  const view = normalizeMapCamera(camera);
  const center = screenPosition(snapshot.camera, view, view.zoom, width, height);
  return { left: center.x - snapshot.width / 2, top: center.y - snapshot.height / 2, scale: 2 ** (view.zoom - snapshot.camera.zoom) };
}
