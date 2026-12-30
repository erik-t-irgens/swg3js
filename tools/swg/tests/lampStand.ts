// What the tests of the lamps' shadows stand on: made-up rooms and people, the pieces of a converted house, a window of the sheet as a camera of
// three's own, and what a window sees, worked out ray by ray with no card. Not a test itself.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { FACES, PLACE, type LampSheet } from '../../../src/world/lamps/lampSheet.ts';
import { lampCasts, mayCast, type Thing } from '../../../src/world/lamps/casters.ts';
import { ACTOR_LAYER, INTERIOR_LAYER } from '../../../src/world/portalRender.ts';

export const MASK = (1 << INTERIOR_LAYER) | (1 << ACTOR_LAYER) | (1 << 29);
export const box = new THREE.BoxGeometry(1, 1, 1);
export const plain = new THREE.MeshStandardMaterial();

export const rolls = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

export const mesh = (x: number, y: number, z: number, layer = INTERIOR_LAYER): THREE.Mesh => {
  const m = new THREE.Mesh(box, plain);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.layers.set(layer);
  return m;
};

/** A body of two parts over one skeleton of eight bones, as the game's rigs are: a box a bone, each held by its own. */
export const body = (x: number, z: number, parts = 2) => {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Bone();
    b.position.y = i === 0 ? 0.1 : 0.22;
    (bones[i - 1] ?? root).add(b);
    bones.push(b);
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const own: THREE.SkinnedMesh[] = [];
  for (let p = 0; p < parts; p++) {
    const at: number[] = [];
    const index: number[] = [];
    const skin: number[] = [];
    const weight: number[] = [];
    for (let i = p; i < 8; i += parts) {
      const b = new THREE.BoxGeometry(0.4, 0.2, 0.25).translate(0, 0.1 + i * 0.22, 0);
      const from = at.length / 3;
      at.push(...(b.attributes.position.array as Float32Array));
      for (const k of b.index!.array) index.push(k + from);
      for (let v = 0; v < 24; v++) {
        skin.push(i, 0, 0, 0);
        weight.push(1, 0, 0, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    g.setIndex(index);
    const m = new THREE.SkinnedMesh(g, plain);
    m.castShadow = true;
    m.layers.set(ACTOR_LAYER);
    m.frustumCulled = false;
    root.add(m);
    m.bind(skeleton);
    own.push(m);
  }
  return { root, bones, parts: own };
};

// ---- A converted house, where the player's own are on this computer. ----

interface CellRow {
  index: number;
  name: string;
  bounds?: { min: number[]; max: number[] };
  lights?: { type: number; color: number[]; position: number[]; direction: number[]; attenuation: number[] }[];
}
export interface RealHouse {
  id: string;
  cells: CellRow[];
  interior: THREE.Mesh[];
  interiorCell: number[];
}
const PACKS = fileURLToPath(new URL('../../../assets-private/', import.meta.url));

/** The room pieces of a house of `pack`, each a mesh with its own corners, or null where the pack is not on this computer. */
export function realHouse(pack: string, id: string): RealHouse | null {
  const manifest = `${PACKS}${pack}/manifest.json`;
  if (!existsSync(manifest)) return null;
  const def = (Object.values(JSON.parse(readFileSync(manifest, 'utf8')).categories).flat() as { id: string; file: string; cells?: CellRow[] }[]).find((d) => d.id === id);
  if (!def?.cells || !existsSync(`${PACKS}${pack}/${def.file}`)) return null;
  const b = readFileSync(`${PACKS}${pack}/${def.file}`);
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const bin = 20 + n + 8;
  const read = (a: number): { array: Float32Array | Uint16Array | Uint32Array; size: number } => {
    const acc = j.accessors[a];
    const view = j.bufferViews[acc.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type as string]!;
    const Kind = ({ 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array } as const)[acc.componentType as 5126]!;
    const from = b.byteOffset + bin + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const step = view.byteStride ? view.byteStride / Kind.BYTES_PER_ELEMENT : size;
    const all = new Kind(b.buffer.slice(from, from + ((acc.count - 1) * step + size) * Kind.BYTES_PER_ELEMENT) as ArrayBuffer);
    if (step === size) return { array: all, size };
    const out = new Kind(acc.count * size);
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = all[i * step + k];
    return { array: out, size };
  };
  const interior: THREE.Mesh[] = [];
  const interiorCell: number[] = [];
  for (const node of j.nodes as { name?: string; mesh?: number }[]) {
    const cell = /^cell:(\d+):/.exec(node.name ?? '');
    if (!cell || +cell[1] === 0 || node.mesh === undefined) continue;
    for (const p of j.meshes[node.mesh].primitives) {
      const g = new THREE.BufferGeometry();
      const at = read(p.attributes.POSITION);
      g.setAttribute('position', new THREE.BufferAttribute(at.array as Float32Array, 3));
      if (p.indices !== undefined) g.setIndex(new THREE.BufferAttribute(read(p.indices).array, 1));
      const m = new THREE.Mesh(g, plain);
      m.castShadow = true;
      m.layers.set(INTERIOR_LAYER);
      m.visible = false;
      interior.push(m);
      interiorCell.push(+cell[1]);
    }
  }
  return { id, cells: def.cells, interior, interiorCell };
}

// ---- A window as three's own camera, and three's own walk through it. ----

const way = new Float64Array(10);
/** Window `w` of place `p` as a camera of three's: the very place, way and opening. */
export function cameraOf(sheet: LampSheet, p: number, w: number): THREE.PerspectiveCamera {
  sheet.ways(p, w, way);
  const o = p * PLACE.size;
  const c = new THREE.PerspectiveCamera((Math.atan(way[9]) * 360) / Math.PI, 1, sheet.at[o + PLACE.near], sheet.at[o + PLACE.far]);
  c.matrixAutoUpdate = false;
  c.matrix.set(way[3], way[6], -way[0], sheet.at[o], way[4], way[7], -way[1], sheet.at[o + 1], way[5], way[8], -way[2], sheet.at[o + 2], 0, 0, 0, 1);
  c.updateMatrixWorld(true);
  c.updateProjectionMatrix();
  return c;
}

/** What three would draw of `scene` through a camera, by its own rule (shown, on a layer it sees, met by its view), of what the game says casts. */
export function threeDraws(scene: THREE.Object3D, camera: THREE.PerspectiveCamera, mask: number, casts: (o: Thing) => boolean = lampCasts): Set<THREE.Object3D> {
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const out = new Set<THREE.Object3D>();
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    const t = o as Thing;
    if ((o.layers.mask & mask) !== 0 && (t.isMesh || t.isLine || t.isPoints) && casts(t) && (!o.frustumCulled || frustum.intersectsObject(o as THREE.Mesh))) out.add(o);
    for (const c of o.children) walk(c);
  };
  walk(scene);
  return out;
}

/** The same with a house's own pieces shown, as a pass that draws its rooms has them. */
export function threeDrawsHouse(scene: THREE.Object3D, own: readonly THREE.Object3D[], camera: THREE.PerspectiveCamera, mask: number): Set<THREE.Object3D> {
  const was = own.map((o) => o.visible);
  const mine = new Set(own);
  for (const o of own) o.visible = true;
  try {
    return threeDraws(scene, camera, mask, (o) => (mine.has(o) ? mayCast(o) : lampCasts(o)));
  } finally {
    own.forEach((o, i) => (o.visible = was[i]));
  }
}

const v = new THREE.Vector3();
/** Every triangle of a thing where it stands, nine numbers each. */
export function triangles(o: Thing): Float64Array {
  const at = o.geometry.attributes.position;
  const index = o.geometry.index;
  const n = index ? index.count : at.count;
  const copies = o.isInstancedMesh ? o.count : 1;
  const out = new Float64Array(n * 3 * copies);
  const m = new THREE.Matrix4();
  if (o.isSkinnedMesh) o.skeleton.update();
  for (let c = 0; c < copies; c++) {
    if (o.isInstancedMesh) (o as unknown as THREE.InstancedMesh).getMatrixAt(c, m).premultiply(o.matrixWorld);
    else m.copy(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      const k = index ? index.getX(i) : i;
      (o as unknown as THREE.Mesh).getVertexPosition(k, v).applyMatrix4(m);
      out[(c * n + i) * 3] = v.x;
      out[(c * n + i) * 3 + 1] = v.y;
      out[(c * n + i) * 3 + 2] = v.z;
    }
  }
  return out;
}

/** What window `w` of place `p` shows of `things`: the metres along its way to the nearest of them, `across` by `across` rays, 0 for none. */
export function picture(sheet: LampSheet, p: number, w: number, things: Iterable<THREE.Object3D>, across: number): Float64Array {
  sheet.ways(p, w, way);
  const o = p * PLACE.size;
  const near = sheet.at[o + PLACE.near];
  const far = sheet.at[o + PLACE.far];
  const out = new Float64Array(across * across);
  const [ex, ey, ez] = [sheet.at[o], sheet.at[o + 1], sheet.at[o + 2]];
  for (const thing of things) {
    const t = triangles(thing as Thing);
    for (let i = 0; i < t.length; i += 9) {
      const ax = t[i] - ex;
      const ay = t[i + 1] - ey;
      const az = t[i + 2] - ez;
      const e1x = t[i + 3] - t[i];
      const e1y = t[i + 4] - t[i + 1];
      const e1z = t[i + 5] - t[i + 2];
      const e2x = t[i + 6] - t[i];
      const e2y = t[i + 7] - t[i + 1];
      const e2z = t[i + 8] - t[i + 2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const d = nx * ax + ny * ay + nz * az;
      for (let y = 0; y < across; y++) {
        const up = (1 - (2 * (y + 0.5)) / across) * way[9];
        for (let x = 0; x < across; x++) {
          const right = ((2 * (x + 0.5)) / across - 1) * way[9];
          const rx = way[0] + right * way[3] + up * way[6];
          const ry = way[1] + right * way[4] + up * way[7];
          const rz = way[2] + right * way[5] + up * way[8];
          const along = nx * rx + ny * ry + nz * rz;
          if (along === 0) continue;
          const s = d / along;
          if (s < near || s > far || (out[y * across + x] !== 0 && out[y * across + x] <= s)) continue;
          const hx = rx * s - ax;
          const hy = ry * s - ay;
          const hz = rz * s - az;
          const nn = nx * nx + ny * ny + nz * nz;
          const u = (nx * (hy * e2z - hz * e2y) + ny * (hz * e2x - hx * e2z) + nz * (hx * e2y - hy * e2x)) / nn;
          const q = (nx * (e1y * hz - e1z * hy) + ny * (e1z * hx - e1x * hz) + nz * (e1x * hy - e1y * hx)) / nn;
          if (u >= 0 && q >= 0 && u + q <= 1) out[y * across + x] = s;
        }
      }
    }
  }
  return out;
}

/** The place a window belongs to. */
export function placeOf(sheet: LampSheet, w: number): number {
  return w < sheet.lamps * FACES ? Math.floor(w / FACES) : sheet.lamps + (w - sheet.lamps * FACES);
}
/** The windows of a place. */
export function windowsOf(sheet: LampSheet, p: number): number[] {
  return Array.from({ length: p < sheet.lamps ? FACES : 1 }, (_x, i) => sheet.placeFirst[p] + i);
}
