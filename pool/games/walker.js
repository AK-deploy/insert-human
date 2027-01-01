// Walker. Four clouds of dots. In one, the dots are the joints of a person walking.
// In the others the same dots are shuffled. Tap the person.
// Root: seeing a body in a few moving points (Johansson, 1973).
export default {
  meta: { id: 'walker', name: 'Walker', say: 'One of these is a person walking. Tap it.', ticks: 210, born: 'bodies, 1973' },
  init(api) {
    const who = api.irnd(4), figs = [];
    for (let f = 0; f < 4; f++) {
      const offs = [];
      for (let j = 0; j < 11; j++) offs.push(f === who ? [0, 0] : [(api.rnd() - 0.5) * 30, (api.rnd() - 0.5) * 34]);
      figs.push({ offs, flip: api.rnd() < 0.5 ? -1 : 1, phase: api.rnd() * Math.TAU });
    }
    return { who, figs, t: 0, pick: -2 };
  },
  tick(s, tap) {
    s.t++;
    if (tap && s.pick === -2 && s.t > 25) s.pick = (tap.x < 64 ? 0 : 1) + (tap.y < 64 ? 0 : 2);
  },
  draw(s, g) {
    g.cls(0);
    for (let f = 0; f < 4; f++) {
      const fig = s.figs[f], cx = 32 + (f % 2) * 64, cy = 40 + ((f / 2) | 0) * 64;
      const pts = joints(fig.phase + (s.t * Math.TAU) / 34), rest = joints(0);
      for (let j = 0; j < 11; j++) {
        // a shuffled figure keeps each joint's own movement and loses where the joint belongs
        const bx = fig.offs[j][0] === 0 && fig.offs[j][1] === 0 ? pts[j][0] : fig.offs[j][0] + (pts[j][0] - rest[j][0]);
        const by = fig.offs[j][0] === 0 && fig.offs[j][1] === 0 ? pts[j][1] : fig.offs[j][1] + 12 + (pts[j][1] - rest[j][1]);
        g.rect(cx + fig.flip * bx - 1, cy + by - 1, 2, 2, 1);
      }
    }
    g.rect(63, 0, 1, 128, 3); g.rect(0, 63, 128, 1, 3);
    if (s.pick !== -2 || s.t >= 210) {                                    // over: the person was in this quarter
      const x = (s.who % 2) * 64 + 4, y = ((s.who / 2) | 0) * 64 + 4;
      g.rect(x, y, 56, 1, 4); g.rect(x, y + 55, 56, 1, 4); g.rect(x, y, 1, 56, 4); g.rect(x + 55, y, 1, 56, 4);
    }
    if (s.t > 25) g.frame(4);
  },
  verdict(s) { return s.pick === -2 ? 0 : s.pick === s.who ? 1 : -1; },
};
// Eleven joints of a side-on walker: head, shoulder, 2 elbows, 2 wrists, hip, 2 knees, 2 ankles.
function joints(p) {
  const bob = -1.2 * Math.abs(Math.sin(p)), hip = [0, bob], sh = [1, bob - 15], out = [[1.5, bob - 21], sh];
  for (let side = 0; side < 2; side++) {                      // arms swing against the legs
    const q = p + side * Math.PI, ua = -0.55 * Math.sin(q), fa = ua + 0.35 + 0.3 * Math.max(0, Math.sin(q));
    const el = [sh[0] + 7 * Math.sin(ua), sh[1] + 7 * Math.cos(ua)];
    out.push(el, [el[0] + 7 * Math.sin(fa), el[1] + 7 * Math.cos(fa)]);
  }
  out.push(hip);
  for (let side = 0; side < 2; side++) {
    const q = p + side * Math.PI, th = 0.5 * Math.sin(q), shk = th - 1.0 * Math.max(0, Math.sin(q - 0.9));
    const kn = [hip[0] + 9 * Math.sin(th), hip[1] + 9 * Math.cos(th)];
    out.push(kn, [kn[0] + 9 * Math.sin(shk), kn[1] + 9 * Math.cos(shk)]);
  }
  // order: head, shoulder, elbow, wrist, elbow, wrist, hip, knee, ankle, knee, ankle
  return out;
}
