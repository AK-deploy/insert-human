// Score a published epoch again, from nothing but the epoch file and the filed files.
//   node tools/recheck.mjs epoch.json [folder or url that holds the filed files, named <sha256>.js]
// It fetches every game and machine, checks each against its sha256, reruns every machine on the
// same rounds, replays every human play, and compares the weights with the ones in the file.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { runEpoch, sha } from '../validator/epoch.mjs';

const [file, where = 'https://insert-human.pages.dev/pool/'] = process.argv.slice(2);
if (!file) { console.error('use: node tools/recheck.mjs epoch.json [pool folder or url]'); process.exit(2); }
const e = JSON.parse(readFileSync(file, 'utf8'));
async function get(hash) {
  if (!/^https?:/.test(where)) { const src = readFileSync(resolve(where, hash + '.js'), 'utf8'); if (sha(src) === hash) return src; throw new Error('the file for ' + hash.slice(0, 12) + ' does not match its sha256'); }
  // the site keeps the files of its own build under /pool/, and every file a validator published under /api/file/
  for (const url of [where + hash + '.js', new URL('/api/file/' + hash, where).href]) {
    const r = await fetch(url).catch(() => null); if (!r || !r.ok) continue;
    const src = await r.text(); if (sha(src) === hash) return src;
  }
  throw new Error('no file with sha256 ' + hash.slice(0, 12) + ' at ' + where);
}
const filed = { epoch: e.epoch, block: e.block, blockHash: e.blockHash, tempo: e.tempo, netuid: e.netuid, games: [], machines: [] };
// the blocks on chain may be later than a file's first filing; the published history says which came first
const raw = (x) => ({ url: x.url, path: x.path, filedBlock: x.filedBlock });
for (const g of e.filed.games) filed.games.push({ ...raw(g), source: await get(g.hash), maker: g.maker, evalHash: g.evalHash });
for (const m of e.filed.machines) filed.machines.push({ ...raw(m), source: await get(m.hash), owner: m.owner });
const { out } = runEpoch(filed, e.rawPlays || [], '.', JSON.parse(JSON.stringify(e.history || {})));
const keys = new Set([...Object.keys(e.weights), ...Object.keys(out.weights)]);
let worst = Math.abs(out.burn - e.burn);
for (const k of keys) worst = Math.max(worst, Math.abs((out.weights[k] || 0) - (e.weights[k] || 0)));
console.log(`epoch ${e.epoch}: ${e.filed.games.length} games, ${e.filed.machines.length} machines, ${(e.rawPlays || []).length} plays replayed`);
console.log(worst < 1e-12 ? 'same weights' : 'DIFFERENT weights, largest difference ' + worst);
process.exit(worst < 1e-12 ? 0 : 1);
