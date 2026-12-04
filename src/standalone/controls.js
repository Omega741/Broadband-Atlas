import { createApplicationControls } from '../app/controls.js';
import { applicationServices } from '../services/application.js';
import { getStandaloneCatalog } from './catalog.js';
import { ATLAS_HUD_IDENTITY, US_VIEW } from '../atlas/view.js';
export function createStandaloneControls(options) {
  const controls = createApplicationControls({
    catalog: options?.catalog ?? getStandaloneCatalog(),
    // Broadband Atlas: start over the continental US (upstream started over
    // the visitor's country, via homeCountryView()); the logo goes back here.
    startView: US_VIEW,
    spotWeatherService: applicationServices.weather,
    ...options,
  });
  controls.styleManager?.setHudIdentity?.(ATLAS_HUD_IDENTITY);
  return controls;
}
