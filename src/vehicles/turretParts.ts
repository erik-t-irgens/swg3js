// The parts of a built ship that are a turret's: what turns on the hull, what tilts on that, where its barrels end and where its
// gunner's eye is; and what of the ship itself stands in its way. The game's own models have them as pieces that hang on one
// another: a base on a hull's `turretyaw…` point, which goes round its own up; on its `turretpitch…` a body, which tilts about its
// own across; on that the barrels with their `muzzle…` points, and the eye (`turretcamera…`).
//
// Measured lying as the model has them, along their own ahead, whatever way they have been turned since (`restTurn`), and measured
// again when a refit has hung others. What the ship fires along its nose reads the same points, so a ship whose guns turn no more
// has to have them laid back (`layBack`).
//
// Plain three and the hull's own shapes, no Rapier or DOM, so the node tests build real ships with it.
import * as THREE from 'three';
import type { V3 } from '../space/shipFlight.ts';
import { gunNames } from '../space/gunSeats.ts';
import { TURRET_MOUNT, TurretMount, type TurretReach } from '../space/turretAim.ts';
import { aroundGun, newRim, rimOf } from '../space/turretRim.ts';
import { GUN_MUZZLE } from './cockpitSeat.ts';
import { platesByPart } from './hullShapes.ts';
import { hardpointName } from './shipAssembly.ts';

/**
 * The ships whose guns turn. Every other with turrets has its parts hung the same way and is found by the same rule; what each
 * still wants is its own limits, which are in the client (`datatables/space/ship_turret.iff`) and unread, and for some an eye, a
 * half turn of the barrels (the ARC-170's lie backwards) or the barrels themselves.
 */
export const SHIPS_WITH_GUNNERS: ReadonlySet<string> = new Set(['yt1300', 'yt1300_decorated_01']);

/** One barrel's end: which of the ship's guns it is (`Vehicle.guns`), and where from the gun's middle while it lies along its own ahead. */
export interface Barrel {
  gun: number;
  at: V3;
}
export interface TurretParts {
  readonly name: string;
  /** The chassis slot it fills (`weapon_0`). */
  readonly slot: string | null;
  readonly mount: TurretMount;
  /** What turns, and what tilts on it (null where the gun is one piece, which then only turns). */
  readonly base: THREE.Object3D;
  readonly body: THREE.Object3D | null;
  /** How far the tilting part's hinge stands off the axis it goes round (m, in the turret's frame). */
  readonly hinge: V3;
  readonly barrels: readonly Barrel[];
  /** The gunner's eye, from the gun's middle as it tilts. */
  readonly eye: V3;
  /** What hangs there, all of it: what its own shots never meet. */
  readonly root: THREE.Object3D;
}
/** What is read of a ship. */
export interface GunShip {
  readonly group: THREE.Object3D;
  readonly guns: readonly { readonly node?: THREE.Object3D; readonly slot?: string | null }[];
}

const isTurret = (on: unknown): boolean => typeof on === 'string' && /turret/i.test(on);
const hangsOn = (o: THREE.Object3D): string => (typeof o.userData.hangsOn === 'string' ? o.userData.hangsOn : '');
/** The way a part lies as its model has it, kept on it the first time it is asked for. */
function restTurn(o: THREE.Object3D): THREE.Quaternion {
  return (o.userData.restTurn as THREE.Quaternion | undefined) ?? (o.userData.restTurn = o.quaternion.clone());
}
/** Every part of a turret back the way its model has it. */
export function layBack(p: TurretParts): void {
  p.base.quaternion.copy(restTurn(p.base));
  if (p.body) p.body.quaternion.copy(restTurn(p.body));
}
/** The matrix from a node to one above it, by what each is told now and not by what was last drawn. */
function toAbove(o: THREE.Object3D, above: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  out.identity();
  for (let n: THREE.Object3D | null = o; n && n !== above; n = n.parent) {
    n.updateMatrix();
    out.premultiply(n.matrix);
  }
  return out;
}
const toGroup = new THREE.Matrix4();
const toBase = new THREE.Matrix4();
const back = new THREE.Matrix4();
const size = new THREE.Vector3();
const place = (m: THREE.Matrix4): V3 => ({ x: m.elements[12], y: m.elements[13], z: m.elements[14] });
/** Where the eye stands at a gun whose model names none: a little over its metal. */
const NO_EYE: V3 = { x: 0, y: 0.85, z: -0.3 };

/** The turrets of a ship, in the order its model has them, each laid back as it is found. */
export function findTurrets(v: GunShip, reach: TurretReach = TURRET_MOUNT): TurretParts[] {
  const found: { base: THREE.Object3D; body: THREE.Object3D | null; root: THREE.Object3D }[] = [];
  const visit = (o: THREE.Object3D, inside: boolean): void => {
    for (const c of o.children) {
      const root = !inside && c.userData.attachment !== undefined && isTurret(c.userData.hangsOn);
      if (root) {
        let base = c;
        let body: THREE.Object3D | null = null;
        c.traverse((p) => {
          if (p === c || p.userData.attachment === undefined) return;
          if (/turretyaw/i.test(hangsOn(p))) base = p;
          else if (!body && /turretpitch/i.test(hangsOn(p))) body = p;
        });
        found.push({ base, body, root: c });
      }
      visit(c, inside || root);
    }
  };
  visit(v.group, false);
  const ups: V3[] = [];
  const made = found.map(({ base, body, root }) => {
    base.quaternion.copy(restTurn(base));
    if (body) body.quaternion.copy(restTurn(body));
    const tilts = body ?? base;
    toAbove(base, v.group, toGroup);
    const turn = new THREE.Quaternion();
    toGroup.decompose(new THREE.Vector3(), turn, size);
    ups.push(new THREE.Vector3(0, 1, 0).applyQuaternion(turn));
    const hinge = body ? place(toAbove(body, base, toBase)) : { x: 0, y: 0, z: 0 };
    // The gun's own middle is on the axis it goes round, as high as its hinge.
    const at = new THREE.Vector3(0, hinge.y, 0).applyMatrix4(toGroup);
    const barrels: Barrel[] = [];
    let eye: V3 | null = null;
    tilts.traverse((n) => {
      const name = hardpointName(n);
      if (name === null) return;
      if (/camera/i.test(name)) eye ??= place(toAbove(n, tilts, toBase));
      else if (GUN_MUZZLE.test(name)) {
        const gun = v.guns.findIndex((g) => g.node === n);
        if (gun >= 0) barrels.push({ gun, at: place(toAbove(n, tilts, toBase)) });
      }
    });
    const slot = barrels.length ? (v.guns[barrels[0].gun].slot ?? null) : null;
    return { slot, base, body, root, barrels: inTurn(barrels), eye: eye ?? NO_EYE, hinge: { x: hinge.x, y: 0, z: hinge.z }, mount: new TurretMount(at, turn, reach) };
  });
  const names = gunNames(ups);
  return made.map((p, i) => ({ ...p, name: names[i] })).filter((p) => p.barrels.length > 0);
}
/** The barrels in the order they fire: one side and then the other. */
function inTurn(list: Barrel[]): Barrel[] {
  const left = list.filter((b) => b.at.x >= 0);
  const right = list.filter((b) => b.at.x < 0);
  const out: Barrel[] = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if (left[i]) out.push(left[i]);
    if (right[i]) out.push(right[i]);
  }
  return out;
}

/** How near the gun's middle the hull is its own place in it (m), and how much room a shot has past the hull beside its barrels' own (m). */
const OWN_PLACE = 1;
const ROOM = 0.25;
/** How many corners are gone through between two breaths: about a millisecond. */
const PORTION = 3000;
/**
 * What of its own ship stands in each gun's way, worked out from the hull's plates and put on its mount (`TurretMount.rim`), with a
 * `breath` between portions so that no frame waits for it. Until then a gun has no table and holds its fire. `gone` ends it early.
 */
export async function lookRound(v: GunShip, guns: readonly TurretParts[], breath: () => Promise<void>, gone: () => boolean): Promise<void> {
  const plates: THREE.Mesh[] = [];
  for (const list of platesByPart(v.group).values()) for (const m of list) if (!(m as THREE.SkinnedMesh).isSkinnedMesh) plates.push(m);
  let since = 0;
  for (const g of guns) {
    let wide = 0;
    for (const b of g.barrels) wide = Math.max(wide, Math.hypot(b.at.x, b.at.y) + Math.hypot(g.hinge.x, g.hinge.z));
    const work = newRim(wide + ROOM, OWN_PLACE);
    const mine = new Set<THREE.Object3D>();
    g.root.traverse((o) => mine.add(o));
    const m = g.mount;
    back.compose(new THREE.Vector3(m.at.x, m.at.y, m.at.z), new THREE.Quaternion(m.turn.x, m.turn.y, m.turn.z, m.turn.w), new THREE.Vector3(1, 1, 1)).invert();
    const frame = back.clone();
    for (const plate of plates) {
      if (mine.has(plate)) continue;
      const at = plate.geometry.getAttribute('position') as THREE.BufferAttribute;
      const index = plate.geometry.getIndex();
      const points = plain(at);
      const all = index ? index.count : at.count;
      const to = toAbove(plate, v.group, new THREE.Matrix4()).premultiply(frame).elements;
      for (let from = 0; from < all; from += PORTION) {
        const until = Math.min(all, from + PORTION);
        aroundGun(work, points, index ? (index.array as ArrayLike<number>) : null, to, from, until);
        since += until - from;
        if (since < PORTION) continue;
        since = 0;
        await breath();
        if (gone()) return;
      }
    }
    m.rim = rimOf(work);
  }
}
/** A mesh's points as plain numbers in a row, whatever way the file packs them. */
function plain(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): ArrayLike<number> {
  const b = at as THREE.BufferAttribute;
  if (!(at as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && b.itemSize === 3 && !b.normalized) return b.array as ArrayLike<number>;
  const out = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    out[i * 3] = at.getX(i);
    out[i * 3 + 1] = at.getY(i);
    out[i * 3 + 2] = at.getZ(i);
  }
  return out;
}
