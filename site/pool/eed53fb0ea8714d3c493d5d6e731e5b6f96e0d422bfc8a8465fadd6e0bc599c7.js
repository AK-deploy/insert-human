// Chase. Dots wander. One of them is hunting another. Tap the hunter.
// Root: seeing intention in moving shapes (Heider & Simmel, 1944; Gao, Newman & Scholl, 2009).
export default {
  meta: { id: 'chase', name: 'Chase', say: 'One dot hunts another. Tap the hunter.', ticks: 210, born: 'intention, 1944' },
  init(api) {
    const n = 8, dots = [];
    for (let i = 0; i < n; i++) dots.push({ x: 16 + api.rnd() * 96, y: 16 + api.rnd() * 96, h: api.rnd() * Math.TAU, sp: 0.95 });
    const wolf = api.irnd(n); let sheep = api.irnd(n - 1); if (sheep >= wolf) sheep++;
    dots[wolf].x = 20 + api.rnd() * 30; dots[wolf].y = 20 + api.rnd() * 88;      // start the pair apart
    dots[sheep].x = 78 + api.rnd() * 30; dots[sheep].y = 20 + api.rnd() * 88;
    return { dots, wolf, sheep, t: 0, pick: -2 };
  },
  tick(s, tap, api) {
    s.t++;
    const W = s.dots[s.wolf], S = s.dots[s.sheep];
    for (let i = 0; i < s.dots.length; i++) {
      const d = s.dots[i];
      if (i === s.wolf) { turn(d, Math.atan2(S.y - d.y, S.x - d.x) + (api.rnd() - 0.5) * 0.5, 0.22); d.sp = 1.25; }
      else if (i === s.sheep) {
        if (Math.hypot(W.x - d.x, W.y - d.y) < 34) { turn(d, Math.atan2(d.y - W.y, d.x - W.x) + (api.rnd() - 0.5) * 0.8, 0.3); d.sp = 1.35; }
        else { d.h += (api.rnd() - 0.5) * 0.5; d.sp = 0.95; }
      } else d.h += (api.rnd() - 0.5) * 0.5;
      d.x += Math.cos(d.h) * d.sp; d.y += Math.sin(d.h) * d.sp;
      if (d.x < 6) { d.x = 6; d.h = Math.PI - d.h; } if (d.x > 121) { d.x = 121; d.h = Math.PI - d.h; }
      if (d.y < 6) { d.y = 6; d.h = -d.h; } if (d.y > 121) { d.y = 121; d.h = -d.h; }
    }
    if (tap && s.pick === -2 && s.t > 30) {
      let best = -1, bd = 100;
      for (let i = 0; i < s.dots.length; i++) {
        const d = s.dots[i], q = (d.x - tap.x) * (d.x - tap.x) + (d.y - tap.y) * (d.y - tap.y);
        if (q < bd) { bd = q; best = i; }
      }
      if (best >= 0) s.pick = best;
    }
  },
  draw(s, g) {
    g.cls(0);
    for (const d of s.dots) g.circ(d.x, d.y, 3, 1);
    if (s.pick !== -2 || s.t >= 210) { const w = s.dots[s.wolf]; g.circ(w.x, w.y, 3, 4); g.ring(w.x, w.y, 7, 4); }     // over: this was the hunter
    if (s.t > 30) g.frame(4);
  },
  verdict(s) { return s.pick === -2 ? 0 : s.pick === s.wolf ? 1 : -1; },
};
function turn(d, want, rate) {
  let diff = want - d.h; diff -= Math.TAU * Math.floor(diff / Math.TAU + 0.5);
  d.h += diff < -rate ? -rate : diff > rate ? rate : diff;
}
