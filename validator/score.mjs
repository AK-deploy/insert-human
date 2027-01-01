// The score. A pure function: the same inputs give the same weights, on any machine,
// so anyone can recompute an epoch and check a validator.
//
// In one line: a game is paid for the gap it holds between people and the best machine;
// a machine is paid for passing games that did not exist when it was filed, and on each of
// those only for the rounds no earlier machine passes; what nobody earned burns.

export const PARAMS = Object.freeze({
  K: 100,             // rounds each machine plays of each game
  z: 1.645,           // one-sided 95% bounds: people are counted low, machines high
  minPlays: 6,        // a game needs this many counted human plays before it can earn
  perPlayer: 3,       // one seat counts at most this many plays per game: its first ones, before practice
  freshEpochs: 400,   // a game can earn for this many epochs after it is filed (testnet: about 20 days)
  easy: 0.6,          // "people can do this": the low bound of the human pass rate is at least this
  chanceMax: 0.34,    // a game that luck (a tap anywhere, or a tap in the middle) passes more often than this is refused
  topGames: 3,        // a maker is paid for their best three games, not for how many they file
  makerPot: 0.5,      // half of the emission is for games,
  machinePot: 0.5,    // half for machines; each pot pays out only what was earned
});

export function wilson(k, n, z, upper) {
  if (!n) return upper ? 1 : 0;
  const p = k / n, z2 = z * z, d = 1 + z2 / n, c = p + z2 / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  const v = (upper ? c + m : c - m) / d;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Bits of evidence that a player is a person, from one play of a game that people pass
// at rate p and the best machine passes at rate q (Kullback-Leibler divergence, base 2).
export function bits(p, q) {
  const e = 1e-6; p = Math.min(1 - e, Math.max(e, p)); q = Math.min(1 - e, Math.max(e, q));
  return p * Math.log2(p / q) + (1 - p) * Math.log2((1 - p) / (1 - q));
}

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// input:
//   epoch                                    number of this epoch
//   games     [{ hash, id, name, say, born, maker, filedBlock, filedEpoch, ok, why, copyOf }]
//   machines  [{ hash, id, owner, filedBlock, ok, why, copyOf }]
//             filedBlock is the FIRST block this exact file was ever filed by anyone (see history in epoch.mjs):
//             filing a file again, or filing somebody else's file, changes nothing and earns nothing.
//   blind     { [gameHash]: { k, n } }                       the blind reference machine
//   results   { [gameHash]: { [machineHash]: { k, n, passed, sig } } }
//             passed = one character per round, '1' where the machine won it (every machine plays the same rounds);
//             sig = fingerprint of every tap it made
//   plays     [{ game, seed, session, seat, pass, ticks }]   human plays, already replayed.
//             seat = the seat of a person this validator invited and answers for. Only those move weights.
export function score(input, P = PARAMS) {
  const HZ = 30;
  // ---- machines: a copy that behaves identically is the same machine; the earliest filing keeps it
  const machines = input.machines.filter((m) => m.ok).map((m) => ({ ...m }));   // a file filed first by someone else arrives with copyOf set
  const sigOf = (m) => input.games.map((g) => ((input.results[g.hash] || {})[m.hash] || {}).sig || '-').join('|');
  const firstBySig = new Map();
  for (const m of [...machines].sort((a, b) => a.filedBlock - b.filedBlock || (a.hash < b.hash ? -1 : 1))) {
    const s = sigOf(m);
    if (m.copyOf) continue;
    if (firstBySig.has(s)) m.copyOf = firstBySig.get(s); else firstBySig.set(s, m.hash);
  }
  const live = machines.filter((m) => !m.copyOf);

  // ---- people: only plays from seats count, a few per seat. A seat is one person the validator invited
  // and answers for. Plays from the open arcade are counted beside them and move nothing: a play proves
  // a win, not a person, and an open door would be farmed by the makers it pays.
  const byGame = new Map(), openByGame = new Map();
  const seenSeed = new Set(), perPlayer = new Map();
  for (const p of [...input.plays].sort((a, b) => (a.at || 0) - (b.at || 0))) {
    const key = p.game + ':' + p.seed; if (seenSeed.has(key)) continue; seenSeed.add(key);
    const who = p.game + (p.seat ? ':seat:' + p.seat : ':open:' + p.session), c = perPlayer.get(who) || 0;
    if (c >= P.perPlayer) continue; perPlayer.set(who, c + 1);
    const into = p.seat ? byGame : openByGame;
    if (!into.has(p.game)) into.set(p.game, []); into.get(p.game).push(p);
  }

  // ---- games
  const games = input.games.map((g) => {
    const out = { hash: g.hash, id: g.id, name: g.name, say: g.say, born: g.born, maker: g.maker, filedBlock: g.filedBlock, filedEpoch: g.filedEpoch };
    if (!g.ok) return { ...out, state: 'refused', why: g.why, credit: 0, bits: 0 };
    if (g.copyOf) return { ...out, state: 'copy', copyOf: g.copyOf, credit: 0, bits: 0 };   // the same file, filed first by someone else
    const bl = input.blind[g.hash] || { k: 0, n: 0 };
    out.chance = bl.n ? bl.k / bl.n : 0;
    const plays = byGame.get(g.hash) || [], n = plays.length, k = plays.filter((p) => p.pass).length;
    out.people = { n, k, low: n >= P.minPlays ? wilson(k, n, P.z, false) : 0, seconds: median(plays.filter((p) => p.pass).map((p) => p.ticks)) / HZ, seats: new Set(plays.map((p) => p.seat)).size };
    const open = openByGame.get(g.hash) || []; out.open = { n: open.length, k: open.filter((p) => p.pass).length };   // shown, never paid on
    out.machines = live.map((m) => { const r = (input.results[g.hash] || {})[m.hash] || { k: 0, n: 0 }; return { hash: m.hash, id: m.id, k: r.k, n: r.n, cold: m.filedBlock < g.filedBlock }; });
    let best = null; for (const r of out.machines) if (r.n && (!best || r.k / r.n > best.k / best.n)) best = r;
    out.best = best;
    const qMachine = best ? wilson(best.k, best.n, P.z, true) : 0, qChance = wilson(bl.k, bl.n, P.z, true);
    out.q = Math.max(qMachine, qChance);
    out.gap = Math.max(0, out.people.low - out.q);
    out.bits = out.gap > 0 ? bits(out.people.low, out.q) : 0;
    out.fresh = input.epoch - g.filedEpoch <= P.freshEpochs;
    // People must be able to do it (and we must be sure of that) before a game can stand.
    out.state = out.chance > P.chanceMax ? 'refused' : !out.fresh ? 'retired' : n < P.minPlays ? 'waiting for people'
      : k / n < P.easy ? 'too hard for people' : out.people.low < P.easy ? 'waiting for people'
      : out.gap > 0 ? 'standing' : 'fallen';
    if (out.chance > P.chanceMax) out.why = ['luck passes too often'];
    out.credit = out.state === 'standing' ? out.bits / Math.max(1, out.people.seconds) : 0;   // bits per second of a person's time
    return out;
  });

  // ---- makers: paid for their best few games
  const makers = new Map();
  for (const g of games) if (g.credit > 0) { if (!makers.has(g.maker)) makers.set(g.maker, []); makers.get(g.maker).push(g.credit); }
  const makerCredit = new Map([...makers].map(([h, c]) => [h, c.sort((a, b) => b - a).slice(0, P.topGames).reduce((a, b) => a + b, 0)]));
  const makerTotal = [...makerCredit.values()].reduce((a, b) => a + b, 0);
  const makerEarned = Math.max(0, ...games.map((g) => (g.state === 'standing' ? g.gap : 0)));   // the pot pays what its best game holds

  // ---- machines: paid for games they had never seen, that people can do.
  // On each such game a machine is credited with the rounds it passes that no machine filed before it
  // passes. A copy passes the same rounds as the file it was copied from, however its taps are disguised,
  // so it adds nothing and earns nothing. A better machine is paid for exactly what it adds.
  const gamesOK = games.filter((g) => g.fresh && g.state !== 'refused' && g.state !== 'copy' && g.people && g.people.low >= P.easy);
  const mOut = machines.map((m) => ({ hash: m.hash, id: m.id, owner: m.owner, filedBlock: m.filedBlock, state: m.copyOf ? 'copy' : 'live', ...(m.copyOf ? { copyOf: m.copyOf } : {}), score: 0, cold: [] }));
  const outOf = new Map(mOut.filter((o) => o.state === 'live').map((o) => [o.hash, o]));   // a copy of a file shares its hash and never takes its row
  const won = (r) => { const a = []; for (let i = 0; i < (r.passed || '').length; i++) if (r.passed[i] === '1') a.push(i); return a; };
  for (const g of gamesOK) {
    const res = input.results[g.hash] || {}, bl = input.blind[g.hash] || { k: 0, n: 0 }, luck = wilson(bl.k, bl.n, P.z, true);
    // how far a pass rate on the rounds still open stands above luck, times the share of rounds that were open
    const credit = (fresh, open, n) => (open && luck < 1 ? Math.max(0, (wilson(fresh, open, P.z, false) - luck) / (1 - luck)) * (open / n) : 0);
    const cold = live.filter((m) => m.filedBlock < g.filedBlock).sort((a, b) => a.filedBlock - b.filedBlock);   // they have never seen this game
    const covered = new Set();                                   // rounds already passed by an earlier machine that was credited here
    for (let i = 0, j; i < cold.length; i = j) {
      for (j = i; j < cold.length && cold[j].filedBlock === cold[i].filedBlock; j++);
      const block = cold.slice(i, j).map((m) => { const r = res[m.hash] || { k: 0, n: 0 }, mine = won(r); return { m, r, mine, alone: credit(mine.filter((k) => !covered.has(k)).length, r.n - covered.size, r.n) }; });
      for (const x of block) {
        const taken = new Set(covered);                          // filed in the same block: neither was first
        for (const y of block) if (y !== x && y.alone > 0) for (const k of y.mine) taken.add(k);
        const open = Math.max(0, x.r.n - taken.size), fresh = x.mine.filter((k) => !taken.has(k)).length;
        x.s = credit(fresh, open, x.r.n);
        outOf.get(x.m.hash).cold.push({ game: g.hash, id: g.id, maker: g.maker, k: x.r.k, n: x.r.n, fresh, open, s: x.s });
      }
      // only a machine that was credited closes rounds to later ones: a machine at the level of luck closes none
      for (const x of block) if (x.s > 0 || x.alone > 0) for (const k of x.mine) covered.add(k);
    }
  }
  // Each maker's games count as one voice, so a machine that one maker feeds answers to gains little.
  // The average runs over every game people can do, so all the machines' scores together are at most 1.
  const voice = new Map(); for (const g of gamesOK) voice.set(g.maker, (voice.get(g.maker) || 0) + 1);
  for (const o of mOut) {
    const sum = new Map(); for (const c of o.cold) sum.set(c.maker, (sum.get(c.maker) || 0) + c.s);
    o.score = voice.size ? [...sum].reduce((a, [maker, t]) => a + t / voice.get(maker), 0) / voice.size : 0;
  }
  const machineEarned = mOut.reduce((a, m) => a + m.score, 0);   // the pot pays what the machines, together, newly passed

  // ---- weights by hotkey; the rest goes to the owner's UID and burns
  const weights = {};
  const add = (h, w) => { if (w > 0) weights[h] = (weights[h] || 0) + w; };
  if (makerTotal > 0) for (const [h, c] of makerCredit) add(h, P.makerPot * makerEarned * (c / makerTotal));
  for (const m of mOut) add(m.owner, P.machinePot * m.score);
  const paid = Object.values(weights).reduce((a, b) => a + b, 0);

  // ---- the two numbers for the front page: people against the best machine, on games that are still fresh
  const shown = games.filter((g) => g.fresh && g.people && g.people.n >= P.minPlays && g.state !== 'refused' && g.state !== 'copy' && g.state !== 'too hard for people');
  const human = shown.length ? shown.reduce((a, g) => a + g.people.k / g.people.n, 0) / shown.length : null;
  const machine = shown.length ? shown.reduce((a, g) => a + (g.best ? g.best.k / g.best.n : 0), 0) / shown.length : null;

  return {
    epoch: input.epoch, params: P,
    line: { people: human, machine, games: shown.length, plays: [...byGame.values()].reduce((a, b) => a + b.length, 0), seats: new Set([...byGame.values()].flat().map((p) => p.seat)).size, open: [...openByGame.values()].reduce((a, b) => a + b.length, 0) },
    games, machines: mOut,
    pots: { makers: P.makerPot * makerEarned, machines: P.machinePot * machineEarned, burn: 1 - paid },
    weights, burn: 1 - paid,
  };
}
