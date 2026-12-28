// Which rooms have a window (`src/world/roomWindows.ts`): a see-through piece of the room's own mesh with nothing solid behind it.
//   1. a made-up room, a box with a hole or a doorway in one wall: a pane in the hole is a window; the same pane before the wall, over the
//      doorway, in the middle of the room, or cut into pieces too small to be one is none, and a room with no see-through piece is none;
//   2. the answer is the room's own, whatever stands in the rooms beside it, and the outer shell's glass is nobody's;
//   3. the real packs, where they are converted: the Theed palace's three rooms with great windows and no other; the asteroid bunker's;
//      not the corvette's bridge, whose window its file lists as a doorway to the outside; and none of the rooms full of lamps, tanks, glasses and screens (the cantinas, the cloning halls, the hospitals,
//      the starports, Jabba's palace), which is where leaving the sky out saves something.
//
// Run: node tools/swg/tests/roomWindows.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import type { Portal } from '../../../src/world/assetPack.ts';
import { roomWindows, type WindowModel } from '../../../src/world/roomWindows.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type V = [number, number, number];
type Piece = WindowModel['primitives'][number];

/** Quads as one piece of a room's mesh, each its four corners in turn, cut into `n` by `n` where asked. */
function piece(cell: number, clear: boolean, quads: V[][], n = 1): Piece {
  const at: number[] = [];
  for (const [a, b, c, d] of quads) {
    const p = (u: number, v: number): V => [0, 1, 2].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v) as V;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const [p0, p1, p2, p3] = [p(i / n, j / n), p((i + 1) / n, j / n), p((i + 1) / n, (j + 1) / n), p(i / n, (j + 1) / n)];
        at.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  const material = new THREE.MeshBasicMaterial();
  material.transparent = clear;
  return { geometry, material, cell };
}

/** An upright quad across the room at depth `z`. */
const across = (x0: number, x1: number, y0: number, y1: number, z: number): V[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
/** A room 8 m by 3 m by 8 m, moved along x, its wall at z = 4 whole or with a hole 2 m wide and high in it. */
function room(cell: number, hole: boolean, x = 0): Piece {
  const s = (q: V[]): V[] => q.map(([a, b, c]) => [a + x, b, c]);
  const walls: V[][] = [
    [[-4, 0, -4], [4, 0, -4], [4, 0, 4], [-4, 0, 4]],
    [[-4, 3, -4], [4, 3, -4], [4, 3, 4], [-4, 3, 4]],
    across(-4, 4, 0, 3, -4),
    [[-4, 0, -4], [-4, 0, 4], [-4, 3, 4], [-4, 3, -4]],
    [[4, 0, -4], [4, 0, 4], [4, 3, 4], [4, 3, -4]],
  ];
  if (hole) walls.push(across(-4, -1, 0, 3, 4), across(1, 4, 0, 3, 4), across(-1, 1, 0, 0.5, 4), across(-1, 1, 2.5, 3, 4));
  else walls.push(across(-4, 4, 0, 3, 4));
  return piece(cell, false, walls.map(s));
}
const pane = (cell: number, z: number, n = 1): Piece => piece(cell, true, [across(-1, 1, 0.5, 2.5, z)], n);
const door = (from: number, to: number): Pick<Portal, 'verts' | 'indices' | 'links'> => ({ verts: across(-1, 1, 0.5, 2.5, 4).map((v) => new THREE.Vector3(...v)), indices: [0, 1, 2, 0, 2, 3], links: [{ from, to }] });
const said = (primitives: Piece[], portals: WindowModel['portals'] = []): string => {
  const w = roomWindows({ primitives, portals });
  return w ? [...w].flatMap((x, i) => (x ? [i] : [])).join() : 'none';
};

// ------------------------------------------------------------------------------------------------ 1. one room
{
  ok(said([room(1, true), pane(1, 4)]) === '1', 'a pane in a hole of the wall is a window');
  ok(said([room(1, true), pane(1, 4, 5)]) === '1', 'cut into fifty triangles it is one still');
  ok(said([room(1, false), pane(1, 3.99)]) === 'none', 'the same pane hung before a whole wall is a picture, not a window');
  ok(said([room(1, true), pane(1, 0)]) === '1' && said([room(1, false), pane(1, 0)]) === 'none', 'in the middle of the room it is asked what stands behind it: a hole in the wall there makes it one, a wall does not');
  ok(said([room(1, true), pane(1, 4)], [door(1, 2)]) === 'none', 'a pane in a doorway the building lists is none: what lies past a doorway is the flood\'s to say');
  ok(said([room(1, true), pane(1, 4)], [door(2, 0)]) === '1', "and another room's doorway closes nothing of this one");
  ok(said([room(1, true), pane(1, 4), piece(1, false, [across(-1, 1, 0.5, 2.5, 4)])]) === '1', "a solid piece in the pane's own plane (a grille, whose holes the shape does not show) does not close it");
  ok(said([room(1, true), pane(1, 4, 12)]) === 'none', 'in pieces smaller than any pane (a lamp, a glass) it is not asked');
  ok(said([room(1, true)]) === 'none' && said([]) === 'none', 'a hole with nothing in it is not looked for, and a model with no rooms has none');
}

// ------------------------------------------------------------------------------------------------ 2. several rooms
{
  // Room 2 stands right before room 1's window; room 3's glass hangs before its own wall.
  const beyond = piece(2, false, [across(-4, 4, 0, 3, 4.5)]);
  ok(said([room(1, true), pane(1, 4), beyond, room(3, false), pane(3, 3)]) === '1', "a room's own mesh alone is asked: what stands in the next one does not close its window, and nobody else is given one");
  ok(said([room(0, true), pane(0, 4), room(1, false)]) === 'none', "the outer shell's glass is no room's");
}

// ------------------------------------------------------------------------------------------------ 3. the real packs
interface Def {
  id: string;
  file: string;
  cells?: { index: number; name: string; portals?: { geometry: number; target: number }[] }[];
  portals?: { v: V[]; i: number[] }[];
}
const root = new URL('../../../assets-private/', import.meta.url);

/** A converted building as `AssetPack.model` hands it over: each room's pieces and the doorways, out of its own file. */
function modelOf(pack: string, id: string): (WindowModel & { triangles: number }) | null {
  const manifest = new URL(`${pack}/manifest.json`, root);
  if (!existsSync(manifest)) return null;
  const def = Object.values((JSON.parse(readFileSync(manifest, 'utf8')) as { categories: Record<string, Def[]> }).categories).flat().find((d) => d.id === id);
  const file = def && new URL(`${pack}/${def.file}`, root);
  if (!def || !file || !existsSync(file)) return null;
  const b = readFileSync(file);
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const bin = b.subarray(20 + n + 8);
  const wide: Record<number, number> = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 };
  const read = (k: number, size: number): number[] => {
    const a = g.accessors[k];
    const v = g.bufferViews[a.bufferView];
    const w = wide[a.componentType];
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const step = v.byteStride ?? w * size;
    const out: number[] = [];
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < size; c++) {
        const q = off + i * step + c * w;
        out.push(a.componentType === 5126 ? bin.readFloatLE(q) : w === 4 ? bin.readUInt32LE(q) : w === 2 ? bin.readUInt16LE(q) : bin[q]);
      }
    return out;
  };
  const primitives: Piece[] = [];
  let triangles = 0;
  for (const node of g.nodes) {
    const m = /^cell:(\d+)/.exec(node.name ?? '');
    if (!m || node.mesh === undefined) continue;
    for (const p of g.meshes[node.mesh].primitives) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(read(p.attributes.POSITION, 3)), 3));
      if (p.indices !== undefined) geometry.setIndex(read(p.indices, 1));
      triangles += (geometry.index ?? geometry.getAttribute('position')).count / 3;
      const material = new THREE.MeshBasicMaterial();
      material.transparent = g.materials[p.material]?.alphaMode === 'BLEND';
      primitives.push({ geometry, material, cell: Number(m[1]) });
    }
  }
  const portals = (def.portals ?? []).map((p) => ({ verts: p.v.map((v) => new THREE.Vector3(...v)), indices: p.i.filter((k) => k >= 0 && k < p.v.length), links: [] as { from: number; to: number }[] }));
  for (const c of def.cells ?? []) for (const l of c.portals ?? []) portals[l.geometry]?.links.push({ from: c.index, to: l.target });
  return { primitives, portals, triangles };
}

const REAL: [string, string, string, string][] = [
  ['naboo', 'thm_nboo_thed_theed_palace', 'the Theed palace', '12,20,26'],
  ['kashyyyk_pob_dungeons', 'thm_spc_asteroid_bunker_s01', 'the asteroid bunker', '4,5,26,28,33,34,37,38,39,42,45,49'],
  ['dungeon1', 'thm_spc_corvette_dungeon', "the corvette (its bridge looks out through a doorway its file lists)", 'none'],
  ['tatooine', 'thm_tato_cantina', 'the Mos Eisley cantina (lamps in its alcoves)', 'none'],
  ['naboo', 'thm_nboo_cantina', "Naboo's cantina (lamps in the main room)", 'none'],
  ['tatooine', 'mun_tato_starport_s01_u01', "Tatooine's starport (a sign)", 'none'],
  ['tatooine', 'mun_tato_cloning_s01', "Tatooine's cloning hall (tanks, screens and glass walls)", 'none'],
  ['tatooine', 'mun_tato_hospital_s01', "Tatooine's hospital (bacta tanks)", 'none'],
  ['tatooine', 'thm_tato_jabbas_palace', "Jabba's palace (glasses and hookahs)", 'none'],
];
let real = 0;
const cost: string[] = [];
for (const [pack, id, name, want] of REAL) {
  const m = modelOf(pack, id);
  if (!m) {
    console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
    continue;
  }
  real++;
  const t0 = performance.now();
  const w = roomWindows(m);
  const ms = performance.now() - t0;
  const rooms = w ? [...w].flatMap((x, i) => (x ? [i] : [])).join() : 'none';
  cost.push(`${name.replace(/ \(.*/, '')} ${ms.toFixed(1)}`);
  ok(rooms === want, `${name}: rooms with a window: ${rooms} (${m.triangles} triangles)`);
}
if (!real) console.log('skip the converted packs are not here (assets-private/<planet>/manifest.json)');
else console.log(`     worked out once a model, in ms: ${cost.join(', ')}`);

console.log(`\nroomWindows: ${checks} checks passed`);
