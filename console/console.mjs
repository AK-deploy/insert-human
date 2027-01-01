// The console.
//
// A tiny deterministic machine. It runs one game from a seed and a list of taps, and
// always gives the same pixels and the same verdict, on any computer. A person plays
// it in a browser; a validator replays that play; a machine plays it from pixels alone.
// Nothing here reads a clock, uses randomness of its own, or leans on maths that
// differs between JavaScript engines.
//
// No dependencies. Runs unchanged in Node and in a browser.

export const SPEC = 1;           // interface version
export const W = 128;            // the screen is W x W pixels, each a colour index 0..15
export const HZ = 30;            // ticks per second
export const MAX_TICKS = 240;    // a game lasts at most 8 seconds
export const MAX_SOURCE = 12000; // a game or a machine is at most this many characters

// ---------------------------------------------------------------- random numbers
// A ChaCha12 stream keyed by a 256-bit seed (64 hex characters). Integer maths only,
// so every engine gives the same stream, and a frame does not give the seed away.
// A plain number or any other text is also accepted, for tests and for the idle demo:
// it is stretched into a key, which is handy and not secret.
function keyFrom(seed) {
  const k = new Uint32Array(8);
  if (typeof seed === 'string' && /^[0-9a-f]{64}$/.test(seed)) {
    for (let i = 0; i < 8; i++) k[i] = parseInt(seed.slice(i * 8, i * 8 + 8), 16) >>> 0;
    return k;
  }
  let a = 0x9e3779b9;
  if (typeof seed === 'string') for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619) >>> 0;
  else a = (a ^ (Number(seed) >>> 0)) >>> 0;
  for (let i = 0; i < 8; i++) {                 // splitmix-style stretch
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    k[i] = (t ^ (t >>> 14)) >>> 0;
  }
  return k;
}
export function rng(seed) {
  const key = keyFrom(seed), s = new Uint32Array(16), x = new Uint32Array(16);
  let counter = 0, at = 16;
  const qr = (a, b, c, d) => {
    x[a] = (x[a] + x[b]) >>> 0; x[d] ^= x[a]; x[d] = (x[d] << 16) | (x[d] >>> 16);
    x[c] = (x[c] + x[d]) >>> 0; x[b] ^= x[c]; x[b] = (x[b] << 12) | (x[b] >>> 20);
    x[a] = (x[a] + x[b]) >>> 0; x[d] ^= x[a]; x[d] = (x[d] << 8) | (x[d] >>> 24);
    x[c] = (x[c] + x[d]) >>> 0; x[b] ^= x[c]; x[b] = (x[b] << 7) | (x[b] >>> 25);
  };
  const block = () => {
    s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
    for (let i = 0; i < 8; i++) s[4 + i] = key[i];
    s[12] = counter >>> 0; s[13] = 0; s[14] = 0; s[15] = 0;
    x.set(s);
    for (let r = 0; r < 6; r++) { qr(0, 4, 8, 12); qr(1, 5, 9, 13); qr(2, 6, 10, 14); qr(3, 7, 11, 15); qr(0, 5, 10, 15); qr(1, 6, 11, 12); qr(2, 7, 8, 13); qr(3, 4, 9, 14); }
    for (let i = 0; i < 16; i++) x[i] = (x[i] + s[i]) >>> 0;
    counter++; at = 0;
  };
  return function next() {
    if (at === 16) block();
    return x[at++] / 4294967296;
  };
}

// ---------------------------------------------------------------- maths
// IEEE-754 fixes + - * / and sqrt exactly, so these give the same bits everywhere.
// sin, cos and atan2 are built from those only. Games and machines see this object
// under the name Math, so they cannot reach an engine's own sin or random.
const PI = 3.141592653589793, TAU = 6.283185307179586, HALF = 1.5707963267948966;
function sinPoly(x) {            // |x| <= PI/2, Taylor to x^13: error below 1e-9
  const q = x * x;
  return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q * (1 / 6227020800)))))));
}
function sin(x) {
  x = x - Math.floor(x / TAU + 0.5) * TAU;   // into [-PI, PI)
  if (x > HALF) x = PI - x; else if (x < -HALF) x = -PI - x;
  return sinPoly(x);
}
function cos(x) { return sin(x + HALF); }
function atanPoly(z) {           // |z| <= 1, error about 1e-5 rad
  const q = z * z;
  return z * (0.999866 + q * (-0.3302995 + q * (0.180141 + q * (-0.085133 + q * 0.0208351))));
}
function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const ax = Math.abs(x), ay = Math.abs(y);
  let a = ax >= ay ? atanPoly(ay / ax) : HALF - atanPoly(ax / ay);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}
export const math = Object.freeze({
  PI, TAU, E: 2.718281828459045, SQRT2: 1.4142135623730951,
  sin, cos, atan2,
  sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  trunc: Math.trunc, sign: Math.sign, min: Math.min, max: Math.max, imul: Math.imul,
  hypot: (x, y) => Math.sqrt(x * x + y * y),
});

// ---------------------------------------------------------------- the screen
// Integer rasteriser. What a person sees is exactly what a machine is given.
export function makeScreen() {
  const px = new Uint8Array(W * W);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < W) px[y * W + x] = c & 15; };
  const R = Math.round;
  return {
    px,
    cls(c = 0) { px.fill(c & 15); },
    pset(x, y, c) { set(R(x), R(y), c); },
    rect(x, y, w, h, c) {
      x = R(x); y = R(y); w = R(w); h = R(h);
      for (let j = Math.max(0, y); j < Math.min(W, y + h); j++) for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) px[j * W + i] = c & 15;
    },
    circ(cx, cy, r, c) {                       // filled disc
      cx = R(cx); cy = R(cy); r = R(r);
      const r2 = r * r + (r * 4) / 5;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r2) set(cx + i, cy + j, c);
    },
    ring(cx, cy, r, c) {                       // circle outline, one pixel wide
      cx = R(cx); cy = R(cy); r = R(r);
      const out = r * r + (r * 4) / 5, inn = (r - 1) * (r - 1) + ((r - 1) * 4) / 5;
      for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) { const d = i * i + j * j; if (d <= out && d > inn) set(cx + i, cy + j, c); }
    },
    line(x0, y0, x1, y1, c) {                  // Bresenham
      x0 = R(x0); y0 = R(y0); x1 = R(x1); y1 = R(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (let n = 0; n < 4 * W; n++) {
        set(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * e;
        if (e2 >= dy) { e += dy; x0 += sx; }
        if (e2 <= dx) { e += dx; y0 += sy; }
      }
    },
    frame(c) {                                 // one-pixel border: by custom, "you may tap now"
      for (let i = 0; i < W; i++) { px[i] = c & 15; px[(W - 1) * W + i] = c & 15; px[i * W] = c & 15; px[i * W + W - 1] = c & 15; }
    },
    tri(x0, y0, x1, y1, x2, y2, c) {           // filled triangle
      x0 = R(x0); y0 = R(y0); x1 = R(x1); y1 = R(y1); x2 = R(x2); y2 = R(y2);
      const minx = Math.max(0, Math.min(x0, x1, x2)), maxx = Math.min(W - 1, Math.max(x0, x1, x2));
      const miny = Math.max(0, Math.min(y0, y1, y2)), maxy = Math.min(W - 1, Math.max(y0, y1, y2));
      if ((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0) === 0) return;
      for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
        const a = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0);
        const b = (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1);
        const d = (x0 - x2) * (y - y2) - (x - x2) * (y0 - y2);
        if ((a >= 0 && b >= 0 && d >= 0) || (a <= 0 && b <= 0 && d <= 0)) px[y * W + x] = c & 15;
      }
    },
  };
}

// ---------------------------------------------------------------- one play
// A game is an object:
//   meta    { id, name, say, ticks, born }     say = the few words a player is told
//   init(api) -> state                          api = { W, HZ, rnd(), irnd(n) }
//   tick(state, tap, api)                       tap = null, or { x, y } with x, y in 0..127
//   draw(state, screen, api)
//   verdict(state) -> 0 still playing, 1 passed, -1 failed
// The only input is a tap. Nothing a player does between taps reaches the game.
export function open(game, seed, opts) {
  const drawing = !(opts && opts.draw === false);
  const rnd = rng(seed);
  const api = Object.freeze({ W, HZ, rnd, irnd: (n) => Math.floor(rnd() * n) });
  const ticks = Math.max(1, Math.min(MAX_TICKS, game.meta.ticks | 0));
  const state = game.init(api);
  const screen = makeScreen();
  let t = 0, verdict = 0;
  if (drawing) game.draw(state, screen, api);
  return {
    ticks, px: screen.px,
    get t() { return t; },
    get verdict() { return verdict; },
    get done() { return verdict !== 0; },
    step(tap) {
      if (verdict !== 0) return screen.px;
      let tp = null;
      if (tap) {
        let x = tap.x | 0, y = tap.y | 0;
        x = x < 0 ? 0 : x > W - 1 ? W - 1 : x; y = y < 0 ? 0 : y > W - 1 ? W - 1 : y;
        tp = { x, y };
      }
      game.tick(state, tp, api);
      t++;
      const v = game.verdict(state) | 0;
      verdict = v > 0 ? 1 : v < 0 ? -1 : t >= ticks ? -1 : 0;   // running out of time is a fail
      if (drawing) game.draw(state, screen, api);
      return screen.px;
    },
  };
}

// A play is its list of taps: [tick, x, y], in order of tick.
// Replaying it is the whole check a validator makes: no trust in the player's own word.
export function replay(game, seed, taps) {
  const ep = open(game, seed, { draw: false });
  let i = 0;
  const list = Array.isArray(taps) ? taps : [];
  while (!ep.done) {
    let tap = null;
    while (i < list.length && (list[i][0] | 0) < ep.t) i++;
    if (i < list.length && (list[i][0] | 0) === ep.t) { tap = { x: list[i][1], y: list[i][2] }; i++; }
    ep.step(tap);
  }
  return { pass: ep.verdict === 1, ticks: ep.t };
}

// A machine is an object: reset(meta) -> memory, act(px, t, memory) -> null or { x, y }.
// It is handed the pixels and the game's few words, and nothing else.
export function machinePlay(game, seed, machine) {
  const ep = open(game, seed);
  const mem = machine.reset ? machine.reset({ say: game.meta.say, ticks: ep.ticks }) : undefined;
  const taps = [];
  while (!ep.done) {
    const a = machine.act(ep.px, ep.t, mem);
    let tap = null;
    if (a && typeof a === 'object') { tap = { x: a.x | 0, y: a.y | 0 }; taps.push([ep.t, tap.x, tap.y]); }
    ep.step(tap);
  }
  return { pass: ep.verdict === 1, ticks: ep.t, taps };
}

// Sixteen colours. 0 is the ground. A game chooses indexes, never colours, so every
// game shares one look and a machine cannot be sent a colour a person cannot see.
export const PALETTE = ['#0b0d0c', '#f2f2ea', '#8d918a', '#454a46', '#ffd23f', '#ff5b4f', '#38d98a', '#4ea8ff',
  '#c18bff', '#ff8ad1', '#171a18', '#262a27', '#cfd3c8', '#8a6a00', '#0f3d27', '#12304f'];
