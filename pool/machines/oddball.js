// Oddball. A general machine with one idea: find the things on screen, and tap the one
// that is least like the others (size, shape, colour). It knows no game.
export default {
  reset() { return { done: false, wait: 0 }; },
  act(px, t, m) {
    if (m.done || px[0] !== 4) return null;
    if (++m.wait < 6) return null;                        // look for a moment first
    const W = 128, seen = new Uint8Array(W * W), blobs = [];
    for (let i = 0; i < W * W; i++) {
      const x0 = i % W, y0 = (i / W) | 0;
      if (seen[i] || px[i] === 0 || px[i] === 3 || x0 === 0 || y0 === 0 || x0 === W - 1 || y0 === W - 1) continue;
      let n = 0, sx = 0, sy = 0, lx = W, hx = 0, ly = W, hy = 0; const c = px[i], st = [i]; seen[i] = 1;
      while (st.length) {
        const p = st.pop(), x = p % W, y = (p / W) | 0; n++; sx += x; sy += y;
        if (x < lx) lx = x; if (x > hx) hx = x; if (y < ly) ly = y; if (y > hy) hy = y;
        if (x > 1 && !seen[p - 1] && px[p - 1] === c) { seen[p - 1] = 1; st.push(p - 1); }
        if (x < W - 2 && !seen[p + 1] && px[p + 1] === c) { seen[p + 1] = 1; st.push(p + 1); }
        if (y > 1 && !seen[p - W] && px[p - W] === c) { seen[p - W] = 1; st.push(p - W); }
        if (y < W - 2 && !seen[p + W] && px[p + W] === c) { seen[p + W] = 1; st.push(p + W); }
      }
      if (n >= 4) blobs.push({ x: sx / n, y: sy / n, f: [n, hx - lx, hy - ly, c * 8] });
    }
    if (!blobs.length) return null;
    m.done = true;
    const mean = [0, 0, 0, 0];
    for (const b of blobs) for (let k = 0; k < 4; k++) mean[k] += b.f[k] / blobs.length;
    let best = blobs[0], bd = -1;
    for (const b of blobs) { let d = 0; for (let k = 0; k < 4; k++) d += (b.f[k] - mean[k]) * (b.f[k] - mean[k]); if (d > bd) { bd = d; best = b; } }
    return { x: Math.round(best.x), y: Math.round(best.y) };
  },
};
