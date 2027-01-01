// Stand-in plays, for tests only: nobody played these.
//   node tests/standin.mjs <filed.json> <out plays.json> [seats=4]
// For each filed game it makes three rounds per seat and, knowing the seed, tries taps on a grid
// until one passes. The plays carry stand-in seats, as if the validator had invited the script.
// Run against the open arcade, without a seat, the same script moves nothing (docs/UNSOLVED.md, 1).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { open, replay } from '../console/console.mjs';
import { compile } from '../console/load.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');

// One game's stand-in plays. seat: a function from the seat number to the seat's name, or null for open plays.
export function standin(source, seats = 4, seat = (s) => 'standin-' + s) {
  const game = compile(source), hash = sha(source), plays = [];
  for (let s = 0; s < seats; s++) for (let r = 0; r < 3; r++) {
    const seed = sha(`standin|${hash}|${s}|${r}`);
    const ep = open(game, seed); let from = -1;
    while (!ep.done) { const px = ep.step(null); if (px[0] === 4) { from = ep.t; break; } }
    let taps = [];
    if (from >= 0) search: for (const step of [16, 8]) for (let y = step / 2; y < 128; y += step) for (let x = step / 2; x < 128; x += step) {
      const tap = [[from + 6, x, y]];
      if (replay(game, seed, tap).pass) { taps = tap; break search; }
    }
    plays.push({ game: hash, seed, taps, session: 'standin-' + s, seat: seat ? seat(s) : undefined, at: 1 });
  }
  return { name: game.meta.name, plays, passed: plays.filter((p) => p.taps.length).length };
}

if (process.argv[1] && process.argv[1].endsWith('standin.mjs')) {
  const [filedPath, outPath, seats = '4'] = process.argv.slice(2);
  const filed = JSON.parse(readFileSync(filedPath, 'utf8')), plays = [];
  for (const g of filed.games) {
    const source = g.source !== undefined ? g.source : readFileSync(resolve(dirname(resolve(filedPath)), g.path), 'utf8');
    const r = standin(source, Number(seats)); plays.push(...r.plays);
    console.error(`${r.name}: ${r.passed} of ${r.plays.length} stand-in rounds pass`);
  }
  writeFileSync(outPath, JSON.stringify(plays));
  console.log(plays.length, 'stand-in plays');
}
