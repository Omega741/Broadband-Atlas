/**
 * Broadband Atlas: where the camera starts and what the HUD banner says.
 * Applied from src/standalone/controls.js.
 */

/** The continental US, straight down. The title's logo flies back here. */
export const US_VIEW = Object.freeze({
  lon: -98.5,
  lat: 39.5,
  height: 6_500_000,
});

/**
 * Replaces the upstream HUD's fake "TOP SECRET // ... // NOFORN" banner and
 * random spy-satellite mission ids with plain statements about the data.
 */
export const ATLAS_HUD_IDENTITY = Object.freeze({
  classification: 'PUBLIC DATA · FCC BROADBAND MAP JUNE 2026',
  system: 'US BROADBAND GAPS',
  accent: false,
});
