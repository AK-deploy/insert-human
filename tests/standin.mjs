// Stand-in plays, for tests only: nobody played these.
//   node tests/standin.mjs <filed.json> <out plays.json> [sessions=4]
// For each filed game it makes three rounds per session and, knowing the seed, tries taps on a
// grid until one passes. That is also the cheapest attack on the human side of this subnet
// (docs/UNSOLVED.md, 1): the arcade cannot tell this script from a person.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { open, replay } from '../console/console.mjs';
import { compile } from '../console/load.mjs';

const [filedPath, outPath, sessions = '4'] = process.argv.slice(2);
const filed = JSON.parse(readFileSync(filedPath, 'utf8'));
const sha = (s) => createHash('sha256').update(s).digest('hex');
const plays = [];
for (const g of filed.games) {
  const source = g.source !== undefined ? g.source : readFileSync(resolve(dirname(resolve(filedPath)), g.path), 'utf8');
  const game = compile(source), hash = sha(source);
  let passed = 0;
  for (let s = 0; s < Number(sessions); s++) for (let r = 0; r < 3; r++) {
    const seed = sha(`standin|${hash}|${s}|${r}`);
    const ep = open(game, seed); let from = -1;
    while (!ep.done) { const px = ep.step(null); if (px[0] === 4) { from = ep.t; break; } }
    let taps = [];
    if (from >= 0) search: for (const step of [16, 8]) for (let y = step / 2; y < 128; y += step) for (let x = step / 2; x < 128; x += step) {
      const tap = [[from + 6, x, y]];
      if (replay(game, seed, tap).pass) { taps = tap; passed++; break search; }
    }
    plays.push({ game: hash, seed, taps, session: 'standin-' + s, at: 1 });
  }
  console.error(`${game.meta.name}: ${passed} of ${Number(sessions) * 3} stand-in rounds pass`);
}
writeFileSync(outPath, JSON.stringify(plays));
console.log(plays.length, 'stand-in plays');
