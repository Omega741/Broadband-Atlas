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
