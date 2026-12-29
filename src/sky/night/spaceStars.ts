// Each system's own stars and Milky Way in its space zone (pass 3, row 23c; the brief `A:\swg3js\port\SPACE-SKY.md`, the owner's
// "I love our space look from the ground during night -- the stars and the milky way. Is there a clean way to bring those to each
// planet's space map?" of 3 December). The zone's night is the ground's own (`nightGpu.ts`: the same catalogue, the same bake,
// the same cards and band, `NightMake.space`); what this module adds is which system a zone's sky is, the one frame both stand
// in, the eye where there is no air, and the dials.
//
// **One frame.** The system's frame is the space frame: a zone's scene axes are the galaxy map's own (+Y the galactic north, +X
// and +Z the map's east and south, as `systemPlace` lays them), so a star of the catalogue at the map's direction `g` stands at
// `g` in its zone, and the band's bake is read at the pixel's own direction. A world's ground sky is that frame turned by the
// world's spin and tilt (`skyTurn.ts`: `tiltFrameInto` its tilt, `nightFrameInto` or `celestialFrameInto` its spin), the matrix
// the ground's night writes as its `frame` each frame (`F`): a star seen from the ground at `F · g` stands in space at
// `Fᵀ · (F · g) = g`, the ground's turn undone (`spaceStars.test.ts` holds it for Endor, Tatooine and Kessel).
//
// **No air.** No twinkle, no towns' glow, no sky behind a star, no transmittance, no overcast and no day: stars against black.
//
// **The eye.** Space's picture is shown at one steady exposure (`SPACE_EYE`, the owner's dial: 3 stops, set so a lit planet
// reads), far under what the eye opens to in the dark (the eye's curve at its low end, some 15.7 stops), so the stars at their
// physical light would never show there. The eye's own adaptation stands in for it: the view's light as the card's eye meters
// a scene (`spaceStarsRun`: the black of space, each lit body and the sun's disc as shares of the view at their luminance, the
// sun's veil over all of it, their log mean between the eye's own percentiles), through the eye's own curve (`kneeInto`, the
// card's rule) and eased at its own rates, gives the stops a real eye would stand at; the stars and the band are drawn that
// many stops over the steady exposure (`gain`), and only those a dark-adapted eye sees against that light (Schaefer's limit,
// `limitingMag`, plus the night's `seeing`). How much of the lit light the eye takes in is the owner's dial (`dazzle`), and it
// starts at none: the eye stays as open as on the darkest night whatever is in view, so the stars are all there beside a sunlit
// planet. At 1 it is a real eye's: open while it looks away from everything lit, shut by the sun on the screen or a lit planet
// filling half of it.
//
// Pure: no three, no DOM. `spaceStarsRun` reads kept fields and writes kept fields: what a frame calls, allocating nothing.
import { systemOf } from '../../data/galaxy.ts';
import type { DialGroup, NumberDial, ChoiceDial } from '../../ui/dials.ts';
import { EYE_LIGHTS } from '../eyeLights.ts';
import { EK, EYE_FIXED, EYE_TUNE, kneeInto } from '../exposure/eyeMath.ts';
import { EYE_IN, SPACE_EYE } from '../exposure/eyeRun.ts';
import { SUN_LUX } from './galaxyDensity.ts';
import { nightPlaceOf } from './nightPlace.ts';
import { LIMIT_K } from './starCatalogue.ts';

/**
 * The owner's dials (a start each, with its reason; his to move, on the `stars` sliders and `__debug.stars({ space })`):
 *   - `ours` 1: the zone's own system's stars and band drawn, SWG's star field not (0: SWG's star field);
 *   - `nebula` 1: SWG's nebula skybox's strength under them, 1 as SWG paints it (it stays, drawn with them), 0 none;
 *   - `dazzle` 0: the lit light the eye takes in, over a real eye's: 0 never dazzled (the darkest night's sky whatever is in
 *     view; the owner's word: the stars disappear too easily at anything else), 1 a real eye's (the sun on the screen, or a lit
 *     planet filling half of it, hides every star, as in every picture taken in orbit). Its effect is by orders of light, so
 *     the useful range is small: 0.001 keeps a thousandth.
 */
export const SPACE_STARS = { ours: 1, nebula: 1, dazzle: 0 };

/** The ranges every number of `tuneSpaceStars` is held to (the sliders' and the console's alike). */
export const SPACE_STARS_RANGE = { ours: [0, 1], nebula: [0, 4], dazzle: [0, 1] } as const;

/**
 * What is not a dial:
 *   - `albedo` 0.3: a planet's whole light back (a world's middle: a forest moon's 0.15, a desert's 0.4, snow's 0.8), its lit
 *     face's luminance the sun's `albedo / π` of it;
 *   - `margin` 10 degrees: how far past the picture's edge the sun or a body still lights the eye, its share falling to nought
 *     across it (the eye's field is wider than the screen; past that, the brow and a canopy's frame shade it);
 *   - `sunRadius` 0.267 degrees: the sun's disc, so its share of the view is its true one (its light whole whatever SWG's
 *     picture's size);
 *   - `veil` 10: Stiles and Holladay's veiling glare, `10 E / θ²` candelas a square metre for `E` lux at the eye from a source
 *     `θ` degrees off the line of sight (θ held to a degree at least): the sun's light scattered in the eye lies over all it
 *     sees, which is what hides the stars beside a sunlit view;
 *   - `most` 32: the zone's bodies counted (SWG's busiest zone hangs nine; one with its whole star system hung round them, twenty).
 */
export const SPACE_STARS_FIXED = { albedo: 0.3, margin: (10 * Math.PI) / 180, sunRadius: (0.267 * Math.PI) / 180, veil: 10, most: 32 } as const;

/** The zone's bodies hung on its sky (`World.loadSpaceBodies`' discs): each direction, its angular radius and solid angle. */
export const SPACE_DISCS = {
  count: 0,
  dir: new Float64Array(SPACE_STARS_FIXED.most * 3),
  radius: new Float64Array(SPACE_STARS_FIXED.most),
  solid: new Float64Array(SPACE_STARS_FIXED.most),
};

/** The discs set once a zone's bodies hang (not a frame's work): each direction (unit) and the cosine of its half angle. */
export function setSpaceDiscs(discs: readonly { readonly dir: { x: number; y: number; z: number }; readonly cos: number }[]): void {
  const D = SPACE_DISCS;
  const n = Math.min(discs.length, SPACE_STARS_FIXED.most);
  for (let i = 0; i < n; i++) {
    const d = discs[i];
    D.dir[i * 3] = d.dir.x;
    D.dir[i * 3 + 1] = d.dir.y;
    D.dir[i * 3 + 2] = d.dir.z;
    const c = d.cos < -1 ? -1 : d.cos > 1 ? 1 : d.cos;
    D.radius[i] = Math.acos(c);
    D.solid[i] = 2 * Math.PI * (1 - c);
  }
  D.count = n;
}

/**
 * What the world writes before `spaceStarsRun` each frame (never handed across the call): the camera's axes (right, up and
 * forward, unit, in the zone's frame), the half-angles' tangents of its view, the way toward the zone's sun (its main light),
 * the light the sun gives at the top of an air in the scene's units (`AIR_UNITS.scene`) and the frame's seconds. Behind a
 * loading screen (the eye's own `EYE_IN.loading`) the eye is taken at once, as the card's is.
 */
export const SPACE_STARS_IN = {
  rx: 1.5,
  ry: 0.5,
  rz: 0.5,
  ux: 0.5,
  uy: 1.5,
  uz: 0.5,
  fx: 0.5,
  fy: 0.5,
  fz: -1.5,
  tanX: 0.5,
  tanY: 0.5,
  sx: 0.5,
  sy: 0.5,
  sz: -1.5,
  sun: 1.5,
  dt: 0.016,
  /** What the world's shadow leaves of the sun where a zone hangs in true orbit; one everywhere else (a hair under it here: a fraction from the start). */
  left: 1 - 2 ** -52,
};

/**
 * What the run answers (kept, written in place): the view's metered mean (log2 of the scene's units) and the eye's target and
 * eased stops; the eased mean; the stars' and the band's gain over their physical light; the light the eye is adapted to in
 * candelas a square metre; the faintest magnitude it sees (before the night's `seeing`); the sun's veil and its share of the
 * view; and the frames run, for the console.
 */
export const SPACE_STARS_OUT = { mean: -26.5, target: 15.5, stops: 15.5, eased: -26.5, gain: 1.5, cd: 0.5, limit: 7.5, veil: 0.5, sunIn: 0.5, frames: 0 };

/** Kept scratch: each region's share of the view and its log2 luminance (the black, the sun's disc, the bodies), and their order. */
const REG_SHARE = new Float64Array(SPACE_STARS_FIXED.most + 2);
const REG_LOG = new Float64Array(SPACE_STARS_FIXED.most + 2);
const REG_ORDER = new Int32Array(SPACE_STARS_FIXED.most + 2);
/** Kept scratch: `shareInView`'s answer (a number handed back from a call is a number made). */
const SHARE = new Float64Array(1);
/** Kept scratch: the dials and the eye's numbers as this frame's run read them (`spaceStarsRun`'s first lines). */
const KEPT = new Float64Array(9);

/**
 * The share of a source in the view with the glare's margin, into `SHARE[0]`: wholly in it when its disc of angular radius `r`
 * lies inside the view's half-angles (`hx`, `hy`), none when it stands `margin` past the edge, straight between; `x`, `y`, `z`
 * its direction in the camera's axes (z forward). Each axis's angle off the view's middle less its half-angle, the larger of the two.
 */
function shareInView(x: number, y: number, z: number, r: number, hx: number, hy: number): void {
  const ax = Math.atan2(x < 0 ? -x : x, z) - hx;
  const ay = Math.atan2(y < 0 ? -y : y, z) - hy;
  const off = ax > ay ? ax : ay;
  const m = SPACE_STARS_FIXED.margin;
  const s = (r + m - off) / (2 * r + m);
  SHARE[0] = s < 0 ? 0 : s > 1 ? 1 : s;
}

/**
 * Once a frame in a space zone with our stars: the view metered as the card's eye meters a scene, the eye's stops from its own
 * curve, eased at its own rates, and what the stars and the band take from it (`SPACE_STARS_OUT`). Reads `SPACE_STARS_IN`,
 * `SPACE_DISCS` and the dials; writes kept fields alone.
 */
export function spaceStarsRun(): void {
  const I = SPACE_STARS_IN;
  const O = SPACE_STARS_OUT;
  const F = SPACE_STARS_FIXED;
  const D = SPACE_DISCS;
  // The dials and the eye's numbers read once into a kept array (a field of another module's record read straight into a
  // choice between two numbers made a number a region in node: `testing.md`).
  const K = KEPT;
  K[0] = SPACE_STARS.dazzle;
  K[1] = EYE_LIGHTS.top;
  K[2] = EYE_FIXED.bottom;
  K[3] = EYE_FIXED.minLog;
  K[4] = EYE_TUNE.intoLight;
  K[5] = EYE_TUNE.intoDark;
  K[6] = SPACE_EYE.stops;
  K[7] = I.sun;
  K[8] = I.left;
  const E = K[7] > 0 ? K[7] : 1e-30;
  const dz = K[0] > 0 ? K[0] : 0;
  const hx = Math.atan(I.tanX > 0 ? I.tanX : 1e-6);
  const hy = Math.atan(I.tanY > 0 ? I.tanY : 1e-6);
  // The view's solid angle (a rectangular pyramid's: 4 asin(sin a sin b)).
  const view = 4 * Math.asin(Math.sin(hx) * Math.sin(hy));
  // The sun in the camera's axes, its share of the view and its veil over everything seen (Stiles and Holladay, at the view's
  // middle: the eye looks where the camera looks), in the scene's units.
  const sx = I.sx * I.rx + I.sy * I.ry + I.sz * I.rz;
  const sy = I.sx * I.ux + I.sy * I.uy + I.sz * I.uz;
  const sz = I.sx * I.fx + I.sy * I.fy + I.sz * I.fz;
  shareInView(sx, sy, sz, F.sunRadius, hx, hy);
  // (a sun behind the world an orbit goes round lights no eye; the bodies in its light still do)
  const sunIn = SHARE[0] * K[8];
  const cosC = sz < -1 ? -1 : sz > 1 ? 1 : sz;
  let deg = (Math.acos(cosC) * 180) / Math.PI;
  if (deg < 1) deg = 1;
  const veil = (dz * sunIn * F.veil * E) / (deg * deg);
  // The regions: the sun's disc (its whole light over its true disc), each lit body (its lit share of the albedo's light), and
  // the black of space between them, every one under the veil; shares of the view, held to the view's whole.
  const sunSolid = 2 * Math.PI * (1 - Math.cos(F.sunRadius));
  let n = 0;
  let used = 0;
  {
    const a = (sunIn * sunSolid) / view;
    REG_SHARE[n] = a;
    REG_LOG[n] = Math.log2((dz * E) / sunSolid + veil + 1e-30);
    used += a;
    n++;
  }
  for (let i = 0; i < D.count; i++) {
    const bx = D.dir[i * 3];
    const by = D.dir[i * 3 + 1];
    const bz = D.dir[i * 3 + 2];
    const x = bx * I.rx + by * I.ry + bz * I.rz;
    const y = bx * I.ux + by * I.uy + bz * I.uz;
    const z = bx * I.fx + by * I.fy + bz * I.fz;
    shareInView(x, y, z, D.radius[i], hx, hy);
    const w = SHARE[0];
    if (w <= 0) continue;
    const solid = w * D.solid[i];
    const a = (solid < view ? solid : view) / view;
    // The visible face's lit share: the sun behind the eye lights it whole, the sun behind the body leaves it new.
    const lit = (1 - (I.sx * bx + I.sy * by + I.sz * bz)) * 0.5;
    REG_SHARE[n] = a;
    REG_LOG[n] = Math.log2((dz * lit * F.albedo * E) / Math.PI + veil + 1e-30);
    used += a;
    n++;
  }
  if (used > 1) {
    for (let i = 0; i < n; i++) REG_SHARE[i] /= used;
    used = 1;
  }
  REG_SHARE[n] = 1 - used;
  const floor = K[3];
  const blackLog = Math.log2(veil + 1e-30);
  REG_LOG[n] = blackLog > floor ? blackLog : floor;
  n++;
  for (let i = 0; i < n; i++) {
    if (REG_LOG[i] < floor) REG_LOG[i] = floor;
    REG_ORDER[i] = i;
  }
  // The darkest first (an insertion sort over a dozen: nothing made).
  for (let i = 1; i < n; i++) {
    const k = REG_ORDER[i];
    const l = REG_LOG[k];
    let j = i - 1;
    while (j >= 0 && REG_LOG[REG_ORDER[j]] > l) {
      REG_ORDER[j + 1] = REG_ORDER[j];
      j--;
    }
    REG_ORDER[j + 1] = k;
  }
  // The card's own metering (`percentileMean`): the mean log between the bottom and the top percentile of the view.
  const lo = K[2];
  const top = K[1] > lo ? K[1] : lo;
  let cum = 0;
  let sum = 0;
  let wt = 0;
  for (let i = 0; i < n; i++) {
    const k = REG_ORDER[i];
    const a0 = cum < lo ? lo : cum > top ? top : cum;
    const c = cum + REG_SHARE[k];
    const b0 = c < lo ? lo : c > top ? top : c;
    const part = b0 - a0;
    sum += part * REG_LOG[k];
    wt += part;
    cum = c;
  }
  const mean = wt > 0 ? sum / wt : floor;
  // The eye's curve (the card's rule), then its ease at its own rates; taken at once behind a loading screen.
  EK[0] = mean;
  kneeInto();
  const target = EK[1];
  if (EYE_IN.loading || O.frames === 0) {
    O.stops = target;
    O.eased = mean;
  } else {
    const dt = I.dt > 0 ? (I.dt < 0.25 ? I.dt : 0.25) : 0;
    const rate = target < O.stops ? K[4] : K[5];
    const k = 1 - Math.exp(-dt * rate);
    O.stops += (target - O.stops) * k;
    O.eased += (mean - O.eased) * k;
  }
  O.mean = mean;
  O.target = target;
  O.veil = veil;
  O.sunIn = sunIn;
  // The stars and the band drawn the eye's stops over the steady exposure, and seen to the limit a dark-adapted eye has against
  // the light it is adapted to (the floor's own light taken off, so the dark of space is nought: Schaefer's 7.93; the night's
  // `seeing` is added where the night writes its look). The constant is the ground cards' own (`LIMIT_K`, `nightGpu.ts`' `limit`).
  O.gain = Math.pow(2, O.stops - K[6]);
  const lit = Math.pow(2, O.eased) - Math.pow(2, floor);
  O.cd = ((lit > 0 ? lit : 0) * SUN_LUX) / E;
  O.limit = 7.93 - 5 * Math.log10(LIMIT_K * Math.sqrt(O.cd) + 1);
  O.frames++;
}

/** Set the space dials from the console's argument (`{ ours, nebula, dazzle }`), each held to its range; words for anything held or refused. */
export function tuneSpaceStars(o: unknown): string[] {
  if (!o || typeof o !== 'object') return ['space takes { ours, nebula, dazzle }'];
  const said: string[] = [];
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const r = (SPACE_STARS_RANGE as Record<string, readonly [number, number]>)[k];
    if (!r) {
      said.push(`space.${k}: no such dial (ours, nebula, dazzle)`);
      continue;
    }
    // the switch also takes its slider's own words (the copied line's), ours or SWG's
    const word = typeof v === 'string' ? v.trim().toLowerCase() : '';
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : k === 'ours' && word === 'ours' ? 1 : k === 'ours' && word.startsWith('swg') ? 0 : Number(v);
    if (!Number.isFinite(n)) {
      said.push(`space.${k}: not a number`);
      continue;
    }
    const h = n < r[0] ? r[0] : n > r[1] ? r[1] : n;
    if (h !== n) said.push(`space.${k}: held to ${h}`);
    (SPACE_STARS as Record<string, number>)[k] = k === 'ours' ? (h >= 0.5 ? 1 : 0) : h;
  }
  return said;
}

/** The space dials' group on the `stars` sliders (each set through `tuneSpaceStars`, as `__debug.stars({ space })` sets it). */
export function spaceStarsGroup(): DialGroup {
  const num = (k: 'nebula' | 'dazzle', label: string, step: number, unit: string, note: string): NumberDial => ({
    kind: 'number',
    key: `space.${k}`,
    label,
    note,
    min: SPACE_STARS_RANGE[k][0],
    max: SPACE_STARS_RANGE[k][1],
    step,
    unit,
    get: () => SPACE_STARS[k],
    set: (v) => tuneSpaceStars({ [k]: v }),
  });
  const ours: ChoiceDial = {
    kind: 'choice',
    key: 'space.ours',
    label: 'Stars in space',
    note: "Ours: the zone's own system's stars and Milky Way (the same as from its worlds' ground). SWG's: SWG's star field, the zone exactly as it was.",
    choices: ['ours', "SWG's"],
    get: () => (SPACE_STARS.ours >= 0.5 ? 'ours' : "SWG's"),
    set: (v) => tuneSpaceStars({ ours: v === 'ours' ? 1 : 0 }),
  };
  return {
    title: 'The stars in space',
    note: "A space zone's sky on WebGPU under our sky: its system's own stars and band, as bright as the Star brightness and Milky Way brightness dials set them, with no air. Dazzle says how much a sunlit view hides them.",
    dials: [
      ours,
      num('dazzle', 'Dazzle', 0.001, '×', "How much a sunlit view hides them: the lit light the eye takes in over a real eye's. 0 never. 1 a real eye's (the sun on the screen, or a lit planet filling half of it, hides every star, as in every picture taken in orbit). By orders of light, so 0.001 keeps a thousandth."),
      num('nebula', "SWG's nebula", 0.05, '×', "The strength of SWG's own nebula picture drawn with them: 1 as SWG paints it, 0 none."),
    ],
  };
}

/**
 * Which sky a space zone draws (the one lookup the planet viewer's own zones read, row 23d): the zone's system on the galaxy map
 * (`galaxy.ts`' `zone`; Kessel, Ord Mantell and Deep Space are systems of their own there), its stars' key and its place worked
 * as the map's numbers stand, and the ground world it is the orbit of (null for a system that is only its zone). A zone of no
 * system (a world of no place) takes a place of its own name's seed as any such world does (`nightPlaceOf`), so a system's ground
 * and its zone always resolve to one key and one place.
 */
export function zoneSkyOf(zone: string): { key: string; placeOf: () => { x: number; y: number; z: number }; system: string | null; world: string | null } {
  const sys = systemOf(zone);
  const at = nightPlaceOf(zone);
  const world = sys ? (sys.worlds.find((w) => w.planet !== zone && !w.planet.startsWith('space_'))?.planet ?? null) : null;
  return { key: at.key, placeOf: at.placeOf, system: sys ? sys.id : null, world };
}
