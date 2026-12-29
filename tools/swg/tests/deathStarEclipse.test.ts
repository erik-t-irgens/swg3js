// The Death Star in Endor's eclipses (the brief `A:\swg3js\port\DEATHSTAR-ECLIPSE.md`), each on the game's own code:
//   1. the held way carried into the system's space and back (`skyShade.ts`' `heldLight`, `heldSeen`), and its place at its
//      distance from the world's middle along the line from the eye;
//   2. the share of the star's light at that place against D's own for a body moved to the same point (`bodies`, `lightAt`),
//      and the world there at its true radius whatever `worldScale` says;
//   3. the giant's eclipse: the station's light falls with the ground's (the minutes it leads or lags at the start distance);
//   4. Endor's own shadow round the station's midnight: the minutes a game day it spends there at the start, 5,000 and 40,000 km;
//   5. the anchor: with a distance of nought, or no applied system, the model's light is the one before (its numbers read off a
//      `ModelBodies` of the commit before, out of git, to the bit), and with both the light from below falls with the daylight;
//   6. the redraw step: the station's picture drawn again through the giant's fade (redraws a minute), never every frame for long;
//   7. the held plan's distance (SWG's and an old file's the start, a file's kept and held), and the wiring, pinned as text.
//
// Run: node tools/swg/tests/deathStarEclipse.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { draftSystem } from '../../../src/sky/system/drafts.js';
import { MOTION_TUNE, SKY_MOTION, skyMotionFor, type SkyMotion } from '../../../src/sky/system/skyMotion.ts';
import { AU_KM, HELD_AT, SHADE_TUNE, tuneShade } from '../../../src/sky/system/skyShade.ts';
import { HELD_DISTANCE_KM, HELD_RANGE, fileHeldOf, swgHeldOf } from '../../../src/sky/bodies/heldBodies.ts';
import { MODEL_BODY_TUNE, MODEL_LIGHT_STEP, lightMoved } from '../../../src/sky/bodies/modelBodyMath.ts';
import { atBase } from './atBase.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { ModelBodies } = await import('../../../src/sky/bodies/modelBody.ts');
const { BodyCardState } = await import('../../../src/sky/bodies/skyBody.ts');
const { AIR } = await import('../../../src/sky/air/airApi.ts');

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const text = (rel: string): string => readFileSync(`${root}${rel}`, 'utf8').replace(/\r\n/g, '\n');
const lum = (a: ArrayLike<number>, at = 0): number => 0.2126 * a[at] + 0.7152 * a[at + 1] + 0.0722 * a[at + 2];

/** Stand-in sky: Endor's places (its sun, its two moons, its giant's picture), the sizes the shade's suite stands in with. */
const ENDOR_SKY = { sun: { size: 0.6 }, moon: { size: 0.8 }, supplementalMoon: { size: 0.3 }, celestials: [{ size: 1.2, image: { file: 'sky/cels_endor.png' } }] };
/** The held way at SWG's placement (yaw 140, pitch 30 in the sky's frame: x = cos p sin y, y = sin p, z = -cos p cos y). */
const YAW = (140 * Math.PI) / 180;
const PITCH = (30 * Math.PI) / 180;
const WAY = [Math.cos(PITCH) * Math.sin(YAW), Math.sin(PITCH), -Math.cos(PITCH) * Math.cos(YAW)];

const endor = skyMotionFor({ endor: draftSystem('endor') }, 'endor', 'endor', ENDOR_SKY)!;
const sh = endor.shade!;
const st = (endor as Any).state as { pos: Float64Array; R: Float64Array };
const worldI = (sh as Any).worldI as number;
const sunI = (sh as Any).sunI as number;
const giant = endor.items.findIndex((it) => it.kind === 'giant');
const kef = endor.items.findIndex((it) => it.name.startsWith('Kef Bir'));
const rec = { count: 200 };
const minutesADay = endor.lengthSeconds / 60;

/** The station's share at `count`, stood `km` from the middle along `way`: its registers written, then `heldLight`. */
function stationAt(m: SkyMotion, count: number, km: number, way = WAY): Float64Array {
  rec.count = count;
  m.at(rec);
  const io = m.shade!.held;
  io[0] = way[0];
  io[1] = way[1];
  io[2] = way[2];
  io[3] = km;
  m.shade!.heldLight(MOTION_TUNE);
  return io;
}

ok(!!sh && giant >= 0 && kef >= 0 && endor.lengthSeconds === 10800, `Endor's draft system has its motion, its shade, its giant and Kef Bir, and a day of ${endor.lengthSeconds / 3600} hours`);
ok(HELD_DISTANCE_KM === 17500 && Math.abs(Math.cbrt((0.85 * 9.80665 * 2.45e6 ** 2 * 64800 ** 2) / (4 * Math.PI ** 2)) / 1000 - 17460) < 10, "the start is Endor's synchronous height by the lore's numbers (2,450 km, 0.85 g, an 18-hour day: 17,460 km), 17,500");

// ---------------------------------------------------------------- 1. the way into the system's space and back
{
  let worstBack = 0;
  let worstSeen = 0;
  let worstKm = 0;
  const seen = new Float64Array(3);
  const ways = [WAY, [0, 1, 0], [0.6, 0.05, -0.8].map((v) => v / Math.sqrt(0.6 * 0.6 + 0.05 * 0.05 + 0.64)), [-0.3, -0.2, 0.932].map((v, _i, a) => v / Math.hypot(a[0], a[1], a[2]))];
  for (let i = 0; i < 48; i++) {
    for (const way of ways) {
      for (const km of [5000, 17500, 40000]) {
        const io = stationAt(endor, 200 + i / 48 + 0.0137 * i, km, way);
        const R = st.R;
        // back into the sky by the turn itself (R times the system's way)
        const bx = R[0] * io[7] + R[1] * io[8] + R[2] * io[9];
        const by = R[3] * io[7] + R[4] * io[8] + R[5] * io[9];
        const bz = R[6] * io[7] + R[7] * io[8] + R[8] * io[9];
        worstBack = Math.max(worstBack, Math.abs(bx - way[0]), Math.abs(by - way[1]), Math.abs(bz - way[2]));
        // (at 5,000 km, under the record's radius, it is held to the surface, where along a way over the horizon it stands at
        // the eye itself and has no way from it: the seen way is asked of the distances over the radius)
        sh.heldSeen(seen);
        if (km > sh.worldRadius * AU_KM) worstSeen = Math.max(worstSeen, Math.abs(seen[0] - way[0]), Math.abs(seen[1] - way[1]), Math.abs(seen[2] - way[2]));
        const w3 = 3 * worldI;
        const dx = io[4] - st.pos[w3];
        const dy = io[5] - st.pos[w3 + 1];
        const dz = io[6] - st.pos[w3 + 2];
        worstKm = Math.max(worstKm, Math.abs(Math.sqrt(dx * dx + dy * dy + dz * dz) * AU_KM - io[HELD_AT.usedKm]));
      }
    }
  }
  ok(worstBack < 1e-14, `the held way carried into the system's space by the turn's transpose and back by the turn: the same way (worst ${worstBack.toExponential(1)}) over 48 moments, four ways and three distances`);
  ok(worstSeen < 1e-9, `its place, seen from the eye, stands at the held way (worst ${worstSeen.toExponential(1)}), so the station is lit where it is drawn`);
  ok(worstKm < 1e-6, `and stands its distance from the world's middle (worst ${worstKm.toExponential(1)} km off)`);
  const io = stationAt(endor, 200.3, 5000);
  ok(Math.abs(io[HELD_AT.usedKm] - 6360) < 1e-6 && Math.abs(sh.worldRadius * AU_KM - 6360) < 1e-6, `a distance under the world's radius (5,000 km against its record's ${Math.round(sh.worldRadius * AU_KM)}) is held to the surface`);
}

// ---------------------------------------------------------------- 2. the share against D's own for a body at the same point
{
  /** D's own at the point: Kef Bir moved there, the frame's casters worked again, `lightAt` at its middle toward the star. */
  const dAt = (count: number, km: number): { station: number[]; d: number[]; n: number } => {
    stationAt(endor, count, km);
    const io = sh.held;
    const P = [io[4], io[5], io[6]];
    const kb = 3 * ((sh as Any).bodyOf[kef] as number);
    st.pos[kb] = P[0];
    st.pos[kb + 1] = P[1];
    st.pos[kb + 2] = P[2];
    sh.frame(endor, st as Any, MOTION_TUNE);
    // the station again on the same world (Kef Bir now at its own place, so neither is the other's caster)
    io[3] = km;
    sh.heldLight(MOTION_TUNE);
    const station = [io[10], io[11], io[12]];
    const n = io[HELD_AT.n];
    const R = st.R;
    const s3 = 3 * sunI;
    let lx = st.pos[s3] - P[0];
    let ly = st.pos[s3 + 1] - P[1];
    let lz = st.pos[s3 + 2] - P[2];
    const l = Math.hypot(lx, ly, lz);
    lx /= l;
    ly /= l;
    lz /= l;
    const out = new Float64Array(3);
    sh.lightAt(kef, 0, 0, 0, R[0] * lx + R[1] * ly + R[2] * lz, R[3] * lx + R[4] * ly + R[5] * lz, R[6] * lx + R[7] * ly + R[8] * lz, out);
    return { station, d: Array.from(out), n };
  };
  // the giant's eclipse of the play area that day (its least light) and the moments round it and round the station's night
  let g0 = { count: 200, light: 2 };
  for (let i = 0; i <= 4000; i++) {
    rec.count = 200 + i / 4000;
    endor.at(rec);
    const l = lum(sh.direct1);
    if (l < g0.light) g0 = { count: rec.count, light: l };
  }
  let worst = 0;
  let partial = 0;
  let deep = 0;
  let night = 0;
  // a day's 400 moments, and 400 more over the giant's eclipse (its fades last under a minute of the day's 180)
  for (let i = 0; i < 800; i++) {
    const count = i < 400 ? g0.count - 0.5 + i / 400 : g0.count - 0.03 + (0.06 * (i - 400)) / 400;
    for (const km of [5000, 17500, 40000]) {
      const r = dAt(count, km);
      for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(r.station[c] - r.d[c]));
      const L = lum(r.station);
      if (L > 0.05 && L < 0.95) partial++;
      if (L < 1e-3) deep++;
      if (r.n > 0 && sh.heldWho.slice(0, r.n).includes(-2) && L < 0.5) night++;
    }
  }
  ok(worst < 1e-9 && partial > 10 && deep > 10 && night > 10, `the station's share is D's own for a body at the same point to ${worst.toExponential(1)} over a day at three distances (${partial} moments partial, ${deep} deep, ${night} in the world's own shadow)`);
  // the world at its true radius: `worldScale` moves D's world and not the station's
  tuneShade({ worldScale: 5 });
  let moved = 0;
  let still = 0;
  for (let i = 0; i < 400; i++) {
    const count = g0.count - 0.5 + i / 400;
    const before = SHADE_TUNE.worldScale;
    tuneShade({ worldScale: 1 });
    const a = lum(dAt(count, 17500).station);
    tuneShade({ worldScale: before });
    const b = dAt(count, 17500);
    if (Math.abs(lum(b.d) - lum(b.station)) > 0.01) moved++;
    if (Math.abs(lum(b.station) - a) > 1e-12) still++;
  }
  tuneShade({ worldScale: 1 });
  ok(moved > 0 && still === 0, `with \`worldScale\` at 5 D's body takes a world five times its size (${moved} of 400 moments differ) while the station's world stays its true radius (${still} differ): the station stands at true scale`);
  endor.at(rec);
  (globalThis as Any).__g0 = g0.count;
}

// ---------------------------------------------------------------- 3. the giant's eclipse: the station's light with the ground's
const g0 = (globalThis as Any).__g0 as number;
{
  /** The counts where a light first falls under half and next climbs over it again, over a window round the eclipse. */
  const crossings = (light: (count: number) => number): { down: number; up: number; least: number } => {
    let down = NaN;
    let up = NaN;
    let least = 2;
    let was = 1;
    // (the least light may fall anywhere in the giant's totality, some 22 minutes of the day's 180: a window of 27 minutes each way)
    const N = 90000;
    for (let i = 0; i <= N; i++) {
      const count = g0 - 0.15 + (0.3 * i) / N;
      const l = light(count);
      if (l < least) least = l;
      if (Number.isNaN(down) && was >= 0.5 && l < 0.5) down = count;
      if (!Number.isNaN(down) && Number.isNaN(up) && was < 0.5 && l >= 0.5) up = count;
      was = l;
    }
    return { down, up, least };
  };
  const ground = crossings((count) => {
    rec.count = count;
    endor.at(rec);
    return lum(sh.direct1);
  });
  const said: string[] = [];
  const lead: Record<number, { down: number; up: number; least: number }> = {};
  for (const km of [5000, HELD_DISTANCE_KM, 40000]) {
    const s = crossings((count) => lum(stationAt(endor, count, km), 10));
    lead[km] = { down: (s.down - ground.down) * minutesADay, up: (s.up - ground.up) * minutesADay, least: s.least };
    said.push(`${km.toLocaleString('en')} km: in ${lead[km].down >= 0 ? '+' : ''}${lead[km].down.toFixed(2)}, out ${lead[km].up >= 0 ? '+' : ''}${lead[km].up.toFixed(2)} min, least ${s.least.toExponential(1)}`);
  }
  const at = lead[HELD_DISTANCE_KM];
  const eye = lead[5000];
  // at 5,000 km the station is held to the surface and stands at the eye: what it leads by there is D's rule against the
  // ground's own (E's exact lens over the drawn discs, D's smooth share over the true ones with the air's band thirty times
  // its thickness), so the place's own lead is the start distance's less the eye's
  const own = { down: at.down - eye.down, up: at.up - eye.up };
  ok(
    Number.isFinite(at.down) && Number.isFinite(at.up) && Math.abs(at.down) < 2 && Math.abs(at.up) < 2 && Math.abs(own.down) < 0.5 && Math.abs(own.up) < 0.5 && at.least < 1e-3,
    `the giant takes the station's light with the ground's, on the draft system this suite stands in with, not his saved one (the ground under half for ${((ground.up - ground.down) * minutesADay).toFixed(2)} min; the station at 17,500 km goes under half ${Math.abs(at.down).toFixed(2)} min ${at.down < 0 ? 'before' : 'after'} the ground and comes out ${Math.abs(at.up).toFixed(2)} min ${at.up < 0 ? 'before' : 'after'} it, ${at.least.toExponential(1)} of its light at the least; of that its place's own is ${own.down >= 0 ? '+' : ''}${own.down.toFixed(2)} and ${own.up >= 0 ? '+' : ''}${own.up.toFixed(2)} min, the rest D's rule against the ground's, which the station at the eye shows): ${said.join('; ')}`,
  );
  // through the giant's air it reddens as the land's light does (each's red over blue as it first passes half light)
  let rb = 0;
  let gb = 0;
  for (let i = 0; i <= 6000 && (rb === 0 || gb === 0); i++) {
    const io = stationAt(endor, ground.down - 0.01 + (0.02 * i) / 6000, HELD_DISTANCE_KM);
    const l = lum(io, 10);
    if (rb === 0 && l < 0.6 && l > 0.4) rb = io[10] / Math.max(io[12], 1e-9);
    const lg = lum(sh.direct1);
    if (gb === 0 && lg < 0.6 && lg > 0.4) gb = sh.direct1[0] / Math.max(sh.direct1[2], 1e-9);
  }
  ok(rb > 1.2 && gb > 1, `and reddens through the giant's air as it goes, as the land's light does (red over blue ${rb.toFixed(2)} at half light; the land's ${gb.toFixed(2)})`);
  // the eclipse dial takes it as it takes the ground's
  MOTION_TUNE.eclipse = 0;
  const off = stationAt(endor, g0, HELD_DISTANCE_KM);
  const offShare = [off[10], off[11], off[12]];
  MOTION_TUNE.eclipse = 0.5;
  const half = stationAt(endor, g0, HELD_DISTANCE_KM);
  const halfShare = lum(half, 10);
  MOTION_TUNE.eclipse = 1;
  const whole = lum(stationAt(endor, g0, HELD_DISTANCE_KM), 10);
  ok(offShare.every((v) => v === 1) && Math.abs(halfShare - (1 - 0.5 * (1 - whole))) < 1e-12, `the motion's \`eclipse\` dial takes it as it takes the land's (0: the whole light; 0.5: ${halfShare.toFixed(4)} against ${whole.toExponential(1)} at 1)`);
  (globalThis as Any).__groundFade = ground;
}

// ---------------------------------------------------------------- 4. Endor's own shadow round the station's night
{
  // The minutes of a game day (180 of them) the station spends in the world's shadow (the world among its casters and its light
  // under half), at SWG's placement and at a way that stands it over the world's equator at each distance (the way from the eye
  // to the equator's point on the play area's meridian, that far out), on day 201.
  const st0 = (endor as Any).state as { poleSky: Float64Array };
  rec.count = 201;
  endor.at(rec);
  const pole = [st0.poleSky[0], st0.poleSky[1], st0.poleSky[2]];
  const Rw = sh.worldRadius * AU_KM;
  const eqWay = (km: number): number[] => {
    const py = pole[1];
    const e = [-py * pole[0], 1 - py * pole[1], -py * pole[2]];
    const el = Math.hypot(e[0], e[1], e[2]);
    const u = [(km * e[0]) / el, (km * e[1]) / el - Rw, (km * e[2]) / el];
    const ul = Math.hypot(u[0], u[1], u[2]);
    return [u[0] / ul, u[1] / ul, u[2] / ul];
  };
  /** The station's latitude over the world's equator (its place from the world's middle against the pole), degrees. */
  const latOf = (way: number[], km: number): number => {
    const io = stationAt(endor, 201, km, way);
    const R = st.R;
    const w3 = 3 * worldI;
    const v = [io[4] - st.pos[w3], io[5] - st.pos[w3 + 1], io[6] - st.pos[w3 + 2]];
    // the place into the sky's frame (R), against the pole there
    const sx = R[0] * v[0] + R[1] * v[1] + R[2] * v[2];
    const sy = R[3] * v[0] + R[4] * v[1] + R[5] * v[2];
    const sz = R[6] * v[0] + R[7] * v[1] + R[8] * v[2];
    return (Math.asin((sx * pole[0] + sy * pole[1] + sz * pole[2]) / Math.hypot(sx, sy, sz)) * 180) / Math.PI;
  };
  const minutesIn = (way: number[], km: number): number => {
    let inShadow = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const io = stationAt(endor, 201 + i / N, km, way);
      const n = io[HELD_AT.n];
      let world = false;
      for (let c = 0; c < n; c++) if (sh.heldWho[c] === -2) world = true;
      if (world && lum(io, 10) < 0.5) inShadow++;
    }
    return (inShadow / N) * minutesADay;
  };
  const swg = { 17500: minutesIn(WAY, HELD_DISTANCE_KM), 5000: minutesIn(WAY, 5000), 40000: minutesIn(WAY, 40000) };
  const eq = { 17500: minutesIn(eqWay(HELD_DISTANCE_KM), HELD_DISTANCE_KM), 40000: minutesIn(eqWay(40000), 40000) };
  const lat17 = latOf(WAY, HELD_DISTANCE_KM);
  const lat40 = latOf(WAY, 40000);
  // the shadow's reach in latitude, and its most minutes over the equator: its outer band's radius, 2 asin(R (1 + thick) / r)
  const thick = (sh as Any).worldAir[0] > 0 ? (sh as Any).worldAir[1] * SHADE_TUNE.band : 0;
  const reach = (km: number): number => (Math.asin(Math.min(1, (Rw * (1 + thick)) / km)) * 180) / Math.PI;
  const most = (km: number): number => ((2 * reach(km)) / 360) * minutesADay;
  ok(
    swg[17500] === 0 && swg[40000] === 0 && lat17 > reach(HELD_DISTANCE_KM) && swg[5000] > 60,
    `at SWG's placement (yaw 140, pitch 30: the northern sky) the station stands at ${lat17.toFixed(1)} degrees of latitude at 17,500 km and ${lat40.toFixed(1)} at 40,000, past the world's shadow's reach (${reach(HELD_DISTANCE_KM).toFixed(1)} and ${reach(40000).toFixed(1)}), so Endor's own shadow never takes it there: ${swg[17500].toFixed(1)} and ${swg[40000].toFixed(1)} min a game day; at 5,000 km, held to the surface (the record's ${Math.round(Rw)} km), it stands at the eye and shares the land's night, ${swg[5000].toFixed(1)} min`,
  );
  ok(
    eq[17500] > 0 && eq[17500] <= most(HELD_DISTANCE_KM) + 0.2 && eq[40000] > 0 && eq[40000] < eq[17500] && eq[40000] <= most(40000) + 0.2,
    `over the world's equator it passes through Endor's own shadow round its midnight: ${eq[17500].toFixed(1)} min a game day at 17,500 km (at most ${most(HELD_DISTANCE_KM).toFixed(1)}), ${eq[40000].toFixed(1)} at 40,000 (at most ${most(40000).toFixed(1)})`,
  );
}
// ---------------------------------------------------------------- 5. the anchor, and the light from below
const stand: Any = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, clear() {}, compileAsync: async () => {}, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor() {} };
let renders = 0;
stand.render = () => renders++;
const texel = (): THREE.DataTexture => new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
const maps = () => ({ color: texel(), normal: texel(), surface: texel(), glow: texel() });
const parts: Any = { outside: new THREE.SphereGeometry(1, 8, 4), inside: new THREE.SphereGeometry(0.5, 8, 4), maps: { outside: maps(), inside: maps() }, metal: { outside: 0, inside: 1 }, cover: texel(), dish: [0.9296, 0.3686, 0], unbuilt: [-0.2957, 0.1007, -0.9499], dispose() {} };
const way = new THREE.Vector3(WAY[0], WAY[1], WAY[2]);
/** A held card as the sky hangs it (SWG's placement at the sky's 3,500), with its distance. */
function heldCard(distanceKm: number): { st: Any; card: Any } {
  const sky = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  disc.position.copy(way).multiplyScalar(3500);
  disc.scale.set(1400, 1400, 1);
  sky.add(disc);
  const cs = new BodyCardState(new THREE.Texture(), { pic: new THREE.Texture(), t: new THREE.Texture(), ms: new THREE.Texture(), e: new THREE.Texture() } as Any);
  disc.userData.swgBodyCard = cs;
  cs.shown = true;
  cs.dir.copy(way);
  cs.right.set(-way.z, 0, way.x).normalize();
  cs.up.crossVectors(cs.right, way).negate();
  cs.card.w = 1;
  const card: Any = { disc, glow: null, file: 'moon_deathstar1', map: new THREE.Texture(), air: { kind: 'airless' }, slot: 'celestial', held: { name: 'deathstar', picture: 'moon_deathstar1', light: 1, rollRad: 0, distanceKm, dir: way.clone(), quaternion: new THREE.Quaternion() } };
  return { st: cs, card };
}
/** The star and its light at the top of the air as the air writes them, from the motion's own sun. */
function airFromMotion(m: SkyMotion): void {
  AIR.frame.sunDir.x = m.sun.x;
  AIR.frame.sunDir.y = m.sun.y;
  AIR.frame.sunDir.z = m.sun.z;
  AIR.frame.bodyTop.r = 2.4;
  AIR.frame.bodyTop.g = 2.35;
  AIR.frame.bodyTop.b = 2.2;
}
const U = (set: Any): Any => set.bodies[0].U;
const bits = (v: THREE.Vector4): string => Buffer.from(new Float64Array([v.x, v.y, v.z, v.w]).buffer).toString('hex');
{
  const BASE = 'bd60323';
  const was = await atBase<Any>('src/sky/bodies/modelBody.ts', BASE);
  if (!was) console.log(`(git could not hand over ${BASE}'s modelBody.ts: the anchor's comparison with the commit before is skipped)`);
  else {
    const cases: [string, SkyMotion | null, number, number][] = [
      ['no applied system, at the start distance, by day', null, HELD_DISTANCE_KM, 200.3],
      ['the system applied, a distance of nought, in the giant\'s totality', endor, 0, g0],
      ['the system applied, a distance of nought, at noon', endor, 0, 200.25],
    ];
    for (const [what, m, km, count] of cases) {
      rec.count = count;
      endor.at(rec);
      airFromMotion(endor);
      SKY_MOTION.now = m;
      const a = heldCard(km);
      const b = heldCard(km);
      const old = await was.ModelBodies.make(stand, [a.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
      const now = await ModelBodies.make(stand, [b.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
      old.frame();
      now.frame();
      const o = U(old);
      const n = U(now);
      const same = ['sunL', 'eyeL', 'downL', 'glow', 'sizes'].every((k) => bits(o[k]) === bits(n[k]));
      ok(same && n.shade.x === 1 && n.shade.y === 1 && n.shade.z === 1, `the anchor (${what}): the model's light is the commit before's to the bit (the star, the eye, the light from below, the lamps, the sizes) and the eclipses' share 1, 1, 1`);
      old.dispose(() => {});
      now.dispose(() => {});
    }
  }
  // with both, in the giant's totality: the star's light near nought and the light from below the daylight's share of the fill
  rec.count = g0;
  endor.at(rec);
  airFromMotion(endor);
  SKY_MOTION.now = endor;
  const c = heldCard(HELD_DISTANCE_KM);
  const set = await ModelBodies.make(stand, [c.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
  set.frame();
  const u = U(set);
  const lift = Math.min(1, Math.max(0, AIR.frame.sunDir.y / 0.25 + 0.5));
  ok(lum([u.shade.x, u.shade.y, u.shade.z]) < 1e-3 && u.shade.x > u.shade.z && Math.abs(u.downL.w - MODEL_BODY_TUNE.fill * lift * endor.daylight) < 1e-15 && endor.daylight < 1e-3, `in the giant's totality the station takes ${lum([u.shade.x, u.shade.y, u.shade.z]).toExponential(1)} of the star's light, reddened, and the forest moon's light from below falls with its daylight (${endor.daylight.toExponential(1)} of the fill)`);
  const rep = set.report() as Any;
  ok(rep.bodies[0].eclipse.distanceKm === HELD_DISTANCE_KM && rep.bodies[0].eclipse.where.casters.some((n: string) => /giant/.test(n)), `the console says its distance, its share and its casters (${rep.bodies[0].eclipse.where.casters.join(', ')})`);
  set.dispose(() => {});
}

// ---------------------------------------------------------------- 6. the redraw step through the giant's fade
{
  ok(MODEL_LIGHT_STEP.share === 0.02 && MODEL_LIGHT_STEP.least === 0.0005, 'the step: a fiftieth of the light, never under 0.0005 of the whole');
  const last = new Float64Array([1, 1, 1]);
  ok(!lightMoved(last, 0, { x: 0.981, y: 0.99, z: 1 }) && lightMoved(last, 0, { x: 0.979, y: 1, z: 1 }) && !lightMoved(new Float64Array([0.001, 0.001, 0.001]), 0, { x: 0.0014, y: 0.0006, z: 0.001 }) && lightMoved(new Float64Array([0.001, 0.001, 0.001]), 0, { x: 0.0016, y: 0.001, z: 0.001 }), 'a channel moving under its step draws nothing again, past it draws the picture again');
  /**
   * Real time at sixty frames a second through the giant's eclipse, from two minutes before the ground's light goes under half
   * to two after it climbs back: the redraws a minute through the station's own fades (its share between 99% and 1%), over its
   * whole eclipse (its share under 99.9%), and outside it; the most frames drawn one after another; with the star held still
   * (the eclipse's alone) or moving as in play (the redraw about once a second it always had).
   */
  const run = async (still: boolean): Promise<{ fade: number; whole: number; outside: number; most: number; draws: number }> => {
    const c = heldCard(HELD_DISTANCE_KM);
    const ground = (globalThis as Any).__groundFade as { down: number; up: number };
    const from = ground.down - 0.03;
    const to = ground.up + 0.03;
    rec.count = from;
    endor.at(rec);
    airFromMotion(endor);
    SKY_MOTION.now = endor;
    const set = await ModelBodies.make(stand, [c.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
    const u = U(set);
    // its first picture, drawn as it comes up, before the count
    set.frame();
    set.draw();
    const frameDays = 1 / 60 / endor.lengthSeconds;
    let fade = 0;
    let fadeFrames = 0;
    let whole = 0;
    let wholeFrames = 0;
    let outside = 0;
    let outsideFrames = 0;
    let draws = 0;
    let run1 = 0;
    let most = 0;
    for (let count = from; count < to; count += frameDays) {
      rec.count = count;
      endor.at(rec);
      if (!still) airFromMotion(endor);
      const before = renders;
      set.frame();
      set.draw();
      const drew = renders - before > 0 ? 1 : 0;
      run1 = drew ? run1 + 1 : 0;
      if (run1 > most) most = run1;
      const l = lum([u.shade.x, u.shade.y, u.shade.z]);
      if (l < 0.99 && l > 0.01) {
        fade += drew;
        fadeFrames++;
      }
      if (l < 0.999) {
        whole += drew;
        wholeFrames++;
        draws += drew;
      }
      if (count < ground.down - 0.012 || count > ground.up + 0.012) {
        outside += drew;
        outsideFrames++;
      }
    }
    set.dispose(() => {});
    return { fade: (fade / fadeFrames) * 3600, whole: (whole / wholeFrames) * 3600, outside: (outside / outsideFrames) * 3600, most, draws };
  };
  const still = await run(true);
  const moving = await run(false);
  ok(still.fade > 30 && still.outside === 0 && still.most < 30, `the star held still: ${still.fade.toFixed(0)} redraws a minute through the station's fades (99% to 1%), ${still.whole.toFixed(0)} a minute over its whole eclipse (${still.draws} in all), ${still.outside.toFixed(1)} a minute outside it, at most ${still.most} frames running`);
  ok(moving.fade >= still.fade && moving.outside > 30 && moving.outside < 90 && moving.most < 30, `as in play, the star moving: ${moving.fade.toFixed(0)} a minute through the fades, ${moving.whole.toFixed(0)} over the whole eclipse, ${moving.outside.toFixed(0)} a minute outside it (about one a second, as before), at most ${moving.most} frames running`);
}
// ---------------------------------------------------------------- 7. the held plan's distance and the wiring
{
  const sky = [{ picture: 'moon_stage1', stage: 1, yaw: 140, pitch: 30, size: 0.6 }];
  ok(swgHeldOf(sky)[0].distanceKm === HELD_DISTANCE_KM, "SWG's own held body stands at the start distance");
  const plan = fileHeldOf({ endor: { a: { picture: 'moon_deathstar1', yawDeg: 140, pitchDeg: 30, size: 0.6 }, b: { picture: 'moon_deathstar1', yawDeg: 140, pitchDeg: 30, size: 0.6, distanceKm: 0 }, c: { picture: 'moon_deathstar1', yawDeg: 140, pitchDeg: 30, size: 0.6, distanceKm: 1e9 }, d: { picture: 'moon_deathstar1', yawDeg: 140, pitchDeg: 30, size: 0.6, distanceKm: 40000 } } }, 'endor')!;
  ok(plan[0].distanceKm === HELD_DISTANCE_KM && plan[1].distanceKm === 0 && plan[2].distanceKm === HELD_RANGE.distanceKm[1] && plan[3].distanceKm === 40000, "a file of before reads the start, nought stays nought (its light as before), a number past the range is held, the rest kept");
  ok(text('src/world/sky.ts').includes('distanceKm: p.distanceKm, dir, quaternion'), "the sky hangs each held card with its distance");
  const mb = text('src/sky/bodies/modelBody.ts');
  // (the model's materials are one drawing for the held station and for the looks: `modelRig.ts`, handed the held body's uniforms)
  const rig = text('src/sky/bodies/modelRig.ts');
  ok(rig.includes('const lit = diffuse.add(spec).mul(nl).mul(sunThrough).mul(Lt.shade);') && /const below = diffuse\.mul\(Lt\.below\)/.test(rig) && /const lamps = lamp\.mul\(Lt\.glow\);/.test(rig) && /shade: uniform\(U\.shade\)\.xyz/.test(rig) && mb.includes('modelMeshes(parts, () => uniformLight(this.U))'), "the model's star light takes the share; its light from below and its lamps keep theirs");
  ok(/sh\.heldLight\(MOTION_TUNE\);/.test(mb) && /const shadeMoved = lightMoved\(L, 6, U\.shade\);/.test(mb), 'its frame works the share off the motion and draws its picture again on a step');
  const app = text('viewer/app.js');
  ok(/\['distanceKm', 'Distance \(km\)', 0, 100000, 50,/.test(app), 'the viewer\'s held-body panel has "Distance (km)" among its rows, with their reset and the page\'s undo');
}

SKY_MOTION.now = null;
console.log(`\ndeathStarEclipse: ${checks} checks passed`);
