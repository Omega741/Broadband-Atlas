/**
 * Broadband Atlas: which of the inherited God's Eye View layers we show.
 *
 * The upstream layers stay registered (controls, voice and the awareness
 * panel expect them to exist), but anything not listed here gets
 * `showInTogglePanel = false` at app startup (hideNonAtlasLayers, called from
 * src/standalone/catalog.js). The Data Layers panel and Smart Layers already
 * skip such layers, so they never show and are never switched on
 * automatically. Upstream core code and its tests stay untouched.
 *
 * Broadband Atlas's own layers (FCC coverage, Spectrum, Cox, addresses) are
 * added to this list as they are built.
 */
import { BROADBAND_LAYER_IDS } from './broadbandLayers.js';

export const ATLAS_LAYER_IDS = Object.freeze(
  new Set([
    ...BROADBAND_LAYER_IDS, // gaps, Spectrum, Cox, expansion targets
    'satellites', // the C-band TV fleet (tvSatellites.js)
    // Undersea internet cables, for reference. Off until switched on (Smart
    // Layers never starts it: smartLayers/policy.js).
    'telegeography-submarine-cables',
  ]),
);

/** Whether a layer (by id) belongs in Broadband Atlas. */
export function isAtlasLayer(id) {
  return ATLAS_LAYER_IDS.has(id);
}

/**
 * Hide every layer outside the allow-list from the panel and from Smart
 * Layers. Returns the ids that were hidden.
 */
export function hideNonAtlasLayers(catalog) {
  const hidden = [];
  for (const layer of catalog.layers) {
    if (isAtlasLayer(layer.id) || layer.showInTogglePanel === false) continue;
    layer.showInTogglePanel = false;
    hidden.push(layer.id);
  }
  return hidden;
}
