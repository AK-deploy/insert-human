// A whole round as one picture, so a vision model (or anyone) can be asked where to tap with no clock running.
//   node tools/sheet.mjs <game.js> <seed> <out.png>     prints { ticks, tapFrom, frames }
//   node tools/sheet.mjs --tap <game.js> <seed> <tick> <x> <y>     prints PASS or FAIL
// The sheet shows 24 frames, evenly spaced over the first four seconds or until tapping is
// allowed (the yellow frame), whichever is later, each labelled with its tick. The last frame
// has a ruler in game pixels.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { open, replay, PALETTE, W } from '../console/console.mjs';
import { compile } from '../console/load.mjs';
import { FONT } from '../site/assets/font.js';

const args = process.argv.slice(2);
if (args[0] === '--tap') {
  const [, file, seed, tick, x, y] = args;
  const r = replay(compile(readFileSync(file, 'utf8')), seed, [[Number(tick), Number(x), Number(y)]]);
  console.log(r.pass ? 'PASS' : 'FAIL'); process.exit(0);
}
const [file, seed, out] = args;
const game = compile(readFileSync(file, 'utf8'));
const ep = open(game, seed), frames = [new Uint8Array(ep.px)];
let tapFrom = -1;
while (!ep.done) { const px = ep.step(null); frames.push(new Uint8Array(px)); if (tapFrom < 0 && px[0] === 4) tapFrom = ep.t; }
if (tapFrom < 0) tapFrom = frames.length - 1;
const N = 24, COLS = 6, S = 2, PAD = 18, cell = W * S + PAD, width = COLS * cell + PAD, height = (N / COLS) * cell + PAD;
const img = new Uint8Array(width * height * 3).fill(40);
const pal = PALETTE.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < width && y < height) { img[(y * width + x) * 3] = c[0]; img[(y * width + x) * 3 + 1] = c[1]; img[(y * width + x) * 3 + 2] = c[2]; } };
const text = (s, x, y, c) => { for (let k = 0; k < s.length; k++) { const g = FONT[s[k]] || FONT['?']; for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r * 5 + q] === '1') put(x + k * 6 + q, y + r, c); } };
const span = Math.max(tapFrom + 2, Math.min(frames.length - 1, 120));     // about four seconds: what a person would watch
const picks = [];
for (let i = 0; i < N; i++) {
  const t = Math.min(frames.length - 1, Math.round((i * span) / (N - 1))), f = frames[t]; picks.push(t);
  const ox = PAD + (i % COLS) * cell, oy = PAD + Math.floor(i / COLS) * cell;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const c = pal[f[y * W + x]]; for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) put(ox + x * S + dx, oy + y * S + dy, c); }
  text('T' + t, ox, oy - 10, [255, 255, 255]);
  if (i === N - 1) for (let v = 0; v <= 128; v += 16) { text(String(v), ox + v * S - 6, oy + W * S + 4, [255, 210, 63]); for (let k = 0; k < 4; k++) { put(ox + v * S, oy + W * S + k, [255, 210, 63]); put(ox - 1 - k, oy + v * S, [255, 210, 63]); } }
}
// ---- a small PNG writer
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
const raw = Buffer.alloc((width * 3 + 1) * height);
for (let y = 0; y < height; y++) { raw[y * (width * 3 + 1)] = 0; Buffer.from(img.buffer, y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(JSON.stringify({ say: game.meta.say, ticks: frames.length - 1, tapFrom, frames: picks }));
