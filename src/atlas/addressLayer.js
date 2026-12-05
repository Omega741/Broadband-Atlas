/**
 * Broadband Atlas: address points, loaded only around the camera.
 *
 * A state has hundreds of thousands of addresses (Nebraska: 862k), far too
 * many to draw at once. The broadband-pipeline repo splits them into tiles,
 * one GeoJSON Lines file per H3 resolution-7 cell (~5 km²), plus an
 * index.json of the tiles that exist (public/atlas-data/addresses/). Each
 * feature is one building: the units at one spot (apartments, suites) are
 * listed on it (`units`, `unit_list`) instead of stacked as separate dots.
 *
 * While the layer is on and the camera is close (neighbourhood level), this
 * loads the tile the camera looks at (viewFocus) and the rings around it (up to a
 * point budget, nearest first) and swaps them into an ordinary GeoJSON
 * layer. Zoomed out, it shows nothing. Each point is coloured by its area's
 * FCC status (the pipeline sets marker-color per feature).
 *
 * The camera is checked often and cheaply; tile loads run in the
 * background, so zooming out hides the points at once instead of waiting
 * for a load to finish.
 *
 * Data: US DOT National Address Database via Overture Maps.
 */
import { gridDisk, latLngToCell } from 'h3-js';
import { createLocalGeoJsonLayer } from '../data/localGeojsonCore.js';
import { heightsOf } from '../queries/heights.js';
import { cameraOf } from '../render/rendererOf.js';
import { parseGeojsonLines } from '../sources/infrastructureData.js';

export const ADDRESS_LAYER_ID = 'atlas-addresses';
const TILE_URL = '/atlas-data/addresses/';
/** Above this camera height (metres above the ground) the layer draws nothing. */
export const ADDRESS_MAX_HEIGHT_M = 6_000;
/** Most points drawn at once; a dense city tile holds up to ~5k. */
export const ADDRESS_POINT_BUDGET = 30_000;
/** Rings of neighbour tiles around the centre tile. */
/**
 * Camera height a click on an address flies to, metres above the ground:
 * the ~1 km-wide rooftop view first set in Omaha (555 m above sea level,
 * ~340 m ground). Same in every state. Also LAYER_FRAMING in
 * ui/entityContextBridge.js.
 */
export const ADDRESS_CLICK_HEIGHT_M = 215;
const RINGS = 2;
const CHECK_MS = 400;
const TILE_CACHE_MAX = 120;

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
  for (let ring = 0; ring <= RINGS; ring += 1) {
    for (const cell of ring ? gridDisk(centre, ring) : [centre]) {
      if (picked.includes(cell) || !tiles[cell]) continue;
      if (picked.length && total + tiles[cell] > budget) continue;
      picked.push(cell);
      total += tiles[cell];
    }
  }
  return picked;
}

const EARTH_RADIUS_M = 6_371_000;
/** Furthest ahead of the camera the tile search centres, metres. */
const FOCUS_MAX_AHEAD_M = 8_000;

/**
 * The ground point the camera looks at: straight below it when it looks
 * down, else ahead along its heading by height / tan(pitch), at most 8 km.
 * A tilted camera sits kilometres short of what it shows, so loading tiles
 * around its own position would fill the bottom of the screen and leave the
 * middle empty. Angles in radians, as the camera pose gives them. Pure, for
 * tests.
 */
export function viewFocus(pose) {
  const pitch = Number(pose?.pitch);
  const height = Number(pose?.height);
  const near = { lat: pose?.lat, lon: pose?.lon };
  if (!Number.isFinite(pitch) || !(height > 0)) return near;
  const down = -pitch; // radians below the horizon
  if (down >= (89 * Math.PI) / 180 || down <= (5 * Math.PI) / 180) return near;
  const ahead = Math.min(height / Math.tan(down), FOCUS_MAX_AHEAD_M);
  const heading = Number(pose.heading) || 0;
  const dLat = (ahead * Math.cos(heading)) / EARTH_RADIUS_M;
  const dLon =
    (ahead * Math.sin(heading)) /
    (EARTH_RADIUS_M * (Math.cos((pose.lat * Math.PI) / 180) || 1e-6));
  return {
    lat: pose.lat + (dLat * 180) / Math.PI,
    lon:
      ((((pose.lon + (dLon * 180) / Math.PI + 180) % 360) + 360) % 360) - 180,
  };
}

/**
 * Whether the camera is close enough to show addresses: its height above
 * the ground (`groundM`, sea level when unknown), so a high city such as
 * Flagstaff behaves like Omaha. Pure, for tests.
 */
export function addressesVisibleAt(pose, groundM = 0) {
  return (
    Number.isFinite(pose?.lat) &&
    Number.isFinite(pose?.lon) &&
    pose.height - (Number.isFinite(groundM) ? groundM : 0) <=
      ADDRESS_MAX_HEIGHT_M
  );
}

export function createAddressLayer(services) {
  let index = null; // { resolution, tiles: {cell: count} } once fetched
  let indexLoading = null;
  let wantedKey = ''; // the tile set asked for last ('' = none)
  let generation = 0; // bumped per request; a stale load is dropped
  const cache = new Map(); // tile id -> features (LRU)
  let groundM = 0; // terrain height under the view, kept while unloaded

  /** Terrain height (m) at the point the camera looks at, or the last one. */
  function groundUnder(viewer, focus) {
    try {
      const height = heightsOf(viewer).now(focus, { against: 'terrain' });
      if (Number.isFinite(height)) groundM = height;
    } catch {
      /* keep the last value */
    }
    return groundM;
  }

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
      clickFlyHeightM: ADDRESS_CLICK_HEIGHT_M, // close enough to see the building
      // Starts empty; update() swaps tiles in as the camera moves.
      loadFeatures: async () => [],
    },
    services,
  );

  function loadIndex() {
    indexLoading ??= fetch(`${TILE_URL}index.json`)
      .then((response) => {
        if (!response.ok)
          throw new Error(`address index: HTTP ${response.status}`);
        return response.json();
      })
      .then((value) => {
        index = value;
      })
      .catch((error) => {
        indexLoading = null; // try again on a later check
        console.warn('[Addresses]', error);
      });
    return indexLoading;
  }

  async function loadTile(cell) {
    if (cache.has(cell)) {
      const features = cache.get(cell);
      cache.delete(cell);
      cache.set(cell, features); // most recently used last
      return features;
    }
    const response = await fetch(`${TILE_URL}${cell}.geojsonl`);
    if (!response.ok) return [];
    const features = parseGeojsonLines(await response.text());
    cache.set(cell, features);
    while (cache.size > TILE_CACHE_MAX) cache.delete(cache.keys().next().value);
    return features;
  }

  /** Ask for a tile set; it is drawn when loaded, unless a newer ask came. */
  function request(viewer, cells) {
    const key = cells.join(',');
    if (key === wantedKey) return;
    wantedKey = key;
    const mine = ++generation;
    const replace = (features) =>
      mine === generation ? layer.replaceFeatures(viewer, features) : undefined;
    if (!cells.length) {
      void Promise.resolve(replace([])).catch((error) =>
        console.warn('[Addresses]', error),
      );
      return;
    }
    Promise.all(cells.map(loadTile))
      .then((parts) => replace(parts.flat()))
      .catch((error) => {
        if (mine === generation) wantedKey = ''; // retry on the next check
        console.warn('[Addresses]', error);
      });
  }

  layer.updateInterval = CHECK_MS;
  // Never awaits a load: each check only reads the camera and asks.
  layer.update = async (viewer) => {
    const pose = cameraOf(viewer).pose();
    const focus = viewFocus(pose);
    if (!addressesVisibleAt(pose, groundUnder(viewer, focus))) {
      request(viewer, []);
      return true;
    }
    if (!index) {
      void loadIndex();
      return true;
    }
    const { resolution, tiles } = index;
    request(
      viewer,
      tilesForView(latLngToCell(focus.lat, focus.lon, resolution), tiles),
    );
    return true;
  };
  return layer;
}
