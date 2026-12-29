// A space zone in true orbit (`src/sky/system/zoneOrbit.ts`), under node, on the star systems' own drafts and made-up choices (never
// the owner's files):
//   1. at a height of nought over the play area, with no lean, the zone's sky is the ground's own, body by body, to a millionth;
//   2. the height: the true one, how wide the world stands from it, and how low a zone may hang under each look;
//   3. a place moved: the world turns under the zone as the globe does, and the hour stays the play area's;
//   4. a lean and a facing turn everything as one, and put the world where one asks;
//   5. a body goes behind the world, and is drawn before it while it does, read at every step of a day;
//   6. the shade is the game's own, and the moons in it hide the sun exactly where they are drawn;
//   7. how much of a day is dark behind the world, against the table the owner was shown, and how much of the year its moons add, each
//      told in the page's words;
//   8. every number through the game's reader and `zoneHangOf` to the hung row; which of SWG's bodies go and which come back;
//   9. SWG's own placements put away, on a ground and in a zone: what goes, what never does, and nothing without a word;
//  10. the page's own code through true orbit (`viewer/zoneChoices.js`): each number from its setter through the save, the game's
//      reader and the hung body, the hour bar, the ways one after another, what is brought back and what is put away;
//  11. the frame's price here.
//
// Run: node tools/swg/tests/zoneOrbit.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRAFT_SYSTEMS, draftSystem } from '../../../src/sky/system/drafts.js';
import { SkyMotion, skyMotionFor, skyPlacesOf } from '../../../src/sky/system/skyMotion.ts';
import { AU_KM, HELD_AT } from '../../../src/sky/system/skyShade.ts';
import { realDays } from '../../../src/sky/system/system.js';
import { worldHourAt, worldDayOf } from '../../../src/sky/system/worldDays.ts';
import { PLACE_FIELDS, effective, skyDirection, yawPitchOf } from '../../../src/sky/system/places.js';
import { ORBIT_RANGE, ORBIT_START, SWG_AWAY_START, SYSTEM_FROM, cleanSwgAway, cleanZoneWays, coveredBy, planetOfWorld, swgIsAway, swgTakes, type OrbitNumbers, type ZoneWay } from '../../../src/sky/system/zoneWays.js';
import { DarkShare, heightOf, heightOfWidth, lowestHeight, makeOrbit, orbitStep, placeTurn, placeUnder, reachOf, standWorldAt, trueHeight, widthAt, worldStands } from '../../../src/sky/system/zoneOrbit.ts';
import { cleanBodiesFile, SKY_BODIES, swgPutAway } from '../../../src/sky/look/bodiesFile.ts';
import { zoneHangOf, type ZoneAsk } from '../../../src/sky/bodies/lookWorld.ts';
import { makeLook } from '../../../src/sky/look/looks.js';
import { spaceZoneIdOf } from '../../../src/data/planets.ts';
import { gameBodiesFile } from '../../../viewer/gameBodies.mjs';
import { darkWords } from '../../../viewer/zonePage.js';
import { changeZone, forgetLook, setAllAway, setEveryWay, setOrbit, setOwn, setSkyAway, tieAll, waysForWriter, zoneSums } from '../../../viewer/zoneChoices.js';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DEG = Math.PI / 180;
const NOW = Date.UTC(2026, 11, 28, 15, 0, 0);
const at = (a: ArrayLike<number>, i: number): [number, number, number] => [a[3 * i], a[3 * i + 1], a[3 * i + 2]];
/** The angle between two ways, degrees. */
const apart = (a: readonly number[], b: readonly number[]): number => {
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(Math.sqrt(c[0] ** 2 + c[1] ** 2 + c[2] ** 2), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / DEG;
};
const drafts: [string, Any][] = (DRAFT_SYSTEMS as string[]).map((id) => [id, draftSystem(id) as Any]);
const systems = Object.fromEntries(drafts);
const motionOf = (world: string): SkyMotion => skyMotionFor(systems, world, planetOfWorld(world), null)!;
const grounds: { system: string; world: string }[] = [];
for (const [id, sys] of drafts) for (const g of sys.grounds) if (!g.copy && g.body) grounds.push({ system: id, world: g.world });
const countAt = (m: SkyMotion, ms: number): number => realDays(ms) / m.dayDays + m.lonTurn;
const zone = (world: string, orbit: OrbitNumbers = {}, more: Partial<Parameters<typeof makeOrbit>[0]> = {}) => {
  const motion = motionOf(world);
  const made = makeOrbit({ system: grounds.find((g) => g.world === world)!.system, motion, record: { way: 'orbit', orbit }, ...more });
  return { motion, made, o: made.orbit };
};

// ---------------------------------------------------------------- 1. the ground's own sky
{
  let worst = 0;
  let size = 0;
  let posed = 0;
  let lit = 0;
  let suns = 0;
  let stars = 0;
  let n = 0;
  for (const { world } of grounds) {
    const { motion, made, o } = zone(world, { height: 0 });
    const w = o.work;
    // the reader never lets a zone so low (a look's picture is not drawn so near): set by hand, as the sum itself has it
    w.offset.fill(0);
    w.up[4] = w.up[3];
    for (const ms of [NOW, NOW + 86400000 * 40.37, NOW + 86400000 * 211.9]) {
      orbitStep(o, { count: countAt(motion, ms) });
      for (let i = 1; i < o.n; i++) {
        const j = o.item[i];
        worst = Math.max(worst, apart(at(o.dir, i), at(motion.dir, j)));
        size = Math.max(size, Math.abs(o.size[i] - motion.sizeNow[j]));
        lit = Math.max(lit, apart(at(o.light, i), at(motion.light, j)));
        for (let k = 0; k < 9; k++) posed = Math.max(posed, Math.abs(o.pose[9 * i + k] - motion.pose[9 * j + k]));
        assert.equal(made.rows[i].size, o.size[i]);
        n++;
      }
      suns = Math.max(suns, apart(at(o.sun, 0), at(motion.dir, motion.casterJ)));
      if (o.suns === 2) suns = Math.max(suns, apart(at(o.sun, 1), at(motion.dir, motion.secondJ)));
      for (let k = 0; k < 9; k++) stars = Math.max(stars, Math.abs(o.celestial[k] - motion.celestial[k]));
    }
  }
  ok(n > 100 && worst < 1e-6 && size < 1e-6 && lit < 1e-6 && posed < 1e-9 && suns < 1e-6 && stars < 1e-12, `at a height of nought over the play area the zone's sky is the ground's: ${n} bodies on ${grounds.length} worlds at three moments, ways within ${worst.toExponential(1)} degrees, sizes ${size.toExponential(1)}, light ${lit.toExponential(1)}, the suns ${suns.toExponential(1)}, the stars' frame the same`);
}

// ---------------------------------------------------------------- 2. the height
{
  ok(Math.abs(widthAt(1) - 60) < 1e-9 && Math.abs(heightOfWidth(60) - 1) < 1e-12, 'from one of its radii up the world is 60 degrees wide, and that width asks for one radius');
  const said: Record<string, number> = { yavin4: 1.01, rori: 1.01, endor: 0.66, lok: 1.01, mustafar: 1.63, naboo: 1.12, tatooine: 0.95, corellia: 1.06 };
  const off = Object.entries(said).map(([w, h]) => Math.abs(trueHeight(motionOf(w).dayDays * 24) - h));
  ok(Math.max(...off) < 0.02, `the true height by the world's own day: Endor's three hours ${trueHeight(3).toFixed(2)} radii, four hours ${trueHeight(4).toFixed(2)}, Mustafar's six ${trueHeight(6).toFixed(2)}`);
  // the widest a world stands: its air's top inside seventy degrees either way
  const naboo = makeLook({ kind: 'sphere', layers: { surface: { on: true } }, air: { mode: 'scattered', radiusKm: 6360, thicknessKm: 3000 } });
  const bare = makeLook({ kind: 'sphere', layers: { surface: { on: true } }, air: { mode: 'scattered' } });
  const low = lowestHeight(reachOf(naboo as Any));
  ok(low > 0.6 && low < 0.7 && Math.abs(Math.asin((reachOf(naboo as Any) * 1.05) / (1 + low)) / DEG - 70) < 1e-9 && widthAt(low) > 60 && widthAt(low) < 80, `under Naboo's three thousand km of air the lowest is ${low.toFixed(2)} radii, the world ${widthAt(low).toFixed(0)} degrees wide and its air's top inside the picture`);
  ok(lowestHeight(reachOf(bare as Any)) < 0.15 && lowestHeight(1) > 0.1, `under an air like the earth's ${lowestHeight(reachOf(bare as Any)).toFixed(2)}`);
  ok(heightOf({ height: 0.2 }, 4, low) === low && heightOf({ height: 99 }, 4, low) === 10 && heightOf({}, 4, 0.1) === trueHeight(4) && heightOf(null, 1, 0.1) === 0.1, 'a height is held to its look and its range, and left out is the true one');
  const z = zone('naboo', { height: 0.2, dark: 0.4 }, { lookById: () => naboo as Any, lookAt: () => 'x', places: [{ id: 'space_naboo:planet_naboo' }] });
  ok(z.o.height === low && z.o.lowest === low && z.o.size[0] === widthAt(low) && z.made.rows[0].look === 'x' && z.made.rows[0].place === 'space_naboo:planet_naboo' && z.o.dark === 0.4 && zone('naboo').o.dark === ORBIT_START.dark, 'and a zone hangs by that, its world wearing what it wears in the zone\'s other ways');
}

// ---------------------------------------------------------------- 3. a place moved
{
  // the turn against the globe worked from the start: a frame at the new place, its ways to the pole and to the first place
  let worst = 0;
  for (const lat of [-40, 0, 12, 63]) {
    for (const east of [0, 35, -120, 180]) {
      for (const north of [0, 20, -50]) {
        const { up, turn } = placeTurn(lat, { east, north });
        const b = Math.max(-90, Math.min(90, lat + north));
        const pole = [0, Math.sin(lat * DEG), Math.cos(lat * DEG)];
        const inZone = [0, 1, 2].map((r) => turn[3 * r] * pole[0] + turn[3 * r + 1] * pole[1] + turn[3 * r + 2] * pole[2]);
        worst = Math.max(worst, apart(inZone, [0, Math.sin(b * DEG), Math.cos(b * DEG)]));
        // between the two places the great circle's own angle
        const c = Math.sin(lat * DEG) * Math.sin(b * DEG) + Math.cos(lat * DEG) * Math.cos(b * DEG) * Math.cos(east * DEG);
        worst = Math.max(worst, Math.abs(up.y - c));
        // and east of the play area is where the sun is ahead: the first place's own upright leans west from there
        if (east > 0 && east < 180) assert.ok(turn[1] > 0, 'moved east, the play area lies to the west');
      }
    }
  }
  ok(worst < 1e-6, 'a place moved over the globe: the pole at the new latitude, the great circle between them, the play area to the west of a place east of it');
  const { motion, o } = zone('corellia', { east: 90, north: -20, height: 1 });
  let same = 0;
  for (let k = 0; k < 40; k++) {
    const ms = NOW + k * 777000;
    orbitStep(o, { count: countAt(motion, ms) });
    same = Math.max(same, Math.abs(motion.hour - worldHourAt(worldDayOf(systems.corell, 'corellia')!, ms)));
  }
  ok(same < 1e-6, `the zone's hour is the play area's wherever the zone was moved to, and the server's own sum of it (${same.toExponential(1)} of an hour apart at most)`);
  const p = placeUnder(38, 0, { east: 200, north: 80 });
  ok(p.lat === 90 && p.lon === -160, 'a latitude stops at the pole and a longitude goes round');
}

// ---------------------------------------------------------------- 4. lean and facing
{
  let worst = 0;
  for (const [yaw, pitch] of [[0, -90], [7.4, -30], [-120, 10], [180, 80], [52.9, -19.9]]) {
    const s = standWorldAt(yaw, pitch);
    const z = zone('lok', { ...s, east: 30, north: -10, height: 1.4 });
    orbitStep(z.o, { count: countAt(z.motion, NOW) });
    const want = skyDirection(yaw, pitch);
    worst = Math.max(worst, apart(at(z.o.dir, 0), [want.x, want.y, want.z]));
    const w = worldStands(s);
    worst = Math.max(worst, apart([want.x, want.y, want.z], (({ x, y, z: zz }) => [x, y, zz])(skyDirection(w.yaw, w.pitch))));
  }
  ok(worst < 1e-6, 'the button\'s sum: a lean and a facing that put the world at any yaw and pitch, and what the sliders say of where it stands');
  // turned as one: every angle between two bodies, the sun and the world is what it was
  const a = zone('endor', { height: 1 });
  const b = zone('endor', { height: 1, lean: 71, facing: -133 });
  for (const z of [a, b]) orbitStep(z.o, { count: countAt(z.motion, NOW) });
  let turned = 0;
  for (let i = 0; i < a.o.n; i++) for (let k = 0; k < i; k++) turned = Math.max(turned, Math.abs(apart(at(a.o.dir, i), at(a.o.dir, k)) - apart(at(b.o.dir, i), at(b.o.dir, k))));
  for (let i = 0; i < a.o.n; i++) turned = Math.max(turned, Math.abs(apart(at(a.o.dir, i), at(a.o.sun, 0)) - apart(at(b.o.dir, i), at(b.o.sun, 0))), Math.abs(a.o.size[i] - b.o.size[i]));
  for (let k = 0; k < 9; k += 3) turned = Math.max(turned, Math.abs(apart([...a.o.celestial.subarray(k, k + 3)], at(a.o.sun, 0)) - apart([...b.o.celestial.subarray(k, k + 3)], at(b.o.sun, 0))));
  ok(turned < 1e-6 && Math.abs(a.o.share[0] - b.o.share[0]) < 1e-12, 'a lean and a facing turn the sun, the stars, the world and every body as one, and change no light');
  // leaned until it is ahead, the world's north is upward
  const axis = b.o.pose.subarray(3, 6);
  const up = zone('lok', { ...standWorldAt(0, 0), height: 1 }).o.pose.subarray(3, 6);
  ok(axis.length === 3 && up[1] > 0.5, 'a world leaned up ahead stands with its north upward');
  // its face: the middle of the disc is the place below, by the look's own latitude and longitude
  const g = zone('talus', { height: 1, east: 20, north: -12 });
  const M = g.motion.model as Any;
  const mid = [0, 1, 2].map((r) => -(g.o.dir[0] * g.o.pose[3 * r] + g.o.dir[1] * g.o.pose[3 * r + 1] + g.o.dir[2] * g.o.pose[3 * r + 2]));
  ok(Math.abs(Math.asin(mid[1]) / DEG - (M.lat / DEG - 12)) < 1e-6 && Math.abs(Math.atan2(mid[0], mid[2]) / DEG - (M.lonDeg + 20)) < 1e-6, `the world shows the place it is under: latitude ${(Math.asin(mid[1]) / DEG).toFixed(1)}, longitude ${(Math.atan2(mid[0], mid[2]) / DEG).toFixed(1)}`);
}

// ---------------------------------------------------------------- 5. behind the world
{
  let behind = 0;
  let across = 0;
  let worlds = 0;
  for (const { world } of grounds) {
    const { motion, o } = zone(world, { height: 0.6 });
    const from = countAt(motion, NOW);
    let seen = false;
    for (let k = 0; k <= 480; k++) {
      orbitStep(o, { count: from + k / 480 });
      for (let i = 1; i < o.n; i++) {
        const c = apart(at(o.dir, i), at(o.dir, 0));
        if (c + o.size[i] / 2 < o.size[0] / 2) {
          // wholly within the disc: behind it, unless it is nearer than the world's own middle
          if (motion.dist[o.item[i]] > o.work.up[4]) {
            assert.ok(o.dist[i] > o.dist[0], `${world}: a body behind the world is drawn before it`);
            behind++;
            seen = true;
          } else across++;
        }
      }
    }
    if (seen) worlds++;
  }
  ok(behind > 500 && worlds >= 8, `bodies go behind the world and are drawn before it at every step of a day of 480 (${behind} readings on ${worlds} worlds; ${across} before it, nearer than its middle)`);
}

// ---------------------------------------------------------------- 6. the shade
{
  // the registers' own sum against `heldLight` asked by hand, and the moons hiding the sun just where they are drawn to
  const { motion, o } = zone('yavin4', { height: 0.5, north: -5 });
  const from = countAt(motion, NOW);
  const h = motion.shade!.held;
  let same = 0;
  let night = 0;
  let edge = 0;
  for (let k = 0; k < 1440; k++) {
    orbitStep(o, { count: from + k / 1440 });
    const share = o.share[1];
    same = Math.max(same, Math.abs(h[HELD_AT.share + 1] - share));
    // the sun's disc wholly behind the world's as drawn: no light but the air's ring; wholly clear of it and of its air: all of it but the moons'
    const c = apart(at(o.sun, 0), at(o.dir, 0));
    const r = h[HELD_AT.sunRad] / DEG;
    if (c < o.size[0] / 2 - r - 0.2) {
      assert.ok(share < 0.01, 'behind the world the sun is gone');
      night++;
    }
    if (share > 0.01 && share < 0.99) edge++;
  }
  ok(same === 0 && night > 200 && edge > 1 && Math.abs(h[HELD_AT.usedKm] - 1.5 * motion.shade!.worldRadius * AU_KM) < 1e-6, `Yavin 4 at half a radius: behind the world ${((night / 1440) * 100).toFixed(0)} in a hundred of the day with the sun gone, ${edge} minutes of a day going in and coming out`);
  // every body but the world where the zone draws it: the shade's own place of a moon, from its casters
  const e = zone('endor', { height: 1, east: 40 });
  let hid = 0;
  let agree = 0;
  let alone = 0;
  const start = countAt(e.motion, NOW);
  for (let k = 0; k < 40000; k++) {
    orbitStep(e.o, { count: start + k / 96 });
    let near = false;
    for (let i = 1; i < e.o.n; i++) near ||= apart(at(e.o.dir, i), at(e.o.sun, 0)) < e.o.size[i] / 2 - 0.5;
    if (!near || apart(at(e.o.dir, 0), at(e.o.sun, 0)) < e.o.size[0] / 2 + 3) continue;
    hid++;
    if (e.o.share[1] < 0.5) agree++;
    e.o.moons = false;
    orbitStep(e.o, { count: start + k / 96 });
    if (e.o.share[1] > 0.99) alone++;
    e.o.moons = true;
    if (hid > 400) break;
  }
  ok(hid > 20 && agree === hid && alone === hid, `a body drawn over the sun hides it (${hid} moments over Endor), and with the moons' tick off the world alone does`);
  // the station in a ground's sky is held by the sum it had (`deathStarEclipse.test.ts` holds it to the bit): no one writes these there
  const ground = motionOf('endor');
  ground.at({ count: start });
  ok(ground.shade!.held.subarray(HELD_AT.sees).every((v) => v === 0) && ground.shade!.world === null, 'on a ground the held body\'s newer registers are nought, and the world itself is not worked');
  // the light goes while the sun is seen behind a body or the air its look draws, and at no other time
  let clear = 0;
  let red = 0;
  for (const { world } of grounds) {
    const z = zone(world, { height: 0.7 });
    const from2 = countAt(z.motion, NOW);
    for (let k = 0; k < 1440; k++) {
      orbitStep(z.o, { count: from2 + k / 480 });
      const s = at(z.o.sun, 0);
      const r2 = z.motion.shade!.held[HELD_AT.sunRad] / DEG;
      let away = 1e9;
      for (let i = 0; i < z.o.n; i++) away = Math.min(away, apart(at(z.o.dir, i), s) - r2 - Math.asin(Math.min(1, 1.0201 * Math.sin((z.o.size[i] * DEG) / 2))) / DEG);
      if (away < 1e-6) continue;
      clear++;
      if (z.o.share[0] < 1 || z.o.share[2] < 1) red++;
    }
  }
  ok(clear > 10000 && red === 0, `with the sun clear of every body and of its air the ships have the whole of its light (${clear} moments over ${grounds.length} worlds)`);
  // a body put out of the zone hides nothing
  const giant = zone('endor', { height: 1, east: 40, bodies: { giant: { shown: false } } });
  ok(!giant.made.rows.some((r) => r.id === 'system:endor:giant') && giant.made.bodies.some((b) => b.key === 'giant' && !b.shown), 'a body put away is in the list and not in the sky');
  let dark = 0;
  for (let k = 0; k < 2000; k++) {
    orbitStep(giant.o, { count: start + k / 96 });
    const g = giant.made.bodies.find((b) => b.key === 'giant')!;
    const v = [0, 1, 2].map((c) => giant.motion.dir[3 * g.j + c]);
    if (apart(v, at(giant.motion.dir, giant.motion.casterJ)) < 1 && giant.o.share[1] < 0.5 && apart(at(giant.o.dir, 0), at(giant.o.sun, 0)) > giant.o.size[0] / 2 + 5) dark++;
  }
  ok(dark === 0, 'and its shadow goes with it');
  // a body moved or sized by hand hides the sun where it is drawn, and not where the system has it
  const by = zone('endor', { height: 1, east: 40, bodies: { giant: { across: 12, up: 4, size: 50 } } });
  const g = by.made.rows.findIndex((r) => r.id === 'system:endor:giant');
  let over = 0;
  let right = 0;
  let bare = 0;
  for (let k = 0; k < 4000; k++) {
    orbitStep(by.o, { count: start + k / 96 });
    const sun = at(by.o.sun, 0);
    if (by.made.rows.some((_, i) => i !== g && apart(at(by.o.dir, i), sun) < by.o.size[i] / 2 + 2)) continue;
    const away = apart(at(by.o.dir, g), sun) - 25;
    if (away < -1) {
      over++;
      if (by.o.share[1] < 0.01) right++;
      by.o.moons = false;
      orbitStep(by.o, { count: start + k / 96 });
      if (by.o.share[1] > 0.99) right++;
      by.o.moons = true;
    } else if (away > 1) {
      bare++;
      if (by.o.share[1] === 1) right++;
    }
  }
  ok(over > 50 && bare > 500 && right === 2 * over + bare, `a giant moved and sized by hand hides the sun where it hangs (${over} moments) and nowhere else (${bare})`);
  const again = zone('endor');
  makeOrbit({ system: 'endor', motion: by.motion, record: { way: 'orbit', orbit: {} } });
  ok(by.motion.shade!.moved.every((v, j) => v === again.motion.shade!.moved[j] && v === 0), 'put back, it is the system\'s again');
}
{
  // the second sun: gone behind the world by its own place, and not by the first's
  const { motion, o } = zone('tatooine', { height: 1, north: -30 });
  const from = countAt(motion, NOW);
  let gone = 0;
  let one = 0;
  for (let k = 0; k < 2880; k++) {
    orbitStep(o, { count: from + k / 2880 });
    const world = at(o.dir, 0);
    for (let s = 0; s < 2; s++) {
      const c = apart(at(o.sun, s), world) - o.size[0] / 2;
      if (c < -1.5) {
        assert.ok(o.share[3 * s + 1] < 0.01, 'behind the world it is gone');
        gone++;
      }
    }
    if ((o.share[1] < 0.01) !== (o.share[4] < 0.01)) one++;
  }
  ok(o.suns === 2 && o.share.length === 6 && gone > 400 && one > 2 && one < 120, `Tatooine's two suns go behind it one after the other (${one} moments of 2880 with one of them gone)`);
  assert.equal(zone('naboo').o.share.length, 3, 'a sky of one sun has the one share');
}
{
  // the world's own shadows: each caster stands from it as the zone draws the two, and where a moon hides the ship's sun with the
  // sun overhead the ground below is in the same shadow
  let casters = 0;
  let worst = 0;
  let under = 0;
  let agree = 0;
  const out = new Float64Array(3);
  for (const { world } of grounds) {
    const plain = motionOf(world);
    // over the equator, where the sun comes overhead
    const { motion, o } = zone(world, { height: 0.7, north: -((plain.model as Any).lat ?? 0) / DEG });
    const sh = motion.shade!;
    const from = countAt(motion, NOW);
    const R = o.work.up[3];
    const up = [o.work.up[0], o.work.up[1], o.work.up[2]] as const;
    for (let k = 0; k < 6000; k++) {
      orbitStep(o, { count: from + k / 96 });
      const w = sh.world!;
      if (k % 40 === 0) {
        // the others take what they took without it
        plain.at({ count: from + k / 96 });
        for (let j = 0; j < motion.m; j++) assert.ok(plain.shade!.items[j].n === sh.items[j].n && plain.shade!.items[j].c.every((v, i) => i >= 12 * sh.items[j].n || v === sh.items[j].c[i]), 'the moons\' own shadows are as they were');
      }
      for (let q = 0; q < w.n; q++) {
        const j = w.who[q];
        const d = motion.dist[j] / R;
        const want = [d * motion.dir[3 * j], d * motion.dir[3 * j + 1] + 1, d * motion.dir[3 * j + 2]];
        worst = Math.max(worst, ...want.map((v, i) => Math.abs(w.c[12 * q + i] - v) / d));
        casters++;
      }
      const overhead = up[0] * motion.sun.x + up[1] * motion.sun.y + up[2] * motion.sun.z;
      if (overhead > 0.999 && o.share[1] < 0.02) {
        under++;
        sh.lightAt(-1, up[0], up[1], up[2], motion.sun.x, motion.sun.y, motion.sun.z, out);
        if (out[1] < 0.5) agree++;
      }
    }
  }
  ok(casters > 100 && worst < 1e-9 && under > 0 && agree === under, `the world takes its moons' shadows where the zone draws them (${casters} casters, ${worst.toExponential(1)} apart at most; the ship's sun gone overhead ${under} times, and the ground below dark every time)`);
}

// ---------------------------------------------------------------- 7. how much of the day is dark
{
  const table: Record<string, [number, number]> = { yavin4: [43, 38], rori: [34, 29], endor: [35, 25], lok: [31, 24], mustafar: [31, 25], naboo: [29, 21], dathomir: [25, 15], tatooine: [26, 18], corellia: [25, 16], talus: [23, 12] };
  const said: string[] = [];
  let worst = 0;
  let over = 0;
  for (const [world, want] of Object.entries(table)) {
    const got = [0.3, 0.5].map((height) => {
      const d = new DarkShare(zone(world, { height }).o, NOW);
      while (!d.step(50));
      return (d.night + d.moons) * 100;
    });
    for (const k of [0, 1]) {
      worst = Math.max(worst, want[k] - got[k]);
      over = Math.max(over, got[k] - want[k]);
    }
    said.push(`${world} ${got.map((v) => v.toFixed(0)).join('/')}`);
  }
  console.log(`     the share of the day in the dark, in a hundred, at 0.3 and at 0.5 of a radius: ${said.join(', ')}`);
  // (the table was worked with the ground's wide band of air at each limb; a zone's is the air the looks draw, so every number is a little under it)
  ok(over < 1 && worst < 10, `the table the owner was shown, the light now going only behind the air one sees: never more, and at most ${worst.toFixed(1)} in a hundred less`);
  const asked = (world: string, orbit: OrbitNumbers = {}): DarkShare => {
    const d = new DarkShare(zone(world, orbit).o, NOW);
    while (!d.step(50));
    return d;
  };
  const south = asked('talus', { height: trueHeight(4), north: -42 });
  ok(asked('talus', { height: trueHeight(4) }).night < 0.0005 && south.night > 0.1, `Talus at its true height has no night, and over its equator one (${(south.night * 100).toFixed(0)} in a hundred)`);
  // the two darks apart, against the zone's own light read straight through ninety days: what the world hides comes daily, what its
  // moons hide seldom and for long, and neither is counted as the other
  for (const world of ['naboo', 'lok', 'yavin4', 'corellia']) {
    const said90 = asked(world);
    const { motion, o } = zone(world);
    const from = realDays(NOW);
    const minutes = 4;
    let own = 0;
    let theirs = 0;
    const n = Math.round((90 * 1440) / minutes);
    for (let k = 0; k < n; k++) {
      const count = (from + (k * minutes) / 1440) / motion.dayDays + motion.lonTurn;
      const dark = (): boolean => (orbitStep(o, { count }), 0.2126 * o.share[0] + 0.7152 * o.share[1] + 0.0722 * o.share[2] < 0.5);
      o.moons = true;
      if (!dark()) continue;
      o.moons = false;
      if (dark()) own++;
      else theirs++;
    }
    // (ninety days of a year, whose seasons and moons are not the same throughout)
    ok(Math.abs(own / n - said90.night) < 0.03 && Math.abs(theirs / n - said90.moons) < 0.05 && (theirs === 0 || said90.who.length > 0), `${world}: dark ${((own / n) * 100).toFixed(1)} in a hundred behind it over the first ninety days, and ${((theirs / n) * 100).toFixed(1)} by the others; the page's sum says ${(said90.night * 100).toFixed(1)} of its day and ${(said90.moons * 100).toFixed(1)} of the year, ${said90.longest.toFixed(0)} hours at most (${said90.who[0] ?? 'nobody'})`);
  }
  const tick = asked('yavin4', { moons: false });
  const lit = asked('yavin4');
  ok(tick.night === lit.night && tick.moons === 0 && tick.who.length === 0 && lit.moons > 0.05 && lit.longest > 24 && lit.who[0] === 'Yavin Prime', 'with the tick off the moons and the giant add nothing, and the night behind the world is the same');
  // a giant darkens a zone for part of every day at the same hour: the year must not hang on the minute it is asked at
  for (const world of ['endor', 'yavin4']) {
    const years = [0, 13, 26, 39, 52, 65].map((late) => {
      const d = new DarkShare(zone(world).o, NOW + late * 60000);
      while (!d.step(50));
      return d.moons;
    });
    ok(Math.max(...years) - Math.min(...years) < 0.004, `${world}: the year's dark is ${(Math.min(...years) * 100).toFixed(1)} to ${(Math.max(...years) * 100).toFixed(1)} in a hundred at whatever minute the page asks`);
  }
  const alone = asked('yavin4', { bodies: { prime: { shown: false } } });
  ok(alone.who[0] !== 'Yavin Prime' && alone.moons < lit.moons, 'and one put out of the zone hides nothing');
  // the page's words of it: a night, or none and what would bring one, and the rest once it is counted
  const day = motionOf('naboo').dayDays * 24;
  const words = darkWords(asked('naboo'), 'Naboo', day, 38);
  ok(/^No night up here: Naboo's shadow passes you by all year\. A place nearer the equator brings one\. .+ hides? the sun as well: .+ of the year, up to \d+ hours at a time\.$/.test(words), `over Naboo, moons and all: "${words}"`);
  const half = new DarkShare(zone('lok').o, NOW);
  while (!half.nightDone) half.step(0);
  ok(!half.done && /^Dark 7% of the day behind Lok: \d+ min of its 4 hours\. What else hides the sun is still being counted…$/.test(darkWords(half, 'Lok', 4, 10)), 'the night is told as soon as it is known, before the moons are');
  const told = (d: Partial<DarkShare>, lat = 5): string => darkWords({ night: 0, moons: 0, longest: 0, who: [], done: true, ...d } as DarkShare, 'Endor', 3, lat);
  ok(told({}) === "No night up here: Endor's shadow passes you by all year. A place nearer Endor brings one."
    && told({ night: 0.25, moons: 0.0001, longest: 0.2, who: ['Nur (canon)'] }) === 'Dark 25% of the day behind Endor: 45 min of its 3 hours. Nur hides the sun as well: less than a thousandth of the year, up to 12 min at a time.'
    && told({ night: 0.25, moons: 0.17, longest: 1.6, who: ['Endor (the gas giant)', 'Kef Bir (canon)'] }).endsWith('Endor (the gas giant) and Kef Bir hide the sun as well: 17% of the year, up to 1 h 36 min at a time.')
    && told({ night: 0.25, moons: 0.17, longest: 30, who: ['A', 'B', 'C'] }).endsWith('A and others hide the sun as well: 17% of the year, up to 30 hours at a time.'), 'one body, two or more by name, and a giant told from the world of its own name');
  // in pieces, and nothing of the sky on the page is touched by it
  const z = zone('lok', { height: 0.5 });
  orbitStep(z.o, { count: countAt(z.motion, NOW) });
  const was = [...z.o.dir, ...z.o.share, ...z.motion.shade!.held, z.motion.T];
  const whole = asked('lok', { height: 0.5 });
  const bits = new DarkShare(z.o, NOW);
  let steps = 0;
  while (!bits.step(0)) steps++;
  ok(steps > 20 && bits.night === whole.night && bits.moons === whole.moons && bits.longest === whole.longest && bits.who.join() === whole.who.join() && [...z.o.dir, ...z.o.share, ...z.motion.shade!.held, z.motion.T].every((v, i) => v === was[i]), `worked in ${steps} pieces it is the same, and the sky on the page stands as it did`);
}

// ---------------------------------------------------------------- 8. through the game's reader to the row that hangs
{
  const SWG: Record<string, string[]> = {
    space_naboo: ['planet_naboo', 'planet_naboo_moon#1', 'planet_naboo_moon#2', 'planet_naboo_moon#3'],
    space_endor: ['planet_gas_endor', 'planet_endor', 'planet_naboo_moon#1', 'planet_tatooine_moon', 'planet_naboo_moon#2', 'planet_naboo_moon#3'],
    space_dantooine: ['planet_dantooine', 'planet_naboo_moon#1', 'planet_corl_moon_01', 'planet_naboo_moon#2'],
  };
  const ask: ZoneAsk = { ground: async () => null, places: async (z) => (SWG[z] ?? []).map((n) => ({ id: `${z}:${n}` })) };
  const read = (extra: Record<string, unknown>): void => {
    const c = cleanBodiesFile({ version: 1, systems, looks: { sea: makeLook({ name: 'Sea', kind: 'sphere' }) }, uses: {}, ...extra });
    assert.ok(c.file, c.why);
    SKY_BODIES.file = c.file;
  };
  const record: ZoneWay = {
    way: 'orbit',
    orbit: { height: 1.25, east: 12, north: -8, lean: 33, facing: 44, dark: 0.55, moons: false, bring: ['space_naboo:planet_naboo_moon#1'], bodies: { rori: { across: 5, up: -3, size: 7, distance: 2, turn: 40, tilt: 10, spin: 1.5, brightness: 0.7, look: 'sea', light: { source: 'fixed', azimuth: 20, elevation: 30 } }, ohma: { shown: false }, naboo: { turn: 25, brightness: 1.4 } } },
  };
  read({ zoneWays: { space_naboo: record } });
  assert.deepEqual(SKY_BODIES.file!.zoneWays.space_naboo, record, 'the reader keeps every number');
  const h = (await zoneHangOf('space_naboo', { x: 0, y: 1, z: 0 }, NOW, ask))!;
  const o = h.orbit!;
  ok(o && h.rows[0].id === 'system:naboo:naboo' && h.rows[0].world === 'naboo' && o.height === 1.25 && o.dark === 0.55 && o.moons === false && h.rows[0].brightness === 1.4 && h.rows[0].light !== null, 'the zone\'s height, its dark and its moons\' tick, and the world hung first');
  const rori = h.rows.findIndex((r) => r.id === 'system:naboo:rori');
  const r = h.rows[rori];
  ok(rori > 0 && r.size === 7 && r.brightness === 0.7 && r.look === 'sea' && !h.rows.some((x) => x.id === 'system:naboo:ohma'), 'a body with its size, its brightness and its look, and the one he put away not there');
  const plain = makeOrbit({ system: 'naboo', motion: motionOf('naboo'), record: { way: 'orbit', orbit: { ...record.orbit, bodies: {} } } });
  orbitStep(plain.orbit, { count: countAt(plain.orbit.motion, NOW) });
  const p = plain.rows.findIndex((x) => x.id === 'system:naboo:rori');
  const a = yawPitchOf(plain.rows[p].dir);
  const b = yawPitchOf(r.dir);
  const yaw = (((b.yaw - a.yaw + 540) % 360) + 360) % 360 - 180;
  ok(Math.abs(yaw - 5) < 1e-6 && Math.abs(b.pitch - a.pitch + 3) < 1e-6 && Math.abs(r.distance - SYSTEM_FROM - 2 * (plain.rows[p].distance - SYSTEM_FROM)) < 1e-3, 'five degrees across and three down from where the system has it, twice as far');
  const spin = (o.motion.T * 86400 * 1.5) / 360;
  ok(Math.abs(o.spinTurn[rori] - (spin - Math.floor(spin))) < 1e-9 && apart(Array.from(o.pose.subarray(9 * rori + 3, 9 * rori + 6)), Array.from(plain.orbit.pose.subarray(9 * p + 3, 9 * p + 6))) > 9, 'its own spin by the shared clock, its lean and its turn in its pose');
  const { heldLight } = await import('../../../src/sky/system/places.js');
  const l = heldLight(r.dir, 20, 30);
  ok(apart([r.light!.x, r.light!.y, r.light!.z], [l.x, l.y, l.z]) < 1e-6, 'and a light held against it, at the angle he set, wherever it goes');
  ok(h.gone.size === 3 && !h.gone.has('space_naboo:planet_naboo_moon#1') && h.gone.has('space_naboo:planet_naboo'), 'SWG\'s bodies gone from true orbit, the world\'s own among them (the system\'s stands there), but for the one he brought back');
  // the way another player sees it: the same moment, another machine
  const again = (await zoneHangOf('space_naboo', { x: 1, y: 0, z: 0 }, NOW + 3600000, ask))!;
  orbitStep(o, { count: countAt(o.motion, NOW + 5400000) });
  orbitStep(again.orbit!, { count: countAt(again.orbit!.motion, NOW + 5400000) });
  ok([...o.dir].every((v, i) => v === again.orbit!.dir[i]) && [...o.sun].every((v, i) => v === again.orbit!.sun[i]), 'two who came an hour apart, one with another sun in SWG\'s file, see one sky');
  // the station over Endor hangs in true orbit where he has it, and the owner's own body named as one of the system's is that one
  read({ zoneWays: { space_endor: { way: 'orbit', added: { 'space_endor:mine': { name: 'Kef Bir', yaw: 10, pitch: 20, size: 3, distance: 500, look: 'sea' } } } } });
  const e = (await zoneHangOf('space_endor', { x: 0, y: 1, z: 0 }, NOW, ask))!;
  ok(e.rows.some((x) => x.id === 'space_endor:death_star_2') && e.rows.some((x) => x.id === 'space_endor:mine' && x.size === 3) && !e.rows.some((x) => x.id === 'system:endor:kefbir') && e.orbit!.item[e.rows.findIndex((x) => x.id === 'space_endor:mine')] === -2, 'the station and his own bodies hang there too, one by a system body\'s name once');
  // the other ways are as they were, and no word at all is no zone hung
  read({ zoneWays: { space_naboo: { way: 'system', orbit: record.orbit } } });
  const s = (await zoneHangOf('space_naboo', { x: 0, y: 1, z: 0 }, NOW, ask))!;
  ok(s.orbit === null && s.gone.size === 0 && !s.rows.some((x) => x.id === 'system:naboo:naboo'), 'in the second way none of it: no orbit, nothing of SWG\'s gone, and no number of the third way read');
  read({});
  ok((await zoneHangOf('space_naboo', { x: 0, y: 1, z: 0 }, NOW, ask)) === null, 'a zone nobody touched hangs nothing of its own');

  // ---------------------------------------------------------------- 9. SWG's own placements put away
  // (how every sky starts is one constant, `SWG_AWAY_START`; what is written is only what differs from it, whichever it is)
  const every = (on: boolean): Record<string, unknown> => (on === SWG_AWAY_START ? {} : { all: on });
  read({ swgAway: { all: true, skies: { space_endor: false, naboo: true, junk: 'x' } } });
  assert.deepEqual(SKY_BODIES.file!.swgAway, { ...every(true), skies: { space_endor: false } });
  ok(swgPutAway('naboo') && !swgPutAway('space_endor') && cleanSwgAway({ all: SWG_AWAY_START, skies: { naboo: SWG_AWAY_START } }) === null && swgIsAway(null, 'naboo') === SWG_AWAY_START && swgIsAway(cleanSwgAway({ all: !SWG_AWAY_START }), 'naboo') === !SWG_AWAY_START, 'one switch for all, a sky\'s own word over it, and no word where every sky is as it starts');
  const d = (await zoneHangOf('space_dantooine', { x: 0, y: 1, z: 0 }, NOW, ask))!;
  ok(d.gone.size === 1 && d.gone.has('space_dantooine:planet_corl_moon_01') && d.rows.length === 0, 'over Dantooine the one moon no body of the system stands for goes, and the planet and the other two stay');
  ok((await zoneHangOf('space_endor', { x: 0, y: 1, z: 0 }, NOW, ask))!.gone.size === 0, 'over Endor, kept by its own word, none');
  read({ swgAway: { all: true }, zoneWays: { space_dantooine: { way: 'system', pairs: { 'space_dantooine:planet_dantooine': '' } } } });
  const k = (await zoneHangOf('space_dantooine', { x: 0, y: 1, z: 0 }, NOW, ask))!;
  ok(!k.gone.has('space_dantooine:planet_dantooine') && k.gone.size === 1 && k.rows.length === 0, 'the planet a zone hangs over never goes, whatever it is paired with');
  // a ground: the moons and pictures no body of its system stands in, never a sun or a ship; and a sky with no star system of ours keeps all of it
  const sky = { sun: { size: 1 }, supplementalSun: { size: 1 }, moon: { size: 1 }, supplementalMoon: { size: 1 }, celestials: ['cels_none_of_ours', 'cels_star_destroyer', 'cels_star_destroyer', 'cels_moncal_cruiser'].map((n) => ({ size: 1, image: { file: `sky/${n}.png` } })) };
  const lok = skyMotionFor(systems, 'lok', 'lok', sky, null, true)!;
  const was = skyMotionFor(systems, 'lok', 'lok', sky)!;
  const taken = new Set(lok.items.map((i) => i.place).filter(Boolean));
  ok(['lok:sun', 'lok:sun2', 'lok:celestial:cels_star_destroyer', 'lok:celestial:cels_star_destroyer#2', 'lok:celestial:cels_moncal_cruiser'].every((p) => skyPlacesOf('lok', sky).has(p) && !lok.hides.has(p)) && lok.hides.has('lok:celestial:cels_none_of_ours') && [...skyPlacesOf('lok', sky).values()].every((p) => lok.hides.has(p.id) === (!taken.has(p.id) && swgTakes(p.slot, p.picture))) && was.hides.size === 0, `on Lok's ground ${[...lok.hides.keys()].join(', ')} would go, both suns and the ships stay, and nothing goes without the switch`);
  ok(skyMotionFor(systems, 'instances', 'instances', sky, null, true) === null, 'a sky no system of ours holds has no motion, so nothing of it is ever put away');
}

// ---------------------------------------------------------------- the record's own reader
{
  const count = { dropped: 0 };
  const c = cleanZoneWays({ space_lok: { way: 'orbit', orbit: { height: 99, east: -500, north: 4, lean: 'x', facing: 10, dark: 2, moons: true, bring: ['space_lok:planet_lok', 'space_naboo:planet_naboo'], bodies: { khons: { up: 200 }, '../x': {} } } } }, count);
  assert.deepEqual(c.space_lok, { way: 'orbit', orbit: { height: ORBIT_RANGE.height[1], east: -180, north: 4, facing: 10, dark: 1, bring: ['space_lok:planet_lok'], bodies: { khons: { up: 90 } } } });
  ok(count.dropped > 0 && !cleanZoneWays({ space_lok: { orbit: {} } }).space_lok && !(cleanZoneWays({ space_lok: { way: 'other' } }).space_lok), 'a record held to its ranges, and none for a zone with nothing in it');
}

// ---------------------------------------------------------------- 10. the page's own way through true orbit
{
  const zoneOf: Record<string, string[]> = {
    space_naboo: ['planet_naboo', 'planet_naboo_moon#1', 'planet_naboo_moon#2', 'planet_naboo_moon#3'],
    space_dantooine: ['planet_dantooine', 'planet_naboo_moon#1', 'planet_corl_moon_01', 'planet_naboo_moon#2'],
    space_lok: ['planet_lok', 'planet_tatooine_moon', 'planet_tatooine_moon_02#1', 'planet_tatooine_moon_02#2'],
  };
  const start = (id: string, k: number, more: Any = {}): Any => ({ id, zone: id.split(':')[0], space: true, kind: 'body', shortLabel: id.split(':')[1], fields: PLACE_FIELDS, swg: { size: 10 + k, yaw: 30 * k, pitch: 5 - k, distance: 600 + k, tilt: 0, turn: 0, spin: 0, light: { source: 'zone-sun', azimuth: 150, elevation: 25 }, brightness: 1 }, ...more });
  const his = start('space_naboo:rock', 2, { invented: true, added: true, what: 'Rock' });
  const drawnLook = (name: string): Any => makeLook({ name, kind: 'sphere', generated: { version: 6, recipe: 'rocky', seed: 3, size: 256, dials: { a: '#804020', b: '#604020', amount: 0.5 } } });
  const looks: Any = { sea: drawnLook('Sea'), sand: drawnLook('Sand') };
  const state: Any = {
    places: [...Object.entries(zoneOf).flatMap(([z, n]) => n.map((x, k) => start(`${z}:${x}`, k))), his], looks, uses: { 'space_naboo:planet_naboo': 'sand', 'space_naboo:rock': 'sea' }, placeEdits: {}, zoneEdits: {}, zoneWays: {}, swgAway: null,
    sysRev: 0, zoneT: realDays(NOW), realT: NOW, live: false, skies: new Map(Object.keys(zoneOf).map((z) => [z, { title: z }])), added: { zones: {}, places: [{ id: 'space_naboo:rock', what: 'Rock' }] },
  };
  const applied = new Set(Object.keys(systems));
  const motions = new Map<string, SkyMotion>();
  const page = zoneSums({
    state, systemList: () => Object.keys(systems), starOf: (id: string) => systems[id], sunSet: (z: string) => ({ yaw: 50, pitch: -50, colour: '#ffffff', brightness: 1, ...state.zoneEdits[z]?.sun }), spaceOfWorld: spaceZoneIdOf, worldsOf: () => [],
    motionOf: (_id: string, world: string) => motions.get(world) ?? (motions.set(world, motionOf(world)), motions.get(world)!), starApplied: (id: string) => applied.has(id),
    starModel: (_system: string, world: string) => ({ model: motionOf(world).model }),
    gameLookOf: (place: string | null, l: string | null) => (place && state.uses[place]) || l || null, wornLookId: (id: string) => (state.looks[id] ? id : null), gamePresetLookId: () => null, loreName: () => '',
    placeLookId: (id: string) => state.uses[id] ?? null, wornLook: (p: Any) => p.lookId ?? state.uses[p.id] ?? null, settingsOf: (p: Any) => (p.systemBody ? p.swg : effective(p, state.placeEdits)), hangs: () => true,
  } as Any) as Any;
  const zone = 'space_naboo';
  const ways = state.zoneWays;
  const change = (fn: () => void): void => { fn(); state.sysRev++; };
  const ids = (z = zone): string[] => page.zonePlacesOf(z).map((p: Any) => p.id);
  const swg = [...ids()];
  const others = (): string => JSON.stringify([page.itemsKeyOf('space_dantooine'), page.itemsKeyOf('space_lok')]);
  const kept = (): string => JSON.stringify([systems, state.uses, state.placeEdits, state.zoneEdits, state.added]);
  const was = [others(), kept()].join();
  /** What the game hangs of the page's choices as they stand: through Save to game's writer, the game's reader and the zone's own door. */
  const game = async (z = zone): Promise<Any> => {
    const ask: ZoneAsk = { ground: async () => null, places: async (q) => (zoneOf[q] ?? []).map((n) => ({ id: `${q}:${n}` })) };
    const sent = waysForWriter({ ways, places: state.places, edits: state.placeEdits, uses: state.uses, suns: state.zoneEdits, ownZones: {}, nameOf: (p: Any) => p.what }) as Any;
    const file = gameBodiesFile({ looks: state.looks, uses: state.uses, starSystems: Object.fromEntries(Object.entries(systems).map(([id, system]) => [id, { applied: applied.has(id), system }])), places: state.placeEdits, zoneWays: sent, swgAway: state.swgAway, worlds: ['naboo', 'dantooine', 'lok'] }, { at: 'now' });
    SKY_BODIES.file = cleanBodiesFile(JSON.parse(JSON.stringify(file))).file;
    return zoneHangOf(z, skyDirection(50, -50), state.realT, ask);
  };
  change(() => setEveryWay(ways, [zone], 'orbit'));
  const drawn = page.zoneNow(zone).at.bodies.filter((b: Any) => b.ground).map((b: Any) => b.id);
  ok(ids().join() === [...drawn, 'space_naboo:rock'].join() && drawn[0] === 'system:naboo:naboo' && drawn.length >= 4 && page.zoneRowsOf(zone).map((r: Any) => r.section).join() === ['swg', ...page.zoneNow(zone).at.bodies.map((b: Any) => (b.shown ? 'system' : 'off')), 'added'].sort((a, b) => ['swg', 'system', 'added', 'off'].indexOf(a) - ['swg', 'system', 'added', 'off'].indexOf(b)).join(),
    `true orbit from the page: the world first, its system's bodies, and his own; none of SWG's hangs (${page.zoneRowsOf(zone).map((r: Any) => r.name).join(', ')})`);
  ok(swg.map((id) => page.hungAs(zone, id)).slice(0, 4).join() === 'system:naboo:naboo,system:naboo:ohma,system:naboo:rori,system:naboo:third' && page.zoneNow(zone).at.bodies[0].row.look === 'sand' && page.worldPlaceIn(zone).size === 10, 'one of SWG\'s picked before is the system\'s body in its stead, the world wears what it wore, and SWG\'s own size and place of it are there to go back to');
  // every number he may move, each through the page's setter, the writer and the reader to the rows that hang
  change(() => setOrbit(ways, zone, { height: 0.8, east: 21, north: -13, lean: 62, facing: -47, bright: 0.7, dark: 0.35, moons: false }));
  for (const [f, v] of [['across', 12], ['up', -4], ['size', 3], ['distance', 0.5], ['tilt', 9], ['turn', 8], ['spin', 1], ['brightness', 0.5], ['look', 'sea'], ['light', { source: 'fixed', azimuth: 30, elevation: 40 }]] as [string, Any][]) change(() => setOwn(ways, zone, 'rori', f, v));
  change(() => setOwn(ways, zone, 'naboo', 'turn', 30));
  change(() => page.showIn(zone, 'system:naboo:ohma', false));
  assert.deepEqual(ways[zone].orbit, { height: 0.8, east: 21, north: -13, lean: 62, facing: -47, bright: 0.7, dark: 0.35, moons: false, bodies: { rori: { across: 12, up: -4, size: 3, distance: 0.5, tilt: 9, turn: 8, spin: 1, brightness: 0.5, look: 'sea', light: { source: 'fixed', azimuth: 30, elevation: 40 } }, naboo: { turn: 30 }, ohma: { shown: false } } });
  assert.equal(ways[zone].system, undefined, 'none of them is a number of the second way');
  const h = await game();
  const same = (): string[] => {
    const z = page.zoneNow(zone);
    // (a body of his own wears its look by its place on the page, and by its row in the game)
    const of = ({ id, size, distance, look, brightness, dir, light, pose }: Any, orbit: Any, i: number): string => JSON.stringify([id, size, distance, state.uses[id] ?? look, brightness, dir, light, pose && [...pose], orbit.spinTurn[i]]);
    return h.orbit ? h.rows.filter((r: Any, i: number) => of(r, h.orbit, i) !== of(z.made.rows[i], z.orbit, i)).map((r: Any) => r.id) : ['no orbit'];
  };
  ok(h.rows.length === 5 && h.rows.some((r: Any) => r.id === 'space_naboo:rock') && same().length === 0 && h.orbit.bright === 0.7 && h.orbit.dark === 0.35 && h.orbit.moons === false && h.gone.size === 4 && JSON.stringify([...h.orbit.sun]) === JSON.stringify([...page.zoneNow(zone).orbit.sun]) && JSON.stringify([...h.orbit.share]) === JSON.stringify([...page.zoneNow(zone).orbit.share]), 'every number goes from its slider through the save and the game\'s reader to the body that hangs, and the page draws what the game does to the last bit');
  state.realT = NOW + 5 * 3600000;
  orbitStep(h.orbit, { count: countAt(h.orbit.motion, state.realT) });
  const then = page.zoneSun(zone);
  ok(same().length === 0 && apart(at(h.orbit.sun, 0), (({ x, y, z }) => [x, y, z])(skyDirection(then.yaw, then.pitch))) < 1e-9, 'five hours on by the hour bar, the page\'s bodies and its sun are where the game\'s are then');
  ok([others(), kept()].join() === was && JSON.stringify(Object.keys(ways)) === '["space_naboo"]', 'and no system, no ground, no place and no other zone was changed by any of it');
  // one way and another and back
  const orbit = JSON.stringify(ways[zone]);
  change(() => changeZone(ways, zone, (r: Any) => { r.way = 'system'; }));
  change(() => setOwn(ways, zone, 'rori', 'tilt', 20));
  const second = page.zoneNow(zone);
  ok(second.orbit === null && ids().slice(0, 4).join() === swg.slice(0, 4).join() && ways[zone].orbit.bodies.rori.tilt === 9 && ways[zone].system.bodies.rori.tilt === 20 && page.hungAs(zone, 'system:naboo:rori') === 'space_naboo:planet_naboo_moon#2', 'the second way has numbers of its own, and a pick goes back to SWG\'s body');
  change(() => changeZone(ways, zone, (r: Any) => { r.way = 'orbit'; delete r.system; }));
  ok(JSON.stringify(ways[zone]) === orbit, 'and back in true orbit nothing of it is lost');
  change(() => tieAll(ways, zone));
  assert.deepEqual(ways[zone].orbit.bodies, { ohma: { shown: false } });
  change(() => setOrbit(ways, zone, { height: null, east: 0, north: null, lean: 0, facing: null, bright: ORBIT_START.bright, dark: ORBIT_START.dark, moons: null }));
  change(() => page.showIn(zone, 'system:naboo:ohma', true));
  ok(JSON.stringify(ways[zone]) === '{"way":"orbit"}' && page.zoneNow(zone).orbit.height === trueHeight(motionOf('naboo').dayDays * 24), 'each number put back to its start leaves no word of it');
  // the sun is behind a body by the same word as another body is: over a day, behind the world just when its light is gone
  {
    const lok = 'space_lok';
    change(() => setEveryWay(ways, [lok], 'orbit'));
    change(() => setOrbit(ways, lok, { height: 0.3, moons: false }));
    const from = state.realT;
    let hid = 0;
    let wrong = 0;
    for (let k = 0; k < 240; k++) {
      state.realT = from + k * 60000;
      const z = page.zoneNow(lok);
      const by = coveredBy(page.sunIn(lok), page.hungIn(lok));
      const left = z.orbit.share[1];
      if (by === 'Lok') hid++;
      if ((by === 'Lok' && left > 0.02) || (left < 1e-6 && !by)) wrong++;
    }
    ok(hid > 40 && wrong === 0, `the sun's own row says what it is behind: Lok, in ${hid} minutes of its 240, and never while its light still comes`);
    state.realT = from;
    change(() => { delete ways[lok]; });
  }
  // SWG's own brought back; his own under the name of one of the system's; a body put away of his own
  const dan = 'space_dantooine';
  change(() => setEveryWay(ways, [dan], 'orbit'));
  const alone = `${dan}:planet_corl_moon_01`;
  const row = (): Any => page.zoneRowsOf(dan).find((r: Any) => r.id === alone);
  ok(page.zoneNow(dan).left.size === 1 && row().section === 'off' && row().why === 'swgAway' && !ids(dan).includes(alone), 'SWG\'s moon that no system names does not hang, and is in the list out of the sky');
  change(() => page.showIn(dan, alone, true));
  const back = await game(dan);
  ok(row().section === 'swg' && ids(dan).includes(alone) && !back.gone.has(alone) && back.gone.size === 3 && JSON.stringify(ways[dan].orbit) === JSON.stringify({ bring: [alone] }), 'ticked, it hangs again, here and in the game');
  change(() => page.showIn(dan, alone, false));
  ok(row().section === 'off' && ways[dan].orbit === undefined, 'and put away again no word of it is left');
  // the switch in the other ways
  change(() => setEveryWay(ways, [dan, zone], 'swg'));
  ok(Object.keys(ways).length === 0 && ids().join() === swg.join(), 'every zone as SWG has it again: no record of any');
  change(() => { state.swgAway = setSkyAway(null, dan, true); });
  ok(JSON.stringify(state.swgAway) === JSON.stringify(SWG_AWAY_START ? null : { skies: { [dan]: true } }) && row().section === 'off' && ids(dan).join() === `${dan}:planet_dantooine,${dan}:planet_naboo_moon#1,${dan}:planet_naboo_moon#2` && [...(await game(dan)).gone].join() === alone, 'the switch in one zone takes that moon and leaves the planet and the two the system names, here and in the game');
  applied.clear();
  state.sysRev++;
  ok(row().section === 'swg' && (await game(dan)) === null, 'where the system is not applied the switch takes nothing, here or in the game');
  for (const id of Object.keys(systems)) applied.add(id);
  change(() => { state.swgAway = setSkyAway(setAllAway(true), dan, false); });
  ok(JSON.stringify(state.swgAway) === JSON.stringify({ ...(SWG_AWAY_START ? {} : { all: true }), skies: { [dan]: false } }) && row().section === 'swg' && setSkyAway(state.swgAway, dan, true)?.skies === undefined && setAllAway(SWG_AWAY_START) === null, 'all at once, one zone kept by its own word');
  state.swgAway = null;
  ways[zone] = { way: 'orbit', orbit: { bodies: { rori: { look: 'sea' } } }, system: { bodies: { rori: { look: 'sea' }, ohma: { look: 'sand' } } } };
  forgetLook(ways, 'sea');
  ok(JSON.stringify(ways) === JSON.stringify({ [zone]: { way: 'orbit', system: { bodies: { ohma: { look: 'sand' } } } } }), 'a look deleted is worn by no body of a zone, in either way');
  // the file of choices: read and written, each change a step to undo, and nothing in a file that has no word of it
  const APP = readFileSync(new URL('../../../viewer/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok(/const swgAway = cleanSwgAway\(state\.swgAway\);\s*if \(swgAway\) out\.swgAway = swgAway;/.test(APP) && APP.includes('state.swgAway = cleanSwgAway(saved.swgAway);') && APP.includes('swgAway: JSON.stringify(state.swgAway)') && APP.includes('a.swgAway !== b.swgAway') && APP.includes("state.swgAway = cleanSwgAway(JSON.parse(to.swgAway || 'null'))"), 'the page writes the switch only where he threw it, reads it, and each throw is a step to undo');
  const plain = { looks: state.looks, uses: state.uses, starSystems: {}, places: {}, worlds: [] };
  ok(JSON.stringify(gameBodiesFile(plain, { at: 'now' })) === JSON.stringify(gameBodiesFile({ ...plain, zoneWays: { [zone]: { orbit: { height: 2 } } }, swgAway: { skies: {} } }, { at: 'now' })), 'and a zone left as SWG has it, whatever numbers he keeps for later, leaves the game\'s file the same to the byte');
  SKY_BODIES.file = null;
}

// ---------------------------------------------------------------- 11. the frame's price
{
  const z = zone('yavin4', { height: 1 });
  const from = countAt(z.motion, NOW);
  const day = { count: from };
  for (let k = 0; k < 4000; k++) {
    day.count = from + k * 1e-5;
    orbitStep(z.o, day);
  }
  const t0 = performance.now();
  for (let k = 0; k < 4000; k++) {
    day.count = from + k * 1e-5;
    orbitStep(z.o, day);
  }
  const each = (performance.now() - t0) / 4000;
  ok(each < 1, `a step takes ${(each * 1000).toFixed(0)} microseconds of the processor here (${z.o.n} bodies)`);
}
console.log(`\nzoneOrbit: ${checks} checks passed`);
