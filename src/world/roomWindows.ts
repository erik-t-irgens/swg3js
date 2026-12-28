// Which rooms of a building have a window: a see-through piece of the room's own mesh with nothing solid behind it.
//
// The doorways a building's file lists are how the portal renderer knows what can be seen from a room, and a window is not one: the
// Theed palace's great windows are panes of glass in the room's mesh, open to the sky, and no list names them. What is drawn for the sky
// alone (the clouds, the haze) may therefore be left out only in a room whose doorways are shut *and* that has no window. The client's own
// mark for it does not help: `canSeeParent` stands on the rooms with a door to the outside and on no room with a window.
//
// Most see-through pieces are no window: a lamp's shade, a glass on a table, a tank, a screen. What tells them apart is what stands
// behind them, so a ray is sent from the middle of each see-through triangle both ways along its face, against the room's solid
// triangles and its doorways: one that meets nothing on either side looks out of the building.
//
// Worked out once, when a model is loaded; pure, so a node test runs it over the real packs.
import type * as THREE from 'three';
import type { Portal } from './assetPack';

/** The parts of a loaded model this reads. */
export interface WindowModel {
  primitives: readonly { geometry: THREE.BufferGeometry; material: THREE.Material; cell: number }[];
  portals: readonly Pick<Portal, 'verts' | 'indices' | 'links'>[];
}

/** The least area a see-through triangle is asked for, square metres: a lamp's shade and a glass are hundreds of smaller ones, a pane's are larger. */
const LEAST_AREA = 0.05;
/** A solid triangle this big (square metres) is a wall's, a floor's or a ceiling's, which is what stops nearly every ray: those are asked first. */
const WALL_AREA = 1;

/** Twice the area of the triangle at `i`. */
function doubled(t: readonly number[], i: number): number {
  const ux = t[i + 3] - t[i];
  const uy = t[i + 4] - t[i + 1];
  const uz = t[i + 5] - t[i + 2];
  const vx = t[i + 6] - t[i];
  const vy = t[i + 7] - t[i + 1];
  const vz = t[i + 8] - t[i + 2];
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  return Math.sqrt(x * x + y * y + z * z);
}

/** A piece's triangles, nine numbers each, onto the end of a list. */
function trianglesInto(out: number[], g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position');
  if (!p) return;
  const ix = g.index;
  const n = ix ? ix.count : p.count;
  for (let i = 0; i + 2 < n; i += 3)
    for (let k = i; k < i + 3; k++) {
      const v = ix ? ix.getX(k) : k;
      out.push(p.getX(v), p.getY(v), p.getZ(v));
    }
}

/** The solid triangles in two lists, the big ones first. */
function sorted(t: readonly number[]): [Float64Array, Float64Array] {
  const big: number[] = [];
  const small: number[] = [];
  for (let i = 0; i < t.length; i += 9) {
    const into = doubled(t, i) * 0.5 >= WALL_AREA ? big : small;
    for (let k = i; k < i + 9; k++) into.push(t[k]);
  }
  return [new Float64Array(big), new Float64Array(small)];
}

/** Whether a ray from (ox, oy, oz) along (dx, dy, dz) meets any of `t`'s triangles, from either side of them, at `least` metres or farther. */
function meets(t: Float64Array, least: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): boolean {
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i];
    const ay = t[i + 1];
    const az = t[i + 2];
    const ux = t[i + 3] - ax;
    const uy = t[i + 4] - ay;
    const uz = t[i + 5] - az;
    const vx = t[i + 6] - ax;
    const vy = t[i + 7] - ay;
    const vz = t[i + 8] - az;
    const px = dy * vz - dz * vy;
    const py = dz * vx - dx * vz;
    const pz = dx * vy - dy * vx;
    const det = ux * px + uy * py + uz * pz;
    if (det > -1e-9 && det < 1e-9) continue;
    const sx = ox - ax;
    const sy = oy - ay;
    const sz = oz - az;
    // (A hair past the edges, so a ray never slips between two triangles that share one.)
    const a = (sx * px + sy * py + sz * pz) / det;
    if (a < -1e-4 || a > 1.0001) continue;
    const qx = sy * uz - sz * uy;
    const qy = sz * ux - sx * uz;
    const qz = sx * uy - sy * ux;
    const b = (dx * qx + dy * qy + dz * qz) / det;
    if (b < -1e-4 || a + b > 1.0001) continue;
    if ((vx * qx + vy * qy + vz * qz) / det > least) return true;
  }
  return false;
}

/**
 * Whether any of these see-through triangles has nothing solid and no doorway on one side of it. A solid piece in a pane's own plane is
 * its frame or a grille laid on it and closes nothing; a doorway there is the pane's own, listed by the file (the corvette's bridge).
 */
function anyOpen(clear: readonly number[], [big, small]: [Float64Array, Float64Array], doors: Float64Array): boolean {
  const shut = (x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean =>
    meets(big, 1e-3, x, y, z, dx, dy, dz) || meets(doors, -1e-3, x, y, z, dx, dy, dz) || meets(small, 1e-3, x, y, z, dx, dy, dz);
  for (let i = 0; i < clear.length; i += 9) {
    const l = doubled(clear, i);
    if (l * 0.5 < LEAST_AREA) continue;
    const ax = clear[i];
    const ay = clear[i + 1];
    const az = clear[i + 2];
    const ux = clear[i + 3] - ax;
    const uy = clear[i + 4] - ay;
    const uz = clear[i + 5] - az;
    const vx = clear[i + 6] - ax;
    const vy = clear[i + 7] - ay;
    const vz = clear[i + 8] - az;
    const nx = (uy * vz - uz * vy) / l;
    const ny = (uz * vx - ux * vz) / l;
    const nz = (ux * vy - uy * vx) / l;
    const x = ax + (ux + vx) / 3;
    const y = ay + (uy + vy) / 3;
    const z = az + (uz + vz) / 3;
    if (!shut(x, y, z, nx, ny, nz) || !shut(x, y, z, -nx, -ny, -nz)) return true;
  }
  return false;
}

/** Per room of a model, 1 where it has a window; null for a model none of whose rooms has. */
export function roomWindows(model: WindowModel): Uint8Array | null {
  const asked = new Set<number>();
  let rooms = 0;
  for (const p of model.primitives) {
    rooms = Math.max(rooms, p.cell + 1);
    if (p.cell > 0 && p.material.transparent) asked.add(p.cell);
  }
  let out: Uint8Array | null = null;
  for (const cell of asked) {
    const clear: number[] = [];
    for (const p of model.primitives) if (p.cell === cell && p.material.transparent) trianglesInto(clear, p.geometry);
    let least = false;
    for (let i = 0; i < clear.length && !least; i += 9) least = doubled(clear, i) * 0.5 >= LEAST_AREA;
    if (!least) continue;
    const solid: number[] = [];
    for (const p of model.primitives) if (p.cell === cell && !p.material.transparent) trianglesInto(solid, p.geometry);
    // Its doorways count as closed: what lies past one is the flood's to say.
    const doors: number[] = [];
    for (const d of model.portals) {
      if (!d.links.some((l) => l.from === cell || l.to === cell)) continue;
      for (const v of d.indices) doors.push(d.verts[v].x, d.verts[v].y, d.verts[v].z);
    }
    if (anyOpen(clear, sorted(solid), new Float64Array(doors))) (out ??= new Uint8Array(rooms))[cell] = 1;
  }
  return out;
}
