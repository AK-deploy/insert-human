// The fenced room. Other people's games and machines run here and nowhere else.
// Started by room.mjs as its own process, with Node's permission model on (no files beyond
// the console, no child processes, no workers), an empty environment and a time limit.
// It reads one job on stdin and writes one answer on stdout.
import { machinePlay, replay } from '../console/console.mjs';
import { compile, probeGame, probeMachine } from '../console/load.mjs';

let text = '';
for await (const chunk of process.stdin) text += chunk;
const job = JSON.parse(text);
const out = { ok: true };
try {
  const game = compile(job.game);
  const pg = probeGame(game);
  if (!pg.ok) throw new Error('game refused: ' + pg.why.join('; '));
  out.meta = { id: game.meta.id, name: game.meta.name, say: game.meta.say, ticks: game.meta.ticks, born: String(game.meta.born || '').slice(0, 24) };
  if (job.machine) {                                   // one machine, many rounds
    const machine = compile(job.machine);
    const pm = probeMachine(machine);
    if (!pm.ok) throw new Error('machine refused: ' + pm.why.join('; '));
    let k = 0, h = 2166136261, passed = '';            // passed: one character per round, 1 = the machine won it
    const t0 = performance.now();
    for (const seed of job.seeds) {
      const r = machinePlay(game, seed, machine);
      if (r.pass) k++;
      passed += r.pass ? '1' : '0';
      for (const tp of r.taps) { h ^= tp[0] + 1; h = Math.imul(h, 16777619); h ^= tp[1] * 131 + tp[2]; h = Math.imul(h, 16777619); }
      h ^= r.ticks; h = Math.imul(h, 16777619);
    }
    out.k = k; out.n = job.seeds.length; out.passed = passed; out.sig = (h >>> 0).toString(16); out.ms = Math.round(performance.now() - t0);
  }
  if (job.plays) out.plays = job.plays.map((p) => { const r = replay(game, p.seed, p.taps); return { pass: r.pass, ticks: r.ticks }; });
} catch (e) { out.ok = false; out.why = String((e && e.message) || e).slice(0, 300); }
process.stdout.write(JSON.stringify(out));
