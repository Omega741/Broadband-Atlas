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
import { STATE_LAYER_ID, createStateLayer } from './stateLayer.js';

const FCC_SOURCE = 'FCC Broadband Map · Jun 2026';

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

export const BROADBAND_LAYER_IDS = Object.freeze([
  STATE_LAYER_ID,
  ...BROADBAND_LAYERS.map((layer) => layer.id),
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
  return [
    createStateLayer(services),
    ...hexLayers,
    createAddressLayer(services),
  ];
}
