// The windows painted on a hull's skin, cut out along their paint (tools/swg/windowcut.mjs): on a picture and a skin made up
// here. That nothing of the skin moves, that no side is left open beside a cut, that only the listed panes are taken, and what
// the model says of them to the game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAINTED_WINDOWS, cutPaintedWindows, inPaint, paintOutline } from '../windowcut.mjs';
import { buildGlb } from '../glb.mjs';
import { encodePng } from '../png.mjs';

let n = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  n++;
  console.log(`ok   ${what}`);
};

// ---- A picture: metal, a round black pane with a bar across it and a speck on it, and a black patch beside it that is no pane.
const S = 128;
const rgba = new Uint8Array(S * S * 4);
const dist = (x: number, y: number): number => Math.hypot(x + 0.5 - 64, y + 0.5 - 60);
const black = (x: number, y: number): boolean => dist(x, y) < 30 && !(x >= 62 && x < 66);
for (let y = 0; y < S; y++)
  for (let x = 0; x < S; x++) {
    const shade = x >= 100 && x < 112 && y >= 50 && y < 80;
    const speck = x >= 48 && x < 51 && y >= 58 && y < 61;
    const v = speck ? 160 : black(x, y) || shade ? 10 : 170;
    rgba.set([v, Math.max(0, v - 20), Math.max(0, v - 60), 255], 4 * (y * S + x));
  }
const picture = { width: S, height: S, rgba };
const panes = [[50 / S, 50 / S], [80 / S, 60 / S]];
const row = { min: [-2, -2, -2], max: [2, 2, 2], dark: 90, panes };

const rings = paintOutline(picture, [0, 0, S, S], row.dark, panes);
const area = (r: number[][]): number => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
let dark = 0;
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (black(x, y)) dark++;
ok(rings.length === 2, `the two panes either side of the bar, and nothing else, have an outline (${rings.length})`);
ok(Math.abs(rings.reduce((s, r) => s + area(r), 0) - dark) < dark * 0.02, 'the outlines hold the black texels, within 2 in a hundred');
ok(rings.every((r) => r.length < 60), `an outline is a few straight lines, not a stair of texels (${rings.map((r) => r.length).join(', ')} points)`);
ok(inPaint(rings, 50, 50) && inPaint(rings, 49.5, 59.5) && !inPaint(rings, 64, 60) && !inPaint(rings, 106, 60), 'a speck goes with its pane; the bar and the black patch that is no pane do not');
const moved = paintOutline(picture, [-S, S, 0, 2 * S], row.dark, panes);
ok(moved.length === 2 && moved.every((r, i) => r.every(([x, y], k) => Math.abs(x + S - rings[i][k][0]) < 1e-9 && Math.abs(y - S - rings[i][k][1]) < 1e-9)), 'the picture repeats: the same outline a picture further on');

{
  // Grey-blue panes in a hull whose seams are as dark as they are: two squares side by side with a dark grey seam between them, the edge of the second a stair of two texels.
  const grey = new Uint8Array(S * S * 4);
  const first = (x: number, y: number): boolean => x >= 20 && x < 56 && y >= 30 && y < 90;
  const second = (x: number, y: number): boolean => x >= 60 && x < 100 + (Math.floor(y / 2) % 2) && y >= 30 && y < 90;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const seam = x >= 56 && x < 60;
      grey.set(first(x, y) || second(x, y) ? [98, 106, 118, 255] : seam ? [100, 104, 100, 255] : [180, 186, 184, 255], 4 * (y * S + x));
    }
  const plates = { width: S, height: S, rgba: grey };
  const spots = [[40 / S, 60 / S], [80 / S, 60 / S]];
  const joined = paintOutline(plates, [0, 0, S, S], 140, spots);
  const apart = paintOutline(plates, [0, 0, S, S], 140, spots, { blue: 7 });
  const coarse = paintOutline(plates, [0, 0, S, S], 140, spots, { blue: 7, smooth: 2 });
  const wide = (r: number[][]): number => Math.max(...r.map((p) => p[0])) - Math.min(...r.map((p) => p[0]));
  ok(joined.length === 1 && wide(joined[0]) > 75 && apart.length === 2 && apart.every((r) => wide(r) < 43), `a seam as dark as the paint joins two panes, and the blue of the paint tells them from it (${joined.length} patch, ${apart.length})`);
  ok(coarse.length === 2 && coarse.reduce((s, r) => s + r.length, 0) < apart.reduce((s, r) => s + r.length, 0) / 2, `and a ragged edge can be taken straight (${apart.map((r) => r.length).join(' and ')} points, ${coarse.map((r) => r.length).join(' and ')})`);
}

// ---- A skin: a bent sheet of 6 by 6 squares under the whole picture, its left half and its right half of two shaders, no point shared between them.
const N = 6;
type Prim = { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Uint8Array; indices: Uint16Array };
type Group = { shader: string; window?: boolean; primitives: Prim[] };
const sheet = (from: number, to: number, shift = 0): Prim => {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const w = to - from + 1;
  for (let j = 0; j <= N; j++)
    for (let i = from; i <= to; i++) {
      positions.push(i / N - 0.5, 0.2 * Math.sin((i / N) * 3 + j / N), j / N - 0.5);
      const l = Math.hypot(0.3 * i, 1, 0.1 * j);
      normals.push((0.3 * i) / l, 1 / l, (0.1 * j) / l);
      uvs.push(i / N + shift, j / N - shift);
      colors.push(i * 20, j * 20, 255, 255);
    }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < to - from; i++) {
      const a = j * w + i;
      // The squares' diagonals turn about, so a cut crosses sides of every kind.
      indices.push(...((i + j) % 2 ? [a, a + 1, a + w, a + 1, a + w + 1, a + w] : [a, a + 1, a + w + 1, a, a + w + 1, a + w]));
    }
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), uvs: Float32Array.from(uvs), colors: Uint8Array.from(colors), indices: Uint16Array.from(indices) };
};
const skin = (shift = 0): Group[] => [
  { shader: 'shader/left.sht', primitives: [sheet(0, 3, shift)] },
  { shader: 'shader/right.sht', primitives: [sheet(3, N, shift)] },
];
const old = skin();
const cut = cutPaintedWindows(old, row, () => picture) as Group[];
ok(cut.map((g) => `${g.shader.slice(7, -4)}${g.window ? ' window' : ''}`).join(', ') === 'left, left window, right, right window', 'each shader keeps its metal and gets its window straight after it');

type Tri = { p: number[][]; uv: number[][]; window: boolean };
const tris = (groups: Group[]): Tri[] =>
  groups.flatMap((g) =>
    g.primitives.flatMap((q) =>
      Array.from({ length: q.indices.length / 3 }, (_, t) => {
        const v = [0, 1, 2].map((k) => q.indices[3 * t + k]);
        return { p: v.map((i) => [...q.positions.subarray(3 * i, 3 * i + 3)]), uv: v.map((i) => [...q.uvs.subarray(2 * i, 2 * i + 2)]), window: !!g.window };
      }),
    ),
  );
const size = ({ p: [a, b, c] }: Tri): number => {
  const u = a.map((x, k) => b[k] - x);
  const v = a.map((x, k) => c[k] - x);
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
};
const whole = (list: Tri[]): number => list.reduce((s, t) => s + size(t), 0);
const before = tris(old);
const after = tris(cut);
ok(Math.abs(whole(before) - whole(after)) < 1e-6, 'the pieces cover the skin once, no more and no less');
ok(after.every((t) => size(t) > 0), 'no piece is flat');
const textured = (list: Tri[]): number => list.reduce((s, t) => s + (S * S * ((t.uv[1][0] - t.uv[0][0]) * (t.uv[2][1] - t.uv[0][1]) - (t.uv[2][0] - t.uv[0][0]) * (t.uv[1][1] - t.uv[0][1]))) / 2, 0);
ok(before.every((t) => Math.sign(textured([t])) === Math.sign(textured([before[0]]))) && after.every((t) => Math.sign(textured([t])) === Math.sign(textured([before[0]]))), 'every piece is wound as the skin was');
ok(Math.abs(Math.abs(textured(after.filter((t) => t.window))) - rings.reduce((s, r) => s + area(r), 0)) < 1, 'the windows are the outlines, to one texel');

// The picture lies where it lay: at the middle of every piece the skin as it was has the same point under the same texel.
const share = (t: Tri, u: number, v: number): number[] => {
  const [[ax, ay], [bx, by], [cx, cy]] = t.uv;
  const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  const b = ((u - ax) * (cy - ay) - (cx - ax) * (v - ay)) / d;
  const c = ((bx - ax) * (v - ay) - (u - ax) * (by - ay)) / d;
  return [1 - b - c, b, c];
};
const off = Math.max(
  ...after.map((t) => {
    const mid = [0, 1].map((c) => (t.uv[0][c] + t.uv[1][c] + t.uv[2][c]) / 3);
    const at = [0, 1, 2].map((c) => (t.p[0][c] + t.p[1][c] + t.p[2][c]) / 3);
    const from = before.map((o) => ({ o, w: share(o, mid[0], mid[1]) })).filter(({ w }) => w.every((s) => s > -1e-6));
    return Math.min(...from.map(({ o, w }) => Math.hypot(...[0, 1, 2].map((c) => w[0] * o.p[0][c] + w[1] * o.p[1][c] + w[2] * o.p[2][c] - at[c]))));
  }),
);
ok(off < 1e-5, `no texel has moved on the skin (${(off * 1e6).toFixed(2)} thousandths of a millimetre at the most)`);

// Every side inside the sheet belongs to two pieces, across the two shaders as well: nothing to see the sky through.
const spot = (p: number[]): string => p.map((c) => Math.round(c * 1e5)).join(',');
const sides = new Map<string, number>();
for (const t of after) for (let k = 0; k < 3; k++) {
  const key = [spot(t.p[k]), spot(t.p[(k + 1) % 3])].sort().join('|');
  sides.set(key, (sides.get(key) ?? 0) + 1);
}
const rim = (p: string): boolean => p.split(',').some((c, k) => k !== 1 && Math.abs(Math.abs(Number(c)) - 50000) < 2);
ok([...sides].every(([key, count]) => count === 2 || (count === 1 && key.split('|').every(rim))), 'every side inside the skin belongs to two pieces, so no crack shows beside a cut');

const same = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);
const again = cutPaintedWindows(skin(2), row, () => picture) as Group[];
ok(again.length === 4 && again.every((g, i) => g.primitives.every((q, k) => q.indices.length === cut[i].primitives[k].indices.length)), 'a skin whose coordinates lie two pictures away is cut the same');
ok(cutPaintedWindows(old, { ...row, panes: [[5 / S, 5 / S]] }, () => picture) === old && cutPaintedWindows(old, { ...row, min: [5, 5, 5], max: [6, 6, 6] }, () => picture) === old && cutPaintedWindows(old, row, () => null) === old, 'no pane there, no skin in the box or no picture: the very same groups');
// The box is told in the converted model's space, whose X is the archive's turned about.
const half = cutPaintedWindows(old, { ...row, min: [0.05, -2, -2] }, () => picture) as Group[];
ok(half.some((g) => g.window && g.shader === 'shader/left.sht') && !half.some((g) => g.window && g.shader === 'shader/right.sht'), 'the box is read in the converted model, X turned about');
const near = cut[0].primitives[0];
ok(near.normals.length === near.positions.length && Array.from({ length: near.normals.length / 3 }, (_, i) => Math.hypot(...near.normals.subarray(3 * i, 3 * i + 3))).every((l) => Math.abs(l - 1) < 1e-5) && near.colors instanceof Uint8Array && near.colors.length === (near.positions.length / 3) * 4, 'every point keeps a way it faces, one long, and its colour');

// ---- What the model says.
const texture = { path: 'texture/hull.dds', png: encodePng(S, S, rgba) };
const glb: Buffer = buildGlb([{ name: 'hull', groups: cut, hardpoints: [] }], { textures: new Map([['shader/left.sht', texture], ['shader/right.sht', texture]]) });
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
const used = json.meshes[0].primitives.map((q: { material: number }) => json.materials[q.material]);
ok(same(used.map((m: { extras?: { window?: boolean } }) => (m.extras?.window ? 1 : 0)), [0, 1, 0, 1]), "the window's material is marked, the metal's is not");
ok(used[0].name === used[1].name && used[0].pbrMetallicRoughness.baseColorTexture.index === used[1].pbrMetallicRoughness.baseColorTexture.index && json.images.length === 1, 'both wear one shader and one picture, so the paint finds both and nothing is held twice');
ok(!used[1].extras.glass && (used[1].alphaMode ?? 'OPAQUE') === 'OPAQUE', 'the window is skin until the game draws it clear: solid, and no glass by name');

const garage = readFileSync(new URL('../../../src/vehicles/garage.ts', import.meta.url), 'utf8');
ok(garage.includes('m.material.userData.window === true') && garage.includes('solid.filter((_, i) => cut[i] || painted[i])'), 'the garage takes a marked part for a window');
const cli = readFileSync(new URL('../cli.mjs', import.meta.url), 'utf8');
ok(cli.split('windows: PAINTED_WINDOWS[id]').length === 3 && cli.split('opts.windows').length === 4, "the ships' own hulls and the gallery's machines are the ones it is asked for");
ok(PAINTED_WINDOWS.snowspeeder.blue > 0 && PAINTED_WINDOWS.snowspeeder.smooth > 1, "the T-47's are cut by their blue and taken straight");
ok(Object.keys(PAINTED_WINDOWS).sort().join() === 'naboo_starfighter_base,snowspeeder,vwing_body', "the N-1's, the V-wing's and, among the speeders, the T-47's");
ok(Object.values(PAINTED_WINDOWS).every((r) => r.panes.length && r.panes.flat().every((c) => c >= 0 && c < 1) && r.dark > 0 && r.min.every((c, k) => c < r.max[k])), 'every listed hull names its panes and its box');
console.log(`${n} checks passed`);
