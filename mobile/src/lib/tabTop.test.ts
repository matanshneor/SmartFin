/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { onTabTop, tabTop } from './tabTop.ts';

test('only the touched tab hears, and only while it listens', () => {
  const heard: string[] = [];
  const stopHome = onTabTop('index', () => heard.push('home'));
  onTabTop('month', () => heard.push('month'));

  tabTop('index');
  assert.deepEqual(heard, ['home']);

  stopHome();
  tabTop('index');
  tabTop('nowhere');
  assert.deepEqual(heard, ['home']);

  tabTop('month');
  assert.deepEqual(heard, ['home', 'month']);
});

test('two listeners of one tab both hear', () => {
  const heard: string[] = [];
  const stopFirst = onTabTop('projects', () => heard.push('first'));
  const stopSecond = onTabTop('projects', () => heard.push('second'));

  tabTop('projects');
  assert.deepEqual(heard, ['first', 'second']);

  stopFirst();
  tabTop('projects');
  assert.deepEqual(heard, ['first', 'second', 'second']);
  stopSecond();
});
