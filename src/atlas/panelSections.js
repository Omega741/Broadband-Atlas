/**
 * Broadband Atlas: the Data Layers panel's sections, one per kind of layer.
 *
 * Every layer the Atlas shows (atlas/layers.js) goes in exactly one section
 * here; panelSections.test.mjs fails when a new layer has none. To add a
 * layer, put its id in the section it belongs to, or add a section (its
 * label needs a translation in every src/i18n/locales file).
 *
 * ui/layerPanel.js lists these sections first, in this order.
 */
import { msg } from '../i18n/index.js';
import { ADDRESS_LAYER_ID } from './addressLayer.js';
import { HUB_DISH_LAYER_ID } from './broadbandLayers.js';
import { STATE_LAYER_ID } from './stateLayer.js';

export const ATLAS_PANEL_SECTIONS = Object.freeze([
  {
    // Who offers what, and where nobody does (FCC Broadband Map)
    label: msg('Coverage'),
    ids: ['atlas-spectrum', 'atlas-cox', 'atlas-gaps', 'atlas-expansion'],
  },
  {
    label: msg('Addresses'),
    ids: [ADDRESS_LAYER_ID],
  },
  {
    // Physical network: hub dishes, undersea cables
    label: msg('Infrastructure'),
    ids: [HUB_DISH_LAYER_ID, 'telegeography-submarine-cables'],
  },
  {
    label: msg('Satellites'),
    ids: ['satellites'],
  },
  {
    label: msg('Boundaries'),
    ids: [STATE_LAYER_ID],
  },
]);

/** Every layer id with a section. */
export const ATLAS_SECTIONED_IDS = Object.freeze(
  new Set(ATLAS_PANEL_SECTIONS.flatMap(({ ids }) => ids)),
);
