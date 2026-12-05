/**
 * Broadband Atlas: US state borders. Clicking a state fits it in view, so
 * every broadband layer that is switched on shows for the whole state.
 *
 * Data: US Census Bureau cartographic boundaries (1:5,000,000, public
 * domain), exported by broadband-pipeline with each state's FCC numbers
 * (transforms/transform_coverage.py -> atlas_states.geojsonl).
 *
 * Borders are drawn as lines (ground polygons here have no outline).
 * Zoomed out, each state also gets a faint fill so a click anywhere inside
 * it selects it. Zoomed in, that fill would sit under the hexes and address
 * dots and take their clicks, so it is dropped.
 */
import { createLocalGeoJsonLayer } from '../data/localGeojsonCore.js';
import { fromDegreesInto } from '../geo/ellipsoid.js';
import { cameraOf } from '../render/rendererOf.js';
import { parseGeojsonLines } from '../sources/infrastructureData.js';

export const STATE_LAYER_ID = 'atlas-states';
const URL = '/atlas-data/atlas_states.geojsonl';
/** Below this camera height (metres) states draw as borders only. */
export const STATE_FILL_MIN_HEIGHT_M = 300_000;
/** Extra room around a state, for the side panels and a margin. */
const FIT_PADDING = 1.1;
const CHECK_MS = 500;
const EARTH_RADIUS_M = 6_371_000;

/** Every [lon, lat] position in a Polygon / MultiPolygon / line geometry. */
function positionsOf(geometry) {
  const out = [];
  const walk = (value) => {
    if (typeof value?.[0] === 'number') out.push(value);
    else for (const item of value ?? []) walk(item);
  };
  walk(geometry?.coordinates);
  return out;
}

/**
 * A geometry's bounding box. Longitudes are taken next to the first
 * position, so Alaska's islands past the antimeridian stay beside it.
 * Pure, for tests.
 * @returns {{west: number, south: number, east: number, north: number} | null}
 */
export function boundsOf(geometry) {
  const positions = positionsOf(geometry);
  if (!positions.length) return null;
  const ref = positions[0][0];
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const [lon, lat] of positions) {
    const x = lon - 360 * Math.round((lon - ref) / 360);
    west = Math.min(west, x);
    east = Math.max(east, x);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return { west, south, east, north };
}

/** Great-circle metres between two points. */
function distanceM(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) *
      Math.cos(lat2 * r) *
      Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The sphere that holds a state: its box's centre, and the distance to the
 * farthest corner. Pure, for tests.
 * @returns {{lon: number, lat: number, radiusM: number} | null}
 */
export function stateSphere(geometry) {
  const box = boundsOf(geometry);
  if (!box) return null;
  let lon = (box.west + box.east) / 2;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  const lat = (box.south + box.north) / 2;
  const radiusM = Math.max(
    ...[
      [box.south, box.west],
      [box.south, box.east],
      [box.north, box.west],
      [box.north, box.east],
    ].map(([y, x]) => distanceM(lat, lon, y, x)),
  );
  return { lon, lat, radiusM };
}

/** Fly straight down over a state, far enough to see all of it. */
export function fitState(camera, feature, callbacks = {}) {
  const sphere = stateSphere(feature?.geometry);
  if (!sphere) {
    callbacks.onCancel?.();
    return;
  }
  camera.flyToBounds(
    {
      center: fromDegreesInto(sphere.lon, sphere.lat, 0, { x: 0, y: 0, z: 0 }),
      radius: sphere.radiusM * FIT_PADDING,
    },
    {
      // range 0: the camera works out how far back the sphere fits
      offset: { heading: 0, pitch: -Math.PI / 2, range: 0 },
      durationS: 2,
      ...callbacks,
    },
  );
}

/**
 * A state as borders only: its rings as lines, no fill to catch clicks.
 * Pure, for tests.
 */
export function outlineOf(feature) {
  const { geometry } = feature;
  const polygons =
    geometry?.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry?.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];
  return {
    ...feature,
    geometry: { type: 'MultiLineString', coordinates: polygons.flat() },
  };
}

/** Switch the borders on when the app starts (they're how you pick a state). */
export function showStateBordersAtStart({
  styleManager,
  dataManager = styleManager?._dataManager,
} = {}) {
  try {
    dataManager?.setEnabled?.(STATE_LAYER_ID, true, { origin: 'user' });
  } catch (error) {
    console.warn('[State borders] could not switch on:', error);
  }
}

export function createStateLayer(services) {
  let states = null; // features as exported (with fills)
  let outlines = null;
  let filled = true; // which set is drawn
  let loading = null;
  // Borders always; the faint clickable fill only when zoomed out.
  const drawn = () => (filled ? [...states, ...outlines] : outlines);

  const loadStates = () =>
    (loading ??= fetch(URL)
      .then((response) => {
        if (!response.ok)
          throw new Error(`state borders: HTTP ${response.status}`);
        return response.text();
      })
      .then((text) => {
        // One id per state for its fill and its border, so the layer
        // counts states, not drawn pieces.
        states = parseGeojsonLines(text).map((feature) => ({
          ...feature,
          id: feature.properties?.usps ?? feature.id,
        }));
        outlines = states.map(outlineOf);
        return states;
      })
      .catch((error) => {
        loading = null; // try again next time the layer turns on
        throw error;
      }));

  const layer = createLocalGeoJsonLayer(
    {
      id: STATE_LAYER_ID,
      name: 'US state borders',
      color: '#4fe3ff',
      icon: '▢',
      source: 'US Census Bureau',
      labels: false,
      stems: false,
      lod: false,
      clickFlight: fitState,
      loadFeatures: async () => {
        await loadStates();
        return drawn();
      },
    },
    services,
  );

  layer.updateInterval = CHECK_MS;
  layer.update = async (viewer) => {
    if (!states) return true;
    const height = cameraOf(viewer).pose()?.height;
    if (!Number.isFinite(height)) return true;
    const wantFilled = height >= STATE_FILL_MIN_HEIGHT_M;
    if (wantFilled !== filled) {
      filled = wantFilled;
      void Promise.resolve(layer.replaceFeatures(viewer, drawn())).catch(
        (error) => console.warn('[State borders]', error),
      );
    }
    return true;
  };
  return layer;
}
