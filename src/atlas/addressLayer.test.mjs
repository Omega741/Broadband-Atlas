import assert from 'node:assert/strict';
import test from 'node:test';
import { gridDisk, latLngToCell } from 'h3-js';
import {
  ADDRESS_MAX_HEIGHT_M,
  addressesVisibleAt,
  viewFocus,
  tilesForView,
} from './addressLayer.js';

const centre = latLngToCell(40.8136, -96.7026, 6); // Lincoln, NE
const ring1 = gridDisk(centre, 1).filter((cell) => cell !== centre);

test('loads the centre tile first, then its neighbours', () => {
  const tiles = Object.fromEntries([
    [centre, 100],
    ...ring1.map((c) => [c, 10]),
  ]);
  const picked = tilesForView(centre, tiles, 1_000);
  assert.equal(picked[0], centre);
  assert.equal(picked.length, 7);
});

test('skips cells that have no tile (no addresses there)', () => {
  const tiles = { [centre]: 5, [ring1[0]]: 5 };
  assert.deepEqual(tilesForView(centre, tiles, 1_000), [centre, ring1[0]]);
});

test('stops adding neighbours once the point budget is used', () => {
  const tiles = Object.fromEntries([
    [centre, 60],
    ...ring1.map((c) => [c, 30]),
  ]);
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

test('looking straight down, the focus is below the camera', () => {
  const pose = {
    lat: 33.4,
    lon: -111.8,
    height: 2000,
    pitch: -Math.PI / 2,
    heading: 0,
  };
  assert.deepEqual(viewFocus(pose), { lat: 33.4, lon: -111.8 });
});

test('tilted, the focus is ahead along the heading', () => {
  // 45 degrees down from 2 km, heading north: 2 km north of the camera
  const north = viewFocus({
    lat: 33.4,
    lon: -111.8,
    height: 2000,
    pitch: -Math.PI / 4,
    heading: 0,
  });
  assert.ok(
    Math.abs(north.lat - (33.4 + 2000 / 111_195)) < 1e-4,
    String(north.lat),
  );
  assert.ok(Math.abs(north.lon + 111.8) < 1e-9);
  // heading east moves longitude, not latitude
  const east = viewFocus({
    lat: 33.4,
    lon: -111.8,
    height: 2000,
    pitch: -Math.PI / 4,
    heading: Math.PI / 2,
  });
  assert.ok(east.lon > -111.8 && Math.abs(east.lat - 33.4) < 1e-9);
});

test('a near-horizon view looks no further than 8 km ahead', () => {
  const focus = viewFocus({
    lat: 0,
    lon: 0,
    height: 5000,
    pitch: -0.1,
    heading: 0,
  });
  assert.ok(focus.lat * 111_195 <= 8_001, String(focus.lat));
});

test('no pose angles: the camera position itself', () => {
  assert.deepEqual(viewFocus({ lat: 1, lon: 2, height: 100 }), {
    lat: 1,
    lon: 2,
  });
});

test('the cutoff is measured from the ground, so high towns match low ones', () => {
  const flagstaff = { lat: 35.2, lon: -111.65, height: 2100 + 5000 };
  assert.equal(addressesVisibleAt(flagstaff, 2100), true); // 5 km above ground
  assert.equal(addressesVisibleAt(flagstaff), false); // 7.1 km above sea level
  assert.equal(addressesVisibleAt(flagstaff, null), false); // unknown: sea level
});
