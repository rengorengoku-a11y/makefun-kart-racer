// track.js — the three circuits: spline geometry, surfaces, shortcuts.
// A track is a closed Catmull-Rom loop sampled into points with tangents.
// Everything that asks "where am I on the lap, and am I on the road?"
// goes through nearestOnTrack(), which also knows the dirt shortcuts.

export const WORLD = { w: 2600, h: 1800 };
export const ROAD_HALF = 96;          // half the asphalt width, in pixels
export const SAMPLES = 720;           // spline samples per lap

export const TRACKS = [
  {
    id: 'vale', name: 'Verdant Vale GP', tagline: 'Meadows, a grandstand, and one cheeky dirt cut.',
    theme: { ground: '#6fae4e', ground2: '#5d9c40', road: '#4a4f5e', roadEdge: '#f4f1e6',
             kerbA: '#e33f4e', kerbB: '#f7f3e8', tree: '#2e6b34', treeTop: '#3f8a44',
             water: '#3f9fd8', sand: '#e8d29a', accent: '#ffd23f', dirt: '#9a6b42' },
    points: [[520,820],[520,470],[820,270],[1260,330],[1620,200],[2060,320],[2260,660],
             [2040,960],[2260,1260],[1900,1520],[1400,1410],[1090,1560],[650,1460],[390,1160]],
    // shortcut: a dirt chord between two lap fractions, cutting the east hairpin
    shortcuts: [{ from: 0.405, to: 0.505, half: 52 }],
    ponds: [[1050,760,210,130],[1750,1150,170,110]],
  },
  {
    id: 'dunes', name: 'Ember Dunes Circuit', tagline: 'Hot sand, tight esses, and an oasis cut.',
    theme: { ground: '#e0b96f', ground2: '#d3a856', road: '#5a4a42', roadEdge: '#fff3d6',
             kerbA: '#ff7a2f', kerbB: '#fff3d6', tree: '#7a8a3a', treeTop: '#93a848',
             water: '#35b6c9', sand: '#f2d894', accent: '#ff5d47', dirt: '#b98a52' },
    points: [[520,900],[620,520],[1050,380],[1350,640],[1700,420],[2130,520],[2240,900],
             [1900,1120],[2050,1460],[1550,1540],[1180,1280],[820,1500],[460,1300]],
    shortcuts: [{ from: 0.30, to: 0.395, half: 50 }],
    ponds: [[1330,980,190,120]],
  },
  {
    id: 'harbor', name: 'Moonlit Harbor Loop', tagline: 'Dusk docks, lanterns, and a pier-side cut.',
    theme: { ground: '#33506e', ground2: '#2a435e', road: '#3c4257', roadEdge: '#dfe9ff',
             kerbA: '#39c2d7', kerbB: '#eaf6ff', tree: '#1f4d4a', treeTop: '#2a6b62',
             water: '#1d6fa8', sand: '#8fa3b8', accent: '#ffd23f', dirt: '#6b5a49' },
    points: [[540,860],[560,460],[950,260],[1400,420],[1750,240],[2180,430],[2260,850],
             [1960,1080],[2140,1420],[1650,1550],[1250,1330],[850,1540],[470,1280]],
    shortcuts: [{ from: 0.565, to: 0.655, half: 50 }],
    ponds: [[1150,820,260,150],[1850,900,150,100]],
  },
];

/** Deterministic little RNG so scenery and screenshot scenes never change. */
export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled loop, item-box rows and shortcut segments for a track. */
export function buildTrack(def) {
  const pts = def.points, n = pts.length, samples = [];
  for (let i = 0; i < SAMPLES; i++) {
    const f = (i / SAMPLES) * n, k = Math.floor(f), t = f - k;
    const [x, y] = catmullRom(pts[(k - 1 + n) % n], pts[k % n], pts[(k + 1) % n], pts[(k + 2) % n], t);
    samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0 });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[i], b = samples[(i + 1) % SAMPLES], p = samples[(i - 1 + SAMPLES) % SAMPLES];
    const dx = b.x - p.x, dy = b.y - p.y, m = Math.hypot(dx, dy) || 1;
    a.tx = dx / m; a.ty = dy / m; a.nx = -a.ty; a.ny = a.tx;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const shortcuts = def.shortcuts.map(s => {
    const a = samples[Math.floor(s.from * SAMPLES)], b = samples[Math.floor(s.to * SAMPLES)];
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y, from: s.from, to: s.to, half: s.half };
  });
  const boxes = [];
  for (const frac of [0.045, 0.17, 0.30, 0.43, 0.56, 0.69, 0.82, 0.94]) {
    for (const lat of [-56, 0, 56]) {
      const s = samples[Math.floor(frac * SAMPLES)];
      boxes.push({ x: s.x + s.nx * lat, y: s.y + s.ny * lat, frac, active: true, timer: 0, spin: frac * 9 + lat });
    }
  }
  return { def, samples, length, shortcuts, boxes };
}

/** Point + heading at a lap fraction, offset sideways by `lat` pixels. */
export function sampleAt(track, frac, lat = 0) {
  const f = ((frac % 1) + 1) % 1;
  const s = track.samples[Math.floor(f * SAMPLES) % SAMPLES];
  return { x: s.x + s.nx * lat, y: s.y + s.ny * lat, angle: Math.atan2(s.ty, s.tx), s };
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return { d: Math.hypot(px - (ax + dx * t), py - (ay + dy * t)), t };
}

/**
 * Nearest lap fraction and road distance for a world point. Shortcut dirt
 * counts as road and reports progress interpolated along the cut, so taking
 * it genuinely advances your lap instead of confusing the counter.
 */
export function nearestOnTrack(track, x, y, hintFrac = null) {
  let best = { frac: 0, dist: Infinity, onRoad: false, onDirt: false };
  const step = hintFrac === null ? 2 : 1;
  const centre = hintFrac === null ? 0 : Math.floor((((hintFrac % 1) + 1) % 1) * SAMPLES);
  const span = hintFrac === null ? SAMPLES : 90;
  for (let k = -span; k <= span; k += step) {
    const i = (((centre + k) % SAMPLES) + SAMPLES) % SAMPLES;
    const s = track.samples[i], d = Math.hypot(x - s.x, y - s.y);
    if (d < best.dist) best = { frac: i / SAMPLES, dist: d, onRoad: d <= ROAD_HALF, onDirt: false };
  }
  for (const cut of track.shortcuts) {
    const { d, t } = distToSegment(x, y, cut.ax, cut.ay, cut.bx, cut.by);
    if (d <= cut.half && d < best.dist + 30) {
      best = { frac: cut.from + (cut.to - cut.from) * t, dist: d, onRoad: true, onDirt: true };
    }
  }
  return best;
}

/** Signed smallest difference between two lap fractions, in laps. */
export function fracDelta(from, to) {
  let d = to - from;
  while (d > 0.5) d -= 1;
  while (d < -0.5) d += 1;
  return d;
}
