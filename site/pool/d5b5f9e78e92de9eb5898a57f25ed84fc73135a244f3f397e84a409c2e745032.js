// Tracker. A general machine with one idea: if something was marked in colour, remember
// where, follow whatever is there from frame to frame, and tap it when tapping is allowed.
export default {
  reset() { return { pos: null, vx: 0, vy: 0, done: false }; },
  act(px, t, m) {
    const W = 128;
    let n = 0, sx = 0, sy = 0;                            // any coloured mark inside the screen
    for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) { const c = px[y * W + x]; if (c >= 4 && c <= 9) { n++; sx += x; sy += y; } }
    if (n >= 3 && n < 400) { const x = sx / n, y = sy / n; if (m.pos) { m.vx = x - m.pos.x; m.vy = y - m.pos.y; } m.pos = { x, y }; return null; }
    if (!m.pos) return null;
    // follow: the ink nearest to where it should be now
    const gx = m.pos.x + m.vx, gy = m.pos.y + m.vy;
    let bx = 0, by = 0, bn = 0;
    for (let y = Math.max(1, Math.round(gy) - 9); y <= Math.min(W - 2, Math.round(gy) + 9); y++)
      for (let x = Math.max(1, Math.round(gx) - 9); x <= Math.min(W - 2, Math.round(gx) + 9); x++)
        if (px[y * W + x] === 1) { const d = (x - gx) * (x - gx) + (y - gy) * (y - gy); if (d <= 49) { bx += x; by += y; bn++; } }
    if (bn) { const x = bx / bn, y = by / bn; m.vx = 0.6 * m.vx + 0.4 * (x - m.pos.x); m.vy = 0.6 * m.vy + 0.4 * (y - m.pos.y); m.pos = { x, y }; }
    else m.pos = { x: gx, y: gy };
    if (px[0] === 4 && !m.done) { m.done = true; return { x: Math.round(m.pos.x), y: Math.round(m.pos.y) }; }
    return null;
  },
};
