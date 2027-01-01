// Shell. A ball goes under one of five cups. The cups swap places. Tap the cup that hides it.
// Root: knowing a hidden thing is still there (object permanence; Piaget, 1954).
export default {
  meta: { id: 'shell', name: 'Shell', say: 'Watch the ball. Tap the cup that hides it.', ticks: 225, born: 'permanence, 1954' },
  init(api) {
    const n = 5, swaps = [], pos = [0, 1, 2, 3, 4];
    for (let k = 0; k < 6; k++) { const i = api.irnd(n); let j = api.irnd(n - 1); if (j >= i) j++; swaps.push([i, j]); }
    return { n, ball: api.irnd(n), swaps, slot: pos, t: 0, pick: -2, xy: [] };
  },
  tick(s, tap) {
    s.t++;
    const end = 24 + s.swaps.length * 14;
    if (s.t > 24 && s.t <= end && (s.t - 25) % 14 === 13) {       // a swap lands: the two cups trade slots
      const sw = s.swaps[((s.t - 25) / 14) | 0], a = s.slot.indexOf(sw[0]), b = s.slot.indexOf(sw[1]);
      s.slot[a] = sw[1]; s.slot[b] = sw[0];
    }
    if (tap && s.pick === -2 && s.t > end + 2) {
      for (let c = 0; c < s.n; c++) {
        const x = 24 + s.slot[c] * 20;
        if (Math.abs(tap.x - x) <= 8 && Math.abs(tap.y - 64) <= 10) s.pick = c;
      }
    }
  },
  draw(s, g) {
    g.cls(0);
    const end = 24 + s.swaps.length * 14, k = s.t > 24 && s.t <= end ? ((s.t - 25) / 14) | 0 : -1;
    for (let c = 0; c < s.n; c++) {
      let x = 24 + s.slot[c] * 20, y = 64;
      if (s.t <= 24) y = 64 - (s.t < 12 ? 16 : 16 - ((s.t - 12) * 16) / 12);             // cups come down over the ball
      if (k >= 0) {
        const sw = s.swaps[k], u = ((s.t - 25) % 14) / 13, from = s.slot[c];
        if (from === sw[0] || from === sw[1]) {
          const to = from === sw[0] ? sw[1] : sw[0], lift = 9 + 2 * Math.abs(to - from);
          x = 24 + (from + (to - from) * u) * 20;
          y = 64 + (from === sw[0] ? -1 : 1) * lift * Math.sin(Math.PI * u);
        }
      }
      if (c === s.ball && s.t <= 24) g.circ(24 + s.slot[c] * 20, 68, 3, 4);
      g.rect(x - 6, y - 7, 13, 13, c === s.ball && (s.pick !== -2 || s.t >= 225) ? 4 : 1);    // over: the cup with the ball turns yellow
    }
    if (s.t > end + 2) g.frame(4);
  },
  verdict(s) { return s.pick === -2 ? 0 : s.pick === s.ball ? 1 : -1; },
};
