// How a space zone is filled besides SWG's own bodies (`src/sky/system/zoneWays.js`), under node, on the star systems' own drafts
// and made-up choices (never the owner's files):
//   1. which of SWG's bodies is which of the system's: every one of SWG's listed, no body of a system given to two of them, the
//      owner's own word first, a zone of his own paired by its bodies' names;
//   2. the world a zone hangs over is found by the pairing and never by the zone's name;
//   3. the one sum: every body of the system keeps its angle from the sun, its light and its pose as its ground sees them, to a
//      millionth, whatever the zone's sun, straight up and down included; and level orbits stay as level as the sun allows;
//   4. a number of its own moves that body alone and that number alone, held to its range; a tied one follows the system;
//   5. the belts turned as the bodies are;
//   6. what the game hangs (`lookWorld.ts`' `zoneHangOf`): nothing for a zone nobody changed but the station over Endor; the added
//      bodies, the system's, and its plans; a system that cannot be read never stops a zone;
//   7. every new number through Save to game's writer, the game's reader and the hung body; a look that cannot go; a hidden body;
//      a file with no word of it the same to the byte;
//   8. nothing of it changes a system, a ground's places or an added body;
//   9. the zone's sun sent to the game: the star's pictures and the light together, only what he moved, only where he ticked it;
//  10. the page's own code through a zone: the list, what the view is built of, every number moved, tied, put away, paired and as it
//      was again, the same numbers as the game hangs, and nothing else of the page changed by any of it;
//  11. the rows those numbers are moved on (`zonePage.js`): what each slider stands at and writes, its own way back, and the words.
//
// Run: node tools/swg/tests/zoneWays.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameBodiesFile } from '../../../viewer/gameBodies.mjs';
import { orbitRows, systemBodyRows, zoneBox } from '../../../viewer/zonePage.js';
import { addable, addedId, changeZone, clearSpot, forgetPlace, ownCount, setOwn, setPair, tieAll, untied, waysForWriter, zoneSums } from '../../../viewer/zoneChoices.js';
import { cleanBodiesFile, SKY_BODIES, spacePlaceOf, zoneSunMix, type BodiesFile } from '../../../src/sky/look/bodiesFile.ts';
import { spaceLookPlans, zoneHangOf, zoneLookPlans, type ZoneAsk } from '../../../src/sky/bodies/lookWorld.ts';
import { DRAFT_SYSTEMS, draftSystem } from '../../../src/sky/system/drafts.js';
import { compileSystem, DIALS, makeSkyState, realDays, skyAt } from '../../../src/sky/system/system.js';
import { modelPoseOf } from '../../../src/sky/system/bodyPose.ts';
import { BELT_STRIDE, beltKitOf, beltsInto } from '../../../src/sky/system/beltSky.ts';
import { cleanPlaceEdits, effective, heldLight, PLACE_FIELDS, skyDirection, unknownPlace, yawPitchOf } from '../../../src/sky/system/places.js';
import { makeLook } from '../../../src/sky/look/looks.js';
import { homeBodyOf } from '../../../src/space/landingChoice.ts';
import { SPACE_PAIRS, BELT_OWN, OWN_RANGE, SYSTEM_FROM, addedRow, cleanZoneWays, coveredBy, lightWay, pairsOf, planetOfWorld, plainColour, worldOver, worldsUnder, zoneBelts, zoneBodies, type ZonePlace } from '../../../src/sky/system/zoneWays.js';
import { spaceZoneIdOf } from '../../../src/data/planets.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type V = { x: number; y: number; z: number };
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DEG = Math.PI / 180;
const at = (a: ArrayLike<number>, j: number): V => ({ x: a[3 * j], y: a[3 * j + 1], z: a[3 * j + 2] });
const unit = (v: V): V => {
  const l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};
/** The angle between two ways, radians, exact near nought and near a half turn. */
const between = (a: V, b: V): number => {
  const u = unit(a);
  const v = unit(b);
  const c = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  return Math.atan2(Math.sqrt(c.x * c.x + c.y * c.y + c.z * c.z), u.x * v.x + u.y * v.y + u.z * v.z);
};
/** The same in degrees. */
const apart = (a: V, b: V): number => between(a, b) / DEG;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** SWG's own bodies of each zone, as its pack lists them (`<appearance>` with `#n` where one repeats). */
const SWG: Record<string, string[]> = {
  space_tatooine: ['planet_tatooine', 'planet_tatooine_moon', 'planet_tatooine_moon_02#1', 'planet_tatooine_moon_02#2'],
  space_naboo: ['planet_naboo', 'planet_naboo_moon#1', 'planet_naboo_moon#2', 'planet_naboo_moon#3'],
  space_corellia: ['planet_corellia', 'planet_corl_moon_01#1', 'planet_corl_moon_01#2', 'planet_corl_moon_01#3'],
  space_dantooine: ['planet_dantooine', 'planet_naboo_moon#1', 'planet_corl_moon_01', 'planet_naboo_moon#2'],
  space_dathomir: ['planet_dathomir', 'planet_tatooine_moon_02#1', 'planet_tatooine_moon_02#2', 'planet_tatooine_moon_02#3'],
  space_endor: ['planet_gas_endor', 'planet_endor', 'planet_naboo_moon#1', 'planet_tatooine_moon', 'planet_naboo_moon#2', 'planet_naboo_moon#3'],
  space_yavin4: ['planet_yavin', 'planet_yavin4', 'planet_naboo_moon#1', 'planet_tatooine_moon_03', 'planet_naboo_moon#2'],
  space_lok: ['planet_lok', 'planet_tatooine_moon', 'planet_tatooine_moon_02#1', 'planet_tatooine_moon_02#2'],
  space_kashyyyk: ['planet_kashyyyk', 'planet_tatooine_moon_02'],
};
const placesOf = (zone: string): ZonePlace[] => (SWG[zone] ?? []).map((n) => ({ id: `${zone}:${n}` }));
const drafts: [string, Any][] = (DRAFT_SYSTEMS as string[]).map((id) => [id, draftSystem(id) as Any]);
const NOW = Date.UTC(2026, 11, 28, 15, 0, 0);

/** A system seen from one of its worlds, as the page and the game both hold one. */
function seen(system: string, sys: Any, world: string, ms = NOW) {
  const M = compileSystem(sys, () => null, () => false, { world, placeExists: () => true }) as Any;
  const st = skyAt(M, realDays(ms), makeSkyState(M)) as Any;
  const mp = modelPoseOf(M, st, 1);
  return { system, M, st, poses: Float64Array.from(mp.poses), sizes: Float64Array.from(mp.sizes), spins: mp.kit.spinDeg };
}
/** A system's draft, every body of it drawn on its ground (a draft leaves some undrawn). */
const sysOf = (id: string): Any => {
  const s = copy(drafts.find(([k]) => k === id)![1]);
  for (const b of s.bodies) b.drawn = true;
  return s;
};

// ---------------------------------------------------------------- 1. which is which
{
  for (const zone of Object.keys(SWG)) {
    const under = worldsUnder(zone, drafts, spaceZoneIdOf);
    assert.ok(under.length, `${zone} hangs over a world of a system`);
    const { system, sys } = under[0];
    const p = pairsOf(system, sys as Any, placesOf(zone));
    assert.equal(p.size, SWG[zone].length, `${zone}: every body of SWG's is listed`);
    const bodies = [...p.values()].filter(Boolean);
    assert.equal(new Set(bodies).size, bodies.length, `${zone}: no body of the system stands twice`);
    for (const b of bodies) assert.ok((sys as Any).bodies.some((x: Any) => x.id === b), `${zone}: ${b} is a body of ${system}`);
  }
  ok(true, 'every zone of SWG\'s: each of its bodies listed, and no body of its system given to two of them');
  for (const p of Object.keys(SPACE_PAIRS)) {
    const zone = p.split(':')[0];
    if (SWG[zone]) assert.ok(SWG[zone].includes(p.split(':')[1]), `${p} is a body its zone has`);
  }
  ok(true, 'the table names only bodies the zones have');
  const endor = sysOf('endor');
  const p = pairsOf('endor', endor, placesOf('space_endor'));
  ok(p.get('space_endor:planet_naboo_moon#2') === 'kefbir' && p.get('space_endor:planet_tatooine_moon') === 'm2' && p.get('space_endor:planet_naboo_moon#1') === null && p.get('space_endor:planet_naboo_moon#3') === null, 'over Endor one moon of SWG\'s is Kef Bir, one the other of the nine, and two stay SWG\'s own');
  const own = pairsOf('endor', endor, placesOf('space_endor'), { 'space_endor:planet_naboo_moon#3': 'kefbir', 'space_endor:planet_gas_endor': '' });
  ok(own.get('space_endor:planet_naboo_moon#3') === 'kefbir' && own.get('space_endor:planet_naboo_moon#2') === null && own.get('space_endor:planet_gas_endor') === null, 'the owner\'s own word wins, and takes the body from the one the table gave it');
  const must = sysOf('mustafar');
  const his = pairsOf('mustafar', must, [{ id: 'space_x:a', own: true, name: 'Mustafar' }, { id: 'space_x:b', own: true, name: 'jestefad' }, { id: 'space_x:c', own: true, name: 'A thing of his' }]);
  ok(his.get('space_x:a') === 'mustafar' && his.get('space_x:b') === 'jestefad' && his.get('space_x:c') === null, 'a zone of his own is paired by its bodies\' names');
  const uta = pairsOf('utapau', sysOf('utapau'), [{ id: 'space_x:u', own: true, name: 'Utapau' }]);
  ok(uta.get('space_x:u') === 'utapau', 'never with the star that shares the name ("Utapau (the star)")');
}

// ---------------------------------------------------------------- 2. the world below
{
  const c = worldsUnder('space_corellia', drafts, spaceZoneIdOf);
  ok(c.length === 2 && c[0].world === 'corellia' && c[1].world === 'talus' && c[1].system === 'corell', 'Corellia\'s zone hangs over Corellia first and Talus second');
  ok(worldOver(c, 'talus')!.world === 'talus' && worldOver(c, 'nowhere')!.world === 'corellia' && worldOver([], 'x') === null, 'the owner\'s choice between them, else the zone\'s own');
  const k = worldsUnder('space_kashyyyk', drafts, spaceZoneIdOf);
  ok(k[0].world === 'kashyyyk_main' && k[0].planet === 'kashyyyk' && planetOfWorld('lok') === 'lok', 'Kashyyyk\'s sky and planet go by two names, and are one world');
  const u = worldsUnder('space_far', drafts, (planet) => (planet === 'tatooine' ? 'space_far' : null));
  ok(u.length === 1 && u[0].world === 'tatooine' && u[0].body === 'tatooine', 'the pairing says which world, never the zone\'s name; a copied sky is never the world below');
}

// ---------------------------------------------------------------- 3. the one sum
{
  const suns: V[] = [skyDirection(50, -50), skyDirection(-157.5, -30), skyDirection(12, 90), skyDirection(0, -90), skyDirection(90, 0)];
  let worst = 0;
  let lit = 0;
  let posed = 0;
  let n = 0;
  for (const [system, sys] of drafts) {
    for (const g of (sys as Any).grounds) {
      if (g.copy || !g.body) continue;
      for (const ms of [NOW, NOW + 86400000 * 40.37]) {
        const s = seen(system, sys, g.world, ms);
        const c = s.M.casterJ;
        for (const sun of suns) {
          const z = zoneBodies({ ...s, sun });
          for (const b of z.bodies) {
            if (!b.row) continue;
            const from = between(at(s.st.dir, b.j), at(s.st.dir, c));
            worst = Math.max(worst, Math.abs(between(b.row.dir, sun) - from));
            // its light from its own star, as its ground's drawing has it, against the way to the eye
            lit = Math.max(lit, Math.abs(between(b.row.light!, b.row.dir) - between(at(s.st.light, b.j), at(s.st.dir, b.j))));
            // its axis against the way to it, and the pose square and of one hand
            const P = b.row.pose!;
            const o = 9 * b.j;
            posed = Math.max(posed, Math.abs(between({ x: P[3], y: P[4], z: P[5] }, b.row.dir) - between({ x: s.poses[o + 3], y: s.poses[o + 4], z: s.poses[o + 5] }, at(s.st.dir, b.j))));
            const X = { x: P[4] * P[8] - P[5] * P[7], y: P[5] * P[6] - P[3] * P[8], z: P[3] * P[7] - P[4] * P[6] };
            posed = Math.max(posed, Math.abs(X.x - P[0]), Math.abs(X.y - P[1]), Math.abs(X.z - P[2]));
            n++;
          }
        }
      }
    }
  }
  ok(n > 400 && worst < 1e-6, `every body stands at its ground's angle from the sun (${n} looked at, ${worst.toExponential(1)} radians at worst)`);
  ok(lit < 1e-6 && posed < 1e-6, 'and is lit and leans as its ground sees it');
  // level: the pole of the world's year against straight up is as near as the sun's height lets it be
  const s = seen('karthakk', sysOf('karthakk'), 'lok');
  const sun = skyDirection(50, -50);
  const Q = zoneBodies({ ...s, sun }).turn;
  const y = 9 * s.M.yearOf[s.M.worldI] + 6;
  const B = s.st.basis ?? s.M.basis;
  const R = s.st.R;
  const g = [0, 1, 2].map((r) => R[3 * r] * B[y] + R[3 * r + 1] * B[y + 1] + R[3 * r + 2] * B[y + 2]);
  const up = Q[3] * g[0] + Q[4] * g[1] + Q[5] * g[2];
  const fromSun = between({ x: g[0], y: g[1], z: g[2] }, at(s.st.dir, s.M.casterJ));
  const best = Math.sin(50 * DEG) * -Math.cos(fromSun) + Math.cos(50 * DEG) * Math.sin(fromSun);
  ok(Math.abs(up - best) < 1e-6, 'the system hangs as level as the zone\'s sun allows');
}

// ---------------------------------------------------------------- 4. a number of its own
{
  const s = seen('karthakk', sysOf('karthakk'), 'lok');
  const sun = skyDirection(50, -50);
  const places = placesOf('space_lok');
  const plain = zoneBodies({ ...s, sun, places });
  const shown = plain.bodies.filter((b) => b.shown).map((b) => b.key);
  ok(shown.join() === 'maramere,nodkartha,spine', `over Lok the system adds ${shown.join(', ')}, its moons being SWG's own`);
  ok(plain.bodies.every((b) => !b.row || (b.row.distance >= SYSTEM_FROM && b.id === `system:karthakk:${b.key}`)), 'each by the list\'s own id, and all behind SWG\'s bodies');
  const m0 = plain.bodies.find((b) => b.key === 'maramere')!;
  const one = (own: Any) => zoneBodies({ ...s, sun, places, record: { way: 'system', system: { bodies: { maramere: own } } }, lookById: () => null });
  const others = (r: ReturnType<typeof one>) => JSON.stringify(r.bodies.filter((b) => b.key !== 'maramere').map((b) => [b.id, b.shown, b.row && { ...b.row, pose: [...b.row.pose!] }]));
  const row = (own: Any) => one(own).bodies.find((b) => b.key === 'maramere')!.row!;
  for (const own of [{ across: 20 }, { up: -15 }, { size: 3 }, { distance: 0.5 }, { tilt: 40 }, { turn: 30 }, { spin: 2 }, { brightness: 0.4 }, { shown: false }, { look: 'x' }, { hold: { yaw: 5, pitch: 6 } }, { light: { source: 'zone-sun' } }]) assert.equal(others(one(own)), others(plain), `${Object.keys(own)[0]} moves no other body`);
  ok(true, 'a number of one body moves no other');
  ok(Math.abs(row({ distance: 2 }).size - (2 * Math.atan(Math.tan((m0.row!.size * DEG) / 2) / 2)) / DEG) < 1e-9 && row({ size: 7 }).size === 7 && row({ size: 7, distance: 4 }).size === 7, 'twice the distance is half as wide while the size is tied; a size set by hand is that many degrees and stays');
  ok(row({ distance: 2 }).distance > m0.row!.distance && row({ size: 2 }).distance === m0.row!.distance, 'the distance orders it, the size does not');
  const later = seen('karthakk', sysOf('karthakk'), 'lok', NOW + 86400000 * 200);
  const l0 = zoneBodies({ ...later, sun, places }).bodies.find((b) => b.key === 'maramere')!;
  const l1 = zoneBodies({ ...later, sun, places, record: { way: 'system', system: { bodies: { maramere: { size: 7 } } } } }).bodies.find((b) => b.key === 'maramere')!;
  ok(l0.row!.size !== m0.row!.size && l1.row!.size === 7 && l1.tied!.size === l0.row!.size, 'at another moment too, where the system has it larger or smaller');
  const h = row({ hold: { yaw: 12, pitch: -7 }, across: 50 });
  const yp = yawPitchOf(h.dir);
  ok(Math.abs(yp.yaw - 12) < 1e-9 && Math.abs(yp.pitch + 7) < 1e-9, 'held still, it stays where it is held');
  ok(Math.abs(between(row({ up: 10 }).dir, m0.row!.dir) - 10 * DEG) < 1e-6, 'ten degrees up from where the system has it');
  // tied: the system moves, and what is tied moves with it; his own offset stays an offset
  const moved = sysOf('karthakk');
  const body = moved.bodies.find((b: Any) => b.id === 'maramere');
  body.start = (body.start ?? 0) + 70;
  const s2 = seen('karthakk', moved, 'lok');
  const rec: Any = { way: 'system', system: { bodies: { maramere: { up: 10 } } } };
  const a = zoneBodies({ ...s2, sun, places, record: rec }).bodies.find((b) => b.key === 'maramere')!;
  ok(between(a.row!.dir, m0.row!.dir) > 5 * DEG && Math.abs(between(a.row!.dir, skyDirection(a.tied!.yaw, a.tied!.pitch)) - 10 * DEG) < 1e-6, 'its place follows the system, ten degrees off it still');
  // the owner's lean and turn are in the pose: the axis leans by just that much about the line to the eye
  const p0 = m0.row!.pose!;
  const p1 = row({ turn: 90 }).pose!;
  const x0 = { x: p0[6], y: p0[7], z: p0[8] };
  const x1 = { x: p1[6], y: p1[7], z: p1[8] };
  ok(Math.abs(between(x0, x1) - Math.PI / 2) < 1e-6 && Math.abs(between({ x: p0[3], y: p0[4], z: p0[5] }, { x: p1[3], y: p1[4], z: p1[5] })) < 1e-6, 'a quarter turn turns it about its own axis and leaves the axis');
  const L = row({ light: { source: 'fixed', azimuth: 0, elevation: 90 } });
  ok(between(L.light!, { x: -L.dir.x, y: -L.dir.y, z: -L.dir.z }) < 1e-6 && row({ light: { source: 'zone-sun' } }).light === null && row({ light: { source: 'star' } }).light !== null, 'lit from the eye, from the zone\'s sun, or from its own star');
  const hangs = [{ id: 'far', name: 'Far', dir: skyDirection(10, 0), size: 90, distance: 9 }, { id: 'n', name: 'Near', dir: skyDirection(12, 0), size: 10, distance: 1 }];
  const at = (size: number) => coveredBy({ id: 'a', dir: skyDirection(10, 0), size, distance: 5 }, hangs);
  ok(at(2) === 'Near' && at(30) === '' && at(8) === '', 'the list says which body hides one whole, and nothing of a wide one a small one stands before');
  // ranges and rubbish
  const c = { dropped: 0 };
  const clean = cleanZoneWays({ space_lok: { way: 'system', world: 'lok', sunInGame: true, evil: 1, pairs: { 'space_lok:planet_lok': 'khons', 'space_naboo:x': 'y' }, hide: ['space_lok:a', 7], system: { bodies: { maramere: { size: 9999, across: 'x', tilt: -500, look: 'ph:karthakk-maramere', light: { source: 'rubbish' } }, '../up': { size: 2 }, nodkartha: {} } } }, notazone: { way: 'system' }, space_naboo: { way: 'swg' } }, c);
  ok(JSON.stringify(clean) === JSON.stringify({ space_lok: { way: 'system', world: 'lok', sunInGame: true, pairs: { 'space_lok:planet_lok': 'khons' }, system: { bodies: { maramere: { size: OWN_RANGE.size[1], tilt: OWN_RANGE.tilt[0], look: 'ph:karthakk-maramere' } } }, hide: ['space_lok:a'] } }) && c.dropped === 5, 'the cleaner holds every number to its range, drops the rest, and keeps no record of a zone nobody changed');
  ok(JSON.stringify(cleanZoneWays(copy(clean))) === JSON.stringify(clean), 'and what it made safe it leaves alone');
}

// ---------------------------------------------------------------- 5. the belts
{
  const s = seen('karthakk', sysOf('karthakk'), 'lok');
  const sun = skyDirection(50, -50);
  const z = zoneBodies({ ...s, sun, places: placesOf('space_lok') });
  const kit = beltKitOf(s.M);
  const ground = new Float64Array(BELT_STRIDE * kit.count);
  beltsInto(s.M, s.st, kit, ground);
  const b = zoneBelts(s.M, s.st, z.turn, z.bodies)!;
  const v = (a: Float64Array, o: number): V => ({ x: a[o], y: a[o + 1], z: a[o + 2] });
  ok(b.beltCount === 1 && Math.abs(between(v(b.belts, 0), v(b.belts, 3)) - between(v(ground, 0), v(ground, 3))) < 1e-9 && between(v(b.belts, 8), sun) < 1e-6 && b.belts[6] === ground[6] && b.belts[7] === ground[7], 'the Spine of Lok lies about the zone\'s sun as it lies about the ground\'s');
  const off = zoneBodies({ ...s, sun, places: placesOf('space_lok'), record: { way: 'system', system: { bodies: { spine: { shown: false } } } } });
  ok(zoneBelts(s.M, s.st, off.turn, off.bodies) === null, 'put away, there is none');
  const dim = zoneBodies({ ...s, sun, places: placesOf('space_lok'), record: { way: 'system', system: { bodies: { spine: { brightness: 0.5 } } } } });
  ok(zoneBelts(s.M, s.st, dim.turn, dim.bodies)!.beltKit.bright[0] === kit.bright[0] * 0.5 && beltKitOf(s.M).bright[0] === kit.bright[0], 'dimmed here, and the system\'s own as it was');
  const turnedUp = (bodies: Any) => zoneBodies({ ...s, sun, places: placesOf('space_lok'), record: cleanZoneWays({ space_lok: { way: 'system', system: { bodies } } }).space_lok });
  const up = turnedUp({ spine: { brightness: 9999 }, maramere: { brightness: 9999 } });
  const top = BELT_OWN[1];
  ok(top === DIALS.beltBrightness.max && zoneBelts(s.M, s.st, up.turn, up.bodies)!.beltKit.bright[0] === Math.min(kit.bright[0] * top, top) && beltKitOf(s.M).bright[0] === kit.bright[0], 'a belt can be turned up in the zone alone as far as the system\'s own page goes');
  ok(up.bodies.find((x) => x.key === 'maramere')!.row!.brightness === OWN_RANGE.brightness[1], 'and a planet no further than its slider');
}

// ---------------------------------------------------------------- 6. what the game hangs
const look = (name: string, more: Any = {}): Any => makeLook({ name, kind: 'sphere', generated: { version: 6, recipe: 'rocky', seed: 3, size: 256, dials: { a: '#804020', b: '#604020', amount: 0.5 } }, ...more });
const choices = (): Any => ({
  looks: { sand: look('Sand'), sea: look('Sea'), theirs: makeLook({ name: 'A picture of his', kind: 'sphere', layers: { surface: { on: true, tex: 'mine.png' } } }), 'model:death-star-2': makeLook({ name: 'Death Star II', kind: 'model', model: 'death-star-2' }), 'death-star-2': makeLook({ name: 'the drawn one', kind: 'dome' }) },
  uses: { 'space_lok:planet_lok': 'sand', 'space_endor:death_star_2': 'death-star-2' },
  twins: { 'death-star-2': 'model:death-star-2' },
  starSystems: Object.fromEntries(['karthakk', 'corell', 'endor'].map((id) => [id, { applied: true, system: sysOf(id) }])),
  places: { 'space_endor:death_star_2': { yaw: -66.9, pitch: 22.8, size: 2.1, distance: 1023 } },
  worlds: ['lok', 'corellia', 'endor'],
});
const asGame = (data: Any): BodiesFile => cleanBodiesFile(copy(gameBodiesFile(data, { at: 'now' }))).file!;
const ask: ZoneAsk = { ground: async () => null, places: async (zone) => placesOf(zone) };
const SUN = skyDirection(50, -50);
{
  SKY_BODIES.file = null;
  const none = await zoneHangOf('space_endor', SUN, NOW, ask);
  ok(none!.rows.length === 1 && none!.rows[0].look === 'model:death-star-2' && none!.rows[0].size === 2.1 && (await zoneHangOf('space_lok', SUN, NOW, ask)) === null, 'with no file at all the station hangs over Endor, and nothing anywhere else');
  SKY_BODIES.file = asGame(choices());
  let nulls = 0;
  for (const zone of Object.keys(SWG)) if ((await zoneHangOf(zone, SUN, NOW, ask)) === null) nulls++;
  const e = (await zoneHangOf('space_endor', SUN, NOW, ask))!;
  const p = yawPitchOf(e.rows[0].dir);
  ok(nulls === Object.keys(SWG).length - 1 && e.belts === null && e.rows.length === 1, 'every zone nobody changed hangs as it always has, but for the station over Endor');
  ok(e.rows[0].look === 'model:death-star-2' && Math.abs(p.yaw + 66.9) < 1e-9 && Math.abs(p.pitch - 22.8) < 1e-9 && e.rows[0].distance === 1023 && e.rows[0].light === null, 'the station is the model, at the owner\'s place, lit by the zone\'s sun, though his file named the drawn one');
  const d = choices();
  d.zoneWays = { space_endor: { hide: ['space_endor:death_star_2'] }, space_lok: { way: 'system', added: { 'space_lok:far_rock': { name: 'Far rock', yaw: 10, pitch: 5, size: 3, distance: 800, tilt: 12, turn: 34, spin: 1.5, brightness: 0.7, look: 'sea', light: { source: 'fixed', azimuth: 90, elevation: 10 } } } } };
  SKY_BODIES.file = asGame(d);
  ok(!(await zoneHangOf('space_endor', SUN, NOW, ask))?.rows.length, 'put away over Endor, the station is gone');
  const l = (await zoneHangOf('space_lok', SUN, NOW, ask))!;
  ok(l.rows.map((r) => r.id).join() === 'space_lok:far_rock,system:karthakk:maramere,system:karthakk:nodkartha' && l.belts!.beltCount === 1, 'over Lok: his added body, then Maramere and Nod Kartha, and the Spine');
  const r = l.rows[0];
  ok(r.tilt === 12 && r.turn === 34 && r.spin === 1.5 && r.brightness === 0.7 && r.size === 3 && r.pose === null && between(r.light!, heldLight(r.dir, 90, 10)) < 1e-9 && r.colour !== '#8f8a84', 'the added body with every number he gave it');
  const group = {} as Any;
  const mesh = { renderOrder: -4.5, position: { x: 0, y: 0, z: -3000 }, scale: { x: 1 } } as Any;
  const preset = look('A moon');
  const plans = zoneLookPlans(l.rows, l.rows.map((_x, index) => ({ mesh, radius: 5, index })), group, 60, () => preset);
  ok(plans.length === 3 && plans[0].id === 'sea' && plans[0].tilt === 12 && plans[0].turn === 34 && plans[0].brightness === 0.7 && plans[0].lightDir === r.light && plans[1].pose === l.rows[1].pose && plans[1].order === -4.5 && Math.abs(plans[0].halfRad - 1.5 * DEG) < 1e-12, 'each row its plan, whole');
  d.zoneWays.space_lok.added['space_lok:mine'] = { ...d.zoneWays.space_lok.added['space_lok:far_rock'], name: 'Maramere' };
  SKY_BODIES.file = asGame(d);
  ok((await zoneHangOf('space_lok', SUN, NOW, ask))!.rows.map((x) => x.id).join() === 'space_lok:far_rock,space_lok:mine,system:karthakk:nodkartha', 'one he added under the name of a body of the system is that body, hung once');
  delete d.zoneWays.space_lok.added['space_lok:mine'];
  SKY_BODIES.file = asGame(d);
  const bad: ZoneAsk = { ground: async () => { throw new Error('no answer'); }, places: async (zone) => placesOf(zone) };
  const warn = console.warn;
  console.warn = () => {};
  const still = await zoneHangOf('space_lok', SUN, NOW, bad);
  console.warn = warn;
  ok(still!.rows.length === 1, 'a system that cannot be read never stops a zone: his own bodies hang');
  // the world a body is, which a landing is chosen by and a station is lit from below by
  d.zoneWays = { space_corellia: { added: { 'space_corellia:talus': { name: 'Talus', yaw: 100, pitch: 5, size: 3, distance: 400, look: 'sea' }, 'space_corellia:rock': { name: 'Rock', yaw: 10, pitch: 5, size: 3, distance: 400, look: 'sea' } } } };
  SKY_BODIES.file = asGame(d);
  const cor = (await zoneHangOf('space_corellia', SUN, NOW, ask))!;
  ok(cor.rows.map((x) => x.world).join() === 'talus,' && addedRow('space_x:a', { name: 'Talus', yaw: 0, pitch: 0, size: 1, distance: 1 }).world === '', 'one he added under the name of a world the zone is the space of is that world, so a landing can go there');
  const hung = [{ name: 'planet_gas_endor' }, { name: 'planet_talus' }, { name: 'planet_endor' }, { name: 'mustafar' }];
  ok(homeBodyOf(hung, ['endor', 'talus'])!.name === 'planet_endor' && homeBodyOf(hung, ['corellia', 'talus'])!.name === 'planet_talus' && homeBodyOf(hung, ['', 'mustafar'])!.name === 'mustafar' && homeBodyOf(hung, ['lok']) === null, 'the world a zone hangs over is its own of SWG\'s first, else the first of the worlds paired with it that has a body here, his own zones\' too');
}

// ---------------------------------------------------------------- 7. through the writer and the reader
{
  // (SWG's own placements shown: where they are put away the world and the pairs of a zone go too, which say what is SWG's alone)
  const shown = (): Any => ({ ...choices(), swgAway: { all: false } });
  const before = JSON.stringify(gameBodiesFile(shown(), { at: 'now' }));
  const d0 = shown();
  d0.zoneWays = {};
  const same = JSON.stringify(gameBodiesFile(d0, { at: 'now' }));
  d0.zoneWays = { space_lok: { world: 'lok', system: { bodies: { maramere: { size: 2 } } } }, space_naboo: {} };
  ok(same === before && JSON.stringify(gameBodiesFile(d0, { at: 'now' })) === before && !before.includes('zoneWays'), 'no zone changed, or a zone hung as SWG has it: the game\'s file the same to the byte');
  const d = choices();
  const own = { across: 11, up: -12, size: 1.3, distance: 0.7, tilt: 14, turn: 15, spin: 1.6, brightness: 1.7, shown: true, look: 'sea', light: { source: 'fixed', azimuth: 18, elevation: 19 } };
  d.zoneWays = {
    space_lok: {
      way: 'system', world: 'lok', sunInGame: true, sun: { yaw: 21 }, pairs: { 'space_lok:planet_tatooine_moon': '' },
      system: { bodies: { maramere: own, nodkartha: { hold: { yaw: 31, pitch: 32 }, look: 'theirs' }, khons: {} } },
      hide: ['space_lok:gone'],
      added: { 'space_lok:gone': { name: 'Gone', yaw: 1, pitch: 1, size: 1, distance: 1, look: 'sea' }, 'space_lok:private': { name: 'Private', yaw: 1, pitch: 1, size: 1, distance: 1, look: 'theirs' }, 'space_lok:here': { name: 'Here', yaw: 41, pitch: 42, size: 4.3, distance: 444, tilt: 45, turn: 46, spin: -4.7, brightness: 0.48, light: { source: 'zone-sun' }, look: 'sand' } },
    },
    space_corellia: { sun: { yaw: 5 } },
  };
  const f = asGame(d);
  const z = f.zoneWays.space_lok;
  ok(JSON.stringify(z.system!.bodies.maramere) === JSON.stringify(cleanZoneWays({ space_lok: { system: { bodies: { m: own } } } }).space_lok.system!.bodies.m) && z.system!.bodies.maramere.up === -12 && z.world === 'lok' && z.pairs!['space_lok:planet_tatooine_moon'] === '', 'every number of a system\'s body reaches the game');
  ok(z.system!.bodies.nodkartha.look === undefined && z.system!.bodies.nodkartha.hold!.pitch === 32 && z.system!.bodies.khons === undefined, 'a look that cannot go leaves the system\'s, and nothing of its own is no record');
  ok(Object.keys(z.added!).join() === 'space_lok:here' && z.added!['space_lok:here'].turn === 46 && z.added!['space_lok:here'].spin === -4.7 && z.hide === undefined, 'an added body whole; one put away or of a picture that cannot go left out');
  ok(z.sun!.yaw === 21 && z.sun!.pitch === undefined && (z as Any).sunInGame === undefined && f.zoneWays.space_corellia === undefined, 'the zone\'s sun only where he ticked it, and only what he moved');
  ok(f.looks.sea !== undefined && f.looks['model:death-star-2'].kind === 'model' && f.looks['model:death-star-2'].model === 'death-star-2' && f.uses['space_endor:death_star_2'] === 'model:death-star-2', 'their looks go with them, the station as the model');
  ok(cleanBodiesFile({ version: 1, looks: { 'model:other': { name: 'x', kind: 'model', model: '../../etc' } } }).file!.looks['model:other'] === undefined, 'a model that is not one of ours is refused');
  SKY_BODIES.file = f;
  const h = (await zoneHangOf('space_lok', SUN, NOW, ask))!;
  const m = h.rows.find((r) => r.id === 'system:karthakk:maramere')!;
  ok(m.look === 'sea' && m.place === '' && m.spin === 1.6 && m.brightness === 1.7 && between(m.light!, heldLight(m.dir, 18, 19)) < 1e-9 && h.rows.some((r) => r.id === 'system:karthakk:khons'), 'and the hung body has them; the moon he unpaired hangs as the system\'s own');
  // SWG's own bodies: their lean, turn, spin, brightness and light, and a ground's places without them
  const g = choices();
  g.places = { 'space_lok:planet_lok': { yaw: 3, tilt: 27, turn: 28, spin: 2.9, brightness: 0.3, light: { source: 'fixed', azimuth: 33, elevation: 34 } }, 'lok:moon': { size: 5, tilt: 9, turn: 9, spin: 1, brightness: 2, light: { source: 'fixed' } } };
  SKY_BODIES.file = asGame(g);
  const sp = spacePlaceOf('space_lok:planet_lok')!;
  ok(sp.tilt === 27 && sp.turn === 28 && sp.spin === 2.9 && sp.brightness === 0.3 && sp.light!.azimuth === 33 && JSON.stringify(SKY_BODIES.file.places['lok:moon']) === '{"size":5}', 'SWG\'s own bodies carry theirs too, and a ground\'s place only its size');
  const mesh = { renderOrder: -4, position: { x: 0, y: 0, z: -3000 }, scale: { x: 1 } } as Any;
  const pl = spaceLookPlans('space_lok', ['planet_lok.pln'], [{ mesh, radius: 100, index: 0 }], {} as Any, 60);
  ok(pl[0].tilt === 27 && pl[0].turn === 28 && pl[0].spin === 2.9 && pl[0].brightness === 0.3 && between(pl[0].lightDir!, lightWay(sp.light!, { x: 0, y: 0, z: -1 }, null)!) < 1e-9, 'and hang with them');
  g.places = {};
  SKY_BODIES.file = asGame(g);
  const plain = spaceLookPlans('space_lok', ['planet_lok.pln'], [{ mesh, radius: 100, index: 0 }], {} as Any, 60)[0];
  ok(!('tilt' in plain) && !('lightDir' in plain) && !('brightness' in plain), 'one nobody touched has the plan it always had');
  // the page's own list of a place's fields has them all
  const place = unknownPlace('space_lok:x') as Any;
  const eff = effective(place, cleanPlaceEdits({ 'space_lok:x': { tilt: 1, turn: 2, spin: 3, brightness: 4, light: { source: 'fixed', azimuth: 5, elevation: 6 } } })) as Any;
  ok((PLACE_FIELDS as string[]).includes('turn') && eff.turn === 2 && eff.tilt === 1 && eff.light.elevation === 6, 'the page keeps which face it shows beside its lean');
}

// ---------------------------------------------------------------- 8. nothing else changes
{
  const d = choices();
  d.places['lok:moon'] = { size: 7 };
  const was = JSON.stringify([d.starSystems, d.places, d.uses]);
  const plain = asGame(d);
  for (const own of [{ across: 1 }, { up: 1 }, { size: 2 }, { distance: 2 }, { tilt: 1 }, { turn: 1 }, { spin: 1 }, { brightness: 2 }, { shown: false }, { look: 'sea' }, { hold: { yaw: 1, pitch: 1 } }, { light: { source: 'zone-sun' } }]) {
    d.zoneWays = { space_lok: { way: 'system', system: { bodies: { maramere: own, spine: own } } } };
    const f = asGame(d);
    SKY_BODIES.file = f;
    const systems = JSON.stringify(f.systems);
    await zoneHangOf('space_lok', SUN, NOW, ask);
    assert.equal(JSON.stringify(f.systems), systems);
    assert.equal(JSON.stringify([f.systems, f.places, f.uses]), JSON.stringify([plain.systems, plain.places, plain.uses]));
  }
  ok(JSON.stringify([d.starSystems, d.places, d.uses]) === was, 'every number of a zone moved: the systems, the places and what they wear as they were, in the page\'s choices and in the game\'s file');
}

// ---------------------------------------------------------------- 9. the zone's sun
{
  const star = (yaw: number, pitch: number, size: number, shader: string) => ({ shader, size, yaw, pitch, roll: 0, image: { file: 'x.png' } });
  const sky = { space: { lights: [{ shadows: true, diffuse: [1.15, 0.9, 0.75], specular: [2, 2, 2], yaw: -50, pitch: -50, roll: 0 }, { shadows: false, diffuse: [0.1, 0.1, 0.5], specular: [0, 0, 0], yaw: 70, pitch: 50, roll: 0 }], celestials: [star(-21, 0, 0.5, 'shader/starglow.sht'), star(-70, -35, 1, 'shader/starglow_radial.sht'), star(-70, -35, 1.5, 'shader/cels_star_back.sht')] } } as Any;
  const was = JSON.stringify(sky);
  const mix = zoneSunMix('space_lok', { yaw: 120 })!;
  const out = mix(sky) as Any;
  ok(out.space.lights[0].yaw === 120 && out.space.lights[0].pitch === -35 && out.space.celestials[1].yaw === 120 && out.space.celestials[2].yaw === 120 && out.space.celestials[2].pitch === -35 && out.space.celestials[0].yaw === -21, 'the star the zone is lit by moves, its pictures and its light together, and no other star');
  ok(JSON.stringify(out.space.lights[0].diffuse) === JSON.stringify(sky.space.lights[0].diffuse) && JSON.stringify(out.space.lights[1]) === JSON.stringify(sky.space.lights[1]) && JSON.stringify(sky) === was, 'its colour and the fill are SWG\'s where he moved neither, and the file read is not written into');
  const bright = zoneSunMix('space_lok', { brightness: 2, colour: '#ff8040' })!(sky) as Any;
  ok(bright.space.lights[0].yaw === -70 && bright.space.lights[0].diffuse[0] > 1.3 && bright.space.lights[0].diffuse[0] > bright.space.lights[0].diffuse[2], 'a colour and a brightness of his');
  SKY_BODIES.file = asGame(choices());
  ok(zoneSunMix('space_lok') === null, 'and with no word of his, none of it runs');
  SKY_BODIES.file = null;
}

// ---------------------------------------------------------------- 10. the page's own way through a zone
{
  const APP = readFileSync(new URL('../../../viewer/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const between = (a: string, b: string): string => {
    const i = APP.indexOf(`\n${a}`);
    const j = APP.indexOf(`\n${b}`, i);
    assert.ok(i > 0 && j > i, `the page has ${a}`);
    return APP.slice(i, j);
  };
  const systems: Record<string, Any> = Object.fromEntries(['karthakk', 'corell', 'endor'].map((id) => [id, sysOf(id)]));
  const zones: Record<string, Any[]> = {};
  const start = (id: string, k: number): Any => ({ id, zone: id.split(':')[0], space: true, kind: 'body', shortLabel: id.split(':')[1], fields: PLACE_FIELDS, swg: { size: 10 + k, yaw: 30 * k, pitch: 5, distance: 600 + k, tilt: 0, turn: 0, spin: 0, light: { source: 'zone-sun', azimuth: 150, elevation: 25 }, brightness: 1 } });
  for (const zone of Object.keys(SWG)) zones[zone] = SWG[zone].map((n, k) => start(`${zone}:${n}`, k));
  const his = { ...start('space_lok:rock', 2), invented: true, added: true, what: 'Rock' };
  const state: Any = {
    places: [...Object.values(zones).flat(), his], looks: { sand: {}, sea: {}, preset: {} }, uses: { 'space_lok:planet_lok': 'sand' }, placeEdits: {}, zoneEdits: {}, zoneWays: {}, starSystems: {}, sysRev: 0, zoneT: realDays(NOW),
    skies: new Map(Object.keys(SWG).map((z) => [z, { title: z }])), added: { zones: {}, places: [{ id: 'space_lok:rock', what: 'Rock' }] },
  };
  const suns: Any = { yaw: 50, pitch: -50, colour: '#ffffff', brightness: 1 };
  const page = zoneSums({
    state, systemList: () => Object.keys(systems), starOf: (id: string) => systems[id], sunSet: () => suns, spaceOfWorld: spaceZoneIdOf, worldsOf: () => [], motionOf: () => null, starApplied: () => true,
    starModel: (system: string, world: string) => ({ model: compileSystem(systems[system], () => null, () => false, { world, placeExists: () => true }) }),
    gameLookOf: (place: string | null, l: string | null) => (place && state.uses[place]) || l || null, wornLookId: (id: string) => (state.looks[id] ? id : null), gamePresetLookId: () => 'preset', loreName: (id: string) => (id === 'space_naboo:planet_naboo_moon#1' ? 'Unnamed moon' : ''),
    placeLookId: (id: string) => state.uses[id] ?? null, wornLook: (p: Any) => p.lookId ?? state.uses[p.id] ?? null, settingsOf: (p: Any) => (p.systemBody ? p.swg : effective(p, state.placeEdits)), hangs: () => true,
  } as Any) as Any;
  const zone = 'space_lok';
  const ids = (z = zone): string => page.zonePlacesOf(z).map((p: Any) => p.id).join();
  const asSwg = zones[zone].map((p) => p.id).concat('space_lok:rock').join();
  ok(ids() === asSwg && page.zoneRowsOf(zone).map((r: Any) => r.section).join() === 'swg,swg,swg,swg,swg,added' && page.zoneNow(zone).belts === null, 'a zone nobody changed is built of SWG\'s bodies and his, and the list says whose each is, the sun first');
  const names = page.zoneRowsOf(zone).map((r: Any) => r.name);
  ok(names[1] === 'Lok' && new Set(names).size === names.length && page.zoneRowsOf('space_naboo').map((r: Any) => r.name).join() === 'The sun,Naboo,Unnamed moon 1,Unnamed moon 2,Unnamed moon 3', `SWG's bodies go by the names of the bodies they stand for (${names.join(', ')}), and where no system names them each still has words of its own`);
  const other = Object.keys(SWG).filter((z) => z !== zone).map((z) => page.itemsKeyOf(z)).join('/');
  const kept = JSON.stringify([systems, state.uses, state.placeEdits, state.zoneEdits, state.added, state.starSystems]);
  const change = (fn: () => void): void => { fn(); state.sysRev++; };
  const show = (id: string, on: boolean): void => change(() => page.showIn(zone, id, on));
  change(() => changeZone(state.zoneWays, zone, (r: Any) => { r.way = 'system'; }));
  ok(ids() === `${asSwg},system:karthakk:maramere,system:karthakk:nodkartha` && page.zoneRowsOf(zone).filter((r: Any) => r.section === 'system').map((r: Any) => r.name).join() === 'Maramere,Nod Kartha,The Spine of Lok', 'with the system\'s bodies: Maramere and Nod Kartha hang, the Spine is drawn by the night, all three are in the list');
  // the page hangs a body by the very numbers the game does
  const d = { ...choices(), uses: { ...state.uses }, zoneWays: state.zoneWays };
  SKY_BODIES.file = asGame(d);
  const game = (await zoneHangOf(zone, SUN, NOW, { ...ask, places: async (z) => placesOf(z) }))!;
  const same = game.rows.every((r) => { const p = page.zonePlaceNow(zone, r.id).zoneBody.row; return JSON.stringify([p.dir, p.size, p.distance, p.brightness, [...p.pose]]) === JSON.stringify([r.dir, r.size, r.distance, r.brightness, [...r.pose!]]); });
  ok(game.rows.length === 2 && same && JSON.stringify([...page.zoneNow(zone).belts.belts]) === JSON.stringify([...game.belts!.belts]), 'and the page hangs them by the very numbers the game does, the belt too');
  SKY_BODIES.file = null;
  const m = (): Any => page.zoneNow(zone).ids.get('system:karthakk:maramere');
  const was = copy([m().row.dir, m().row.size]);
  const spin = page.zoneNow(zone).belts.beltKit;
  const lok = page.zoneNow(zone);
  ok(page.zoneNow('space_endor') !== lok && page.zoneNow(zone) === lok, 'each zone is worked out once a change, whichever others the page asks for between');
  for (const [field, value] of [['across', 12], ['up', -4], ['size', 3], ['distance', 0.5], ['tilt', 9], ['turn', 8], ['spin', 1], ['brightness', 0.5], ['look', 'sea'], ['light', { source: 'zone-sun', azimuth: 150, elevation: 25 }], ['shown', false]] as [string, Any][]) {
    change(() => setOwn(state.zoneWays, zone, 'maramere', field, value));
    assert.deepEqual(state.zoneWays[zone].system.bodies.maramere[field], value);
  }
  ok(untied(m().own) === 10 && ownCount(state.zoneWays[zone]) === 10 && !ids().includes('maramere') && page.zoneNow(zone).belts.beltKit === spin, 'every number of it moved, ten of them its own; out of the zone, it is not built; and the belt\'s looks are not read again for it');
  ok(JSON.stringify([systems, state.uses, state.placeEdits, state.zoneEdits, state.added, state.starSystems]) === kept && Object.keys(SWG).filter((z) => z !== zone).map((z) => page.itemsKeyOf(z)).join('/') === other && Object.keys(state.zoneWays).join() === zone, 'no system, no place, no ground, no other zone changed by it');
  change(() => tieAll(state.zoneWays, zone));
  ok(ownCount(state.zoneWays[zone]) === 0 && m().own.shown === false && JSON.stringify([m().row.dir, m().row.size]) === JSON.stringify(was), 'all tied again, it stands where the system has it, and stays out of the zone as he chose');
  show('system:karthakk:maramere', true);
  ok(ids().includes('maramere') && state.zoneWays[zone].system === undefined, 'brought back, nothing is left of what was his');
  change(() => { setOwn(state.zoneWays, zone, 'maramere', 'across', 7); setOwn(state.zoneWays, zone, 'maramere', 'hold', { yaw: 5, pitch: 6 }); });
  ok(state.zoneWays[zone].system.bodies.maramere.across === undefined && Math.abs(page.zoneStands(page.zonePlaceNow(zone, 'system:karthakk:maramere')).dir.y - Math.sin(6 * DEG)) < 1e-9, 'held still, it is where it is held');
  change(() => setOwn(state.zoneWays, zone, 'maramere', 'hold', null));
  // which of the system's bodies one of SWG's is
  const z0 = page.zoneNow(zone);
  const who = { system: 'karthakk', sys: systems.karthakk, places: z0.places.map((p: Any) => (p.invented ? { id: p.id, own: true, name: p.what } : { id: p.id })) };
  const moon = 'space_lok:planet_tatooine_moon';
  const stood = z0.byPair.get(moon).key;
  change(() => setPair(state.zoneWays, zone, moon, '', who));
  ok(ids().includes(`system:karthakk:${stood}`) && page.zoneNameOf(zones[zone][1]) !== z0.byPair.get(moon).name, 'a moon of SWG\'s that stands for none: the system\'s own hangs beside it, and it goes by its own words');
  change(() => setPair(state.zoneWays, zone, 'space_lok:rock', 'maramere', who));
  ok(!ids().includes('maramere') && page.zoneNameOf(his) === 'Rock' && page.zonePlaceNow(zone, 'system:karthakk:maramere') === null, 'one of his that stands for Maramere: Maramere hangs once');
  change(() => { setPair(state.zoneWays, zone, moon, stood, who); setPair(state.zoneWays, zone, 'space_lok:rock', '', who); });
  ok(JSON.stringify(state.zoneWays) === JSON.stringify({ [zone]: { way: 'system' } }), 'and as they were, no word of it is kept');
  show('space_lok:rock', false);
  ok(!ids().includes('rock') && page.zoneRowsOf(zone).find((r: Any) => r.id === 'space_lok:rock').section === 'off', 'his own body put away stands in the list, out of the sky');
  change(() => forgetPlace(state.zoneWays, zone, 'space_lok:rock'));
  ok(JSON.stringify(state.zoneWays) === JSON.stringify({ [zone]: { way: 'system' } }), 'taken away for good, nothing of it is left');
  const mark = page.beltMark(page.zonePlaceNow(zone, 'system:karthakk:spine'), {});
  ok(mark.belt && Math.abs(mark.dir.x * mark.normal.x + mark.dir.y * mark.normal.y + mark.dir.z * mark.normal.z) < 1e-9, 'the picked belt\'s line lies along it in the zone\'s own sky');
  change(() => changeZone(state.zoneWays, zone, (r: Any) => { r.way = 'swg'; }));
  ok(Object.keys(state.zoneWays).length === 0 && ids() === asSwg, 'back as SWG has it: the zone as it was, and no record of it');
  // what there is to add
  const g = addable({ systems: Object.entries(systems).map(([id, s]) => [id, s.name, s]), own: { id: 'karthakk', bodies: z0.at.bodies, pairs: z0.at.pairs, hung: true }, looks: [['Models', [['model:death-star-2', 'Death Star II']]], ['Empty', []]] }) as Any[];
  ok(g[0].own && g[0].bodies.find((b: Any) => b.name === 'Maramere').here && g[0].bodies.find((b: Any) => b.name === 'Lok').here && g[g.length - 1].bodies[0].value === 'look:model:death-star-2' && g.slice(1, -1).every((x) => !x.own) && !JSON.stringify(g).includes('Spine') && g.length === 4, 'its own system is offered first, with what hangs already told apart, then the other systems, then the looks');
  const there = [{ yaw: 30, pitch: 10, size: 8 }, { yaw: 39, pitch: 10, size: 6 }];
  const spot = clearSpot(28, 10, 8, there);
  const ways = there.map((o) => apart(skyDirection(spot, 10), skyDirection(o.yaw, o.pitch)));
  ok(clearSpot(28, 10, 8, []) === 28 && spot > 39 && ways[0] > 8 && ways[1] > 7 && ways[1] < 9, 'one added where the view looks hangs there, or just to the right of those added before it');
  ok(addedId(zone, 'Death Star II!', (id: string) => id === 'space_lok:death_star_ii') === 'space_lok:death_star_ii#2', 'an added body\'s id is of its name, and free');
  // what Save to game is handed of it
  const sent = waysForWriter({ ways: { space_lok: { sunInGame: true } }, places: [{ ...his, zone, unplaced: false }, { ...his, id: 'space_his:a', zone: 'space_his' }], edits: { 'space_lok:rock': { turn: 12, brightness: 0.5 } }, uses: { 'space_lok:rock': 'sea' }, suns: { space_lok: { sun: { yaw: 3 } } }, ownZones: { space_his: {} }, nameOf: (p: Any) => p.what }) as Any;
  ok(JSON.stringify(sent) === JSON.stringify({ space_lok: { sunInGame: true, added: { 'space_lok:rock': { name: 'Rock', yaw: 60, pitch: 5, size: 12, distance: 602, turn: 12, brightness: 0.5, look: 'sea' } }, sun: { yaw: 3 } } }), 'Save to game is handed what he added to SWG\'s zones whole; a zone of his own goes the way it always has');
  // and the file of choices: written only where a zone was changed, read back the same
  const save = between('async function save(', '}\n');
  ok(/const zoneWays = cleanZoneWays\(state\.zoneWays\);\s*if \(Object\.keys\(zoneWays\)\.length\) out\.zoneWays = zoneWays;/.test(save) && /state\.zoneWays = cleanZoneWays\(saved\.zoneWays\);/.test(APP) && (APP.match(/zoneWays: JSON\.stringify\(state\.zoneWays\)/g) ?? []).length === 1 && APP.includes('a.zoneWays !== b.zoneWays') && APP.includes("if (from.zoneWays !== to.zoneWays) state.zoneWays = cleanZoneWays(JSON.parse(to.zoneWays || '{}'));"), 'the page writes it only where a zone was changed, reads it, and each change is a step to undo');
}

// ---------------------------------------------------------------- 11. the pages a zone's numbers are moved on
{
  /** The little of a page the zone's rows are built of: a node with its children, its value, and what it does when it is moved. */
  type Node = { tag: string; props: Any; kids: Any[]; value: Any; checked: boolean; disabled: boolean; className: string; textContent: string; title: string; options: Node[]; on: Record<string, () => void>; [k: string]: Any };
  const el = (tag: string, props: Any = {}, ...kids: Any[]): Node => {
    const n: Node = { tag, props, kids: [], value: props.value ?? '', checked: false, disabled: !!props.disabled, className: props.class ?? '', textContent: props.text ?? '', title: props.title ?? '', options: [], on: {} };
    n.append = (...more: Any[]) => { for (const k of more.flat()) if (k) { n.kids.push(k); if (k.tag === 'option') n.options.push(k); } };
    n.addEventListener = (what: string, fn: () => void) => { n.on[what] = fn; };
    n.setAttribute = () => {};
    n.classList = { toggle: () => {} };
    n.append(...kids);
    return n;
  };
  const btn = (text: string, title: string, fn: () => void): Node => { const b = el('button', { text, title }); b.addEventListener('click', fn); return b; };
  const all = (n: Any): Node[] => (n?.kids ? [n, ...n.kids.flatMap(all)] : []);
  const words = (list: Any[]): string => list.flatMap(all).map((n) => n.textContent).concat(list.flatMap(all).flatMap((n) => n.kids.filter((k: Any) => typeof k === 'string'))).join('|');
  const s = seen('karthakk', sysOf('karthakk'), 'lok');
  const ways: Any = { space_lok: { way: 'system' } };
  let gameDrawn = false;
  const bodyOf = (key: string): Any => zoneBodies({ ...s, sun: SUN, places: placesOf('space_lok'), record: ways.space_lok, lookById: () => null }).bodies.find((b) => b.key === key);
  const rows = (key: string, saved: Any = {}): Node[] => systemBodyRows({
    el, btn, resetButton: (rv: Any, _now: Any, fn: (v: Any) => void) => { const b = btn('back', `Reset to ${rv.value} (${rv.from})`, () => fn(rv.value)); return b; },
    system: 'Karthakk', saved, body: () => bodyOf(key), set: (field: string, value: Any) => setOwn(ways, 'space_lok', key, field, value), again: () => {},
    lookSelect: () => { const sel = el('select'); sel.append(el('option')); return sel; }, lookName: (id: string) => id, tiedLook: 'sea', lookButtons: () => el('div'), inSystem: () => {},
    wayOf: (dir: V) => { const w = yawPitchOf(dir); return { yaw: Math.round(w.yaw * 10) / 10, pitch: Math.round(w.pitch * 10) / 10 }; }, gameDrawn, showAsGame: () => { gameDrawn = true; },
  } as Any) as Any;
  const rowOf = (list: Node[], label: string): Any => {
    const r = list.find((n) => n.kids[0]?.textContent === label)!;
    assert.ok(r, `the page has ${label}`);
    return { input: r.kids[1], out: r.kids[2], tie: r.kids[3], back: r.kids[4], move: (v: number) => { r.kids[1].value = v; r.kids[1].on.input(); } };
  };
  const own = (): Any => ways.space_lok.system?.bodies.maramere ?? {};
  let page = rows('maramere');
  const size = rowOf(page, 'Size');
  const far = rowOf(page, 'Distance');
  const tied = bodyOf('maramere').tied.size;
  ok(Math.abs(10 ** size.input.value - tied) < 1e-6 && size.out.textContent === `${tied.toFixed(tied >= 10 ? 1 : 2)}°`, 'the size\'s slider stands where the system has it');
  far.move(Math.log10(2));
  ok(own().size === undefined && Math.abs(10 ** size.input.value - bodyOf('maramere').tied.size) < 1e-6 && 10 ** size.input.value < tied, 'twice as far, it follows to half');
  size.move(Math.log10(12));
  far.move(Math.log10(5));
  ok(Math.abs(own().size - 12) < 1e-9 && size.out.textContent === '12.0°' && Math.abs(10 ** size.input.value - 12) < 1e-6, 'set by hand it is twelve degrees, and stays there as the distance moves');
  size.move(0);
  far.move(0.001);
  ok(own().size === 1 && own().distance === undefined, 'one degree is a size like any other; one time the distance is the system\'s own');
  // the numbers of a held place and of a light held against it, each with its own way back
  setOwn(ways, 'space_lok', 'maramere', 'hold', { yaw: 5, pitch: 6 });
  setOwn(ways, 'space_lok', 'maramere', 'light', { source: 'fixed', azimuth: 1, elevation: 2 });
  page = rows('maramere', { hold: { yaw: 5, pitch: 40 } });
  const at0 = bodyOf('maramere').tied;
  rowOf(page, 'Direction: pitch').back.on.click();
  rowOf(page, 'Light: round it').back.on.click();
  ok(own().hold.pitch === 40 && own().hold.yaw === 5 && own().light.azimuth === 150 && own().light.elevation === 2 && own().light.source === 'fixed', 'the pitch it is held at goes back as saved and its yaw stays; a light\'s round goes back to its start and its height stays');
  page = rows('maramere');
  rowOf(page, 'Direction: yaw').back.on.click();
  rowOf(page, 'Light: toward you').back.on.click();
  ok(own().hold.yaw === Math.round(at0.yaw * 10) / 10 && own().hold.pitch === 40 && own().light.elevation === 25, 'with nothing saved, a held place goes back to where the system has it');
  // a belt, which the plain view has no picture of
  const plain = rows('spine');
  ok(words(plain).includes('Only the game\'s drawing shows it. ') && rowOf(plain, 'Brightness').input.value === 0, 'a belt\'s page says that only the game\'s drawing shows it');
  plain.flatMap(all).find((n) => n.textContent === 'Show it as the game draws it')!.on.click();
  ok(gameDrawn && !words(rows('spine')).includes('Only the game\'s drawing'), 'and turns to it');
  // the box over them
  const box = (more: Any): string => words([zoneBox({ el, btn, zone: 'Lok', own: false, system: 'Karthakk', way: 'swg', adds: true, under: [['lok', 'Lok']], over: 'lok', moment: 'now', applied: true, untied: 2, sun: { swg: true, moved: false, sent: false }, ground: '', overName: 'Lok', swgOwn: null, away: [], where: null, every: null, spaceOf: null, setWay: () => {}, ...more } as Any)]);
  ok(!box({}).includes('Tie all to the system') && box({ way: 'system' }).includes('Tie all to the system'), 'the numbers of the system\'s bodies are tied again where those bodies hang');
  ok(box({}).includes('not moved') && !box({ sun: { swg: true, moved: true, sent: false } }).includes('not moved'), 'the sun\'s tick says why it cannot be ticked');
  ok(box({}).includes('As SWG has it') && !box({ own: true, sun: { swg: false } }).includes('SWG'), 'a zone of his own has none of SWG\'s words');
  const wordsAndHints = (list: Any[]): string => `${words(list)}|${list.flatMap(all).map((n) => n.title).join('|')}`;
  const hang = (his: boolean): string => wordsAndHints(orbitRows({
    el, btn, resetButton: () => el('button'), world: 'Mustafar', day: 6, lat: 20, lowest: 0.2, truly: 1.6, saved: {}, swg: { wide: 22, yaw: 53, pitch: -20 }, his, heightOf: () => 4, turnTo: () => ({ lean: 0, facing: 0 }),
    now: () => ({ o: {}, height: 1.6, wide: 45, km: 10370, at: { lat: 20, lon: 0 }, stands: { yaw: 0, pitch: -90 } }), set: () => {}, again: () => {}, toWorld: () => {},
  } as Any));
  ok(hang(false).includes('As wide as SWG\'s') && hang(false).includes('Put the planet where SWG has it') && !hang(true).includes('SWG') && hang(true).includes('As wide as you hung it') && hang(true).includes('Put the planet where you hung it'), 'nor have its rows in true orbit, whose planet he hung himself');
  ok(box({ adds: false }).includes('Every body of the Karthakk system hangs here already') && !box({ adds: false, way: 'system' }).includes('hangs round them') && !box({ way: 'system' }).includes('already'), 'and where the system adds nothing the box says so');
  ok(!box({ way: 'orbit' }).includes('Put away') && box({ way: 'orbit', away: ['Unnamed moon'] }).includes('SWG\'s Unnamed moon. A tick in the list at the left brings it back'), 'in true orbit the box names what of SWG\'s is put away, and nothing where nothing is');
}

ok(plainColour(look('x')) !== '#8f8a84' && /^#[0-9a-f]{6}$/.test(plainColour(look('x'))) && plainColour(null) === '#8f8a84', 'a look not ready is a ball of its own colour');

console.log(`\nzoneWays: ${checks} checks passed`);
