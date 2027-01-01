// The two tricks the first-filing history closes, run through the real epoch code (fenced room and all).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runEpoch, sha } from '../validator/epoch.mjs';

const src = (p) => readFileSync(new URL('../pool/' + p, import.meta.url), 'utf8');
const H = '00000000000000000000000000000000000000000000000000000000000000aa';

test('an old game filed again keeps its first block, so a machine that had seen it is not paid for it', () => {
  const mirror = src('games/mirror.js'), oddball = src('machines/oddball.js');
  const history = {};
  const one = runEpoch({ epoch: 1, block: 400, blockHash: H, games: [{ source: mirror, maker: 'K1', filedBlock: 100 }], machines: [{ source: oddball, owner: 'P1', filedBlock: 200, path: 'oddball.js' }] }, [], '.', history);
  assert.equal(one.out.history[sha(mirror)].block, 100);
  // K1 files the very same file again at block 300, after the machine: the chain now shows only block 300
  const two = runEpoch({ epoch: 2, block: 800, blockHash: H, games: [{ source: mirror, maker: 'K1', filedBlock: 300 }], machines: [{ source: oddball, owner: 'P1', filedBlock: 200, path: 'oddball.js' }] }, [], '.', one.out.history);
  const g = two.out.games[0];
  assert.equal(g.filedBlock, 100);
  assert.equal(g.machines[0].cold, false);
});

test('the same file filed by a second hotkey is marked a copy of the first', () => {
  const mirror = src('games/mirror.js');
  const r = runEpoch({ epoch: 1, block: 400, blockHash: H, games: [{ source: mirror, maker: 'K1', filedBlock: 100 }, { source: mirror, maker: 'K2', filedBlock: 150 }], machines: [] }, [], '.', {});
  assert.deepEqual(r.out.games.map((g) => [g.maker, g.state]), [['K1', 'waiting for people'], ['K2', 'copy']]);
});
