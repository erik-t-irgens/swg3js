// What stands between a ship's plates that another ship could fly into, and the one closed surface a very big ship is met by
// (`hullshapes.mjs` asks both). Plain numbers: the plating is handed in as the engine holds it (`platingOf`).
//
// The rule every outline keeps: a simple part never fills a gap that something else flies into. What flies is taken for a ball
// (`GAP.ball`), the smallest fighters there are, whichever way they lie in it. A place is one the ball's middle can be at when no
// plating is nearer to it than the ball's side is, and one it can get to when it comes there from outside by such places alone.
// An outline fills a gap where such a place lies deep in one of its parts: a pilot would stop dead in the air there.
//
// A few parts cannot keep that rule on a ship of half a mile, whose hollows are bigger than most ships. Such a hull has a shell
// as well: the surface that ball can touch, all round it and up into every hall and mouth it can get into, drawn as one closed
// surface whose outside is known, of as few triangles as stand close enough.
import { depthIn } from '../../src/vehicles/hullWrap.ts';

export const GAP = {
  /** The ball that stands for a fighter, metres from its middle to its side: an A-wing and a V-wing are eight to nine metres long and a TIE under eight wide. */
  ball: 4,
  /** How wide the grid of places is: a share of the ball for a ship of common size, a share of the longest side for a bigger one, and never so wide that a wall fits between two places. */
  fine: 0.2,
  share: 1 / 200,
  wide: 1.5,
  /** How many places an outline is asked at first; one that fills none of them is asked at all. */
  some: 20000,
};
export const SHELL = {
  /** How far a shell stands off the plating, metres: a plate as thin as paper has an inside then, and its two sides are apart. */
  off: 0.2,
  /** How far a shell may be moved to save triangles: this share of the longest side, and at most so many metres. */
  give: 1 / 400,
  most: 2,
};

/** The ball's grid over a box, with room for the ball to go all round it: `at(i, k)` is where its `i`th place stands along x, y or z (`k`). */
function gridOver({ min, max }) {
  const size = min.map((c, k) => max[k] - c);
  const cell = Math.min(GAP.ball * GAP.wide, Math.max(GAP.ball * GAP.fine, Math.max(...size) * GAP.share));
  const round = Math.ceil(GAP.ball / cell) + 1;
  return { cell, n: size.map((s) => Math.ceil(s / cell) + 1 + 2 * round), at: (i, k) => min[k] + (i - round) * cell };
}

/**
 * The places round a hull the ball can get to: `open[place]` is 2 there, 1 where it would fit and cannot get, 0 where plating is
 * too near. Asked a block at a time: one whose middle is far enough from the plating is open all over, one whose middle is deep
 * by it is shut all over, and any other is halved.
 */
export function placesRound(plating, box) {
  const { cell, n, at } = gridOver(box);
  const [nx, ny, nz] = n;
  const r = GAP.ball;
  const open = new Uint8Array(nx * ny * nz);
  const work = [[0, 0, 0, nx, ny, nz]];
  while (work.length) {
    const [x0, y0, z0, x1, y1, z1] = work.pop();
    const wide = [x1 - x0, y1 - y0, z1 - z0];
    const away = plating.away(at((x0 + x1 - 1) / 2, 0), at((y0 + y1 - 1) / 2, 1), at((z0 + z1 - 1) / 2, 2));
    const half = (cell / 2) * Math.sqrt((wide[0] - 1) ** 2 + (wide[1] - 1) ** 2 + (wide[2] - 1) ** 2);
    if (away - half >= r) {
      for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) open.fill(1, (x * ny + y) * nz + z0, (x * ny + y) * nz + z1);
      continue;
    }
    const long = wide.indexOf(Math.max(...wide));
    if (away + half < r || wide[long] === 1) continue;
    const mid = [x0, y0, z0][long] + (wide[long] >> 1);
    const [a, b] = [[x0, y0, z0, x1, y1, z1], [x0, y0, z0, x1, y1, z1]];
    a[long + 3] = mid;
    b[long] = mid;
    work.push(a, b);
  }
  // In from a corner of the box, which nothing stands near, from each place to the six beside it. The grid's own edge is open
  // all round, so a step off one side of it comes in at the other, in the open as well.
  const list = new Int32Array(open.length);
  let end = 0;
  const reach = (k) => {
    if (open[k] !== 1) return;
    open[k] = 2;
    list[end++] = k;
  };
  reach(0);
  for (let i = 0; i < end; i++) for (const step of [ny * nz, nz, 1]) {
    reach(list[i] + step);
    reach(list[i] - step);
  }
  return { open, n, at, cell };
}

/**
 * The gaps of a hull: `deepest(wraps)` says how deep in an outline the ball can still get, metres, nought where that is no more
 * than `slack` anywhere. `whole` is the one wrap round it all, outside which no outline reaches. A share of the places is asked
 * first, which is enough to see that an outline is no good: the depth told is then the deepest of those, and there may be deeper.
 */
export function gapsIn(plating, box, whole, slack) {
  let places = null;
  const find = () => {
    const { open, n, at } = placesRound(plating, box);
    const out = [];
    for (let k = 0; k < open.length; k++) {
      if (open[k] !== 2) continue;
      const z = k % n[2], y = ((k - z) / n[2]) % n[1], x = ((k - z) / n[2] - y) / n[1];
      if (depthIn(whole, at(x, 0), at(y, 1), at(z, 2)) > 0) out.push(at(x, 0), at(y, 1), at(z, 2));
    }
    return Float32Array.from(out);
  };
  // Too thin for the ball to be deep in it, whatever its shape.
  const none = Math.min(...box.min.map((c, k) => box.max[k] - c)) <= slack * 2;
  return {
    deepest(wraps) {
      if (none) return 0;
      places ??= find();
      let deep = slack;
      for (const step of [Math.max(1, Math.floor(places.length / 3 / GAP.some)), 1]) {
        for (let i = 0; i < places.length; i += step * 3) for (const w of wraps) deep = Math.max(deep, depthIn(w, places[i], places[i + 1], places[i + 2]));
        if (deep > slack) return deep;
      }
      return 0;
    },
  };
}

/**
 * The shell of a hull: the surface the ball can touch, closed, every triangle's outside the way its corners turn leftward
 * (`points` x, y, z each, `tris` corner numbers).
 */
export function shellRound(plating, box) {
  const { open, n, at, cell } = placesRound(plating, box);
  const step = [n[1] * n[2], n[2], 1];
  const placeOf = (k) => {
    const z = k % n[2], y = ((k - z) / n[2]) % n[1];
    return [at(((k - z) / n[2] - y) / n[1], 0), at(y, 1), at(z, 2)];
  };
  const known = new Map();
  const away = (k) => {
    if (!known.has(k)) known.set(k, plating.away(...placeOf(k)));
    return known.get(k);
  };
  // Between a place the ball gets to and one beside it that it does not, the surface passes once: the four cubes of the grid
  // round that edge are joined there, and each cube's corner is the middle of where its edges are crossed.
  const cubes = new Map();
  const sums = [];
  const cubeAt = (k) => {
    if (!cubes.has(k)) {
      cubes.set(k, sums.length / 4);
      sums.push(0, 0, 0, 0);
    }
    return cubes.get(k);
  };
  const quads = [];
  for (let k = 0; k < open.length; k++) {
    if (open[k] !== 2) continue;
    for (let a = 0; a < 3; a++) for (const side of [1, -1]) {
      const other = k + side * step[a];
      if (other < 0 || other >= open.length || open[other] === 2) continue;
      const p = placeOf(k);
      const mine = away(k);
      p[a] += side * cell * Math.min(1, Math.max(0, (mine - GAP.ball) / Math.max(1e-6, mine - away(other))));
      const low = side > 0 ? k : other;
      const [u, v] = [step[(a + 1) % 3], step[(a + 2) % 3]];
      const four = [low, low - u, low - u - v, low - v].map(cubeAt);
      for (const c of four) {
        for (let i = 0; i < 3; i++) sums[c * 4 + i] += p[i];
        sums[c * 4 + 3]++;
      }
      quads.push(side > 0 ? four.reverse() : four);
    }
  }
  // Those are where the ball's middle stops: from there to the plating it touches, but for a hand's breadth.
  const points = new Float64Array((sums.length / 4) * 3);
  for (let c = 0; c < sums.length / 4; c++) {
    const v = [0, 1, 2].map((i) => sums[c * 4 + i] / sums[c * 4 + 3]);
    const p = plating.nearest(...v);
    const l = Math.sqrt(v.reduce((s, x, i) => s + (x - p[i]) ** 2, 0)) || 1;
    for (let i = 0; i < 3; i++) points[c * 3 + i] = p[i] + ((v[i] - p[i]) * SHELL.off) / l;
  }
  const far = (i, j) => (points[i * 3] - points[j * 3]) ** 2 + (points[i * 3 + 1] - points[j * 3 + 1]) ** 2 + (points[i * 3 + 2] - points[j * 3 + 2]) ** 2;
  const tris = [];
  for (const [a, b, c, d] of quads) tris.push(...(far(a, c) <= far(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]));
  const long = Math.max(...box.min.map((c, k) => box.max[k] - c));
  return fewerTris(points, Int32Array.from(tris), Math.min(SHELL.most, long * SHELL.give));
}

/**
 * A closed surface of fewer triangles: edges are drawn together to one corner, the one that moves the surface least first, while
 * none moves it by more than `give` metres off the planes it stood for. It stays closed, and no triangle is turned over.
 */
export function fewerTris(points, tris, give) {
  const count = points.length / 3;
  const p = Float64Array.from(points);
  const t = Int32Array.from(tris);
  const live = new Uint8Array(t.length / 3).fill(1);
  const round = Array.from({ length: count }, () => []);
  // For each corner the planes that meet there, summed as one square of the distance to them (ten numbers), and their room.
  const q = new Float64Array(count * 10);
  const room = new Float64Array(count);
  const cross = (a, b, c) => {
    const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  for (let i = 0; i < live.length; i++) {
    const c = [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]];
    for (const v of c) round[v].push(i);
    const m = cross(...c);
    const l = Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2);
    if (!(l > 1e-9)) continue;
    const [x, y, z] = m.map((e) => e / l);
    const d = -(x * p[c[0] * 3] + y * p[c[0] * 3 + 1] + z * p[c[0] * 3 + 2]);
    const add = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (const v of c) {
      room[v] += l / 2;
      for (let k = 0; k < 10; k++) q[v * 10 + k] += (add[k] * l) / 2;
    }
  }
  const s = new Float64Array(10);
  const best = [0, 0, 0];
  /** What drawing `a` and `b` together costs, metres squared, and where to (`best`): an end, the middle, or the one place the planes agree on. */
  const cost = (a, b) => {
    for (let k = 0; k < 10; k++) s[k] = q[a * 10 + k] + q[b * 10 + k];
    let least = Infinity;
    const ask = (x, y, z) => {
      const e = s[0] * x * x + 2 * s[1] * x * y + 2 * s[2] * x * z + 2 * s[3] * x + s[4] * y * y + 2 * s[5] * y * z + 2 * s[6] * y + s[7] * z * z + 2 * s[8] * z + s[9];
      if (e >= least) return;
      least = e;
      best[0] = x;
      best[1] = y;
      best[2] = z;
    };
    const from = [p[a * 3], p[a * 3 + 1], p[a * 3 + 2]];
    const way = [p[b * 3] - from[0], p[b * 3 + 1] - from[1], p[b * 3 + 2] - from[2]];
    for (const f of [0, 0.5, 1]) ask(from[0] + way[0] * f, from[1] + way[1] * f, from[2] + way[2] * f);
    const all = room[a] + room[b];
    const [xx, xy, xz, xd, yy, yz, yd, zz, zd] = s;
    const c0 = yy * zz - yz * yz, c1 = xz * yz - xy * zz, c2 = xy * yz - xz * yy;
    const det = xx * c0 + xy * c1 + xz * c2;
    if (Math.abs(det) > 1e-4 * all ** 3) {
      const x = -(xd * c0 + yd * c1 + zd * c2) / det;
      const y = -(xd * c1 + yd * (xx * zz - xz * xz) + zd * (xy * xz - xx * yz)) / det;
      const z = -(xd * c2 + yd * (xy * xz - xx * yz) + zd * (xx * yy - xy * xy)) / det;
      // No farther off than the edge is long.
      const off = (x - from[0] - way[0] / 2) ** 2 + (y - from[1] - way[1] / 2) ** 2 + (z - from[2] - way[2] / 2) ** 2;
      if (off <= way[0] ** 2 + way[1] ** 2 + way[2] ** 2) ask(x, y, z);
    }
    return Math.max(0, least) / Math.max(all, 1e-9);
  };
  // The edges in a heap, the cheapest on top. One whose ends have been moved since it was filed is passed over.
  const turn = new Int32Array(count);
  const heap = [];
  const before = (i, j) => heap[i].c < heap[j].c;
  const swap = (i, j) => ([heap[i], heap[j]] = [heap[j], heap[i]]);
  const offer = (a, b) => {
    const c = cost(a, b);
    if (c > give * give) return;
    let i = heap.push({ c, a, b, turn: turn[a] + turn[b] }) - 1;
    for (let up = (i - 1) >> 1; i > 0 && before(i, up); up = (i - 1) >> 1) {
      swap(i, up);
      i = up;
    }
  };
  const take = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && before(k, m)) m = k;
        if (m === i) break;
        swap(m, i);
        i = m;
      }
    }
    return top;
  };
  for (let i = 0; i < live.length; i++) for (let e = 0; e < 3; e++) if (t[i * 3 + e] < t[i * 3 + ((e + 1) % 3)]) offer(t[i * 3 + e], t[i * 3 + ((e + 1) % 3)]);
  const gone = new Uint8Array(count);
  const beside = (v) => new Set(round[v].filter((i) => live[i]).flatMap((i) => [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]]).filter((o) => o !== v));
  /** Whether a corner moved to `best` turns over some triangle that stays. */
  const turnsOver = (v, other) => round[v].some((i) => {
    const c = [t[i * 3], t[i * 3 + 1], t[i * 3 + 2]];
    if (!live[i] || c.includes(other)) return false;
    const was = cross(...c);
    const keep = p.slice(v * 3, v * 3 + 3);
    p.set(best, v * 3);
    const now = cross(...c);
    p.set(keep, v * 3);
    const [lw, ln] = [was, now].map((m) => Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2));
    return lw > 1e-6 && (ln < 1e-6 || was[0] * now[0] + was[1] * now[1] + was[2] * now[2] < 0.3 * lw * ln);
  });
  while (heap.length) {
    const { a, b, turn: then } = take();
    if (gone[a] || gone[b] || then !== turn[a] + turn[b]) continue;
    // Closed still: the two may share only the two corners across their edge.
    const near = beside(a);
    let shared = 0;
    for (const o of beside(b)) if (near.has(o)) shared++;
    if (shared !== 2) continue;
    cost(a, b);
    if (turnsOver(a, b) || turnsOver(b, a)) continue;
    p.set(best, a * 3);
    for (let k = 0; k < 10; k++) q[a * 10 + k] += q[b * 10 + k];
    room[a] += room[b];
    gone[b] = 1;
    turn[a]++;
    for (const i of round[b]) {
      if (!live[i]) continue;
      const c = t.subarray(i * 3, i * 3 + 3);
      if (c.includes(a)) live[i] = 0;
      else {
        c[c.indexOf(b)] = a;
        round[a].push(i);
      }
    }
    round[a] = round[a].filter((i) => live[i]);
    round[b] = [];
    for (const o of beside(a)) offer(a, o);
  }
  const number = new Map();
  const outPoints = [];
  const outTris = [];
  for (let i = 0; i < t.length; i++) {
    if (!live[Math.floor(i / 3)]) continue;
    if (!number.has(t[i])) {
      number.set(t[i], number.size);
      outPoints.push(p[t[i] * 3], p[t[i] * 3 + 1], p[t[i] * 3 + 2]);
    }
    outTris.push(number.get(t[i]));
  }
  return { points: Float64Array.from(outPoints), tris: outTris };
}
