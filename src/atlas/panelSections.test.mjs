import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ATLAS_LAYER_IDS } from './layers.js';
import { ATLAS_PANEL_SECTIONS } from './panelSections.js';

test('every Atlas layer sits in exactly one panel section', () => {
  const placed = ATLAS_PANEL_SECTIONS.flatMap(({ ids }) => ids);
  for (const id of ATLAS_LAYER_IDS)
    assert.equal(
      placed.filter((placedId) => placedId === id).length,
      1,
      `${id}: put it in one section of src/atlas/panelSections.js`,
    );
  for (const id of placed)
    assert.ok(ATLAS_LAYER_IDS.has(id), `${id} has a section but isn't shown`);
});

test('section names are distinct and translated in every locale', () => {
  const labels = ATLAS_PANEL_SECTIONS.map(({ label }) => String(label));
  assert.equal(new Set(labels).size, labels.length);
  for (const locale of [
    'ar',
    'de',
    'es',
    'fr',
    'he',
    'it',
    'ja',
    'pt',
    'ru',
    'sv',
    'uk',
    'zh-CN',
    'zh-Hant',
  ]) {
    const catalog = JSON.parse(
      readFileSync(
        new URL(`../i18n/locales/${locale}.json`, import.meta.url),
        'utf8',
      ),
    );
    for (const label of labels)
      assert.ok(catalog[label], `${locale} has no "${label}"`);
  }
});
