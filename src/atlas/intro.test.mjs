import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTRO_LEGEND,
  INTRO_STORAGE_KEY,
  initAtlasIntro,
  shouldShowIntro,
} from './intro.js';

const memoryStorage = (entries = {}) => {
  const data = new Map(Object.entries(entries));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
};

test('shows on a first visit', () => {
  assert.equal(shouldShowIntro({ storage: memoryStorage() }), true);
});

test('stays hidden once dismissed', () => {
  const storage = memoryStorage({ [INTRO_STORAGE_KEY]: '1' });
  assert.equal(shouldShowIntro({ storage }), false);
});

test('stays hidden when a share link opened the app', () => {
  assert.equal(
    shouldShowIntro({ hasShareState: true, storage: memoryStorage() }),
    false,
  );
});

test('still shows when storage is blocked (private mode)', () => {
  const blocked = {
    getItem() {
      throw new Error('SecurityError');
    },
  };
  assert.equal(shouldShowIntro({ storage: blocked }), true);
});

test('legend covers every colour the pipeline draws', () => {
  assert.equal(INTRO_LEGEND.length, 6);
  for (const { color } of INTRO_LEGEND) assert.match(color, /^#[0-9a-f]{6}$/);
});

test('draws nothing without a document', () => {
  assert.equal(
    initAtlasIntro({ documentRef: null, storage: memoryStorage() }),
    null,
  );
});
