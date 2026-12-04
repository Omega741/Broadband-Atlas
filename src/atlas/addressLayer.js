/**
 * Broadband Atlas: address points, loaded only around the camera.
 *
 * A state has hundreds of thousands of addresses (Nebraska: 862k), far too
 * many to draw at once. The broadband-pipeline repo splits them into tiles,
 * one GeoJSON Lines file per H3 resolution-6 cell (~36 km²), plus an
 * index.json of the tiles that exist (public/atlas-data/addresses/).
 *
 * While the layer is on and the camera is low enough, this loads the tile
 * under the screen's centre and its ring of neighbours (up to a point
 * budget, nearest first) and swaps them into an ordinary GeoJSON layer.
 * Zoomed out, it shows nothing. Each point is coloured by its area's FCC
 * status (the pipeline sets marker-color per feature).
 *
 * Data: US DOT National Address Database via Overture Maps.
 */
import { gridDisk, latLngToCell } from 'h3-js';
import { createLocalGeoJsonLayer } from '../data/localGeojsonCore.js';
import { cameraOf } from '../render/rendererOf.js';
import { parseGeojsonLines } from '../sources/infrastructureData.js';

export const ADDRESS_LAYER_ID = 'atlas-addresses';
const TILE_URL = '/atlas-data/addresses/';
/** Above this camera height (metres) the layer draws nothing. */
export const ADDRESS_MAX_HEIGHT_M = 30_000;
/** Most points drawn at once (as ground dots); city tiles hold up to ~30k each. */
export const ADDRESS_POINT_BUDGET = 80_000;
const CHECK_MS = 1_500;
const TILE_CACHE_MAX = 60;

/**
 * Which tiles to load for a view: the centre tile, then its neighbours,
 * nearest ring first, while they fit the point budget. Pure, for tests.
 * @param {string} centre H3 cell at the index's resolution.
 * @param {Record<string, number>} tiles Index: tile id -> point count.
 * @param {number} budget Most points to load.
 * @returns {string[]} Tile ids to load, in order.
 */
export function tilesForView(centre, tiles, budget = ADDRESS_POINT_BUDGET) {
  const picked = [];
  let total = 0;
  for (const ring of [[centre], gridDisk(centre, 1), gridDisk(centre, 2)]) {
    for (const cell of ring) {
      if (picked.includes(cell) || !tiles[cell]) continue;
      if (picked.length && total + tiles[cell] > budget) continue;
      picked.push(cell);
      total += tiles[cell];
    }
  }
  return picked;
}

export function createAddressLayer(services) {
  let index = null; // { resolution, tiles: {cell: count} } once fetched
  let shownKey = ''; // the tile set currently drawn ('' = none)
  let busy = false;
  const cache = new Map(); // tile id -> features (small LRU)

  const layer = createLocalGeoJsonLayer(
    {
      id: ADDRESS_LAYER_ID,
      name: 'Addresses (zoom in)',
      color: '#3ddc84',
      icon: '⌂',
      source: 'NAD via Overture Maps',
      labels: false,
      stems: false,
      lod: false, // draw every point in view (tiles already limit how many load)
      pointsAsDots: true, // small coloured dots, not pin icons
      // Starts empty; update() swaps tiles in as the camera moves.
      loadFeatures: async () => [],
    },
    services,
  );

  async function loadIndex(signal) {
    if (index) return index;
    const response = await fetch(`${TILE_URL}index.json`, { signal });
    if (!response.ok) throw new Error(`address index: HTTP ${response.status}`);
    index = await response.json();
    return index;
  }

  async function loadTile(cell, signal) {
    if (cache.has(cell)) {
      const features = cache.get(cell);
      cache.delete(cell);
      cache.set(cell, features); // most recently used last
      return features;
    }
    const response = await fetch(`${TILE_URL}${cell}.geojsonl`, { signal });
    if (!response.ok) return [];
    const features = parseGeojsonLines(await response.text());
    cache.set(cell, features);
    while (cache.size > TILE_CACHE_MAX) cache.delete(cache.keys().next().value);
    return features;
  }

  async function show(viewer, cells, signal) {
    const key = cells.join(',');
    if (key === shownKey) return;
    const parts = await Promise.all(
      cells.map((cell) => loadTile(cell, signal)),
    );
    if (signal?.aborted) return;
    await layer.replaceFeatures(viewer, parts.flat());
    shownKey = key;
  }

  layer.updateInterval = CHECK_MS;
  layer.update = async (viewer, { signal } = {}) => {
    if (busy) return true;
    busy = true;
    try {
      const { lat, lon, height } = cameraOf(viewer).pose();
      if (!(height <= ADDRESS_MAX_HEIGHT_M) || !Number.isFinite(lat)) {
        await show(viewer, [], signal);
        return true;
      }
      const { resolution, tiles } = await loadIndex(signal);
      const cells = tilesForView(latLngToCell(lat, lon, resolution), tiles);
      await show(viewer, cells, signal);
      return true;
    } finally {
      busy = false;
    }
  };
  return layer;
}
