// Blink. Seven dots drift. One blinks at the start. Keep your eye on it; tap it when they stop.
// Root: multiple-object tracking (Pylyshyn & Storm, 1988).
export default {
  meta: { id: 'blink', name: 'Blink', say: 'Follow the dot that blinks. Tap it at the end.', ticks: 210, born: 'tracking, 1988' },
  init(api) {
    const n = 7, dots = [];
    for (let i = 0; i < n; i++) {
      const a = api.rnd() * Math.TAU, sp = 1.1 + api.rnd() * 0.5;
      dots.push({ x: 14 + api.rnd() * 100, y: 14 + api.rnd() * 100, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
    return { dots, target: api.irnd(n), t: 0, pick: -2, stop: 95 + api.irnd(20) };
  },
  tick(s, tap) {
    s.t++;
    if (s.t < s.stop) {
      for (const d of s.dots) {
        d.x += d.vx; d.y += d.vy;
        if (d.x < 5) { d.x = 5; d.vx = -d.vx; } if (d.x > 122) { d.x = 122; d.vx = -d.vx; }
        if (d.y < 5) { d.y = 5; d.vy = -d.vy; } if (d.y > 122) { d.y = 122; d.vy = -d.vy; }
      }
    } else if (tap && s.pick === -2) {
      let best = -1, bd = 81;                      // a tap must land within 9 pixels of a dot
      for (let i = 0; i < s.dots.length; i++) {
        const d = s.dots[i], q = (d.x - tap.x) * (d.x - tap.x) + (d.y - tap.y) * (d.y - tap.y);
        if (q < bd) { bd = q; best = i; }
      }
      if (best >= 0) s.pick = best;
    }
  },
  draw(s, g) {
    g.cls(0);
    for (let i = 0; i < s.dots.length; i++) {
      const d = s.dots[i], lit = i === s.target && s.t < 26 && (s.t >> 2) % 2 === 0;
      g.circ(d.x, d.y, 3, lit ? 4 : 1);
    }
    if (s.pick !== -2 || s.t >= 210) { const d = s.dots[s.target]; g.circ(d.x, d.y, 3, 4); g.ring(d.x, d.y, 7, 4); }   // over: this was the one
    if (s.t >= s.stop) g.frame(4);
  },
  verdict(s) { return s.pick === -2 ? 0 : s.pick === s.target ? 1 : -1; },
};
