import assert from 'node:assert/strict';
import test from 'node:test';
import { isSearchedAddress, rememberSearchedAddress } from './addressView.js';

test('a searched address is remembered by its spot', () => {
  assert.equal(isSearchedAddress(33.3943, -111.8378), false);
  rememberSearchedAddress(33.3943, -111.8378);
  assert.equal(isSearchedAddress(33.3943, -111.8378), true);
  assert.equal(isSearchedAddress(33.3943000001, -111.8378), true);
  assert.equal(isSearchedAddress(33.3953, -111.8378), false);
  assert.equal(isSearchedAddress(Number.NaN, 0), false);
});

test('only the most recent searched addresses are kept', () => {
  rememberSearchedAddress(10, 10);
  for (let i = 0; i < 60; i++) rememberSearchedAddress(20 + i / 100, 20);
  assert.equal(isSearchedAddress(10, 10), false);
  assert.equal(isSearchedAddress(20.59, 20), true);
});
