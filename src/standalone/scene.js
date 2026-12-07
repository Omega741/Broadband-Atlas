import { createApplicationScene } from '../app/scene.js';
import { createApplicationRequestServices } from '../services/requests.js';
import { ATLAS_DATA_CREDITS } from '../atlas/credits.js';

/** Supply standalone request services when directly constructing a scene. */
export function createStandaloneScene(options) {
  return createApplicationScene({
    requestServices: createApplicationRequestServices(),
    // Broadband Atlas: only the sources it uses (atlas/credits.js).
    credits: ATLAS_DATA_CREDITS,
    ...options,
  });
}
