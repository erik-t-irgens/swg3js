// The simple outlines ships, speeders and pods meet walls and one another with: a few convex parts for each model file the
// packs already hold, written once beside them (`hull-shapes.json`) on the player's own machine. It reads no archive and
// converts nothing again; `src/vehicles/hullShapes.ts` is what the game reads it with, and `src/vehicles/hullWrap.ts` the wrap itself.
//
// How a model's parts are found: what is too small for an outline is left out first (wires, antennas, gun barrels:
// `hulltrim.mjs`), and all that follows is measured on the rest. The physics engine's own splitter cuts that into many convex
// pieces, the pieces are joined two at a time, the pair whose joint wrap adds the least empty room first, and the answer is the
// fewest parts that still stand close enough, both ways: nine in ten points of the plating anybody can see from outside lie
// near the outline's face, and nine in ten points of the outline's face lie within twice as much of the plating (two engines in
// one wrap are near its face, and the sheet of nothing between them is not near the engines). Near is `FIT.share` of the
// longest side of the vehicle the file belongs to, and never more than `FIT.most` metres. A hull no count brings so near keeps
// the count past which more stop paying. Some vehicles catch on walls by the notches between such parts: `SIMPLER` holds those
// to fewer by name, and says why.
//
// One thing comes before all of that: no part fills a gap that something else flies into (`hullgaps.mjs`). A hull is given the
// parts that takes, whatever `SIMPLER` says of it; and one no number of parts keeps open, or brings within `FIT.close` of what a
// pilot sees, has a shell as well, which is what smaller ships meet on it.
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUN_THIN, HULL_SHAPES_FILE, HULL_SHAPES_FORMAT, PART_CORNERS, depthIn, packShell, roomIn, wrapOf } from '../../src/vehicles/hullWrap.ts';
import { gapsIn, shellRound } from './hullgaps.mjs';
import { trimOf } from './hulltrim.mjs';
import { mulMatrix, nodeMatrix, nodeStands, readGlbTriangles } from './navgrid.mjs';

/** What "close enough" is, and what the search may spend on it. */
export const FIT = {
  /** Of the vehicle's longest side, and the most metres it may ever be. */
  share: 0.03,
  most: 1,
  /** The share of the points that must lie so close. */
  points: 0.9,
  /** The most parts one model file may have, and a file shorter than this share of its ship (an engine): its nozzles are too little of the ship to pay for. */
  parts: 32,
  hung: 0.5,
  hungParts: 4,
  /**
   * The most a hull with a shell may have. Its parts are then for walls and ships as big alone, and there many cost less than few:
   * a part is held against every house its box reaches, and the box of a big slanting one reaches a whole town.
   */
  shelledParts: 64,
  /**
   * How many times as far the outline may stand out over empty air as the plating may stand from it: little enough to keep two
   * engines from being one wrap, and enough to let a rounded or ribbed hull have few parts. A gap a fighter can get deeper than
   * this into an outline is one the outline fills.
   */
  empty: 2,
  /** A model no count brings close enough keeps the fewest parts that come within this much of the best it can do. */
  near: 1.15,
  /** What a ship others fly along may be out by, in metres on however big a hull: nine in ten points of its plating, and the worst of them. */
  close: [3, 10],
};
/**
 * The most parts a model may have, for vehicles that catch on walls, corners and doorways with all the parts their fit asks:
 * the parts are joined on, the way that shuts in the least empty room (`joinedTo`), so the vehicle stays as long, as wide and
 * as high as it was and only hollows fill. `whole` is one wrap round all of the vehicle that stands still and one round each
 * wing, joined where it is put together (`shutIn`, hullShapes.ts), for a notch between a hull and what hangs on it.
 *
 * A line stands if a vehicle that wears the model, flown at walls some four hundred times, came free in five more of a hundred
 * runs, or in three where that is a third of all that stuck: less is chance (`hullOutline.test.ts` holds each line to it). The
 * YT-2400, Grievous's starship, the yacht and the two Black Sun transports came near it and fell short.
 *
 * The number is the most, and gives way to gaps: where so few parts would fill one a fighter flies into, the model has the
 * fewest that do not, and a `whole` that would is passed over.
 *
 * Others stick and are not here, for what a simpler shape would cost. A fighter flies between the lower wings of the Lambda
 * shuttle, among the crates of the heavy freighter and into the hollows of the merchant cruisers: they would fill, and the
 * fewest parts that keep the shuttle and the freighter open stick as often as all of theirs. The Y-8 is then thrown at many
 * times its speed when it is let down on another. The wings of the X-wing and the B-wing turn, and one block round hull and
 * wings would stay where they no longer are.
 */
export const SIMPLER = [
  {
    why: 'panels or wings that stand apart, and hook a corner between them',
    files: { 'ships/tie_fighter.glb': 1, 'ships/tie_fighter_in.glb': 1, 'ships/tie_fighter_modified.glb': 1, 'ships/tie_interceptor.glb': 1, 'ships/tie_interceptor_imperial_guard.glb': 1, 'ships/tie_defender.glb': 1, 'ships/tie_aggressor.glb': 1, 'ships/tie_bomber_b.glb': 1, 'ships/vwing_wing_top.glb': 1, 'ships/vwing_wing_bottom.glb': 1, 'ships/snowspeeder_ship.glb': 1, 'ships/arc170_body.glb': 1, 'ships/a_havoc_nyms.glb': 1 },
  },
  {
    why: 'a pair of engines either side of the hull, a notch between each and the hull',
    files: { 'ships/twing_engine_01.glb': 1, 'ships/twing_engine_02.glb': 1, 'ships/naboo_engine_s01.glb': 1, 'ships/naboo_engine_s02.glb': 1 },
  },
  {
    why: 'a hull all steps, arms and boxes, which catch on an edge one after another',
    files: { 'ships/probe_droid_pod.glb': 4, 'ships/hutt_transport.glb': 6, 'ships/ykl37r.glb': 1, 'ships/ykl37r_npc.glb': 1, 'ships/ykl37r_engine_s01.glb': 1, 'ships/ykl37r_engine_s02.glb': 1, 'ships/vt49.glb': 2, 'ships/vt49_npc.glb': 2, 'gallery/enclosed_military_vehicle.glb': 1, 'gallery/swamp_speeder.glb': 1, 'gallery/mechno_chair.glb': 2, 'gallery/pv_ma3_mark_2_vehicle.glb': 1 },
  },
  {
    why: 'the notch is between the hull and what hangs on it',
    files: { 'ships/kse_firespray_body.glb': 'whole', 'ships/z95_body.glb': 'whole', 'ships/hutt_fighter_heavy_body_s01.glb': 'whole', 'ships/hutt_fighter_heavy_body_s03.glb': 'whole', 'ships/black_sun_fighter_light_body_s02.glb': 'whole', 'ships/black_sun_fighter_heavy_body_s01.glb': 'whole', 'ships/black_sun_fighter_heavy_body_s02.glb': 'whole', 'ships/kessel_mine_turret_main_s01.glb': 'whole' },
  },
];
/** What `SIMPLER` says of a model: the most parts it may have, or `whole`; nothing for one it does not name. */
export const simplerOf = (name) => SIMPLER.find(({ files }) => files[name])?.files[name];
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
      // What is hung to be lit (`on`: an engine's flame, a booster's) is light, not plating.
      if (!a.on) add(`ships/${a.file}`, s);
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
 * A ship put together: its hull and everything of its own hung on it, wings shut, each by its file, its matrix in the hull's
 * frame, and whether a gun or a wing that turns carries it. The game hangs parts with `hangAttachments` (shipAssembly.ts),
 * which is three's; a release's converter carries no three, so the same rule stands here, and `hullOutline.test.ts` holds the
 * two together.
 */
export function assembled(dir, ship) {
  const all = ship.attachments ?? [];
  const known = new Map();
  const stand = (name, m, gun, wing) => {
    const file = join(dir, 'ships', name);
    if (!known.has(file)) known.set(file, frameOf(file));
    return { name: `ships/${name}`, m, gun, wing, frame: known.get(file) };
  };
  const hull = stand(ship.file, UNMOVED, false, false);
  const hung = [];
  for (const a of all) {
    const on = a.parent === null || a.parent === undefined ? hull : hung[a.parent];
    const at = on && (a.hardpoint ? on.frame.hardpoints.get(a.hardpoint.toLowerCase()) : UNMOVED);
    // A stand-in waits for a component of its slot, and is not hung when one is listed.
    const stoodFor = a.standInFor && all.some((o) => o.kind === 'component' && (o.slot === a.standInFor || o.slot?.startsWith(`${a.standInFor}_`)));
    const not = !at || a.on || stoodFor || !existsSync(join(dir, 'ships', a.file));
    hung.push(not ? null : stand(a.file, mulMatrix(mulMatrix(on.m, at), a.place ? placeMatrix(a.place) : UNMOVED), on.gun || /^weapon/.test(a.slot ?? ''), on.wing || !!a.turn));
  }
  return [hull, ...hung.filter(Boolean)];
}

/** The longest side of a ship with everything of its own hung on it, wings shut, metres. */
export function shipSide(dir, ship) {
  return longestSide(boxOver(assembled(dir, ship).flatMap(({ m, frame }) => frame.corners.flatMap((c) => mulMatrix(m, c).slice(12, 15)))));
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
    nearest(x, y, z) {
      const { point } = mesh.projectPoint({ x, y, z }, false) ?? { point: { x, y, z } };
      return [point.x, point.y, point.z];
    },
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

/** The engine's pieces joined two at a time down to one, the pair whose joint wrap adds the least empty room first: the wraps for every count. */
function joinedDown(pieces, eps) {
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
/** Whether an outline will do for smaller ships to fly round: it fills no gap one fits in, and stands no further from the plating than `FIT.close`. */
export const flownRound = ({ fit, fills }) => !fills && fit[1] <= FIT.close[0] && fit[2] <= FIT.close[1];
/** Which of two outlines that are not near enough is the nearer, the smaller number: by the plating first, and a quarter as much by the empty room. */
const farBy = (fit, near) => Math.max(near, fit[1]) + 0.25 * Math.max(near, fit[3] / FIT.empty);

/**
 * The fewest of some counts of wraps that stand near enough, both ways, or, where even the most of them does not, within
 * `FIT.near` of what that one comes to, each way by itself (a hull whose hollow nothing reaches is still held to its plating).
 * Every count is looked at, from one up, since one more part can as well come out worse; a quarter of the points says first
 * which are nowhere near. One that fills a gap (`gaps`) will not do, unless the most parts of all fill one too.
 */
function fewest(counts, near, most, eps, plating, points, gaps) {
  const some = points.filter((_, i) => Math.floor(i / 3) % 4 === 0);
  const top = Math.min(most, Math.max(...counts.keys()));
  const at = (n) => counts.get(n).map((w) => wrapOf(w.corners, eps, PART_CORNERS));
  const last = { wraps: at(top) };
  last.fit = fitOf(last.wraps, plating, points);
  last.fills = gaps.deepest(last.wraps);
  const under = last.fit[1] <= near ? near : last.fit[1] * FIT.near;
  const over = last.fit[3] <= near * FIT.empty ? near * FIT.empty : last.fit[3] * FIT.near;
  for (let n = 1; n < top; n++) {
    if (!counts.has(n)) continue;
    const wraps = at(n);
    const rough = fitOf(wraps, plating, some, 400);
    if (rough[1] > under * 1.2 || rough[3] > over * 1.2) continue;
    const fit = fitOf(wraps, plating, points);
    if (fit[1] > under || fit[3] > over) continue;
    const fills = gaps.deepest(wraps);
    if (!fills || last.fills) return { wraps, fit, fills };
  }
  return last;
}

/** How many wraps `joinedTo` tries every grouping of: more is slow (nine into four is 7,770 ways), and what is alike has long been joined by then. */
const GROUPED = 8;

/**
 * Some wraps made `most`: joined in pairs until eight are left, and then the grouping of those that shuts in the least empty
 * room of all there are. Pairs alone, each the best at its turn, end with a joint nobody would make (a tower joined to the deck behind it).
 */
export function joinedTo(wraps, most) {
  const from = Math.max(most, Math.min(wraps.length, GROUPED));
  const list = joinedDown(wraps.map((w) => w.corners), 0).get(from);
  const known = new Map();
  const group = (mask) => {
    if (!known.has(mask)) {
      const w = wrapOf(list.flatMap((x, i) => (mask & (1 << i) ? [...x.corners] : [])), 0, 200);
      known.set(mask, { w, room: roomIn(w) });
    }
    return known.get(mask);
  };
  let best = null;
  const share = (i, groups) => {
    if (list.length - i < most - groups.length) return;
    if (i === list.length) {
      const room = groups.reduce((sum, mask) => sum + group(mask).room, 0);
      if (!best || room < best.room) best = { room, groups: [...groups] };
      return;
    }
    for (let g = 0; g <= groups.length && g < most; g++) {
      const was = groups[g];
      groups[g] = (was ?? 0) | (1 << i);
      share(i + 1, groups);
      if (was === undefined) groups.pop();
      else groups[g] = was;
    }
  };
  share(0, []);
  return best.groups.map((mask) => wrapOf(group(mask).w.corners, 0, PART_CORNERS));
}

/**
 * The simple parts of one model: the fewest that bring it within `near` metres both ways and fill no gap a fighter flies into,
 * or, where it is held to fewer (`atMost`, `SIMPLER`), the fewest from there up that will do for smaller ships (`flownRound`).
 * `fills` is how deep in them a fighter could still be, metres: nought, but for a hull no number of parts keeps open. Null for
 * one with nothing to wrap.
 *
 * A hull is asked about its gaps by itself, without what hangs on it, which errs on the open side: a hall whose walls hang there
 * as another model counts as open all round. (The whole ship is what a shell is made round, and what a `whole` is asked of.) And
 * `hung` says the model hangs on a hull: its gaps are not asked about at all, since what stands between a pair of engines is
 * most often the hull itself.
 */
export function outlineOf(R, tris, near, most = FIT.parts, atMost = Infinity, hung = false) {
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
    const gaps = hung ? { deepest: () => 0 } : gapsIn(plating, boxOver(tris), whole, near * FIT.empty);
    const judged = (wraps) => ({ wraps, fit: fitOf(wraps, plating, points), fills: gaps.deepest(wraps) });
    const enough = (a) => offBy(a.fit) <= near && !a.fills;
    let answer = judged([whole]);
    for (const { last, whole: hullOnly, ...split } of SPLITS) {
      const good = enough(answer);
      if ((good && (last || answer.wraps.length <= 2)) || (hullOnly && most <= FIT.hungParts)) break;
      const shape = R.ColliderDesc.convexDecomposition(vertices, corners, split)?.shape;
      const pieces = (shape?.shapes ?? (shape ? [shape] : [])).map((s) => s.vertices);
      if (!pieces.length) continue;
      const got = fewest(joinedDown(pieces, eps), near, most, eps, plating, points, gaps);
      // Of two that are near enough the one of fewer parts; else one that fills no gap, and of two alike in that the nearer, unless it is hardly nearer.
      const better = good ? enough(got) && got.wraps.length < answer.wraps.length : enough(got) || (!got.fills === !answer.fills ? farBy(got.fit, near) < farBy(answer.fit, near) * 0.97 : !got.fills);
      if (better) answer = got;
    }
    // Held to fewer: to so few as will still do for smaller ships, where the parts it has will.
    for (let n = atMost; n < answer.wraps.length; n++) {
      const held = judged(joinedTo(answer.wraps, n));
      if (flownRound(held) || !flownRound(answer)) return held;
    }
    return answer;
  } finally {
    plating.free();
  }
}

const mm = (n) => Math.round(n * 1000) / 1000;
/** The size of everything the ships whose body a model is have hung on them, bytes. */
const bytesHung = (dir, name, ships) => ships.filter((s) => name === `ships/${s.file}`).flatMap((s) => s.attachments ?? []).reduce((sum, a) => sum + (statSync(join(dir, 'ships', a.file), { throwIfNoEntry: false })?.size ?? 0), 0);
/** Whether a model's entry was made for the file as it is, for what hangs on it where that was looked at (`hungBytes`), and by what `SIMPLER` says of it today. */
function madeSo(dir, name, ships, entry) {
  return entry?.bytes === statSync(join(dir, name)).size && entry.simpler === simplerOf(name) && (entry.hungBytes === undefined || entry.hungBytes === bytesHung(dir, name, ships));
}

/** The triangles of one model file's own outside, posed as it drives: every mesh of it, but for the rooms of a hull that has them. */
export function platesOf(file) {
  const { positions, cells } = readGlbTriangles(file, null, DRIVES);
  // A hull whose rooms are cells is what stands in none of them; the rooms are inside it.
  if (!cells.some((c) => c > 0)) return positions;
  const out = [];
  for (let t = 0; t < cells.length; t++) if (cells[t] <= 0) for (let k = 0; k < 9; k++) out.push(positions[t * 9 + k]);
  return Float32Array.from(out);
}

/**
 * What of a model file is outlined: its plating (`platesOf`) without what is too small beside the vehicle that wears it, `side`
 * metres long (nought for a vehicle that is this one file, which is measured by itself), and `trimmed`, how many things were
 * (`trimOf`). `hull` says the file is a vehicle's own body, which is never trimmed to nothing, as a gun's can be.
 */
export function outlinedPlates(file, side, hull) {
  const tris = platesOf(file);
  const long = side || longestSide(boxOver(tris));
  const { gone, trimmed } = trimOf(tris, long);
  if (hull && !gone.includes(0)) return { plates: tris, side: long, trimmed: 0 };
  return { plates: tris.filter((_, i) => !gone[Math.floor(i / 9)]), side: long, trimmed };
}

/** Some corners (x, y, z each) carried by a matrix. */
function carried(points, m) {
  const out = new Float32Array(points.length);
  for (let i = 0; i + 2 < points.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = m[k] * points[i] + m[4 + k] * points[i + 1] + m[8 + k] * points[i + 2] + m[12 + k];
  return out;
}
/** The plating of a whole ship in its hull's frame, less what is too small beside it, piece by piece as they hang (`assembled`); `hull` is its body's, trimmed already. */
function shipPlates(dir, ship, hull) {
  const files = new Map([[`ships/${ship.file}`, hull]]);
  const side = shipSide(dir, ship);
  return assembled(dir, ship).map(({ name, m, gun, wing }) => {
    if (!files.has(name)) files.set(name, outlinedPlates(join(dir, name), side, false).plates);
    return { gun, wing, plates: carried(files.get(name), m) };
  });
}
/** Some lists of triangles as one. */
const allOf = (lists) => {
  const out = new Float32Array(lists.reduce((n, l) => n + l.length, 0));
  lists.reduce((at, l) => (out.set(l, at), at + l.length), 0);
  return out;
};

/**
 * Whether the one wrap a `whole` hull is shut in with what stands still on it (`shutIn`, hullShapes.ts) fills a gap a fighter
 * flies into. A gun is in the wrap when it is as thick as the game asks of one (`GUN_THIN`). The game asks that of each piece of
 * a gun, and leaves the smallest fittings out besides, so this wrap is the game's or a little bigger: where the two differ it
 * errs on the open side.
 */
function shutFills(R, dir, ship, hull, near) {
  const pieces = shipPlates(dir, ship, hull);
  const all = allOf(pieces.map((p) => p.plates));
  const box = boxOver(all);
  const thick = (p) => {
    const b = boxOver(p.plates);
    return !!b && Math.min(...b.min.map((c, k) => b.max[k] - c)) >= longestSide(box) * GUN_THIN;
  };
  const shut = wrapOf(allOf(pieces.filter((p) => !p.wing && (!p.gun || thick(p))).map((p) => p.plates)), 0, PART_CORNERS);
  const plating = platingOf(R, all);
  try {
    return gapsIn(plating, box, shut, near * FIT.empty).deepest([shut]) > 0;
  } finally {
    plating.free();
  }
}

/** The shell of a ship, everything that hangs on it in it, as its entry keeps it (`packShell`), with how far it stands from the plating, metres: half of it, nine in ten, the worst. */
function shellFor(R, dir, ship, hull) {
  const all = allOf(shipPlates(dir, ship, hull).map((p) => p.plates));
  const plating = platingOf(R, all);
  try {
    const shell = shellRound(plating, boxOver(all));
    const corners = shell.tris.flatMap((c) => [shell.points[c * 3], shell.points[c * 3 + 1], shell.points[c * 3 + 2]]);
    const face = pointsOver(corners, 6000);
    const off = [];
    for (let i = 0; i < face.length; i += 3) off.push(plating.away(face[i], face[i + 1], face[i + 2]));
    off.sort((a, b) => a - b);
    return { ...packShell(shell), off: [0.5, FIT.points, 1].map((s) => mm(shareOf(off, s))) };
  } finally {
    plating.free();
  }
}

/**
 * Make (or bring up to date) the shapes file of some converted content. A model whose file has the size it had, wanted as
 * close as it was and held to what the table says today, keeps the parts it has. `to` writes it somewhere else than beside the
 * packs; `only` (a piece of a file's name, or an expression) looks at those models alone and leaves the rest of the file as it was.
 */
export async function makeHullShapes(dir, { to = join(dir, HULL_SHAPES_FILE), only = null, log = console.log } = {}) {
  const { default: R } = await import('@dimforge/rapier3d-compat');
  await R.init();
  const old = readJson(to);
  const kept = old?.format === HULL_SHAPES_FORMAT ? (old.shapes ?? {}) : {};
  const shapes = only ? { ...kept } : {};
  const wanted = (name) => !only || (typeof only === 'string' ? name.includes(only) : only.test(name));
  const tally = { files: 0, made: 0, parts: 0, trimmed: 0, short: 0, simpler: 0, empty: 0, missing: 0, shells: 0, filled: 0 };
  const sides = new Map();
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
    const had = kept[name];
    const simpler = simplerOf(name);
    if (had?.side === side && madeSo(dir, name, ships, had)) {
      shapes[name] = had;
    } else {
      // The ships whose body it is, the least hung with things first: a shell is made round that one, so it stands nowhere another has nothing.
      const bodies = ships.filter((s) => name === `ships/${s.file}`).sort((a, b) => (a.attachments?.length ?? 0) - (b.attachments?.length ?? 0));
      const { plates, side: long, trimmed } = outlinedPlates(file, side, !ships.length || bodies.length > 0);
      const own = longestSide(boxOver(plates));
      const near = Math.min(FIT.most, long * FIT.share);
      const whole = simpler === 'whole' && !bodies.some((s) => shutFills(R, dir, s, plates, near));
      const atMost = simpler === 'whole' ? undefined : simpler;
      let made = own > NOTHING ? outlineOf(R, plates, near, own < side * FIT.hung ? FIT.hungParts : FIT.parts, atMost, ships.length > 0 && !bodies.length) : null;
      const shell = made && bodies.length && !flownRound(made) ? shellFor(R, dir, bodies[0], plates) : undefined;
      if (shell) made = outlineOf(R, plates, near, FIT.shelledParts, atMost);
      const hungBytes = shell || simpler === 'whole' ? bytesHung(dir, name, ships) : undefined;
      shapes[name] = { bytes: statSync(file).size, side, near: mm(near), trimmed, fit: made ? made.fit.map(mm) : [], fills: made?.fills ? mm(made.fills) : undefined, simpler, hungBytes, whole: whole || undefined, shell, parts: made ? made.wraps.map((w) => [...w.corners].map(mm)) : [] };
      tally.made++;
      if (tally.made % 50 === 0) log(`  ${tally.made} of ${files.length} made, at ${name}`);
    }
    const s = shapes[name];
    tally.parts += s.parts.length;
    tally.trimmed += s.trimmed;
    if (s.shell) tally.shells++;
    else if (s.fills) tally.filled++;
    if (simpler) tally.simpler++;
    else if (!s.parts.length) tally.empty++;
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
  for (const [name, ships] of files) if (existsSync(join(dir, name)) && !madeSo(dir, name, ships, file.shapes?.[name])) stale++;
  return stale ? `${stale} ship or speeder models are newer than their simple outlines, or are to have other ones` : null;
}
