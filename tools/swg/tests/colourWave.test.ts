// The colour wave (the GPU port's pass 3, W1 of the voxel study's corrected plan): the owner's answers of 29 November as the
// game's own code runs them under node, against the code the wave was cut from (12fefcb, written out of git and run beside
// the tree's):
//   - **the white balance's window**: `sunNeutral` whole down to `neutralFrom` (10 degrees), gone by `neutralTo` (3), at full
//     strength; at round 2's three values (0.6, 35, 15) the base's share at every sun height;
//   - **the shade**: a third octave of multiple scattering, its base-to-top ramp, the rim added; at round 3's values (none, no
//     ramp, mixed) the base's light functions to the bit;
//   - **a Sun-like star is white**: a 5,778 K star white at a share of 1, the plain black body at 0 to the bit, a red star red
//     and a blue one blue, every reader of a star's colour the one function;
//   - **the air**: the ozone's top at Earth's, the noon hold's floor on the Rayleigh, both all-worlds dials with a world's own,
//     the run fitting again when they or the star's share move; at the base's values (4, none, 0) the base's fit to the bit;
//   - **the fine surface step and the ground's bounce** in the march's graph, and every new dial written into its uniforms.
//   node tools/swg/tests/colourWave.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractOldSrc, REPO } from './airTrees.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The commit the wave was cut from. */
const BASE = '12fefcb';
const OLD = extractOldSrc(BASE);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (root: string, path: string): Promise<Any> => await import(pathToFileURL(join(root, path)).href);
const OL = await load(OLD, 'sky/clouds/cloudLight.ts');
const OS = await load(OLD, 'sky/clouds/cloudShape.ts');
const OM = await load(OLD, 'sky/clouds/cloudMarch.ts');
const OF = await load(OLD, 'sky/air/airFit.ts');
const NL = await load(NEW, 'sky/clouds/cloudLight.ts');
const NSH = await load(NEW, 'sky/clouds/cloudShape.ts');
const NM = await load(NEW, 'sky/clouds/cloudMarch.ts');
const NT = await load(NEW, 'sky/clouds/cloudTune.ts');
const NF = await load(NEW, 'sky/air/airFit.ts');
const NP = await load(NEW, 'sky/air/airParams.ts');
const NS = await load(NEW, 'sky/stars.ts');
const NR = await load(NEW, 'sky/air/airRun.ts');
const NA = await load(NEW, 'sky/air/airApi.ts');
const AIR_FRAME = (): Any => NA.AIR.frame;
const text = (p: string): string => readFileSync(join(REPO, p), 'utf8').replace(/\r\n/g, '\n');

function sameBits(a: ArrayLike<number>, b: ArrayLike<number>, n = Math.max(a.length, b.length)): boolean {
  if (a.length < n || b.length < n) return false;
  for (let i = 0; i < n; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
}

// ---------------------------------------------------------------- 1. the white balance's window
{
  const L = NSH.CLOUD_LOOK;
  ok(L.sunNeutral === 1 && L.neutralFrom === 10 && L.neutralTo === 3, "the white balance starts at his answer: whole (1) down to a 10 degree sun, the sun's own colour by 3");
  const share = (sunDeg: number): number => {
    NM.writeEvolve(NM.CLOUD_U, 100, Math.sin((sunDeg * Math.PI) / 180));
    return NM.CLOUD_U.l11.y;
  };
  ok(share(90) === 1 && share(20.8) === 1 && share(10) === 1 && share(3) === 0 && share(-2) === 0, 'whole at noon, at his 20.8 degree photo and at 10 degrees; none at 3 and below');
  const mid = share(6.5);
  ok(mid > 0.3 && mid < 0.7 && share(3.6) < 0.05 && share(3.6) > 0, `eased between (${mid.toFixed(3)} at 6.5 degrees; ${share(3.6).toFixed(3)} at his 3.6 degree cirrus, the sun's own colour)`);
  // Round 2's three values: the base's share at every sun height (its window's sines were written to three places).
  const keep = { sunNeutral: L.sunNeutral, neutralFrom: L.neutralFrom, neutralTo: L.neutralTo };
  Object.assign(L, { sunNeutral: 0.6, neutralFrom: 35, neutralTo: 15 });
  OS.CLOUD_LOOK.sunNeutral = 0.6;
  let worst = 0;
  for (let y = -0.2; y <= 1.0001; y += 0.01) {
    NM.writeEvolve(NM.CLOUD_U, 100, y);
    OM.writeEvolve(OM.CLOUD_U, 100, y);
    worst = Math.max(worst, Math.abs(NM.CLOUD_U.l11.y - OM.CLOUD_U.l11.y));
    if (NM.CLOUD_U.l11.z !== OM.CLOUD_U.l11.z) worst = Infinity;
  }
  Object.assign(L, keep);
  ok(worst < 3e-3, `at round 2's values (0.6, 35, 15) the share is the base's at every sun height within ${worst.toExponential(1)} (its sines written to three places), the dusk ambient's to the bit`);
}

// ---------------------------------------------------------------- 2. the shade
{
  const look = NL.lightLookNumbers();
  // (The shape rebuild's step 2 removed the switches this wave added, the third octave's share and the rim added or mixed in,
  // keeping the sides it shipped: so the light at round 3's values can no longer be asked for, and `shapeProof.test.ts` holds
  // the kept sides to e5c4fc1's shipped light instead. Round 3's two octaves are still the first two of the four, to the bit.)
  ok(!('octaveThird' in look) && !('rimAdd' in look) && NSH.CLOUD_LOOK.octaveBase === 0.6 && NSH.CLOUD_LOOK.groundBounce === 0.5, 'the shade is the demo\'s: a third octave, the octaves at 0.6 at a base, the rim added (no switch left), half the ground\'s light into a base');
  const oldLook = OL.lightLookNumbers();
  let same = true;
  let n = 0;
  const pN: number[] = [0, 0, 0, 0];
  const pO: number[] = [0, 0, 0];
  const fN: number[] = [0, 0, 0, 0];
  const fO: number[] = [0, 0, 0];
  for (const c of [-1, -0.5, 0, 0.4, 0.9, 0.995, 1]) {
    NL.rayPhasesOf(NL.LIGHT_NUM, look, c, 0, 0.9, pN);
    OL.rayPhasesOf(OL.LIGHT_NUM, oldLook, c, 0, 0.9, pO);
    if (!sameBits(pN, pO, 3)) same = false;
    for (const tau of [0, 0.2, 1, 5, 20, 60]) {
      NL.octaveFallsOf(NL.LIGHT_NUM, look, tau, fN);
      OL.octaveFallsOf(OL.LIGHT_NUM, oldLook, tau, fO);
      if (!sameBits(fN, fO, 3)) same = false;
      n++;
    }
  }
  ok(same, `with no rim the phases and the first three falls are round 3's to the bit (${n} cases): the third octave only adds`);
  const f = NL.octaveFallsOf(NL.LIGHT_NUM, look, 20, [0, 0, 0, 0]);
  const third = look.octaveLight ** 3 * look.octaveGain * Math.exp(-20 * look.octaveExtinction ** 3);
  ok(Math.abs(f[3] - third) < 1e-12 && f[3] > 5 * (f[1] + f[2]), `the third octave carries the deep shade: at an optical depth of 20 it sends ${f[3].toExponential(2)} of the light against the first two's ${(f[1] + f[2]).toExponential(2)}`);
  ok(Math.abs(look.octaveLight ** 3 * look.octaveGain - 0.4991) < 1e-3, "its light at the starts is the demo's third octave's half of the sun (0.55 cubed times 3)");
  const r = NL.octaveFallsOf(NL.LIGHT_NUM, look, 1, [0, 0, 0, 0], 0.6);
  const u = NL.octaveFallsOf(NL.LIGHT_NUM, look, 1, [0, 0, 0, 0]);
  ok(r[0] === u[0] && Math.abs(r[1] / u[1] - 0.6) < 1e-12 && Math.abs(r[3] / u[3] - 0.6) < 1e-12, 'the ramp takes the multiple-scattering octaves (never single scattering) to its share at a base');
  const ph = NL.rayPhasesOf(NL.LIGHT_NUM, look, -0.5, 0.15, 0.9, [0, 0, 0, 0]);
  const body = NL.phaseOf(NL.LIGHT_NUM, look, 1, -0.5);
  ok(ph[0] > body && Math.abs(ph[0] - (body + 0.15 * NL.hgOf(NL.LIGHT_NUM, 0.9, -0.5))) < 1e-12, "the rim added: a lit face keeps its whole body light away from the sun and the rim comes on top");
}

// ---------------------------------------------------------------- 3. a Sun-like star is white
{
  ok(NS.STAR_WHITE.share === 1 && NS.STAR_WHITE_KELVIN === 5778, 'a Sun-like star is white to start (share 1), the white balance set on 5,778 K');
  const c = [0, 0, 0];
  NS.starLinear(5778, c);
  ok(Math.abs(c[0] - 1) < 1e-4 && Math.abs(c[1] - 1) < 1e-4 && Math.abs(c[2] - 1) < 1e-4, `a 5,778 K star is white (${c.map((x) => x.toFixed(4)).join(', ')})`);
  const lum = (v: number[]): number => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  const red = [0, 0, 0];
  const blue = [0, 0, 0];
  NS.starLinear(3000, red);
  NS.starLinear(9500, blue);
  ok(red[0] > red[1] && red[1] > red[2] && blue[2] > blue[1] && blue[2] > blue[0] && Math.abs(lum(red) - 1) < 1e-12 && Math.abs(lum(blue) - 1) < 1e-12, `a red dwarf still reads red (${red.map((x) => x.toFixed(2)).join(', ')}), a blue star blue (${blue.map((x) => x.toFixed(2)).join(', ')}), each at a luminance of 1`);
  NS.STAR_WHITE.share = 0;
  let plain = true;
  for (const k of [1200, 3000, 4400, 5778, 6400, 9500, 30000]) {
    const a = [0, 0, 0];
    const b = [0, 0, 0];
    NS.starLinear(k, a);
    NS.kelvinToLinear(k, b);
    if (!sameBits(a, b)) plain = false;
  }
  NS.STAR_WHITE.share = 1;
  ok(plain, 'at a share of 0 it is the plain black body to the bit (the base)');
  const params = text('src/sky/air/airParams.ts');
  const run = text('src/sky/air/airRun.ts');
  const cat = text('src/sky/night/starCatalogue.ts');
  ok(/export function setStar[\s\S]{0,200}starLinear\(star\.kelvin, starRgb\);/.test(params) && /starLinear\(second\.kelvin, c\);/.test(run) && /starLinear\(Math\.exp\(lo \+/.test(cat) && !/kelvinToLinear\(/.test(run + cat), "every star the air and the night take is the one function's: the record's sun (land, sky, clouds, the bodies' light), Tatooine's second, the night's catalogue");
  ok(/kelvinToLinear\(k, c\)/.test(text('src/sky/stars.ts')) && /blackBody\(pick\('glowKelvin'\)/.test(text('src/sky/look/airProfile.js')), "while a colour read back to a temperature (the viewer's star colour) and the black bodies that are not stars (the lava's glow) keep the plain black body");
}

// ---------------------------------------------------------------- 4. the air: the ozone's top and the noon hold's floor
{
  ok(NP.AIR_OZONE.max === 1 && NF.OZONE_MAX === 1 && NP.AIR_RAYLEIGH.floor === 0.6 && NF.RAYLEIGH_FLOOR === 0.6, "the ozone's top starts at Earth's (1) and the noon hold's floor at 0.6 of Earth's Rayleigh, all worlds");
  const lumRay = (r: Float64Array): number => NP.LUMA_R * r[NP.F.rayR] + NP.LUMA_G * r[NP.F.rayG] + NP.LUMA_B * r[NP.F.rayB];
  const earth = NP.LUMA_R * NP.EARTH.rayleigh[0] + NP.LUMA_G * NP.EARTH.rayleigh[1] + NP.LUMA_B * NP.EARTH.rayleigh[2];
  const noonEl = (67.5 * Math.PI) / 180;
  const held = (floor: number): { k: number; noon: number; target: number } => {
    const rec = NP.worldRecord('naboo');
    NP.setVisibility(rec, 40);
    const target = NF.noonSunLuminance(rec, noonEl);
    rec[NP.F.ozR] *= 4;
    rec[NP.F.ozG] *= 4;
    rec[NP.F.ozB] *= 4;
    NF.holdNoonSun(rec, target, noonEl, floor);
    return { k: lumRay(rec) / earth, noon: NF.noonSunLuminance(rec, noonEl), target };
  };
  const free = held(0);
  const floored = held(0.6);
  ok(free.k < 0.6 && Math.abs(free.noon - free.target) / free.target < 1e-6, `with no floor the hold thins the Rayleigh to ${free.k.toFixed(3)} of Earth's to give the four-times ozone's light back`);
  ok(Math.abs(floored.k - 0.6) < 1e-9 && floored.noon < floored.target, `with the floor it stops at 0.6 of Earth's (${floored.k.toFixed(4)}), the noon let go ${(100 * (1 - floored.noon / floored.target)).toFixed(1)}% dimmer`);
  // At the base's values (the top 4, no floor, the plain star) the tree's fit is the base's to the bit.
  const ramp = (c: [number, number, number]): string => {
    const b = new Uint8Array(256 * 8 * 4);
    for (let i = 0; i < b.length; i += 4) {
      b[i] = c[0];
      b[i + 1] = c[1];
      b[i + 2] = c[2];
      b[i + 3] = 164;
    }
    return Buffer.from(b).toString('base64');
  };
  let same = true;
  for (const id of ['tatooine', 'naboo', 'endor']) {
    const sky = { planet: id, sunElevationDegrees: 67.5, blocks: [{ name: 'global', weatherIndex: 0, ramp: { rows: 8, rgba: ramp([90, 150, 240]) }, fog: { enabled: true, min: 0.0004, max: 0.0008 } }] };
    const a = OF.fitReply({ id: 1, sky, visibilityKm: 40, gradients: {}, ozoneMax: 4 });
    const b = NF.fitReply({ id: 1, sky, visibilityKm: 40, gradients: {}, ozoneMax: 4, rayleighFloor: 0, starWhite: 0 });
    for (let i = 0; i < a.records.length; i++) if (!sameBits(a.records[i], b.records[i], 28) || !sameBits(a.psis[i], b.psis[i])) same = false;
  }
  NS.STAR_WHITE.share = 1;
  ok(same, "at the base's values (the top 4, no floor, the plain black body) the worker's fit is the base's to the bit");
  // The dials: all worlds and a world's own, held to their ranges, each stepping the count the run reads.
  const v0 = NP.AIR_DIAL_STATE.version;
  ok(NP.tuneAirDials({ all: { rayleighFloor: 0.4, starWhite: 0.5 } }).length === 0 && NP.AIR_RAYLEIGH.floor === 0.4 && NS.STAR_WHITE.share === 0.5 && NP.AIR_DIAL_STATE.version > v0, 'the all-worlds floor and the star\'s share are dials of the air\'s `all` row');
  NP.tuneAirDials({ naboo: { rayleighFloor: 0.05 } });
  ok(NP.rayleighFloorOf('naboo') === 0.05 && NP.rayleighFloorOf('tatooine') === 0.4, "a world's own floor wins for that world alone (nought: the all-worlds one)");
  ok(NP.tuneAirDials({ all: { starWhite: 3, rayleighFloor: -1 } }).length === 2 && NS.STAR_WHITE.share === 1 && NP.AIR_RAYLEIGH.floor === 0.05, 'held to their ranges');
  NP.tuneAirDials({ all: { rayleighFloor: 0.6, starWhite: 1 }, naboo: { rayleighFloor: 0 } });
  // The run fits again when the floor or the star's share moves, and lays the base record's sun again at once.
  const run = new NR.AirRun('tatooine', { sunElevationDegrees: 67.5, blocks: [] }, (f: string) => f);
  let asked = 0;
  (run as Any).ask = () => void asked++;
  const THREE = await import('three');
  const day: Any = { sunDir: new THREE.Vector3(0, 0.9, 0.43).normalize(), moonDir: new THREE.Vector3(0, -0.9, -0.43).normalize(), isDay: true };
  const mix: Any = { mixLength: 0, mixBlock: () => null, mixWeights: new Float64Array(4) };
  const Lt: Any = { main: new THREE.Color(), mainScale: 1, ambient: new THREE.Color(), ambientScale: 1, bounce: new THREE.Color(), bounceScale: 1, fill: new THREE.Color(), fillScale: 1, fog: new THREE.Color(), fogDensity: 0.01, clear: new THREE.Color() };
  const frame = (): void => run.frame(day, mix, Lt);
  const sunR = (): number => (run as Any).base[NP.F.sunR];
  const white = sunR();
  frame();
  const a0 = asked;
  NP.tuneAirDials({ tatooine: { rayleighFloor: 0.3 } });
  frame();
  const a1 = asked - a0;
  NP.tuneAirDials({ all: { starWhite: 0 } });
  frame();
  const a2 = asked - a0;
  const plainR = sunR();
  NP.tuneAirDials({ all: { starWhite: 1 }, tatooine: { rayleighFloor: 0 } });
  ok(a1 === 1 && a2 === 2 && plainR !== white, `a moved floor and a moved white share each fit the world again (${a2} asks), the base record's sun laid again at once (red ${white.toFixed(4)} to ${plainR.toFixed(4)})`);
  ok(Object.is(AIR_FRAME().ground.r, (run as Any).twin.record[NP.F.groundR]), "the frame record carries the ground's albedo of the record in force");
  const air = text('src/sky/air/airRun.ts');
  ok(/rayleighFloor: this\.floorSet, starWhite: this\.whiteSet/.test(air) && /f\.ground\.r = rec\[F\.groundR\];/.test(air), "the worker is handed the world's floor and the star's share, and the frame record carries the ground's albedo for the clouds");
}

// ---------------------------------------------------------------- 5. the fine surface step and the ground's bounce in the graph
{
  const T = NT.CLOUD_TUNE;
  ok(T.surfaceSteps === 3 && T.surfaceStep === 25 && T.surfaceReach === 6000 && T.surfaceDepth === 0, 'the fine surface step starts at three short steps of at most 25 m within 6 km, ending at the cloud\'s edge');
  const u = NM.CLOUD_U;
  NM.writeDials(u);
  const L = NSH.CLOUD_LOOK;
  ok(u.l13.y === L.octaveBase && u.l13.w === L.groundBounce && u.t6.x === 3 && u.t6.y === 25 && u.t6.z === 6000 && u.t6.w === 0, 'every dial of the wave still standing is written into its uniform each frame (l13.x and l13.z, the switches removed in the shape rebuild\'s step 2, are free)');
  const m = text('src/sky/clouds/cloudMarch.ts');
  // Pass 3, W2a: the walk is now an edge search then the skin (`noFur.test.ts` holds the search); W1's walk is its `edgeSearch` 0.
  // Pass 3, W2b: the colour wave's chain kept as it was (part A's checker: the chain split in two cost flight with nothing new
  // running); the straddling step's own search runs at the head of the lit branch (`cloudBands.test.ts`).
  ok(/const surf = T6\.x\.greaterThan\(0\.5\)\.and\(sfOn\.lessThan\(0\.5\)\)\.and\(sfWas\.greaterThan\(0\.5\)\)\.and\(sig\.greaterThan\(1e-7\)\)\.and\(tm\.lessThan\(T6\.z\)\)/.test(m), 'a sample that meets cloud after an empty one at the distance step, within the reach, starts the walk');
  ok(/const from = select\(searching, ea, max\(tm\.sub\(len\.mul\(T6\.x\)\), sfLast\)\);/.test(m) && /t\.assign\(from\.sub\(ds\)\);/.test(m) && /select\(sfOn\.greaterThan\(0\.5\), sfDs, ds0\)/.test(m), 'it walks from the edge found (or, with no search, back over the stretch since the last empty sample, never behind it), in short steps');
  ok(/const sfWas = select\(tEnter\.greaterThan\(0\.5\), float\(1\), float\(0\)\)/.test(m) && /sfLast\.assign\(next\);\n\s*sfWas\.assign\(1\);/.test(m), "armed at a band's edge (a deck's flat base), never where the camera stands inside a band (flight mode's cost)");
  ok(/cs\.greaterThanEqual\(steps\.add\(sfSpent\)\)/.test(m) && /sfSpent\.addAssign\(int\(T6\.x\)\);/.test(m), "the steps it takes are added to the ray's own, so a ray reaches as far as before");
  ok(/Copyright \(c\) 2026 Pranshul Chandhok/.test(m), "the open game's step back it is adapted from is credited with its notice (MIT)");
  // (Step 2's part A: the reach is a sampling length, the clouds' one scale times its own, `sc`.)
  // (The flight flip of 4 December writes its way between them: `writeWayInto`, the budget and the skip by flight mode.)
  ok(T.surfaceFlight === 0 && /CLOUD_FLIGHT\.on = flying;\n(\s*\/\/[^\n]*\n|\s*const sc = CLOUD_SCALE\[0\];\n|\s*writeWayInto\(u, flying\);\n)*\s*u\.t6\.z = sc \* \(flying \? CLOUD_TUNE\.surfaceFlight : CLOUD_TUNE\.surfaceReach\);/.test(m), "in flight mode the walk's reach is its own dial, off to start (flight over Mos Eisley went over High's 2.0 ms with it)");
  // (The shape proof: the height share is `dY`, read out of the density's packed y, the light's depth beside it.)
  ok(/const dY = fract\(d\.y\)\.toVar\('swgCloudHwP'\);/.test(m) && /octaveFallsOf\(LIGHT_NODE, look, tau, \[0, 0, 0, 0\], mix\(L13\.y, float\(1\), dY\)\)/.test(m) && /add\(bounce\.mul\(float\(1\)\.sub\(dY\)\)\)/.test(m), "the march takes the octaves' ramp up the layer and the ground's bounce fading to its top");
  ok(/const gr = AIR\.frame\.ground;/.test(m), "the ground's albedo the bounce takes is the air record's in force");
}

console.log(`\n${checks} checks passed`);
