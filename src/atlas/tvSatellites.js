/**
 * Broadband Atlas: only the satellites that matter to Spectrum and Cox.
 *
 * Neither company runs satellites, and internet traffic reaches their hubs
 * over fiber. Their hubs' satellite dishes (the Hub satellite dishes layer)
 * receive TV channels from the C-band fleets over the Americas: SES's,
 * which now includes Intelsat's (Galaxy, SES-, AMC-, Intelsat). The FCC's
 * records rarely say which satellite a given dish points at, so this keeps
 * that whole fleet and nothing else.
 *
 * Done by filtering what the inherited Satellites layer is fed (its
 * CelesTrak source): the `geo` group is kept to those satellites, and every
 * other group (Starlink, imaging, stations, navigation, science...) reads
 * as empty. The layer itself is unchanged.
 */
import {
  eciToGeodetic,
  gstime,
  json2satrec,
  propagate,
  twoline2satrec,
} from 'satellite.js';

/** The C-band TV fleets carrying US cable channels, by CelesTrak name. */
const TV_FLEET = /^(GALAXY|SES-|AMC-|INTELSAT|IS-)/i;
/** Orbital slots (degrees longitude) that serve the contiguous US. */
export const AMERICAS_ARC = Object.freeze({ west: -140, east: -55 });
const KEPT_GROUP = 'geo';
const NEWLINE = /\r?\n/;

/** A satrec's longitude at a time, or null. */
function longitudeOf(satrec, at) {
  try {
    const state = propagate(satrec, at);
    if (!state?.position || typeof state.position === 'boolean') return null;
    const geo = eciToGeodetic(state.position, gstime(at));
    return (geo.longitude * 180) / Math.PI;
  } catch {
    return null;
  }
}

const overAmericas = (lon) =>
  lon != null && lon >= AMERICAS_ARC.west && lon <= AMERICAS_ARC.east;

/**
 * Keep the TV fleet over the Americas from a CelesTrak group: JSON orbit
 * records (OMM, what the proxy serves) or three-line TLE text. Pure, for
 * tests.
 */
export function keepTvFleet(text, at = new Date()) {
  const body = String(text ?? '');
  if (body.trimStart().startsWith('[')) {
    let records;
    try {
      records = JSON.parse(body);
    } catch {
      return '[]';
    }
    return JSON.stringify(
      (Array.isArray(records) ? records : []).filter((record) => {
        if (!TV_FLEET.test(String(record?.OBJECT_NAME ?? '').trim()))
          return false;
        try {
          return overAmericas(longitudeOf(json2satrec(record), at));
        } catch {
          return false;
        }
      }),
    );
  }
  const lines = body.split(NEWLINE).map((line) => line.trimEnd());
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    const [name, line1, line2] = [lines[i], lines[i + 1], lines[i + 2]];
    if (!line1?.startsWith('1 ') || !line2?.startsWith('2 ')) continue;
    i += 2;
    if (!TV_FLEET.test(name.trim())) continue;
    let satrec;
    try {
      satrec = twoline2satrec(line1, line2);
    } catch {
      continue;
    }
    if (overAmericas(longitudeOf(satrec, at))) kept.push(name, line1, line2);
  }
  return kept.map((line) => `${line}\n`).join('');
}

/** The Satellites layer's source, fed only the TV fleet. */
export function createAtlasSatelliteSource(
  source,
  { now = () => new Date() } = {},
) {
  return {
    ...source,
    // The layer reads only this group (layers/satellites/ingestion.js).
    catalogGroups: [KEPT_GROUP],
    async readGroup(group, options = {}) {
      options.signal?.throwIfAborted();
      if (group !== KEPT_GROUP)
        return { ok: true, status: 200, text: '', stale: false };
      const result = await source.readGroup(group, options);
      return result.ok
        ? { ...result, text: keepTvFleet(result.text, now()) }
        : result;
    },
  };
}
