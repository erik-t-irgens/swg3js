// The windows painted on a hull's skin, cut out along the edge of their paint.
//
// Two of the game's fighters have no glass: their window is black paint on the same picture, and the same triangles, as the
// metal round it. To be seen through it has to be a part of its own, so its outline is read off the picture (where the dark
// paint ends, between two texels) and every triangle it crosses is cut along it. Nothing moves: each new point lies on the
// triangle it was cut from, with that triangle's own coordinates, colours and way of facing, so the hull looks to the last
// pixel as it did until the game draws the window clear. The part keeps its shader's name, for its paint, and is marked
// `window` in the model (glb.mjs), which the garage reads as it reads a hull's glass.

/**
 * The hulls that need it, by the name their model is saved under: the box the window lies in, in the converted model's own
 * space (metres, X to the left, Z to the nose), how dark its paint is (the greatest of a texel's three colours, 0 to 255), and
 * a place on the picture in each of its panes (shares of the picture's width and height; the two sides of a hull share one).
 * Only the patch of paint round such a place is a pane: the shade under a hull's edge can be as black as a window. Where the seams
 * of the metal are as dark as the panes, and would join them, `blue` is how much more blue than red a texel of the paint has; where its edge is
 * ragged, `smooth` is how far the outline may run from it, in texels.
 */
export const PAINTED_WINDOWS = {
  // The black canopy alone: the metal at its edge begins at 110, the paint ends near 60.
  naboo_starfighter_base: { min: [-0.6, 0.42, 1.08], max: [0.6, 1.4, 2.72], dark: 80, panes: [[0.633, 0.867]] },
  // Five panes a side between painted bars: the bars from 55 up, the black under 12, the shade beside the canopy from 14.
  vwing_body: { min: [-0.45, 1.15, 0.45], max: [0.45, 2.2, 1.98], dark: 20, panes: [[0.791, 0.467], [0.84, 0.504], [0.867, 0.426], [0.814, 0.594], [0.846, 0.574]] },
  // The T-47 among the speeders: grey-blue panes among grey metal, four a side, one on top, one before and one behind.
  snowspeeder: { min: [-1.3, 1.7, -1.3], max: [0.95, 2.7, 3.6], dark: 140, blue: 7, smooth: 2, panes: [[0.64, 0.039], [0.708, 0.039], [0.786, 0.039], [0.563, 0.021], [0.852, 0.142], [0.676, 0.393], [0.816, 0.41]] },
};

/** A brighter spot of fewer texels than this inside a pane is a speck of dirt on it, and goes with it. */
const SPECK = 60;

/** How far the outline may run from the paint's true edge once its small steps are taken out, in texels. */
const SMOOTH = 0.45;
/** Two points nearer than this are one, in texels; and in metres. */
const SAME = 1e-3;
const SAME_M = 1e-4;

/**
 * The outline of the dark paint inside a box of a repeating picture (texels, `x1` and `y1` not reached), as closed rings of
 * points: the places between two texels' middles where the paint crosses `dark` (and `blue`, where a row has it). Only patches
 * holding one of `panes` count.
 */
export function paintOutline(picture, box, dark, panes, { blue = null, smooth = SMOOTH } = {}) {
  const [x0, y0] = box;
  const w = box[2] - x0 + 2;
  const h = box[3] - y0 + 2;
  const at = (x, y) => {
    const u = (((x0 - 1 + x) % picture.width) + picture.width) % picture.width;
    const v = (((y0 - 1 + y) % picture.height) + picture.height) % picture.height;
    const i = 4 * (v * picture.width + u);
    const lit = Math.max(picture.rgba[i], picture.rgba[i + 1], picture.rgba[i + 2]);
    // A texel not blue enough counts as far over the edge as it lacks.
    return blue === null ? lit : Math.max(lit, dark + blue - (picture.rgba[i + 2] - picture.rgba[i]));
  };
  // The field: how much darker than the edge each texel is, above nought inside. The box's rim is outside, so every ring closes.
  const field = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) field[y * w + x] = x === 0 || y === 0 || x === w - 1 || y === h - 1 ? -dark : dark - at(x, y) || -1e-6;
  const marks = new Set(panes.map(([u, v]) => Math.floor(v * picture.height) * picture.width + Math.floor(u * picture.width)));
  const marked = (o) => marks.has((((y0 - 1 + ((o / w) | 0)) % picture.height + picture.height) % picture.height) * picture.width + (((x0 - 1 + (o % w)) % picture.width + picture.width) % picture.width));
  // Every patch of one kind, the dark or the light, that `drop` takes goes over to the other. The dark ones first, so that a
  // speck in a patch that is no pane is by then a part of the metal round it.
  const turn = (inside, drop) => {
    const seen = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || field[s] > 0 !== inside) continue;
      const patch = [s];
      seen[s] = 1;
      for (let k = 0; k < patch.length; k++) {
        const x = patch[k] % w;
        const y = (patch[k] / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
          const o = (y + dy) * w + x + dx;
          if (seen[o] || field[o] > 0 !== inside) continue;
          seen[o] = 1;
          patch.push(o);
        }
      }
      if (drop(patch)) for (const o of patch) field[o] = inside ? -1 : 1;
    }
  };
  turn(true, (patch) => !patch.some(marked));
  turn(false, (patch) => patch.length < SPECK);
  // Marching squares over the texels' middles, the inside kept on the left. A crossing is named by the grid edge it lies on.
  const next = new Map();
  const place = new Map();
  const cross = (a, b) => {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!place.has(key)) {
      const t = field[a] / (field[a] - field[b]);
      const ax = a % w;
      const ay = (a / w) | 0;
      place.set(key, [x0 - 0.5 + ax + ((b % w) - ax) * t, y0 - 0.5 + ay + (((b / w) | 0) - ay) * t]);
    }
    return key;
  };
  for (let y = 0; y + 1 < h; y++)
    for (let x = 0; x + 1 < w; x++) {
      const c = [y * w + x, y * w + x + 1, (y + 1) * w + x + 1, (y + 1) * w + x];
      const inn = c.map((o) => field[o] > 0);
      const n = inn.filter(Boolean).length;
      if (n === 0 || n === 4) continue;
      // Walking the square round, the line runs from where the walk leaves the paint to where it last came in.
      const out = [];
      const back = [];
      for (let k = 0; k < 4; k++) {
        if (inn[k] && !inn[(k + 1) % 4]) out.push([k, cross(c[k], c[(k + 1) % 4])]);
        if (!inn[k] && inn[(k + 1) % 4]) back.push([k, cross(c[k], c[(k + 1) % 4])]);
      }
      for (const [k, from] of out) {
        // Two corners of paint facing each other: each corner is cut off by itself.
        const to = back.length === 1 ? back[0][1] : back.find(([b]) => b === (k + 3) % 4)[1];
        next.set(from, to);
      }
    }
  const rings = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const ring = [];
    for (let k = start; next.has(k); ) {
      ring.push(place.get(k));
      const to = next.get(k);
      next.delete(k);
      k = to;
    }
    const slim = slimmed(ring, smooth);
    if (slim.length > 2) rings.push(slim);
  }
  return rings;
}

/** A closed ring without the points that lie within `smooth` of the line past them (Douglas and Peucker's way, from the ring's two farthest points). */
function slimmed(ring, smooth) {
  let far = 0;
  let most = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2;
    if (d > most) {
      most = d;
      far = i;
    }
  }
  const half = (a, b) => {
    // The points from a to b, b left out.
    let worst = smooth;
    let split = -1;
    const [ax, ay] = ring[a % ring.length];
    const [bx, by] = ring[b % ring.length];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i % ring.length];
      const d = Math.abs((px - ax) * (by - ay) - (py - ay) * (bx - ax)) / l;
      if (d > worst) {
        worst = d;
        split = i;
      }
    }
    return split < 0 ? [ring[a % ring.length]] : [...half(a, split), ...half(split, b)];
  };
  return [...half(0, far), ...half(far, ring.length)];
}

/** Whether a point lies in the paint the rings go round: rings within rings are holes. */
export function inPaint(rings, x, y) {
  let inside = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i];
      const [bx, by] = ring[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  return inside;
}

/** The two halves of a convex shape (points [x, y, ...weights]) either side of a line, or null where the line's own stretch does not run through its inside. */
function halves(shape, [x0, y0, x1, y1]) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy);
  if (l < SAME) return null;
  // How far each corner stands to the left of the line, and how far along it.
  const side = shape.map((p) => ((p[1] - y0) * dx - (p[0] - x0) * dy) / l);
  if (!side.some((s) => s > SAME) || !side.some((s) => s < -SAME)) return null;
  const left = [];
  const right = [];
  const met = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i];
    const b = shape[(i + 1) % shape.length];
    const s = side[i];
    const e = side[(i + 1) % shape.length];
    if (s >= -SAME) left.push(a);
    if (s <= SAME) right.push(a);
    if (Math.abs(s) <= SAME) met.push(((a[0] - x0) * dx + (a[1] - y0) * dy) / l);
    if ((s > SAME && e < -SAME) || (s < -SAME && e > SAME)) {
      const t = s / (s - e);
      const p = a.map((v, k) => v + (b[k] - v) * t);
      left.push(p);
      right.push(p);
      met.push(((p[0] - x0) * dx + (p[1] - y0) * dy) / l);
    }
  }
  const from = Math.max(0, Math.min(...met));
  const to = Math.min(l, Math.max(...met));
  return to - from > SAME ? [left, right] : null;
}

/** The corners of a flat shape, points lying on its sides among them, as triangles of the least length of side, none of them flat. */
function triangles(points) {
  const n = points.length;
  if (n === 3) return [[0, 1, 2]];
  const len = (i, j) => Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]);
  const area = (i, j, k) => (points[j][0] - points[i][0]) * (points[k][1] - points[i][1]) - (points[k][0] - points[i][0]) * (points[j][1] - points[i][1]);
  const way = Math.sign(points.reduce((s, _, i) => s + area(0, i, (i + 1) % n), 0));
  const cost = Array.from({ length: n }, () => new Float64Array(n));
  const cut = Array.from({ length: n }, () => new Int32Array(n));
  for (let gap = 2; gap < n; gap++)
    for (let i = 0; i + gap < n; i++) {
      const j = i + gap;
      cost[i][j] = Infinity;
      cut[i][j] = i + 1;
      for (let k = i + 1; k < j; k++) {
        const flat = area(i, k, j) * way <= SAME * SAME;
        const c = cost[i][k] + cost[k][j] + (flat ? 1e9 : len(i, k) + len(k, j) + len(i, j));
        if (c < cost[i][j]) {
          cost[i][j] = c;
          cut[i][j] = k;
        }
      }
    }
  const out = [];
  const walk = (i, j) => {
    if (j - i < 2) return;
    const k = cut[i][j];
    if (area(i, k, j) * way > SAME * SAME) out.push([i, k, j]);
    walk(i, k);
    walk(k, j);
  };
  walk(0, n - 1);
  return out;
}

/** A primitive's arrays that hold a row of numbers for each point, with how many numbers a row has. */
const ROWS = { positions: 3, normals: 3, uvs: 2, uvs2: 2, uvs3: 2, uvs4: 2, uvs5: 2, colors: 4 };

/**
 * Cut the painted window out of a mesh's shader groups (their positions as the archive has them, X not yet turned), by one row
 * of PAINTED_WINDOWS. `picture(shader)` gives the shader's base picture, `{ width, height, rgba }`, or null. The groups come
 * back with each window as a group of its own, `window: true`, straight after the one it was cut from; the very same groups
 * where there is no paint to cut.
 */
export function cutPaintedWindows(groups, row, picture, { flipX = true } = {}) {
  const sign = flipX ? -1 : 1;
  const inBox = (p) => sign * p[0] >= row.min[0] && sign * p[0] <= row.max[0] && p[1] >= row.min[1] && p[1] <= row.max[1] && p[2] >= row.min[2] && p[2] <= row.max[2];
  const point = (a, v) => [a[3 * v], a[3 * v + 1], a[3 * v + 2]];
  const spot = (p) => p.map((v) => Math.round(v / SAME_M)).join(',');
  // Points the cuts leave on a side two triangles share, by that side: its other triangle takes them too, wherever it is, or the
  // two would part by a hair there and the sky would twinkle through.
  const sides = new Map();
  const sideOf = (p, q) => {
    const a = spot(p);
    const b = spot(q);
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    return { key, turned: a >= b };
  };
  const works = [];
  groups.forEach((group, g) =>
    group.primitives.forEach((prim) => {
      const pic = prim.uvs ? picture(group.shader) : null;
      const count = prim.indices.length / 3;
      const work = { g, prim, cuts: new Map() };
      works.push(work);
      if (!pic) return;
      const texel = (v) => [prim.uvs[2 * v] * pic.width, prim.uvs[2 * v + 1] * pic.height];
      // The triangles of the box, and the piece of the picture they lie on.
      const taken = [];
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let t = 0; t < count; t++) {
        const v = [0, 1, 2].map((k) => prim.indices[3 * t + k]);
        const p = v.map((i) => point(prim.positions, i));
        if (!inBox([0, 1, 2].map((c) => (p[0][c] + p[1][c] + p[2][c]) / 3))) continue;
        taken.push(t);
        for (const i of v) {
          const [x, y] = texel(i);
          box[0] = Math.min(box[0], x);
          box[1] = Math.min(box[1], y);
          box[2] = Math.max(box[2], x);
          box[3] = Math.max(box[3], y);
        }
      }
      if (!taken.length) return;
      const rings = paintOutline(pic, [Math.floor(box[0]) - 2, Math.floor(box[1]) - 2, Math.ceil(box[2]) + 2, Math.ceil(box[3]) + 2], row.dark, row.panes, row);
      const lines = rings.flatMap((ring) => ring.map((p, i) => [...p, ...ring[(i + 1) % ring.length]]));
      for (const t of taken) {
        const v = [0, 1, 2].map((k) => prim.indices[3 * t + k]);
        const uv = v.map(texel);
        // Each point carries its share of the triangle's three corners.
        let pieces = [uv.map((p, k) => [...p, k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0])];
        for (const line of lines) pieces = pieces.flatMap((s) => halves(s, line) ?? [s]);
        const mid = (s) => [0, 1].map((c) => s.reduce((sum, p) => sum + p[c], 0) / s.length);
        const marked = pieces.map((shape) => ({ shape, window: inPaint(rings, ...mid(shape)) }));
        if (!marked.some((m) => m.window)) continue;
        work.cuts.set(t, marked);
        const p = v.map((i) => point(prim.positions, i));
        for (const { shape } of marked)
          for (const q of shape)
            for (let k = 0; k < 3; k++) {
              // On the side facing corner k: how far along it, by the share of the side's second corner.
              if (q[2 + k] > 1e-6 || q[2 + ((k + 1) % 3)] < 1e-6 || q[2 + ((k + 2) % 3)] < 1e-6) continue;
              const side = sideOf(p[(k + 1) % 3], p[(k + 2) % 3]);
              const share = side.turned ? q[2 + ((k + 1) % 3)] : q[2 + ((k + 2) % 3)];
              const list = sides.get(side.key) ?? [];
              const long = Math.hypot(...[0, 1, 2].map((c) => p[(k + 1) % 3][c] - p[(k + 2) % 3][c]));
              if (!list.some((s) => Math.abs(s - share) * long < SAME_M)) list.push(share);
              sides.set(side.key, list);
            }
      }
    }),
  );
  if (!works.some((w) => w.cuts.size)) return groups;

  const made = groups.map((group) => ({ metal: { ...group, primitives: [] }, window: { ...group, window: true, primitives: [] } }));
  for (const { g, prim, cuts } of works) {
    const rows = Object.keys(ROWS).filter((k) => prim[k]);
    const count = prim.indices.length / 3;
    const held = { false: writer(prim, rows), true: writer(prim, rows) };
    let touched = false;
    for (let t = 0; t < count; t++) {
      const v = [0, 1, 2].map((k) => prim.indices[3 * t + k]);
      const p = v.map((i) => point(prim.positions, i));
      const own = cuts.get(t) ?? null;
      // What its three sides hold from the cuts of the triangles beside it.
      const extra = [];
      for (let k = 0; k < 3; k++) {
        const side = sideOf(p[(k + 1) % 3], p[(k + 2) % 3]);
        for (const share of sides.get(side.key) ?? []) {
          const w = [0, 0, 0];
          w[(k + 2) % 3] = side.turned ? 1 - share : share;
          w[(k + 1) % 3] = 1 - w[(k + 2) % 3];
          extra.push(w);
        }
      }
      if (!own && !extra.length) {
        for (const i of v) held.false.old(i);
        continue;
      }
      touched = true;
      const flat = flattened(p);
      const lay = (w) => [0, 1].map((c) => w[0] * flat[0][c] + w[1] * flat[1][c] + w[2] * flat[2][c]);
      const shapes = own ?? [{ shape: [[0, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1]], window: false }];
      // Every point of the triangle once, in metres on its own plane, the shared sides' first, so both their triangles say them alike.
      const points = [];
      const same = (w) => {
        const q = lay(w);
        let i = points.findIndex((o) => Math.hypot(o.q[0] - q[0], o.q[1] - q[1]) < SAME_M);
        if (i < 0) i = points.push({ q, w }) - 1;
        return i;
      };
      for (const w of [[1, 0, 0], [0, 1, 0], [0, 0, 1], ...extra]) same(w);
      const rounds = shapes.map(({ shape, window }) => ({ window, round: shape.map((s) => same(s.slice(2))).filter((i, k, all) => i !== all[(k + 1) % all.length]) }));
      for (const { round, window } of rounds) {
        if (round.length < 3) continue;
        const full = round.flatMap((a, k) => {
          const b = round[(k + 1) % round.length];
          const A = points[a].q;
          const B = points[b].q;
          const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const on = [];
          points.forEach(({ q }, i) => {
            if (i === a || i === b) return;
            const along = ((q[0] - A[0]) * (B[0] - A[0]) + (q[1] - A[1]) * (B[1] - A[1])) / l;
            const off = Math.abs((q[0] - A[0]) * (B[1] - A[1]) - (q[1] - A[1]) * (B[0] - A[0])) / l;
            if (off < SAME_M && along > SAME_M && along < l - SAME_M) on.push([along, i]);
          });
          return [a, ...on.sort((m, n) => m[0] - n[0]).map((m) => m[1])];
        });
        const to = held[window];
        for (const tri of triangles(full.map((i) => points[i].q.map((c) => c * 1000)))) for (const k of tri) to.mixed(v, points[full[k]].w);
      }
    }
    if (!touched) {
      made[g].metal.primitives.push(prim);
      continue;
    }
    for (const [window, part] of [[false, made[g].metal], [true, made[g].window]]) {
      const got = held[window].done();
      if (got) part.primitives.push({ ...prim, ...got });
    }
  }
  return made.flatMap(({ metal, window }) => [metal, window]).filter((g) => g.primitives.length);
}

/** A triangle's three corners laid flat, in metres, turned the way it is wound. */
function flattened([a, b, c]) {
  const u = [0, 1, 2].map((k) => b[k] - a[k]);
  const v = [0, 1, 2].map((k) => c[k] - a[k]);
  const l = Math.hypot(...u) || 1;
  const along = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / l;
  const up = Math.sqrt(Math.max(0, v[0] * v[0] + v[1] * v[1] + v[2] * v[2] - along * along));
  return [[0, 0], [l, 0], [along, up]];
}

/** Gathers the points and corners of one new primitive: the old points as they were, and points mixed from a triangle's three. */
function writer(prim, rows) {
  const out = Object.fromEntries(rows.map((k) => [k, []]));
  const seen = new Map();
  const indices = [];
  const add = (key, value) => {
    let i = seen.get(key);
    if (i === undefined) {
      i = seen.size;
      seen.set(key, i);
      for (const k of rows) out[k].push(...value(k, ROWS[k]));
    }
    indices.push(i);
  };
  const old = (v) => add(`${v}`, (k, n) => Array.from(prim[k].subarray ? prim[k].subarray(n * v, n * v + n) : prim[k].slice(n * v, n * v + n)));
  return {
    old,
    mixed(v, w) {
      const whole = w.findIndex((s) => s > 1 - 1e-7);
      if (whole >= 0) return old(v[whole]);
      // Named by its corners and shares, so two pieces of one side share the point.
      const key = v.map((i, k) => [i, Math.round(w[k] * 1e6)]).filter(([, s]) => s).sort((a, b) => a[0] - b[0]).join(';');
      return add(key, (k, n) => {
        const got = Array.from({ length: n }, (_, c) => v.reduce((s, i, j) => s + prim[k][n * i + c] * w[j], 0));
        if (k === 'normals') {
          const l = Math.hypot(...got) || 1;
          return got.map((c) => c / l);
        }
        return k === 'colors' ? got.map(Math.round) : got;
      });
    },
    done() {
      if (!indices.length) return null;
      const made = Object.fromEntries(rows.map((k) => [k, new prim[k].constructor(out[k])]));
      return { ...made, indices: seen.size > 65535 ? Uint32Array.from(indices) : Uint16Array.from(indices) };
    },
  };
}
