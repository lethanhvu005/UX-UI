import test from 'node:test';
import assert from 'node:assert/strict';
import { beginMapGesture, cameraAtAnchor, coordinateAtPoint, moveMapGesture, tileSnapshotLayout, visibleTileSnapshot } from '../src/services/mapInteraction.js';
import { screenPosition, visibleTiles } from '../src/services/mapMath.js';
import { reconcileMapTiles, summarizeTileRequests, retryFailedMapTiles, pruneTileResults } from '../src/services/mapTiles.js';

const camera = { latitude: 16.0544, longitude: 108.2022, zoom: 16 };
const width = 375, height = 280;
const close = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be near ${expected}`);

test('Dragging in any direction moves the map and keeps the geographic point beneath the finger', () => {
  const startPoint = { x: 110, y: 95 }, endPoint = { x: 165, y: 150 };
  const gesture = beginMapGesture(camera, [startPoint], width, height);
  const next = moveMapGesture(gesture, [endPoint], width, height);
  assert.notEqual(next.latitude, camera.latitude);
  assert.notEqual(next.longitude, camera.longitude);
  const anchor = screenPosition(gesture.anchor, next, next.zoom, width, height);
  close(anchor.x, endPoint.x); close(anchor.y, endPoint.y);
  assert.equal(next.zoom, 16);
});

test('Pinch zoom preserves an off-center anchor while the midpoint also moves', () => {
  const gesture = beginMapGesture(camera, [{ x: 60, y: 80 }, { x: 140, y: 80 }], width, height);
  const next = moveMapGesture(gesture, [{ x: 30, y: 105 }, { x: 190, y: 105 }], width, height);
  assert.equal(next.zoom, 17);
  const anchor = screenPosition(gesture.anchor, next, next.zoom, width, height);
  close(anchor.x, 110); close(anchor.y, 105);
});

test('Finger-count changes require rebasing and then continue without a jump', () => {
  const one = beginMapGesture(camera, [{ x: 90, y: 90 }], width, height);
  assert.equal(moveMapGesture(one, [{ x: 90, y: 90 }, { x: 170, y: 90 }], width, height), null);
  const two = beginMapGesture(camera, [{ x: 90, y: 90 }, { x: 170, y: 90 }], width, height);
  const same = moveMapGesture(two, [{ x: 90, y: 90 }, { x: 170, y: 90 }], width, height);
  close(same.latitude, camera.latitude); close(same.longitude, camera.longitude);
});

test('A tapped pixel converts to a real coordinate and recentering is reversible', () => {
  const pixel = { x: 290, y: 220 };
  const coordinate = coordinateAtPoint(camera, pixel, width, height);
  const actual = screenPosition(coordinate, camera, camera.zoom, width, height);
  close(actual.x, pixel.x); close(actual.y, pixel.y);
  const anchored = cameraAtAnchor(coordinate, camera.zoom, pixel, width, height);
  close(anchored.latitude, camera.latitude); close(anchored.longitude, camera.longitude);
});

test('A gesture transforms exactly the settled visible tiles without requesting extra tiles', () => {
  const snapshot = visibleTileSnapshot(camera, width, height);
  assert.deepEqual(snapshot.tiles, visibleTiles(camera, camera.zoom, width, height));
  const keys = snapshot.tiles.map(tile => tile.key);
  const gesture = beginMapGesture(camera, [{ x: 50, y: 50 }], width, height);
  const next = moveMapGesture(gesture, [{ x: 145, y: 80 }], width, height);
  const layout = tileSnapshotLayout(snapshot, next, width, height);
  close(layout.left, 95); close(layout.top, 30); assert.equal(layout.scale, 1);
  assert.deepEqual(snapshot.tiles.map(tile => tile.key), keys);
  const zoomed = tileSnapshotLayout(snapshot, { ...camera, zoom: 17 }, width, height);
  assert.equal(zoomed.scale, 2);
});

test('Viewport edges exactly on a tile boundary do not prefetch the next offscreen row or column', () => {
  const snapshot = visibleTileSnapshot({ latitude: 0, longitude: 0, zoom: 3 }, 512, 512);
  assert.equal(snapshot.tiles.length, 4);
  assert.ok(snapshot.tiles.every(tile => tile.left >= 0 && tile.left < 512 && tile.top >= 0 && tile.top < 512));
});

test('Touch selection and frame movement stay local across the antimeridian', () => {
  const dateLine = { latitude: 0, longitude: 179.999, zoom: 16 };
  const snapshot = visibleTileSnapshot(dateLine, width, height);
  const gesture = beginMapGesture(dateLine, [{ x: 180, y: 140 }], width, height);
  const next = moveMapGesture(gesture, [{ x: 90, y: 140 }], width, height);
  assert.ok(Math.abs(next.longitude) > 179);
  const layout = tileSnapshotLayout(snapshot, next, width, height);
  close(layout.left, -90); close(layout.top, 0);
});

test('iOS tile retry retains loaded and pending images; only failed requests remount', () => {
  let serial=0;
  const next=()=>++serial;
  const fixture=[{key:'a',z:16,x:1,y:2},{key:'b',z:16,x:2,y:2},{key:'c',z:16,x:3,y:2}];
  const uri=t=>`https://tiles.example/${t.z}/${t.x}/${t.y}.png`;
  const frame=reconcileMapTiles(fixture,null,uri,next);
  const results=new Map([[frame[0].requestId,'loaded'],[frame[1].requestId,'failed']]);
  assert.deepEqual(summarizeTileRequests(frame,results),{pending:1,failed:1});
  const retry=retryFailedMapTiles(frame,results,next);
  assert.equal(retry[0],frame[0]);
  assert.notEqual(retry[1].requestId,frame[1].requestId);
  assert.equal(retry[1].uri,frame[1].uri);
  assert.equal(retry[2],frame[2]);
  pruneTileResults(retry,results);
  assert.equal(results.has(frame[1].requestId),false);
  assert.deepEqual(summarizeTileRequests(retry,results),{pending:2,failed:0});
  const panned=reconcileMapTiles(fixture.slice(1),retry,uri,next);
  assert.equal(panned[0].requestId,retry[1].requestId);
  pruneTileResults(panned,results);
  const returned=reconcileMapTiles(fixture,panned,uri,next);
  assert.notEqual(returned[0].requestId,frame[0].requestId);
});
