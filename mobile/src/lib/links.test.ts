import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkTarget } from './links.ts';

test('the addresses the server sends lead to the screens they name', () => {
  // Each of these is built in `backend/app.py` with `url_for`
  assert.deepEqual(linkTarget('/'), { to: 'home' });
  assert.deepEqual(linkTarget('/month'), { to: 'month' });
  assert.deepEqual(linkTarget('/months'), { to: 'months' });
  // From a category on the month screen: the comparison opens on that category
  assert.deepEqual(linkTarget('/months?cat=3e394384-aa11-4c0e-9d5f-0a1b2c3d4e5f#cat-trend'),
    { to: 'months', category: '3e394384-aa11-4c0e-9d5f-0a1b2c3d4e5f' });
  assert.deepEqual(linkTarget('/months?cat=a%20b'), { to: 'months' }, 'a category that is not an id is no category');
  assert.deepEqual(linkTarget('/months?cat='), { to: 'months' });
  assert.deepEqual(linkTarget('/projects'), { to: 'projects' });
  assert.deepEqual(linkTarget('/projects/new'), { to: 'project-new' });
  assert.deepEqual(linkTarget('/projects/0f8fad5b-d9cb-469f-a165-70867728950e'), {
    to: 'project', id: '0f8fad5b-d9cb-469f-a165-70867728950e',
  });
  assert.deepEqual(linkTarget('/projects/p1/edit'), { to: 'project-edit', id: 'p1' });
  assert.deepEqual(linkTarget('/settings'), { to: 'settings' });
  assert.deepEqual(linkTarget('/import'), { to: 'import' });
  assert.deepEqual(linkTarget('/onboarding'), { to: 'onboarding' });
  assert.deepEqual(linkTarget('/login'), { to: 'login' });
  assert.deepEqual(linkTarget('/receipts/t1'), { to: 'receipt', txId: 't1' });
});

test('a month address carries its month, its part and its budgets', () => {
  assert.deepEqual(linkTarget('/month?year=2026&month=11'), { to: 'month', year: 2026, month: 11 });
  assert.deepEqual(linkTarget('/month#expense-breakdown'), { to: 'month', section: 'expense-breakdown' });
  assert.deepEqual(linkTarget('/month?year=2025&month=3#budgets'), { to: 'month', year: 2025, month: 3, section: 'budgets' });
  assert.deepEqual(linkTarget('/month?budgets=1&cat=c7'), { to: 'month', budgets: true, category: 'c7' });
  assert.deepEqual(linkTarget('/month?budgets=1'), { to: 'month', budgets: true });
  // Without `budgets=1` a category alone opens nothing
  assert.deepEqual(linkTarget('/month?cat=c7'), { to: 'month' });
});

test('half a month, or a month that does not exist, is the current month', () => {
  assert.deepEqual(linkTarget('/month?year=2026'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?month=11'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?year=2026&month=13'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?year=2026&month=0'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?year=1969&month=5'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?year=2026&month=1e1'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?year=2026&month=-3'), { to: 'month' });
});

test('"what is due this week" opens the recurring transaction itself', () => {
  assert.deepEqual(linkTarget('/settings?series=tpl-9'), { to: 'series', id: 'tpl-9' });
  // An id that is not an id: the settings screen, and nothing is opened
  assert.deepEqual(linkTarget('/settings?series=a%2Fb'), { to: 'settings' });
  assert.deepEqual(linkTarget('/settings#family'), { to: 'settings', section: 'family' });
});

test('a bare #part belongs to the screen it was found on', () => {
  assert.deepEqual(linkTarget('#income-breakdown', 'month'), { to: 'month', section: 'income-breakdown' });
  assert.deepEqual(linkTarget('#family', 'settings'), { to: 'settings', section: 'family' });
  assert.equal(linkTarget('#income-breakdown'), null);
  assert.equal(linkTarget('#income-breakdown', 'home'), null);
  assert.equal(linkTarget('#', 'month'), null);
});

test('an address that is not one of the site\'s pages leads nowhere', () => {
  for (const href of [
    '', null, undefined, 'month', 'https://smartfin.up.railway.app/month', '//evil.example/month',
    // Two slashes name another site, whatever comes after them
    '//month', '//projects/p1', '//settings?series=tpl-9',
    '/\\evil.example', 'javascript:alert(1)', '/logout', '/api/account', '/month/extra', '/months/2026',
    '/projects/p1/delete', '/projects/p1/edit/more', '/projects/a b', '/receipts', '/receipts/t1/raw',
    '/settings/more', '/month#a b', '/month#<x>', '/unknown',
  ]) {
    assert.equal(linkTarget(href as string), null, String(href));
  }
});

test('a broken query does not break the address', () => {
  assert.deepEqual(linkTarget('/month?year=%E0%A4%A&month=11'), { to: 'month' });
  assert.deepEqual(linkTarget('/month?&&year=2026&month=2&year=1999'), { to: 'month', year: 2026, month: 2 });
  assert.deepEqual(linkTarget('/settings?series='), { to: 'settings' });
  assert.deepEqual(linkTarget('/month?'), { to: 'month' });
});
