/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DISPLAY_TEXT, readSize, readTheme, schemeFor, textScale } from './display.ts';

test('the stored look: dark and "as the phone" are kept, anything else is light, as on the site', () => {
  assert.equal(readTheme('dark'), 'dark');
  assert.equal(readTheme('auto'), 'auto');
  assert.equal(readTheme('light'), 'light');
  assert.equal(readTheme(null), 'light');
  assert.equal(readTheme('sepia'), 'light');
});

test('the stored text size: large and very large are kept, anything else is regular', () => {
  assert.equal(readSize('large'), 'large');
  assert.equal(readSize('xlarge'), 'xlarge');
  assert.equal(readSize(undefined), 'normal');
  assert.equal(readSize('huge'), 'normal');
});

test('"as the phone" hands the look back to the phone; the others fix it', () => {
  assert.equal(schemeFor('auto'), 'unspecified');
  assert.equal(schemeFor('dark'), 'dark');
  assert.equal(schemeFor('light'), 'light');
});

test('the sizes are the site\'s 100%, 112.5% and 125%', () => {
  assert.equal(textScale('normal'), 1);
  assert.equal(textScale('large'), 1.125);
  assert.equal(textScale('xlarge'), 1.25);
});

test('the choices in the site\'s order and words', () => {
  assert.deepEqual(DISPLAY_TEXT.themes.map((t) => [t.key, t.label]), [['light', 'בהיר'], ['dark', 'כהה'], ['auto', 'לפי הטלפון']]);
  assert.deepEqual(DISPLAY_TEXT.sizes.map((t) => [t.key, t.label]), [['normal', 'רגיל'], ['large', 'גדול'], ['xlarge', 'גדול מאוד']]);
});
