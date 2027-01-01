// The score. A pure function: the same inputs give the same weights, on any machine,
// so anyone can recompute an epoch and check a validator.
//
// In one line: a game is paid for the gap it holds between people and the best machine;
// a machine is paid for passing games that did not exist when it was filed; what nobody
// earned burns.

export const PARAMS = Object.freeze({
  K: 100,             // rounds each machine plays of each game
  z: 1.645,           // one-sided 95% bounds: people are counted low, machines high
  minPlays: 6,        // a game needs this many counted human plays before it can earn
  perSession: 3,      // one browser session counts at most this many plays per game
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
//   results   { [gameHash]: { [machineHash]: { k, n, sig } } }   sig = fingerprint of every tap it made
//   plays     [{ game, seed, session, pass, ticks }]         human plays, already replayed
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

  // ---- people: count plays per game, a few per session
  const byGame = new Map();
  const seenSeed = new Set(), perSession = new Map();
  for (const p of [...input.plays].sort((a, b) => (a.at || 0) - (b.at || 0))) {
    const key = p.game + ':' + p.seed; if (seenSeed.has(key)) continue; seenSeed.add(key);
    const sk = p.game + ':' + p.session, c = perSession.get(sk) || 0; if (c >= P.perSession) continue; perSession.set(sk, c + 1);
    if (!byGame.has(p.game)) byGame.set(p.game, []); byGame.get(p.game).push(p);
  }

  // ---- games
  const games = input.games.map((g) => {
    const out = { hash: g.hash, id: g.id, name: g.name, say: g.say, born: g.born, maker: g.maker, filedBlock: g.filedBlock, filedEpoch: g.filedEpoch };
    if (!g.ok) return { ...out, state: 'refused', why: g.why, credit: 0, bits: 0 };
    if (g.copyOf) return { ...out, state: 'copy', copyOf: g.copyOf, credit: 0, bits: 0 };   // the same file, filed first by someone else
    const bl = input.blind[g.hash] || { k: 0, n: 0 };
    out.chance = bl.n ? bl.k / bl.n : 0;
    const plays = byGame.get(g.hash) || [], n = plays.length, k = plays.filter((p) => p.pass).length;
    out.people = { n, k, low: n >= P.minPlays ? wilson(k, n, P.z, false) : 0, seconds: median(plays.filter((p) => p.pass).map((p) => p.ticks)) / HZ, sessions: new Set(plays.map((p) => p.session)).size };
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

  // ---- machines: paid for games they had never seen, that people can do
  const gamesOK = games.filter((g) => g.fresh && g.state !== 'refused' && g.state !== 'copy' && g.people && g.people.low >= P.easy);
  const mOut = machines.map((m) => {
    const o = { hash: m.hash, id: m.id, owner: m.owner, filedBlock: m.filedBlock };
    if (m.copyOf) return { ...o, state: 'copy', copyOf: m.copyOf, score: 0, cold: [] };
    const perMaker = new Map(), cold = [];
    for (const g of gamesOK) {
      if (!(m.filedBlock < g.filedBlock)) continue;                                   // it has seen this game: no credit
      const r = (input.results[g.hash] || {})[m.hash] || { k: 0, n: 0 };
      const lo = wilson(r.k, r.n, P.z, false), ch = wilson((input.blind[g.hash] || {}).k || 0, (input.blind[g.hash] || {}).n || 0, P.z, true);
      const s = Math.max(0, (lo - ch) / (1 - ch));
      cold.push({ game: g.hash, id: g.id, k: r.k, n: r.n, s });
      if (!perMaker.has(g.maker)) perMaker.set(g.maker, []); perMaker.get(g.maker).push(s);
    }
    // each maker's games count as one voice, so a machine that one maker feeds answers to gains little
    const voices = [...perMaker.values()].map((a) => a.reduce((x, y) => x + y, 0) / a.length);
    return { ...o, state: 'live', cold, score: voices.length ? voices.reduce((x, y) => x + y, 0) / voices.length : 0 };
  });
  const machineTotal = mOut.reduce((a, m) => a + m.score * m.score, 0);
  const machineEarned = Math.max(0, ...mOut.map((m) => m.score));

  // ---- weights by hotkey; the rest goes to the owner's UID and burns
  const weights = {};
  const add = (h, w) => { if (w > 0) weights[h] = (weights[h] || 0) + w; };
  if (makerTotal > 0) for (const [h, c] of makerCredit) add(h, P.makerPot * makerEarned * (c / makerTotal));
  if (machineTotal > 0) for (const m of mOut) add(m.owner, P.machinePot * machineEarned * ((m.score * m.score) / machineTotal));
  const paid = Object.values(weights).reduce((a, b) => a + b, 0);

  // ---- the two numbers for the front page: people against the best machine, on games that are still fresh
  const shown = games.filter((g) => g.fresh && g.people && g.people.n >= P.minPlays && g.state !== 'refused' && g.state !== 'copy' && g.state !== 'too hard for people');
  const human = shown.length ? shown.reduce((a, g) => a + g.people.k / g.people.n, 0) / shown.length : null;
  const machine = shown.length ? shown.reduce((a, g) => a + (g.best ? g.best.k / g.best.n : 0), 0) / shown.length : null;

  return {
    epoch: input.epoch, params: P,
    line: { people: human, machine, games: shown.length, plays: [...byGame.values()].reduce((a, b) => a + b.length, 0) },
    games, machines: mOut,
    pots: { makers: P.makerPot * makerEarned, machines: P.machinePot * machineEarned, burn: 1 - paid },
    weights, burn: 1 - paid,
  };
}
