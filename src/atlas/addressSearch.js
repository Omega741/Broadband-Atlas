/**
 * Broadband Atlas: search our own addresses (the dots of the Addresses
 * layer), so "5808 E Brown Rd Apt 104 Mesa AZ" lands on its dot instead of
 * whatever a world geocoder guesses.
 *
 * Data: broadband-pipeline's address search index
 * (transforms/transform_coverage.py export_address_search): one file per
 * shard of house numbers, `{number: [[street, city, zip, state, lon, lat,
 * units], ...]}`. A search reads the one file its number falls in.
 */
import { boundedBox } from '../search/coordinateGeocoder.js';

const BASE = '/atlas-data/address-search/';
/** Keep in step with ADDRESS_SEARCH_SHARDS in the pipeline. */
export const ADDRESS_SEARCH_SHARDS = 1024;
const SHARD_CACHE = 8;
/** Half-width (degrees) of the box a found address is framed by. */
const ADDRESS_HALF_SPAN_DEG = 0.002;

/** Spelled-out street words to the short forms addresses are compared in. */
const SHORT = Object.freeze({
  north: 'n',
  south: 's',
  east: 'e',
  west: 'w',
  northeast: 'ne',
  northwest: 'nw',
  southeast: 'se',
  southwest: 'sw',
  road: 'rd',
  street: 'st',
  avenue: 'ave',
  av: 'ave',
  drive: 'dr',
  boulevard: 'blvd',
  lane: 'ln',
  court: 'ct',
  circle: 'cir',
  place: 'pl',
  parkway: 'pkwy',
  highway: 'hwy',
  terrace: 'ter',
  trail: 'trl',
  square: 'sq',
  plaza: 'plz',
  point: 'pt',
  crossing: 'xing',
  freeway: 'fwy',
  expressway: 'expy',
  center: 'ctr',
  centre: 'ctr',
  mount: 'mt',
  saint: 'st',
  fort: 'ft',
  heights: 'hts',
  junction: 'jct',
  path: 'path',
  pike: 'pike',
  alley: 'aly',
  loop: 'loop',
  run: 'run',
  way: 'way',
});
/** Words an address can leave out (direction, street type). */
const OPTIONAL = new Set([
  ...['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'],
  ...[
    'rd',
    'st',
    'ave',
    'dr',
    'blvd',
    'ln',
    'ct',
    'cir',
    'pl',
    'pkwy',
    'hwy',
    'ter',
    'trl',
    'sq',
    'plz',
    'xing',
    'fwy',
    'expy',
    'aly',
    'loop',
    'way',
    'path',
    'run',
    'pike',
  ],
]);
/** Words that put a unit after them ("Apt 104", "Suite B"). */
const UNIT_WORDS = new Set([
  'apt',
  'apartment',
  'unit',
  'ste',
  'suite',
  'no',
  'lot',
  'spc',
  'space',
  'bldg',
  'building',
  'rm',
  'room',
  'fl',
  'floor',
  'trlr',
]);

/** Lower-case words, punctuation dropped, street words shortened. Pure. */
export function addressWords(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => SHORT[word] ?? word);
}

/** The shard a house number's file is. Matches the pipeline. Pure. */
export function shardOf(number) {
  const digits = String(number ?? '').match(/\d+/)?.[0];
  if (!digits) return null;
  return Number.parseInt(digits.slice(-9), 10) % ADDRESS_SEARCH_SHARDS;
}

/**
 * A typed line read as an address: a house number first, then the rest.
 * `partial` when the last word may still be being typed. Pure.
 * @returns {{number: string, words: string[], partial: boolean} | null}
 */
export function readAddressQuery(text) {
  const raw = String(text ?? '');
  const words = addressWords(raw);
  if (words.length < 2 || !/\d/.test(words[0])) return null;
  // Hash-marked units ("#104") lose the mark to the word split: keep it.
  const hashUnit = raw.match(/#\s*([a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? null;
  return {
    number: words[0],
    words: words.slice(1),
    partial: !/\s$/.test(raw),
    hashUnit,
  };
}

/**
 * How well a spot's street matches the words after the number: the words
 * the street used up and a score, or null. A street's direction and type may
 * be left out; the last word may be the start of one still being typed.
 */
function matchStreet(streetWords, words, partial) {
  let i = 0;
  let score = 0;
  let core = 0;
  for (const word of streetWords) {
    const typed = words[i];
    if (typed === word) {
      i++;
      score += 2;
      if (!OPTIONAL.has(word)) core++;
    } else if (
      partial &&
      i === words.length - 1 &&
      typed.length >= 2 &&
      word.startsWith(typed)
    ) {
      i++;
      score += 1;
      if (!OPTIONAL.has(word)) core++;
    } else if (OPTIONAL.has(word)) {
      // A direction or street type the line left out.
      score -= 0.5;
    } else if (i >= words.length) {
      // The line ended mid-street (still typing): only the start counts.
      if (!partial || !core) return null;
      score -= 1;
    } else {
      return null;
    }
  }
  return core ? { used: i, score } : null;
}

/**
 * Rank a house number's spots against a read query. Pure, for tests.
 * @param {Array} rows The number's rows from its shard.
 * @param {ReturnType<typeof readAddressQuery>} query
 * @returns {Array<{row: Array, unit: string|null, score: number}>} best first
 */
export function rankAddresses(rows, query) {
  const found = [];
  for (const row of rows ?? []) {
    const [street, city, zip, state, , , units] = row;
    const street_ = matchStreet(
      addressWords(street),
      query.words,
      query.partial,
    );
    if (!street_) continue;
    let { score } = street_;
    const rest = query.words.slice(street_.used);
    const unitList = String(units || '')
      .toLowerCase()
      .split(',')
      .filter(Boolean);
    // A unit: after a unit word, a "#", or a bare number right after the street.
    let unit = query.hashUnit;
    const unitAt = rest.findIndex((word) => UNIT_WORDS.has(word));
    if (unitAt >= 0 && rest[unitAt + 1]) unit = rest[unitAt + 1];
    else if (!unit && rest[0] && /^\d{1,4}[a-z]?$|^[a-z]$/.test(rest[0]))
      unit = rest[0];
    let matchedUnit = null;
    if (unit && unitList.includes(unit)) {
      score += 4;
      matchedUnit = unit;
    } else if (unit && unitList.length) score -= 1;
    const zip5 = rest.find((word) => /^\d{5}$/.test(word));
    if (zip5) score += zip5 === String(zip || '') ? 3 : -6;
    const cityWords = addressWords(city);
    if (cityWords.length && cityWords.every((word) => rest.includes(word)))
      score += 2;
    if (rest.includes(String(state || '').toLowerCase())) score += 1;
    found.push({ row, unit: matchedUnit, score });
  }
  return found.sort((a, b) => b.score - a.score);
}

const titleCase = (text) =>
  String(text || '').replace(
    /\b([a-z])([a-z]*)\b/gi,
    (_, first, rest) => first.toUpperCase() + rest.toLowerCase(),
  );

/** A ranked spot as a found place. */
function placeOf(number, { row, unit }) {
  const [street, city, zip, state, lon, lat] = row;
  const house = `${number.toUpperCase()} ${street}`;
  const name = unit ? `${house}, Unit ${unit.toUpperCase()}` : house;
  const where = [titleCase(city), [state, zip].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  return { name, detail: where, lat, lon, state, zip };
}

/**
 * Our address search: `find(text)` lists the best matches, best first.
 * @param {{fetchImpl?: typeof fetch, base?: string}} [options]
 */
export function createAddressSearch({
  fetchImpl = (...args) => globalThis.fetch(...args),
  base = BASE,
} = {}) {
  const shards = new Map();
  const shard = (index) => {
    if (shards.has(index)) {
      const hit = shards.get(index);
      shards.delete(index);
      shards.set(index, hit);
      return hit;
    }
    const loading = Promise.resolve()
      .then(() => fetchImpl(`${base}${index}.json`))
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((data) => {
        // Not loaded (no data deployed, or offline): ask again next time.
        if (!data) shards.delete(index);
        return data;
      });
    shards.set(index, loading);
    while (shards.size > SHARD_CACHE) shards.delete(shards.keys().next().value);
    return loading;
  };

  return {
    /**
     * @param {string} text
     * @param {{limit?: number, signal?: AbortSignal}} [options]
     * @returns {Promise<Array<{name: string, detail: string, lat: number, lon: number}>>}
     */
    async find(text, { limit = 3, signal } = {}) {
      const query = readAddressQuery(text);
      const index = query && shardOf(query.number);
      if (index == null) return [];
      const data = await shard(index);
      signal?.throwIfAborted();
      const ranked = rankAddresses(data?.[query.number], query);
      // One entry per building (street and city), at its best-matching spot.
      const seen = new Set();
      const places = [];
      for (const hit of ranked) {
        const key = `${hit.row[0]}|${hit.row[1]}|${hit.unit ?? ''}`;
        if (seen.has(key)) continue;
        if (!hit.unit && seen.has(`${hit.row[0]}|${hit.row[1]}|`)) continue;
        seen.add(key);
        seen.add(`${hit.row[0]}|${hit.row[1]}|`);
        places.push(placeOf(query.number, hit));
        if (places.length >= limit) break;
      }
      return places;
    },
  };
}

let shared = null;
/** The one address search the app uses. */
export const atlasAddressSearch = () => (shared ??= createAddressSearch());

/** Our addresses as a geocoder for the search chain (src/search/defaults.js). */
export function createAtlasAddressGeocoder(search = atlasAddressSearch()) {
  return {
    async geocode(query, { signal } = {}) {
      signal?.throwIfAborted();
      const [best] = await search.find(query, { limit: 1, signal });
      if (!best) return { place: null, answered: true };
      return {
        answered: true,
        place: {
          lat: best.lat,
          lng: best.lon,
          name: best.name,
          label: `${best.name}, ${best.detail}`,
          types: ['street_address'],
          exact: true,
          viewport: boundedBox(best.lat, best.lon, ADDRESS_HALF_SPAN_DEG),
          osm: null,
        },
      };
    },
  };
}

/** Our addresses as suggestions while typing (search/placeSuggestions.js). */
export function createAtlasAddressSuggester(search = atlasAddressSearch()) {
  return {
    async suggest(text, { signal, limit = 3 } = {}) {
      const found = await search.find(text, { limit, signal });
      return found.map((place) => ({
        name: place.name,
        detail: place.detail,
        latitude: place.lat,
        longitude: place.lon,
        type: 'house',
        types: ['street_address'],
        state: place.state || null,
        country: 'United States',
        countryCode: 'US',
        extent: null,
      }));
    },
  };
}
