// What one sits in, measured on the converted packs: the cockpits SOE gave to ships they were not made for hang inside those ships
// (`frameAt`) or are for the seat alone (`HULLS_WITHOUT_ROOM`), nothing of a hull stands in its cockpit (`inCockpit`), nothing of a
// room stands out of a ship seen from outside (`cutRooms`), and the rider of every machine whose seat the client names sits on that
// seat or within half a metre of it (`RIDERS_ON_POINT`).
//
// The ships and the machines are put together by the game's own garage off the disc (`hullYard.ts`); what is measured is how far a
// place on one surface lies outside another, by how often the other's faces close round it. Without the packs there is nothing to
// measure, and the suite says so.
//
// Run: node tools/swg/tests/shipInside.test.ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { Physics } from '../../../src/core/physics.ts';
import { cellIndexOf, cellNameOf } from '../../../src/vehicles/cells.ts';
import { partOf, findHardpoint } from '../../../src/vehicles/shipAssembly.ts';
import { inCockpit, trianglesUnder } from '../../../src/vehicles/cockpitShell.ts';
import { chainPoint, clipLinks } from '../../../src/vehicles/cockpitSeat.ts';
import { CABIN, CLOSED_CABINS, RIDERS_ON_POINT, tuneCabin } from '../../../src/vehicles/vehicleKinds.ts';
import { ROOT, dice, quiet, realGarage } from './hullYard.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Tris = ArrayLike<number>;

/** How often the faces close round a place, by the solid angle of each: one within a closed shape, nought without. */
function within(t: Tris, x: number, y: number, z: number): number {
  let w = 0;
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i] - x, ay = t[i + 1] - y, az = t[i + 2] - z;
    const bx = t[i + 3] - x, by = t[i + 4] - y, bz = t[i + 5] - z;
    const cx = t[i + 6] - x, cy = t[i + 7] - y, cz = t[i + 8] - z;
    const a = Math.sqrt(ax * ax + ay * ay + az * az), b = Math.sqrt(bx * bx + by * by + bz * bz), c = Math.sqrt(cx * cx + cy * cy + cz * cz);
    w += Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), a * b * c + (ax * bx + ay * by + az * bz) * c + (bx * cx + by * cy + bz * cz) * a + (cx * ax + cy * ay + cz * az) * b);
  }
  return w / (2 * Math.PI);
}
const tri = new THREE.Triangle();
const at = new THREE.Vector3();
const near = new THREE.Vector3();
/** How far a place is from the nearest of the faces, metres. */
function away(t: Tris, x: number, y: number, z: number): number {
  let best = Infinity;
  at.set(x, y, z);
  for (let i = 0; i < t.length; i += 9) {
    tri.a.set(t[i], t[i + 1], t[i + 2]);
    tri.b.set(t[i + 3], t[i + 4], t[i + 5]);
    tri.c.set(t[i + 6], t[i + 7], t[i + 8]);
    best = Math.min(best, tri.closestPointToPoint(at, near).distanceToSquared(at));
  }
  return Math.sqrt(best);
}
/** Of `n` places spread over the faces of `t` by their size, the share that lies outside `skin` by a centimetre and more, and the farthest. */
function standsOut(t: Tris, skin: Tris, n: number, seed = 7): { share: number; most: number } {
  const rnd = dice(seed);
  const sum: number[] = [];
  let all = 0;
  const e = new THREE.Vector3();
  const f = new THREE.Vector3();
  for (let i = 0; i < t.length; i += 9) {
    e.set(t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]);
    f.set(t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]);
    sum.push((all += e.cross(f).length()));
  }
  let out = 0;
  let most = 0;
  for (let k = 0; k < n; k++) {
    const r = rnd() * all;
    const i = 9 * sum.findIndex((s) => s >= r);
    let u = rnd();
    let v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const p = [0, 1, 2].map((c) => t[i + c] + (t[i + 3 + c] - t[i + c]) * u + (t[i + 6 + c] - t[i + c]) * v);
    if (within(skin, p[0], p[1], p[2]) > 0.5) continue;
    const d = away(skin, p[0], p[1], p[2]);
    if (d > 0.01) out++;
    most = Math.max(most, d);
  }
  return { share: out / n, most };
}
const cm = (m: number): string => `${(100 * m).toFixed(0)} cm`;

const pack = (name: string): boolean => existsSync(join(ROOT, 'assets-private', name, 'manifest.json'));
if (!pack('ships')) console.log('skip everything: no converted ships here');
else {
  const garage: Any = await realGarage();
  // (After the garage's own loader of the game's files, which this one needs.)
  const { ShipInterior } = (await import('../../../src/vehicles/interior.ts')) as Any;
  await Physics.create();
  const spawn = (def: Any): Promise<Any> => quiet(() => garage.spawn(def, Physics.local(9.8), new THREE.Scene(), 0, 0, 0, 0));
  const ships: Any[] = garage.vehicles.filter((v: Any) => v.source === 'ship' && !v.npc);

  // ---- the cockpits SOE gave to ships they were not made for, and what of a hull stands in one ----------------------------
  {
    /** A flown ship's cockpit and its skin, each as it is drawn to whoever looks at it from outside. */
    const fitted = async (id: string): Promise<{ v: Any; frame: Tris; skin: Tris } | null> => {
      const def = garage.find(id);
      if (!def) return null;
      const v = await spawn(def);
      v.cockpitFrame.visible = true;
      const mine = new Set<Any>(v.linings);
      return { v, frame: trianglesUnder(v.cockpitFrame), skin: trianglesUnder(v.group, (m: Any) => !m.userData.cockpit && !mine.has(m) && !v.paintedWindows.some((w: Any) => w.pane === m) && m.parent !== v.group) };
    };
    for (const [id, share, most, words] of [['twing', 0.01, 0.03, "the X-wing's cockpit lies inside the T-wing it was given to"], ['snow_speeder_s01', 0.16, 0.13, "the Hutt fighter's lies in the snowspeeder's cabin, and no further through its floor than a shell is known to"], ['xwing', 0.02, 0.03, 'as it does in the X-wing'], ['hutt_light_s01', 0.01, 0.02, 'and in the Hutt fighter']] as const) {
      const s = await fitted(id);
      if (!s) { console.log(`skip ${id}: not in this pack`); continue; }
      const r = standsOut(s.frame, s.skin, 700);
      const e = s.v.cockpitEye(new THREE.Vector3());
      ok(r.share <= share && r.most <= most && within(s.skin, e.x, e.y, e.z) > 0.5, `${words}: ${(100 * r.share).toFixed(1)} % of it is outside, ${cm(r.most)} at the most, and its pilot's eye is within`);
    }
    const droid = garage.find('droid_fighter_s01');
    if (droid) {
      const v = await spawn(droid);
      const shown = (o: Any): boolean => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const drawn = (): string => { let frame = 0, hull = 0; v.group.traverse((o: Any) => { if (o.isMesh && shown(o)) o.userData.cockpit ? frame++ : hull++; }); return `${frame ? 'cockpit' : 'no cockpit'}, ${hull ? 'hull' : 'no hull'}`; };
      const empty = drawn();
      v.cockpitFrame.visible = true;
      v.setGlassClear(true);
      const outside = drawn();
      v.setFromSeat(true);
      const seat = drawn();
      v.setFromSeat(false);
      const again = drawn();
      v.setFromSeat(true);
      v.cockpitFrame.visible = false;
      v.setGlassClear(false);
      ok(v.eyeSource === 'hp:camera' && [empty, outside, again, drawn()].every((s) => s === 'no cockpit, hull') && seat === 'cockpit, no hull', `the droid fighter has the cockpit it was given round its pilot's eye and nowhere else (from the seat: ${seat}; from outside, and left from the seat: ${outside})`);
    }
    // The metal round a canopy that does not fit its cockpit is dark inside for whoever looks in.
    for (const id of ['havoc', 'twing', 'snow_speeder_s01']) {
      const s = await fitted(id);
      if (!s) { console.log(`skip ${id}: not in this pack`); continue; }
      s.v.setGlassClear(true);
      ok(s.v.linings.length > 0 && s.v.linings.every((m: Any) => m.visible), `${id}: its metal is dark inside for whoever looks in (${s.v.linings.length} parts)`);
    }
    const cut: string[] = [];
    const seen = new Set<string>();
    for (const def of ships.filter((s) => s.cockpit)) {
      const pair = `${def.file} ${def.cockpit.file}`;
      if (seen.has(pair)) continue;
      seen.add(pair);
      const v = await spawn(def);
      const tris = (g: Any): number => (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
      for (const c of v.cockpitCuts) cut.push(`${def.id} ${tris(c.whole) - tris(c.cut)}`);
    }
    const ledges = cut.filter((c) => c.startsWith('snow_speeder'));
    ok(cut.filter((c) => !ledges.includes(c)).join() === 'vwing 4', `of every ship with a cockpit the V-wing's hull alone stands in its own, with four faces (${cut.join(', ') || 'none'})`);
    if (garage.find('snow_speeder_s01')) {
      // What of the snowspeeder's own canopy its pilot meets: the ledges round panes that are paint.
      const s = (await fitted('snow_speeder_s01'))!;
      const e = s.v.cockpitEye(new THREE.Vector3());
      const seen = (): number => inCockpit([trianglesUnder(s.v.group, (m: Any) => !m.userData.cockpit && !s.v.linings.includes(m) && m.parent !== s.v.group)], s.frame, [e.x, e.y, e.z], true)[0].reduce((n: number, m: number) => n + m, 0);
      const before = seen();
      s.v.setGlassClear(true);
      ok(before > 20 && seen() === 0 && ledges.length === 1, `and the ledges of the snowspeeder's shut canopy do not hang in its pilot's sky (${before} faces, ${seen()} while flown)`);
    }
  }

  // ---- the rooms that stand out through the ship -----------------------------------------------------------------------------
  const asked = new Set<string>();
  for (const def of ships.filter((s) => (s.cells ?? []).some((c: Any) => c.index > 0))) {
    if (asked.has(def.file)) continue;
    asked.add(def.file);
    const v = await spawn(def);
    const skin = trianglesUnder(v.group, (m) => cellIndexOf(m) === 0 || (cellIndexOf(m) < 0 && !!partOf(m, v.group)));
    if (skin.length / 9 > 60000) { console.log(`skip ${def.id}: ${skin.length / 9} faces to ask each place of`); continue; }
    const rooms = new Map<string, Any[]>();
    v.group.traverse((o: Any) => {
      if (o.isMesh && cellIndexOf(o) > 0 && o.visible && !o.userData.furniture) rooms.set(cellNameOf(o), [...(rooms.get(cellNameOf(o)) ?? []), o]);
    });
    const measure = (): { name: string; share: number; most: number }[] => [...rooms].map(([name, list]) => ({ name, t: trianglesUnder(v.group, (m) => m.visible && list.includes(m)) })).filter((r) => r.t.length).map(({ name, t }) => ({ name, ...standsOut(t, skin, skin.length / 9 > 20000 ? 30 : 90) }));
    const before = measure();
    const inside = (await quiet(async () => ShipInterior.fromHull(v, 9.8, { cells: def.cells, portals: def.portals }))) as Any;
    inside.reveal(true);
    inside.seenFrom(new THREE.Vector3(0, 1e4, 0));
    const after = measure();
    const worst = after.reduce((a, b) => (b.most > a.most ? b : a), { name: '', share: 0, most: 0 });
    const stood = before.filter((r) => r.most > 0.05).sort((a, b) => b.most - a.most);
    ok(worst.most < 0.05, `${def.id}: of its rooms ${stood.length ? `${stood.length} stand out of it (${stood.slice(0, 4).map((r) => `${r.name} ${r.most.toFixed(1)} m`).join(', ')})` : 'none stands out of it'}, and from outside nothing does (${cm(worst.most)} at the most${worst.most > 0.01 ? `, ${worst.name}` : ''}; ${after.length} of ${before.length} rooms seen)`);
  }

  // ---- the riders of the speeder tab's machines --------------------------------------------------------------------------------
  if (!pack('gallery') || !existsSync(join(ROOT, 'assets-private/player/human_male.glb'))) console.log('skip the riders: no gallery or no player converted here');
  else {
    const body: Any = await garage.loader.loadAsync('assets-private/player/human_male.glb');
    let root: Any = null;
    body.scene.traverse((o: Any) => { if (o.isBone && !o.parent?.isBone) root ??= o; });
    /** Where a riding clip's first frame puts the hips over the rider's origin. */
    const hipsOf = (pose: string): THREE.Vector3 | null => {
      const clip = body.animations.find((a: Any) => a.name === `loop_riding:${pose}`);
      if (!clip) return null;
      const chain: Any[] = [];
      for (let o = root; o && o !== body.scene; o = o.parent) chain.unshift({ name: o.name, restP: o.position.toArray(), restQ: o.quaternion.toArray() });
      return new THREE.Vector3(...chainPoint(clipLinks(chain, new Map(clip.tracks.map((t: Any) => [t.name, t.values]))), [0, 0, 0]));
    };
    // The clip's root, which a seat that names the hips takes off, is the drawn one's whatever the figure's height is.
    {
      const { CharacterRig } = (await import('../../../src/player/rig.ts')) as Any;
      const rig = CharacterRig.fromCharacter({ group: body.scene, clips: body.animations });
      const clip = body.animations.reduce((a: Any, b: Any) => (/^loop_riding/.test(b.name) && hipsOf(b.name.replace(/^loop_riding:?/, ''))?.length()! > (hipsOf(a.name.replace(/^loop_riding:?/, ''))?.length() ?? 0) ? b : a), body.animations.find((a: Any) => a.name === 'loop_riding:space_sitting'));
      const apart = [0.72, 1, 1.28].map((size) => {
        rig.root.scale.setScalar(size);
        const drawn = hipsOf(clip.name.slice('loop_riding:'.length))!.applyMatrix4(rig.root.matrix.compose(rig.root.position, rig.root.quaternion, rig.root.scale));
        return drawn.distanceTo(rig.rootOffset(clip.name, new THREE.Vector3()));
      });
      rig.root.scale.setScalar(1);
      ok(apart.every((d) => d < 1e-3), `and the hips of a short rider and a tall one come to the same seat as a middling one's (${clip.name}, ${hipsOf(clip.name.slice('loop_riding:'.length))!.length().toFixed(1)} m long: ${apart.map((d) => d.toFixed(3)).join(', ')} m off)`);
    }
    const off: { id: string; before: number; now: number }[] = [];
    for (const def of garage.vehicles.filter((d: Any) => d.source === 'gallery' && d.kind !== 'podracer')) {
      const v = await spawn(def);
      const point = findHardpoint(v.group, 'player');
      const hips = point && def.riderPose ? hipsOf(def.riderPose) : null;
      if (!point || !hips) continue;
      v.group.updateMatrixWorld(true);
      const want = v.group.worldToLocal(point.getWorldPosition(new THREE.Vector3()));
      const seat = v.group.worldToLocal(v.seat.getWorldPosition(new THREE.Vector3()));
      const origin = new THREE.Vector3(...(v.spec.seat as [number, number, number]));
      off.push({ id: def.id, before: origin.add(hips).distanceTo(want), now: (v.seatPelvis ? seat : seat.add(hips)).distanceTo(want) });
    }
    const far = off.filter((o) => o.before > 0.6).map((o) => o.id).sort();
    const listed = off.filter((o) => RIDERS_ON_POINT.has(o.id));
    ok(off.length > 40 && far.join() === listed.map((o) => o.id).sort().join() && listed.length === RIDERS_ON_POINT.size, `of ${off.length} machines that name the driver's seat the riding clip's own misses ${far.length} by more than 60 cm, and those are the ones the game puts right (${off.filter((o) => (o.before > 0.6) !== RIDERS_ON_POINT.has(o.id)).map((o) => `${o.id} ${o.before.toFixed(2)}`).join(', ') || 'no other'})`);
    ok(listed.every((o) => o.now < 1e-3), `each of them has the rider's hips on it now (${Math.max(...listed.map((o) => o.before)).toFixed(1)} m off at the worst before)`);
    ok(off.every((o) => RIDERS_ON_POINT.has(o.id) || o.now === o.before), 'and every other sits where the clip always sat it');
    // The closed speeders' inside, a try: what the driver's eye meets ahead, by the windows and by the metal seen from within.
    ok(Object.keys(CLOSED_CABINS).join() === 'snowspeeder', 'the T-47 is the one whose metal shows nothing from within');
    for (const id of Object.keys(CLOSED_CABINS)) {
      const def = garage.find(id);
      if (!def) { console.log(`skip ${id}: not in this pack`); continue; }
      const drives = async (dark: boolean): Promise<{ v: Any; out: number; hole: number; within: number }> => {
        tuneCabin(dark);
        const v = await spawn(def);
        tuneCabin(false);
        v.setGlassClear(true);
        v.group.updateMatrixWorld(true);
        const seat = v.group.worldToLocal(v.seat.getWorldPosition(new THREE.Vector3()));
        const eye = new THREE.Vector3(seat.x, seat.y + (v.seatPelvis ? 0.708 : 1.2), seat.z + 0.11);
        const look = new THREE.Raycaster();
        const shown = (o: Any): boolean => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
        for (const w of v.paintedWindows) w.pane.material.side = THREE.DoubleSide;
        const meshes: Any[] = [];
        v.group.traverse((o: Any) => { if (o.isMesh && shown(o)) meshes.push(o); });
        let out = 0, hole = 0, all = 0;
        for (let a = -40; a <= 40; a += 4) for (let b = -28; b <= 28; b += 4) {
          look.set(v.group.localToWorld(eye.clone()), new THREE.Vector3(Math.sin((a * Math.PI) / 180), Math.sin((b * Math.PI) / 180), Math.cos((a * Math.PI) / 180)).normalize().transformDirection(v.group.matrixWorld));
          all++;
          // (A face is met on the side its material draws, and a window from within too, where nothing of it is drawn.)
          const met = look.intersectObjects(meshes, false)[0];
          if (met && v.paintedWindows.some((w: Any) => w.pane === met.object)) out++;
          else if (!met) hole++;
        }
        return { v, out: out / all, hole: hole / all, within: v.linings.length };
      };
      const off = await drives(false);
      const on = await drives(true);
      ok(!CABIN.dark && off.within === 0 && off.v.paintedWindows.length === 0 && off.hole > 0.5, `${id}: as it comes its driver sees the world through its metal, ${(100 * off.hole).toFixed(0)} % of the way ahead`);
      if (!on.v.paintedWindows.length) ok(on.within === 0 && on.v.seat.position.distanceTo(off.v.seat.position) < 1e-9, `${id}: converted before its windows were cut out, it stays so with the dark inside asked for, never a black box`);
      else ok(on.within > 0 && on.v.linings.every((m: Any) => m.material.isMeshStandardMaterial && !m.castShadow) && on.out > 0.35 && on.hole < 0.01, `${id}: with the dark inside asked for they see out by its windows, ${(100 * on.out).toFixed(0)} % of the way ahead, and nowhere else, and the dark takes the world's light`);
    }
    // A walker's rider rides the walk.
    const walker = garage.find('walker_at_st');
    if (walker) {
      const v = await spawn(walker);
      const point = findHardpoint(v.group, 'player')!;
      let moved = 0;
      let apart = 0;
      const first = v.seat.getWorldPosition(new THREE.Vector3());
      v.speed = 3;
      for (let k = 0; k < 90; k++) {
        v.onUpdate(1 / 60, v, null);
        v.group.updateMatrixWorld(true);
        const s = v.seat.getWorldPosition(new THREE.Vector3());
        moved = Math.max(moved, s.distanceTo(first));
        apart = Math.max(apart, s.distanceTo(point.getWorldPosition(new THREE.Vector3())));
      }
      ok(v.seatFollows && moved > 0.1 && apart < 1e-3, `the AT-ST's pilot goes with its head as it walks (${moved.toFixed(2)} m of sway, never off the seat)`);
    }
  }
}
console.log(`\nshipInside: ${checks} checks passed`);
