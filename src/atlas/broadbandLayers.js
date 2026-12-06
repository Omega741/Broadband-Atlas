/**
 * Broadband Atlas layers: FCC broadband coverage on the H3 hex grid.
 *
 * Each is its own on/off layer in the Data Layers panel, drawn from a GeoJSON
 * Lines file the broadband-pipeline repo exports
 * (transforms/transform_coverage.py -> data/output/globe/atlas_*.geojsonl),
 * copied into public/atlas-data/. Colors and labels come from each feature's
 * own simplestyle properties (fill, fill-opacity, stroke, name).
 *
 * Data: FCC National Broadband Map (Broadband Data Collection), public,
 * availability as of June 2026.
 */
import { createLocalGeoJsonLayer } from '../data/localGeojsonCore.js';
import { ADDRESS_LAYER_ID, createAddressLayer } from './addressLayer.js';
import { ADDRESS_VIEW_HEIGHT_M } from './addressView.js';
import { STATE_LAYER_ID, createStateLayer } from './stateLayer.js';

const FCC_SOURCE = 'FCC Broadband Map · Jun 2026';

/**
 * How every Broadband Atlas point layer draws and frames: small dots (no
 * pin on a stem), and a click flies to the address view (atlas/addressView.js),
 * as an address does. New point layers spread these in.
 */
export const ATLAS_POINT_OPTIONS = Object.freeze({
  stems: false,
  pointsAsDots: true,
  labels: false, // the card names it
  lod: false, // draw every point in view
  clickFlyHeightM: ADDRESS_VIEW_HEIGHT_M,
});

export const BROADBAND_LAYERS = Object.freeze([
  // Draw order: later layers draw on top, so expansion targets sit above gaps.
  {
    id: 'atlas-gaps',
    file: 'atlas_gaps.geojsonl',
    name: 'Broadband gaps (no wired 100/20)',
    color: '#ff3b3b',
    icon: '⬢',
  },
  {
    id: 'atlas-spectrum',
    file: 'atlas_spectrum.geojsonl',
    name: 'Spectrum coverage',
    color: '#2f8cff',
    icon: '⬢',
  },
  {
    id: 'atlas-cox',
    file: 'atlas_cox.geojsonl',
    name: 'Cox coverage',
    color: '#ff9f1a',
    icon: '⬢',
  },
  {
    id: 'atlas-expansion',
    file: 'atlas_expansion.geojsonl',
    name: 'Expansion targets',
    color: '#ffe14d',
    icon: '★',
  },
]);

/**
 * Spectrum and Cox hubs' C-band satellite dishes (receive-only, for TV),
 * from the FCC Incumbent C-Band Earth Station List
 * (broadband-pipeline transforms/transform_hub_dishes.py).
 */
export const HUB_DISH_LAYER_ID = 'atlas-hub-dishes';

export const BROADBAND_LAYER_IDS = Object.freeze([
  STATE_LAYER_ID,
  ...BROADBAND_LAYERS.map((layer) => layer.id),
  HUB_DISH_LAYER_ID,
  ADDRESS_LAYER_ID,
]);

/** Fresh, unstarted layer instances (nothing loads until a layer is enabled). */
export function createBroadbandLayers(services) {
  const hexLayers = BROADBAND_LAYERS.map(({ id, file, name, color, icon }) =>
    createLocalGeoJsonLayer(
      {
        id,
        url: `/atlas-data/${file}`,
        name,
        color,
        icon,
        source: FCC_SOURCE,
        labels: false, // tens of thousands of hexes; the card shows the details
        stems: false, // just the hex fills, no marker on a stick per hex
        lod: false, // draw every hex in view, not just the closest few hundred
      },
      services,
    ),
  );
  // State borders first, under everything; addresses last, so their points
  // draw above the hexes.
  const hubDishes = createLocalGeoJsonLayer(
    {
      id: HUB_DISH_LAYER_ID,
      url: '/atlas-data/atlas_hub_dishes.geojsonl',
      name: 'Hub satellite dishes',
      color: '#4fe3ff',
      icon: '📡',
      source: 'FCC Earth Station List · Nov 2025',
      ...ATLAS_POINT_OPTIONS,
    },
    services,
  );
  return [
    createStateLayer(services),
    ...hexLayers,
    hubDishes,
    createAddressLayer(services),
  ];
}
