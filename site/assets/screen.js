// The screen on the page.
//
// Games and machines are written by strangers, so they never run in the page itself.
// Each screen is a frame with `sandbox="allow-scripts"` and a policy of no network at all:
// the code inside cannot read the page, its storage or its address, and cannot call out.
// The page and the frame talk only in small messages.
import { FONT } from './font.js';

let libPromise = null;
function lib() {
  if (!libPromise) {
    libPromise = Promise.all([fetch('/lib/console.mjs').then((r) => r.text()), fetch('/lib/load.mjs').then((r) => r.text())])
      .then(([a, b]) => (a + '\n' + b).replace(/^import .*$/gm, '').replace(/^export\s+/gm, ''));
  }
  return libPromise;
}

// Everything below this line, up to RUNNER_END, is text: it becomes the script inside the frame.
function runner() {
  /* global open, compile, vet, machinePlay, probeGame, probeMachine, PALETTE, FONT, W */
  const cv = document.getElementById('c'), ctx = cv.getContext('2d'), img = ctx.createImageData(W, W);
  const pal = PALETTE.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const over = new Uint8Array(W * W);                 // what the screen itself draws on top of a game; 255 = nothing
  let job = null, raf = 0, last = 0, acc = 0, cursor = null;
  const say = (m) => parent.postMessage(m, '*');

  function text(str, y, scale, colour, box) {
    const w = (str.length * 6 - 1) * scale, x0 = Math.round((W - w) / 2);
    if (box !== undefined) for (let j = y - 3; j < y + 7 * scale + 3; j++) for (let i = x0 - 4; i < x0 + w + 4; i++) if (i >= 0 && j >= 0 && i < W && j < W) over[j * W + i] = box;
    for (let k = 0; k < str.length; k++) {
      const g = FONT[str[k]] || FONT['?'];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === '1')
        for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
          const X = x0 + (k * 6 + c) * scale + dx, Y = y + r * scale + dy;
          if (X >= 0 && Y >= 0 && X < W && Y < W) over[Y * W + X] = colour;
        }
    }
  }
  function word(str, x, y, colour) {               // small letters at a place, on a dark patch, kept inside the screen
    const w = str.length * 6 - 1; x = Math.max(2, Math.min(W - w - 3, x)); y = Math.max(2, Math.min(W - 10, y));
    for (let j = y - 2; j < y + 9; j++) for (let i = x - 2; i < x + w + 2; i++) over[j * W + i] = 0;
    for (let k = 0; k < str.length; k++) { const g = FONT[str[k]] || FONT['?']; for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === '1') over[(y + r) * W + x + k * 6 + c] = colour; }
  }
  function ring(x, y, r, colour) {
    for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) {
      const d = i * i + j * j;
      if (d <= r * r + r && d >= (r - 1) * (r - 1) - 1) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < W) over[Y * W + X] = colour; }
    }
  }
  function paint(px) {
    for (let i = 0; i < W * W; i++) { const c = pal[over[i] === 255 ? px[i] : over[i]]; img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  function stop() { cancelAnimationFrame(raf); job = null; }

  function start(m) {
    stop(); over.fill(255);
    let game, machine = null;
    try {
      game = compile(m.game); const p = probeGame(game); if (!p.ok) throw new Error(p.why.join('; '));
      if (m.machine) { machine = compile(m.machine); const q = probeMachine(machine); if (!q.ok) throw new Error(q.why.join('; ')); }
    } catch (e) { say({ t: 'error', id: m.id, why: String((e && e.message) || e) }); return; }
    job = { kind: m.t, id: m.id, game, machine, seed: m.seed, n: 0, speed: m.speed || 1, taps: [], list: m.taps || [], li: 0, marks: [], pending: null, colour: m.t === 'machine' || m.who === 'machine' ? 5 : 1, end: 0 };
    job.ep = open(game, m.seed);
    job.mem = machine && machine.reset ? machine.reset({ say: game.meta.say, ticks: job.ep.ticks }) : undefined;
    say({ t: 'meta', id: m.id, meta: { id: game.meta.id, name: game.meta.name, say: game.meta.say, ticks: job.ep.ticks } });
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(loop);
  }

  function tick() {
    const j = job, ep = j.ep;
    let tap = null;
    if (j.kind === 'play') { tap = j.pending; j.pending = null; }
    else if (j.kind === 'machine') { const a = j.machine.act(ep.px, ep.t, j.mem); if (a && typeof a === 'object') tap = { x: a.x | 0, y: a.y | 0 }; }
    else if (j.kind === 'replay') { while (j.li < j.list.length && j.list[j.li][0] < ep.t) j.li++; if (j.li < j.list.length && j.list[j.li][0] === ep.t) { tap = { x: j.list[j.li][1], y: j.list[j.li][2] }; j.li++; } }
    if (tap) { j.taps.push([ep.t, tap.x, tap.y]); j.marks.push({ x: tap.x, y: tap.y, t: ep.t }); }
    ep.step(tap);
  }

  function loop(now) {
    const j = job; if (!j) return;
    acc += Math.min(200, now - last) * j.speed; last = now;
    try {
      let guard = 0;
      while (acc >= 1000 / 30 && !j.ep.done && guard++ < 12) { tick(); acc -= 1000 / 30; }
      if (j.ep.done && j.kind === 'attract') { j.n++; j.ep = open(j.game, 'attract-' + j.n + '-' + j.seed); }
    } catch (e) { say({ t: 'error', id: j.id, why: String((e && e.message) || e) }); stop(); return; }
    over.fill(255);
    for (const k of j.marks) if (j.ep.t - k.t < 40 || j.ep.done) { ring(k.x, k.y, 5, j.colour); ring(k.x, k.y, 1, j.colour); }
    if (cursor && j.kind === 'play' && !j.ep.done) { ring(cursor.x, cursor.y, 3, 4); }
    if (j.kind === 'attract' && Math.floor(now / 650) % 2 === 0) { text('INSERT', 40, 2, 4, 0); text('HUMAN', 60, 2, 4, 0); text('TAP TO START', 82, 1, 1, 0); }
    if (j.ep.done && j.kind !== 'attract') {
      text(j.ep.verdict === 1 ? 'PASS' : 'FAIL', 5, 2, j.colour === 5 ? 5 : j.ep.verdict === 1 ? 4 : 1, 0);   // at the top, so the answer the game now shows stays in view
      const k = j.marks[j.marks.length - 1];
      if (k && j.colour === 1) word('YOU', k.x + 9, k.y - 3, 1);      // a person's own tap says so; the game marks the answer in yellow
      if (!j.end) { j.end = now; say({ t: 'done', id: j.id, pass: j.ep.verdict === 1, ticks: j.ep.t, taps: j.taps }); }
    }
    paint(j.ep.px);
    if (!(j.ep.done && j.kind !== 'attract')) raf = requestAnimationFrame(loop);
  }

  function at(e) { const r = cv.getBoundingClientRect(); return { x: Math.max(0, Math.min(W - 1, Math.floor(((e.clientX - r.left) / r.width) * W))), y: Math.max(0, Math.min(W - 1, Math.floor(((e.clientY - r.top) / r.height) * W))) }; }
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!job || job.kind === 'attract' || (job.ep && job.ep.done)) { say({ t: 'wake' }); return; }
    if (job.kind === 'play') job.pending = at(e);
  });
  addEventListener('keydown', (e) => {          // arrows move a small marker, space or enter taps: a way in without a pointer
    const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (d) { cursor = cursor || { x: 64, y: 64 }; cursor.x = Math.max(0, Math.min(W - 1, cursor.x + d[0])); cursor.y = Math.max(0, Math.min(W - 1, cursor.y + d[1])); e.preventDefault(); }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!job || job.kind === 'attract' || job.ep.done) say({ t: 'wake' }); else if (job.kind === 'play') job.pending = cursor ? { x: cursor.x, y: cursor.y } : { x: 64, y: 64 }; }
  });
  addEventListener('message', (e) => {
    const m = e.data || {};
    if (m.t === 'stop') { stop(); over.fill(255); paint(new Uint8Array(W * W)); }
    else if (m.t === 'attract' || m.t === 'play' || m.t === 'machine' || m.t === 'replay') start(m);
    else if (m.t === 'vet') {                      // would a validator load this text? nothing is drawn
      let ok = false, why = [], meta = null;
      try { const v = vet(m.game); why = v.why.slice(); if (v.ok) { const g = compile(m.game), p = probeGame(g); ok = p.ok; why = p.why; meta = { name: g.meta.name, say: g.meta.say, ticks: g.meta.ticks }; } }
      catch (e) { why = [String((e && e.message) || e).slice(0, 160)]; }
      say({ t: 'done', id: m.id, ok, why, meta });
    } else if (m.t === 'score') {                  // one machine, a handful of rounds, no picture
      try { const g = compile(m.game), mc = compile(m.machine); let k = 0; for (const seed of m.seeds) if (machinePlay(g, seed, mc).pass) k++; say({ t: 'done', id: m.id, k, n: m.seeds.length }); }
      catch (e) { say({ t: 'error', id: m.id, why: String((e && e.message) || e).slice(0, 160) }); }
    }
  });
  paint(new Uint8Array(W * W));
  say({ t: 'ready' });
}
// RUNNER_END

const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'";
async function frameDoc() {
  const code = await lib();
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}">` +
    '<style>html,body{margin:0;height:100%;background:#0b0d0c;overflow:hidden}canvas{width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;display:block;touch-action:none;outline:none;cursor:crosshair}</style>' +
    '<canvas id="c" width="128" height="128" tabindex="0"></canvas>' +
    `<script>(function(){"use strict";\n${code}\nconst FONT=${JSON.stringify(FONT)};\n(${runner.toString()})();\n})();<\/script>`;
}

let counter = 0;
// Put a screen inside `el`. Returns what the page can ask of it.
export async function makeScreen(el, { label = 'Game screen' } = {}) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('title', label);
  frame.setAttribute('scrolling', 'no');
  frame.srcdoc = await frameDoc();
  const waiting = new Map();
  let onWake = null, onMeta = null, ready;
  const isReady = new Promise((r) => { ready = r; });
  addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow) return;
    const m = e.data || {};
    if (m.t === 'ready') ready();
    else if (m.t === 'wake') { if (onWake) onWake(); }
    else if (m.t === 'meta') { if (onMeta) onMeta(m.meta); const w = waiting.get(m.id); if (w && w.meta) w.meta(m.meta); }
    else if (m.t === 'done' || m.t === 'error') { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); clearTimeout(w.timer); m.t === 'done' ? w.ok(m) : w.no(new Error(m.why)); } }
  });
  el.appendChild(frame);
  await isReady;
  const send = (m) => frame.contentWindow.postMessage(m, '*');
  const run = (m, seconds, meta) => new Promise((ok, no) => {
    const id = ++counter;
    const timer = setTimeout(() => { waiting.delete(id); send({ t: 'stop' }); no(new Error('stopped: took too long')); }, seconds * 1000);
    waiting.set(id, { ok, no, timer, meta });
    send({ ...m, id });
  });
  return {
    frame,
    set onwake(f) { onWake = f; },
    set onmeta(f) { onMeta = f; },
    focus() { frame.focus(); },
    stop() { send({ t: 'stop' }); },
    attract(game, seed = 'a') { send({ t: 'attract', game, seed, id: ++counter }); },
    play(game, seed, meta) { return run({ t: 'play', game, seed }, 20, meta); },
    machine(game, machine, seed, speed = 4) { return run({ t: 'machine', game, machine, seed, speed }, 30); },
    replay(game, seed, taps, who = 'person', speed = 2) { return run({ t: 'replay', game, seed, taps, who, speed }, 30); },
    vet(game) { return run({ t: 'vet', game }, 20); },
    score(game, machine, seeds) { return run({ t: 'score', game, machine, seeds }, 30); },
  };
}
