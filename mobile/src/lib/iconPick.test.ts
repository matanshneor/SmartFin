/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answerIcon, askIcon } from './iconPick.ts';

test('the screen is opened, and its first answer is the one that counts', async () => {
  let opened = 0;
  const answer = askIcon(() => { opened++; });
  assert.equal(opened, 1);
  answerIcon({ icon: '💰' });
  answerIcon(null);
  assert.deepEqual(await answer, { icon: '💰' });
});

// The limit turns "the first question is never answered" into a failure, not a hang
test('a new question answers the one before with nothing', { timeout: 2000 }, async () => {
  const first = askIcon(() => {});
  const second = askIcon(() => {});
  assert.equal(await first, null);
  answerIcon('other');
  assert.equal(await second, 'other');
});
