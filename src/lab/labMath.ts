// The cloud lab's numbers (pass 3, the shape rebuild's wave 1): the types it stands alone, the cameras and lights it frames
// a cloud with, the quality it draws at, the view it writes in the cloud bench's own form, and what it keeps between
// sessions. Pure: no DOM, nothing of the game's running state, so the node test runs every piece as the lab does.
//
// The lab itself (`cloudLab.ts`) draws nothing of its own: every picture is the game's, through the game's own cloud code.
// These numbers only say where the camera stands, which hour the sky is held at, which layer is laid and which of the
// march's dials move.

import { SHEET_LOOK, SHEET_MOST, SHEET_SHAPES, type SheetLookKey } from '../sky/clouds/cirrusSheet.ts';
import { recipeCoverOfCut } from '../sky/clouds/cloudRecipe.ts';
import { SHEET_TYPES, SK, baseOf, clearSheetBase, setSheetBase } from '../sky/clouds/cloudSheets.ts';
import { stepDecimals } from '../ui/dials.ts';

/** A type laid alone, as the shape proof's eleven type views lay it (`tools/swg/bench/clouds/views.json`'s `type-*`). */
export interface LabType {
  type: string;
  /** Its base and thickness, metres, and its cover, as the bench's view of it. */
  base: number;
  thickness: number;
  cover: number;
  /** A word for the panel. */
  label: string;
}

/** The eleven types, in the doc's order, each at the layer its bench view lays (the "type alone" lines of the review). */
export const LAB_TYPES: readonly LabType[] = [
  { type: 'cumulus', label: 'Cumulus', base: 1000, thickness: 1500, cover: 0.35 },
  { type: 'towering', label: 'Towering', base: 1000, thickness: 4500, cover: 0.3 },
  { type: 'cumulonimbus', label: 'Storm', base: 800, thickness: 9000, cover: 0.3 },
  { type: 'stratocumulus', label: 'Stratocu', base: 800, thickness: 700, cover: 0.6 },
  { type: 'stratus', label: 'Stratus', base: 300, thickness: 500, cover: 0.7 },
  { type: 'nimbostratus', label: 'Nimbostr', base: 600, thickness: 3000, cover: 0.8 },
  { type: 'altocumulus', label: 'Altocu', base: 3500, thickness: 600, cover: 0.5 },
  { type: 'altostratus', label: 'Altostr', base: 3500, thickness: 1500, cover: 0.7 },
  { type: 'cirrus', label: 'Cirrus', base: 8000, thickness: 1500, cover: 0.4 },
  { type: 'cirrocumulus', label: 'Cirrocu', base: 7500, thickness: 500, cover: 0.5 },
  { type: 'cirrostratus', label: 'Cirrostr', base: 8000, thickness: 1000, cover: 0.6 },
];

export function labTypeOf(type: string): LabType {
  return LAB_TYPES.find((t) => t.type === type) ?? LAB_TYPES[0];
}

/**
 * The cut's presets (the one model, after the method of the 2016 Stingray clouds plugin and post): each sets every dial of the cut
 * to its start (`RECIPE_START`) and then its own (`recipe`), lays its layer (its types, with their shares and the mix's patch size
 * where it mixes several; its own `base` and `thickness` over the world's ground, where his stood over a flat sea level) at its
 * cover, framed as the field. His sky is the anchor; Single clouds and Towers are ours, each start with its reason in its note.
 */
export interface LabRecipePreset {
  id: string;
  label: string;
  note: string;
  /** The cut's dials the preset sets on top of their starts. */
  recipe: Readonly<Record<string, number>>;
  /**
   * The layer: its types (the first is the type the panel lights; more than one is a mix laid in patches by the map's mix noise),
   * each type's share and the mix's patch size (metres) where it mixes, and its base and thickness (metres over the ground).
   */
  layer: { types: readonly string[]; shares?: readonly number[]; mixScale?: number; base: number; thickness: number };
  /** The layer's cover (0 to 1). */
  cover: number;
  /** How the preset is framed: the field (its start), or one cloud (the role swap's Single clouds, toward the nearest the cut draws). */
  subject?: 'one' | 'field';
}

/** His sky's cover: the one whose calibrated cut at his dilation (0.3) is his own (1.2 × 0.35 − 0.3 = 0.12). */
export const HIS_SKY_COVER = recipeCoverOfCut(0.12, 0.3);

export const LAB_RECIPE_PRESETS: readonly LabRecipePreset[] = [
  {
    id: 'his-sky',
    label: 'His sky',
    // Groups gather the cover 1 here (its start is nought): at a whole cover the cascade's groups move a place's cover by a few
    // thousandths, and near a whole cover the calibrated cut is steep (a thousandth of cover moves it about a hundredth), so this
    // keeps His sky the very sky the build before the role swap drew (its cover gathered by the groups) rather than a slightly
    // thicker or thinner one; his sky is near-uniform either way.
    note: "his own sky, the anchor: every dial at its start but Towers raise 0 and Bases from the map 0 (his: every column the whole layer on one flat base; the heaps draw nothing) and Groups gather the cover 1 (the cover the build before laid: at a whole cover the groups move it by thousandths), cumulus at his 1,500 to 5,000 m at the cover whose cut is his own at his coverage 0.35",
    recipe: { heapsDraw: 0, groupsGather: 1, towersRaise: 0, baseFromMap: 0 },
    layer: { types: ['cumulus'], base: 1500, thickness: 3500 },
    cover: HIS_SKY_COVER,
  },
  {
    // Ours (the role swap): single clouds come from a low Cover, as in his: only the noise's highest crests clear the cut, each
    // standing alone. A fair cumulus at its own layer (1,000 m up, 1,500 m deep, as the review's type view laid it) at a cover of
    // 0.15: about one place in seven passes the cut at a column's middle before the carving, so the clouds are the red's highest
    // crests some 4 km apart (his Perlin's features) with sky between them; 0.12 leaves some views empty, 0.2 begins to join
    // them. Every dial at its start (the heaps drawing nothing), framed toward the nearest cloud the cut draws (`subject` one).
    id: 'single',
    label: 'Single clouds',
    note: "ours: a fair cumulus at its own layer (1,000 m up, 1,500 m deep) at a low cover (0.15), so only the noise's highest crests clear the cut and each stands alone in clear sky (his way); every dial at its start, framed toward the nearest cloud the cut draws",
    recipe: {},
    layer: { types: ['cumulus'], base: 1000, thickness: 1500 },
    cover: 0.15,
    subject: 'one',
  },
  {
    // Ours. A cumulus deck with towering cumulus and storm towers among it, as Yavin 4's low deck mixes them between its weather
    // levels 1 and 2 (`cloudClimate.ts`): shares 0.5, 0.3 and 0.2, so fair heaps stay the most; base 1,000 m and a 9,000 m layer, so a
    // cumulonimbus reaches 10 km (that deck's tower top) while each cumulus keeps its types' own column (its thickness, raised only
    // where a tower's spot stands: Towers raise); a cover of 0.35 (the review's cumulus); and the mix's patches 8 km across, not a
    // new layer's 30 km, so the field round the stage holds all three types at once (the storm patches are the mix's). Every dial
    // at its start.
    id: 'towers',
    label: 'Towers',
    note: "ours: a cumulus layer mixed with towering cumulus and cumulonimbus (shares 0.5, 0.3, 0.2, in patches 8 km across so the field holds all three), 1,000 m up and 9,000 m deep so a storm reaches 10 km while each cumulus keeps its own column, raised where a tower's spot stands, at a cover of 0.35; every dial at its start",
    recipe: {},
    layer: { types: ['cumulus', 'towering', 'cumulonimbus'], shares: [0.5, 0.3, 0.2], mixScale: 8000, base: 1000, thickness: 9000 },
    cover: 0.35,
  },
];

/**
 * The role swap's framing of one cloud: the grid of places round the stage the cut is read at (`clouds({ cut })`), out to
 * `LAB_CUT_REACH` metres every `LAB_CUT_STEP` (a cloud of his is a Worley cell or a Perlin crest, 1.4 to 4 km), and the width a cut
 * cloud is framed at (`LAB_CUT_WIDTH`, his 2.8 km cell). Not dials: the framing's.
 */
export const LAB_CUT_REACH = 12_000;
export const LAB_CUT_STEP = 750;
export const LAB_CUT_WIDTH = 2_800;

/** The places round (x, z) out to `reach` every `step` metres, the middle first (the cut's read for the nearest cloud). */
export function cutGridOf(x: number, z: number, reach: number, step: number): [number, number][] {
  const n = Math.floor(reach / step);
  const out: [number, number][] = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) out.push([x + i * step, z + j * step]);
  return out;
}

/**
 * The clouds the cut draws round (x, z), nearest first: the places whose score passes (his red over the cut), each taken as a
 * cloud's middle where no cloud already taken stands within two steps and a half, moved to the mean of its passing neighbours within
 * two steps (weighed by their scores), its `cover` the summed score (the lab's "Next cloud" order is by distance).
 */
export function nearestCutClouds(rows: readonly { at: readonly number[]; score?: number }[], x: number, z: number, step: number): { x: number; z: number; cover: number }[] {
  const pass = rows.filter((r) => Number(r.score) > 0).map((r) => ({ x: r.at[0], z: r.at[1], s: Number(r.score) }));
  pass.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  const out: { x: number; z: number; cover: number }[] = [];
  for (const p of pass) {
    if (out.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 2.5 * step)) continue;
    let sx = 0;
    let sz = 0;
    let sw = 0;
    for (const q of pass) {
      if (Math.hypot(q.x - p.x, q.z - p.z) > 2 * step) continue;
      sx += q.x * q.s;
      sz += q.z * q.s;
      sw += q.s;
    }
    out.push({ x: sw > 0 ? sx / sw : p.x, z: sw > 0 ? sz / sw : p.z, cover: Math.round(sw * 1000) / 1000 });
    if (out.length >= 9) break;
  }
  return out;
}
/** A preset by its id, or null. */
export function labPresetOf(id: string): LabRecipePreset | null {
  return LAB_RECIPE_PRESETS.find((p) => p.id === id) ?? null;
}

/**
 * The high clouds' looks as buttons: each of the seven pictures by itself, and the mixture the game draws. Each sets the Cirrus page's own
 * sliders for which picture stands where (`LAB_ICE_KEYS`, its Base) and lays cirrus at a cover that shows it.
 */
export interface LabIcePreset {
  id: string;
  label: string;
  note: string;
  /** The sliders it moves; every other of `LAB_ICE_KEYS` goes back to its start. */
  look: Readonly<Partial<Record<SheetLookKey, number>>>;
  /** The layer's cover: a shape's is half the most its picture covers (`SHEET_MOST`), since from there on packed wisps begin to fill in between; -1 the type's own. */
  cover: number;
}

/** The sliders the looks move: which picture stands where. The thickness, the size and the light stay as they are. */
export const LAB_ICE_KEYS: readonly SheetLookKey[] = ['oftenPlain', 'oftenFibres', 'oftenHooks', 'oftenKnots', 'oftenRipples', 'fullSky', 'fullFrom', 'fullTo'];
const NONE_OFTEN = { oftenPlain: 0, oftenFibres: 0, oftenHooks: 0, oftenKnots: 0, oftenRipples: 0 };
const mostOf = (shape: (typeof SHEET_SHAPES)[number]): number => SHEET_MOST[SHEET_SHAPES.indexOf(shape)];
const aloneAt = (shape: (typeof SHEET_SHAPES)[number]): number => mostOf(shape) / 2;

export const LAB_ICE_PRESETS: readonly LabIcePreset[] = [
  { id: 'mixture', label: 'Mixture', note: 'what the game draws: every shape as often as it starts, turning to the full sky\'s look as the cover grows; move Cover to see it change', look: {}, cover: -1 },
  { id: 'plain', label: 'Plain wisps', note: 'soft single wisps alone, in a sky almost clear', look: { ...NONE_OFTEN, oftenPlain: 1 }, cover: aloneAt('plain') },
  { id: 'fibres', label: 'Straight fibres', note: 'long straight threads alone', look: { ...NONE_OFTEN, oftenFibres: 1 }, cover: aloneAt('fibres') },
  { id: 'hooks', label: 'Hooks', note: "threads with a hooked head (mare's tails) alone", look: { ...NONE_OFTEN, oftenHooks: 1 }, cover: aloneAt('hooks') },
  { id: 'knots', label: 'Dense knots', note: 'thick soft patches alone', look: { ...NONE_OFTEN, oftenKnots: 1 }, cover: aloneAt('knots') },
  { id: 'ripples', label: 'Ripples', note: 'rows of small ripples (a mackerel sky) alone', look: { ...NONE_OFTEN, oftenRipples: 1 }, cover: aloneAt('ripples') },
  { id: 'packed', label: 'Packed wisps', note: 'a sky filled with wisps packed close, streaks all through: one end of "Full sky: packed wisps to veil"', look: { ...NONE_OFTEN, fullSky: 0 }, cover: mostOf('packed') },
  { id: 'veil', label: 'Veil', note: 'one smooth veil over the whole sky: the other end of "Full sky: packed wisps to veil"', look: { fullSky: 1, fullFrom: 0, fullTo: 0 }, cover: 1 },
];

const ICE_PAGE = SHEET_TYPES.indexOf('cirrus');

/** Set the Cirrus page's sliders to a look: its own moved, every other of them back at its start (cleared, so none is left marked as moved). */
export function layIceLook(p: LabIcePreset): void {
  for (const k of LAB_ICE_KEYS) {
    const v = p.look[k] ?? SHEET_LOOK[k];
    if (v === SHEET_LOOK[k]) clearSheetBase(ICE_PAGE, SK[k]);
    else setSheetBase(ICE_PAGE, SK[k], v);
  }
}

/** The look the Cirrus page's sliders stand at now, or '' where none does (its button stays lit while it stands). */
export function iceLookNow(): string {
  return LAB_ICE_PRESETS.find((p) => LAB_ICE_KEYS.every((k) => baseOf(ICE_PAGE, SK[k]) === (p.look[k] ?? SHEET_LOOK[k])))?.id ?? '';
}

/** What the lab lays over a type's own layer: its cover, base and thickness, and a preset's mix (its types, shares, patch size). */
export interface LabLayerOver {
  base?: number;
  thickness?: number;
  cover?: number;
  types?: readonly string[];
  shares?: readonly number[];
  mixScale?: number;
}

/** The layer the lab lays, in `__debug.clouds({ layers })`'s form (its cover over the weather's five levels). */
export interface LabLayer {
  name: string;
  types: string[];
  base: number;
  thickness: number;
  cover: number[];
  /** Where it mixes types: each one's share (one number, or five by level), and the mix noise's patch size (metres). */
  shares?: (number | number[])[];
  mixScale?: number;
  /** Its swing by the hour, where it is not its type's own. */
  diurnal?: number;
}

/** The layer the lab lays for a type, or for a preset's mix over it (`over.types`). */
export function labLayer(t: LabType, over?: LabLayerOver): LabLayer {
  const c = over?.cover ?? t.cover;
  const out: LabLayer = { name: 'lab', types: over?.types ? [...over.types] : [t.type], base: over?.base ?? t.base, thickness: over?.thickness ?? t.thickness, cover: [c, c, c, c, c] };
  if (over?.shares) out.shares = [...over.shares];
  if (over?.mixScale !== undefined) out.mixScale = over.mixScale;
  return out;
}

/**
 * The sky the lab lays: its layer, and, while a storm is stood by hand over one holding no cumulonimbus, a storm layer of the lab's own after it:
 * cumulonimbus at the Storm type's heights with no cloud of its own and no storm born at any level, as a world's storm deck is between its storms
 * (`cloudClimate.ts`' `thunderDecks`), so the sky looked at stays as it was and the storm stood is all that is added.
 */
export function labSky(layer: LabLayer, storm: boolean): LabLayer[] {
  if (!storm || layer.types.includes('cumulonimbus')) return [layer];
  const cb = labTypeOf('cumulonimbus');
  return [layer, { name: 'lab storm', types: ['cumulonimbus'], base: cb.base, thickness: cb.thickness, cover: [0, 0, 0, 0, 0], shares: [[0, 0, 0, 0, 0]], diurnal: 0 }];
}

// ------------------------------------------------------------------------------------------------------- typed numbers

/**
 * A number typed into a slider's field: blanks trimmed, a comma read as a point, held to the slider's range; null where it is no
 * number (the field then shows the value that stands). Not snapped to the slider's step: a typed value may be finer than a drag.
 */
export function labTyped(text: string, min: number, max: number): number | null {
  const s = text.trim().replace(',', '.');
  if (!s) return null;
  const v = Number(s);
  if (!Number.isFinite(v)) return null;
  return v < min ? min : v > max ? max : v;
}

/**
 * A slider's value as its field shows it: to its step's decimals, or as it is where a typed value has more of them, so the field
 * never shows a number other than the one that was set (the debug menu's `dialNumber`, for a slider that is not a dial).
 */
export function labNumber(v: number, step: number): string {
  const s = v.toFixed(stepDecimals(step));
  return Number(s) === v ? s : String(Number(v.toFixed(6)));
}

// ---------------------------------------------------------------------------------------------------------------- cameras

export type LabCamera = 'ground' | 'under' | 'level' | 'above' | 'inside' | 'approach';

export const LAB_CAMERAS: readonly { id: LabCamera; label: string; note: string }[] = [
  { id: 'ground', label: 'From the ground', note: 'standing on the ground a few km off, the whole cloud in view, as most of your photos were taken' },
  { id: 'under', label: 'Underneath', note: 'on the ground under the cloud, looking nearly straight up at its base' },
  { id: 'level', label: 'Level with the base', note: 'at the height of its base, a little way off, looking across: the underside and the sides' },
  { id: 'above', label: 'From above', note: 'over its top, looking down at it, as from a plane' },
  { id: 'inside', label: 'Inside', note: 'in the cloud, low in its band where its body is' },
  { id: 'approach', label: 'The approach', note: 'a steady glide from 20 km to 300 m at the height of its body: a cloud must keep its shape all the way' },
];

/** What a camera frames: a cloud's middle (world metres), its base and top (world heights) and its width across. */
export interface LabSubject {
  x: number;
  z: number;
  base: number;
  top: number;
  width: number;
}

/** A held camera: its place (world metres) and its look, `yaw` in radians as the bench's stand reads it, `up` in degrees. */
export interface LabPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  up: number;
}

/**
 * The look along a horizontal direction a turn `rot` degrees round from the sun's own (0 faces the sun, 180 has it behind),
 * as the bench's stand turns it (`stand.js`'s `dirOf`), so a lab view and a bench view of the same numbers face alike.
 * `sun` the sun's direction (any length; only x and z are read). Answers a unit [x, z].
 */
export function dirFromSun(sun: readonly number[], rot: number): [number, number] {
  let sx = sun[0];
  let sz = sun[2];
  const n = Math.sqrt(sx * sx + sz * sz) || 1;
  sx /= n;
  sz /= n;
  const r = (rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c * sx + s * sz, c * sz - s * sx];
}

/** The bench's yaw of a horizontal direction: `dirOf` looks along [-sin(yaw), Â·, -cos(yaw)]. */
export function yawOf(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

/** The look of a pose as a unit vector, as `stand.js`'s `dirOf` makes it from `yaw` and `up`. */
export function lookOf(p: { yaw: number; up: number }): [number, number, number] {
  const u = (p.up * Math.PI) / 180;
  return [-Math.sin(p.yaw) * Math.cos(u), Math.sin(u), -Math.cos(p.yaw) * Math.cos(u)];
}

/**
 * The quaternion of a camera looking along `d` (three's camera looks down its own -z, its up kept toward the sky), as the bench's
 * stand writes it into the held camera (`stand.js`'s `face`). Writes `out` [x, y, z, w].
 */
export function quatLooking(d: readonly number[], out: number[]): number[] {
  const n = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
  const zx = -d[0] / n;
  const zy = -d[1] / n;
  const zz = -d[2] / n;
  let xx = zz;
  const xy = 0;
  let xz = -zx;
  const xl = Math.sqrt(xx * xx + xz * xz) || 1;
  xx /= xl;
  xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const m00 = xx;
  const m01 = yx;
  const m02 = zx;
  const m10 = xy;
  const m11 = yy;
  const m12 = zy;
  const m20 = xz;
  const m21 = yz;
  const m22 = zz;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    out[3] = 0.25 / s;
    out[0] = (m21 - m12) * s;
    out[1] = (m02 - m20) * s;
    out[2] = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    out[3] = (m21 - m12) / s;
    out[0] = 0.25 * s;
    out[1] = (m01 + m10) / s;
    out[2] = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    out[3] = (m02 - m20) / s;
    out[0] = (m01 + m10) / s;
    out[1] = 0.25 * s;
    out[2] = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    out[3] = (m10 - m01) / s;
    out[0] = (m02 + m20) / s;
    out[1] = (m12 + m21) / s;
    out[2] = 0.25 * s;
  }
  return out;
}

/**
 * The height of a cloud's body: low in its layer's band, 15% of the way up, since a heap is fullest low (its curve rises fast
 * off the base and falls slowly to its top) and today's heaps stand well under the band's top: the first lab runs passed over a
 * cumulus at the band's middle and at a third of the way up, and stood in a tower's body at 15%.
 */
export function bodyY(s: LabSubject): number {
  return s.base + 0.15 * (s.top - s.base);
}

/** The pitch, degrees, from a point at height `fromY` to one at `toY` a horizontal `dist` away. */
export function pitchTo(fromY: number, toY: number, dist: number): number {
  return (Math.atan2(toY - fromY, Math.max(1, dist)) * 180) / Math.PI;
}

/** How far a camera stands from the subject's middle for each framing, metres: `zoom` 1 the start, larger farther. */
export function framingDistance(cam: LabCamera, s: LabSubject, zoom: number): number {
  const h = Math.max(100, s.top - s.base);
  const w = Math.max(200, s.width);
  const k = Math.max(0.2, zoom);
  if (cam === 'ground') return k * Math.max(3000, 1.4 * w, 1.6 * h);
  if (cam === 'level') return k * Math.max(1500, 1.1 * w);
  if (cam === 'above') return k * Math.max(2000, 1.3 * w);
  return 0;
}

/**
 * The held camera for a framing: `sunDir` the sun's direction, `rot` the view's turn from the sun (degrees), `zoom` the
 * distance's share, `groundAt` the ground's height under a point (world metres). The approach answers its start (20 km off);
 * `approachAt` walks it. Every view faces the subject from the side `rot` puts the sun on.
 */
export function frameCamera(cam: LabCamera, s: LabSubject, sunDir: readonly number[], rot: number, zoom: number, groundAt: (x: number, z: number) => number): LabPose {
  const [dx, dz] = dirFromSun(sunDir, rot);
  const mid = (s.base + s.top) / 2;
  const yaw = yawOf(dx, dz);
  if (cam === 'under') {
    const g = groundAt(s.x, s.z);
    return { x: s.x, y: g + 30, z: s.z, yaw, up: 80 };
  }
  if (cam === 'inside') return { x: s.x, y: bodyY(s), z: s.z, yaw, up: 0 };
  if (cam === 'approach') return approachAt(0, s, sunDir, rot);
  const d = framingDistance(cam, s, zoom);
  const x = s.x - dx * d;
  const z = s.z - dz * d;
  if (cam === 'ground') {
    const y = groundAt(x, z) + 30;
    // The whole cloud in view: the look aimed between its base and its top, a little under the middle.
    return { x, y, z, yaw, up: pitchTo(y, s.base + 0.4 * (s.top - s.base), d) };
  }
  if (cam === 'level') {
    // Just under the base (in its plane the base is a line seen edge on), looking a little up at the underside and the sides.
    const y = s.base - Math.max(100, 0.08 * (s.top - s.base));
    return { x, y, z, yaw, up: pitchTo(y, s.base + 0.25 * (s.top - s.base), d) };
  }
  // From above: over the top by half the cloud's height or 600 m, looking down at its middle.
  const y = s.top + Math.max(600, 0.5 * (s.top - s.base));
  return { x, y, z, yaw, up: pitchTo(y, mid, d) };
}

/**
 * Where the line from a camera to the subject's middle runs through the layer's band, short of the subject itself: `n` places
 * (world x, z) along it, evenly, from where it enters the band to half the subject's width short of its middle. Another cloud
 * standing at any of them hides the subject; the lab reads the map's cover there and turns the view to the clearest side.
 */
export function sightSamples(p: LabPose, s: LabSubject, n: number): [number, number][] {
  const mid = (s.base + s.top) / 2;
  const dx = s.x - p.x;
  const dz = s.z - p.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1) return [];
  // The share of the way where the line stands at a height y (it runs straight from the camera's height to the middle's).
  const at = (y: number) => (mid === p.y ? (y >= Math.min(s.base, s.top) && y <= Math.max(s.base, s.top) ? 0 : 1) : (y - p.y) / (mid - p.y));
  const enter = Math.max(0, Math.min(1, p.y < s.base ? at(s.base) : p.y > s.top ? at(s.top) : 0));
  const stop = Math.max(enter, 1 - (0.5 * s.width) / d);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = enter + ((stop - enter) * (i + 0.5)) / n;
    out.push([p.x + dx * t, p.z + dz * t]);
  }
  return out;
}

/**
 * The turn to frame from: of the turns tried (`turns`, degrees, the asked one first) and the cover the map holds along each
 * one's line (`blocked`, summed), the clearest, a turn farther from the asked one costing a little (`perDegree`), so the light
 * stays as asked wherever the view is clear.
 */
export function clearestTurn(turns: readonly number[], blocked: readonly number[], perDegree = 0.004): number {
  let best = 0;
  let bestScore = Infinity;
  for (let i = 0; i < turns.length; i++) {
    let off = Math.abs(turns[i] - turns[0]) % 360;
    if (off > 180) off = 360 - off;
    const score = blocked[i] + perDegree * off;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return turns[best];
}

/** The approach's reach: from 20 km to 300 m off the subject's middle. */
export const APPROACH = { from: 20_000, to: 300, seconds: 40 };

/**
 * The approach at share `t` (0 its start, 1 its end), at the height of the subject's body (`bodyY`), the distance falling evenly in
 * its logarithm so each halving of the distance takes as long as the one before (a cloud's size on the screen doubles at an
 * even beat).
 */
export function approachAt(t: number, s: LabSubject, sunDir: readonly number[], rot: number): LabPose {
  const [dx, dz] = dirFromSun(sunDir, rot);
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  const d = Math.exp(Math.log(APPROACH.from) + (Math.log(APPROACH.to) - Math.log(APPROACH.from)) * k);
  return { x: s.x - dx * d, y: bodyY(s), z: s.z - dz * d, yaw: yawOf(dx, dz), up: 0 };
}

// ----------------------------------------------------------------------------------------------------------------- lights

export type LabLight = 'noon' | 'side' | 'back' | 'dusk';

/** The four lights: the hour the sky is held at, the sun's height at dawn or dusk (degrees), and the view's turn from the sun. */
export const LAB_LIGHTS: readonly { id: LabLight; label: string; hour: 'noon' | 'dusk'; lowDeg: number; rot: number; note: string }[] = [
  { id: 'noon', label: 'Noon', hour: 'noon', lowDeg: 3, rot: 90, note: 'the sun at its highest, to one side of the view' },
  { id: 'side', label: 'Low side sun', hour: 'dusk', lowDeg: 15, rot: 90, note: 'a sun 15 degrees up, from the side: relief reads best' },
  { id: 'back', label: 'Backlit', hour: 'dusk', lowDeg: 12, rot: 0, note: 'looking toward a sun 12 degrees up, through the cloud: thin parts glow' },
  { id: 'dusk', label: 'Dusk', hour: 'dusk', lowDeg: 3, rot: 90, note: 'a sun 3 degrees up, the air reddening it' },
];

export function labLightOf(id: string): (typeof LAB_LIGHTS)[number] {
  return LAB_LIGHTS.find((l) => l.id === id) ?? LAB_LIGHTS[0];
}

// ---------------------------------------------------------------------------------------------------------------- quality

export type LabQuality = 'best' | 'foot';

export const LAB_QUALITIES: readonly { id: LabQuality; label: string; note: string }[] = [
  { id: 'best', label: 'Best possible', note: "every pixel at full size every frame, at the quality setting's own steps, built up over a second or two, and never giving way under load: the drawing adds no blur and no grain" },
  { id: 'foot', label: 'Game, on foot', note: 'exactly what the game draws (on foot and in flight alike)' },
];

/**
 * What "best possible" moves, by the helper's own tables and through its own setters (`clouds({ tune })`), the lab putting it all back as it
 * stood when he leaves it. The give-way's switch off (`DYN_TUNE.on`): this is the dearest drawing there is, so a frame over its aim would
 * take the picture to a third of its size under a label that says every pixel. And the march's dials (`CLOUD_TUNE`): the whole trace at the
 * display's size, every pixel marched every frame, and the extra light step. Every ray takes the quality tier's even steps (256 at High
 * and Ultra), and with the fill-in off no history is kept: each pixel starts at its own place's Bayer share, the fill-in's for that place
 * (the frame's one share cycled every ray through sixteen starts a frame), turned round by its tile (`tileShift`), so a still view's
 * even steps hold one still grain, the settled fill-in's rays every one, past twice the steady samples' reach (`steadyNear`, which this
 * leaves as it stands: 300 m at the start); within that reach every even sample sits at its step's start, so the even steps' slices
 * show there as at `startShare` 0, and between the grain fades in. The far steps past them take a fraction that moves on every
 * frame with the fill-in off (`writeFarPhase`); the clouds keep no history of their own there, so the edge smoothing's is what
 * gathers it (its reactive mark is laid only with the fill-in off, `reactive`), as it gathers the still the label speaks of.
 */
export const LAB_BEST: Readonly<Record<'march' | 'give', Readonly<Record<string, number>>>> = {
  march: { trace: 1, rayBudget: 4_000_000, reuse: 0, lightExtra: 1 },
  give: { on: 0 },
};

// ------------------------------------------------------------------------------------------------------------------ views

/**
 * The view as the cloud bench's `views.json` writes one (`stand.js`'s `B.stand` reads it): the world, the player put at the
 * camera's own ground spot (`at.world`), the layer, the level reached at once, the hour, and the held camera's height (`y`),
 * turn (`yaw`, radians), look (`up`, degrees) and field of view. So any lab view is benched as it was seen.
 */
export function benchView(o: { id: string; world: string; pose: LabPose; fov: number; layer: LabLayer; hour: 'noon' | 'dusk'; lowDeg: number; title: string; quality?: LabQuality; recipe?: Record<string, number> }): Record<string, unknown> {
  const r = (v: number, k = 100) => Math.round(v * k) / k;
  // The cut's dials as they stood where it was drawn, for the bench's `--dials` file beside best possible's (the march's: the bench holds
  // the give-way off for every view itself).
  const dials = { ...(o.quality === 'best' ? { march: { ...LAB_BEST.march } } : {}), ...(o.recipe ? { recipe: { ...o.recipe } } : {}) };
  return {
    id: o.id,
    groups: ['lab'],
    title: o.title,
    world: o.world,
    at: { world: [r(o.pose.x), r(o.pose.z)] },
    // A mixed layer (the Towers preset) carries its shares and its patch size: the stand lays the layer as it is written.
    stack: [{ name: o.layer.name, types: o.layer.types, base: o.layer.base, thickness: o.layer.thickness, cover: o.layer.cover[0], ...(o.layer.shares ? { shares: o.layer.shares } : {}), ...(o.layer.mixScale !== undefined ? { mixScale: o.layer.mixScale } : {}) }],
    level: 0,
    levelNow: true,
    hour: o.hour,
    lowDeg: o.lowDeg,
    camera: { yaw: r(o.pose.yaw, 10000), up: r(o.pose.up), fov: r(o.fov), y: r(o.pose.y) },
    measures: [{ m: 'grain', as: 'grain' }, { m: 'speck', as: 'speck' }, { m: 'share', as: 'share' }],
    judges: 'a cloud lab view',
    // What the stand does not lay itself: the quality the view was seen at. Best possible's march dials go to the bench as its
    // `--dials` file holds them (`labDials`). (A view once carried the density model too, `labModel`; one model is drawn since
    // the shape rebuild's step 2.)
    labQuality: o.quality ?? 'foot',
    ...(Object.keys(dials).length ? { labDials: dials } : {}),
  };
}

// ------------------------------------------------------------------------------------------------------------------ state

// ------------------------------------------------------------------------------------------------------------------ places

/**
 * Where the lab stands its stage (the lab-and-menu build of 3 December, the owner's "I wish the lab didn't take me back to tatooine
 * always and I could select a place"):
 *   - `here`: the world and place where he stood when he opened the lab (the default: opening the lab moves him nowhere);
 *   - `quiet`: the quiet stage, Tatooine's empty east (`LAB_QUIET`), kept by name for pictures and the bench (`?lab=clouds&stage=quiet`,
 *     `__debug.lab({ place: 'quiet' })`);
 *   - `place`: a world and one of the game's own named places on it (the map window's list, `labPlacesOf`), kept as `world`,
 *     `stageX`, `stageZ` and `placeName`.
 */
export type LabPlace = 'here' | 'quiet' | 'place';

/** The quiet stage: Tatooine's empty east, some 5 km from Mos Eisley's and Mos Taike's ports, so no ship climbs through the view. */
export const LAB_QUIET = { world: 'tatooine', stageX: 7000, stageZ: -1000, name: "Tatooine's empty east (the quiet stage)" } as const;

/** A world as the lab's picker lists it (the planet list's own fields it reads). */
export interface LabWorldDef {
  id: string;
  name: string;
  instances?: boolean;
  space?: string;
}

/**
 * The worlds the lab offers: the map window's list of worlds (its cards, `GalaxyMap.buildCards`: every world but the instances
 * zone, which is reached only through a dungeon's own way in), less the space zones (clouds are a ground world's), in its order.
 * Handed the game's own planet list (`PLANETS`, worlds of his own merged in), never a list of the lab's.
 */
export function labWorlds(planets: readonly LabWorldDef[]): { id: string; name: string }[] {
  return planets.filter((p) => !p.instances && !p.space).map((p) => ({ id: p.id, name: p.name }));
}

/** A named place as the map window reads it (`galaxyMap.ts`' `Poi`: the client's frame, SWG metres). */
export interface LabPoi {
  name: string;
  x: number;
  z: number;
  kind: string;
  desc?: string;
}

/**
 * A world's named places in the map window's own sections and order (`GalaxyMap.fillPackPois`): its cities, its travel (starports and
 * shuttleports), the client's own named places, its landmarks (and regions of the emulator's), and its areas. Each place keeps its
 * name, kind and place; nothing is added or renamed.
 */
export function labPlacesOf(pois: readonly LabPoi[]): { section: string; places: LabPoi[] }[] {
  const sections: [string, (p: LabPoi) => boolean][] = [
    ['Cities', (p) => p.kind === 'city'],
    ['Travel', (p) => p.kind === 'starport' || p.kind === 'shuttleport'],
    ['Places', (p) => p.kind === 'place'],
    ['Landmarks', (p) => p.kind === 'landmark' || p.kind === 'region'],
    ['Regions', (p) => p.kind === 'area'],
  ];
  const out: { section: string; places: LabPoi[] }[] = [];
  for (const [section, take] of sections) {
    const places = pois.filter(take);
    if (places.length) out.push({ section, places });
  }
  return out;
}

/** The place the stage stands at, in words, for the panel's line. */
export function labPlaceWords(s: LabState, here: { planet: string } | null): string {
  if (s.place === 'quiet') return LAB_QUIET.name;
  if (s.place === 'place') return `${s.placeName || 'a place'} on ${s.world}`;
  return here ? `where you stood on ${here.planet} when you opened the lab` : 'where you stood when you opened the lab';
}

/** The world the stage stands on: here's (where he opened the lab), the quiet stage's, or the chosen place's. */
export function labStageWorld(s: LabState, herePlanet: string): string {
  return s.place === 'here' ? herePlanet : s.place === 'quiet' ? LAB_QUIET.world : s.world;
}

/** What the lab keeps between sessions in this browser (a convenience: everything works without it). */
export interface LabState {
  /** Where the stage stands (`LabPlace`): where he stood, the quiet stage, or a chosen place (`world`, `stageX`, `stageZ`). */
  place: LabPlace;
  /** The chosen place's name (the map's own), for the panel. */
  placeName: string;
  world: string;
  /** The stage's middle in the client's own frame (SWG metres, as the bench's `at.swg`): where the player stands and the clouds are laid round. */
  stageX: number;
  stageZ: number;
  type: string;
  /** One cloud (a heap's own middle) or the type's whole field (the stage's middle). */
  subject: 'one' | 'field';
  /** Which of the heaps found round the stage, best cover first. */
  heap: number;
  /** The layer's cover, or -1 for the type's own (the review's); a lower one thins a field so one cloud stands clear. */
  cover: number;
  /** The layer's base and thickness, metres, or -1 for the type's own (the presets lay their own: His sky his 1,500 to 5,000 m). */
  base: number;
  thickness: number;
  /** The preset whose mixed layer stands (its types, shares and patch size laid over `type`, its first), or '' for the type alone. */
  mix: string;
  camera: LabCamera;
  light: LabLight;
  /** The sun's height (degrees, at the dusk hour) and the view's turn from it, as last set (a light preset writes both). */
  lowDeg: number;
  rot: number;
  zoom: number;
  fov: number;
  quality: LabQuality;
  photoCode: string;
  photoIndex: number;
  photoSize: number;
  panel: boolean;
  eyeHeld: boolean;
}

export const LAB_DEFAULTS: LabState = {
  // The lab-and-menu build: where he stands (opening the lab moves him nowhere); the quiet stage and a chosen place are a click away.
  place: 'here',
  placeName: '',
  // A chosen place's world and its middle; until one is chosen, the quiet stage's.
  world: LAB_QUIET.world,
  stageX: LAB_QUIET.stageX,
  stageZ: LAB_QUIET.stageZ,
  type: 'cumulus',
  subject: 'one',
  heap: 0,
  cover: -1,
  base: -1,
  thickness: -1,
  mix: '',
  camera: 'ground',
  light: 'side',
  lowDeg: 15,
  rot: 90,
  zoom: 1,
  fov: 60,
  quality: 'foot',
  photoCode: '',
  photoIndex: 0,
  photoSize: 34,
  panel: true,
  eyeHeld: false,
};

/** A kept state read back: every field checked, anything missing or wrong the default's. */
export function readLabState(v: unknown, defaults: LabState = LAB_DEFAULTS): LabState {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const num = (k: keyof LabState, lo: number, hi: number): number => {
    const x = o[k];
    return typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : (defaults[k] as number);
  };
  const pick = <T extends string>(k: keyof LabState, ok: readonly T[]): T => (ok.includes(o[k] as T) ? (o[k] as T) : (defaults[k] as T));
  const str = (k: keyof LabState): string => (typeof o[k] === 'string' && (o[k] as string).length < 200 ? (o[k] as string) : (defaults[k] as string));
  const bool = (k: keyof LabState): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (defaults[k] as boolean));
  return {
    place: pick('place', ['here', 'quiet', 'place'] as const),
    placeName: str('placeName'),
    world: str('world'),
    // A chosen place on any world (a converted world's map spans 16 km; one of his own may be larger), never past 64 km of its middle.
    stageX: num('stageX', -64000, 64000),
    stageZ: num('stageZ', -64000, 64000),
    type: LAB_TYPES.some((t) => t.type === o.type) ? (o.type as string) : defaults.type,
    subject: pick('subject', ['one', 'field'] as const),
    heap: Math.round(num('heap', 0, 8)),
    cover: o.cover === -1 ? -1 : num('cover', 0.02, 1),
    base: o.base === -1 ? -1 : num('base', 0, 20000),
    thickness: o.thickness === -1 ? -1 : num('thickness', 1, 20000),
    // Only a preset that mixes types is kept as a mix; anything else is the type alone.
    mix: LAB_RECIPE_PRESETS.some((p) => p.id === o.mix && p.layer.types.length > 1) ? (o.mix as string) : '',
    camera: pick('camera', LAB_CAMERAS.map((c) => c.id)),
    light: pick('light', LAB_LIGHTS.map((l) => l.id)),
    lowDeg: num('lowDeg', 0, 60),
    rot: num('rot', -180, 360),
    zoom: num('zoom', 0.2, 5),
    fov: num('fov', 10, 100),
    quality: pick('quality', LAB_QUALITIES.map((q) => q.id)),
    photoCode: str('photoCode'),
    photoIndex: Math.round(num('photoIndex', 0, 200)),
    photoSize: num('photoSize', 15, 70),
    panel: bool('panel'),
    eyeHeld: bool('eyeHeld'),
  };
}
