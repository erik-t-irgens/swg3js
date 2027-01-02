// The outermost shell of a cockpit's own frame, and the windows painted on a hull's skin.
//
// The game's cockpit frames are the inside of a ship, drawn round the pilot's eye. They also hold faces of their own that look
// outward, black, one to four centimetres from the hull's own canopy frame: the client drew a frame only from the seat, never
// together with the hull, so nobody was meant to see them. This game shows both to whoever looks at a flown ship from outside,
// and there the two lie in one place, which of them is in front changing from pixel to pixel: black patches that jump about.
//
// So that shell is left out as a frame is loaded, and nothing else (the owner's rule). `outermostShell` tells which faces it is:
// by where they lie and which way they look. That the pilot cannot see a face is never enough: the back of a dashboard, the side
// of a seat and the shelves beside a dashboard are seen from outside through the windows.
//
// Four of the game's hulls have no glass: their window is painted on the skin. Where the window is a part of the hull by itself
// (its own shader, so its own mesh) it can be told by its shape: every face of the part, and no more, is what the pilot's eye
// meets through the frame's openings (`paintedWindows`). Those parts are the ship's windows, and are treated as its glass is.
// Where one part holds window and metal both, a triangle of it can hold both too, and nothing here can tell them apart.
//
// The other way about, a hull may have faces of its own inside the cockpit, which nobody saw for the same reason (`inCockpit`).
import * as THREE from 'three';

/** The numbers of `outermostShell`'s rule, set by looking at the ships from outside, with their pilots in them. */
const SHELL_RULE = {
  /**
   * Metres between a place on a face and the hull's skin, along the way the face looks, that count as just under it. The shells
   * lie 1 to 4 cm in, and the shelves beside an X-wing's dashboard, which are seen through its canopy, begin at 6.7. What lies
   * nearer than this and is no shell (the top of a dashboard close under a painted window) looks at the pilot's eye.
   */
  under: 0.06,
  /** The cosine of the most the skin may be turned from the face: 45 degrees. */
  turn: Math.SQRT1_2,
  /** How many of a face's four places (its middle, and one toward each corner) must lie so: half of it, since the hull's triangles are cut otherwise than the frame's. */
  places: 2,
  /** Metres a place on a face may stand out through the skin and have come through it: from what tells it from one that lies on the skin, to as far as the shells were seen to reach (the shelf behind a V-wing's seat, 12 cm; a TIE advanced's at the root of its wing, 8). */
  outLeast: 0.002,
  outMost: 0.13,
  /** A face that comes out at one place alone is the shell's where at least this share of it lies under such skin, up to `deep` metres down: a side panel that runs on under the hull, and not a shelf hanging free with one corner through the skin. */
  share: 0.25,
  deep: 0.6,
};

/** How far toward each corner from a face's middle its other three places stand. */
const TOWARD = 0.6;
/** Places spread evenly over a face, fifteen, as shares along its first two sides, and the three corners after them. */
const PLACES: [number, number][] = [];
for (let a = 0; a < 5; a++) for (let b = 0; b < 5 - a; b++) PLACES.push([(a + 1 / 3) / 5, (b + 1 / 3) / 5]);
const CORNERS: [number, number][] = [[0, 0], [1, 0], [0, 1]];
const ALL_OVER = [...PLACES, ...CORNERS];
/** Metres a side of the boxes the skin's triangles are filed in, so a place asks only those that pass it. */
const BOX = 0.3;

/** The box a triangle fills, grown by `by`, into `out` (three least, three most). */
function reach(t: ArrayLike<number>, i: number, by: number, out: Float64Array): void {
  for (let c = 0; c < 3; c++) {
    const a = t[i + c];
    const b = t[i + 3 + c];
    const d = t[i + 6 + c];
    out[c] = Math.min(a, b, d) - by;
    out[3 + c] = Math.max(a, b, d) + by;
  }
}

/** The way a triangle faces, one metre long, into `out`; false for one with no area. */
function facing(t: ArrayLike<number>, i: number, out: Float64Array): boolean {
  const ex = t[i + 3] - t[i];
  const ey = t[i + 4] - t[i + 1];
  const ez = t[i + 5] - t[i + 2];
  const fx = t[i + 6] - t[i];
  const fy = t[i + 7] - t[i + 1];
  const fz = t[i + 8] - t[i + 2];
  const x = ey * fz - ez * fy;
  const y = ez * fx - ex * fz;
  const z = ex * fy - ey * fx;
  const l = Math.sqrt(x * x + y * y + z * z);
  if (!(l > 1e-10)) return false;
  out[0] = x / l;
  out[1] = y / l;
  out[2] = z / l;
  return true;
}

/** How far along `d` from a place the triangle at `i` is met, or NaN: a step back counts below nought. Either side of it is met. */
function meets(t: ArrayLike<number>, i: number, x: number, y: number, z: number, d: ArrayLike<number>): number {
  const ax = t[i];
  const ay = t[i + 1];
  const az = t[i + 2];
  const ex = t[i + 3] - ax;
  const ey = t[i + 4] - ay;
  const ez = t[i + 5] - az;
  const fx = t[i + 6] - ax;
  const fy = t[i + 7] - ay;
  const fz = t[i + 8] - az;
  const px = d[1] * fz - d[2] * fy;
  const py = d[2] * fx - d[0] * fz;
  const pz = d[0] * fy - d[1] * fx;
  const det = ex * px + ey * py + ez * pz;
  if (Math.abs(det) < 1e-12) return NaN;
  const tx = x - ax;
  const ty = y - ay;
  const tz = z - az;
  const u = (tx * px + ty * py + tz * pz) / det;
  if (u < 0 || u > 1) return NaN;
  const qx = ty * ez - tz * ey;
  const qy = tz * ex - tx * ez;
  const qz = tx * ey - ty * ex;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
  if (v < 0 || u + v > 1) return NaN;
  return (fx * qx + fy * qy + fz * qz) / det;
}

/**
 * Which of a frame's triangles are its outermost shell, 1 for each. A face is of the shell when its back is to the pilot's `eye`
 * (what the pilot looks at is inside, however near the skin) and one of two things holds, asked of skin that faces its way:
 *
 * - it lies just under the skin: half of it within `under`;
 * - it comes out through the skin, at two places, or at one while a quarter of it lies under the skin at any depth. A great side
 *   panel lies deep under the hull for most of its length and shows as a black sliver where it does not.
 *
 * All are nine numbers a triangle in the ship's own space; `skin` is the hull's without its windows (what stands behind one is
 * meant to be seen). Worked out once a hull and its frame, at the load.
 */
export function outermostShell(frame: ArrayLike<number>, skin: ArrayLike<number>, eye: ArrayLike<number>): Uint8Array {
  const { under, turn, places, outLeast, outMost, share, deep } = SHELL_RULE;
  const shell = new Uint8Array(frame.length / 9);
  const all = new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  const box = new Float64Array(6);
  for (let i = 0; i < frame.length; i += 9) {
    reach(frame, i, 0, box);
    for (let c = 0; c < 3; c++) {
      all[c] = Math.min(all[c], box[c]);
      all[3 + c] = Math.max(all[3 + c], box[3 + c]);
    }
  }
  const at = (v: number): number => Math.floor(v / BOX);
  const filed = new Map<string, number[]>();
  const n = new Float64Array(3);
  const ways = new Float64Array(skin.length / 3);
  for (let i = 0; i < skin.length; i += 9) {
    if (!facing(skin, i, n)) continue;
    ways.set(n, i / 3);
    reach(skin, i, Math.max(under, outMost), box);
    let near = true;
    for (let c = 0; c < 3; c++) {
      box[c] = Math.max(box[c], all[c]);
      box[3 + c] = Math.min(box[3 + c], all[3 + c]);
      near &&= box[c] <= box[3 + c];
    }
    if (!near) continue;
    for (let x = at(box[0]); x <= at(box[3]); x++)
      for (let y = at(box[1]); y <= at(box[4]); y++)
        for (let z = at(box[2]); z <= at(box[5]); z++) {
          const key = `${x},${y},${z}`;
          const list = filed.get(key);
          if (list) list.push(i);
          else filed.set(key, [i]);
        }
  }
  // One place on the face in hand, whose way `n` is.
  const p = new Float64Array(3);
  const stand = (i: number, [u, v]: readonly [number, number]): void => {
    for (let c = 0; c < 3; c++) p[c] = frame[i + c] + (frame[i + 3 + c] - frame[i + c]) * u + (frame[i + 6 + c] - frame[i + c]) * v;
  };
  // How far over the place the skin's triangle at `j` lies: below nought where the place stands out through it, NaN where it is not over it or does not face its way.
  const over = (j: number): number => {
    const w = j / 3;
    return ways[w] * n[0] + ways[w + 1] * n[1] + ways[w + 2] * n[2] < turn ? NaN : meets(skin, j, p[0], p[1], p[2], n);
  };
  const near = (): readonly number[] => filed.get(`${at(p[0])},${at(p[1])},${at(p[2])}`) ?? [];
  const liesUnder = (i: number): boolean => {
    let so = 0;
    for (let q = 0; q < 4; q++) {
      for (let c = 0; c < 3; c++) {
        const middle = (frame[i + c] + frame[i + 3 + c] + frame[i + 6 + c]) / 3;
        p[c] = q === 0 ? middle : middle + (frame[i + 3 * (q - 1) + c] - middle) * TOWARD;
      }
      if (near().some((j) => Math.abs(over(j)) <= under)) so++;
    }
    return so >= places;
  };
  const comesOut = (i: number): boolean => {
    let out = 0;
    for (const place of ALL_OVER) {
      stand(i, place);
      if (near().some((j) => over(j) < -outLeast && over(j) >= -outMost) && ++out > 1) return true;
    }
    if (!out) return false;
    // At one place alone, which few faces are: so the skin may be asked whole, what of it stands within `deep` of the face.
    reach(frame, i, deep, box);
    const about: number[] = [];
    for (let j = 0; j < skin.length; j += 9) {
      let by = true;
      for (let c = 0; c < 3; c++) by &&= Math.min(skin[j + c], skin[j + 3 + c], skin[j + 6 + c]) <= box[3 + c] && Math.max(skin[j + c], skin[j + 3 + c], skin[j + 6 + c]) >= box[c];
      if (by) about.push(j);
    }
    let covered = 0;
    for (const place of ALL_OVER) {
      stand(i, place);
      if (about.some((j) => over(j) >= -outMost && over(j) <= deep)) covered++;
    }
    return covered >= share * ALL_OVER.length;
  };
  for (let i = 0; i < frame.length; i += 9) {
    if (!facing(frame, i, n)) continue;
    if ((eye[0] - frame[i]) * n[0] + (eye[1] - frame[i + 1]) * n[1] + (eye[2] - frame[i + 2]) * n[2] > 0) continue;
    if (liesUnder(i) || comesOut(i)) shell[i / 9] = 1;
  }
  return shell;
}

/** How near a face a thing in the way may lie and be the face itself, or its neighbour at a shared edge: metres. */
const AT_FACE = 0.004;

/** Whether nothing of `t` stands between a place and the point `l` metres from it along `d`. */
function clear(t: ArrayLike<number>, x: number, y: number, z: number, d: ArrayLike<number>, l: number): boolean {
  for (let i = 0; i < t.length; i += 9) {
    const m = meets(t, i, x, y, z, d);
    if (m > 0.001 && m < l - AT_FACE) return false;
  }
  return true;
}

/**
 * Which of a hull's solid parts are windows painted on it: a part every face of which has its back to the pilot's eye and is met
 * from it through the frame's openings, with nothing of the frame or of the hull before it. A part with one face the eye does
 * not meet is metal, or metal and window together, and is left as it is. Most parts are known for metal by their first faces,
 * so the asking is short.
 */
export function paintedWindows(parts: readonly ArrayLike<number>[], frame: ArrayLike<number>, eye: ArrayLike<number>): boolean[] {
  const d = new Float64Array(3);
  const n = new Float64Array(3);
  return parts.map((t) => {
    for (let i = 0; i < t.length; i += 9) {
      if (!facing(t, i, n)) continue;
      if ((eye[0] - t[i]) * n[0] + (eye[1] - t[i + 1]) * n[1] + (eye[2] - t[i + 2]) * n[2] >= 0) return false;
      const met = PLACES.some(([u, v]) => {
        for (let c = 0; c < 3; c++) d[c] = t[i + c] + (t[i + 3 + c] - t[i + c]) * u + (t[i + 6 + c] - t[i + c]) * v - eye[c];
        const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        for (let c = 0; c < 3; c++) d[c] /= l;
        return clear(frame, eye[0], eye[1], eye[2], d, l) && parts.every((p) => clear(p, eye[0], eye[1], eye[2], d, l));
      });
      if (!met) return false;
    }
    return t.length > 0;
  });
}

/** How near the pilot's eye a face of the hull is in the cockpit, metres: a canopy's own frame is further, or has nothing of the cockpit behind it. */
const IN_COCKPIT = 1;
/** The same for a hull that is shut round its pilot: its canopy's ledges, and not the guns beside them. */
const IN_SHUT = 2;
/** A face that reaches less far than this, metres along the three axes together, is asked at its middle alone: most of a canopy's are. */
const SMALL = 0.5;
const MIDDLE: [number, number][] = [[1 / 3, 1 / 3]];

/**
 * Which faces of a hull's solid `parts` stand in its cockpit, 1 for each triangle of each: those the pilot's eye meets on their
 * drawn side, within reach of it, before anything of the `frame` and with the frame behind them, a large one asked at places all
 * over it. A frame just behind a face is no cockpit it stands in but a frame that comes out through the skin there (`outMost`).
 * The V-wing's hull has four such faces, two flat rails beside the pilot's thighs, and no other hull has any.
 *
 * `shut`: a hull whose windows are paint and stay so. Of its canopy the pilot meets the ledges round the panes alone, strips that
 * hang in an open sky, so with nothing of the frame behind it a face goes too, as far as the canopy reaches.
 */
export function inCockpit(parts: readonly ArrayLike<number>[], frame: ArrayLike<number>, eye: ArrayLike<number>, shut = false): Uint8Array[] {
  const most = shut ? IN_SHUT : IN_COCKPIT;
  const clear = shut ? 0 : SHELL_RULE.outMost;
  const d = new Float64Array(3);
  const n = new Float64Array(3);
  const box = new Float64Array(6);
  return parts.map((t) => {
    const marks = new Uint8Array(t.length / 9);
    for (let i = 0; i < t.length; i += 9) {
      if (!facing(t, i, n)) continue;
      if ((eye[0] - t[i]) * n[0] + (eye[1] - t[i + 1]) * n[1] + (eye[2] - t[i + 2]) * n[2] <= 0) continue;
      reach(t, i, 0, box);
      const places = box[3] - box[0] + box[4] - box[1] + box[5] - box[2] > SMALL ? PLACES : MIDDLE;
      const stands = places.some(([u, v]) => {
        for (let c = 0; c < 3; c++) d[c] = t[i + c] + (t[i + 3 + c] - t[i + c]) * u + (t[i + 6 + c] - t[i + c]) * v - eye[c];
        const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        if (l > most) return false;
        for (let c = 0; c < 3; c++) d[c] /= l;
        let behind = Infinity;
        for (let j = 0; j < frame.length; j += 9) {
          const m = meets(frame, j, eye[0], eye[1], eye[2], d);
          if (!(m > 0.001 && m < behind)) continue;
          if (m < l + clear) return false;
          behind = m;
        }
        return shut || behind < Infinity;
      });
      if (stands) marks[i / 9] = 1;
    }
    return marks;
  });
}

/** Every triangle of the meshes under a loaded model's root that `keep` takes, nine numbers each in the model's own space, in the order the meshes are walked. */
export function trianglesUnder(root: THREE.Object3D, keep: (m: THREE.Mesh) => boolean = () => true): Float32Array {
  const out: number[] = [];
  const p = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh && keep(m) ? m.geometry.getAttribute('position') : null;
    if (!pos) return;
    const index = m.geometry.getIndex();
    const count = index ? index.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3)
      for (let k = 0; k < 3; k++) {
        p.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
        out.push(p.x, p.y, p.z);
      }
  });
  return Float32Array.from(out);
}

/**
 * A second index over a geometry's own points, without the triangles `drop` marks (its first triangle's mark at `from`): the
 * points are the first geometry's very attributes, so nothing goes up to the card but the index. The geometry itself where
 * none of its triangles is marked.
 */
export function withoutTriangles(g: THREE.BufferGeometry, drop: ArrayLike<number>, from: number): THREE.BufferGeometry {
  const index = g.getIndex();
  const pos = g.getAttribute('position');
  const count = Math.floor((index ? index.count : pos.count) / 3);
  const kept: number[] = [];
  for (let i = 0; i < count; i++) if (!drop[from + i]) for (let k = 0; k < 3; k++) kept.push(index ? index.getX(i * 3 + k) : i * 3 + k);
  if (kept.length === count * 3) return g;
  const out = new THREE.BufferGeometry();
  out.name = g.name;
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? Uint32Array.from(kept) : Uint16Array.from(kept), 1));
  return out;
}
