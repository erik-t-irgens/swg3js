// What of a model's plating is too small for an outline: wires, cables, binders, antennas, masts, gun barrels, rails and pipes
// (`hullshapes.mjs` wraps what is left). Plain numbers and nothing imported: a release's converter carries this file.
//
// How it is told. Round each spot of the plating the piece it is of is followed a little way, and how broad it is there is its
// plating over twice its length: a plate's width, a rod's girth over two. A wing or a fin is broad one way and stays; a rod is
// narrow both ways. Narrow spots that hang together are a run. A whole piece of a model that is narrow all over is one. So is
// a stretch of a bigger piece, when it is long for its breadth and stands out of something far broader where it ends (the tip
// of a tapering nose does not), or is longer than any taper could be.
//
// Two kinds of run stay. One that lies on the hull all along (a panel, a strip of its side) adds nothing to an outline, and
// without it the hull has holes. And an arm, which holds up something that would hang in the air without it (a speeder bike's
// vanes, an engine on a strut). A line holds nothing up: it is far too long for its breadth, as a pod racer's cables are, and
// what is tied by lines alone stands apart. A knob on the end of a run (a muzzle, a mast's lamp) goes with it.

/** The rule's numbers: `broad` and `knob` are shares of the vehicle's longest side, `most` metres, `off` a share of a run's length, and the rest say how many times as broad. */
export const TRIM = {
  /** A run is no broader than this, both ways together: 0.29 m on a fighter of 16 m, where a gun's barrel comes to 0.1 to 0.25 and a strut with an engine on it to 0.5 and more; 7 cm on a speeder bike of 4 m. */
  broad: 0.018,
  /** ...and no broader than this in metres, on however big a ship: what is three metres through, as thick as a fighter's body, is a tower to whoever flies into it. */
  most: 5,
  /** How far the plating is followed from a spot: far enough that the very corner of a plate still reads as broad. */
  reach: 3.4,
  /** A stretch of a bigger piece is a run from this length on; anything shorter is a lump or a corner of it. */
  long: 5,
  /** A stretch of a bigger piece is a run only if what it stands out of is this much broader than a run may be; otherwise it is the end of a taper... */
  root: 1.6,
  /** ...unless it is this long, which no taper is (one of six degrees a side comes to twelve). */
  taper: 14,
  /** What is no farther from the hull than this lies on it: a run's top side is as far off as the run is thick, which is about its breadth... */
  lies: 1.5,
  /** ...and the run is hull while less than this share of it, and less than `long`, stands farther off. */
  off: 0.4,
  /** From this length on a run is a line and holds nothing up: a bike's arm comes to 18, a pod's cables to 46 and more. */
  line: 30,
  /** Something left hanging by the trim is a knob below this length, and goes with the run it was on. */
  knob: 0.045,
};

/**
 * The plating in triangles no side of which is longer than `most`, corners that stand in one place shared: `v` the corners of
 * each, `from` the triangle it was cut out of, `mid` its middle, `area`, and round each corner (`first`, `round`) its triangles.
 */
function cutFine(tris, most) {
  const at = [];
  const ids = new Int32Array(tris.length / 3);
  const seen = new Map();
  const near = most * 1e-3;
  for (let i = 0; i < ids.length; i++) {
    const key = `${Math.round(tris[i * 3] / near)},${Math.round(tris[i * 3 + 1] / near)},${Math.round(tris[i * 3 + 2] / near)}`;
    let id = seen.get(key);
    if (id === undefined) {
      id = at.length / 3;
      seen.set(key, id);
      at.push(tris[i * 3], tris[i * 3 + 1], tris[i * 3 + 2]);
    }
    ids[i] = id;
  }
  const halves = new Map();
  const half = (a, b) => {
    const key = Math.min(a, b) * 67108864 + Math.max(a, b);
    let m = halves.get(key);
    if (m === undefined) {
      m = at.length / 3;
      halves.set(key, m);
      for (let k = 0; k < 3; k++) at.push((at[a * 3 + k] + at[b * 3 + k]) / 2);
    }
    return m;
  };
  const far = (a, b) => (at[a * 3] - at[b * 3]) ** 2 + (at[a * 3 + 1] - at[b * 3 + 1]) ** 2 + (at[a * 3 + 2] - at[b * 3 + 2]) ** 2;
  const v = [];
  const from = [];
  for (let t = 0; t < ids.length / 3; t++) {
    const work = [ids[t * 3], ids[t * 3 + 1], ids[t * 3 + 2]];
    while (work.length) {
      const c = work.pop(), b = work.pop(), a = work.pop();
      if (a === b || b === c || a === c) continue;
      const ab = far(a, b), bc = far(b, c), ca = far(c, a);
      const top = Math.max(ab, bc, ca);
      // Two triangles that share a side longer than `most` both cut it at its middle, so they go on sharing corners.
      if (top <= most * most) {
        v.push(a, b, c);
        from.push(t);
      } else if (top === ab) {
        const m = half(a, b);
        work.push(a, m, c, m, b, c);
      } else if (top === bc) {
        const m = half(b, c);
        work.push(a, b, m, a, m, c);
      } else {
        const m = half(c, a);
        work.push(a, b, m, m, b, c);
      }
    }
  }
  const n = from.length;
  const mid = new Float64Array(n * 3);
  const area = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    const a = v[t * 3] * 3, b = v[t * 3 + 1] * 3, c = v[t * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) mid[t * 3 + k] = (at[a + k] + at[b + k] + at[c + k]) / 3;
    const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2];
    const wx = at[c] - at[a], wy = at[c + 1] - at[a + 1], wz = at[c + 2] - at[a + 2];
    area[t] = Math.sqrt((uy * wz - uz * wy) ** 2 + (uz * wx - ux * wz) ** 2 + (ux * wy - uy * wx) ** 2) / 2;
  }
  const first = new Int32Array(at.length / 3 + 1);
  for (const c of v) first[c + 1]++;
  for (let i = 1; i < first.length; i++) first[i] += first[i - 1];
  const put = first.slice();
  const round = new Int32Array(v.length);
  for (let i = 0; i < v.length; i++) round[put[v[i]]++] = Math.floor(i / 3);
  return { n, at, v: Int32Array.from(v), from: Int32Array.from(from), mid, area, first, round };
}

/** The triangles that share a corner with one (itself among them, and some more than once), handed to `each`. */
function beside(m, t, each) {
  for (let c = t * 3; c < t * 3 + 3; c++) for (let e = m.first[m.v[c]]; e < m.first[m.v[c] + 1]; e++) each(m.round[e]);
}
const apart = (m, a, b) => Math.sqrt((m.mid[a * 3] - m.mid[b * 3]) ** 2 + (m.mid[a * 3 + 1] - m.mid[b * 3 + 1]) ** 2 + (m.mid[a * 3 + 2] - m.mid[b * 3 + 2]) ** 2);
const areaOf = (m, list) => list.reduce((a, t) => a + m.area[t], 0);

/**
 * How broad the plating is round one triangle, followed as far as `reach` (`at`): its breadth, or `enough` where it is that at
 * least. After an answer of `enough`, `sameFor` names the triangles that would have seen all of what was seen, and so are as broad.
 */
function broadness(m) {
  const mark = new Int32Array(m.n);
  const list = new Int32Array(m.n);
  let turn = 0;
  let count = 0;
  let far = 0;
  const at = (s, reach, enough) => {
    turn++;
    let area = m.area[s];
    let end = s;
    count = 1;
    far = 0;
    list[0] = s;
    mark[s] = turn;
    const plenty = enough * 4 * reach;
    const take = (t) => {
      if (mark[t] === turn) return;
      mark[t] = turn;
      const d = apart(m, s, t);
      if (d > reach) return;
      list[count++] = t;
      area += m.area[t];
      if (d > far) {
        far = d;
        end = t;
      }
    };
    for (let i = 0; i < count && area < plenty; i++) beside(m, list[i], take);
    if (area >= plenty) return enough;
    let long = Math.sqrt(area);
    for (let i = 0; i < count; i++) long = Math.max(long, apart(m, list[i], end));
    return area / (2 * long);
  };
  const sameFor = (s, reach, each) => {
    for (let i = 0; i < count; i++) if (apart(m, s, list[i]) + far <= reach) each(list[i]);
  };
  return { at, sameFor };
}

/** Triangles for which `holds`, in lots that hang together by their corners. */
function lotsOf(m, holds) {
  const seen = new Uint8Array(m.n);
  const lots = [];
  for (let s = 0; s < m.n; s++) {
    if (seen[s] || !holds(s)) continue;
    const list = [s];
    seen[s] = 1;
    for (let i = 0; i < list.length; i++) {
      beside(m, list[i], (t) => {
        if (seen[t] || !holds(t)) return;
        seen[t] = 1;
        list.push(t);
      });
    }
    lots.push(list);
  }
  return lots;
}

/** How long a lot is along itself, however it bends: the way over its own triangles from one end to the other. */
function lengthOf(m, list) {
  const own = new Set(list);
  const away = new Map();
  const sweep = (s) => {
    away.clear();
    away.set(s, 0);
    let ring = [s];
    while (ring.length) {
      const next = new Set();
      for (const a of ring) {
        beside(m, a, (t) => {
          if (!own.has(t)) return;
          const d = away.get(a) + apart(m, a, t);
          if (d >= (away.get(t) ?? Infinity) - 1e-3 * d) return;
          away.set(t, d);
          next.add(t);
        });
      }
      ring = [...next];
    }
    let end = s;
    for (const [t, d] of away) if (d > away.get(end)) end = t;
    return end;
  };
  return away.get(sweep(sweep(list[0])));
}

/** The longest side of the box round some triangles' middles. */
function sizeOf(m, list) {
  let most = 0;
  for (let k = 0; k < 3; k++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const t of list) {
      lo = Math.min(lo, m.mid[t * 3 + k]);
      hi = Math.max(hi, m.mid[t * 3 + k]);
    }
    most = Math.max(most, hi - lo);
  }
  return most;
}

/** How far a triangle's middle stands from another triangle. */
function offFrom(m, t, o) {
  const px = m.mid[t * 3], py = m.mid[t * 3 + 1], pz = m.mid[t * 3 + 2];
  const [a, b, c] = [m.v[o * 3] * 3, m.v[o * 3 + 1] * 3, m.v[o * 3 + 2] * 3];
  let least = Infinity;
  let inside = true;
  const [ux, uy, uz] = [m.at[b] - m.at[a], m.at[b + 1] - m.at[a + 1], m.at[b + 2] - m.at[a + 2]];
  const [wx, wy, wz] = [m.at[c] - m.at[a], m.at[c + 1] - m.at[a + 1], m.at[c + 2] - m.at[a + 2]];
  const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
  for (const [i, j] of [[a, b], [b, c], [c, a]]) {
    const ex = m.at[j] - m.at[i], ey = m.at[j + 1] - m.at[i + 1], ez = m.at[j + 2] - m.at[i + 2];
    const dx = px - m.at[i], dy = py - m.at[i + 1], dz = pz - m.at[i + 2];
    if ((ey * dz - ez * dy) * nx + (ez * dx - ex * dz) * ny + (ex * dy - ey * dx) * nz < 0) inside = false;
    const f = Math.max(0, Math.min(1, (ex * dx + ey * dy + ez * dz) / (ex * ex + ey * ey + ez * ez || 1)));
    least = Math.min(least, (dx - ex * f) ** 2 + (dy - ey * f) ** 2 + (dz - ez * f) ** 2);
  }
  const n = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return inside && n > 0 ? Math.abs((px - m.at[a]) * nx + (py - m.at[a + 1]) * ny + (pz - m.at[a + 2]) * nz) / n : Math.sqrt(least);
}

/** Lots filed by where they are, to ask which stand within `near` of a triangle: `each` is handed another lot's number, once a call at most for each cell of space it is in. */
function filed(m, lots, near) {
  const cells = new Map();
  const cellOf = (t, k) => Math.floor(m.mid[t * 3 + k] / near) + 1000000;
  const keyOf = (x, y, z) => (x * 2097152 + y) * 2097152 + z;
  const small = (x) => x % 65536;
  lots.forEach((list, i) => {
    for (const t of list) {
      const key = keyOf(small(cellOf(t, 0)), small(cellOf(t, 1)), small(cellOf(t, 2)));
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = new Map()));
      const own = cell.get(i);
      if (own) own.push(t);
      else cell.set(i, [t]);
    }
  });
  return (t, wants, each, close = (o) => apart(m, t, o) <= near) => {
    const x = cellOf(t, 0), y = cellOf(t, 1), z = cellOf(t, 2);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const cell = cells.get(keyOf(small(x + dx), small(y + dy), small(z + dz)));
      if (!cell) continue;
      for (const [i, list] of cell) if (wants(i) && list.some(close)) each(i);
    }
  };
}

/** The narrow runs of a model's plating (`TRIM`): the triangles of each, how long and how broad it is, and whether it is a line. */
function runsOf(m, broad) {
  const { at, sameFor } = broadness(m);
  const reach = broad * TRIM.reach;
  // Narrow by a wide look; then, beside a narrow spot, by a close one: near the hull a wide look sees the hull, and a close one
  // follows the run down to its root.
  const narrow = new Int8Array(m.n).fill(-1);
  const follow = [];
  for (let s = 0; s < m.n; s++) {
    if (narrow[s] >= 0) continue;
    if (at(s, reach, broad) < broad) {
      narrow[s] = 1;
      follow.push(s);
    } else {
      narrow[s] = 0;
      sameFor(s, reach, (t) => (narrow[t] = 0));
    }
  }
  const asked = new Uint8Array(m.n);
  for (let i = 0; i < follow.length; i++) {
    beside(m, follow[i], (t) => {
      if (narrow[t] || asked[t]) return;
      asked[t] = 1;
      if (at(t, broad * 2, broad) >= broad) return;
      narrow[t] = 1;
      follow.push(t);
    });
  }
  const runs = [];
  for (const list of lotsOf(m, (t) => narrow[t] === 1)) {
    const area = areaOf(m, list);
    const long = Math.max(lengthOf(m, list), Math.sqrt(area) / 2);
    const across = area / (2 * long);
    if (across > TRIM.most) continue;
    let rim = 0;
    let root = 0;
    for (const s of list) {
      beside(m, s, (t) => {
        if (narrow[t]) return;
        rim++;
        root += at(t, reach, broad * TRIM.root * 1.2);
      });
    }
    if (rim && long < across * TRIM.taper && (long < across * TRIM.long || root / rim < broad * TRIM.root)) continue;
    runs.push({ list, long, across, line: long > across * TRIM.line });
  }
  return runs;
}

/**
 * What of a model's triangles (nine numbers each) an outline leaves out, the model being worn by a vehicle `side` metres long:
 * `gone`, a one for each triangle that goes, and `trimmed`, how many runs and knobs that is.
 */
export function trimOf(tris, side) {
  const broad = TRIM.broad * side;
  const m = cutFine(tris, broad * 0.9);
  const found = runsOf(m, broad);
  const ofRun = new Uint8Array(m.n);
  for (const r of found) for (const t of r.list) ofRun[t] = 1;
  const hull = lotsOf(m, (t) => !ofRun[t]);
  // A run that lies on the hull is hull.
  const onHull = filed(m, hull, broad);
  const runs = [];
  for (const r of found) {
    const off = areaOf(m, r.list.filter((t) => {
      let near = false;
      onHull(t, () => !near, () => (near = true), (o) => offFrom(m, t, o) <= r.across * TRIM.lies);
      return !near;
    })) / (2 * r.across);
    if (off < r.long * TRIM.off && off < r.across * TRIM.long) hull.push(r.list);
    else runs.push(r);
  }
  // Which pieces of the hull and which runs stand against one another: hull first, then the runs, by number.
  const all = [...hull, ...runs.map((r) => r.list)];
  const isRun = (i) => i >= hull.length;
  const met = all.map(() => new Set());
  const about = filed(m, all, broad);
  all.forEach((list, i) => {
    for (const t of list) about(t, (j) => j > i && !met[i].has(j), (j) => (met[i].add(j), met[j].add(i)));
  });
  // The hull's pieces by the body they are of, what is hung on it by lines being bodies of their own.
  const body = new Int32Array(hull.length).fill(-1);
  const bodies = [];
  for (let s = 0; s < hull.length; s++) {
    if (body[s] >= 0) continue;
    const list = [s];
    body[s] = bodies.length;
    for (let i = 0; i < list.length; i++) for (const j of met[list[i]]) if (!isRun(j) && body[j] < 0) {
      body[j] = bodies.length;
      list.push(j);
    }
    const plates = list.flatMap((i) => hull[i]);
    bodies.push({ list, plates, area: areaOf(m, plates), size: sizeOf(m, plates), knob: false });
  }
  const main = bodies.reduce((a, b) => (!a || b.area > a.area ? b : a), null);
  for (const b of bodies) b.knob = b !== main && b.size < TRIM.knob * side && b.list.some((i) => [...met[i]].some(isRun));
  // An arm: a run that stands against two bodies nothing else joins, or a few runs end to end that do.
  const group = bodies.map((_, i) => i);
  const top = (i) => (group[i] === i ? i : (group[i] = top(group[i])));
  const bodyOf = (i) => (isRun(i) || bodies[body[i]].knob ? -1 : body[i]);
  const arms = new Set();
  const spans = runs.map((r, k) => (r.line ? [] : [...new Set([...met[hull.length + k]].map(bodyOf))].filter((b) => b >= 0)));
  spans.forEach((s, k) => {
    if (s.length > 1) arms.add(hull.length + k);
  });
  for (const s of spans) for (const b of s) group[top(b)] = top(s[0]);
  bodies.forEach((b, own) => {
    if (b.knob || top(own) === top(bodies.indexOf(main))) return;
    const cameBy = new Map();
    const list = [];
    const step = (from, i) => {
      for (const j of met[i]) if (isRun(j) && !runs[j - hull.length].line && !cameBy.has(j)) {
        cameBy.set(j, from);
        list.push(j);
      }
    };
    for (const i of b.list) step(-1, i);
    for (let i = 0; i < list.length; i++) {
      const other = [...met[list[i]]].map(bodyOf).find((o) => o >= 0 && top(o) !== top(own));
      if (other === undefined) {
        step(list[i], list[i]);
        continue;
      }
      group[top(own)] = top(other);
      for (let j = list[i]; j >= 0; j = cameBy.get(j)) arms.add(j);
      break;
    }
  });
  const goes = [...runs.filter((_, k) => !arms.has(hull.length + k)).map((r) => r.list), ...bodies.filter((b) => b.knob).map((b) => b.plates)];
  // A triangle goes when most of it does.
  const left = new Float64Array(tris.length / 9);
  for (let t = 0; t < m.n; t++) left[m.from[t]] += m.area[t];
  for (const list of goes) for (const t of list) left[m.from[t]] -= 2 * m.area[t];
  return { gone: Uint8Array.from(left, (a) => (a < 0 ? 1 : 0)), trimmed: goes.length };
}
