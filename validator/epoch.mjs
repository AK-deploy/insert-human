// One epoch, start to finish, from a list of what is filed and what people played.
//   node validator/epoch.mjs <filed.json> <plays.json> <out.json>
// filed.json: { epoch, block, blockHash, tempo, games:[{source|path, maker, filedBlock, evalHash}], machines:[{source|path, owner, filedBlock}] }
// plays.json: [{ game (hash), seed, taps, session, seat, at }]     seat: the invited person's seat, or nothing for an open play
// Everything that decides a weight is in the output file, so anyone can run this again and compare.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { room } from './room.mjs';
import { score, PARAMS } from './score.mjs';

export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const roundSeed = (evalHash, gameHash, k) => sha(`${evalHash}|${gameHash}|${k}`);

// history: { [sha256]: { block, by } } = the first block each exact file was filed, and by which hotkey.
// The chain keeps only a hotkey's latest filing, so the validator carries this from epoch to epoch
// (it is published with every epoch file). It closes two tricks: filing somebody else's file, and
// filing an old game again so that machines which had seen it look as if they had not.
// memo: an optional Map. A run in the room depends only on the job it is given, so a caller that scores
// many nearly equal epochs (tools/attacks.mjs) can keep the answers and not play the same rounds twice.
export function runEpoch(filed, plays, base = '.', history = {}, memo = null) {
  // The memory belongs to one subnet. Handed another subnet's (or a run with no subnet's), it is not used:
  // a block number from somewhere else would make every real filing look like a copy of an older one.
  const subnet = filed.netuid ?? null;
  if (Object.keys(history).length && (history['@subnet'] ?? null) !== subnet) for (const k of Object.keys(history)) delete history[k];
  history['@subnet'] = subnet;
  const read = (x) => (x.source !== undefined ? x.source : readFileSync(resolve(base, x.path), 'utf8'));
  const inRoom = (job) => { if (!memo) return room(job); const key = sha(JSON.stringify(job)); if (!memo.has(key)) memo.set(key, room(job)); return memo.get(key); };
  // Two reference machines set the bar of luck for every game: one taps anywhere, one taps the middle.
  const blindSrc = readFileSync(new URL('../pool/machines/blind.js', import.meta.url), 'utf8');
  const centreSrc = readFileSync(new URL('../pool/machines/centre.js', import.meta.url), 'utf8');
  const tempo = filed.tempo || 360;
  const firstFiling = (x, who) => {
    const source = read(x), hash = sha(source), seen = history[hash];
    if (!seen || x.filedBlock < seen.block) history[hash] = { block: x.filedBlock, by: who };
    const h = history[hash];
    return { ...x, source, hash, filedBlock: h.block, copyOf: h.by !== who ? h.by : undefined };
  };
  const order = (a, b) => a.filedBlock - b.filedBlock;
  const games = [...filed.games].sort(order).map((g) => firstFiling(g, g.maker));
  const machines = [...filed.machines].sort(order).map((m) => firstFiling(m, m.owner));
  const input = { epoch: filed.epoch, games: [], machines: [], blind: {}, results: {}, plays: [] };
  const log = [];

  for (const g of games) {
    // Luck is measured on four times the rounds: on 100 rounds a fair four-answer game would
    // cross the refuse line by chance about once in 33 epochs; on 400, about once in 30,000.
    const seeds = Array.from({ length: PARAMS.K * 4 }, (_, k) => roundSeed(g.evalHash || filed.blockHash, g.hash, k));
    const mine = plays.filter((p) => p.game === g.hash);
    const first = inRoom({ game: g.source, machine: blindSrc, seeds, plays: mine.map((p) => ({ seed: p.seed, taps: p.taps })) });
    const row = { hash: g.hash, maker: g.maker, filedBlock: g.filedBlock, filedEpoch: Math.floor(g.filedBlock / tempo), path: g.path, ok: first.ok, why: first.ok ? undefined : [first.why], copyOf: g.copyOf };
    if (first.ok) {
      Object.assign(row, first.meta);
      const mid = inRoom({ game: g.source, machine: centreSrc, seeds });
      input.blind[g.hash] = { k: Math.max(first.k, mid.ok ? mid.k : 0), n: first.n };
      mine.forEach((p, i) => input.plays.push({ game: g.hash, seed: p.seed, session: p.session, seat: p.seat || undefined, at: p.at, pass: first.plays[i].pass, ticks: first.plays[i].ticks }));
      input.results[g.hash] = {};
    }
    input.games.push(row);
    log.push(`game ${row.id || g.path}: ${first.ok ? 'ok, blind ' + first.k + '/' + first.n + ', ' + mine.length + ' plays' : 'refused: ' + first.why}`);
  }
  for (const m of machines) {
    const row = { hash: m.hash, id: (m.path || m.url || '').split('/').pop().replace(/\.js$/, '') || m.hash.slice(0, 8), owner: m.owner, filedBlock: m.filedBlock, path: m.path, ok: true, copyOf: m.copyOf };
    for (const g of games) {
      if (!input.results[g.hash]) continue;
      const seeds = Array.from({ length: PARAMS.K }, (_, k) => roundSeed(g.evalHash || filed.blockHash, g.hash, k));
      const r = inRoom({ game: g.source, machine: m.source, seeds });
      if (!r.ok) { row.ok = false; row.why = [r.why]; break; }
      input.results[g.hash][m.hash] = { k: r.k, n: r.n, passed: r.passed, sig: r.sig };
    }
    input.machines.push(row);
    log.push(`machine ${row.id}: ${row.ok ? 'ok' : 'refused: ' + row.why}`);
  }
  const out = score(input);
  out.block = filed.block; out.blockHash = filed.blockHash; out.netuid = filed.netuid ?? null;
  out.filed = { games: games.map((g) => ({ hash: g.hash, path: g.path, url: g.url, maker: g.maker, filedBlock: g.filedBlock, evalHash: g.evalHash || filed.blockHash })), machines: machines.map((m) => ({ hash: m.hash, path: m.path, url: m.url, owner: m.owner, filedBlock: m.filedBlock })) };
  out.input = input;                       // the replayed plays and raw results: enough to run score() again
  out.playsHash = sha(JSON.stringify(plays));
  out.tempo = tempo;
  out.rawPlays = plays;                    // every play as it was sent: anyone can replay them
  out.history = history;
  const sources = {}; for (const x of [...games, ...machines]) sources[x.hash] = x.source;
  sources[sha(blindSrc)] = blindSrc; sources[sha(centreSrc)] = centreSrc;
  return { out, log, sources };
}

if (process.argv[1] && process.argv[1].endsWith('epoch.mjs')) {
  const [filedPath, playsPath, outPath, poolDir, historyPath] = process.argv.slice(2);
  const filed = JSON.parse(readFileSync(filedPath, 'utf8')), plays = JSON.parse(readFileSync(playsPath, 'utf8'));
  const history = historyPath && existsSync(historyPath) ? JSON.parse(readFileSync(historyPath, 'utf8')) : {};
  const { out, log, sources } = runEpoch(filed, plays, dirname(resolve(filedPath)), history);
  if (historyPath) writeFileSync(historyPath, JSON.stringify(out.history, null, 1));
  for (const l of log) console.error(l);
  writeFileSync(outPath, JSON.stringify(out));
  if (poolDir) { mkdirSync(poolDir, { recursive: true }); for (const [h, src] of Object.entries(sources)) writeFileSync(resolve(poolDir, h + '.js'), src); }
  console.error(`epoch ${out.epoch}: people ${out.line.people}, machine ${out.line.machine}, burn ${out.burn.toFixed(3)}`);
  console.log(JSON.stringify(out.weights));
}
