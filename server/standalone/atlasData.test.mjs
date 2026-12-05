import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { atlasDataFile, createAtlasDataHandler } from './atlasData.js';

const ROOT = path.resolve('/srv/atlas-data');

test('maps a tile request to its file', () => {
  assert.equal(
    atlasDataFile(ROOT, '/addresses/8748eba56ffffff.geojsonl?x=1'),
    path.join(ROOT, 'addresses', '8748eba56ffffff.geojsonl'),
  );
});

test('never leaves the data folder', () => {
  // `..` is clamped at the root, so it can only name files inside it.
  for (const url of ['/../secret.json', '/%2e%2e/%2e%2e/.env.json'])
    assert.ok(atlasDataFile(ROOT, url).startsWith(ROOT + path.sep), url);
  assert.equal(atlasDataFile(ROOT, '/'), null);
});

test('serves only data file types', () => {
  assert.equal(atlasDataFile(ROOT, '/notes.txt'), null);
  assert.equal(atlasDataFile(ROOT, '/%E0%A4%A'), null); // bad escape
});

function fakeResponse() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader: (k, v) => (res.headers[k.toLowerCase()] = v),
    end: (chunk) => {
      if (chunk) res.body += chunk;
      res.done();
    },
    write: (chunk) => {
      res.body += chunk;
      return true;
    },
    on: () => res,
    once: () => res,
    emit: () => true,
    removeListener: () => res,
  };
  res.finished = new Promise((resolve) => (res.done = resolve));
  return res;
}

test('a file added after start is served; a missing one is a 404', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'atlas-data-'));
  try {
    const handler = createAtlasDataHandler(root);
    const missing = fakeResponse();
    await handler(
      { method: 'GET', url: '/addresses/x.geojsonl' },
      missing,
      () => assert.fail('should not fall through'),
    );
    await missing.finished;
    assert.equal(missing.statusCode, 404);

    await mkdir(path.join(root, 'addresses'));
    await writeFile(path.join(root, 'addresses', 'x.geojsonl'), '{"a":1}\n');
    const head = fakeResponse();
    await handler({ method: 'HEAD', url: '/addresses/x.geojsonl' }, head);
    await head.finished;
    assert.equal(head.statusCode, 200);
    assert.equal(head.headers['content-length'], 8);
    assert.match(head.headers['content-type'], /ndjson/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('other methods and types fall through', async () => {
  const handler = createAtlasDataHandler(ROOT);
  let passed = 0;
  await handler(
    { method: 'POST', url: '/a.json' },
    fakeResponse(),
    () => passed++,
  );
  await handler(
    { method: 'GET', url: '/a.txt' },
    fakeResponse(),
    () => passed++,
  );
  assert.equal(passed, 2);
});
