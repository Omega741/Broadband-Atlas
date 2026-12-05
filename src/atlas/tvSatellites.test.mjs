import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createAtlasSatelliteSource, keepTvFleet } from './tvSatellites.js';

// Real CelesTrak records (Dec 5 2026): Galaxy 17 over the Americas, a NASA
// relay satellite, and an SES satellite over the eastern hemisphere.
const RECORDS = JSON.parse(
  readFileSync(new URL('./tvSatellites.fixture.json', import.meta.url), 'utf8'),
);
const AT = new Date('2026-12-05T12:00:00Z');

test('only the TV fleet over the Americas is kept', () => {
  const kept = JSON.parse(keepTvFleet(JSON.stringify(RECORDS), AT));
  assert.deepEqual(
    kept.map((record) => record.OBJECT_NAME),
    ['GALAXY 17 (G-17)'],
  );
});

test('unreadable text keeps nothing', () => {
  assert.equal(keepTvFleet('[not json', AT), '[]');
  assert.equal(keepTvFleet('', AT), '');
});

test('every group but geo reads as empty, geo is filtered', async () => {
  const asked = [];
  const source = createAtlasSatelliteSource(
    {
      readGroup: async (group) => {
        asked.push(group);
        return { ok: true, status: 200, text: JSON.stringify(RECORDS) };
      },
      readSatcat: async () => 'kept',
    },
    { now: () => AT },
  );
  const starlink = await source.readGroup('starlink');
  assert.equal(starlink.text, '');
  assert.equal(starlink.ok, true);
  const geo = await source.readGroup('geo');
  assert.equal(JSON.parse(geo.text).length, 1);
  assert.deepEqual(asked, ['geo']);
  assert.equal(await source.readSatcat(), 'kept');
});
