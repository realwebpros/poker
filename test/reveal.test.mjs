import test from 'node:test';
import assert from 'node:assert/strict';
import { revealAfter } from '../src/reveal.js';
const min = (mode, status) => revealAfter({ settings: { mode }, status }) / 60000;
test('anything paused, or a tournament in play, stays sealed for a day; a quiet cash table 30 minutes', () => {
  for (const mode of ['tourney', 'mtt']) for (const status of ['running', 'paused']) assert.equal(min(mode, status), 1440);
  assert.equal(min('cash', 'paused'), 1440);
  assert.equal(min('cash', 'running'), 30);
  assert.equal(min('tourney', 'finished'), 30);
});
