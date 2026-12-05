import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STATE_FILL_MIN_HEIGHT_M,
  boundsOf,
  fitState,
  outlineOf,
  stateSphere,
} from './stateLayer.js';

const square = {
  type: 'Polygon',
  coordinates: [
    [
      [-114, 31],
      [-109, 31],
      [-109, 37],
      [-114, 37],
      [-114, 31],
    ],
  ],
};

test('bounds of a polygon', () => {
  assert.deepEqual(boundsOf(square), {
    west: -114,
    south: 31,
    east: -109,
    north: 37,
  });
});

test('islands past the antimeridian stay beside the state (Alaska)', () => {
  const alaska = {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [-150, 60],
          [-141, 60],
          [-141, 70],
          [-150, 60],
        ],
      ],
      [
        [
          [179, 52],
          [179.5, 52],
          [179.5, 52.5],
          [179, 52],
        ],
      ],
    ],
  };
  const box = boundsOf(alaska);
  assert.equal(box.west, -181);
  assert.equal(box.east, -141);
  const sphere = stateSphere(alaska);
  assert.ok(sphere.lon < -150 && sphere.lon > -170, String(sphere.lon));
  assert.ok(sphere.radiusM < 2_500_000, String(sphere.radiusM));
});

test('the sphere holds the whole state', () => {
  const { lon, lat, radiusM } = stateSphere(square);
  assert.equal(lon, -111.5);
  assert.equal(lat, 34);
  // half the diagonal of a ~460 x 670 km box
  assert.ok(radiusM > 380_000 && radiusM < 440_000, String(radiusM));
});

test('a state fits straight down, passing the flight callbacks on', () => {
  const calls = [];
  const done = () => {};
  fitState(
    { flyToBounds: (sphere, options) => calls.push({ sphere, options }) },
    { geometry: square },
    { onComplete: done, onCancel: done },
  );
  assert.equal(calls.length, 1);
  assert.ok(calls[0].sphere.radius > 400_000);
  assert.equal(calls[0].options.offset.pitch, -Math.PI / 2);
  assert.equal(calls[0].options.offset.range, 0);
  assert.equal(calls[0].options.onComplete, done);
});

test('a feature without geometry ends the hold instead of flying', () => {
  let cancelled = false;
  fitState(
    { flyToBounds: () => assert.fail('should not fly') },
    {},
    { onCancel: () => (cancelled = true) },
  );
  assert.ok(cancelled);
});

test('outline keeps properties and turns every ring into a line', () => {
  const feature = {
    type: 'Feature',
    properties: { name: 'Arizona' },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [square.coordinates, square.coordinates],
    },
  };
  const outline = outlineOf(feature);
  assert.equal(outline.properties.name, 'Arizona');
  assert.equal(outline.geometry.type, 'MultiLineString');
  assert.equal(outline.geometry.coordinates.length, 2);
});

test('fills switch off once zoomed in to state level', () => {
  assert.ok(STATE_FILL_MIN_HEIGHT_M >= 100_000);
});
