// Each system's own stars and Milky Way in its space zone (pass 3, row 23c; the brief `A:\swg3js\port\SPACE-SKY.md`): the zone's
// system and its place (`zoneSkyOf`, the one lookup), the one frame (a star seen from a world's ground, the world's turn undone,
// stands where the zone draws it: Endor, Tatooine and Kessel within 0.1 degree, and the band's brightest stretch alike, run
// through the cards' and the bands' own lines of `nightGpu.ts` by `tslRun.ts`), the
// space night's own frame (the identity, no day, the switch), the eye in space (dark-adapted looking away from everything lit,
// shut by the sun on the screen, the dazzle dial between), the dials on the `stars` sliders and the console, and the switch off
// standing as today's zone (SWG's star field as its frame left it, the nebula at its own colour, our night not drawn).
//
// Run: node tools/swg/tests/spaceStars.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { AIR, AIR_UNITS } from '../../../src/sky/air/airApi.ts';
import { sceneUnits } from '../../../src/sky/air/airTwin.ts';
import { TslV, tslLines, tslRun } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

AIR_UNITS.scene = sceneUnits();
// Stand-in tables for the ground's night (its graphs are built only when three compiles them, which nothing here does).
AIR.tables = { transmittanceToSpace: () => (TSL as Any).vec3(1), skyRadiance: () => (TSL as Any).vec3(0), nodes: { overcast: (TSL as Any).float(0) } } as Any;
const { NightSky, SPACE_BAND_ORDER, BAND_ORDER } = await import('../../../src/sky/night/nightGpu.ts');
const S = await import('../../../src/sky/night/spaceStars.ts');
const { nightPlaceOf } = await import('../../../src/sky/night/nightPlace.ts');
const { systemOf, systemPlace } = await import('../../../src/data/galaxy.ts');
const { bandRay, bandUvOf, numberParams, BAND_SIZE } = await import('../../../src/sky/night/galaxyDensity.ts');
const { SPACE_EYE, EYE_IN } = await import('../../../src/sky/exposure/eyeRun.ts');
const { nightDialSet, tuneNight, movedLine, resetDials } = await import('../../../src/sky/night/nightTune.ts').then(async (m) => ({ nightDialSet: m.nightDialSet, tuneNight: m.tuneNight, ...(await import('../../../src/ui/dials.ts')) }));
const { starsConsole } = await import('../../../src/sky/night/nightConsole.ts');
// The set asked for before anything below moves a dial: its starts are what the game starts at.
nightDialSet();
const DAZZLE_AT_START = S.SPACE_STARS.dazzle;

const renderer: Any = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve(), reversedDepthBuffer: true };
const deg = (r: number) => (r * 180) / Math.PI;

// ---------------------------------------------------------------- 1. the one lookup
{
  const e = S.zoneSkyOf('space_endor');
  const g = nightPlaceOf('endor');
  const pe = e.placeOf();
  const pg = g.placeOf();
  ok(e.key === g.key && e.system === 'endor' && e.world === 'endor' && pe.x === pg.x && pe.y === pg.y && pe.z === pg.z, `space_endor stands under Endor's own stars, at the place Endor's ground stands (key ${e.key}, place ${pe.x.toFixed(1)}, ${pe.y.toFixed(1)}, ${pe.z.toFixed(1)})`);
  const t = S.zoneSkyOf('space_tatooine');
  const tg = nightPlaceOf('tatooine');
  ok(t.key === tg.key && t.world === 'tatooine' && JSON.stringify(t.placeOf()) === JSON.stringify(tg.placeOf()), `space_tatooine under Tatooine's (key ${t.key})`);
  for (const [zone, sys] of [['space_light1', 'kessel'], ['space_heavy1', 'deep_space'], ['space_ord_mantell', 'ord_mantell']] as const) {
    const z = S.zoneSkyOf(zone);
    const def = systemOf(zone)!;
    const p = z.placeOf();
    const want = systemPlace(def);
    ok(z.key === sys && z.system === sys && z.world === null && p.x === want.x && p.y === want.y && p.z === want.z, `${zone}, a zone with no ground world, takes its sky from its own place on the galaxy map (${sys} at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
  }
  ok(S.zoneSkyOf('space_heavy1').placeOf().x !== S.zoneSkyOf('space_light1').placeOf().x, 'Deep Space and Kessel stand at places of their own (their skies differ)');
}

// ---------------------------------------------------------------- 2. the one frame: the ground's stars, its turn undone, are the zone's
// Run through the programs' own lines (`tslRun.ts`, out of `nightGpu.ts` word for word): each card's `F · aStar.xyz` (the ground's
// and the zone's) and each band's read `transpose(F) · d`, with the frame each night writes and three's `mat3` as the card takes
// it (column-major). What this holds: the ground and the zone build one catalogue (the same stars, the same magnitudes), the
// ground's turn is a rotation its own band's read undoes (so a star and the band behind it stand together on the ground), and
// the zone's frame is the space frame. Where the card puts a direction on the screen is the GPU's: the pictures' pairing of
// Endor's ground at night with space_endor (the STATUS paragraph) holds that.
const f = AIR.frame;
f.level = 1e-6;
const nightSun = (a: number) => {
  // a night hour on the client's 67.5-degree path, written field by field
  f.sunDir.x = Math.sin(a);
  f.sunDir.y = Math.cos(a) * 0.9238795325112867;
  f.sunDir.z = -Math.cos(a) * 0.3826834323650898;
};
const NIGHT_SRC = readFileSync(new URL('../../../src/sky/night/nightGpu.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** A program maker's line out of `nightGpu.ts` (inside its own function, so the ground's and the zone's are told apart), returning `out`. */
const lineOf = (fn: string, start: string, out: string): string => {
  const at = NIGHT_SRC.indexOf(`\nfunction ${fn}(`);
  if (at < 0) throw new Error(`nightGpu.ts has no function ${fn}`);
  return `${tslLines(NIGHT_SRC.slice(at, NIGHT_SRC.indexOf('\n}\n', at)), [start])}\nreturn ${out};`;
};
const CARD = { ground: lineOf('starsMaterial', 'const w = F.mul(aStar.xyz)', 'w'), space: lineOf('spaceStarsMaterial', 'const w = F.mul(aStar.xyz)', 'w') };
const BAND = { ground: lineOf('bandMaterial', 'const g = transpose(F).mul(d)', 'g'), space: lineOf('spaceBandMaterial', 'const g = transpose(F).mul(d)', 'g') };
/** A `mat3` uniform as the program reads three's `Matrix3` (its elements column by column): `M · v`. */
class TslM {
  readonly e: number[];
  constructor(e: ArrayLike<number>) {
    this.e = Array.from(e);
  }
  mul(v: TslV): TslV {
    const e = this.e;
    const n = v.n;
    return new TslV([0, 1, 2].map((i) => e[i] * n[0] + e[3 + i] * n[1] + e[6 + i] * n[2]), false);
  }
}
const transposeM = (m: TslM) => new TslM([m.e[0], m.e[3], m.e[6], m.e[1], m.e[4], m.e[7], m.e[2], m.e[5], m.e[8]]);
/** A card's own line: the direction it draws the catalogue's star `i` (or any direction given as a star) at, under frame `F`. */
const card = (body: string, F: THREE.Matrix3, s: ArrayLike<number>, i = 0): THREE.Vector3 => {
  const w = tslRun(body, { F: new TslM(F.elements), aStar: new TslV([s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3]], false) }) as TslV;
  return new THREE.Vector3(w.n[0], w.n[1], w.n[2]);
};
/** A band's own read: the direction of the bake it reads at the pixel's direction `d`, under frame `F`. */
const bandRead = (body: string, F: THREE.Matrix3, d: THREE.Vector3): THREE.Vector3 => {
  const g = tslRun(body, { F: new TslM(F.elements), transpose: transposeM, d: new TslV([d.x, d.y, d.z], false) }) as TslV;
  return new THREE.Vector3(g.n[0], g.n[1], g.n[2]);
};
const cases: [string, string, string | null][] = [
  ['Endor', 'space_endor', 'endor'],
  ['Tatooine', 'space_tatooine', 'tatooine'],
  // Kessel has no ground world in the game: a world of its system stands in (its place on the map, its own turn)
  ['Kessel', 'space_light1', null],
];
for (const [name, zone, world] of cases) {
  const at = S.zoneSkyOf(zone);
  const groundAt = world ? nightPlaceOf(world) : { key: at.key, placeOf: at.placeOf };
  const ground = new NightSky(renderer, { planet: world ?? 'kessel_ground', key: groundAt.key, placeOf: groundAt.placeOf }) as Any;
  const space = new NightSky(renderer, { planet: zone, key: at.key, placeOf: at.placeOf, space: true }) as Any;
  let worst = 0;
  let behind = 0;
  let turned = 0;
  let rotation = 0;
  let checked = 0;
  let identity = true;
  for (const hour of [2.2, 3.0, 3.9]) {
    nightSun(hour);
    ground.frame();
    space.frame();
    const Fg = ground.u.frame as THREE.Matrix3;
    const Fs = space.u.frame as THREE.Matrix3;
    // the ground's turn is a rotation (its transpose its inverse), which the band's read stands on
    const e = Fg.elements;
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        const dot = e[a * 3] * e[b * 3] + e[a * 3 + 1] * e[b * 3 + 1] + e[a * 3 + 2] * e[b * 3 + 2];
        rotation = Math.max(rotation, Math.abs(dot - (a === b ? 1 : 0)));
      }
    }
    if (!(Fs.elements as number[]).every((x: number, i: number) => x === (i % 4 === 0 ? 1 : 0))) identity = false;
    const n = 300;
    for (let i = 0; i < n; i++) {
      // the ground's card, its own line: where the ground draws the star
      const seenFromGround = card(CARD.ground, Fg, ground.cat.star, i);
      // the ground's turn undone by the ground's band's own read there: the bake's direction behind the star
      const undone = bandRead(BAND.ground, Fg, seenFromGround);
      // the zone's own card for the same star of its own catalogue, and the zone's band's read behind it
      const z = card(CARD.space, Fs, space.cat.star, i);
      const zBehind = bandRead(BAND.space, Fs, z);
      const mag = space.cat.star[i * 4 + 3];
      if (mag !== ground.cat.star[i * 4 + 3]) worst = Infinity;
      worst = Math.max(worst, deg(undone.angleTo(z)));
      behind = Math.max(behind, deg(undone.angleTo(zBehind)));
      turned = Math.max(turned, deg(seenFromGround.angleTo(z)));
      checked++;
    }
  }
  ok(rotation < 1e-9, `${name}: the ground's turn is a rotation at every hour (its transpose undoes it to ${rotation.toExponential(2)})`);
  ok(worst < 0.1, `${name}: the ${300} brightest stars drawn by the ground's cards at three hours of the night, the turn undone by the ground's band's own read, stand where ${zone}'s cards draw them, the worst ${worst.toExponential(2)} degrees off (under 0.1; the ground's turn moved them up to ${turned.toFixed(1)} degrees; ${checked} checked, the same magnitudes)`);
  ok(behind < 0.1, `${name}: behind each of them the zone's band reads the bake where the ground's band reads it behind the same star (the worst ${behind.toExponential(2)} degrees apart)`);
  ok(turned > 5, `${name}: the check is not empty: before the turn is undone the ground's stars stand away from the zone's (up to ${turned.toFixed(1)} degrees)`);
  ok(identity, `${name}: the zone's frame is the space frame itself (the identity), every frame`);
  // The band: its brightest stretch from the system's place (the bake's own sum, `bandRay`), its picture read by the ground
  // at the turned direction (the shader's `transpose(F) · d`) and by the zone at its own, the same texel.
  const place = at.placeOf();
  const p = numberParams();
  let best = -1;
  const bestDir = new THREE.Vector3();
  for (let j = 0; j < 36; j++) {
    for (let i = 0; i < 72; i++) {
      const lat = (0.5 - (j + 0.5) / 36) * Math.PI;
      const lon = ((i + 0.5) / 72 - 0.5) * 2 * Math.PI;
      const dx = Math.cos(lat) * Math.cos(lon);
      const dy = Math.sin(lat);
      const dz = Math.cos(lat) * Math.sin(lon);
      const s = bandRay(place.x, place.y, place.z, dx, dy, dz, p);
      if (s.light > best) {
        best = s.light;
        bestDir.set(dx, dy, dz);
      }
    }
  }
  // Where the ground shows it: the cards' own line places the bake's direction on the ground's sky; the ground's band reads
  // there, and the zone's band reads at that direction with the ground's turn undone (by the ground's band's own read).
  const Fg = ground.u.frame as THREE.Matrix3;
  const asStar = [bestDir.x, bestDir.y, bestDir.z, 0];
  const onGround = card(CARD.ground, Fg, asStar);
  const read = bandRead(BAND.ground, Fg, onGround);
  const zd = bandRead(BAND.space, space.u.frame as THREE.Matrix3, bandRead(BAND.ground, Fg, onGround));
  const uvB = [0, 0];
  const uvG = [0, 0];
  const uvZ = [0, 0];
  bandUvOf(bestDir.x, bestDir.y, bestDir.z, uvB);
  bandUvOf(read.x, read.y, read.z, uvG);
  bandUvOf(zd.x, zd.y, zd.z, uvZ);
  const apart = (a: number[], b: number[]) => Math.max(Math.abs(a[0] - b[0]) * BAND_SIZE.width, Math.abs(a[1] - b[1]) * BAND_SIZE.height);
  const texels = Math.max(apart(uvG, uvZ), apart(uvG, uvB));
  const toMiddle = new THREE.Vector3(-place.x, -place.y, -place.z).normalize();
  ok(texels < 0.01, `${name}: the band's brightest stretch (${deg(bestDir.angleTo(toMiddle)).toFixed(1)} degrees from the map's middle) is read from its own texel by the ground where its cards put that direction, and by the zone with the ground's turn undone (${texels.toExponential(2)} texels apart)`);
  ground.dispose();
  space.dispose();
}

// ---------------------------------------------------------------- 3. the space night: no air, its order, its switch
{
  const saved = AIR.tables;
  AIR.tables = null as Any;
  const at = S.zoneSkyOf('space_endor');
  const night = new NightSky(renderer, { planet: 'space_endor', key: at.key, placeOf: at.placeOf, space: true }) as Any;
  ok(true, 'a space night is made with no air\'s tables at all');
  ok(night.band.renderOrder === SPACE_BAND_ORDER && SPACE_BAND_ORDER < night.stars.renderOrder && SPACE_BAND_ORDER > -9 && night.stars.renderOrder < -6 && BAND_ORDER === 900, `in space the band (${SPACE_BAND_ORDER}) and the cards (${night.stars.renderOrder}) are drawn after SWG's nebula (-9), before SWG's star field (-6), the sun pictures (-5) and every body (-4 and on), the ground's band order unchanged`);
  ok(night.band.material.depthTest === false && night.stars.material.depthTest === false && night.band.material.depthWrite === false && night.band.material.transparent === false && night.band.material.swgSkyBehind === true && night.stars.material.swgSkyBehind === true, 'both are drawn with no depth either way, in the solid list, marked at infinity (into the colour behind every body, air rim, ship and station)');
  ok(night.belts === null, "no belt's band in space");
  ok(night.band.material.name === 'gpu: milky way (space)' && night.stars.material.name === 'gpu: stars (space)', 'its own two programs (no air read)');
  night.baked = true;
  S.tuneSpaceStars({ ours: 1 });
  f.level = 0.9; // broad day on the last world: space has no day
  night.frame();
  ok(night.group.visible === true, 'drawn whatever the last world\'s hour (no day in space)');
  S.tuneSpaceStars({ ours: 0 });
  night.frame();
  const r = night.report();
  ok(night.group.visible === false && /SWG's star field by the switch/.test(r.why) && r.space.zone === 'space_endor', `the switch off: not drawn (${r.why})`);
  S.tuneSpaceStars({ ours: 1 });
  night.frame();
  ok(night.group.visible === true && r.turn.about.startsWith('none'), 'and back on, drawn; its turn is none');
  // the stars drawn, their light and the eye's reach are the ground's own numbers, taken by both nights each frame
  AIR.tables = saved;
  const ground = new NightSky(renderer, { planet: 'endor', key: at.key, placeOf: at.placeOf }) as Any;
  const both = [night, ground];
  f.level = 1e-6;
  for (const n of both) n.frame();
  ok(both.every((n) => n.stars.geometry.instanceCount === 12000 && n.u.look.x === 8 && n.u.look.y === 3 && n.u.units.x === 9.5) && night.u.eye.y === S.SPACE_STARS_OUT.limit + 3, 'in space and on the ground alike: all 12,000 stars at 8 times their light, the eye reaching 3 magnitudes further, the Milky Way at 9.5');
  tuneNight({ tune: { count: 5000 } });
  for (const n of both) n.frame();
  const few = both.map((n) => n.stars.geometry.instanceCount);
  tuneNight({ tune: { count: 12000 } });
  for (const n of both) n.frame();
  ok(few.join() === '5000,5000' && both.every((n) => n.stars.geometry.instanceCount === 12000), "the one count dial sets both nights' stars at their next frame, and back");
  ground.dispose();
  night.dispose();
  AIR.tables = saved;
}

// ---------------------------------------------------------------- 4. the eye in space
{
  const I = S.SPACE_STARS_IN;
  const O = S.SPACE_STARS_OUT;
  // the camera looking down -Z, a 60-degree view at 16:9
  const look = (fx: number, fy: number, fz: number) => {
    const fw = new THREE.Vector3(fx, fy, fz).normalize();
    const up0 = Math.abs(fw.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const rt = new THREE.Vector3().crossVectors(fw, up0).normalize();
    const up = new THREE.Vector3().crossVectors(rt, fw);
    I.rx = rt.x; I.ry = rt.y; I.rz = rt.z;
    I.ux = up.x; I.uy = up.y; I.uz = up.z;
    I.fx = fw.x; I.fy = fw.y; I.fz = fw.z;
  };
  I.tanY = Math.tan(Math.PI / 6);
  I.tanX = I.tanY * 16 / 9;
  I.sun = AIR_UNITS.scene;
  I.sx = 0; I.sy = 0; I.sz = -1;
  I.dt = 1 / 60;
  // one lit planet a quarter of the way round from the sun, 80 degrees across (a low orbit's)
  const pd = new THREE.Vector3(1, 0, -0.2).normalize();
  S.setSpaceDiscs([{ dir: pd, cos: Math.cos((40 * Math.PI) / 180) }]);
  const settle = () => {
    EYE_IN.loading = true;
    S.spaceStarsRun();
    EYE_IN.loading = false;
    for (let i = 0; i < 600; i++) S.spaceStarsRun();
    return { gain: O.gain, limit: O.limit, stops: O.stops, cd: O.cd };
  };
  // The start, nothing moved: the sky is the darkest night's into the sun, at a sunlit planet and away from both alike.
  ok(DAZZLE_AT_START === 0 && S.SPACE_STARS.dazzle === 0, 'the dazzle starts at none');
  look(0, 0, -1);
  const startSun = settle();
  look(pd.x, pd.y, pd.z);
  const startPlanet = settle();
  S.tuneSpaceStars({ dazzle: 1 });
  look(0, 0, 1); // away from the sun and the planet
  const away = settle();
  ok([startSun, startPlanet].every((v) => Math.abs(v.limit - 7.93) < 0.01 && v.limit >= away.limit - 1e-9 && v.gain > 0.999 * away.gain && Number.isFinite(v.gain)), `at the start the sun on the screen and a sunlit planet filling the view hide no star: seen to magnitude ${startSun.limit.toFixed(2)} and ${startPlanet.limit.toFixed(2)}, as looking away from both`);
  look(0, 0, -1); // into the sun
  const sun = settle();
  look(pd.x, pd.y, pd.z); // at the lit planet
  const planet = settle();
  ok(away.limit > 7.5 && away.gain > 1000, `looking away from everything lit the eye is dark-adapted: ${away.stops.toFixed(2)} stops, the stars drawn ${away.gain.toFixed(0)} times their light at the steady ${SPACE_EYE.stops} stops, seen to magnitude ${away.limit.toFixed(2)} (Schaefer's dark limit 7.93)`);
  ok(sun.limit < 0 && sun.gain < away.gain / 1000, `the sun on the screen shuts the eye: seen to magnitude ${sun.limit.toFixed(2)} (no star), the gain ${sun.gain.toExponential(2)}`);
  ok(planet.limit < away.limit && planet.limit < 3, `a lit planet filling the view hides all but the brightest: seen to magnitude ${planet.limit.toFixed(2)}, adapted to ${planet.cd.toFixed(1)} cd/m2`);
  S.tuneSpaceStars({ dazzle: 0 });
  look(0, 0, -1);
  const blind = settle();
  ok(Math.abs(blind.limit - away.limit) < 1e-9 && Math.abs(blind.gain - away.gain) < 1e-6 * away.gain, `the dazzle dial at 0: never dazzled, the sun on the screen leaves the darkest sky (magnitude ${blind.limit.toFixed(2)})`);
  S.tuneSpaceStars({ dazzle: 0.001 });
  const thousandth = settle();
  ok(thousandth.limit > sun.limit && thousandth.limit < away.limit, `between, the dial keeps a share of the light (0.001: seen to magnitude ${thousandth.limit.toFixed(2)} into the sun)`);
  S.tuneSpaceStars({ dazzle: 1 });
  // eased at the eye's own rates: a turn from the sun to the dark opens it over seconds, not at once
  look(0, 0, -1);
  settle();
  look(0, 0, 1);
  S.spaceStarsRun();
  const first = O.stops;
  for (let i = 0; i < 60; i++) S.spaceStarsRun();
  ok(first < away.stops - 1 && O.stops > first && O.stops < away.stops, `turned from the sun to the dark the eye opens at its own rate (${first.toFixed(2)} stops on the first frame, ${O.stops.toFixed(2)} a second later, ${away.stops.toFixed(2)} at rest)`);
  S.setSpaceDiscs([]);
}

// ---------------------------------------------------------------- 5. the dials: the sliders, the console, the copied line
{
  const said = S.tuneSpaceStars({ ours: false, nebula: 9, dazzle: -1, nope: 1 });
  ok(S.SPACE_STARS.ours === 0 && S.SPACE_STARS.nebula === 4 && S.SPACE_STARS.dazzle === 0 && said.some((s: string) => /nope/.test(s)) && said.some((s: string) => /held to 4/.test(s)), `the console's numbers are held to their ranges, a switch takes a yes or no (${said.join('; ')})`);
  S.tuneSpaceStars({ ours: 1, nebula: 1, dazzle: 0 });
  const set = nightDialSet();
  const group = set.groups.find((g: Any) => g.title === 'The stars in space');
  ok(!!group && group.dials.length === 3 && group.dials[0].kind === 'choice' && group.dials[0].get() === 'ours', "the `stars` sliders carry the group: ours or SWG's, the dazzle, the nebula");
  group.dials[0].set("SWG's");
  group.dials[2].set(0.25);
  const line = movedLine(set);
  ok(S.SPACE_STARS.ours === 0 && /^__debug\.stars\(/.test(line) && /space/.test(line), `moved on the sliders, the copied line keeps them: ${line}`);
  resetDials(set);
  ok(S.SPACE_STARS.ours === 1 && S.SPACE_STARS.nebula === 1 && S.SPACE_STARS.dazzle === 0, 'reset, each at its start: ours, the nebula as SWG paints it, no dazzle');
  // the copied line run as he pastes it, into the console's own helper
  let r: Any = null;
  new Function('__debug', line)({ stars: (o: unknown) => (r = starsConsole({ webgpu: true, ours: true, space: true, planet: 'space_endor', night: null }, o as Any)) });
  ok(S.SPACE_STARS.ours === 0 && S.SPACE_STARS.nebula === 0.25 && r.dials.space.nebula === 0.25 && r.why === 'no night made yet for this zone', 'the copied line pasted into the console sets them again (the helper\'s own argument), and a zone with no night says so');
  S.tuneSpaceStars({ ours: 1, nebula: 1, dazzle: 0 });
}

// ---------------------------------------------------------------- 6. the switch off is today's zone (the game hands these over: pinned as text)
{
  const sky = readFileSync(new URL('../../../src/world/sky.ts', import.meta.url), 'utf8');
  const body = sky.slice(sky.indexOf('  spaceSkyOurs(ours: boolean, nebula: number): void {'), sky.indexOf('\n  }\n', sky.indexOf('  spaceSkyOurs(ours: boolean, nebula: number): void {')));
  ok(body.includes('if (!this.data.space) return;') && body.includes('if (ours && this.stars !== null) this.stars.visible = false;') && body.includes('const s = ours ? (nebula > 0 ? nebula : 0) : 1;') && body.includes('if (s === this.nebulaNow || !this.skybox) return;') && /private nebulaNow = 1;/.test(sky), "sky.ts: with ours off SWG's star field is never touched (its frame's own visibility stands) and the nebula's colour is written only where it moved from 1, back to exactly 1");
  ok(/new THREE\.MeshBasicMaterial\(\{ map: tex, side: THREE\.DoubleSide, depthWrite: false, depthTest: false, fog: false \}\)/.test(sky) && !/skybox[^\n]*color\.set\(/.test(sky), "sky.ts: the nebula's faces are white as made (so 1 is today's colour to the bit) and nothing else sets their colour");
  const w = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8');
  ok(w.includes("const spaceNight = GPU.webgpu && skyOurs() && sky.data.space ? this.hangSpaceNight(sky, token) : null;") && w.includes('if (this.skyNight !== null && this.skyAir === null && this.planet.space) this.spaceNightFrame(dt);') && w.includes('sky.spaceSkyOurs(night.group.visible, SPACE_STARS.nebula);'), "world.ts: a zone's night is made on WebGPU under our sky alone, framed after the sky's own frame, and SWG's field is set from whether ours is drawn this very frame");
}

console.log(`\nspaceStars: ${checks} checks passed`);
