// Ghost. A field of specks. A round patch of them slides one way while the rest slide the other.
// No single picture shows the patch: only the movement does. Tap inside it.
// Root: shapes defined by motion alone (Braddick, 1974).
export default {
  meta: { id: 'ghost', name: 'Ghost', say: 'A hidden patch is moving. Tap inside it.', ticks: 180, born: 'motion, 1974' },
  init(api) {
    const r = 15 + api.irnd(5);                   // small, and anywhere: the middle of the screen is no better a guess than any other spot
    const cx = r + 6 + api.rnd() * (128 - 2 * (r + 6)), cy = r + 6 + api.rnd() * (128 - 2 * (r + 6));
    const th = api.rnd() * Math.TAU;
    const s = { cx, cy, r, dx: Math.cos(th) * 1.1, dy: Math.sin(th) * 1.1, dots: [], t: 0, pick: 0 };
    for (let i = 0; i < 260; i++) s.dots.push(spawn(s, api, true));
    return s;
  },
  tick(s, tap, api) {
    s.t++;
    for (let i = 0; i < s.dots.length; i++) {
      const d = s.dots[i];
      d.x += d.inside ? s.dx : -s.dx; d.y += d.inside ? s.dy : -s.dy; d.life--;
      if (d.life <= 0 || d.x < 0 || d.y < 0 || d.x > 127 || d.y > 127) s.dots[i] = spawn(s, api, false);
    }
    if (tap && s.pick === 0 && s.t > 20) {
      const q = (tap.x - s.cx) * (tap.x - s.cx) + (tap.y - s.cy) * (tap.y - s.cy);
      s.pick = q <= s.r * s.r ? 1 : -1;
    }
  },
  draw(s, g) {
    g.cls(0);
    for (const d of s.dots) g.pset(d.x, d.y, 1);
    if (s.pick !== 0 || s.t >= 180) g.ring(s.cx, s.cy, s.r, 4);          // over: the patch was here
    if (s.t > 20) g.frame(4);
  },
  verdict(s) { return s.pick; },
};
function spawn(s, api, first) {
  const x = api.rnd() * 127, y = api.rnd() * 127;
  const inside = (x - s.cx) * (x - s.cx) + (y - s.cy) * (y - s.cy) <= s.r * s.r;
  return { x, y, inside, life: first ? 1 + api.irnd(14) : 8 + api.irnd(8) };
}
