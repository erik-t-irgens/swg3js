// The simple outlines ships, speeders and pods meet walls and one another with: a few convex parts for each model file the
// packs already hold, written once beside them (`hull-shapes.json`) on the player's own machine. It reads no archive and
// converts nothing again; `src/vehicles/hullShapes.ts` is what the game reads it with, and `src/vehicles/hullWrap.ts` the wrap itself.
//
// How a model's parts are found: the physics engine's own splitter cuts its plating into many convex pieces, the pieces are
// joined two at a time, the pair whose joint wrap adds the least empty room first, and the answer is the fewest parts that
// still stand close enough, both ways: nine in ten points of the plating anybody can see from outside lie near the outline's
// face, and nine in ten points of the outline's face lie within twice as much of the plating (two gun barrels in one wrap are
// near its face, and the sheet of nothing between them is not near the guns). Near is `FIT.share` of the longest side of the vehicle the file
// belongs to, and never more than `FIT.most` metres. A hull no count brings so near keeps the count past which more stop paying.
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HULL_SHAPES_FILE, HULL_SHAPES_FORMAT, PART_CORNERS, depthIn, wrapOf } from '../../src/vehicles/hullWrap.ts';
import { mulMatrix, nodeMatrix, nodeStands, readGlbTriangles } from './navgrid.mjs';
import { readPictures, sizeBefore } from './pictureRecord.mjs';

/** What "close enough" is, and what the search may spend on it. */
export const FIT = {
  /** Of the vehicle's longest side, and the most metres it may ever be. */
  share: 0.03,
  most: 1,
  /** The share of the points that must lie so close. */
  points: 0.9,
  /** The most parts one model file may have, and a file shorter than this share of its ship (an engine, a gun): its nozzles are too little of the ship to pay for. */
  parts: 32,
  hung: 0.5,
  hungParts: 4,
  /** How many times as far the outline may stand out over empty air as the plating may stand from it: enough to keep two guns or two engines from being one wrap, and to let a rounded or ribbed hull have few parts. */
  empty: 2,
  /** A model no count brings close enough keeps the fewest parts that come within this much of the best it can do. */
  near: 1.15,
};
/**
 * How the engine's splitter is asked: coarsely, two ways, since where it cuts turns on how it is asked and one way often needs
 * half the parts of the other; finely (several times as slow) only for a model neither brings near enough; and as finely as is
 * any use for a whole hull even that does not (a gunboat then fits in twenty parts, a big transport in thirty).
 */
const SPLITS = [
  { concavity: 0.0025, resolution: 80, maxConvexHulls: 32 },
  { concavity: 0.01, resolution: 64, maxConvexHulls: 32 },
  { concavity: 0.0008, resolution: 160, maxConvexHulls: 64, last: true },
  { concavity: 0.0004, resolution: 256, maxConvexHulls: 128, last: true, whole: true },
];
/** The clips a model on a skeleton is posed by, the first it has: as it drives, since only what moves meets a wall (a speeder's wings are out, a walker is off its haunches). */
const DRIVES = ['run', 'loop_stand:speed2', 'walk', 'loop_stand:speed1', 'idle'];
/** A model with nothing in it longer than this is a mark, not a machine (a jetpack's, a speeder drawn all of light), metres. */
const NOTHING = 0.25;
/** An "on" picture (an engine's flame, a booster's): light, not plating. */
const isFlame = (file) => /_on\d?\.glb$/i.test(file);

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const longestSide = (b) => (b ? Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) : 0);

/** The box round some points (x, y, z each); null round none. */
function boxOver(p) {
  if (p.length < 3) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    if (p[i] < min[i % 3]) min[i % 3] = p[i];
    if (p[i] > max[i % 3]) max[i % 3] = p[i];
  }
  return { min, max };
}

/** Every model file a ship, a speeder, a pod or a shuttle is put together from, by its path under the converted content, with the ships that wear it. */
export function hullFiles(dir) {
  const out = new Map();
  const add = (file, ship) => {
    if (!out.has(file)) out.set(file, []);
    if (ship && !out.get(file).includes(ship)) out.get(file).push(ship);
  };
  for (const s of readJson(join(dir, 'ships/manifest.json'))?.ships ?? []) {
    add(`ships/${s.file}`, s);
    const take = (a) => {
      if (!a.on && !isFlame(a.file)) add(`ships/${a.file}`, s);
      for (const c of a.children ?? []) take(c);
    };
    for (const a of s.attachments ?? []) take(a);
    for (const slot of s.fit?.slots ?? []) for (const look of slot.looks ?? []) for (const p of look.parts ?? []) take(p);
  }
  // The gallery's vehicles, as the garage lists them (`garageGalleryRows`).
  const vehicles = readJson(join(dir, 'gallery/gallery.json'))?.sections?.find((s) => s.id === 'vehicles')?.items ?? [];
  for (const m of readJson(join(dir, 'gallery/manifest.json'))?.categories?.layout ?? []) if (vehicles.some((v) => v.model === m.id)) add(`gallery/${m.file}`);
  const travel = join(dir, 'travel');
  if (existsSync(travel)) for (const f of readdirSync(travel)) if (/\.glb$/i.test(f) && !/^rig_/i.test(f)) add(`travel/${f}`);
  return out;
}

/** How big each model file (`<pack>/<file>`) was as it was converted, which an outline is kept by: packing its pictures (`pack-pictures`) changes its size and no plate of it. */
function sizesIn(dir) {
  const records = new Map();
  return (name) => {
    const cut = name.indexOf('/');
    const pack = name.slice(0, cut);
    if (!records.has(pack)) records.set(pack, readPictures(join(dir, pack)));
    return sizeBefore(records.get(pack), name.slice(cut + 1), statSync(join(dir, name)).size);
  };
}

const UNMOVED = nodeMatrix({});

/** The corners of a model file's meshes' boxes and where its hardpoints stand, in the file's own frame: enough to hang it on a ship and say how big the ship is. */
function frameOf(file) {
  const buf = readFileSync(file);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
  const corners = [];
  const hardpoints = new Map();
  for (const [i, m] of nodeStands(json, json.scenes?.[json.scene ?? 0]?.nodes ?? [])) {
    const n = json.nodes[i];
    const hp = /^hp[:_]?(.+)$/i.exec(n.name ?? '')?.[1].toLowerCase();
    if (hp && !hardpoints.has(hp)) hardpoints.set(hp, m);
    for (const p of n.mesh !== undefined ? json.meshes[n.mesh].primitives : []) {
      const { min, max } = json.accessors[p.attributes.POSITION] ?? {};
      for (let c = 0; min && max && c < 8; c++) corners.push(mulMatrix(m, nodeMatrix({ translation: [c & 1 ? max[0] : min[0], c & 2 ? max[1] : min[1], c & 4 ? max[2] : min[2]] })));
    }
  }
  return { corners, hardpoints };
}

/** A manifest's place (x, y, z, then the turns about y, x and z in degrees) as a matrix, by the game's own rule (`applyPlace`, shipAssembly.ts). */
function placeMatrix([x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0]) {
  const half = (deg) => (deg * Math.PI) / 360;
  const about = (axis, a) => nodeMatrix({ rotation: [0, 1, 2].map((k) => (k === axis ? Math.sin(a) : 0)).concat(Math.cos(a)) });
  return [nodeMatrix({ translation: [-x, y, z] }), about(1, -half(yaw)), about(0, half(pitch)), about(2, -half(roll))].reduce(mulMatrix);
}

/**
 * The longest side of a ship with everything of its own hung on it, wings shut, metres. The game hangs parts with
 * `hangAttachments` (shipAssembly.ts), which is three's; a release's converter carries no three, so the same rule stands here
 * for the size alone, and `hullOutline.test.ts` holds the two together.
 */
export function shipSide(dir, ship) {
  const all = ship.attachments ?? [];
  const points = [];
  const stand = (frame, m) => {
    for (const c of frame.corners) points.push(...mulMatrix(m, c).slice(12, 15));
    return { frame, m };
  };
  const hull = stand(frameOf(join(dir, 'ships', ship.file)), UNMOVED);
  const hung = [];
  for (const a of all) {
    const on = a.parent === null || a.parent === undefined ? hull : hung[a.parent];
    const at = on && (a.hardpoint ? on.frame.hardpoints.get(a.hardpoint.toLowerCase()) : UNMOVED);
    const file = join(dir, 'ships', a.file);
    // A stand-in waits for a component of its slot, and is not hung when one is listed.
    const stoodFor = a.standInFor && all.some((o) => o.kind === 'component' && (o.slot === a.standInFor || o.slot?.startsWith(`${a.standInFor}_`)));
    hung.push(!at || a.on || isFlame(a.file) || stoodFor || !existsSync(file) ? null : stand(frameOf(file), mulMatrix(mulMatrix(on.m, at), a.place ? placeMatrix(a.place) : UNMOVED)));
  }
  return longestSide(boxOver(points));
}

/** Points spread evenly over some triangles (nine numbers each), the same ones every time. */
export function pointsOver(tris, count) {
  const n = tris.length / 9;
  const upTo = new Float64Array(n);
  let sum = 0;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    sum += Math.sqrt((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2);
    upTo[t] = sum;
  }
  let s = 7;
  const roll = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out = new Float64Array(count * 3);
  for (let i = 0, t = 0; i < count; i++) {
    const want = ((i + roll()) / count) * sum;
    while (t < n - 1 && upTo[t] < want) t++;
    let a = roll();
    let b = roll();
    if (a + b > 1) {
      a = 1 - a;
      b = 1 - b;
    }
    for (let k = 0, o = t * 9; k < 3; k++, o++) out[i * 3 + k] = tris[o] + a * (tris[o + 3] - tris[o]) + b * (tris[o + 6] - tris[o]);
  }
  return out;
}

/** The ways a point is looked out along, to say whether anybody outside could see it. */
const WAYS = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) WAYS.push([x, y, z].map((c) => c / Math.sqrt(x * x + y * y + z * z)));

/** A model's plating as the engine holds it: its nearest point to a place, and which of some points can be seen from outside. */
export function platingOf(R, tris) {
  const world = new R.World({ x: 0, y: 0, z: 0 });
  const mesh = world.createCollider(R.ColliderDesc.trimesh(Float32Array.from(tris), Uint32Array.from({ length: tris.length / 3 }, (_, i) => i), R.TriMeshFlags.MERGE_DUPLICATE_VERTICES | R.TriMeshFlags.DELETE_DEGENERATE_TRIANGLES));
  const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  return {
    free: () => world.free(),
    away(x, y, z) {
      const hit = mesh.projectPoint({ x, y, z }, false);
      return hit ? Math.sqrt((hit.point.x - x) ** 2 + (hit.point.y - y) ** 2 + (hit.point.z - z) ** 2) : 0;
    },
    seen(points, reach) {
      const out = [];
      for (let i = 0; i < points.length; i += 3) {
        for (const [x, y, z] of WAYS) {
          ray.origin = { x: points[i] + x * 0.01, y: points[i + 1] + y * 0.01, z: points[i + 2] + z * 0.01 };
          ray.dir = { x, y, z };
          if (mesh.castRay(ray, reach, true) >= 0) continue;
          out.push(points[i], points[i + 1], points[i + 2]);
          break;
        }
      }
      return Float64Array.from(out);
    },
  };
}

/** The value a share of a rising list lies under. */
export const shareOf = (sorted, share) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] : 0);

/** Points over the outer face of some wraps taken together: none that lies inside another of them. */
function outerFace(wraps, count) {
  const tris = [];
  for (const w of wraps) for (const c of w.tris) tris.push(w.corners[c * 3], w.corners[c * 3 + 1], w.corners[c * 3 + 2]);
  const all = pointsOver(tris, count);
  const out = [];
  for (let i = 0; i < all.length; i += 3) if (!wraps.some((w) => depthIn(w, all[i], all[i + 1], all[i + 2]) > 1e-3)) out.push(all[i], all[i + 1], all[i + 2]);
  return out;
}

/**
 * How far each of some points of the plating lies from the outer face of the wraps, nearest first: what the outline gets wrong
 * about it. The nearest place straight out through some face where that place is on the outer face, else the nearest of `outer`.
 */
export function standsUnder(wraps, points, outer) {
  const out = new Float64Array(points.length / 3);
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i], y = points[i + 1], z = points[i + 2];
    const depth = Math.max(...wraps.map((w) => depthIn(w, x, y, z)));
    if (depth <= 0) {
      out[i / 3] = -depth;
      continue;
    }
    let best = Infinity;
    for (let k = 0; k < outer.length; k += 3) best = Math.min(best, (outer[k] - x) ** 2 + (outer[k + 1] - y) ** 2 + (outer[k + 2] - z) ** 2);
    best = Math.sqrt(best);
    for (const w of wraps) {
      const f = w.planes;
      for (let k = 0; k < f.length; k += 4) {
        const e = f[k + 3] - (f[k] * x + f[k + 1] * y + f[k + 2] * z);
        if (Math.abs(e) >= best) continue;
        const qx = x + f[k] * e, qy = y + f[k + 1] * e, qz = z + f[k + 2] * e;
        if (depthIn(w, qx, qy, qz) < -1e-5 || wraps.some((o) => o !== w && depthIn(o, qx, qy, qz) > 1e-3)) continue;
        best = Math.abs(e);
      }
    }
    out[i / 3] = best;
  }
  return out.sort();
}

/** How well some wraps stand for a plating, in metres: half of its seen points and nine in ten lie this near the outline, the worst this far, and nine in ten of the outline's own face stands this near the plating. */
export function fitOf(wraps, plating, points, count = 1500) {
  const outer = outerFace(wraps, count);
  const under = standsUnder(wraps, points, outer);
  const over = [];
  for (let i = 0; i < outer.length; i += 3) over.push(plating.away(outer[i], outer[i + 1], outer[i + 2]));
  over.sort((a, b) => a - b);
  return [shareOf(under, 0.5), shareOf(under, FIT.points), shareOf(under, 1), shareOf(over, FIT.points)];
}

function roomIn(w) {
  let v = 0;
  const p = w.corners;
  for (let t = 0; t < w.tris.length; t += 3) {
    const [a, b, c] = [w.tris[t] * 3, w.tris[t + 1] * 3, w.tris[t + 2] * 3];
    const ax = p[a] - p[0], ay = p[a + 1] - p[1], az = p[a + 2] - p[2];
    const bx = p[b] - p[0], by = p[b + 1] - p[1], bz = p[b + 2] - p[2];
    const cx = p[c] - p[0], cy = p[c + 1] - p[1], cz = p[c + 2] - p[2];
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return Math.abs(v) / 6;
}

/** The engine's pieces joined two at a time down to one, the pair whose joint wrap adds the least empty room first: the wraps for every count. */
export function joinedDown(pieces, eps) {
  let list = pieces.map((p) => wrapOf(p, eps, 200)).filter(Boolean).map((w) => ({ w, room: roomIn(w), joins: new Map() }));
  const counts = new Map([[list.length, list.map((x) => x.w)]]);
  const joint = (a, b) => {
    let j = a.joins.get(b);
    if (!j) {
      const w = wrapOf([...a.w.corners, ...b.w.corners], eps, 200);
      const room = roomIn(w);
      j = { w, room, adds: room - a.room - b.room };
      a.joins.set(b, j);
    }
    return j;
  };
  while (list.length > 1) {
    let best = null;
    for (let i = 0; i < list.length; i++) {
      for (let k = i + 1; k < list.length; k++) {
        const j = joint(list[i], list[k]);
        if (!best || j.adds < best.j.adds) best = { j, a: list[i], b: list[k] };
      }
    }
    list = list.filter((x) => x !== best.a && x !== best.b);
    list.push({ w: best.j.w, room: best.j.room, joins: new Map() });
    counts.set(list.length, list.map((x) => x.w));
  }
  return counts;
}

/**
 * What an outline is judged by, in one number held against `near`: how far nine in ten of the plating's points stand from it,
 * or how far nine in ten of its own face stand from the plating, by `FIT.empty` more forgiving, whichever is worse (`fitOf`).
 */
export const offBy = (fit) => Math.max(fit[1], fit[3] / FIT.empty);
/** Which of two outlines that are not near enough is the nearer, the smaller number: by the plating first, and a quarter as much by the empty room. */
const farBy = (fit, near) => Math.max(near, fit[1]) + 0.25 * Math.max(near, fit[3] / FIT.empty);

/**
 * The fewest of some counts of wraps that stand near enough, both ways, or, where even the most of them does not, within
 * `FIT.near` of what that one comes to, each way by itself (a hull whose hollow nothing reaches is still held to its plating).
 * Every count is looked at, from one up, since one more part can as well come out worse; a quarter of the points says first
 * which are nowhere near.
 */
function fewest(counts, near, most, eps, plating, points) {
  const some = points.filter((_, i) => Math.floor(i / 3) % 4 === 0);
  const top = Math.min(most, Math.max(...counts.keys()));
  const at = (n) => counts.get(n).map((w) => wrapOf(w.corners, eps, PART_CORNERS));
  const last = { wraps: at(top) };
  last.fit = fitOf(last.wraps, plating, points);
  const under = last.fit[1] <= near ? near : last.fit[1] * FIT.near;
  const over = last.fit[3] <= near * FIT.empty ? near * FIT.empty : last.fit[3] * FIT.near;
  for (let n = 1; n < top; n++) {
    if (!counts.has(n)) continue;
    const wraps = at(n);
    const rough = fitOf(wraps, plating, some, 400);
    if (rough[1] > under * 1.2 || rough[3] > over * 1.2) continue;
    const fit = fitOf(wraps, plating, points);
    if (fit[1] <= under && fit[3] <= over) return { wraps, fit };
  }
  return last;
}

/** The simple parts of one model: the fewest that bring it within `near` metres both ways. Null for one with nothing to wrap. */
export function outlineOf(R, tris, near, most = FIT.parts) {
  const side = longestSide(boxOver(tris));
  if (!(side > 0.01)) return null;
  const eps = Math.min(near * 0.2, side * 0.003);
  const vertices = Float32Array.from(tris);
  const corners = Uint32Array.from({ length: tris.length / 3 }, (_, i) => i);
  const plating = platingOf(R, tris);
  const points = plating.seen(pointsOver(tris, 1500), side * 3);
  try {
    const whole = wrapOf(tris, eps, PART_CORNERS);
    if (!whole) return null;
    let answer = { wraps: [whole], fit: fitOf([whole], plating, points) };
    for (const { last, whole: hullOnly, ...split } of SPLITS) {
      const good = offBy(answer.fit) <= near;
      if ((good && (last || answer.wraps.length <= 2)) || (hullOnly && most <= FIT.hungParts)) break;
      const shape = R.ColliderDesc.convexDecomposition(vertices, corners, split)?.shape;
      const pieces = (shape?.shapes ?? (shape ? [shape] : [])).map((s) => s.vertices);
      if (!pieces.length) continue;
      const got = fewest(joinedDown(pieces, eps), near, most, eps, plating, points);
      // Of two that are near enough the one of fewer parts; else the nearer, unless it is hardly nearer.
      if (good ? offBy(got.fit) <= near && got.wraps.length < answer.wraps.length : offBy(got.fit) <= near || farBy(got.fit, near) < farBy(answer.fit, near) * 0.97) answer = got;
    }
    return answer;
  } finally {
    plating.free();
  }
}

const mm = (n) => Math.round(n * 1000) / 1000;

/** The triangles of one model file's own outside, posed as it drives: a portal hull's shell, every mesh of another. */
export function platesOf(file) {
  const { positions, cells } = readGlbTriangles(file, null, DRIVES);
  // A hull whose rooms are cells is its shell and whatever stands in no cell; the rooms are inside it.
  if (!cells.some((c) => c > 0)) return positions;
  const out = [];
  for (let t = 0; t < cells.length; t++) if (cells[t] <= 0) for (let k = 0; k < 9; k++) out.push(positions[t * 9 + k]);
  return Float32Array.from(out);
}

/**
 * Make (or bring up to date) the shapes file of some converted content. A model whose file has the size it had, wanted as
 * close as it was, keeps the parts it has. `to` writes it somewhere else than beside the packs; `only` (a piece of a file's
 * name, or an expression) looks at those models alone and leaves the rest of the file as it was.
 */
export async function makeHullShapes(dir, { to = join(dir, HULL_SHAPES_FILE), only = null, log = console.log } = {}) {
  const { default: R } = await import('@dimforge/rapier3d-compat');
  await R.init();
  const old = readJson(to);
  const kept = old?.format === HULL_SHAPES_FORMAT ? (old.shapes ?? {}) : {};
  const shapes = only ? { ...kept } : {};
  const wanted = (name) => !only || (typeof only === 'string' ? name.includes(only) : only.test(name));
  const tally = { files: 0, made: 0, parts: 0, short: 0, empty: 0, missing: 0 };
  const sides = new Map();
  const sizeOf = sizesIn(dir);
  const files = [...hullFiles(dir)].filter(([name]) => wanted(name)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  for (const [name, ships] of files) {
    const file = join(dir, name);
    if (!existsSync(file)) {
      tally.missing++;
      continue;
    }
    tally.files++;
    // How big the smallest ship that wears it is, with everything hung on it; a speeder or a pod is one file, its own size.
    for (const s of ships) if (!sides.has(s)) sides.set(s, shipSide(dir, s));
    const side = mm(ships.length ? Math.min(...ships.map((s) => sides.get(s))) : 0);
    const bytes = sizeOf(name);
    const had = kept[name];
    if (had?.bytes === bytes && had.side === side) {
      shapes[name] = had;
    } else {
      const tris = platesOf(file);
      const own = longestSide(boxOver(tris));
      const near = Math.min(FIT.most, (side || own) * FIT.share);
      const made = own > NOTHING ? outlineOf(R, tris, near, own < side * FIT.hung ? FIT.hungParts : FIT.parts) : null;
      shapes[name] = { bytes, side, near: mm(near), fit: made ? made.fit.map(mm) : [], parts: made ? made.wraps.map((w) => [...w.corners].map(mm)) : [] };
      tally.made++;
      if (tally.made % 50 === 0) log(`  ${tally.made} of ${files.length} made, at ${name}`);
    }
    const s = shapes[name];
    tally.parts += s.parts.length;
    if (!s.parts.length) tally.empty++;
    else if (offBy(s.fit) > s.near) tally.short++;
  }
  if (tally.files) {
    writeFileSync(`${to}.write`, JSON.stringify({ format: HULL_SHAPES_FORMAT, shapes }));
    renameSync(`${to}.write`, to);
  }
  return { ...tally, to, shapes };
}

/** What `status` says of the shapes file: why it wants making, or null when it is there and fits the packs. */
export function hullShapesWant(dir) {
  const files = hullFiles(dir);
  if (!files.size) return null;
  const file = readJson(join(dir, HULL_SHAPES_FILE));
  if (!file) return 'ships and speeders have no simple outlines yet, so each meets walls as one plain wrap';
  if (file.format !== HULL_SHAPES_FORMAT) return 'the outlines ships and speeders meet walls with were made by an older converter';
  let stale = 0;
  const sizeOf = sizesIn(dir);
  for (const name of files.keys()) if (existsSync(join(dir, name)) && file.shapes?.[name]?.bytes !== sizeOf(name)) stale++;
  return stale ? `${stale} ship or speeder models are newer than their simple outlines` : null;
}
