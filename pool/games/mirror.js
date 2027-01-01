// Mirror. Six tiles of random specks. One tile is the same on its left and right. Tap it.
// Root: symmetry is seen at a glance (Barlow & Reeves, 1979).
export default {
  meta: { id: 'mirror', name: 'Mirror', say: 'One tile is a mirror image. Tap it.', ticks: 180, born: 'symmetry, 1979' },
  init(api) {
    const who = api.irnd(6), tiles = [];
    for (let k = 0; k < 6; k++) {
      const cells = [];
      for (let y = 0; y < 12; y++) {
        const row = [];
        for (let x = 0; x < 12; x++) row.push(api.rnd() < 0.5 ? 1 : 0);
        if (k === who) for (let x = 0; x < 6; x++) row[11 - x] = row[x];
        cells.push(row);
      }
      tiles.push(cells);
    }
    return { who, tiles, t: 0, pick: -2 };
  },
  tick(s, tap) {
    s.t++;
    if (tap && s.pick === -2 && s.t > 8) {
      for (let k = 0; k < 6; k++) {
        const ox = 7 + (k % 3) * 40, oy = 24 + ((k / 3) | 0) * 44;
        if (tap.x >= ox - 2 && tap.x < ox + 38 && tap.y >= oy - 2 && tap.y < oy + 38) s.pick = k;
      }
    }
  },
  draw(s, g) {
    g.cls(0);
    for (let k = 0; k < 6; k++) {
      const ox = 7 + (k % 3) * 40, oy = 24 + ((k / 3) | 0) * 44;
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (s.tiles[k][y][x]) g.rect(ox + x * 3, oy + y * 3, 3, 3, 1);
    }
    if (s.pick !== -2 || s.t >= 180) {                                    // over: this tile was the mirror image
      const x = 7 + (s.who % 3) * 40 - 2, y = 24 + ((s.who / 3) | 0) * 44 - 2;
      g.rect(x, y, 40, 1, 4); g.rect(x, y + 39, 40, 1, 4); g.rect(x, y, 1, 40, 4); g.rect(x + 39, y, 1, 40, 4);
    }
    if (s.t > 8) g.frame(4);
  },
  verdict(s) { return s.pick === -2 ? 0 : s.pick === s.who ? 1 : -1; },
};
