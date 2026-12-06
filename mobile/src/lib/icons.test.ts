/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ICON_GROUPS, iconForName, suggestIcon, typedIcon } from './icons.ts';

test('a name suggests the icon of the first expression found in it, as the site does', () => {
  assert.equal(suggestIcon('דלק לרכב'), '⛽'); // "דלק" comes before "רכב" in the list
  assert.equal(suggestIcon('  טיול ליוון '), '✈️');
  assert.equal(suggestIcon('תרומות'), '❤️'); // a stem, not a whole word
  assert.equal(suggestIcon('משהו אחר'), null);
  assert.equal(suggestIcon('   '), null);
});

test('a suggestion replaces an empty field, a placeholder or an earlier suggestion', () => {
  assert.deepEqual(iconForName({ value: '', by: null }, 'שיפוץ'), { value: '🔨', by: 'auto' });
  assert.deepEqual(iconForName({ value: '🎯', by: null }, 'שיפוץ'), { value: '🔨', by: 'auto' });
  assert.deepEqual(iconForName({ value: '✈️', by: 'auto' }, 'שיפוץ'), { value: '🔨', by: 'auto' });
});

test('an icon picked by hand, or one the form opened with, is never replaced', () => {
  const hand = { value: '🐾', by: 'hand' as const };
  assert.equal(iconForName(hand, 'שיפוץ'), hand);
  const box = { value: '📦', by: 'hand' as const }; // in the grid, and also a placeholder
  assert.equal(iconForName(box, 'שיפוץ'), box);
  const held = { value: '🐾', by: null };
  assert.equal(iconForName(held, 'שיפוץ'), held);
});

test('a name that suggests nothing leaves the icon as it was', () => {
  const auto = { value: '✈️', by: 'auto' as const };
  assert.equal(iconForName(auto, 'משהו'), auto);
});

test('a typed icon is trimmed and cut to 16 characters, never half an emoji', () => {
  assert.equal(typedIcon(' 🐾 '), '🐾');
  const many = '🐾'.repeat(20);
  assert.equal(typedIcon(many), '🐾'.repeat(16));
  assert.equal(Array.from(typedIcon(many)).length, 16);
});

test('the grid holds ten topics of eight icons, none twice', () => {
  assert.equal(ICON_GROUPS.length, 10);
  const all = ICON_GROUPS.flatMap(([, icons]) => icons);
  assert.ok(ICON_GROUPS.every(([, icons]) => icons.length === 8));
  assert.equal(new Set(all).size, all.length);
});
