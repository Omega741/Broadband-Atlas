/**
 * Broadband Atlas: the one view an address is seen from, however you get
 * there (clicking its dot, its card's Fly to, the nearby list, or searching
 * it). Straight down from rooftop height: the ~1 km-wide view first set in
 * Omaha (555 m above sea level on ~340 m ground).
 *
 * Heights are above the ground under the address, so the view is the same
 * in Flagstaff (2,100 m up) as in Omaha. Kept in its own module, with no
 * imports, so core code (locations.js, the context bridge) can use it.
 */

/** Camera height above the ground at the address, metres. */
export const ADDRESS_VIEW_HEIGHT_M = 215;
/** Straight down. */
export const ADDRESS_VIEW_PITCH_DEG = -90;

/**
 * Addresses a search flew to, so a search result's card (a plain place,
 * which keeps no place types) can fly back to the same view. A few dozen at
 * most; a spot matches to ~1 m, as the search and its card share
 * coordinates.
 */
const SEARCHED = [];
const SEARCHED_MAX = 50;
const key = (lat, lon) => `${lat.toFixed(5)},${lon.toFixed(5)}`;

/** Note that a search framed this spot as an address. */
export function rememberSearchedAddress(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  const k = key(lat, lon);
  const at = SEARCHED.indexOf(k);
  if (at >= 0) SEARCHED.splice(at, 1);
  SEARCHED.push(k);
  if (SEARCHED.length > SEARCHED_MAX) SEARCHED.shift();
}

/** Whether a search framed this spot as an address. */
export function isSearchedAddress(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    SEARCHED.includes(key(lat, lon))
  );
}

/**
 * Broadband Atlas point layers: their items are seen from the address view
 * when clicked, searched or flown to from their card. Add new point layers
 * here (and draw them with broadbandLayers.js ATLAS_POINT_OPTIONS).
 */
export const ATLAS_POINT_LAYER_IDS = Object.freeze(
  new Set(['atlas-addresses', 'atlas-hub-dishes']),
);
