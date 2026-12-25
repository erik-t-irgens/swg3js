// The lowest shape of a placed thing, read out of its converted file for the land's shadow (`landBlockers.ts`): triangles and
// nothing else. No picture, no material and nothing for the card is made, and what is read is let go once its heights are
// stamped, so a world's towers cost the memory of one shape at a time.
//
// A converted file is one JSON part and one part of plain numbers, so a shape needs the JSON and the few runs of numbers its
// triangles stand in: `read` is asked for those alone, and a server that answers with the whole file is taken as it comes.
//
// Which triangles: the lowest level the far copy of a landmark is drawn at (`lowestPieces` in `landmarks.ts`), by the same rule
// (`drawnLevels`), and of a building with rooms only its outside.
import { drawnLevels } from '../lodLevels.ts';

/** What a shape is read by: the model's file, its levels as its manifest entry has them, and whether it is a building with rooms. */
export interface ShapeDef {
  file: string;
  lods?: readonly { level: number; near: number; prims: number }[];
  rooms?: boolean;
}

/** Bytes `start` to `end` (past the last) of a file; a reader that cannot take a part of one hands back the whole, from nought. */
export type ReadRange = (file: string, start: number, end: number) => Promise<{ bytes: Uint8Array; start: number } | null>;

/** The first ask of a file: long enough for most files' whole JSON part. */
export const HEAD_BYTES = 65536;
/** Two runs of numbers nearer than this are read as one: a second ask costs more than the bytes between them. */
export const JOIN_BYTES = 65536;

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  matrix?: number[];
}
interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}
interface Gltf {
  scene?: number;
  scenes?: { name?: string; nodes?: number[] }[];
  nodes?: GltfNode[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number; material?: number }[] }[];
  materials?: ShapeMaterial[];
  accessors?: GltfAccessor[];
  bufferViews?: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}

const FLOAT = 5126;
const INDEX_BYTES: Record<number, number> = { 5121: 1, 5123: 2, 5125: 4 };
const LODS_SCENE = /^lods(_\d+)?$/;

/** A material as the file's JSON tells it. */
export interface ShapeMaterial {
  name?: string;
  alphaMode?: string;
  extras?: Record<string, unknown>;
}
/**
 * Whether what wears a material throws a shade: the placed things' own rule (`castsShadow` in `surfaces.ts`) as the file tells it, so a
 * waterfall, a glow and a wall nobody sees are no more solid to the land's shadow than to the near maps.
 */
export function throwsShade(m: ShapeMaterial | undefined): boolean {
  if (!m) return true;
  if (m.extras?.noShadow || m.extras?.invisible) return false;
  return m.alphaMode !== 'BLEND' || !/(^|[/_])wter_|water/i.test(m.name ?? '');
}

/** A node's own matrix, column by column. */
function matrixOf(n: GltfNode): number[] {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function times(a: readonly number[], b: readonly number[]): number[] {
  const o = new Array<number>(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

interface Piece {
  position: number;
  indices: number | undefined;
  matrix: number[];
}

/** The pieces of the lowest level a far copy is drawn at: its `lod:<n>` node's in the `lods` scene, else the model's own outside. */
export function lowestPiecesOf(j: Gltf, def: ShapeDef): Piece[] {
  const out: Piece[] = [];
  let pieces = false;
  const nodes = j.nodes ?? [];
  const take = (i: number, m: number[], keep: (name: string, was: boolean) => boolean, was: boolean): void => {
    const n = nodes[i];
    if (!n) return;
    const at = n.matrix || n.translation || n.rotation || n.scale ? times(m, matrixOf(n)) : m;
    const on = keep(n.name ?? '', was);
    if (on && n.mesh !== undefined) {
      for (const p of j.meshes?.[n.mesh]?.primitives ?? []) {
        if ((p.mode ?? 4) !== 4 || p.attributes.POSITION === undefined) continue;
        pieces = true;
        if (!throwsShade(p.material === undefined ? undefined : j.materials?.[p.material])) continue;
        out.push({ position: p.attributes.POSITION, indices: p.indices, matrix: at });
      }
    }
    for (const c of n.children ?? []) take(c, at, keep, on);
  };
  const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const lods = def.lods;
  if (lods && lods.length > 1) {
    const kept = drawnLevels(lods.map((l) => l.near));
    const row = lods[kept[kept.length - 1]];
    const scene = j.scenes?.find((s) => LODS_SCENE.test(s.name ?? ''));
    if (kept.length > 1 && scene) {
      const name = `lod:${row.level}`;
      for (const r of scene.nodes ?? []) take(r, one, (n, was) => (/^lod:\d+$/.test(n) ? n === name : was), false);
      // A level the artists left empty is drawn as nothing, so it shades nothing; one the file does not hold falls to the model's own.
      if (pieces || row.prims === 0) return out;
    }
  }
  const rooms = def.rooms === true;
  for (const r of j.scenes?.[j.scene ?? 0]?.nodes ?? []) {
    take(r, one, (n, was) => {
      const cell = /^cell:(\d+)/.exec(n);
      return cell ? Number(cell[1]) === 0 : was;
    }, !rooms);
  }
  return out;
}

/** A model's lowest shape as triangles in its own space, nine numbers each; null where its file cannot be read as one. */
export async function readLowShape(read: ReadRange, def: ShapeDef): Promise<Float32Array | null> {
  let held: { bytes: Uint8Array; start: number }[] = [];
  const get = async (start: number, end: number): Promise<Uint8Array | null> => {
    for (const h of held) if (start >= h.start && end <= h.start + h.bytes.length) return h.bytes.subarray(start - h.start, end - h.start);
    const got = await read(def.file, start, end);
    if (!got || got.start > start || got.start + got.bytes.length < end) return null;
    held.push(got);
    return got.bytes.subarray(start - got.start, end - got.start);
  };
  const first = await read(def.file, 0, HEAD_BYTES);
  if (!first || first.start !== 0 || first.bytes.length < 28) return null;
  held.push(first);
  const v = new DataView(first.bytes.buffer, first.bytes.byteOffset, first.bytes.byteLength);
  if (v.getUint32(0, true) !== 0x46546c67 || v.getUint32(16, true) !== 0x4e4f534a) return null;
  const jsonLength = v.getUint32(12, true);
  const json = await get(20, 20 + jsonLength);
  if (!json) return null;
  const j = JSON.parse(new TextDecoder().decode(json)) as Gltf;
  const bin = 20 + jsonLength + 8;
  const pieces = lowestPiecesOf(j, def);
  // The runs of numbers wanted, joined where they stand close.
  const runOf = (a: number, bytes: number): [number, number] => {
    const acc = j.accessors![a];
    const view = j.bufferViews![acc.bufferView!];
    const at = bin + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const stride = view.byteStride ?? bytes;
    return [at, at + stride * (acc.count - 1) + bytes];
  };
  const usable = pieces.filter((p) => {
    const acc = j.accessors?.[p.position];
    if (!acc || acc.componentType !== FLOAT || acc.type !== 'VEC3' || acc.bufferView === undefined || !acc.count) return false;
    if (p.indices === undefined) return true;
    const ix = j.accessors?.[p.indices];
    return !!ix && ix.bufferView !== undefined && INDEX_BYTES[ix.componentType] !== undefined;
  });
  if (!usable.length) return pieces.length ? null : new Float32Array(0);
  const runs: [number, number][] = [];
  for (const p of usable) {
    runs.push(runOf(p.position, 12));
    if (p.indices !== undefined) runs.push(runOf(p.indices, INDEX_BYTES[j.accessors![p.indices].componentType]));
  }
  runs.sort((a, b) => a[0] - b[0]);
  const joined: [number, number][] = [];
  for (const r of runs) {
    const last = joined[joined.length - 1];
    if (last && r[0] - last[1] < JOIN_BYTES) last[1] = Math.max(last[1], r[1]);
    else joined.push([r[0], r[1]]);
  }
  for (const [a, b] of joined) if (!(await get(a, b))) return null;
  let count = 0;
  for (const p of usable) count += Math.floor(j.accessors![p.indices ?? p.position].count / 3);
  const out = new Float32Array(count * 9);
  let o = 0;
  for (const p of usable) {
    const acc = j.accessors![p.position];
    const [at, end] = runOf(p.position, 12);
    const pos = (await get(at, end))!;
    const pv = new DataView(pos.buffer, pos.byteOffset, pos.byteLength);
    const stride = j.bufferViews![acc.bufferView!].byteStride ?? 12;
    let iv: DataView | null = null;
    let iBytes = 0;
    if (p.indices !== undefined) {
      iBytes = INDEX_BYTES[j.accessors![p.indices].componentType];
      const [ia, ib] = runOf(p.indices, iBytes);
      const raw = (await get(ia, ib))!;
      iv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    }
    const n = Math.floor(j.accessors![p.indices ?? p.position].count / 3) * 3;
    const m = p.matrix;
    for (let k = 0; k < n; k++) {
      const i = iv ? (iBytes === 2 ? iv.getUint16(k * 2, true) : iBytes === 4 ? iv.getUint32(k * 4, true) : iv.getUint8(k)) : k;
      const x = pv.getFloat32(i * stride, true);
      const y = pv.getFloat32(i * stride + 4, true);
      const z = pv.getFloat32(i * stride + 8, true);
      out[o++] = m[0] * x + m[4] * y + m[8] * z + m[12];
      out[o++] = m[1] * x + m[5] * y + m[9] * z + m[13];
      out[o++] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
  }
  held = [];
  return out;
}
