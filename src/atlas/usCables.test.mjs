import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { createAtlasCableSource, keepUsCables } from './usCables.js';

const point = (name, lon, lat) => ({
  type: 'Feature',
  properties: { id: name, name },
  geometry: { type: 'Point', coordinates: [lon, lat] },
});
const cable = (id, ...lines) => ({
  type: 'Feature',
  properties: { id, name: id, feature_id: `${id}-0` },
  geometry: { type: 'MultiLineString', coordinates: lines },
});

const landings = {
  type: 'FeatureCollection',
  features: [
    point('Miami, FL, United States', -80.19, 25.77),
    point('Fortaleza, Brazil', -38.54, -3.72),
    point('San Juan, Puerto Rico', -66.1, 18.46),
    point('Lisbon, Portugal', -9.14, 38.72),
    point('Bude, United Kingdom', -4.54, 50.83),
  ],
};
const cables = {
  type: 'FeatureCollection',
  features: [
    // Miami to Brazil, in two pieces through a branching point at sea.
    cable('miami-brazil', [
      [-80.19, 25.77],
      [-60, 10],
    ]),
    {
      ...cable('miami-brazil', [
        [-60, 10],
        [-38.54, -3.72],
      ]),
      properties: { id: 'miami-brazil', feature_id: 'miami-brazil-1' },
    },
    cable('san-juan-lisbon', [
      [-66.1, 18.46],
      [-9.14, 38.72],
    ]),
    // Europe only: dropped.
    cable('lisbon-bude', [
      [-9.14, 38.72],
      [-4.54, 50.83],
    ]),
  ],
};

test('keeps cables that land in the US, whole, with where they go', () => {
  const kept = keepUsCables(cables, landings);
  assert.deepEqual(
    kept.cables.features.map((f) => f.properties.feature_id),
    ['miami-brazil-0', 'miami-brazil-1', 'san-juan-lisbon-0'],
  );
  assert.deepEqual(
    kept.landingPoints.features.map((f) => f.properties.name),
    [
      'Miami, FL, United States',
      'Fortaleza, Brazil',
      'San Juan, Puerto Rico',
      'Lisbon, Portugal',
    ],
  );
  assert.equal(kept.cables.type, 'FeatureCollection');
});

test('the layer source hands the layer only the US cables', async () => {
  const source = createAtlasCableSource({
    label: 'TeleGeography',
    fetch: async () => ({ cables, landingPoints: landings }),
  });
  assert.equal(source.label, 'TeleGeography');
  const { cables: kept } = await source.fetch();
  assert.equal(kept.features.length, 3);
});

test('the bundled dataset: transatlantic and Pacific US cables, no Europe-only ones', () => {
  const read = (name) =>
    JSON.parse(
      readFileSync(
        new URL(
          `../data/local_data/telegeography_submarine_cables/${name}`,
          import.meta.url,
        ),
        'utf8',
      ),
    );
  const kept = keepUsCables(
    read('cable-geo.json'),
    read('landing-point-geo.json'),
  );
  const ids = new Set(kept.cables.features.map((f) => f.properties.id));
  for (const id of ['dunant', 'curie', 'marea', 'crosslake-fibre'])
    assert.ok(ids.has(id), id);
  assert.ok(!ids.has('2africa'));
  assert.ok(ids.size > 100 && ids.size < 160, `${ids.size} cables`);
});
