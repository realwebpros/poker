import test from 'node:test';
import assert from 'node:assert/strict';
import { isListed } from '../src/listed.js';
const now = Date.now(), days = (n) => now - n * 86400000;
test('an empty always-open tournament stays on the list for days', () => {
  assert.ok(isListed({ house: 'hu', status: 'waiting', players: 0, at: days(5) }, now));
  assert.ok(!isListed({ house: 'hu', status: 'waiting', players: 1, at: days(1) }, now)); // that player is long gone
  assert.ok(isListed({ house: 'hu', status: 'waiting', players: 1, at: now - 60000 }, now));
});
test('other quiet games drop off after 6 hours, sponsored ones wait for their start', () => {
  assert.ok(!isListed({ status: 'running', players: 3, at: days(1) }, now));
  assert.ok(isListed({ status: 'running', players: 3, at: now - 3600000 }, now));
  assert.ok(isListed({ sponsor: { startAt: now + 86400000 }, status: 'waiting', players: 0, at: days(3) }, now));
  assert.ok(!isListed({ sponsor: { startAt: days(1) }, status: 'waiting', players: 0, at: days(3) }, now));
});
