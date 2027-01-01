// One epoch, start to finish, from a list of what is filed and what people played.
//   node validator/epoch.mjs <filed.json> <plays.json> <out.json>
// filed.json: { epoch, block, blockHash, tempo, games:[{source|path, maker, filedBlock, evalHash}], machines:[{source|path, owner, filedBlock}] }
// plays.json: [{ game (hash), seed, taps, session, at }]
// Everything that decides a weight is in the output file, so anyone can run this again and compare.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { room } from './room.mjs';
import { score, PARAMS } from './score.mjs';

export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const roundSeed = (evalHash, gameHash, k) => sha(`${evalHash}|${gameHash}|${k}`);

export function runEpoch(filed, plays, base = '.') {
  const read = (x) => (x.source !== undefined ? x.source : readFileSync(resolve(base, x.path), 'utf8'));
  const blindSrc = readFileSync(new URL('../pool/machines/blind.js', import.meta.url), 'utf8');
  const tempo = filed.tempo || 360;
  const games = filed.games.map((g) => { const source = read(g); return { ...g, source, hash: sha(source) }; });
  const machines = filed.machines.map((m) => { const source = read(m); return { ...m, source, hash: sha(source) }; });
  const input = { epoch: filed.epoch, games: [], machines: [], blind: {}, results: {}, plays: [] };
  const log = [];

  for (const g of games) {
    const seeds = Array.from({ length: PARAMS.K }, (_, k) => roundSeed(g.evalHash || filed.blockHash, g.hash, k));
    const mine = plays.filter((p) => p.game === g.hash);
    const first = room({ game: g.source, machine: blindSrc, seeds, plays: mine.map((p) => ({ seed: p.seed, taps: p.taps })) });
    const row = { hash: g.hash, maker: g.maker, filedBlock: g.filedBlock, filedEpoch: g.filedEpoch ?? Math.floor(g.filedBlock / tempo), path: g.path, ok: first.ok, why: first.ok ? undefined : [first.why] };
    if (first.ok) {
      Object.assign(row, first.meta);
      input.blind[g.hash] = { k: first.k, n: first.n };
      mine.forEach((p, i) => input.plays.push({ game: g.hash, seed: p.seed, session: p.session, at: p.at, pass: first.plays[i].pass, ticks: first.plays[i].ticks }));
      input.results[g.hash] = {};
    }
    input.games.push(row);
    log.push(`game ${row.id || g.path}: ${first.ok ? 'ok, blind ' + first.k + '/' + first.n + ', ' + mine.length + ' plays' : 'refused: ' + first.why}`);
  }
  for (const m of machines) {
    const row = { hash: m.hash, id: (m.path || '').split('/').pop().replace(/\.js$/, '') || m.hash.slice(0, 8), owner: m.owner, filedBlock: m.filedBlock, path: m.path, ok: true };
    for (const g of games) {
      if (!input.results[g.hash]) continue;
      const seeds = Array.from({ length: PARAMS.K }, (_, k) => roundSeed(g.evalHash || filed.blockHash, g.hash, k));
      const r = room({ game: g.source, machine: m.source, seeds });
      if (!r.ok) { row.ok = false; row.why = [r.why]; break; }
      input.results[g.hash][m.hash] = { k: r.k, n: r.n, sig: r.sig };
    }
    input.machines.push(row);
    log.push(`machine ${row.id}: ${row.ok ? 'ok' : 'refused: ' + row.why}`);
  }
  const out = score(input);
  out.block = filed.block; out.blockHash = filed.blockHash; out.netuid = filed.netuid ?? null;
  out.filed = { games: games.map((g) => ({ hash: g.hash, path: g.path, url: g.url, maker: g.maker, filedBlock: g.filedBlock, evalHash: g.evalHash || filed.blockHash })), machines: machines.map((m) => ({ hash: m.hash, path: m.path, url: m.url, owner: m.owner, filedBlock: m.filedBlock })) };
  out.input = input;                       // the replayed plays and raw results: enough to run score() again
  out.playsHash = sha(JSON.stringify(plays));
  return { out, log };
}

if (process.argv[1] && process.argv[1].endsWith('epoch.mjs')) {
  const [filedPath, playsPath, outPath] = process.argv.slice(2);
  const filed = JSON.parse(readFileSync(filedPath, 'utf8')), plays = JSON.parse(readFileSync(playsPath, 'utf8'));
  const { out, log } = runEpoch(filed, plays, dirname(resolve(filedPath)));
  for (const l of log) console.error(l);
  writeFileSync(outPath, JSON.stringify(out));
  console.error(`epoch ${out.epoch}: people ${out.line.people}, machine ${out.line.machine}, burn ${out.burn.toFixed(3)}`);
  console.log(JSON.stringify(out.weights));
}
