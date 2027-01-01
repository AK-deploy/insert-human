import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlay, sign } from '../functions/_lib.js';

const H = 'a'.repeat(64);
test('a well-formed play is accepted and its taps are kept as integers', () => {
  const r = cleanPlay({ game: H, seed: H, token: '1.x', session: 'abcdef0123456789', taps: [[10, 5, 127], ['20', '3', '4']] });
  assert.deepEqual(r.play.taps, [[10, 5, 127], [20, 3, 4]]);
});
test('malformed plays are refused with a reason', () => {
  const ok = { game: H, seed: H, token: '1.x', session: 'abcdef0123456789', taps: [] };
  for (const bad of [{ ...ok, game: 'x' }, { ...ok, seed: H.slice(1) }, { ...ok, session: 'Not Hex!' }, { ...ok, taps: 'no' }, { ...ok, taps: [[1, 2]] }, { ...ok, taps: [[1, 2, 128]] }, { ...ok, taps: [[-1, 2, 3]] }, { ...ok, taps: Array(61).fill([1, 1, 1]) }, null])
    assert.ok(cleanPlay(bad).why);
});
test('a signed round cannot be altered', async () => {
  const a = await sign('k', H + '|' + H + '|100'), b = await sign('k', H + '|' + H + '|101');
  assert.equal(a.length, 64); assert.notEqual(a, b);
});
