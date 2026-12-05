import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addressWords,
  createAddressSearch,
  rankAddresses,
  readAddressQuery,
  shardOf,
} from './addressSearch.js';

const ROWS = [
  ['East Brown Road', 'Mesa', '85205', 'AZ', -111.7051, 33.4385, '55'],
  ['East Brown Road', 'Mesa', '85205', 'AZ', -111.7044, 33.4384, '104,105'],
  ['West Brown Road', 'Mesa', '85201', 'AZ', -111.86, 33.44, ''],
  ['Browne Street', 'Omaha', '68104', 'NE', -96.0, 41.3, ''],
];

test('street words are shortened and punctuation dropped', () => {
  assert.deepEqual(addressWords('5808 E. Brown Road, Apt #104'), [
    '5808',
    'e',
    'brown',
    'rd',
    'apt',
    '104',
  ]);
});

test('the shard follows the house number like the pipeline', () => {
  assert.equal(shardOf('5808'), 5808 % 1024);
  assert.equal(shardOf('12a'), 12);
  assert.equal(shardOf('abc'), null);
});

test('a line without a leading number is no address', () => {
  assert.equal(readAddressQuery('Desert Palms Apartments'), null);
  assert.equal(readAddressQuery('5808'), null);
});

test('a written-out address finds its unit', () => {
  const query = readAddressQuery('5808 E BROWN RD APT 104 MESA AZ 85205');
  const [best] = rankAddresses(ROWS, query);
  assert.equal(best.row, ROWS[1]);
  assert.equal(best.unit, '104');
});

test('direction must agree, and the street type can be left out', () => {
  const ranked = rankAddresses(ROWS, readAddressQuery('5808 w brown mesa'));
  assert.deepEqual(
    ranked.map((hit) => hit.row[0]),
    ['West Brown Road'],
  );
});

test('a street still being typed matches its start', () => {
  const ranked = rankAddresses(ROWS, readAddressQuery('5808 east bro'));
  assert.ok(ranked.length >= 2);
  assert.ok(ranked.every((hit) => hit.row[0] === 'East Brown Road'));
});

test('a wrong zip ranks a spot below the right one', () => {
  const ranked = rankAddresses(ROWS, readAddressQuery('5808 brown 85201'));
  assert.equal(ranked[0].row[1], 'Mesa');
  assert.equal(ranked[0].row[2], '85201');
});

test("find reads only the number's shard and lists one row per unit match", async () => {
  const asked = [];
  const search = createAddressSearch({
    base: '/x/',
    fetchImpl: async (url) => {
      asked.push(url);
      return { ok: true, json: async () => ({ 5808: ROWS }) };
    },
  });
  const found = await search.find('5808 E Brown Rd #104, Mesa');
  assert.deepEqual(asked, [`/x/${5808 % 1024}.json`]);
  assert.equal(found[0].name, '5808 East Brown Road, Unit 104');
  assert.equal(found[0].detail, 'Mesa, AZ 85205');
  assert.equal(found[0].lat, 33.4384);
});

test('find answers nothing when the index is missing', async () => {
  const search = createAddressSearch({
    fetchImpl: async () => ({ ok: false }),
  });
  assert.deepEqual(await search.find('5808 E Brown Rd'), []);
});
