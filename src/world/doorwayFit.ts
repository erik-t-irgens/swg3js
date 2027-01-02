// How each way out of a building is drawn so that nothing but its opening shows what lies on the other side.
//
// The portal renderer wipes the depth behind a doorway's polygon and draws the far side over whatever the polygon covers
// (`portalRender.ts`). That is right only where the polygon is the opening itself, and the files' polygons often are not: a city
// hall's stands a hand's breadth before the frames of its doors, a cantina's that much inside the room's own red frame, and the
// wall or frame just behind it was wiped with the rest, so the room hung outside its door and the street inside the frame; a theatre's lies
// in the wall's own plane and reaches a hand's breadth past its frame, where the world flickered through in splinters. The
// client, by all the files say, wiped nothing there: its walls hid what stood behind them whatever the polygon covered.
//
// So each way out is asked once, as its model is read, how far the near side's own faces reach behind its polygon: the shell's for an
// eye in the street, its room's for an eye in the room. Where there are any, the polygon is drawn as the inside of a shallow box that
// deep, open toward the eye (`doorwayShape`): every look through the polygon leaves that box by its back or by one of its sides, so none is lost
// from however near or aslant, and a face standing in the box is nearer than what the look leaves by and hides it. Where there are
// none the polygon is drawn as the file has it. A pane of glass whose picture is cut out is no wall: hidden behind the polygon it was never seen, and
// a box that brought it before the room would show what is left of its picture, in patches. A polygon of several panes (a freighter's nose, a round window bulging in its middle) has a
// box of the same kind, its back as many panes, each moved straight behind its own.
//
// A polygon several times as large as its opening, with the wall metres behind it, no box answers: it is cut to the opening
// (`DOORWAY_CUTS`), and that in the pack's own record, before anything reads it (`cutDoorways`). Whoever walks, flies or looks through that
// doorway, and the people who find their way by it, then ask one opening: where the file's polygon was left to the walking, a body that
// went into the rock beside the opening was in the room, whose floor is not there, and fell through the ground.
//
// And some are an opening from one side alone. A way out that stands in the middle of its room, the room going on behind it, is none for an eye in
// that room: two dungeons' halls are made so, and a square of bare sky hung across them. And a window to look out of whose glass is painted on a
// hull with no hole in it is none for an eye in the street: a freighter's nose, a wreck's bridge. From that side it is neither drawn nor passed by the camera.
//
// Pure, so a node test runs it over the real packs.
import type * as THREE from 'three';
import type { Portal } from './assetPack';

export type DoorwayPolygon = Pick<Portal, 'verts' | 'indices' | 'normal' | 'links' | 'passable'>;

/** What of a pack's record of a model is read and written here: its polygons as the file carries them, corners and the triangles between them. */
export interface DoorwayRecord {
  id: string;
  portals?: { v: number[][]; i: number[] }[];
}

/** The parts of a loaded model this reads. */
export interface DoorwayModel {
  primitives: readonly { geometry: THREE.BufferGeometry; material: THREE.Material; cell: number }[];
  portals: readonly DoorwayPolygon[];
}

export interface DoorwayFit {
  /** Per doorway, how deep a box it is drawn as for an eye in the street and for one in its room, metres; nought is the polygon as it is. */
  street: Float64Array;
  room: Float64Array;
  /** Per doorway, the sides it is no opening from: `SHUT_INSIDE` where its room goes on behind it, `SHUT_STREET` where the building's wall is whole behind it. */
  shut: Uint8Array;
}

/**
 * Which side of a doorway's plane an eye in the street stands on, as the sign of its distance along the normal: every way out of every
 * building of the game's has its normal pointing into its room (503 of 503, asked of the rooms' own faces).
 */
export const STREET_SIDE = -1;

/** What `DoorwayFit.shut` says of a doorway, added together: for an eye in its room it is not there, for one in the street it is not there. */
export const SHUT_INSIDE = 1;
export const SHUT_STREET = 2;

/** The box a doorway's wall or frame may stand in, metres: what stands farther behind than this is not its frame but the building's next wall. */
const DEEPEST = 0.65;
/** How far past the deepest face its box reaches, and how far outside the polygon's edge its sides stand, metres: a frame flush with the edge stands before them. */
const CLEAR = 0.03;
/** How far off its first triangle's plane a polygon's corner lies before it is one of several panes, metres. */
const FLAT = 0.05;
/** A face this near the polygon's own plane, before it or behind, lies in it, and flickers where the polygon is drawn over it. */
const IN_PLANE = 0.004;
/** The share of a doorway, or of its edge, that must be painted over before it is worth a box, and the share of its opening a box may cost. */
const WORTH = 0.01;
const WORTH_EDGE = 0.03;
const LOSS = 0.01;
/** The share of a way out behind which its room goes on, from which it stands in the room's middle. The two dungeons' have 67 and 100 in a hundred, and no other building's a fifth. */
const SHUT = 0.5;
/** The share of the looks in by a window that may pass every wall near it and the building may still prove whole: beside a nose some pass the hull altogether, and through an open window most pass. */
const PAST = 0.35;
/** How far behind a way out its room is looked for, metres. */
const BEHIND = 500;

/**
 * Ways out whose polygon is ours, by model and doorway, corners in the model's own frame, wound as the file's are. Echo Base's hangar: the
 * file's is 61 by 36 metres, the opening in the hangar's rock 42 by 15, and the ice round its mouth stands up to seven metres behind the plane, so a
 * strip of the hangar hung over the mouth seen from the snow, the snow showed through the rock beside it from the hangar, and whoever walked
 * into that rock was in the hangar with no floor under them. This is the opening and a little over, for looks aslant.
 */
export const DOORWAY_CUTS: Readonly<Record<string, Readonly<Record<number, readonly (readonly [number, number, number])[]>>>> = {
  echo_base_pob: { 1: [[214.7, 73.3, 607.3], [181, 73.3, 582.8], [181, 89.4, 582.8], [214.7, 89.4, 607.3]] },
};
/** How far off its doorway's own plane and box a cut's corner may lie, metres: a pack whose file is another keeps its own polygon. */
const CUT_SLACK = 0.3;

/** The looks a doorway is asked by: where the eye stands, in the polygon's own half-widths before it, to its side and over it. */
const EYES: readonly (readonly [number, number, number])[] = [[2, 0, 0.1], [2, 1.5, 0.2], [2, -1.5, 0.2], [5, 2, 0.5], [5, -2, 0.5], [1, 1.2, 0], [1, -1.2, 0], [1, 2.2, 0.3], [1, -2.2, 0.3]];
/** Points asked across a flat polygon and up it, and along each of its sides, a finger's breadth in from the edge (metres): a wall often lies under the edge alone. One of several panes is asked as many, shared out by their size. */
const ACROSS = 16;
const UP = 10;
const ALONG = 16;
const FINGER = 0.015;

/** How many of a model's triangles are read, and how many looks are sent, before the work pauses. */
const READ_AT_ONCE = 4096;
const LOOKS_AT_ONCE = 48;

/** Whether a doorway leads to the world outside. */
const isOut = (p: DoorwayPolygon): boolean => p.links.some((l) => l.from === 0 || l.to === 0);

/** Triangles, nine numbers each, whether each is drawn from both sides, and whether its picture has holes cut in it (a pane of glass, a grille, a leaf). */
interface Faces {
  t: Float64Array;
  both: Uint8Array;
  cut: Uint8Array;
}

/** The triangles near a doorway of the pieces `which` takes. */
function* near(model: DoorwayModel, which: (cell: number) => boolean, lo: readonly number[], hi: readonly number[]): Generator<void, Faces> {
  const t: number[] = [];
  const both: number[] = [];
  const cut: number[] = [];
  const v = new Float64Array(9);
  let read = 0;
  for (const p of model.primitives) {
    if (!which(p.cell) || p.material.transparent || p.material.userData.invisible) continue;
    const at = p.geometry.getAttribute('position');
    if (!at) continue;
    if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
    const b = p.geometry.boundingBox!;
    if (b.min.x > hi[0] || b.min.y > hi[1] || b.min.z > hi[2] || b.max.x < lo[0] || b.max.y < lo[1] || b.max.z < lo[2]) continue;
    const ix = p.geometry.index;
    const n = ix ? ix.count : at.count;
    for (let i = 0; i + 2 < n; i += 3) {
      if (++read % READ_AT_ONCE === 0) yield;
      for (let k = 0; k < 3; k++) {
        const q = ix ? ix.getX(i + k) : i + k;
        v[k * 3] = at.getX(q);
        v[k * 3 + 1] = at.getY(q);
        v[k * 3 + 2] = at.getZ(q);
      }
      let out = false;
      for (let a = 0; a < 3 && !out; a++) out = Math.min(v[a], v[a + 3], v[a + 6]) > hi[a] || Math.max(v[a], v[a + 3], v[a + 6]) < lo[a];
      if (out) continue;
      for (let k = 0; k < 9; k++) t.push(v[k]);
      // (Three's own number for both sides; its module is not loaded here.)
      both.push(p.material.side === 2 ? 1 : 0);
      cut.push(p.material.alphaTest > 0 ? 1 : 0);
    }
  }
  return { t: new Float64Array(t), both: new Uint8Array(both), cut: new Uint8Array(cut) };
}

/** Triangles as one eye sees them: what a look asks of each that does not change with the look (Moeller and Trumbore's test, the eye's half worked out), those that show that eye only their backs left out. All of them, or those with holes alone, or those without. */
function seenFrom({ t, both, cut }: Faces, e: readonly number[], holes?: boolean): Float64Array {
  const out = new Float64Array(both.length * 10);
  let n = 0;
  for (let i = 0, k = 0; k < both.length; i += 9, k++) {
    if (holes !== undefined && (cut[k] === 1) !== holes) continue;
    const ux = t[i + 3] - t[i];
    const uy = t[i + 4] - t[i + 1];
    const uz = t[i + 5] - t[i + 2];
    const vx = t[i + 6] - t[i];
    const vy = t[i + 7] - t[i + 1];
    const vz = t[i + 8] - t[i + 2];
    const sx = e[0] - t[i];
    const sy = e[1] - t[i + 1];
    const sz = e[2] - t[i + 2];
    // The face's normal, and how far before it the eye stands.
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const c = sx * nx + sy * ny + sz * nz;
    if (both[k] ? c === 0 : c <= 0) continue;
    out[n++] = nx;
    out[n++] = ny;
    out[n++] = nz;
    out[n++] = vy * sz - vz * sy;
    out[n++] = vz * sx - vx * sz;
    out[n++] = vx * sy - vy * sx;
    out[n++] = sy * uz - sz * uy;
    out[n++] = sz * ux - sx * uz;
    out[n++] = sx * uy - sy * ux;
    out[n++] = c;
  }
  return out.subarray(0, n);
}

/** How far along the look `d` the nearest of these stands, at `least` or farther; Infinity for none. */
function first(seen: Float64Array, dx: number, dy: number, dz: number, least: number): number {
  let best = Infinity;
  for (let i = 0; i < seen.length; i += 10) {
    const det = -(dx * seen[i] + dy * seen[i + 1] + dz * seen[i + 2]);
    const h = seen[i + 9] / det;
    if (!(h >= least && h < best)) continue;
    const a = (dx * seen[i + 3] + dy * seen[i + 4] + dz * seen[i + 5]) / det;
    if (a < 0 || a > 1) continue;
    const b = (dx * seen[i + 6] + dy * seen[i + 7] + dz * seen[i + 8]) / det;
    if (b < 0 || a + b > 1) continue;
    best = h;
  }
  return best;
}

/** Whether the point `p` of the polygon's plane lies in one of its triangles. */
function inPolygon(p: readonly number[], P: DoorwayPolygon, n: readonly number[]): boolean {
  for (let i = 0; i + 2 < P.indices.length; i += 3) {
    let left = 0;
    let right = 0;
    for (let k = 0; k < 3; k++) {
      const a = P.verts[P.indices[i + k]];
      const b = P.verts[P.indices[i + ((k + 1) % 3)]];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const ez = b.z - a.z;
      const wx = p[0] - a.x;
      const wy = p[1] - a.y;
      const wz = p[2] - a.z;
      const s = (ey * wz - ez * wy) * n[0] + (ez * wx - ex * wz) * n[1] + (ex * wy - ey * wx) * n[2];
      if (s > 0) left++;
      else right++;
    }
    if (left === 3 || right === 3) return true;
  }
  return false;
}

/** Whether a polygon is of several panes: one of its corners lies off its first triangle's plane. */
export function isBent(P: Pick<DoorwayPolygon, 'verts' | 'indices' | 'normal'>): boolean {
  const a = P.verts[P.indices[0]];
  return a !== undefined && P.verts.some((v) => Math.abs((v.x - a.x) * P.normal.x + (v.y - a.y) * P.normal.y + (v.z - a.z) * P.normal.z) > FLAT);
}

/** One pane's normal, its triangle the one at `i` of the polygon's indices, and twice its area. */
function paneAt(P: Pick<DoorwayPolygon, 'verts' | 'indices'>, i: number): { n: number[]; twice: number } {
  const a = P.verts[P.indices[i]];
  const b = P.verts[P.indices[i + 1]];
  const c = P.verts[P.indices[i + 2]];
  const e = [b.x - a.x, b.y - a.y, b.z - a.z];
  const g = [c.x - a.x, c.y - a.y, c.z - a.z];
  const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
  const twice = Math.hypot(n[0], n[1], n[2]);
  return { n: twice > 0 ? n.map((x) => x / twice) : n, twice };
}

/** The places a doorway is asked at, six numbers each: where, and the normal of the pane there. The first `whole` are spread over the polygon, the others along its edge. */
interface Places {
  at: number[];
  whole: number;
}

/** A flat polygon's: a grid over the whole, then its box's four sides, what lies outside the polygon left out. */
function placesOn(P: DoorwayPolygon, mid: readonly number[], u: readonly number[], w: readonly number[]): Places {
  const n = [P.normal.x, P.normal.y, P.normal.z];
  let a0 = Infinity;
  let a1 = -Infinity;
  let b0 = Infinity;
  let b1 = -Infinity;
  for (const v of P.verts) {
    const d = [v.x - mid[0], v.y - mid[1], v.z - mid[2]];
    const a = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
    const b = d[0] * w[0] + d[1] * w[1] + d[2] * w[2];
    a0 = Math.min(a0, a);
    a1 = Math.max(a1, a);
    b0 = Math.min(b0, b);
    b1 = Math.max(b1, b);
  }
  const at: number[] = [];
  const put = (a: number, b: number): void => {
    const p = [0, 1, 2].map((k) => mid[k] + u[k] * a + w[k] * b);
    if (inPolygon(p, P, n)) at.push(...p, ...n);
  };
  for (let i = 0; i < ACROSS; i++) for (let j = 0; j < UP; j++) put(a0 + ((a1 - a0) * (i + 0.5)) / ACROSS, b0 + ((b1 - b0) * (j + 0.5)) / UP);
  const whole = at.length / 6;
  for (let i = 0; i < ALONG; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / ALONG;
    const b = b0 + ((b1 - b0) * (i + 0.5)) / ALONG;
    put(a, b0 + FINGER);
    put(a, b1 - FINGER);
    put(a0 + FINGER, b);
    put(a1 - FINGER, b);
  }
  return { at, whole };
}

/** One of several panes': each pane asked by its share of the whole, then the outline, a finger's breadth in. */
function placesOnPanes(P: DoorwayPolygon): Places {
  const at: number[] = [];
  const panes: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: number[]; twice: number }[] = [];
  let all = 0;
  for (let i = 0; i + 2 < P.indices.length; i += 3) {
    const { n, twice } = paneAt(P, i);
    if (!(twice > 0)) continue;
    all += twice;
    panes.push({ a: P.verts[P.indices[i]], b: P.verts[P.indices[i + 1]], c: P.verts[P.indices[i + 2]], n, twice });
  }
  const put = (q: (typeof panes)[number], s: number, t: number): void => void at.push(q.a.x + (q.b.x - q.a.x) * s + (q.c.x - q.a.x) * t, q.a.y + (q.b.y - q.a.y) * s + (q.c.y - q.a.y) * t, q.a.z + (q.b.z - q.a.z) * s + (q.c.z - q.a.z) * t, ...q.n);
  for (const q of panes) {
    const m = Math.max(2, Math.round(Math.sqrt((2 * ACROSS * UP * q.twice) / all)));
    for (let i = 0; i < m; i++) for (let j = 0; i + j < m; j++) put(q, (i + 1 / 3) / m, (j + 1 / 3) / m);
  }
  const whole = at.length / 6;
  for (const q of panes)
    for (const [e, f, g] of [[q.a, q.b, q.c], [q.b, q.c, q.a], [q.c, q.a, q.b]]) {
      // An edge another pane stands at is no edge of the doorway.
      if (panes.some((o) => o !== q && [o.a, o.b, o.c].filter((v) => v.distanceTo(e) < 1e-3 || v.distanceTo(f) < 1e-3).length === 2)) continue;
      const l = e.distanceTo(f);
      const high = q.twice / l;
      for (let i = 0; i < ALONG; i++) {
        const s = (i + 0.5) / ALONG;
        const t = Math.min(0.5, FINGER / high);
        at.push(...(['x', 'y', 'z'] as const).map((k) => (e[k] + (f[k] - e[k]) * s) * (1 - t) + g[k] * t), ...q.n);
      }
    }
  return { at, whole };
}

/** How a doorway is looked at from the side `s` of its plane (1 its normal's, -1 the other): the places asked, and where the eyes stand. */
function viewOf(P: DoorwayPolygon, s: number): Places & { eyes: number[][] } {
  const bent = isBent(P);
  let n = [P.normal.x, P.normal.y, P.normal.z];
  if (bent) {
    // Of several panes, the way they face together.
    const sum = [0, 0, 0];
    for (let i = 0; i + 2 < P.indices.length; i += 3) {
      const q = paneAt(P, i);
      for (let k = 0; k < 3; k++) sum[k] += q.n[k] * q.twice;
    }
    const l = Math.hypot(sum[0], sum[1], sum[2]);
    if (l > 1e-6) n = sum.map((x) => x / l);
  }
  const mid = [0, 0, 0];
  for (const v of P.verts) {
    mid[0] += v.x / P.verts.length;
    mid[1] += v.y / P.verts.length;
    mid[2] += v.z / P.verts.length;
  }
  // Across the polygon and up it, in its own plane.
  const flat = Math.abs(n[1]) > 0.9;
  const l = flat ? 1 : Math.hypot(n[2], n[0]);
  const u = flat ? [1, 0, 0] : [n[2] / l, 0, -n[0] / l];
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  let size = 0;
  for (const v of P.verts) size = Math.max(size, Math.hypot(v.x - mid[0], v.y - mid[1], v.z - mid[2]));
  return { ...(bent ? placesOnPanes(P) : placesOn(P, mid, u, w)), eyes: EYES.map(([out, side, up]) => [0, 1, 2].map((k) => mid[k] + n[k] * s * size * out + u[k] * size * side + (k === 1 ? size * up : 0))) };
}

/** How deep a box one doorway wants for an eye on the side `s` of its plane, `mine` being the faces of the side the eye is on. */
function* depthOf(P: DoorwayPolygon, s: number, mine: Faces, far: Faces): Generator<void, number> {
  if (!mine.both.length) return 0;
  const { at, whole, eyes } = viewOf(P, s);
  // The deepest box there is: what stands past its back or its sides no box hides. A look aslant leaves by a side before it comes to what
  // stands beyond the polygon's own edge; a frame flush with the edge stands before that side.
  const deepBox = new Float64Array(doorwayShape(P, DEEPEST, s));
  const box = { t: deepBox, both: new Uint8Array(deepBox.length / 9), cut: new Uint8Array(deepBox.length / 9) };
  /** The deepest face met where it is painted over, metres behind the plane. */
  let deepest = -1;
  /** Looks that meet the far side first, where a face of the near side stands a little behind it, and those that meet glass of the near side: a box that deep would lose them. */
  const held: number[] = [];
  let looks = 0;
  let edge = 0;
  let edgeOver = 0;
  let gridOver = 0;
  for (const e of eyes) {
    const faces = seenFrom(mine, e, false);
    if (!faces.length) continue;
    const glass = seenFrom(mine, e, true);
    const beyond = seenFrom(far, e);
    const walls = seenFrom(box, e);
    for (let q = 0; q < at.length; q += 6) {
      if (q % (6 * LOOKS_AT_ONCE) === 0) yield;
      const dx = at[q] - e[0];
      const dy = at[q + 1] - e[1];
      const dz = at[q + 2] - e[2];
      const along = dx * at[q + 3] + dy * at[q + 4] + dz * at[q + 5];
      // A pane turned away from this eye is looked through from behind, if at all: others ask for it.
      if (along * s >= -1e-6) continue;
      // (A look is one long from the eye to the polygon, and this much of it is a metre behind the plane.)
      const metre = 1 / Math.abs(along);
      const hit = first(faces, dx, dy, dz, 1e-6);
      if (hit < 1 - IN_PLANE * metre) continue;
      const grid = q < whole * 6;
      if (grid) looks++;
      else edge++;
      const end = first(walls, dx, dy, dz, 1e-6);
      const pane = glass.length ? first(glass, dx, dy, dz, 1 - IN_PLANE * metre) : Infinity;
      if (pane < hit && pane < end) {
        if (grid) held.push((pane - 1) / metre);
        continue;
      }
      if (hit === Infinity || hit > end) continue;
      const deep = (hit - 1) / metre;
      if (first(beyond, dx, dy, dz, 1 - IN_PLANE * metre) < hit) {
        if (grid) held.push(deep);
        continue;
      }
      deepest = Math.max(deepest, deep, 0);
      if (grid) gridOver++;
      else edgeOver++;
    }
  }
  if (deepest < 0 || (gridOver < looks * WORTH && edgeOver < edge * WORTH_EDGE)) return 0;
  const back = Math.min(DEEPEST, deepest + CLEAR);
  let lost = 0;
  for (const h of held) if (h < back) lost++;
  return lost > looks * LOSS ? 0 : back;
}

/**
 * Whether the building's own wall is whole behind a window: of all the looks from the street that come to it, not one meets a room before the
 * wall. (So it is of seven hulls, a house that was one and a wreck, and of no other window there is.) `shell` and `room` are
 * the faces near it, which settle most; the whole model is asked for the looks that pass them.
 */
function* isWalled(P: DoorwayPolygon, model: DoorwayModel, shell: Faces, room: Faces): Generator<void, boolean> {
  const { at, eyes } = viewOf(P, STREET_SIDE);
  const past: { e: readonly number[]; d: number[] }[] = [];
  let looks = 0;
  for (const e of eyes) {
    const walls = seenFrom(shell, e, false);
    const rooms = seenFrom(room, e);
    for (let q = 0; q < at.length; q += 6) {
      if (q % (6 * LOOKS_AT_ONCE) === 0) yield;
      const d = [at[q] - e[0], at[q + 1] - e[1], at[q + 2] - e[2]];
      if ((d[0] * at[q + 3] + d[1] * at[q + 4] + d[2] * at[q + 5]) * STREET_SIDE >= -1e-6) continue;
      const hit = first(walls, d[0], d[1], d[2], 1e-6);
      looks++;
      if (first(rooms, d[0], d[1], d[2], 1) < hit) return false;
      if (hit === Infinity) past.push({ e, d });
    }
  }
  if (looks === 0 || past.length > looks * PAST) return false;
  const lo = [-Infinity, -Infinity, -Infinity];
  const hi = [Infinity, Infinity, Infinity];
  const whole = yield* near(model, (c) => c === 0, lo, hi);
  const all = yield* near(model, (c) => c > 0, lo, hi);
  let from: readonly number[] | null = null;
  let walls: Float64Array = new Float64Array(0);
  let rooms = walls;
  for (const { e, d } of past) {
    yield;
    if (e !== from) {
      from = e;
      walls = seenFrom(whole, e, false);
      rooms = seenFrom(all, e);
    }
    if (first(rooms, d[0], d[1], d[2], 1) < first(walls, d[0], d[1], d[2], 1e-6)) return false;
  }
  return true;
}

/** Whether a doorway's room goes on behind it, farther than any box reaches: asked by one look straight through its middle, and by some from before it where that one meets the room. */
function* standsInside(P: DoorwayPolygon, model: DoorwayModel, rooms: ReadonlySet<number>): Generator<void, boolean> {
  const n = [P.normal.x, P.normal.y, P.normal.z];
  const mid = [0, 1, 2].map((c) => P.verts.reduce((a, v) => a + v.getComponent(c), 0) / P.verts.length);
  const back = mid.map((m, c) => m + n[c] * STREET_SIDE * BEHIND);
  const of = (which: (cell: number) => boolean, slack: number): Generator<void, Faces> => near(model, which, mid.map((m, c) => Math.min(m, back[c]) - slack), mid.map((m, c) => Math.max(m, back[c]) + slack));
  const own = (c: number): boolean => rooms.has(c);
  /** How many of its own lengths behind the polygon a look from `e` through `p` meets the room, or nought where it meets the shell or nothing. */
  const through = (mine: Faces, shell: Faces, e: readonly number[], p: readonly number[]): number => {
    const d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
    const hit = first(seenFrom(mine, e, false), d[0], d[1], d[2], 1 + 1e-4);
    return hit < first(seenFrom(shell, e, false), d[0], d[1], d[2], 1 + 1e-4) ? hit - 1 : 0;
  };
  const before = mid.map((m, c) => m - n[c] * STREET_SIDE);
  if (through(yield* of(own, 0.01), yield* of((c) => c === 0, 0.01), before, mid) === 0) return false;
  const size = Math.max(...P.verts.map((v) => Math.hypot(v.x - mid[0], v.y - mid[1], v.z - mid[2])));
  const mine = yield* of(own, BEHIND);
  const shell = yield* of((c) => c === 0, BEHIND);
  let looks = 0;
  let met = 0;
  for (const out of [1, 2, 4]) {
    const e = mid.map((m, c) => m - n[c] * STREET_SIDE * size * out);
    // Each corner drawn in toward the middle, by thirds.
    for (const v of P.verts)
      for (const share of [0.3, 0.6, 0.9]) {
        yield;
        looks++;
        if (through(mine, shell, e, mid.map((m, c) => m + (v.getComponent(c) - m) * share)) * size * out > DEEPEST) met++;
      }
  }
  return met >= looks * SHUT;
}

/**
 * A model's polygons cut to their openings where the file's are too large (`DOORWAY_CUTS`), in the pack's own record of it. Asked as the pack is read, before
 * anything reads the record, so that the drawing, the walking, the camera, the people's ways and the furniture's rooms all go by the one
 * polygon. A file's polygon that is not the one the cut was drawn for is left as it is.
 */
export function cutDoorways(def: DoorwayRecord): void {
  const cuts = Object.hasOwn(DOORWAY_CUTS, def.id) ? DOORWAY_CUTS[def.id] : undefined;
  for (const [k, corners] of Object.entries(cuts ?? {})) {
    const own = def.portals?.[Number(k)];
    if (!own || own.i.length < 3) continue;
    const [a, b, c] = [own.v[own.i[0]], own.v[own.i[1]], own.v[own.i[2]]];
    const e = [0, 1, 2].map((q) => b[q] - a[q]);
    const g = [0, 1, 2].map((q) => c[q] - a[q]);
    const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    const off = (v: readonly number[]): boolean =>
      Math.abs((v[0] - a[0]) * n[0] + (v[1] - a[1]) * n[1] + (v[2] - a[2]) * n[2]) > CUT_SLACK * l ||
      v.some((x, q) => x < Math.min(...own.v.map((o) => o[q])) - CUT_SLACK || x > Math.max(...own.v.map((o) => o[q])) + CUT_SLACK);
    if (!corners.some(off)) def.portals![Number(k)] = { v: corners.map((v) => [...v]), i: [0, 1, 2, 0, 2, 3] };
  }
}

const none = (n: number): DoorwayFit => ({ street: new Float64Array(n), room: new Float64Array(n), shut: new Uint8Array(n) });

/**
 * How a model's ways out are drawn; null where every one is drawn as its file has it. A large building's take tens of milliseconds, so it is asked a
 * piece at a time, and whoever asks may let a frame through between two of them.
 */
export function* fitDoorways(model: DoorwayModel): Generator<void, DoorwayFit | null> {
  let fit: DoorwayFit | null = null;
  for (let k = 0; k < model.portals.length; k++) {
    const P = model.portals[k];
    if (P.indices.length < 3 || !isOut(P)) continue;
    yield;
    const lo = [0, 1, 2].map((c) => Math.min(...P.verts.map((v) => v.getComponent(c))) - DEEPEST);
    const hi = [0, 1, 2].map((c) => Math.max(...P.verts.map((v) => v.getComponent(c))) + DEEPEST);
    const rooms = new Set<number>();
    for (const l of P.links) for (const c of [l.from, l.to]) if (c > 0) rooms.add(c);
    const shell = yield* near(model, (c) => c === 0, lo, hi);
    const room = yield* near(model, (c) => rooms.has(c), lo, hi);
    const walled = !P.passable && (yield* isWalled(P, model, shell, room));
    const street = walled ? 0 : yield* depthOf(P, STREET_SIDE, shell, room);
    const inside = yield* depthOf(P, -STREET_SIDE, room, shell);
    const within = !isBent(P) && (yield* standsInside(P, model, rooms));
    if (street === 0 && inside === 0 && !within && !walled) continue;
    fit ??= none(model.portals.length);
    fit.street[k] = street;
    fit.room[k] = within ? 0 : inside;
    fit.shut[k] = (within ? SHUT_INSIDE : 0) + (walled ? SHUT_STREET : 0);
  }
  return fit;
}

/**
 * Whether the point `p`, in the building's own frame, stands on the side `s` of a doorway (1 its normal's, -1 the other): before its plane, or before any of its panes
 * where it has several. Makes nothing.
 */
export function standsBefore(P: Pick<Portal, 'verts' | 'indices' | 'normal' | 'd' | 'bent'>, p: THREE.Vector3, s: number): boolean {
  const n = P.normal;
  if (!P.bent) return (n.x * p.x + n.y * p.y + n.z * p.z - P.d) * s > 0;
  for (let i = 0; i + 2 < P.indices.length; i += 3) {
    const a = P.verts[P.indices[i]];
    const b = P.verts[P.indices[i + 1]];
    const c = P.verts[P.indices[i + 2]];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const ez = b.z - a.z;
    const gx = c.x - a.x;
    const gy = c.y - a.y;
    const gz = c.z - a.z;
    if (((ey * gz - ez * gy) * (p.x - a.x) + (ez * gx - ex * gz) * (p.y - a.y) + (ex * gy - ey * gx) * (p.z - a.z)) * s > 0) return true;
  }
  return false;
}

/**
 * Each corner's way straight behind the polygon, so long that every pane meeting there moves a metre back by it: a flat polygon's is its normal, a
 * corner between two panes leans from both.
 */
function waysBehind(corners: number, tri: readonly number[], normals: readonly number[][]): number[][] {
  const out = Array.from({ length: corners }, () => [0, 0, 0]);
  // Each pane in turn pulls its corners onto its own plane a metre back; the corners of a few panes settle in a few rounds.
  for (let round = 0; round < 24; round++)
    for (let i = 0; i < tri.length; i++) {
      const m = out[tri[i]];
      const n = normals[(i / 3) | 0];
      const by = 1 - (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]);
      for (let k = 0; k < 3; k++) m[k] += n[k] * by;
    }
  // (Panes folded back on one another have no such corner: as far as two metres, and no farther.)
  for (const m of out) {
    const l = Math.hypot(m[0], m[1], m[2]);
    if (l > 2) for (let k = 0; k < 3; k++) m[k] *= 2 / l;
  }
  return out;
}

/**
 * The inside of a doorway's box as triangles, nine numbers each, for an eye on the side `s` of its plane (1 its normal's, -1 the other): its
 * back, `back` metres behind the plane, and a side along every edge of the polygon's outline, all turned to face that eye alone, so
 * that from beside the doorway the box's outside is not there. A polygon of several panes has each of them moved back by as much.
 */
export function doorwayShape(P: Pick<DoorwayPolygon, 'verts' | 'indices' | 'normal'>, back: number, s: number): number[] {
  const flat = !isBent(P);
  const facing = [P.normal.x, P.normal.y, P.normal.z];
  const v = P.verts.map((q) => [q.x, q.y, q.z]);
  // Corners that stand in one place are one corner, or an edge inside the polygon would be taken for its outline.
  const same = v.map((q, i) => v.findIndex((r, j) => j <= i && Math.abs(r[0] - q[0]) + Math.abs(r[1] - q[1]) + Math.abs(r[2] - q[2]) < 1e-3));
  const tri: number[] = [];
  const normals: number[][] = [];
  const edges = new Map<string, [number, number, number[]]>();
  for (let i = 0; i + 2 < P.indices.length; i += 3) {
    let [a, b, c] = [same[P.indices[i]], same[P.indices[i + 1]], same[P.indices[i + 2]]];
    if (a === b || b === c || a === c) continue;
    // Every triangle turned the normal's way; panes are wound alike in every file (46 of 46), the normal the first one's.
    const own = paneAt(P, i);
    if (!(own.twice > 0)) continue;
    if (flat && own.n[0] * facing[0] + own.n[1] * facing[1] + own.n[2] * facing[2] < 0) [b, c] = [c, b];
    const n = flat ? facing : own.n;
    tri.push(a, b, c);
    normals.push(n);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) if (!edges.delete(`${q}:${p}`)) edges.set(`${p}:${q}`, [p, q, n]);
  }
  const behind = waysBehind(v.length, tri, normals);
  // Each corner of the outline moved out by `CLEAR` from both of its edges.
  const out = v.map(() => [0, 0, 0]);
  const met = v.map(() => [] as number[][]);
  for (const [p, q, n] of edges.values()) {
    const d = [0, 1, 2].map((k) => v[q][k] - v[p][k]);
    const l = Math.hypot(d[0], d[1], d[2]);
    const o = [(d[1] * n[2] - d[2] * n[1]) / l, (d[2] * n[0] - d[0] * n[2]) / l, (d[0] * n[1] - d[1] * n[0]) / l];
    met[p].push(o);
    met[q].push(o);
  }
  for (let i = 0; i < v.length; i++) {
    const [a, b] = met[i];
    if (!a || !b) continue;
    const by = CLEAR / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    for (let k = 0; k < 3; k++) out[i][k] = (a[k] + b[k]) * by;
  }
  const at = (i: number, deep: boolean): number[] => [0, 1, 2].map((k) => v[i][k] + out[i][k] - (deep ? behind[i][k] * s * back : 0));
  const made: number[] = [];
  const face = (a: number[], b: number[], c: number[]): void => void (s > 0 ? made.push(...a, ...b, ...c) : made.push(...a, ...c, ...b));
  for (let i = 0; i < tri.length; i += 3) face(at(tri[i], true), at(tri[i + 1], true), at(tri[i + 2], true));
  for (const [p, q] of edges.values()) {
    face(at(p, true), at(p, false), at(q, false));
    face(at(p, true), at(q, false), at(q, true));
  }
  return made;
}
