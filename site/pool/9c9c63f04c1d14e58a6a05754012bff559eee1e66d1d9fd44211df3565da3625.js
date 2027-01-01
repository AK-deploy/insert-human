// Mover. A general machine with one idea: watch which way each part of the screen is
// sliding, and tap the part that slides against the rest.
export default {
  reset(meta) { return { prev: null, vx: new Float64Array(256), vy: new Float64Array(256), done: false, at: Math.floor(meta.ticks * 0.45) }; },
  act(px, t, m) {
    const W = 128, cur = [];
    for (let i = 0; i < W * W; i++) if (px[i] === 1) cur.push(i);
    if (m.prev && cur.length < 3000) {
      const next = new Uint8Array(W * W); for (const i of cur) next[i] = 1;
      for (const p of m.prev) {
        const x = p % W, y = (p / W) | 0; let hit = 0, hx = 0, hy = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          if (!dx && !dy) continue; const X = x + dx, Y = y + dy;
          if (X >= 0 && Y >= 0 && X < W && Y < W && next[Y * W + X]) { hit++; hx = dx; hy = dy; }
        }
        if (hit === 1 && !next[p]) { const c = (y >> 3) * 16 + (x >> 3); m.vx[c] += hx; m.vy[c] += hy; }
      }
    }
    m.prev = cur;
    if (m.done || px[0] !== 4 || t < m.at) return null;
    let gx = 0, gy = 0; for (let c = 0; c < 256; c++) { gx += m.vx[c]; gy += m.vy[c]; }
    const n = Math.hypot(gx, gy) || 1; gx /= n; gy /= n;
    let sx = 0, sy = 0, sw = 0;
    for (let c = 0; c < 256; c++) {
      const against = -(m.vx[c] * gx + m.vy[c] * gy);
      if (against > 0) { sx += ((c % 16) + 0.5) * 8 * against; sy += ((c >> 4) + 0.5) * 8 * against; sw += against; }
    }
    m.done = true;
    if (!sw) return { x: 64, y: 64 };
    return { x: Math.round(sx / sw), y: Math.round(sy / sw) };
  },
};
