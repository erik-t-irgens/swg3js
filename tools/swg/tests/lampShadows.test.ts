// The shadows of a building's lamps, all in one sheet whose windows are kept until something in them moves (`src/world/lamps/lampSheet.ts`,
// `casters.ts`, `shadowTurns.ts`, `keptShadows.ts`; `src/core/gpu/lampRound.ts`): which lamp holds which windows, what stands in each of them against three's
// own walk (in made-up rooms and in ten converted houses where they are on this computer), the real portal renderer keeping windows over
// hundreds of frames against a picture of everything drawn afresh, to the bit, and the round itself on a renderer that stands in for three.
//
// Run: node tools/swg/tests/lampShadows.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GPU } from '../../../src/core/gpuSwitch.ts';
import { ACTOR_LAYER, INTERIOR_LAYER, PortalRenderer } from '../../../src/world/portalRender.ts';
import { ROUTE_KIND } from '../../../src/world/portalCull.ts';
import { Casters, type House, type Thing } from '../../../src/world/lamps/casters.ts';
import { ACROSS, FACES, LampSheet, PLACE, SPOT_ROW, windowsFor, type SheetLight } from '../../../src/world/lamps/lampSheet.ts';
import { ShadowTurns } from '../../../src/world/lamps/shadowTurns.ts';
import { LampRound } from '../../../src/core/gpu/lampRound.ts';
import { LAMP_TUNE } from '../../../src/world/lamps/lampTune.ts';
import { body, box, cameraOf, MASK, mesh, picture, placeOf, plain, realHouse, rolls, threeDraws, threeDrawsHouse, triangles, windowsOf } from './lampStand.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const lampAt = (x: number, y: number, z: number, reach: number): THREE.PointLight => {
  const l = new THREE.PointLight(0xffffff, 1, reach);
  l.position.set(x, y, z);
  l.updateMatrixWorld(true);
  return l;
};
const spotAt = (x: number, y: number, z: number, tx: number, ty: number, tz: number, reach: number, angle: number): THREE.SpotLight => {
  const l = new THREE.SpotLight(0xffffff, 1, reach, angle);
  l.position.set(x, y, z);
  l.target.position.set(tx, ty, tz);
  l.updateMatrixWorld(true);
  l.target.updateMatrixWorld(true);
  return l;
};
const NONE: House = { interior: [] };

// ---- Which windows a frame draws. ----
{
  const N = 12;
  /** A run of frames: what each window shows changes by chance, it goes in and out of the picture and its lamp is itself changed now and then. */
  const run = (most: number, busy: number) => {
    const t = new ShadowTurns(N);
    const roll = rolls(most + 5);
    const sums = new Int32Array(N * 2);
    const held = new Float64Array(N).fill(-1);
    const since = new Int32Array(N);
    const seen = new Array(N).fill(false);
    let drawn = 0;
    let worst = 0;
    let atOnce = true;
    let needless = 0;
    let over = 0;
    for (let f = 0; f < 4000; f++) {
      let must = 0;
      const now: boolean[] = [];
      for (let i = 0; i < N; i++) {
        if (roll() < busy) sums[i * 2 + (f & 1)]++;
        const itself = roll() < 0.01;
        const view = roll() < 0.02 ? !seen[i] : seen[i];
        if (itself) {
          t.forget(i);
          held[i] = -1;
        }
        now[i] = view && (!seen[i] || held[i] === -1);
        seen[i] = view;
        if (view) t.ask(i, sums);
        else t.unseen(i);
        if (now[i] && held[i] !== sums[i * 2] * 4096 + sums[i * 2 + 1]) must++;
      }
      t.settle(most);
      let took = 0;
      for (let i = 0; i < N; i++) {
        const want = sums[i * 2] * 4096 + sums[i * 2 + 1];
        if (t.draw[i]) {
          if (!seen[i]) atOnce = false;
          if (held[i] === want) needless++;
          held[i] = want;
          t.drawn(i);
          took++;
        }
        const stale = seen[i] && held[i] !== want;
        since[i] = stale ? since[i] + 1 : 0;
        if (stale && now[i]) atOnce = false;
        worst = Math.max(worst, since[i]);
      }
      if (most > 0 && took > Math.max(most, must + 1)) over++;
      drawn += took;
    }
    return { drawn, worst, atOnce, needless, over };
  };
  const all = run(0, 0.3);
  ok(all.worst === 0 && all.atOnce && all.needless === 0, `with no most, every window in the picture shows this frame's things and none is drawn that would come out the same (${all.drawn} drawn of ${4000 * N})`);
  for (const most of [1, 3, 6]) {
    const r = run(most, 1);
    ok(r.atOnce && r.over === 0 && r.worst <= Math.ceil(N / most) + 4, `at most ${most} a frame: no more are drawn but for those that may not wait, which never do, and none stands more than ${r.worst} frames behind`);
  }
  const t = new ShadowTurns(1);
  const s = new Int32Array(2);
  t.ask(0, s);
  t.settle(0);
  t.ask(0, s);
  t.settle(0);
  ok(t.draw[0] === 1, 'a window picked and not drawn is picked again');
  t.drawn(0);
  t.ask(0, s);
  t.settle(0);
  assert.equal(t.draw[0], 0);
  t.forget(0);
  t.ask(0, s);
  t.settle(0);
  ok(t.draw[0] === 1, 'and one that something could not be drawn into is drawn anew');
}

// ---- Who holds windows. ----
{
  const sheet = new LampSheet();
  ok(sheet.windows === 0 && sheet.texture === null && [2, 4, 8].map(windowsFor).join() === '16,32,56', 'no lamp, no window and no picture; two, four and eight lamps take two, four and seven lines of eight with the spots');
  sheet.setLamps(2);
  const lights = [lampAt(0, 2, 0, 8), lampAt(4, 2, 0, 8), lampAt(9, 2, 0, 8), lampAt(1, 2, 1, 8)];
  const sp = spotAt(0, 3, 0, 0, 0, 0, 8, 0.6);
  sheet.step.set([0.05, 0, 1.6, 0]);
  const plan = (rows: [number, string, SheetLight][]): void => {
    sheet.askNone();
    for (const [r, k, l] of rows) sheet.ask(r, k, l);
  };
  const frame = (): string => {
    sheet.place();
    for (let p = 0; p < sheet.places; p++) if (sheet.placeKey[p] !== '' && !sheet.same(p)) sheet.drawn(p);
    sheet.write();
    return Array.from({ length: 16 }, (_x, r) => (sheet.row[r * 4] < 0 ? '' : `${r}:${sheet.row[r * 4]}*${sheet.row[r * 4 + 1].toFixed(2)}`)).filter(Boolean).join(' ');
  };
  plan([[0, 'a', lights[0]], [1, 'b', lights[1]], [2, 'c', lights[2]], [SPOT_ROW, 's', sp]]);
  ok(frame() === '0:0*1.00 1:6*1.00 8:12*1.00', 'more lamps than places: the two brightest from the eye have six windows each and the spot its one, whole at once, for their light came on in this very frame');
  plan([[3, 'b', lights[1]], [0, 'c', lights[2]], [5, 'a', lights[0]], [SPOT_ROW + 1, 's', sp]]);
  ok(frame() === '3:6*1.00 5:0*1.00 9:12*1.00', 'asked for by other rows, each keeps its windows');
  plan([[3, 'b', lights[1]], [4, 'b', lights[1]], [5, 'a', lights[0]]]);
  ok(frame() === '3:6*1.00 4:6*1.00 5:0*1.00', 'one that lights by two rows is drawn once and read by both; the spot that nobody asks for is gone at once');
  plan([[3, 'b', lights[1]], [0, 'c', lights[2]], [5, 'a', lights[0]]]);
  frame();
  // The eye walks to the third: the farthest gives its place up, but not for a hair's breadth.
  const share = (s: string, r: number): number => +(new RegExp(`(?:^| )${r}:\\d+\\*([\\d.]+)`).exec(s)?.[1] ?? 0);
  sheet.step.set([0.05, 4.8, 1.6, 0]);
  const near: string[] = [];
  for (let f = 0; f < 20; f++) near.push(frame());
  ok(near.every((s) => s === near[0]) && share(near[0], 5) === 1, 'a lamp a little brighter than one that holds windows takes no place from it');
  sheet.step.set([0.05, 9, 1.6, 0]);
  const gone: string[] = [];
  for (let f = 0; f < 20; f++) gone.push(frame());
  const a = gone.map((s) => share(s, 5));
  const c = gone.map((s) => share(s, 0));
  ok(a[0] > a[3] && a[19] === 0 && c[0] === 0 && c[19] === 1 && gone.every((_s, i) => a[i] === 0 || c[i] === 0) && share(gone[19], 3) === 1, 'walked to, it takes the place of the faintest: the one shadow fades out, then the other in, and the third stands');
  const jumps = gone.slice(1).map((_s, i) => Math.max(Math.abs(a[i + 1] - a[i]), Math.abs(c[i + 1] - c[i])));
  ok(Math.max(...jumps) < 0.16, 'and no share of a shadow moves by more than a frame of a third of a second');
  // A lamp whose light burned before anybody could say where its shadow is seen from.
  sheet.askNone();
  sheet.ask(2, 'late', lights[3], 0.1, 0, -3, 0, true);
  const late = [frame(), frame(), frame()].map((s) => share(s, 2));
  ok(late[0] === 0 && late[1] > 0 && late[2] > late[1] && late[2] < 1, 'one whose light burned without a shadow until now fades it in, however new it is');
  ok(Math.abs(sheet.eye[2 * 4 + 1] + 1) < 1e-6 && sheet.eye[2 * 4 + 3] === 11, 'and seen from three metres off its light it reaches three metres farther, so nothing the light falls on lies behind its end');
}

// ---- A rod carried round a lamp: every way from it falls in one window, where the camera of that window puts it. ----
{
  const sheet = new LampSheet();
  sheet.setLamps(2);
  const lamp = lampAt(3.2, 2.1, -7.4, 9);
  const spot = spotAt(1, 3, 2, 1.7, 0, 2.6, 7, 0.7);
  sheet.ask(1, 'a', lamp, 0.12, 0.03, -0.2, 0.01);
  sheet.ask(SPOT_ROW + 2, 's', spot, 0.2);
  sheet.place();
  for (let p = 0; p < sheet.places; p++) if (sheet.placeKey[p] !== '') sheet.drawn(p);
  sheet.write();
  const { row, eye } = sheet;
  ok(Math.abs(eye[4] - 3.23) < 1e-6 && Math.abs(eye[5] - 1.9) < 1e-6 && Math.abs(eye[6] + 7.39) < 1e-6 && Math.abs(eye[7] - 9 - Math.sqrt(0.041)) < 1e-6, 'its windows are seen from the place it was asked for with, off the light itself');
  const open = (sheet.side - 2 * sheet.edge) / sheet.side;
  /** Where a program reads a way from the lamp: the window, across and down in it (0 to 1), and the depth. */
  const read = (d: THREE.Vector3): { w: number; u: number; v: number; depth: number } => {
    const a = [Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)];
    const k = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2;
    const ahead = d.getComponent(k) > 0;
    const z = a[k];
    const u = k === 0 ? (ahead ? d.z : -d.z) : k === 1 ? -d.x : ahead ? -d.x : d.x;
    const v = k === 0 ? d.y : k === 1 ? (ahead ? -d.z : d.z) : d.y;
    return { w: row[4] + k * 2 + (ahead ? 0 : 1), u: 0.5 + (0.5 * u * open) / z, v: 0.5 - (0.5 * v * open) / z, depth: row[6] + row[7] / z };
  };
  const p = placeOf(sheet, row[4]);
  let worst = 0;
  let deep = 0;
  let out = 0;
  let across = 0;
  let last = -1;
  const met = new Set<number>();
  const at = new THREE.Vector3();
  const far = sheet.at[p * PLACE.size + PLACE.far];
  const nearest = sheet.at[p * PLACE.size + PLACE.near];
  for (let i = 0; i < 6000; i++) {
    // Round and round, from the one pole to the other.
    const turn = i * 0.101;
    const up = 1 - (2 * i) / 5999;
    const flat = Math.sqrt(1 - up * up);
    const d = new THREE.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat).multiplyScalar(0.4 + (i % 80) * 0.1);
    const r = read(d);
    met.add(r.w);
    if (r.w !== last) across++;
    last = r.w;
    const c = cameraOf(sheet, p, r.w);
    at.set(eye[4], eye[5], eye[6]).add(d).project(c);
    worst = Math.max(worst, Math.abs(at.x * 0.5 + 0.5 - r.u), Math.abs(0.5 - at.y * 0.5 - r.v));
    // (Three's own camera has near at -1 and far at 1.)
    deep = Math.max(deep, Math.abs((1 - at.z) / 2 - r.depth));
    const texel = sheet.edge / sheet.side - 1e-9;
    if (r.u < texel || r.u > 1 - texel || r.v < texel || r.v > 1 - texel) out++;
  }
  ok(met.size === FACES && across > 200 && out === 0, `all six windows met, ${across} times from one into the next, never within ${sheet.edge} texels of a window's edge`);
  ok(worst < 1e-5 && deep < 1e-5, `each way falls where the window's own camera draws it, and at its depth (${worst.toExponential(1)} of a window, ${deep.toExponential(1)})`);
  ok(Math.abs(row[6] + row[7] / nearest - 1) < 1e-5 && Math.abs(row[6] + row[7] / far) < 1e-5, 'the depth is one where the lamp begins to see and nought where it ends');
  // The spot, by its own matrix.
  const q = (SPOT_ROW + 2) * 4;
  const sw = row[q];
  const c = cameraOf(sheet, placeOf(sheet, sw), sw);
  const m = sheet.spot.subarray(2 * 16, 3 * 16);
  let bad = 0;
  for (let i = 0; i < 500; i++) {
    const roll = rolls(i + 1);
    const w = new THREE.Vector3(eye[q], eye[q + 1], eye[q + 2]).addScaledVector(new THREE.Vector3(0.7, -3, 0.6).normalize(), 1 + roll() * 5).add(new THREE.Vector3(roll() - 0.5, roll() - 0.5, roll() - 0.5));
    const s = [0, 1, 2, 3].map((k) => m[k] * w.x + m[4 + k] * w.y + m[8 + k] * w.z + m[12 + k]);
    at.copy(w).project(c);
    const u = ((sw % ACROSS) + at.x * 0.5 + 0.5) / ACROSS;
    const v = (Math.floor(sw / ACROSS) + 0.5 - at.y * 0.5) / sheet.lines;
    bad = Math.max(bad, Math.abs(s[0] / s[3] - u), Math.abs(s[1] / s[3] - v), Math.abs(s[2] / s[3] - (1 - at.z) / 2));
  }
  ok(bad < 2e-4, `and a spot's matrix puts a place where its window's camera does (${bad.toExponential(1)})`);
}

// ---- What stands in which window, against three's own walk. ----

/** Every window's things as told off against what three draws through a camera of its own there: how many it draws, those left out that show, those told off beside. */
function against(sheet: LampSheet, casters: Casters, scene: THREE.Object3D, own: readonly THREE.Object3D[]): { three: number; ours: number; missing: string[]; small: number } {
  let three = 0;
  let ours = 0;
  let small = 0;
  const missing: string[] = [];
  const s = new THREE.Sphere();
  const eye = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let p = 0; p < sheet.places; p++) {
    if (sheet.placeKey[p] === '') continue;
    eye.fromArray(sheet.at, p * PLACE.size);
    const far = sheet.at[p * PLACE.size + PLACE.far];
    for (const w of windowsOf(sheet, p)) {
      const camera = cameraOf(sheet, p, w);
      const theirs = threeDrawsHouse(scene, own, camera, MASK);
      const mine = new Set<THREE.Object3D>();
      for (let i = 0; i < casters.n; i++) if (((w < 32 ? casters.low[i] : casters.high[i]) & (1 << (w & 31))) !== 0) mine.add(casters.things[i]);
      three += theirs.size;
      ours += mine.size;
      const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const o of theirs) {
        if (mine.has(o)) continue;
        const t = o as Thing;
        if (t.isSkinnedMesh || (!o.frustumCulled && !t.isInstancedMesh)) {
          // (Never culled by three: what counts is whether any of it is there, and in the lamp's light.)
          const all = triangles(t);
          let there = false;
          for (let i = 0; i < all.length && !there; i += 3) there = view.containsPoint(v.set(all[i], all[i + 1], all[i + 2])) && v.distanceTo(eye) <= far;
          if (there) missing.push(`${t.name || 'a body'} in ${w}`);
          continue;
        }
        const g = t.isInstancedMesh ? t.boundingSphere! : t.geometry.boundingSphere!;
        s.copy(g).applyMatrix4(o.matrixWorld);
        const d = s.center.distanceTo(eye);
        // Out of the lamp's reach though in the corner of its window, or smaller than two texels there.
        if (d > far + s.radius || s.radius < (2 * sheet.wide * d) / sheet.side) small++;
        // (Beside a corner of a spot's window three's four planes let a ball in that never touches it.)
        else if (p >= sheet.lamps && picture(sheet, p, w, [o], 128).every((z) => z === 0)) small++;
        else missing.push(`${o.name || o.id} in ${w}`);
      }
    }
  }
  return { three, ours, missing, small };
}

const look = (sheet: LampSheet, casters: Casters, scene: THREE.Object3D, house: House): void => {
  casters.begin(sheet, new Uint8Array(sheet.places).fill(1), MASK);
  casters.house(house);
  casters.walk(scene);
};

{
  const sheet = new LampSheet();
  sheet.setLamps(8);
  const casters = new Casters();
  let three = 0;
  let ours = 0;
  const missing: string[] = [];
  const copies = new THREE.Matrix4();
  for (let round = 0; round < 12; round++) {
    const roll = rolls(round * 977 + 3);
    const at = (n: number): number => (roll() - 0.5) * n;
    const scene = new THREE.Scene();
    sheet.askNone();
    for (let i = 0; i < 8; i++) sheet.ask(i, `l${round}-${i}`, lampAt(at(24), 1 + roll() * 3, at(24), 3 + roll() * 12));
    for (let i = 0; i < 4; i++) sheet.ask(SPOT_ROW + i, `s${round}-${i}`, spotAt(at(20), 3, at(20), at(20), 0, at(20), 4 + roll() * 9, 0.2 + roll()));
    sheet.place();
    for (let i = 0; i < 160; i++) {
      const m = mesh(at(40), at(6), at(40), roll() < 0.5 ? ACTOR_LAYER : INTERIOR_LAYER);
      m.scale.setScalar(0.03 + roll() * roll() * 4);
      m.rotation.set(at(6), at(6), at(6));
      if (roll() < 0.1) m.visible = false;
      if (roll() < 0.1) m.layers.set(0);
      scene.add(m);
    }
    for (let i = 0; i < 6; i++) {
      const many = new THREE.InstancedMesh(box, plain, 5);
      many.castShadow = true;
      many.layers.set(INTERIOR_LAYER);
      for (let k = 0; k < 5; k++) many.setMatrixAt(k, copies.makeTranslation(at(20), at(4), at(20)));
      scene.add(many);
    }
    for (let i = 0; i < 10; i++) {
      const b = body(at(24), at(24));
      for (const bone of b.bones) bone.rotation.set(at(1), at(1), at(1));
      scene.add(b.root);
    }
    scene.updateMatrixWorld(true);
    look(sheet, casters, scene, NONE);
    const r = against(sheet, casters, scene, []);
    three += r.three;
    ours += r.ours;
    missing.push(...r.missing);
  }
  ok(missing.length === 0 && three > 3000 && ours < three, `in twelve made-up rooms every window has what three draws there and shows (${ours} told off, ${three} by three, which draws every body in every window)${missing.length ? `: ${missing.length} missing, ${missing.slice(0, 5).join('; ')}` : ''}`);
}

{
  const houses: [string, string, number][] = [
    ['tatooine', 'thm_tato_cantina', 3], ['tatooine', 'poi_all_impl_bunker_s01', 9], ['tatooine', 'ply_tato_house_sm_s01_fp1', 3], ['tatooine', 'thm_tato_cave_s01', 5], ['naboo', 'thm_nboo_thed_theed_palace', 10],
    ['tatooine', 'thm_tato_jabbas_palace', 4], ['tatooine', 'mun_tato_starport_s01_u01', 2], ['naboo', 'thm_nboo_cantina', 3], ['corellia', 'mun_corl_hospital_s01', 3], ['naboo', 'mun_nboo_guild_theater_s01', 3],
  ];
  let read = 0;
  for (const [pack, id, room] of houses) {
    const real = realHouse(pack, id);
    if (real === null) continue;
    read++;
    const sheet = new LampSheet();
    sheet.setLamps(8);
    const casters = new Casters();
    const scene = new THREE.Scene();
    // It stands where houses do: away from the world's middle, turned.
    const stood = new THREE.Matrix4().compose(new THREE.Vector3(-1290.4, 12.2, -3590.7), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7), new THREE.Vector3(1, 1, 1));
    for (const m of real.interior) {
      m.matrixAutoUpdate = false;
      m.matrix.copy(stood);
      scene.add(m);
    }
    const cell = real.cells.find((c) => c.index === room && c.lights?.some((l) => l.type === 2)) ?? real.cells.find((c) => c.index > 0 && c.lights?.some((l) => l.type === 2))!;
    const lamps = real.cells.filter((c) => c.index > 0).sort((a, b) => (a === cell ? -1 : 0) - (b === cell ? -1 : 0)).flatMap((c) => (c.lights ?? []).filter((l) => l.type === 2)).slice(0, 8);
    lamps.forEach((l, i) => {
      const at = new THREE.Vector3(...(l.position as [number, number, number])).applyMatrix4(stood);
      sheet.ask(i, `g:${i}`, lampAt(at.x, at.y, at.z, 12));
    });
    // Round the first of them: a player whose own body first person hides, one with a glass in the hand, one astride a mount, a guest on a stool under it, a lamp hung on a chain.
    const mid = new THREE.Vector3(...(lamps[0].position as [number, number, number]));
    mid.y -= 2.2;
    const put = (o: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D => {
      const g = new THREE.Group();
      g.applyMatrix4(stood);
      o.position.set(mid.x + x, mid.y + y, mid.z + z);
      g.add(o);
      scene.add(g);
      return o;
    };
    const me = body(0, 0);
    for (const part of me.parts) part.layers.mask = 1 << 29;
    me.parts[0].name = 'the player in first person';
    put(me.root, 0.3, 0, 0.2);
    const drinker = body(0, 0);
    const glass = mesh(0.1, 0.2, 0.3, ACTOR_LAYER);
    glass.scale.setScalar(0.18);
    glass.name = 'the held glass';
    drinker.bones[5].add(glass);
    put(drinker.root, -1.2, 0, 0.8);
    const mount = body(0, 0);
    const rider = body(0, 0);
    rider.parts[1].name = 'the rider';
    mount.bones[4].add(rider.root);
    put(mount.root, 1.6, 0, -1);
    const stool = mesh(0, 0.3, 0, ACTOR_LAYER);
    stool.scale.set(0.5, 0.6, 0.5);
    stool.name = 'the stool';
    const guest = body(0, 0);
    guest.root.position.y = 0.4;
    const seat = new THREE.Group();
    seat.add(stool, guest.root);
    put(seat, -0.5, 0, -1.4);
    const chain = mesh(0, 0, 0, ACTOR_LAYER);
    chain.scale.set(0.3, 0.5, 0.3);
    chain.name = 'the hung lamp';
    put(chain, 0.2, 2, 0.9);
    // One whose casting the sun's rule has turned off, the carbine in its hand with it, and one that never cast.
    guest.parts[0].castShadow = false;
    const carbine = mesh(0.2, 0.1, 0, ACTOR_LAYER);
    carbine.scale.set(0.1, 0.1, 0.7);
    carbine.material = new THREE.MeshStandardMaterial();
    carbine.material.userData.swgRack = true;
    carbine.castShadow = false;
    carbine.frustumCulled = false;
    carbine.name = 'the carbine';
    guest.bones[6].add(carbine);
    const smoke = mesh(0, 0.6, 0, ACTOR_LAYER);
    smoke.material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    smoke.castShadow = false;
    put(smoke, 0, 0, 0);
    // A piece of the house itself that is drawn as light alone (a beam under a lamp), which the sun's rule lets cast.
    const beam = mesh(0, 0, 0, INTERIOR_LAYER);
    beam.material = smoke.material;
    beam.visible = false;
    real.interior.push(beam);
    put(beam, 0, 1, 0);
    scene.updateMatrixWorld(true);
    sheet.place();
    look(sheet, casters, scene, real);
    const r = against(sheet, casters, scene, real.interior);
    const met = new Set<THREE.Object3D>(casters.things.slice(0, casters.n));
    const all = [...me.parts, ...drinker.parts, glass, ...mount.parts, ...rider.parts, ...guest.parts, carbine, stool, chain];
    const gun = casters.things.indexOf(carbine as unknown as Thing);
    const bits = (v: number): number => (v >>> 0).toString(2).replaceAll('0', '').length;
    const inWindows = bits(casters.low[gun]) + bits(casters.high[gun]);
    assert.ok(inWindows > 0 && inWindows < lamps.length * FACES, `the carbine stands in ${inWindows} windows of ${lamps.length * FACES}`);
    ok(r.missing.length === 0 && all.every((o) => met.has(o)) && !met.has(smoke) && beam.castShadow && !met.has(beam), `${id}: ${lamps.length} lamps, ${real.interior.length} pieces, none left out of a window it shows in (${r.ours} told off, ${r.three} by three); the glass, the rider, the guest with a carbine and the stool, the hung lamp and the player's own body among them${r.missing.length ? `: ${r.missing.slice(0, 4).join(', ')}` : ''}`);
  }
  if (read === 0) console.log('     (no converted house on this computer: the ten are not looked at)');
}

// ---- What counts as something new in a window. ----
{
  const sheet = new LampSheet();
  sheet.setLamps(2);
  const lamp = lampAt(0, 3, 0, 8);
  const spot = spotAt(0, 3, 0, 0, 0, 0, 8, Math.PI / 6);
  sheet.ask(0, 'round', lamp);
  sheet.ask(SPOT_ROW, 'spot', spot);
  const scene = new THREE.Scene();
  const wall = mesh(4, 3, 0);
  const door = mesh(0, 3, 5);
  const far = mesh(30, 1, 0);
  const street = mesh(3, 1, 3, 0);
  const crate = mesh(0, 0.5, 0.2, ACTOR_LAYER);
  const copies = new THREE.InstancedMesh(box, plain, 4);
  copies.castShadow = true;
  copies.layers.set(INTERIOR_LAYER);
  for (let i = 0; i < 4; i++) copies.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-6, 3, i * 0.2));
  const man = body(1, 0.5);
  const away = body(40, 0);
  scene.add(wall, door, far, street, crate, copies, man.root, away.root);
  const casters = new Casters();
  const names = ['+x', '-x', '+y', '-y', '+z', '-z'];
  const sums = (): string[] => {
    scene.updateMatrixWorld();
    sheet.place();
    look(sheet, casters, scene, NONE);
    return [...names.map((n, i) => `${n} ${casters.sums[i * 2]} ${casters.sums[i * 2 + 1]}`), `spot ${casters.sums[12 * 2]} ${casters.sums[12 * 2 + 1]}`];
  };
  let before = sums();
  /** Which windows say something new after a change: the lamp's six and the spot's. */
  const moves = (change: () => void): string => {
    change();
    const after = sums();
    const out = after.filter((s, i) => s !== before[i]).map((s) => s.split(' ')[0]);
    before = after;
    return out.join(' ');
  };
  ok(moves(() => {}) === '', 'with nothing moved a look says what the last one said');
  ok(moves(() => (crate.position.y += 1e-6)) === '-y spot', 'the least move of a thing under the lamp and the spot is told in the window that looks down and in the spot\'s, and in no other');
  ok(moves(() => door.rotateY(0.01)) === '+z', "a door tells the window it stands in alone");
  ok(moves(() => (man.bones[5].rotation.x = 0.001)).split(' ').includes('-y') && moves(() => {}) === '', 'somebody breathing does');
  ok(moves(() => (away.bones[5].rotation.x = 0.4)) === '' && moves(() => (far.position.y += 1)) === '', "a person and a thing beyond the lamp's reach do not");
  ok(moves(() => (street.position.y += 1)) === '', "nor does what the rooms' pass cannot see");
  ok(moves(() => (wall.visible = false)) === '+x' && moves(() => (wall.visible = true)) === '+x', 'a thing shown or hidden does');
  ok(moves(() => scene.remove(crate)) === '-y spot' && moves(() => scene.add(crate)) === '-y spot' && moves(() => { scene.children.reverse(); }) === '', 'one taken away or put back does; the order they stand in says nothing');
  ok(moves(() => { copies.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-6, 3.1, 1)); copies.instanceMatrix.needsUpdate = true; }) === '-x' && moves(() => (copies.count = 3)) === '-x' && moves(() => (copies.count = 0)) === '-x', 'a copy moved or taken out does, and a batch with none is nothing at all');
  ok(moves(() => (wall.geometry = new THREE.BoxGeometry(1, 2, 1))) === '+x' && moves(() => (wall.material = new THREE.MeshStandardMaterial())) === '+x' && moves(() => ((wall.material as THREE.Material).visible = false)) === '+x', 'another shape, another look, or none does');
  ok(moves(() => (lamp.position.x = 0.001, lamp.updateMatrixWorld())) === names.join(' ') && moves(() => (lamp.distance = 9)) === names.join(' ') && moves(() => { spot.angle = 0.5; }) === 'spot', 'a lamp that moves, reaches further or narrows is told in its own windows');
  ok(moves(() => { lamp.intensity = 3; lamp.color.set(0xff0000); }) === '', 'and one that only burns brighter or in another colour in none: its windows hold no light');
  // A body whose root counts the walks of its bones is not looked over again until somebody walks them.
  const counted = Object.assign(new THREE.Group(), { marksPoses: true, walks: 1 });
  scene.add(counted);
  counted.add(man.root);
  moves(() => {});
  ok(moves(() => (man.bones[5].rotation.x += 0.3)) === '' && moves(() => counted.walks++).includes('-y'), 'a body nobody posed is as it was, and is looked over again once somebody has');
}

// ---- The real portal renderer, its lamps' windows kept, against everything drawn afresh. ----

const quad = (z: number) => ({ v: [[-1, 0, z], [1, 0, z], [1, 2.2, z], [-1, 2.2, z]], i: [0, 1, 2, 0, 2, 3] });
/** A building of two rooms, a front and a back with a doorway between and one to the street, its pieces hidden as the game keeps them. */
const building = (x: number) => {
  const def = {
    id: 'two_rooms',
    bounds: { min: [-5, 0, -5], max: [5, 3, 5] },
    cells: [
      { index: 0, name: 'r0', bounds: { min: [-5, 0, -5], max: [5, 3, 5] }, portals: [{ geometry: 1, target: 2, passable: true }] },
      { index: 1, name: 'front', bounds: { min: [-5, 0, -5], max: [5, 3, 0] }, portals: [{ geometry: 0, target: 2, passable: true }] },
      { index: 2, name: 'back', bounds: { min: [-5, 0, 0], max: [5, 3, 5] }, portals: [{ geometry: 0, target: 1, passable: true }, { geometry: 1, target: 0, passable: true }] },
    ],
  };
  const matrix = new THREE.Matrix4().makeTranslation(x, 0, 0);
  const portals = [quad(0), quad(5)].map((poly) => {
    const verts = poly.v.map((c) => new THREE.Vector3(c[0], c[1], c[2]));
    const normal = new THREE.Vector3(0, 0, 1);
    return { verts, indices: poly.i.slice(), normal, d: normal.dot(verts[0]), links: [] as { from: number; to: number }[], passable: true };
  });
  for (const c of def.cells) for (const l of c.portals) portals[l.geometry].links.push({ from: c.index, to: l.target });
  const wide = (px: number, py: number, pz: number, sx: number, sy: number, sz: number): THREE.Mesh => {
    const m = mesh(x + px, py, pz);
    m.scale.set(sx, sy, sz);
    m.visible = false;
    return m;
  };
  // Floor, ceiling and the wall between the rooms with its doorway, each room's own.
  const interior = [wide(0, -0.1, -2.5, 10, 0.2, 5), wide(-3, 1.5, -0.05, 4, 3, 0.1), wide(3, 1.5, -0.05, 4, 3, 0.1), wide(0, -0.1, 2.5, 10, 0.2, 5), wide(-3, 1.5, 0.05, 4, 3, 0.1), wide(3, 1.5, 0.05, 4, 3, 0.1)];
  const stool = wide(1.5, 0.4, 2, 0.5, 0.8, 0.5);
  stool.castShadow = false;
  const leaf = wide(0.4, 1.1, 0, 0.8, 2.2, 0.08);
  leaf.castShadow = false;
  return { model: { portals, def }, matrix, inverse: matrix.clone().invert(), x, z: 0, radius: 5, interior, interiorCell: [1, 1, 1, 2, 2, 2], furniture: [{ mesh: stool, lo: 1 << 2, hi: 0, any: false, routed: true, ready: true }], doors: { ready: true, outer: [] as THREE.Mesh[], inner: [leaf], innerCells: [1, 2] }, stool, leaf };
};

/** A game's frame round the portal renderer: a card that draws nothing, and in place of the round one that keeps what each window would show. */
function game(lamps: number) {
  const b = building(0);
  const other = building(14);
  const scene = new THREE.Scene();
  scene.add(...b.interior, b.stool, b.leaf, ...other.interior, other.stool, other.leaf);
  let passes = 0;
  const stub = {
    autoClear: true,
    info: { render: { calls: 0, triangles: 0, drawCalls: 0 } },
    shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false },
    state: { buffers: { stencil: { setClear: () => undefined } } },
    renderBufferDirect: () => undefined,
    clear: () => undefined,
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(1920, 1080),
    render: (s: THREE.Object3D) => {
      if (s === portals.passScenes.rooms) passes++;
    },
    compile: () => new Set(),
  };
  const nothing: unknown = new Proxy(() => undefined, { get: (_t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
  const held = new Map<number, Float64Array>();
  const log: number[] = [];
  /** Things the card cannot draw yet. */
  const unready = new Set<THREE.Object3D>();
  const round = {
    may: true,
    sheet: null,
    at: null,
    fail: null as THREE.Object3D | null,
    draw: (sheet: LampSheet, casters: Casters, marked: Int32Array, owed: Int32Array) => {
      if (round.fail) {
        (round as Any).at = round.fail;
        throw new Error('a draw that throws');
      }
      for (let w = 0; w < sheet.windows; w++) {
        const half = w >> 5;
        const bit = 1 << (w & 31);
        if ((marked[half] & bit) === 0) continue;
        const things: THREE.Object3D[] = [];
        for (let i = 0; i < casters.n; i++) {
          if (((half ? casters.high[i] : casters.low[i]) & bit) === 0) continue;
          if (unready.has(casters.things[i])) owed[half] |= bit;
          else things.push(casters.things[i]);
        }
        held.set(w, picture(sheet, placeOf(sheet, w), w, things, 10));
        log.push(w);
      }
    },
  };
  const gpu = GPU as unknown as { webgpu: boolean; rt: unknown };
  gpu.webgpu = true;
  gpu.rt = new Proxy({}, { get: (_t, k) => (k === 'lampRound' ? round : nothing) });
  const portals = new PortalRenderer(stub as unknown as THREE.WebGLRenderer);
  const sheet = portals.lampSheet;
  sheet.setLamps(lamps);
  portals.roomShadowBuilding = b as never;
  const camera = new THREE.PerspectiveCamera(60, 1920 / 1080, 0.05, 9000);
  camera.coordinateSystem = THREE.WebGLCoordinateSystem;
  const s = { inside: true, cell: 1, routed: [] as { root: THREE.Object3D; cell: number }[] };
  const turn = (x: number, y: number, z: number, tx: number, ty: number, tz: number): void => {
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld(true);
  };
  /** One frame: the windows it drew. */
  const frame = (): number[] => {
    log.length = 0;
    const list = [b, other] as never;
    if (s.inside) {
      portals.cameraCell({ building: b, cell: s.cell } as never, camera.position, camera.position, list);
      portals.computeVisibility(camera, list);
      if (s.routed.length) {
        portals.actors.begin(portals.vis, true);
        for (const r of s.routed) {
          portals.actors.at.set([r.root.position.x, r.root.position.y + 0.9, r.root.position.z, 0.5] as never);
          portals.actors.add(ROUTE_KIND.mobile, r.root, null, b as never, r.cell);
        }
        portals.actors.hideFrame();
      }
    }
    portals.render(scene, camera, s.inside ? (b as never) : null, list);
    portals.actors.restoreFrame();
    return log.slice();
  };
  return { b, other, scene, portals, sheet, camera, held, round, unready, turn, frame, s, passes: () => passes, end: () => { gpu.webgpu = false; gpu.rt = null; } };
}

{
  const g = game(4);
  const { sheet, scene, b, held } = g;
  const roll = rolls(4711);
  const at = (n: number): number => (roll() - 0.5) * n;
  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < 6; i++) {
    const l = lampAt(at(8), 2 + roll(), at(8), 3 + roll() * 3);
    l.layers.set(INTERIOR_LAYER);
    lights.push(l);
    scene.add(l);
  }
  const spot = spotAt(2, 2.8, -3, 1, 0, -2, 5, 0.6);
  scene.add(spot, spot.target);
  const plan = (): void => {
    sheet.askNone();
    lights.forEach((l, i) => roll() < 0.8 && sheet.ask(i, `l${i}`, l));
    sheet.ask(SPOT_ROW, 'spot', spot);
  };
  plan();
  const crates: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const m = mesh(at(9), roll() * 2, at(9), ACTOR_LAYER);
    m.scale.setScalar(0.3 + roll() * 0.6);
    crates.push(m);
    scene.add(m);
  }
  const people = Array.from({ length: 5 }, () => body(at(8), at(8)));
  for (const p of people) scene.add(p.root);
  const three = (w: number): Set<THREE.Object3D> => {
    const p = placeOf(sheet, w);
    return threeDrawsHouse(scene, [...b.interior, b.stool, b.leaf], cameraOf(sheet, p, w), MASK);
  };
  const kept = g.portals.keptShadows as Any;
  let different = 0;
  let compared = 0;
  let drew = 0;
  let still = 0;
  let unseen = 0;
  let looked = 0;
  const v = new THREE.Vector3();
  g.turn(0, 1.6, -1.2, 0, 1.4, -5);
  for (let f = 0; f < 300; f++) {
    const what = roll();
    if (what < 0.12) crates[Math.floor(roll() * 12)].position.set(at(9), roll() * 2, at(9));
    else if (what < 0.2) people[Math.floor(roll() * 5)].root.position.x += at(1);
    else if (what < 0.34) people[Math.floor(roll() * 5)].bones[Math.floor(roll() * 8)].rotation.set(at(1), at(1), at(1));
    else if (what < 0.4) lights[Math.floor(roll() * 6)].position.set(at(8), 2 + roll(), at(8));
    else if (what < 0.46) lights[Math.floor(roll() * 6)].intensity = roll() < 0.4 ? 0 : 1;
    else if (what < 0.52) crates[Math.floor(roll() * 12)].visible = roll() < 0.5;
    else if (what < 0.58) b.leaf.position.x = 0.4 + at(1.6);
    else if (what < 0.64) plan();
    else if (what < 0.76) g.turn(at(7), 1 + roll(), -0.5 - roll() * 4, at(20), 1.4, at(20));
    else still++;
    drew += g.frame().length;
    // Every window in the picture against a picture of all that three would draw there now.
    for (let w = 0; w < sheet.windows; w++) {
      if (kept.want[w] !== 1) continue;
      compared++;
      const p = placeOf(sheet, w);
      const now = picture(sheet, p, w, three(w), 10);
      const then = held.get(w)!;
      // (What stands past the lamp's reach in the corner of a window is in nobody's light, and may be there or not.)
      const lit = (z: number, i: number): number => {
        const right = ((2 * ((i % 10) + 0.5)) / 10 - 1) * sheet.wide;
        const up = (1 - (2 * (Math.floor(i / 10) + 0.5)) / 10) * sheet.wide;
        return p < sheet.lamps && z * Math.sqrt(1 + right * right + up * up) > sheet.at[p * PLACE.size + PLACE.far] ? 0 : z;
      };
      if (then === undefined || now.some((x, i) => lit(x, i) !== lit(then[i], i))) different++;
    }
    // And every spot on the screen that a burning lamp reaches reads a window that was asked for.
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse));
    for (let k = 0; k < 60; k++) {
      v.set(at(9.8), roll() * 3, -roll() * 5);
      if (!view.containsPoint(v)) continue;
      for (let p = 0; p < sheet.lamps; p++) {
        if (sheet.placeKey[p] === '' || sheet.placeLight[p]!.intensity === 0) continue;
        const d = v.clone().sub(new THREE.Vector3().fromArray(sheet.at, p * PLACE.size));
        if (d.length() > sheet.at[p * PLACE.size + PLACE.far]) continue;
        const a = [Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)];
        const axis = a.indexOf(Math.max(...a));
        looked++;
        if (kept.want[sheet.placeFirst[p] + axis * 2 + (d.getComponent(axis) > 0 ? 0 : 1)] !== 1) unseen++;
      }
    }
  }
  ok(different === 0 && compared > 1500, `over 300 frames of things, people, lamps, doors and the eye moving, every window in the picture shows to the bit what drawing it afresh would (${compared} compared, ${drew} drawn, ${still} frames with nothing moved${different ? `; ${different} differ` : ''})`);
  ok(drew < compared * 0.45, `and ${Math.round((100 * drew) / compared)} in a hundred of them were drawn`);
  ok(unseen === 0 && looked > 1000, `no spot on the screen reads a window that was not asked for (${looked} asked)`);

  // With a most, what stands behind is what waits, and it is made good.
  LAMP_TUNE.windows = 3;
  let most = 0;
  for (let f = 0; f < 40; f++) {
    for (const p of people) p.bones[3].rotation.x += 0.05;
    most = Math.max(most, g.frame().length);
  }
  LAMP_TUNE.windows = 0;
  g.frame();
  ok(most <= 3 && g.frame().length === 0, `no more than ${most} windows a frame where the slider says three, and with it back at all of them the next frame has everything drawn`);

  // Something that cannot be drawn yet is drawn when it can.
  g.turn(0, 1.6, -0.6, 0, 1.2, -4);
  for (const l of lights) l.intensity = 1;
  lights[0].position.set(0, 2.5, -3);
  sheet.askNone();
  sheet.ask(0, 'l0', lights[0]);
  crates[0].position.set(0.4, 0.5, -3.2);
  crates[0].visible = true;
  g.frame();
  crates[0].position.x += 0.1;
  g.unready.add(crates[0]);
  const first = g.frame().length;
  const again = g.frame().length;
  g.unready.clear();
  const last = g.frame().length;
  ok(first > 0 && again === first && last === first && g.frame().length === 0, 'a thing whose program is not built yet has its windows drawn again every frame until it is there, and then no more');

  // A draw that throws puts the thing away and the rest goes on.
  crates[0].position.x += 0.1;
  g.round.fail = crates[0];
  const error = console.error;
  const warn = console.warn;
  console.error = console.warn = () => undefined;
  let threw = false;
  try {
    g.frame();
  } catch {
    threw = true;
  }
  console.error = error;
  console.warn = warn;
  g.round.fail = null;
  ok(!threw && !crates[0].visible && g.frame().length > 0 && g.frame().length === 0, 'a draw that throws stops no frame: the thing is put away, and its windows are drawn in the next');
  crates[0].visible = true;

  // Out of the picture, out of mind: nothing is looked over.
  const looks = (): number => g.portals.keptShadows.report().looks as number;
  const reached4 = lights[0].distance;
  lights[0].distance = 3;
  g.frame();
  g.turn(4.6, 1.6, -3, 9, 1.4, -3);
  g.frame();
  const from = looks();
  crates[0].position.x += 0.1;
  ok(g.frame().length === 0 && looks() === from, 'with the eye turned from all it lights the room is not looked over, whatever moves');
  g.turn(0, 1.6, -0.6, 0, 1.2, -4);
  ok(g.frame().length > 0, 'and in the frame it turns back what moved is drawn');
  lights[0].distance = reached4;
  lights[0].intensity = 0;
  crates[0].position.x += 0.1;
  ok(g.frame().length === 0 && ((lights[0].intensity = 1), g.frame().length > 0), 'a lamp that is out is let be, and drawn as it comes on');

  // Somebody in a room nobody sees stands between the lamp there and the doorway.
  lights[0].position.set(0, 2.5, 2.6);
  g.s.routed = people.map((p) => ({ root: p.root, cell: p.root.position.z < 0 ? 1 : 2 }));
  people[0].root.position.set(0, 0, 1.4);
  g.s.routed[0].cell = 2;
  g.turn(-4, 1.6, -4.6, -4.2, 1.4, -1);
  g.frame();
  const seen = people[0].root.visible;
  people[0].bones[4].rotation.x += 0.2;
  const behind = g.frame();
  const reached = (g.portals.keptShadows.casters.things.slice(0, g.portals.keptShadows.casters.n) as THREE.Object3D[]).includes(people[0].parts[0]);
  ok(seen && behind.length > 0 && reached && people[0].root.visible, 'somebody in a room nobody looks into stops the light of a lamp there, and is left as they were');
  g.s.routed = [];

  // From the street the lit building's own turn has the round, once, and never another building's.
  g.s.inside = false;
  lights[0].position.set(0, 2.5, 3);
  g.turn(12, 1.6, 22, 7, 1.6, 0);
  g.frame();
  const passes = g.passes();
  crates[0].position.set(0.5, 0.5, 3.2);
  const outside = g.frame();
  ok(g.passes() === passes + 2 && outside.length > 0 && new Set(outside).size === outside.length && g.frame().length === 0, `from the street with two buildings' rooms in view, ${outside.length} windows are drawn once, before their own building's rooms`);
  g.portals.roomShadowBuilding = null;
  crates[0].position.x += 0.1;
  ok(g.frame().length === 0, 'with no room lit by lamps that may cast, none');
  g.portals.roomShadowBuilding = b as never;
  sheet.setLamps(0);
  ok(g.frame().length === 0 && sheet.texture === null, 'and with none that may cast there is no sheet and no round');
  g.end();
}

// ---- The round itself, on a renderer that stands in for three. ----
{
  const sheet = new LampSheet();
  sheet.setSide(256);
  sheet.setLamps(8);
  const roll = rolls(99);
  const at = (n: number): number => (roll() - 0.5) * n;
  for (let i = 0; i < 8; i++) sheet.ask(i, `l${i}`, lampAt(at(16), 2, at(16), 6));
  sheet.ask(SPOT_ROW, 's', spotAt(0, 3, 0, 1, 0, 1, 6, 0.5));
  sheet.place();
  const scene = new THREE.Scene();
  const two = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()];
  for (let i = 0; i < 60; i++) {
    const m = mesh(at(20), roll() * 3, at(20), ACTOR_LAYER);
    if (i % 7 === 0) m.material = [two[0], two[1], two[0], two[1], two[0], two[1]];
    scene.add(m);
  }
  scene.updateMatrixWorld(true);
  const casters = new Casters();
  look(sheet, casters, scene, NONE);
  /** What each window had drawn into it, in the order it was. */
  let windows: string[][] = [];
  let ready = true;
  let fail: THREE.Object3D | null = null;
  const own = { name: "the renderer's own" };
  const each = () => undefined;
  const target = { name: 'the picture' };
  const r: Any = {
    reversedDepthBuffer: true,
    info: { render: { drawCalls: 0 } },
    drawingPipeline: own,
    sortObjects: true,
    autoClear: true,
    target,
    each,
    getRenderTarget: () => r.target,
    getActiveCubeFace: () => 3,
    getActiveMipmapLevel: () => 1,
    setRenderTarget: (t: Any, face = 0, mip = 0) => {
      r.target = t;
      r.face = `${face} ${mip}`;
    },
    getRenderObjectFunction: () => r.each,
    setRenderObjectFunction: (f: Any) => (r.each = f),
    render: (s: THREE.Scene, camera: Any) => {
      assert.ok(r.sortObjects === false && r.autoClear === false && r.target.isRenderTarget && s.overrideMaterial !== null);
      const items: Any[][] = [];
      const list = { push: (...a: Any[]) => items.push(a) };
      r.drawingPipeline.begin(camera, null);
      r.drawingPipeline.project(s, camera, 0, list, null);
      windows = Array.from({ length: camera.cameras.length }, () => []);
      for (const [o, g, m, , , group] of items) r.each(o, s, camera, g, m, group, null, null, null);
    },
    renderObject: (o: THREE.Object3D, _s: Any, camera: Any, _g: Any, m: THREE.Material, group: { start: number } | null) => {
      if (o === fail) throw new Error('no');
      const wipe = (m as Any).allowOverride === false;
      if (!ready && !wipe) return;
      camera.cameras.forEach((c: Any, w: number) => {
        if (!o.layers.test(c.layers)) return;
        windows[w].push(wipe ? 'wipe' : group ? `${o.id}/${group.start}` : String(o.id));
        r.info.render.drawCalls++;
      });
    },
  };
  const round = new LampRound(r);
  ok(round.pass() === null, 'with no sheet told there is nothing to build for the round');
  round.sheet = sheet;
  const p1 = round.pass()!;
  ok(p1.first !== null && round.pass()!.first === null && p1.target.width === ACROSS * 256 && p1.target.height === 7 * 256 && p1.target.textures.length === 0 && p1.target.depthTexture === sheet.texture && (p1.camera as Any).cameras.length === 56, 'told one, the warm-up is handed its picture, a camera a window and, once, the draw that wipes');
  const marked = new Int32Array(2);
  const owed = new Int32Array(2);
  const pick = [0, 3, 7, 31, 32, 33, 47, 48, 50];
  for (const w of pick) marked[w >> 5] |= 1 << (w & 31);
  round.draw(sheet, casters, marked, owed);
  const has = (i: number, w: number): boolean => ((w < 32 ? casters.low[i] : casters.high[i]) & (1 << (w & 31))) !== 0;
  let wrong = 0;
  let drawn = 0;
  for (let w = 0; w < sheet.windows; w++) {
    const want: string[] = [];
    if (pick.includes(w)) {
      want.push('wipe');
      for (let i = 0; i < casters.n; i++) {
        if (!has(i, w)) continue;
        const o = casters.things[i];
        if (Array.isArray(o.material)) for (const g of o.geometry.groups) want.push(`${o.id}/${g.start}`);
        else want.push(String(o.id));
      }
    }
    drawn += want.length;
    if (windows[w].join() !== want.join()) wrong++;
  }
  ok(wrong === 0 && drawn > 40 && owed[0] === 0 && owed[1] === 0, `each window that is drawn again is wiped first and has its own things, part by part, and a kept one has nothing at all (${drawn} draws, windows below and past the thirty-second)`);
  ok(r.drawingPipeline === own && r.sortObjects && r.autoClear && r.target === target && r.face === '3 1' && r.each === each && round.scene.overrideMaterial === null, 'and the renderer is as it was found');
  // Each window's camera: the matrices three would have made for one of its own there, in the sheet's depth.
  let off = 0;
  const v = new THREE.Vector3();
  const q = new THREE.Vector4();
  for (const w of pick) {
    const c = (round.camera as Any).cameras[w] as THREE.PerspectiveCamera & { viewport: THREE.Vector4 };
    const p = placeOf(sheet, w);
    if (sheet.placeKey[p] === '') continue;
    const mine = cameraOf(sheet, p, w);
    assert.deepEqual(c.viewport.toArray(), [(w % 8) * 256, Math.floor(w / 8) * 256, 256, 256]);
    for (let k = 0; k < 20; k++) {
      v.set(at(4), at(4), -0.3 - roll() * 5).applyMatrix4(mine.matrixWorld);
      q.set(v.x, v.y, v.z, 1).applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix);
      v.project(mine);
      off = Math.max(off, Math.abs(q.x / q.w - v.x), Math.abs(q.y / q.w - v.y), Math.abs(q.z / q.w - (1 - v.z) / 2));
    }
  }
  ok(off < 1e-5, `its camera draws a thing where three's own there would (${off.toExponential(1)})`);
  ready = false;
  round.draw(sheet, casters, marked, owed);
  let lacks = 0;
  for (const w of pick) {
    let any = false;
    for (let i = 0; i < casters.n; i++) if (has(i, w)) any = true;
    if (any !== ((owed[w >> 5] & (1 << (w & 31))) !== 0)) lacks++;
  }
  ok(lacks === 0 && (owed[0] & ~marked[0]) === 0 && (owed[1] & ~marked[1]) === 0, 'where the card has no program yet for what stands in a window, that window is owed it, and no other');
  ready = true;
  fail = casters.things[Array.from({ length: casters.n }, (_x, i) => i).find((i) => has(i, 0) || has(i, 3) || has(i, 7))!];
  assert.throws(() => round.draw(sheet, casters, marked, owed));
  ok(round.at === fail && r.drawingPipeline === own && r.target === target && r.each === each && r.sortObjects && round.scene.overrideMaterial === null, 'a draw that throws is named, and the renderer is as it was found');
  fail = null;
  sheet.setSide(512);
  sheet.place();
  round.draw(sheet, casters, marked, owed);
  ok(round.target!.width === 4096 && round.pass()!.first === null, 'a sheet made at another size has a picture of that size, and the same cameras');
  sheet.setLamps(2);
  ok(round.pass()!.first !== null && (round.camera as Any).cameras.length === 16, 'and one with another number of windows has cameras of its own');
  sheet.setLamps(0);
  ok(round.pass() === null, 'one with none has nothing');
  void threeDraws;
}

// ---- As text. ----
{
  const text = (f: string): string => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8').replace(/\r/g, '');
  const portal = text('world/portalRender.ts');
  const frame = portal.slice(portal.indexOf('  render(scene: THREE.Scene, camera'));
  const each = [...frame.matchAll(/routes\?\.route\(ROUTE_PASS\.building, (view|b), null\);\n\s*const seen = seenRooms \? this\.vis\.seenOf\(\1\) : null;\n\s*this\.drawLampShadows\(scene, camera, \1, routes, seen\);\n\s*this\.roomMeshes \+= this\.showInterior\(\1, true, seen\);\n\s*this\.renderRooms\(/g)];
  ok(each.length === 2 && (frame.match(/this\.renderRooms\(/g) ?? []).length === 2, "a building's lamps' windows are drawn once its people are routed and before its rooms are shown, from inside it and from the street");
  const warm = text('core/gpu/patchWarm.ts');
  ok(/if \(round\.first !== null\) drawables\.push\(round\.first\);\n\s*r\.setRenderTarget\(round\.target\);\n\s*try \{\n\s*list\(walkRoot, round\.camera, round\.scene, round\.material, false, items, job, round\.casts\);/.test(warm), "the warm-up builds a room's things for the round beside their own pass, in the round's own scene and at a pass's own depth");
}
console.log(`\nlampShadows: ${checks} checks passed`);
process.exit(0);
