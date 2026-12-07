/**
 * Broadband Atlas: only the undersea cables that come into the US, and where
 * they go.
 *
 * TeleGeography's cable lines don't list their landing points, so a cable is
 * matched by its geometry: it comes into the US when one of its line ends
 * sits on a US landing point (the 50 states and the territories). Such a
 * cable is kept whole, out to its far ends, with every landing point it
 * touches, foreign ones included.
 *
 * Done by filtering what the inherited Submarine Cables layer is fed (its
 * bundled source), like tvSatellites.js does for satellites. The layer itself
 * is unchanged.
 */

/** Landing point name endings ("Miami, FL, United States") that are US. */
const US_PLACES = [
  ', United States',
  ', Puerto Rico',
  ', Virgin Islands (U.S.)',
  ', Guam',
  ', Northern Mariana Islands',
  ', American Samoa',
];
/** How far (degrees, ~5 km) a line end may sit from its landing point. */
export const LANDING_SPAN_DEG = 0.05;

const isUsLanding = (feature) => {
  const name = String(feature?.properties?.name ?? '');
  return US_PLACES.some((ending) => name.endsWith(ending));
};

/** A line string list for Line or MultiLine geometry. */
function linesOf(geometry) {
  if (geometry?.type === 'LineString') return [geometry.coordinates];
  if (geometry?.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

function lineEnds(feature) {
  return linesOf(feature?.geometry).flatMap((line) =>
    line?.length ? [line[0], line[line.length - 1]] : [],
  );
}

/** A lookup of points by ~span grid cell, for "is any point near here". */
function pointIndex(points, span) {
  const cells = new Map();
  const cell = (lon, lat) =>
    `${Math.floor(lon / span)}|${Math.floor(lat / span)}`;
  for (const point of points) {
    const key = cell(point[0], point[1]);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(point);
  }
  return (lon, lat) => {
    const cx = Math.floor(lon / span);
    const cy = Math.floor(lat / span);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const [x, y] of cells.get(`${cx + dx}|${cy + dy}`) ?? [])
          if (Math.abs(x - lon) <= span && Math.abs(y - lat) <= span)
            return true;
    return false;
  };
}

const pointOf = (feature) =>
  feature?.geometry?.type === 'Point' ? feature.geometry.coordinates : null;

/**
 * The cables (every piece of each) with an end on a US landing point, and
 * the landing points those cables touch. Pure, for tests.
 * @returns {{cables: object, landingPoints: object}} GeoJSON collections
 */
export function keepUsCables(cables, landingPoints, span = LANDING_SPAN_DEG) {
  const cableFeatures = cables?.features ?? [];
  const landingFeatures = landingPoints?.features ?? [];
  const nearUs = pointIndex(
    landingFeatures.filter(isUsLanding).map(pointOf).filter(Boolean),
    span,
  );
  const cableId = (feature) =>
    feature?.properties?.id ?? feature?.properties?.feature_id;
  const usIds = new Set(
    cableFeatures
      .filter((feature) =>
        lineEnds(feature).some(([lon, lat]) => nearUs(lon, lat)),
      )
      .map(cableId),
  );
  const keptCables = cableFeatures.filter((feature) =>
    usIds.has(cableId(feature)),
  );
  const nearKept = pointIndex(keptCables.flatMap(lineEnds), span);
  const keptLandings = landingFeatures.filter((feature) => {
    const point = pointOf(feature);
    return point && nearKept(point[0], point[1]);
  });
  return {
    cables: { ...cables, features: keptCables },
    landingPoints: { ...landingPoints, features: keptLandings },
  };
}

/** The Submarine Cables layer's source, fed only the US cables. */
export function createAtlasCableSource(source) {
  return {
    ...source,
    async fetch(signal) {
      const { cables, landingPoints } = await source.fetch(signal);
      return keepUsCables(cables, landingPoints);
    },
  };
}
