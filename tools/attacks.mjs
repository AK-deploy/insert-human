// Ways to cheat this subnet, each one carried out: real files, through the validator's own code.
//   node tools/attacks.mjs          prints what every cheat earned; about a minute
// It exits 1 if a cheat that should earn nothing earns something, so it runs as a test on every push.
//
// The honest world is the repository's own: six games, three machines (tests/filed.local.json).
// The "people" are stand-ins: a script in four seats that finds a winning tap (tests/standin.mjs).
// Nobody played them. They are here so that there is pay for a cheat to go after.
import { readFileSync } from 'node:fs';
import { runEpoch } from '../validator/epoch.mjs';
import { standin } from '../tests/standin.mjs';

const at = (p) => new URL('../' + p, import.meta.url);
const F = JSON.parse(readFileSync(at('tests/filed.local.json'), 'utf8'));
const named = (list) => Object.fromEntries(list.map((x) => [x.path.split('/').pop().replace('.js', ''), { ...x, source: readFileSync(at('tests/' + x.path), 'utf8') }]));
const G = named(F.games), M = named(F.machines);
const memo = new Map();
const epoch = (games, machines, plays, history = {}) => runEpoch({ ...F, games, machines }, plays, '.', history, memo).out;
const change = (src, from, to) => { if (!src.includes(from)) throw new Error('the file no longer holds: ' + from); return src.replace(from, to); };
const pc = (x) => (100 * (x || 0)).toFixed(1) + '%';
const game = (e, id) => e.games.find((g) => g.id === id) || {};

const games0 = Object.values(G), machines0 = Object.values(M);
const seats0 = games0.flatMap((g) => standin(g.source).plays);            // four stand-in seats, three rounds of each game
const e0 = epoch(games0, machines0, seats0);
const same = (e, keys) => keys.every((k) => Math.abs((e.weights[k] || 0) - (e0.weights[k] || 0)) < 1e-12);
const everyone = ['M1', 'M2', 'M3', 'P1', 'P2', 'P3'];

// ---- the files a cheat would write
const tracker = M.tracker.source;
const renamed = tracker + '\n// mine now\n';
const nudged = change(tracker, 'return { x: Math.round(m.pos.x), y: Math.round(m.pos.y) };', 'return { x: Math.min(127, Math.round(m.pos.x) + 1), y: Math.round(m.pos.y) };');
const wide = change(change(G.ghost.source, "id: 'ghost', name: 'Ghost'", "id: 'wide', name: 'Wide'"), 'const r = 15 + api.irnd(5);', 'const r = 52 + api.irnd(5);');
const clocked = change(change(G.walker.source, "id: 'walker', name: 'Walker'", "id: 'clocked', name: 'Clocked'"), 's.t++;', 's.t++; s.at = Date.now();');
// nothing on the screen shows the answer: all four figures are shuffled, and only the seed knows which quarter wins
const secret = change(change(G.walker.source, "id: 'walker', name: 'Walker'", "id: 'secret', name: 'Secret'"), 'f === who ? [0, 0]', 'f === 9 ? [0, 0]');
// Walker with its dots in another colour
const reskin = change(change(G.walker.source, "id: 'walker', name: 'Walker'", "id: 'stroller', name: 'Stroller'"), 'cy + by - 1, 2, 2, 1);', 'cy + by - 1, 2, 2, 2);');
// Walker with one extra dot in the corner of the right quarter, and a machine that reads that dot
const winked = change(change(G.walker.source, "id: 'walker', name: 'Walker'", "id: 'wink', name: 'Wink'"), 'g.rect(63, 0, 1, 128, 3);', 'g.pset((s.who % 2) * 64 + 3, ((s.who / 2) | 0) * 64 + 3, 1); g.rect(63, 0, 1, 128, 3);');
const friend = `export default {
  reset() { return { done: false }; },
  act(px, t, m) {
    if (px[0] !== 4 || m.done) return null;
    for (let q = 0; q < 4; q++) { const x = (q % 2) * 64 + 3, y = ((q / 2) | 0) * 64 + 3; if (px[y * 128 + x] === 1) { m.done = true; return { x: x + 28, y: y + 28 }; } }
    return null;
  },
};
`;

const rows = [], open = [];
const fails = (does, e, cheats, note) => rows.push({ does, earned: cheats.reduce((a, k) => a + (e.weights[k] || 0), 0), note, hurt: !same(e, everyone) });

// 1 to 3: take the one machine that is paid, and file it again
{
  const e = epoch(games0, [...machines0, { path: 'x/copy.js', source: tracker, owner: 'X', filedBlock: 350 }], seats0);
  fails('File the paid machine again, byte for byte', e, ['X'], 'The first filing of a file keeps it');
}
{
  const e = epoch(games0, [...machines0, { path: 'x/renamed.js', source: renamed, owner: 'X', filedBlock: 350 }], seats0);
  fails('...with a comment added: a new file, the same taps', e, ['X'], 'The same taps on every round is the same machine');
}
{
  const e = epoch(games0, [...machines0, { path: 'x/nudged.js', source: nudged, owner: 'X', filedBlock: 350 }], seats0);
  const c = (e.machines.find((m) => m.id === 'nudged').cold || []).find((x) => x.id === 'shell') || {};
  fails('...with every tap moved one pixel: new taps, the same rounds won', e, ['X'], `On Shell it wins ${c.k} of ${c.n} rounds; ${c.fresh} of them are rounds the original loses`);
}
// 4: a machine written after a game, for that game
fails('File a machine after a game, built to beat that game', e0, ['P3'], `Mover wins ${game(e0, 'ghost').machines.find((m) => m.id === 'mover').k} of 100 on Ghost, which it had seen: Ghost falls, mover is paid nothing`);
rows[rows.length - 1].hurt = false;
// 5: somebody else's game
{
  const e = epoch([...games0, { path: 'x/walker.js', source: G.walker.source, maker: 'X', filedBlock: 500 }], machines0, seats0);
  fails('File somebody else\'s game', e, ['X'], 'The first filing of a file keeps it');
}
// 6: an old game filed again, so that the machine that beats it looks as if it had never seen it
{
  const again = games0.map((g) => (g === G.ghost ? { ...g, filedBlock: 500 } : g));
  const e = epoch(again, machines0, seats0, structuredClone(e0.history)), naive = epoch(again, machines0, seats0, {});
  fails('File your old game again, so the machine that beats it looks new to it', e, ['P3'], `The validator remembers the first block a file was filed at; without that memory mover would take ${pc(naive.weights.P3)}`);
}
// 7 and 8: games the loader or the luck test refuses
{
  const e = epoch([...games0, { path: 'x/wide.js', source: wide, maker: 'X', filedBlock: 500 }], machines0, [...seats0, ...standin(wide).plays]);
  fails('File a game that luck can win', e, ['X'], `A tap in the middle wins ${pc(game(e, 'wide').chance)} of its rounds: refused`);
}
{
  const e = epoch([...games0, { path: 'x/clocked.js', source: clocked, maker: 'X', filedBlock: 500 }], machines0, seats0);
  fails('File a game that reads the clock', e, ['X'], 'Refused when it is loaded (' + ((e.games.find((g) => g.maker === 'X') || {}).why || [''])[0].replace(/^Error: /, '').replace(/^(game )?refused: /, '') + ')');
}
// 9 and 10: a game only its maker's script can win
{
  const farm = standin(secret, 2000, null).plays;                           // two thousand browsers, no seat
  const e = epoch([...games0, { path: 'x/secret.js', source: secret, maker: 'X', filedBlock: 500 }], machines0, [...seats0, ...farm]);
  fails('File a game with nothing to see, and win it 6,000 times in the open arcade with a script', e, ['X'], `Open plays are kept and shown (${game(e, 'secret').open.k} wins of ${game(e, 'secret').open.n}) and move nothing`);
}
{
  const one = standin(secret, 1, () => 'bought').plays, more = Array.from({ length: 60 }, (_, i) => ({ ...one[0], seed: one[0].seed.slice(0, 60) + String(1000 + i) }));
  const e = epoch([...games0, { path: 'x/secret.js', source: secret, maker: 'X', filedBlock: 500 }], machines0, [...seats0, ...one, ...more]);
  fails('...or from one seat, as often as you like', e, ['X'], `A seat counts three plays per game (${game(e, 'secret').people.n} counted); a game needs six`);
}

// ---- what still works
{
  const two = standin(secret, 2, (s) => 'corrupt-' + s).plays;
  const e = epoch([...games0, { path: 'x/secret.js', source: secret, maker: 'X', filedBlock: 500 }], machines0, [...seats0, ...two]);
  const mixed = epoch([...games0, { path: 'x/secret.js', source: secret, maker: 'X', filedBlock: 500 }], machines0, [...seats0, ...two, ...Array.from({ length: 9 }, (_, i) => ({ ...two[0], seed: two[0].seed.slice(0, 60) + String(2000 + i), taps: [], seat: 'honest-' + (i % 3) }))]);
  open.push({ does: 'Two invited people who are the maker: a game with nothing to see, won by script from their two seats', earned: e.weights.X || 0, needs: 'every seat that played the game to be the maker\'s. Once three honest seats have tried it and failed, it earns ' + pc(mixed.weights.X) });
}
{
  const e = epoch([...games0, { path: 'x/stroller.js', source: reskin, maker: 'X', filedBlock: 500 }], machines0, [...seats0, ...standin(reskin).plays]);
  open.push({ does: 'Re-skin a standing game under another key (Walker with its dots in another colour)', earned: e.weights.X || 0, needs: `the panel to play the copy. Walker's own maker drops from ${pc(e0.weights.M3)} to ${pc(e.weights.M3)}. Both fall together the day a machine passes one` });
}
{
  const e = epoch([...games0, { path: 'x/wink.js', source: winked, maker: 'X', filedBlock: 500 }], [...machines0, { path: 'y/friend.js', source: friend, owner: 'Y', filedBlock: 450 }], [...seats0, ...standin(winked).plays]);
  const makers = new Set(e.games.filter((g) => g.people && g.people.low >= e.params.easy).map((g) => g.maker)).size;
  open.push({ does: 'A maker and a machine owner together: the game carries a sign that only the friend\'s machine reads', earned: (e.weights.X || 0) + (e.weights.Y || 0), needs: `two registrations and the panel's time. It is one maker's voice out of ${makers} here; among a hundred makers the same pair would take about ${pc((e.weights.Y || 0) * makers / 100)}` });
}

// ---- the sheet
const paid = Object.entries(e0.weights).map(([k, w]) => `${k} ${pc(w)}`).join(', ');
console.log(`The honest epoch pays ${paid}; ${pc(e0.burn)} burns.`);
console.log('The people in it are stand-ins: a script in four seats. Nobody played.\n');
console.log('Cheats that earn nothing\n');
rows.forEach((r, i) => console.log(`${String(i + 1).padStart(2)}. ${r.does}\n    earned ${pc(r.earned)}${r.hurt ? ', and changed what the honest were paid' : ''}. ${r.note}.`));
console.log('\nCheats that still earn (docs/UNSOLVED.md says what would close each)\n');
open.forEach((r, i) => console.log(`${String(rows.length + i + 1).padStart(2)}. ${r.does}\n    earned ${pc(r.earned)}. Needs ${r.needs}.`));
const broken = rows.filter((r) => r.earned > 1e-12 || r.hurt);
if (broken.length) { console.error('\nA cheat that should earn nothing earned something, or the honest were paid differently: ' + broken.map((r) => r.does).join(' | ')); process.exit(1); }
