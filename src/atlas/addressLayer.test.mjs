import assert from 'node:assert/strict';
import test from 'node:test';
import { gridDisk, latLngToCell } from 'h3-js';
import {
  ADDRESS_MAX_HEIGHT_M,
  addressesVisibleAt,
  tilesForView,
} from './addressLayer.js';

const centre = latLngToCell(40.8136, -96.7026, 6); // Lincoln, NE
const ring1 = gridDisk(centre, 1).filter((cell) => cell !== centre);

test('loads the centre tile first, then its neighbours', () => {
  const tiles = Object.fromEntries([[centre, 100], ...ring1.map((c) => [c, 10])]);
  const picked = tilesForView(centre, tiles, 1_000);
  assert.equal(picked[0], centre);
  assert.equal(picked.length, 7);
});

test('skips cells that have no tile (no addresses there)', () => {
  const tiles = { [centre]: 5, [ring1[0]]: 5 };
  assert.deepEqual(tilesForView(centre, tiles, 1_000), [centre, ring1[0]]);
});

test('stops adding neighbours once the point budget is used', () => {
  const tiles = Object.fromEntries([[centre, 60], ...ring1.map((c) => [c, 30])]);
  const picked = tilesForView(centre, tiles, 100);
  assert.equal(picked.length, 2); // 60 + 30 fits, a third tile would not
});

test('keeps the centre tile even when it alone is over budget, and adds nothing more', () => {
  const tiles = { [centre]: 500, [ring1[0]]: 1 };
  assert.deepEqual(tilesForView(centre, tiles, 100), [centre]);
});

test('an empty view loads nothing', () => {
  assert.deepEqual(tilesForView(centre, {}, 100), []);
});

test('addresses show only when zoomed in to neighbourhood level', () => {
  const at = (height) => ({ lat: 40.81, lon: -96.7, height });
  assert.equal(addressesVisibleAt(at(ADDRESS_MAX_HEIGHT_M - 1)), true);
  assert.equal(addressesVisibleAt(at(ADDRESS_MAX_HEIGHT_M)), true);
  assert.equal(addressesVisibleAt(at(ADDRESS_MAX_HEIGHT_M + 1)), false);
  assert.equal(addressesVisibleAt(at(30_000)), false);
});

test('no camera pose shows nothing', () => {
  assert.equal(addressesVisibleAt(undefined), false);
  assert.equal(addressesVisibleAt({ lat: NaN, lon: 0, height: 100 }), false);
});
