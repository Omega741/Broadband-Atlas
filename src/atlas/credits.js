/**
 * Broadband Atlas: the "Map & Data Sources" drawer's list (All sources).
 *
 * Our own data first, then only the inherited sources the Atlas still uses
 * (God's Eye View's full list credits many layers the Atlas hides). The
 * basemap and terrain credits on the map line come from the renderer, and
 * sources that register their credit when they load (Census places, ...)
 * still do. When a layer is added, add its source here.
 */
import {
  DATA_CREDITS,
  OPENMAPTILES_CREDIT,
  OSM_CREDIT,
} from '../data/dataCredits.js';

const link = (href, text) =>
  `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

/** Sources of the Atlas's own layers (broadband-pipeline exports). */
export const ATLAS_OWN_CREDITS = Object.freeze([
  {
    key: 'atlas-fcc-bdc',
    html:
      'Spectrum and Cox coverage, broadband gaps and expansion targets: ' +
      link('https://broadbandmap.fcc.gov', 'FCC National Broadband Map') +
      ' (Broadband Data Collection, June 30 2026 release), FCC',
  },
  {
    key: 'atlas-addresses',
    html:
      'Addresses: ' +
      link('https://overturemaps.org', 'Overture Maps Foundation') +
      ' (release 2026-11-18.0), from the ' +
      link(
        'https://www.transportation.gov/gis/national-address-database',
        'U.S. DOT National Address Database',
      ),
  },
  {
    key: 'atlas-hub-dishes',
    html:
      'Hub satellite dishes: ' +
      link(
        'https://docs.fcc.gov/public/attachments/DA-25-960A2.xlsx',
        'FCC Incumbent C-Band Earth Station List',
      ) +
      ' (DA 25-960, November 14 2025)',
  },
  {
    key: 'atlas-state-borders',
    html:
      'US state borders: ' +
      link(
        'https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html',
        'U.S. Census Bureau',
      ) +
      ' (public domain)',
  },
  {
    key: 'atlas-h3',
    html:
      'Hexagons: ' + link('https://h3geo.org', 'H3') + ', Uber (Apache 2.0)',
  },
]);

/** Inherited sources the Atlas still shows, by DATA_CREDITS key. */
const KEPT_KEYS = [
  'celestrak', // Satellites
  'ucs-satellite-database', // satellite operators on their cards
  'telegeography', // Submarine Cables
  'photon-geocoder', // search suggestions
  'open-meteo', // current conditions in Context
  'usgs', // nearby earthquakes in Context
  'reearth-terrain', // terrain
  'sky-background', // stars and Milky Way
];

export const ATLAS_DATA_CREDITS = Object.freeze([
  ...ATLAS_OWN_CREDITS,
  ...KEPT_KEYS.map((key) => {
    const credit = DATA_CREDITS.find((one) => one.key === key);
    if (!credit) throw new Error(`No upstream credit "${key}"`);
    return credit;
  }),
  OSM_CREDIT, // place search and labels
  OPENMAPTILES_CREDIT, // place labels
]);
