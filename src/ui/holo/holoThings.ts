// What a slot holds, as a thing you could pick up: the grenade is a grenade and the scanner a dish on its stand, built from
// a few plain solids each; anything without a solid of its own is its flat sign (`holoSigns.ts`) given a thickness. Original
// shapes throughout, each about twenty high, made the first time a kit asks for one and kept.
import * as THREE from 'three';
import { signFor } from './holoSigns.ts';

/** A solid and where it sits: [shape, x, y, z, turned about x, y, z]. */
type Part = [THREE.BufferGeometry, number, number, number, number?, number?, number?];

const rod = (r: number, l: number, top = r, n = 12) => new THREE.CylinderGeometry(top, r, l, n);
const turned = (p: readonly (readonly [number, number])[], n = 14) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);

const SOLIDS: Readonly<Record<string, () => Part[]>> = {
  'ic-grenade': () => [[new THREE.SphereGeometry(6.6, 14, 10), 0, -2.4, 0], [new THREE.TorusGeometry(6.8, 0.9, 6, 20), 0, -2.4, 0, Math.PI / 2], [rod(2.2, 3.4), 0, 5.4, 0], [new THREE.BoxGeometry(6.6, 1.3, 2.2), 1.6, 7.6, 0]],
  'ic-detonator': () => [[new THREE.SphereGeometry(7.4, 16, 12), 0, -1, 0], [new THREE.TorusGeometry(7.4, 1.1, 6, 22), 0, -1, 0, Math.PI / 2], [rod(2.4, 2.4, 2), 0, 7.4, 0], [new THREE.BoxGeometry(2.2, 2.6, 1.4), 0, -1, 7.8]],
  'ic-mine': () => [[turned([[0, -7], [8.6, -7], [9, -5], [6.4, -2.4], [0, -1.8]], 18), 0, 0, 0], [rod(0.7, 8), 0, 2, 0], ...[0, 1, 2].map((i): Part => [rod(0.55, 5), Math.sin((i * Math.PI * 2) / 3) * 5, 0.4, Math.cos((i * Math.PI * 2) / 3) * 5])],
  'ic-pack': () => [[new THREE.BoxGeometry(17, 12, 7), 0, -1, 0], [new THREE.BoxGeometry(2.4, 13, 8), -4.4, -1, 0], [new THREE.BoxGeometry(2.4, 13, 8), 4.4, -1, 0], [new THREE.BoxGeometry(7, 2, 2.4), 0, 6.4, 0]],
  'ic-stim': () => [[rod(3.4, 10), 0, -1, 0], [rod(4.2, 1.2), 0, 4.6, 0], [rod(1, 3.6), 0, 7, 0], [rod(3.6, 1), 0, 9.2, 0], [rod(0.3, 4.4, 1.6), 0, -8.2, 0]],
  'ic-flame': () => [[turned([[0, -9], [4.4, -7.4], [6.2, -3.6], [5.4, 0.6], [3, 4.6], [1, 8.2], [0, 10]], 12), 0, 0, 0]],
  'ic-scanner': () => [[new THREE.SphereGeometry(9, 18, 6, 0, Math.PI * 2, 0, Math.PI * 0.34).scale(1, -1, 1), 0, 8.4, 0, 0.75], [rod(0.6, 7, 0.6, 6), 0, 2.6, 2.4, 0.75], [new THREE.SphereGeometry(1.5, 8, 6), 0, 5.2, 4.8], [rod(1, 7), 0, -5, -1], [rod(4.4, 1.6, 3.4), 0, -9, -1]],
  'ic-net': () => [0, 1, 2].map((i): Part => [new THREE.TorusGeometry(8.2, 0.55, 5, 24), 0, 0, 0, 0, (i * Math.PI) / 3, 0]).concat([[new THREE.TorusGeometry(8.2, 0.55, 5, 24), 0, 0, 0, Math.PI / 2], [new THREE.SphereGeometry(1.8, 8, 6), 0, 0, 0]]),
  'ic-grapple': () => [[rod(1.4, 13), 0, -2, 0], [rod(2.4, 2.6), 0, -8.4, 0], ...[0, 1, 2].map((i): Part => [new THREE.TorusGeometry(3.9, 1.15, 6, 12, Math.PI * 1.12).rotateZ(-Math.PI * 0.12).translate(3.9, 4.4, 0), 0, 0, 0, 0, (i * Math.PI * 2) / 3, 0])],
};

/** Every part in one geometry with its normals, so a thing is one draw. */
function joined(parts: readonly Part[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  for (const [geo, x, y, z, a = 0, b = 0, c = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m.makeRotationFromEuler(e.set(a, b, c)).setPosition(x, y, z));
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) {
      pos.push(p[i]);
      nor.push(n[i]);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

const made = new Map<string, { geo: THREE.BufferGeometry; solid: boolean }>();

/** The shape for a slot's mark, and whether it is a thing that may turn all the way round or a sign that only sways. */
export function thingFor(id: string): { geo: THREE.BufferGeometry; solid: boolean } {
  let t = made.get(id);
  if (t) return t;
  const solid = SOLIDS[id];
  if (solid) t = { geo: joined(solid()), solid: true };
  else {
    const shapes = signFor(id).map((p) => {
      const v: THREE.Vector2[] = [];
      for (let i = 0; i < p.length; i += 2) v.push(new THREE.Vector2(p[i], -p[i + 1]));
      return new THREE.Shape(v);
    });
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 3.2, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -1.6);
    t = { geo, solid: false };
  }
  made.set(id, t);
  return t;
}

/** A slim saber's hilt, for a hand whose saber has no model of its own. It stands along its own Y, its blade's end up. */
export function hiltShape(): THREE.BufferGeometry {
  const p: [number, number][] = [[0, -0.135], [0.0105, -0.135], [0.0142, -0.129], [0.0146, -0.116], [0.0124, -0.108]];
  for (let i = 0; i <= 42; i++) p.push([0.0131 + 0.0011 * Math.sin(i * 0.9), -0.1 + i * 0.0029]);
  p.push([0.0098, 0.034], [0.0092, 0.052], [0.0104, 0.066], [0.0141, 0.082], [0.0154, 0.098], [0.0152, 0.112], [0.0126, 0.12], [0.0112, 0.135], [0, 0.135]);
  return joined([[turned(p, 28), 0, 0, 0], [new THREE.CapsuleGeometry(0.0026, 0.016, 3, 8), 0.0136, 0.012, 0.006]]);
}
