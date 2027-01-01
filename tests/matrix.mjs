// Every machine against every game, in process (our own files, loaded through the same loader as anyone's).
import { readFileSync, readdirSync } from 'node:fs';
import { machinePlay } from '../console/console.mjs';
import { compile, probeGame, probeMachine, vet } from '../console/load.mjs';
const dir = new URL('../pool/', import.meta.url);
const games = {}, machines = {};
for (const f of readdirSync(new URL('games/', dir))) { const src = readFileSync(new URL('games/' + f, dir), 'utf8'); const g = compile(src); const p = probeGame(g); if (!p.ok) throw new Error(f + ': ' + p.why.join('; ')); games[g.meta.id] = g; }
for (const f of readdirSync(new URL('machines/', dir))) { const src = readFileSync(new URL('machines/' + f, dir), 'utf8'); const m = compile(src); const p = probeMachine(m); if (!p.ok) throw new Error(f + ': ' + p.why.join('; ')); machines[f.replace('.js', '')] = m; }
const N = Number(process.argv[2] || 200);
console.log('passes of', N, '\t' + Object.keys(machines).join('\t'));
for (const [gid, g] of Object.entries(games)) {
  const row = [];
  for (const m of Object.values(machines)) { let k = 0; const t0 = performance.now(); for (let s = 0; s < N; s++) if (machinePlay(g, 5000 + s, m).pass) k++; row.push(k + ' (' + ((performance.now() - t0) / N).toFixed(1) + 'ms)'); }
  console.log(gid.padEnd(8), '\t' + row.join('\t'));
}
