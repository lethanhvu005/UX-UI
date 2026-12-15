// Track visible image attempts, not merely a URL that was loaded in an old frame.
export const TILE_TIMEOUT_MS = 10000;
export function reconcileMapTiles(tiles, previous, uriFor, nextId) {
  const old = new Map((previous || []).map(tile => [tile.key, tile]));
  return tiles.map(tile => {
    const uri = uriFor(tile);
    const prior = old.get(tile.key);
    return { ...tile, uri, requestId: prior?.uri === uri ? prior.requestId : nextId() };
  });
}
export function summarizeTileRequests(tiles, results) {
  let pending = 0, failed = 0;
  for (const tile of tiles) {
    const status = results.get(tile.requestId);
    if (status === 'failed') failed++;
    else if (status !== 'loaded') pending++;
  }
  return { pending, failed };
}
export function retryFailedMapTiles(tiles, results, nextId) {
  return tiles.map(tile => results.get(tile.requestId) === 'failed'
    ? { ...tile, requestId: nextId() } : tile);
}
export function pruneTileResults(tiles, results) {
  const visible = new Set(tiles.map(tile => tile.requestId));
  for (const id of results.keys()) if (!visible.has(id)) results.delete(id);
}
