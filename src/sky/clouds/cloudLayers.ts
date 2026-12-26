// CONTRACT (pass 3, wave 1): the one agreement between the cloud map (`cloudMap.ts`, `cloudMapGpu.ts`), the march, the shape
// and the light (`cloudMarch.ts`, `cloudShape.ts`, `cloudLight.ts`), the pure twin, and waves 2 to 5 (the shadow map, the flat
// layers, the cards, the viewer's Clouds tab and its save). Its owner is the map's maker; a change to anything below is said in
// that maker's report, and nothing here moves without it.
//
// A world's clouds are a STACK OF LAYERS the owner edits (his word of 24 November: "I'd like to be able to change clouds
// types, or even mix/match cloud types or add a different cloud layer myself on a world to edit its look, which is a little
// more important than realism/physics accuracy"). A layer is one real cloud type, or a mix of up to three laid in patches by a
// noise of its own scale, between a base and a top of its own over the world's ground, with a cover at each weather level.
// A type is a vertical profile and an erosion of the shape function, never a height: a cumulus put at 8 km draws as a cumulus.
// Editing first, physics second: nothing here refuses, moves or "corrects" what he makes (types at unusual heights,
// overlapping layers, several layers of one type). The clamps are for safety only (`CLOUD_CLAMP`).
//
// Pure: no three, no DOM. The GPU face (`CloudMapFace`) is declared here and built in `cloudMapGpu.ts`; the numbers it reads
// are packed here (`packStack`, `packTypes`, `packBands`), so the node tests hold the very layout the card reads.
//
// Every number of look below is a dial with its start and reason (feel is the owner's). No number, colour or shape of SWG's
// clouds is in this file: the types and their profiles are real meteorology's, written from the method.
//
// Step 2's part A: a layer's heights, cells and patches are cloud space, the stack the world's: `packStack` takes them through
// the clouds' one scale (`cloudScale.ts`) about the ground.
import { CLOUD_SCALE } from './cloudScale.ts';

// ------------------------------------------------------------------------------------------------ the types

/** The eleven real cloud types, in the order their index is read on the card (never reorder: a saved type is its name). */
export const CLOUD_TYPES = [
  'stratus',
  'stratocumulus',
  'cumulus',
  'towering',
  'cumulonimbus',
  'nimbostratus',
  'altostratus',
  'altocumulus',
  'cirrus',
  'cirrocumulus',
  'cirrostratus',
] as const;
export type CloudTypeId = (typeof CLOUD_TYPES)[number];
export const CLOUD_TYPE_COUNT = CLOUD_TYPES.length;

// A layer made only of the high ice types is drawn as one lit sheet (`cirrusSheet.ts`; `sheetLayerOf`). Every other is walked by the march and
// drawn by the cut on our map (`cloudRecipe.ts`), each low type on its own page and curve; the alto types take stratocumulus's, and so does
// an ice type mixed into such a layer, a thin roll there (`cloudSheets.ts`' `SHEET_OF_TYPE`).

/** The first of the high ice types (cirrus, cirrocumulus, cirrostratus: the last three of `CLOUD_TYPES`). */
export const ICE_FIRST = CLOUD_TYPES.indexOf('cirrus');
/** Whether a layer is made only of the high ice types. */
export function iceOnly(types: readonly string[]): boolean {
  for (let i = 0; i < types.length; i++) if (cloudTypeIndex(types[i]) < ICE_FIRST) return false;
  return types.length > 0;
}
/**
 * The layer the high clouds' sheet draws, its place in the stack, or -1 with none: the first that is on and made only of the ice types. One
 * sheet, so a second such layer stays with the march as it was. Off the layers' records, never the weather: which it is moves only when the
 * layers are edited.
 */
export function sheetLayerOf(layers: readonly { readonly on: boolean; readonly types: readonly string[] }[]): number {
  for (let i = 0; i < layers.length && i < CLOUD_LAYER_MAX; i++) if (layers[i].on && iceOnly(layers[i].types)) return i;
  return -1;
}
/** The same off a packed stack (its mark, `SHEET_MARK`): the frame's, handed and answering whole numbers alone. */
export function sheetSlotOf(stack: Float32Array | null, count: number): number {
  if (stack === null) return -1;
  for (let i = 0; i < count; i++) if (stack[i * CLOUD_LAYER_VEC4 * 4 + STACK_MARK] > 0.5) return i;
  return -1;
}

/** Each type's name in words (the debug menu's choices and the report). */
export const CLOUD_TYPE_WORDS: Readonly<Record<CloudTypeId, string>> = {
  stratus: 'Stratus',
  stratocumulus: 'Stratocumulus',
  cumulus: 'Cumulus',
  towering: 'Towering cumulus',
  cumulonimbus: 'Cumulonimbus',
  nimbostratus: 'Nimbostratus',
  altostratus: 'Altostratus',
  altocumulus: 'Altocumulus',
  cirrus: 'Cirrus',
  cirrocumulus: 'Cirrocumulus',
  cirrostratus: 'Cirrostratus',
};

/** A type's index on the card, or -1 for a name that is not a type. */
export function cloudTypeIndex(id: string): number {
  for (let i = 0; i < CLOUD_TYPE_COUNT; i++) if (CLOUD_TYPES[i] === id) return i;
  return -1;
}

/**
 * A type's profile: the slots the cut and the march read (its stretch, density and column) and the map reads (how cellular, how wet), and
 * the starts a new layer of the type takes (heights, cell size). Every slot a dial (`CLOUD_TYPE_TUNE`). A type's vertical profile is
 * its curve in the cut (`cloudRecipe.ts`' `<type>From` and `To`, his sheets'), and its anvil the cut's own (His recipe's anvil dials
 * and cumulonimbus's sheet).
 */
export interface CloudTypeProfile {
  /** 0 to 1: how much of the layer is cells (one cloud each, `cellSize` apart) rather than continuous noise. */
  cells: number;
  /** 1 round; more, the bends of the map's read (`CLOUD_LOOK.warp`) drawn out along the layer's own fixed axis, as a factor on it. */
  stretch: number;
  /** A factor on the layer's own density: a type's typical optical thickness against a cumulus's. */
  density: number;
  /** 0 to 1: how readily the type rains (the map's wetness channel; passes 5 and 6 read it). */
  wet: number;
  /**
   * A new layer of this type starts here: base and thickness in metres over the world's ground, cell size in metres. The
   * thickness is also the type's column in a mix (the fixer's, pass 3 wave 1): in a layer of several types each type's clouds
   * stand its thickness over the tallest type's share of the layer (`p2.w`, `ShapeProfile.reach`), so a low deck of fair
   * cumulus with storm towers in it keeps its heaps 1.5 km tall while the towers rise through the whole deck; a layer of one
   * type fills its whole thickness, whatever he sets.
   */
  base: number;
  thickness: number;
  cellSize: number;
}

/**
 * The types' profiles, live (a dial moves a row in place, and the next frame packs it). The heights are the typical real
 * heights of each genus over the ground (the meteorological genera's own: low under 2 km, middle 2 to 7 km, high over 6 km),
 * only the starts of a new layer; the shape slots are ours, set so each type reads as itself.
 */
export const CLOUD_TYPE_TUNE: Record<CloudTypeId, CloudTypeProfile> = {
  // A grey even sheet low over the ground: soft base, flat top, no cells, a drizzle at most.
  stratus: { cells: 0, stretch: 1.5, density: 0.7, wet: 0.15, base: 300, thickness: 500, cellSize: 1500 },
  // Lumpy rolls in a deck: half cells, half sheet, flattish tops.
  stratocumulus: { cells: 0.5, stretch: 1.3, density: 0.85, wet: 0.1, base: 800, thickness: 700, cellSize: 1200 },
  // Fair-weather heaps: flat dark bases, domed tops, one cloud a cell.
  cumulus: { cells: 1, stretch: 1, density: 1, wet: 0, base: 1000, thickness: 1500, cellSize: 1600 },
  // Cumulus congestus: the same heaps grown tall, standing straighter.
  towering: { cells: 1, stretch: 1, density: 1.15, wet: 0.3, base: 1000, thickness: 4500, cellSize: 2000 },
  // The storm tower: a dark base near the ground, up to the high air, its top spread into an anvil.
  cumulonimbus: { cells: 1, stretch: 1, density: 1.6, wet: 1, base: 800, thickness: 9000, cellSize: 2000 },
  // The rain deck: thick, dark, featureless, its base ragged and low.
  nimbostratus: { cells: 0, stretch: 1.2, density: 1.3, wet: 1, base: 600, thickness: 3000, cellSize: 2000 },
  // A grey middle sheet the sun shows through as a smudge.
  altostratus: { cells: 0, stretch: 1.5, density: 0.5, wet: 0.05, base: 3500, thickness: 1500, cellSize: 2000 },
  // Small middle heaps in rows and patches: cells, small and many.
  altocumulus: { cells: 0.8, stretch: 1.4, density: 0.6, wet: 0, base: 3500, thickness: 600, cellSize: 700 },
  // High wisps of ice. The three high types' densities count only where one is mixed into a lower layer, which the march draws: at the look's
  // sigma of 0.06 a metre they are thin there (a 1.5 km cirrus a depth near a half). A layer of high ice alone is the sheet, whose depth is the
  // Cirrus page's.
  cirrus: { cells: 0, stretch: 4, density: 0.02, wet: 0, base: 8000, thickness: 1500, cellSize: 2000 },
  // High ripples of tiny cells.
  cirrocumulus: { cells: 0.7, stretch: 1.6, density: 0.04, wet: 0, base: 7500, thickness: 500, cellSize: 450 },
  // A high milky veil: the sun's halo sheet.
  cirrostratus: { cells: 0, stretch: 2, density: 0.015, wet: 0, base: 8000, thickness: 1000, cellSize: 2000 },
};

// ------------------------------------------------------------------------------------------------ the layer

/** The weather levels a layer's cover is given at (the schedule's 0 clear to 4 stormiest). */
export const CLOUD_LEVELS = 5;

/** A layer of a world's clouds: what the owner edits, saves (`public/sky/clouds.json`, version 1) and sees. */
export interface CloudLayer {
  /** Its name (the debug menu's and the report's, and how a saved layer finds its start). */
  name: string;
  /** Off, it is kept but not drawn (and costs nothing). */
  on: boolean;
  /** One type, or up to three laid in patches by the mix noise (a deck part stratocumulus, part cumulus). */
  types: CloudTypeId[];
  /**
   * Each type's share of the layer's area, as many as `types` (normalised when packed; all equal when missing), the same at
   * every weather level; where `levelShares` is set, each of its rows' mean (what a reader with no level weighs).
   */
  shares: number[];
  /**
   * Each type's share at each weather level 0 to 4, one row of five a type (eased between levels as the cover is), so a deck's
   * rain or storm type grows as the weather worsens (a fair cumulus deck giving way to nimbostratus); null (or absent) when
   * `shares` hold at every level. The console, the copied line and the file write it as `shares` with five numbers in place
   * of one: `shares: [1, [0, 0, 0.3, 0.7, 0.9]]` (the fixer's, pass 3 wave 1, for the owner's realistic decks).
   */
  levelShares?: number[][] | null;
  /** The mix noise's patch size, metres: how large each type's patches are. */
  mixScale: number;
  /** Its base and its thickness, metres over the world's ground (`CloudGround.y`, the median of its ground). */
  base: number;
  thickness: number;
  /** Its cover, 0 to 1, at each weather level 0 to 4 (eased between them as the level moves). */
  cover: number[];
  /** A factor on its types' densities. */
  density: number;
  /** The cells' spacing, metres (one cloud a cell for its cellular types). */
  cellSize: number;
  /** A factor on the one wind aloft, and degrees its drift turns from the wind's heading (winds turn with height). */
  drift: number;
  turn: number;
  /** Cover added at the afternoon's peak and taken at the night's least (a humid world's cumulus building by day). */
  diurnal: number;
  /** 0 hard to 1 soft: how wide the band is where cover meets clear sky. */
  edge: number;
  /** Which arrangement of its noise (an integer; another number, other clouds in the same places' weather). */
  seed: number;
  // (Pass 3, W2b part D's `overGround`, a layer whose base rode the ground under it for pass 5's fog, was set by no world and
  // was removed in the shape rebuild's step 2: the fog pass builds its own.)
}

/**
 * The safety clamps, and only those (his word: nothing refused, nothing corrected): heights 0 to 20 km, cover 0 to 1, and
 * sizes that keep the map's arithmetic finite. Not dials of look.
 */
export const CLOUD_CLAMP = {
  heightMax: 20000,
  coverMax: 1,
  densityMax: 8,
  /** Cells and patches under a map texel (125 m) would alias, and over 64 km would be the whole near map. */
  sizeMin: 100,
  sizeMax: 64000,
  driftMax: 10,
  diurnalMax: 1,
  seedMax: 0x7fffffff,
} as const;

/**
 * The most layers a world's stack holds. A dial, read once a session at the map's build: it sizes the map's array textures
 * (each layer a 512² and a 256² slice of RGBA8, 1.25 MiB a layer, 7.5 MiB at six) and the uniform arrays, so a change here
 * takes a reload. Six: the starting stacks hold two to four, and six leaves him room to add two and still run the map at
 * about 0.03 ms a layer on the 5080 (the wave's measure is in its report).
 */
export const CLOUD_LAYER_MAX = 6;

/** The most types in one layer's mix. */
export const CLOUD_MIX_MAX = 3;

/**
 * The layers' mix scale a new layer and a world's deck start at, metres (pass 3, W2b part B: each layer's own `mixScale`, the
 * Mix patches slider, is the dial): 30 km, since a sky's kind of cloud changes over tens of kilometres, one air mass to the
 * next (towers over the hills 40 km off while the sky overhead is fair, his photos' and the web `ref4.jpg`'s), where wave 1's
 * 6 km changed it every few heaps.
 */
export const MIX_SCALE_START = 30000;

const clampN = (v: unknown, lo: number, hi: number, d: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return n < lo ? lo : n > hi ? hi : n;
};

/** A fresh layer of one type at that type's starts (its cover 0 clear to 0.9 storm, a plain middle). */
export function newCloudLayer(type: CloudTypeId = 'cumulus', name?: string): CloudLayer {
  const t = CLOUD_TYPE_TUNE[type];
  return {
    name: name ?? type,
    on: true,
    types: [type],
    shares: [1],
    levelShares: null,
    mixScale: MIX_SCALE_START,
    base: t.base,
    thickness: t.thickness,
    cover: [0.2, 0.35, 0.5, 0.7, 0.9],
    density: 1,
    cellSize: t.cellSize,
    drift: 1,
    turn: 0,
    diurnal: 0,
    edge: 0.5,
    seed: nameSeed(name ?? type),
  };
}

/** A layer's seed from its name (FNV-1a), so a layer keeps its clouds through a reorder. */
export function nameSeed(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) & 0x7fffffff;
}

/**
 * A layer from anything (the console, the debug menu, the file), every field clamped for safety and a missing one taken from
 * `from` (a start), else from its first type's starts. Never refuses: an unknown type is dropped and noted in `notes`, a layer
 * left with no type takes `from`'s, else cumulus. Allocates (not a frame's path).
 */
export function cleanLayer(raw: Partial<CloudLayer> | Record<string, unknown>, from: CloudLayer | null, notes?: string[]): CloudLayer {
  const r = raw as Record<string, unknown>;
  const types: CloudTypeId[] = [];
  const rawTypes = r.types ?? (typeof r.type === 'string' ? [r.type] : undefined);
  if (Array.isArray(rawTypes)) {
    for (const t of rawTypes) {
      if (typeof t === 'string' && cloudTypeIndex(t) >= 0) {
        if (types.length < CLOUD_MIX_MAX && !types.includes(t as CloudTypeId)) types.push(t as CloudTypeId);
        else notes?.push(`type ${t} left out (a layer mixes up to ${CLOUD_MIX_MAX} types, each once)`);
      } else notes?.push(`"${String(t)}" is not a cloud type (${CLOUD_TYPES.join(', ')})`);
    }
  }
  const base0 = from ?? newCloudLayer(types[0] ?? 'cumulus', typeof r.name === 'string' ? r.name : undefined);
  if (!types.length) types.push(...base0.types);
  const rawShares = Array.isArray(r.shares) ? (r.shares as unknown[]) : null;
  const shares: number[] = [];
  for (let i = 0; i < types.length; i++) {
    const s = rawShares && i < rawShares.length ? rawShares[i] : types.length === base0.types.length ? base0.shares[i] : 1;
    shares.push(Array.isArray(s) ? meanOf(s) : clampN(s, 0, 1e6, 1));
  }
  // The shares by level: written in `shares` (an entry of five numbers) wins; else a whole `levelShares` of one row a type;
  // else none where plain shares were given or `levelShares` is null; else the start's, where it mixes as many types.
  let levelShares: number[][] | null = null;
  const rawLevels = Array.isArray(r.levelShares) ? (r.levelShares as unknown[]) : null;
  if (rawShares && rawShares.some((s) => Array.isArray(s))) {
    levelShares = types.map((_, i) => shareRow(i < rawShares.length ? rawShares[i] : 1));
  } else if (rawLevels) {
    if (rawLevels.length === types.length) levelShares = types.map((_, i) => shareRow(rawLevels[i]));
    else notes?.push(`levelShares has ${rawLevels.length} rows for ${types.length} types: the shares now hold at every level`);
  } else if (r.levelShares !== null && !rawShares && base0.levelShares && base0.levelShares.length === types.length) {
    levelShares = base0.levelShares.map((row) => [...row]);
  }
  if (levelShares) for (let i = 0; i < types.length; i++) shares[i] = meanOf(levelShares[i]);
  const rawCover = Array.isArray(r.cover) ? (r.cover as unknown[]) : typeof r.cover === 'number' ? [r.cover, r.cover, r.cover, r.cover, r.cover] : null;
  const cover: number[] = [];
  for (let i = 0; i < CLOUD_LEVELS; i++) cover.push(clampN(rawCover && i < rawCover.length ? rawCover[i] : base0.cover[i], 0, CLOUD_CLAMP.coverMax, 0));
  const name = typeof r.name === 'string' && r.name ? r.name : base0.name;
  const C = CLOUD_CLAMP;
  return {
    name,
    on: typeof r.on === 'boolean' ? r.on : base0.on,
    types,
    shares,
    levelShares,
    mixScale: clampN(r.mixScale, C.sizeMin, C.sizeMax, base0.mixScale),
    base: clampN(r.base, 0, C.heightMax, base0.base),
    thickness: clampN(r.thickness, 1, C.heightMax, base0.thickness),
    cover,
    density: clampN(r.density, 0, C.densityMax, base0.density),
    cellSize: clampN(r.cellSize, C.sizeMin, C.sizeMax, base0.cellSize),
    drift: clampN(r.drift, -C.driftMax, C.driftMax, base0.drift),
    turn: clampN(r.turn, -360, 360, base0.turn),
    diurnal: clampN(r.diurnal, -C.diurnalMax, C.diurnalMax, base0.diurnal),
    edge: clampN(r.edge, 0, 1, base0.edge),
    seed: Math.floor(clampN(r.seed, 0, C.seedMax, typeof r.name === 'string' && !from ? nameSeed(name) : base0.seed)),
  };
}

/** A share's row of five (one number for every level, or five; a short list's last carried on), each clamped. */
function shareRow(v: unknown): number[] {
  const row: number[] = [];
  for (let k = 0; k < CLOUD_LEVELS; k++) {
    const x = Array.isArray(v) ? (v.length ? v[k < v.length ? k : v.length - 1] : 1) : v;
    row.push(clampN(x, 0, 1e6, 1));
  }
  return row;
}

/** A list's mean (a row of shares as one number), clamped as a share is. */
function meanOf(v: readonly unknown[]): number {
  if (!v.length) return 1;
  let s = 0;
  for (const x of v) s += clampN(x, 0, 1e6, 1);
  return s / v.length;
}

/** The layer's shares as the console, the copied line and the file write them: a number where a type's share holds at every level, its five numbers where it does not. */
export function sharesWritten(l: CloudLayer): (number | number[])[] {
  return l.types.map((_, i) => {
    const row = l.levelShares?.[i];
    if (!row) return l.shares[i];
    return row.every((v) => v === row[0]) ? row[0] : [...row];
  });
}

/** The layer's type shares at a continuous level (eased between the whole levels either side), into `out`. Not a frame's path. */
export function sharesAtLevel(l: CloudLayer, level: number, out: number[]): number[] {
  const lv = level < 0 ? 0 : level > CLOUD_LEVELS - 1 ? CLOUD_LEVELS - 1 : level;
  const lo = Math.floor(lv);
  const hi = lo + 1 < CLOUD_LEVELS ? lo + 1 : lo;
  out.length = l.types.length;
  for (let i = 0; i < l.types.length; i++) {
    const row = l.levelShares?.[i];
    out[i] = row ? row[lo] + (lv - lo) * (row[hi] - row[lo]) : l.shares[i];
  }
  return out;
}

/** A deep copy of a stack (the console's report and the file's starts hand copies, never the live records). */
export function copyStack(layers: readonly CloudLayer[]): CloudLayer[] {
  return layers.map((l) => ({ ...l, types: [...l.types], shares: [...l.shares], levelShares: l.levelShares ? l.levelShares.map((row) => [...row]) : null, cover: [...l.cover] }));
}

// ------------------------------------------------------------------------------------------------ the card's layout

/**
 * The stack's uniform: `CLOUD_LAYER_VEC4` vec4 a layer, `CLOUD_LAYER_MAX` layers, in stack order (an off layer's slots are
 * written with `count` 0 and nothing reads further). Heights are WORLD y in metres (the ground's median plus the layer's own),
 * so a reader adds nothing; the march works relative to the camera and takes the camera's y itself.
 *
 *  s0 = (baseY, topY, density, edge)       density = the layer's own times nothing: each type's own factor is in its slots
 *  s1 = (type0, type1, type2, count)       type indices as floats (`CLOUD_TYPES` order); count 0 off, else 1 to 3; count 0
 *                                          too while its cover now is nought and no place forces its weather (the fixer's: the
 *                                          map skips the slot and leaves it unwritten, and nothing reads a slot of count 0)
 *  s2 = (cut0, cut1, mixSoft, cover)       the mix value's cuts between types 0|1 and 1|2 at the level now (its shares by
 *                                          level eased, `levelShares`), the cuts' half width; the cover now (after the level
 *                                          and the hour; before a region's), 0 to 1
 *  s3 = (driftX, driftZ, windX, windZ)     how far the layer has drifted, metres, modulo `CLOUD_DRIFT_WRAP` (sample a noise
 *                                          that tiles over a power of two of metres up to it at p − drift); its wind now, m/s
 *  s4 = (cellSize, mixScale, wet, seed)    metres; metres; the level's wetness now 0 to 1; the seed as a float (< 2^24)
 *  s5 = (cover0, cover1, cover2, cover3)   pass 3, W2b part B: its cover at each whole weather level, and
 *  s6 = (cover4, swing, shift, high)       its diurnal swing now (`diurnal` times the hour's), so the map lays the cover at
 *                                          the level the world-fixed weather field gives each place (`cloudMap.ts`' item 4);
 *                                          the march reads neither. Pass 3, W2b part D: the shift every place's cover takes so
 *                                          the deck's mean over the field is its cover now (`meanShiftInto`, `holdMean`); its
 *                                          last lane the layer's mark: 0 as packed, 1 the layer the high clouds' sheet draws
 *                                          (`SHEET_MARK`: the march walks nothing of it), minus one a storm layer, written
 *                                          over it each frame (`cloudStorm.ts`' `STORM_MARK`, the one the card reads)
 *  s7 = (cut0 at levels 0 to 3)            pass 3, W2b part D (part B's checker, item 3): the mix's cuts at each whole level
 *  s8 = (cut0 at 4, cut1 at 0 to 2)        (`levelMixInto`), so the map weighs the types at the level the weather field gives
 *  s9 = (cut1 at 3 and 4, lvLo, lvHi)      each place; and the levels the field reaches now (the level now less `reachDown`,
 *                                          plus `reachUp`), what the reach and the band tops read
 */
export const CLOUD_LAYER_VEC4 = 10;
export const CLOUD_STACK_FLOATS = CLOUD_LAYER_MAX * CLOUD_LAYER_VEC4 * 4;
/**
 * The lanes a reader on the CPU takes from a layer's slots by name (the clouds' consolidation, C1.7: no bare offsets), each a
 * float's offset from the layer's first (`layer * CLOUD_LAYER_VEC4 * 4`) as the layout above packs it: s0.x and s0.y the base and
 * top, s0.z the density, s1.x the first type (the second and third after it), s1.w the count, s2.x and s2.y the mix's two cuts now, s2.w the
 * cover now, s3.z the wind now (x, its z after it), s6.w the layer's mark, s7.x the mix's first cut at level 0 (levels 1 to 4 after it),
 * s8.y the second cut at level 0 (levels 1 to 4 after it), s9.z and s9.w the levels the field reaches.
 */
export const STACK_BASE = 0;
export const STACK_TOP = 1;
export const STACK_DENSITY = 2;
export const STACK_TYPE0 = 4;
export const STACK_COUNT = 7;
export const STACK_CUT0 = 8;
export const STACK_CUT1 = 9;
export const STACK_COVER = 11;
export const STACK_WIND = 14;
export const STACK_MARK = 27;
export const STACK_CUT0_AT = 28;
export const STACK_CUT1_AT = 33;
export const STACK_LEVEL_LO = 38;
export const STACK_LEVEL_HI = 39;

/**
 * The mark (s6.w) of the layer the high clouds' sheet draws (`sheetLayerOf`), written when the stack is packed. The map lays its cover and
 * its mix as any layer's; the march's bands leave it out (`packBands`) and nothing of it rains (`cloudRain.ts`).
 */
export const SHEET_MARK = 1;

/**
 * The types' uniform: `CLOUD_TYPE_VEC4` vec4 a type, in `CLOUD_TYPES` order.
 *
 *  p0 = (free, free, free, free)
 *  p1 = (cells, free, free, stretch)
 *  p2 = (density, wet, free, thickness)    thickness in metres: in a mix, a type's column is its thickness over the tallest
 *                                          of the layer's types' (the density's `reach`; one for a layer of one type)
 *
 * The free lanes (written nought) held the older density models' slots, which only those models read. Every lane read keeps its
 * place, so nothing on the card moved.
 */
export const CLOUD_TYPE_VEC4 = 3;
export const CLOUD_TYPE_FLOATS = CLOUD_TYPE_COUNT * CLOUD_TYPE_VEC4 * 4;

/**
 * The march's height bands: the on layers' [baseY, topY] sorted and merged where they overlap or touch, one vec4 each
 * (loY, hiY, 0, 0), `CLOUD_LAYER_MAX` of them; how many is the frame's `bands`.
 */
export const CLOUD_BAND_FLOATS = CLOUD_LAYER_MAX * 4;

/**
 * The frame's vec4: (layers, bands, level, seconds). `layers` is how many slots of the stack to walk (the stack's length,
 * off ones included with count 0), `bands` how many bands, `level` the weather's continuous level 0 to 4 the covers were
 * eased at, `seconds` the shared clock's seconds modulo 2^16 (for slow changes a reader wants; the drift is already in s3).
 */
export const CLOUD_FRAME_FLOATS = 4;

/** The drift's period on the card, metres: every noise a reader samples at p − drift tiles over a power of two dividing it. */
export const CLOUD_DRIFT_WRAP = 65536;

/**
 * The map's two rings: each a square centred on the camera (snapped to its own texels in each layer's drifting frame, so a
 * cloud does not shimmer across texels), `CLOUD_LAYER_MAX` slices of RGBA8, one a layer:
 *
 *  r = cover 0 to 1 (after the cell function for cellular types, after a region's term), g = the type mix value 0 to 1 (the layer's cuts
 *  turn it into its types' weights, `mixWeights`), b = the heap's own base about the layer's (pass 3, W2b part C: 0.5 + 0.5 · metres /
 *  `baseScaleOf`, `cloudMap.ts`' `baseEncOf`; until part C the wetness, which moved to the second slice's r as the rain rate), a = the
 *  cell's top 0 to 1 (a cellular cloud's own height as a share of the layer's thickness; 1 where the layer is continuous). The second slice
 *  (W2b part B: rain rate, core, tower, level / 4) is the twin's alone, which the rain at the camera reads (`cloudMap.ts`' `evalTexel`); no
 *  picture of the card has held it since the shape rebuild's step 2. The third (its pages after the first's, `CUT_PAGE0`) is the cut's (the local cover, the
 *  place's rank among the heaps, its wetness, the towers' soft spot: `cloudMap.ts`' `cutTexelInto`), read beside the first (`cutPair`).
 */
export const CLOUD_MAP_RINGS = {
  near: { size: 512, span: 64000 },
  far: { size: 256, span: 256000 },
} as const;

/** The type weights at a mix value: the pure form of the face's `weights` (into `out`, three numbers summing to 1). */
export function mixWeights(count: number, cut0: number, cut1: number, soft: number, m: number, out: Float32Array | Float64Array | number[]): void {
  if (count <= 1) {
    out[0] = 1;
    out[1] = 0;
    out[2] = 0;
    return;
  }
  const s = soft > 1e-4 ? soft : 1e-4;
  // A smooth step across each cut, so the patches' borders blend over `soft` of the mix value.
  let a = (m - (cut0 - s)) / (2 * s);
  a = a < 0 ? 0 : a > 1 ? 1 : a;
  const w1 = a * a * (3 - 2 * a);
  if (count === 2) {
    out[0] = 1 - w1;
    out[1] = w1;
    out[2] = 0;
    return;
  }
  let b = (m - (cut1 - s)) / (2 * s);
  b = b < 0 ? 0 : b > 1 ? 1 : b;
  const w2 = b * b * (3 - 2 * b);
  out[0] = 1 - w1;
  out[1] = w1 - w2;
  out[2] = w2;
}

// (The older pure forms of a layer's cuts and cover, `mixCuts`, `coverAtLevel` and `coverNow`, were called by nothing but a test
// since the cuts went per level (`levelMixInto`) and the cover into `packStack`'s own arithmetic; removed in the shape rebuild's
// step 2.)

/**
 * What a frame hands `packStack` beyond the layers: the ground's y, the level, the hour's swing, each layer's drift and wind,
 * the level's wetness and how many places force their weather; and what the packing hands back, each layer's band top now.
 * Kept records, written in place (nothing a frame makes).
 */
export interface CloudStackFrame {
  groundY: number;
  level: number;
  /** -1 (the night's least) to 1 (the afternoon's peak): what `diurnal` is multiplied by. */
  hour: number;
  /** The level's wetness now, 0 to 1 (`CLOUD_MAP_TUNE`'s ramp), times each type's `wet` on the card. */
  wet: number;
  /** Each layer's drift modulo `CLOUD_DRIFT_WRAP` (x, z) and its wind (x, z), four numbers a layer. */
  drift: Float64Array;
  seconds: number;
  /**
   * How many places force their weather (the run's regions; a whole number). With none, a layer whose cover now is nought is
   * packed with count 0, so the map skips its slot and the march its band; with some, its slot is laid, since a place forced
   * to rain lays cloud where the layer holds none.
   */
  regions: number;
  /**
   * Written by the packing: each layer's band top now, world y (its base plus its thickness times the tallest of its types
   * present at this level, each type's column its thickness over the tallest of the layer's types'), what the march's bands
   * reach to (`packBands`), so a fair-weather deck that holds storm towers only at its stormy levels is walked no higher than
   * its heaps on a fair day.
   */
  bandTop: Float64Array;
  /**
   * Pass 3, W2b part B: how far the world-fixed weather field may move the level up and down anywhere now (levels; the run's,
   * from `CLOUD_MAP_TUNE`'s `weatherAmp`, `wetNarrow` and the wetness), so a layer clear at the level now but cloudy where the
   * field raises it keeps its slot (its count). Nought both ways is the rule before the field: the level now alone.
   */
  reachUp: number;
  reachDown: number;
  /**
   * Pass 3, W2b part D (part B's checker, item 2): how much each deck's cover is held to its cover now on average over the field
   * (`CLOUD_MAP_TUNE.holdMean`, the run's), 0 to 1.
   */
  hold: number;
  /** And the cover at either end over which the hold gives way (`CLOUD_MAP_TUNE.holdEnds`, the run's). */
  holdEnds: number;
}

/** A kept frame record. */
export function newStackFrame(): CloudStackFrame {
  return { groundY: 0.5, level: 0.5, hour: 0.5, wet: 0.5, drift: new Float64Array(CLOUD_LAYER_MAX * 4), seconds: 0.5, regions: 0, bandTop: new Float64Array(CLOUD_LAYER_MAX), reachUp: 0, reachDown: 0, hold: 0.5, holdEnds: 0.1 };
}

/**
 * Pass 3, W2b part D (part B's checker, item 2): the shift a deck's every place takes off its cover (s6.z) so its cover on
 * average over the weather field is its cover now. The field moves the level by place, uniformly in its rank: half the world
 * spread evenly from the level less `down` to the level, half from the level to it plus `up` (`cloudMap.ts`' item 1: the rank
 * `u` gives `down · (2u − 1)` under a half and `up · (2u − 1)` over). A place's cover is its deck's cover line at its level (the
 * five covers by level, carried on past 0 and 4 by its end segments) plus the swing, less the shift, clamped to 0 to 1, so its
 * mean over the field is in closed form: each piece of the line between whole levels is a line `g` in the level, and the
 * integral of clamp(g) is `G(g) / slope` with `G` = 0 under nought, `g² / 2` to one, `g − ½` over. The shift is found by halving
 * (the mean falls as the shift grows) so the mean is the cover now on a fair day; the target eases to the field's own mean as
 * the level's wetness rises (on a wet day the field only adds, by design), as `hold` falls, and within `ends` of cover of either
 * end (`holdEnds`). Into `MEAN_SHIFT[0]`; allocates nothing (every sum carried in `MS`).
 */
export const MEAN_SHIFT = new Float64Array(1);
const MS = new Float64Array(8);
/**
 * `meanShiftKept`'s inputs, a kept record (the frame's packing writes them and hands the call no number: a double handed to a
 * call the compiler does not build in is a number made, and whether it is built in hangs on the frame's size): the swing now,
 * the level, the field's reach up and down, the wetness, the hold and its ends.
 */
export const MEAN_IN = new Float64Array(7);
export function meanShiftInto(covers: ArrayLike<number>, at: number, swing: number, level: number, up: number, down: number, wet: number, hold: number, ends: number): void {
  MEAN_IN[0] = swing;
  MEAN_IN[1] = level;
  MEAN_IN[2] = up;
  MEAN_IN[3] = down;
  MEAN_IN[4] = wet;
  MEAN_IN[5] = hold;
  MEAN_IN[6] = ends;
  meanShiftKept(covers, at);
}
export function meanShiftKept(covers: ArrayLike<number>, at: number): void {
  const swing = MEAN_IN[0];
  const level = MEAN_IN[1];
  const up = MEAN_IN[2];
  const down = MEAN_IN[3];
  const wet = MEAN_IN[4];
  const hold = MEAN_IN[5];
  const ends = MEAN_IN[6];
  MEAN_SHIFT[0] = 0;
  if (!(hold > 0) || !(up > 0 || down > 0)) return;
  // The cover now, as the packing works it (the level held to 0 to 4).
  const lv = Math.min(CLOUD_LEVELS - 1, Math.max(0, level));
  const lo = Math.floor(lv);
  const hi = Math.min(CLOUD_LEVELS - 1, lo + 1);
  const cNow = Math.min(1, Math.max(0, covers[at + lo] + (lv - lo) * (covers[at + hi] - covers[at + lo]) + swing));
  // The hold gives way over `ends` of cover at either end (`holdEnds`), so a deck clear now still lays its weather where the field
  // raises the level (part B's slot rule) and a whole one keeps the field's holes on a fair day.
  const ee = Math.min(1, Math.max(0, Math.min(cNow, 1 - cNow) / Math.max(ends, 1e-6)));
  const keepHold = hold * (1 - wet) * ee * ee * (3 - 2 * ee);
  // MS[0] the shift tried, MS[1] the mean at it, MS[2] a half's sum, MS[3] and MS[4] the bracket, MS[5] the target.
  for (let it = 0; it < 42; it++) {
    MS[0] = it === 0 ? 0 : 0.5 * (MS[3] + MS[4]);
    MS[1] = 0;
    for (let h = 0; h < 2; h++) {
      const a = h === 0 ? level - down : level;
      const b = h === 0 ? level : level + up;
      MS[2] = 0;
      if (b - a < 1e-9) {
        // A half of no width: the cover at the level itself.
        const k = Math.min(3, Math.max(0, Math.floor(a)));
        const g = covers[at + k] + (a - k) * (covers[at + k + 1] - covers[at + k]) + swing - MS[0];
        MS[1] += 0.5 * Math.min(1, Math.max(0, g));
        continue;
      }
      for (let k = 0; k < 4; k++) {
        const x0 = Math.max(a, k === 0 ? -1e9 : k);
        const x1 = Math.min(b, k === 3 ? 1e9 : k + 1);
        if (!(x1 > x0)) continue;
        const slope = covers[at + k + 1] - covers[at + k];
        const p = covers[at + k] - k * slope + swing - MS[0];
        const g0 = p + slope * x0;
        const g1 = p + slope * x1;
        if (Math.abs(slope) < 1e-12) MS[2] += (x1 - x0) * Math.min(1, Math.max(0, g0));
        else {
          const q0 = Math.min(1, Math.max(0, g0));
          const q1 = Math.min(1, Math.max(0, g1));
          MS[2] += (0.5 * q1 * q1 + Math.max(0, g1 - 1) - (0.5 * q0 * q0 + Math.max(0, g0 - 1))) / slope;
        }
      }
      MS[1] += (0.5 * MS[2]) / (b - a);
    }
    if (it === 0) {
      // The field's own mean (no shift) and the target: the cover now on a fair day, the field's own as the wetness rises.
      MS[5] = cNow + (1 - keepHold) * (MS[1] - cNow);
      if (Math.abs(MS[1] - MS[5]) < 1e-9) return;
      MS[3] = -2;
      MS[4] = 2;
      continue;
    }
    if (MS[1] > MS[5]) MS[3] = MS[0];
    else MS[4] = MS[0];
  }
  MEAN_SHIFT[0] = 0.5 * (MS[3] + MS[4]);
}

/**
 * Pass 3, W2b part D (part B's checker, item 3): the map's mix channel holds the type weights' coordinate, `w1 / 2 + w2` (0 the
 * first type whole, a half the second, 1 the third), worked at each place's own cuts (the level the weather field gives it), so
 * the march weighs the types of the place's own weather with no cut of its own. Its inverse into `out`: exact wherever at most
 * two neighbouring types blend (the mix's soft borders), as they do unless two cuts stand within twice `CLOUD_MIX_SOFT`.
 */
export function mixCodeOf(w1: number, w2: number): number {
  return 0.5 * w1 + w2;
}
export function mixDecodeInto(tau: number, out: Float32Array | Float64Array | number[]): void {
  const t = tau < 0 ? 0 : tau > 1 ? 1 : tau;
  const lo = t <= 0.5 ? 1 - 2 * t : 0;
  const hi = t > 0.5 ? 2 * t - 1 : 0;
  out[0] = lo;
  out[1] = 1 - lo - hi;
  out[2] = hi;
}

/**
 * The most cover a layer's covers by level (five, from `at` in `covers`) plus the swing lay anywhere between the levels `lo`
 * and `hi` (`lo` ≤ `hi`), clamped to 0 to 1: the line between whole levels, carried on past 0 and 4 by its end segments (the
 * map's: the weather field's level is never clamped), at the range's ends and its whole levels between. Pass 3, W2b part B:
 * whether the weather field can lay any of the layer anywhere now. The answer into `MOST_COVER[0]` (a number handed back from a
 * call the compiler leaves out is a number made, and the frame's packing calls this). Allocates nothing.
 */
export const MOST_COVER = new Float64Array(1);
/** Pass 3, W2b part D: `mostCoverKept`'s inputs (the swing less the mean's shift, the lowest and highest level), a kept record. */
export const MOST_IN = new Float64Array(3);
export function mostCoverIn(covers: ArrayLike<number>, at: number, swing: number, lo: number, hi: number): void {
  MOST_IN[0] = swing;
  MOST_IN[1] = lo;
  MOST_IN[2] = hi;
  mostCoverKept(covers, at);
}
export function mostCoverKept(covers: ArrayLike<number>, at: number): void {
  const swing = MOST_IN[0];
  const lo = MOST_IN[1];
  const hi = MOST_IN[2];
  const b = hi > lo ? hi : lo;
  let ia = Math.floor(lo);
  ia = ia < 0 ? 0 : ia > CLOUD_LEVELS - 2 ? CLOUD_LEVELS - 2 : ia;
  let ib = Math.floor(b);
  ib = ib < 0 ? 0 : ib > CLOUD_LEVELS - 2 ? CLOUD_LEVELS - 2 : ib;
  let most = covers[at + ia] + (lo - ia) * (covers[at + ia + 1] - covers[at + ia]);
  most = Math.max(most, covers[at + ib] + (b - ib) * (covers[at + ib + 1] - covers[at + ib]));
  for (let k = 0; k < CLOUD_LEVELS; k++) if (k > lo && k < b) most = Math.max(most, covers[at + k]);
  MOST_COVER[0] = Math.min(1, Math.max(0, most + swing));
}

const shareScratch = new Float64Array(CLOUD_MIX_MAX);

/**
 * A layer's mix at a whole level k into `out` from `at`: its cuts (the cumulative shares at that level: the mix value is
 * near-uniform over 0 to 1, the map's noise ranked to be, so they are where one type gives way to the next) and the
 * tallest of its types present there, as a share of the layer's thickness (each type's column its own thickness over the
 * tallest of the layer's types', `CLOUD_TYPE_TUNE`; one for a layer of one type). Allocates nothing; not a frame's path.
 */
export function levelMixInto(L: CloudLayer, k: number, out: Float64Array, at: number): void {
  const n = L.types.length < CLOUD_MIX_MAX ? L.types.length : CLOUD_MIX_MAX;
  let total = 0;
  let thMax = 1;
  for (let i = 0; i < n; i++) {
    const row = L.levelShares ? L.levelShares[i] : null;
    const s = Math.max(0, row ? row[k] : L.shares[i]);
    shareScratch[i] = s;
    total += s;
    thMax = Math.max(thMax, CLOUD_TYPE_TUNE[L.types[i]].thickness);
  }
  if (!(total > 0) || n <= 1) {
    out[at] = 1;
    out[at + 1] = 1;
  } else {
    const s0 = shareScratch[0] / total;
    out[at] = s0;
    out[at + 1] = n > 2 ? s0 + shareScratch[1] / total : 1;
  }
  // With no share anywhere the cuts give the first type everywhere, so its column is the one that stands.
  let top = 0;
  for (let i = 0; i < n; i++) if (shareScratch[i] > 0 || (!(total > 0) && i === 0)) top = Math.max(top, CLOUD_TYPE_TUNE[L.types[i]].thickness / thMax);
  out[at + 2] = top > 0 ? top : 1;
}

const mixLo = new Float64Array(3);
const mixHi = new Float64Array(3);
const mixAt = new Float64Array(3);
/** Pass 3, W2b part D: the frame's packing's carried most (a kept slot: a max carried round a loop from nought is a number made). */
const TOP_MOST = new Float64Array(1);

/**
 * The stack into the card's layout (`CLOUD_STACK_FLOATS` numbers, `out`), at most `CLOUD_LAYER_MAX` layers; the rest
 * zeroed, and each layer's band top into `f.bandTop`. Returns how many slots are in use (the frame's `layers`). Allocates
 * nothing.
 */
export function packStack(layers: readonly CloudLayer[], f: CloudStackFrame, out: Float32Array): number {
  const n = layers.length < CLOUD_LAYER_MAX ? layers.length : CLOUD_LAYER_MAX;
  const V = CLOUD_LAYER_VEC4 * 4;
  const lv = Math.min(CLOUD_LEVELS - 1, Math.max(0, f.level));
  const lo = Math.floor(lv);
  const hi = lo + 1 < CLOUD_LEVELS ? lo + 1 : lo;
  const fr = lv - lo;
  // Step 2's part A: the clouds' one scale (`cloudScale.ts`), folded in here for every reader of the stack: each layer's base and
  // top over the ground, its band's top, its cells and its mix patches are the scale times the layer's own (a layer's numbers are
  // cloud space; the stack is the world's). At 1 every slot is what it was, to the bit.
  const sc = CLOUD_SCALE[0];
  const sheet = sheetLayerOf(layers);
  for (let i = 0; i < n; i++) {
    const L = layers[i];
    const o = i * V;
    const baseY = f.groundY + sc * L.base;
    out[o] = baseY;
    out[o + 1] = baseY + sc * L.thickness;
    out[o + 2] = L.density;
    out[o + 3] = L.edge;
    const k = L.types.length < CLOUD_MIX_MAX ? L.types.length : CLOUD_MIX_MAX;
    out[o + 4] = k > 0 ? cloudTypeIndex(L.types[0]) : 0;
    out[o + 5] = k > 1 ? cloudTypeIndex(L.types[1]) : out[o + 4];
    out[o + 6] = k > 2 ? cloudTypeIndex(L.types[2]) : out[o + 5];
    // The cuts at the level now, each whole level's eased (as the frame's form eases them).
    levelMixInto(L, lo, mixLo, 0);
    levelMixInto(L, hi, mixHi, 0);
    out[o + 8] = mixLo[0] + fr * (mixHi[0] - mixLo[0]);
    out[o + 9] = mixLo[1] + fr * (mixHi[1] - mixLo[1]);
    out[o + 10] = CLOUD_MIX_SOFT;
    // `coverNow` written out: a number handed back from a call the compiler leaves out is a number made.
    const ca = L.cover[lo];
    const swing = L.diurnal * f.hour;
    const cov = Math.min(1, Math.max(0, ca + fr * (L.cover[hi] - ca) + swing));
    out[o + 11] = cov;
    // Pass 3, W2b part B: the covers by level and the swing now, for the weather field's level at each place. Part D: the
    // shift that holds the deck's mean over the field (`meanShiftInto`). s6.w the mark of the sheet's layer, nought for every other (the
    // storms' written over it).
    for (let c = 0; c < CLOUD_LEVELS; c++) out[o + 20 + c] = L.cover[c];
    out[o + 25] = swing;
    meanShiftInto(L.cover, 0, swing, f.level, f.reachUp, f.reachDown, f.wet, f.hold, f.holdEnds);
    out[o + 26] = MEAN_SHIFT[0];
    out[o + STACK_MARK] = i === sheet ? SHEET_MARK : 0;
    // Part D (part B's checker, item 3): the cuts at every whole level (s7 to s9), and the levels the field reaches now.
    for (let c = 0; c < CLOUD_LEVELS; c++) {
      levelMixInto(L, c, mixAt, 0);
      out[o + 28 + c] = mixAt[0];
      out[o + 33 + c] = mixAt[1];
    }
    out[o + 38] = f.level - f.reachDown;
    out[o + 39] = f.level + f.reachUp;
    // Off, or clear now and wherever the weather field reaches with no place forcing its weather: count 0, nothing laid and
    // nothing read. With the field's reach at nought, the level now alone (`mostCoverIn` of one level is `cov`). Part D: the
    // shift taken off (a deck the hold keeps clear everywhere lays nothing).
    mostCoverIn(L.cover, 0, swing - out[o + 26], lv - f.reachDown, lv + f.reachUp);
    out[o + 7] = L.on ? k * Math.min(1, Math.ceil(Math.max(cov, MOST_COVER[0])) + f.regions) : 0;
    // Part D: the band reaches the tallest type present anywhere the field reaches now (each whole level it spans).
    const kLo = Math.min(CLOUD_LEVELS - 1, Math.max(0, Math.floor(lv - f.reachDown)));
    const kHi = Math.min(CLOUD_LEVELS - 1, Math.max(0, Math.ceil(lv + f.reachUp)));
    let topShare = 0;
    for (let c = kLo; c <= kHi; c++) {
      levelMixInto(L, c, mixAt, 0);
      topShare = Math.max(topShare, mixAt[2]);
    }
    f.bandTop[i] = baseY + sc * L.thickness * topShare;
    const d = i * 4;
    out[o + 12] = f.drift[d];
    out[o + 13] = f.drift[d + 1];
    out[o + 14] = f.drift[d + 2];
    out[o + 15] = f.drift[d + 3];
    out[o + 16] = sc * L.cellSize;
    out[o + 17] = sc * L.mixScale;
    out[o + 18] = f.wet;
    out[o + 19] = L.seed & 0xffffff;
  }
  for (let i = n * V; i < CLOUD_STACK_FLOATS; i++) out[i] = 0;
  return n;
}

/**
 * What `packCovers` keeps a layer for the frame, `COVER_FLOATS` numbers: its covers by level, its diurnal swing, its two
 * cuts by level, its tallest type's column share by level, and its type count (0 off).
 */
export const COVER_AT = { cover: 0, swing: CLOUD_LEVELS, cut0: CLOUD_LEVELS + 1, cut1: 2 * CLOUD_LEVELS + 1, top: 3 * CLOUD_LEVELS + 1, count: 4 * CLOUD_LEVELS + 1 } as const;
export const COVER_FLOATS = 4 * CLOUD_LEVELS + 2;

/** The stack's still parts the frame reads (`COVER_AT`) into a kept array (`CLOUD_LAYER_MAX × COVER_FLOATS`), when the stack changes. */
export function packCovers(layers: readonly CloudLayer[], out: Float64Array): void {
  const n = layers.length < CLOUD_LAYER_MAX ? layers.length : CLOUD_LAYER_MAX;
  const A = COVER_AT;
  for (let i = 0; i < n; i++) {
    const L = layers[i];
    const c = i * COVER_FLOATS;
    for (let k = 0; k < CLOUD_LEVELS; k++) {
      out[c + A.cover + k] = L.cover[k];
      levelMixInto(L, k, mixLo, 0);
      out[c + A.cut0 + k] = mixLo[0];
      out[c + A.cut1 + k] = mixLo[1];
      out[c + A.top + k] = mixLo[2];
    }
    out[c + A.swing] = L.diurnal;
    out[c + A.count] = L.on ? (L.types.length < CLOUD_MIX_MAX ? L.types.length : CLOUD_MIX_MAX) : 0;
  }
}

/**
 * The frame's own slots of a stack packed already (`packStack` when the layers last changed): each layer's cover now (its
 * level's, plus its swing at the hour), its cuts and its count at the level now, its drift and wind and the level's wetness,
 * and its band top into `f.bandTop`, read off kept arrays and the frame's record alone, so the frame reads no layer's record
 * (a field of a record whose shape the compiler does not know is a number made at a read: CLAUDE.md). The frame's form of
 * `packStack`: the same numbers. Allocates nothing.
 */
export function packStackFrame(count: number, covers: Float64Array, f: CloudStackFrame, out: Float32Array): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  const A = COVER_AT;
  const lv = Math.min(CLOUD_LEVELS - 1, Math.max(0, f.level));
  const lo = Math.floor(lv);
  const hi = Math.min(CLOUD_LEVELS - 1, lo + 1);
  const fr = lv - lo;
  const hour = f.hour;
  const wet = f.wet;
  const dr = f.drift;
  const regions = f.regions;
  const tops = f.bandTop;
  const up = f.reachUp;
  const down = f.reachDown;
  const hold = f.hold;
  const holdEnds = f.holdEnds;
  for (let i = 0; i < count; i++) {
    const o = i * V;
    const c = i * COVER_FLOATS;
    const ca = covers[c + lo];
    const swing = covers[c + A.swing] * hour;
    const cov = Math.min(1, Math.max(0, ca + fr * (covers[c + hi] - ca) + swing));
    out[o + 11] = cov;
    // Pass 3, W2b part B: the swing now beside the covers by level (written when the stack was packed), and the count that
    // keeps a layer the weather field lays somewhere though the level now holds none of it.
    out[o + 25] = swing;
    // Pass 3, W2b part D: the shift that holds the deck's mean over the field, and the levels the field reaches now.
    // Their inputs through kept records: the frame hands the calls no number.
    MEAN_IN[0] = swing;
    MEAN_IN[1] = f.level;
    MEAN_IN[2] = up;
    MEAN_IN[3] = down;
    MEAN_IN[4] = wet;
    MEAN_IN[5] = hold;
    MEAN_IN[6] = holdEnds;
    meanShiftKept(covers, c + A.cover);
    out[o + 26] = MEAN_SHIFT[0];
    out[o + 38] = f.level - down;
    out[o + 39] = f.level + up;
    MOST_IN[0] = swing - MEAN_SHIFT[0];
    MOST_IN[1] = lv - down;
    MOST_IN[2] = lv + up;
    mostCoverKept(covers, c + A.cover);
    // Written by arithmetic, never a conditional (a conditional write of a whole number boxes the local: CLAUDE.md).
    out[o + 7] = covers[c + A.count] * Math.min(1, Math.ceil(Math.max(cov, MOST_COVER[0])) + regions);
    const a0 = covers[c + A.cut0 + lo];
    out[o + 8] = a0 + fr * (covers[c + A.cut0 + hi] - a0);
    const a1 = covers[c + A.cut1 + lo];
    out[o + 9] = a1 + fr * (covers[c + A.cut1 + hi] - a1);
    // Part D: the band reaches the tallest type present at any whole level the field spans now (`frUp` is its rule with no field).
    const kLo = Math.min(CLOUD_LEVELS - 1, Math.max(0, Math.floor(lv - down)));
    const kHi = Math.min(CLOUD_LEVELS - 1, Math.max(0, Math.ceil(lv + up)));
    TOP_MOST[0] = 0;
    for (let k = kLo; k <= kHi; k++) TOP_MOST[0] = Math.max(TOP_MOST[0], covers[c + A.top + k]);
    tops[i] = out[o] + (out[o + 1] - out[o]) * TOP_MOST[0];
    const d = i * 4;
    out[o + 12] = dr[d];
    out[o + 13] = dr[d + 1];
    out[o + 14] = dr[d + 2];
    out[o + 15] = dr[d + 3];
    out[o + 18] = wet;
  }
}

/**
 * The mix's cuts' half width, a share of the mix value: the patches' borders blend over this much either side. A dial: 0.08
 * gives borders about a sixth of a patch wide, so two types meet in a band rather than a line.
 */
export let CLOUD_MIX_SOFT = 0.08;
export function setMixSoft(v: number): void {
  CLOUD_MIX_SOFT = v < 0.001 ? 0.001 : v > 0.5 ? 0.5 : v;
}

/**
 * The types' profiles into the card's layout (`CLOUD_TYPE_FLOATS` numbers), its free lanes (p0, p1.yz, p2.z) written nought.
 * Allocates nothing.
 */
export function packTypes(out: Float32Array): void {
  for (let i = 0; i < CLOUD_TYPE_COUNT; i++) {
    const p = CLOUD_TYPE_TUNE[CLOUD_TYPES[i]];
    const o = i * CLOUD_TYPE_VEC4 * 4;
    out[o] = 0;
    out[o + 1] = 0;
    out[o + 2] = 0;
    out[o + 3] = 0;
    out[o + 4] = p.cells;
    out[o + 5] = 0;
    out[o + 6] = 0;
    out[o + 7] = p.stretch;
    out[o + 8] = p.density;
    out[o + 9] = p.wet;
    out[o + 10] = 0;
    out[o + 11] = p.thickness;
  }
}

const bandLo = new Float64Array(CLOUD_LAYER_MAX);
const bandHi = new Float64Array(CLOUD_LAYER_MAX);

/**
 * The march's bands from a packed stack (`packStack`'s `out` and its count): the drawn layers' [baseY, top] (a layer of count
 * 0, or of no density, is left out, and the one the high clouds' sheet draws, `SHEET_MARK`; its top `tops`' where given, the packing's
 * band tops, else its whole thickness), sorted by base and merged where they overlap or touch, into `out` (`CLOUD_BAND_FLOATS`). Returns
 * how many. Allocates nothing.
 * Pass 3, W2b part C: each band reaches `BAND_UNDER[0]` metres under its layer's base (the run writes the map's `baseSpread`
 * there: each heap stands on its own base, as much as that under the layer's), so the march walks down to the lowest base a
 * heap may have; nought (its start) is the bands as before. A kept record, not an argument: a fraction handed to a call the
 * compiler leaves out is a number made. Pass 3, W2b part D: the run writes the ground's reach under the world's ground into it
 * too, by `baseTerrain`.
 */
export const BAND_UNDER = new Float64Array(1);
/** The hero storm's own layer (its place in the stack, -1 none), its foot and its top (world y, `cloudHero.ts`' `HERO_REACH`): that layer's band holds it whole. */
export const BAND_HERO = Float64Array.of(-1, 0, 0);
export function packBands(stack: Float32Array, count: number, out: Float32Array, tops?: Float64Array | null): number {
  const V = CLOUD_LAYER_VEC4 * 4;
  let n = 0;
  const below = BAND_UNDER[0] > 0 ? BAND_UNDER[0] : 0;
  for (let i = 0; i < count; i++) {
    const o = i * V;
    if (!(stack[o + STACK_COUNT] > 0) || !(stack[o + STACK_DENSITY] > 0) || stack[o + STACK_MARK] > 0.5) continue;
    // Insertion by base, in place.
    let j = n;
    let lo = stack[o] - below;
    let hi = tops ? tops[i] : stack[o + 1];
    if (i === BAND_HERO[0]) {
      if (BAND_HERO[1] < lo) lo = BAND_HERO[1];
      if (BAND_HERO[2] > hi) hi = BAND_HERO[2];
    }
    // (A storm deck whose storms all stand past the march is handed a top under every base: the march walks none of it.)
    if (hi < lo) continue;
    while (j > 0 && bandLo[j - 1] > lo) {
      bandLo[j] = bandLo[j - 1];
      bandHi[j] = bandHi[j - 1];
      j--;
    }
    bandLo[j] = lo;
    bandHi[j] = hi;
    n++;
  }
  let m = 0;
  for (let i = 0; i < n; i++) {
    if (m > 0 && bandLo[i] <= out[(m - 1) * 4 + 1]) {
      if (bandHi[i] > out[(m - 1) * 4 + 1]) out[(m - 1) * 4 + 1] = bandHi[i];
      continue;
    }
    out[m * 4] = bandLo[i];
    out[m * 4 + 1] = bandHi[i];
    out[m * 4 + 2] = 0;
    out[m * 4 + 3] = 0;
    m++;
  }
  for (let i = m * 4; i < CLOUD_BAND_FLOATS; i++) out[i] = 0;
  return m;
}

/** A vector's four lanes (three's `Vector4`, read only). */
interface Lanes4 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}
/**
 * The clouds' consolidation, C2.3: each layer's reach and band as the march's writer kept them this frame (`cloudMarch.ts`' `u.rch`:
 * reach, its fade's start, the band's bottom, its top), handed over once by the march as it loads, so the map's upload can work each
 * band's reach from them (`bandReachInto`). Null until then.
 */
export const BAND_REACH: { rch: readonly Lanes4[] | null } = { rch: null };
/**
 * The clouds' consolidation, C2.3: each band's reach into its spare third lane (`bands`, `packBands`' out, every band slot): the
 * farthest-reaching layer standing in it, nought where none does, as the march's start worked it a pixel (pass 3, wave 2's maker T) from
 * the same numbers on the card: each number rounded to the f32 the card is handed (`Math.fround`), a layer standing in the band where
 * its bottom is at most the band's top and its top at least the band's bottom, the largest of their reaches and nought. Allocates nothing.
 */
export function bandReachInto(bands: Float32Array, rch: readonly Lanes4[]): void {
  const n = rch.length < CLOUD_LAYER_MAX ? rch.length : CLOUD_LAYER_MAX;
  for (let b = 0; b < CLOUD_LAYER_MAX; b++) {
    const lo = bands[b * 4];
    const hi = bands[b * 4 + 1];
    let rb = 0;
    for (let l = 0; l < n; l++) {
      const r = rch[l];
      const v = Math.fround(r.z) <= hi && Math.fround(r.w) >= lo ? Math.fround(r.x) : 0;
      if (v > rb) rb = v;
    }
    bands[b * 4 + 2] = rb;
  }
}

// ------------------------------------------------------------------------------------------------ the GPU face

/** A node of three's shading language (the port types them loosely, as every GPU file does). */
type Tsl = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * The map's GPU face: what the march, the shadow map and the bakes call to read the map, built once a session by
 * `cloudMapGpu.ts` (`cloudMapFace()`), whether the map behind it is the GPU's compute or the twin's upload. Every read is at a
 * named level (a plain read takes its level from the pixel's neighbours, undefined in a loop that differs per pixel; three turns WGSL's
 * check of it off in its fragment programs, so nothing refuses one and the suites' pins are the guard), so it may be called inside any loop.
 */
export interface CloudMapFace {
  // Every reader reads the map as the cut does, `cutPair` and `cutCover`, but for the high clouds' sheet, `farTap`. A layer is an int node, 0
  // to `CLOUD_LAYER_MAX − 1`, and a place is RELATIVE TO THE CAMERA, a vec3 node in metres whose y is not read.
  /**
   * The role swap: a low layer's first slice (cover, mix, base, top) and third as stored (vec4(the local cover, the place's rank among
   * the heaps, its wetness, the towers' soft spot), `cloudMap.ts`' `cutPlaceOf`) at a place relative to the camera, in
   * one branch, into `out`'s two vec4 variables; the far ring read by one bilinear tap of each (the cut reads only slow fields there).
   * Past the far ring `out` is left as the caller started it. Read by the cut on our map (`cloudMarch.ts`).
   */
  cutPair(layer: Tsl, rel: Tsl, out: [Tsl, Tsl]): void;
  /**
   * The role swap's fixer: a low layer's third slice alone by `cutPair`'s rule (the near ring, the far one bilinear tap; past the far
   * ring nought): a light step's own cover and wetness, read where it stands since the calibrated cut is steep near a whole cover.
   */
  cutCover(layer: Tsl, rel: Tsl): Tsl;
  /**
   * The far ring alone, by one bilinear tap: a layer's first slice (0) or its third (2) at a place within that ring. The high clouds' sheet
   * reads the map so (`cirrusSheetGpu.ts`): its cover is a mean over some kilometres, which the near ring's finer texels add nothing to.
   */
  farTap(layer: Tsl, rel: Tsl, slice: 0 | 2): Tsl;
  /**
   * Step 3's part 3: the storm slice at a place relative to the camera (`cloudStormSlice.ts`): vec4(the anvil's shape, the age of the
   * storm that gives it, its core weight k, k times how far its top stands under the layer's storm top), one bilinear tap of the far
   * ring's 16-bit page of the layer. Read only in a storm layer (its stack slot's s6.w minus one), within the storm reach.
   */
  stormAt(layer: Tsl, rel: Tsl): Tsl;
  /**
   * Step 3's part 4: the storm slice's life page at a place relative to the camera (`cloudStormSlice.ts`): vec4(k times Growing, k times
   * Dying, k times the rain phase, k) of the storm that gives it, one bilinear tap of the same picture's life page of the layer, read only
   * where a storm's core stands (`stormAt`'s k over nought) and a sheet of the layer's own is laid.
   */
  stormLifeAt(layer: Tsl, rel: Tsl): Tsl;
  /**
   * Step 3's part 5 and his notes of 4 December: the storm slice's second page at a place (vec4(the broad base's weight kb, kb times how
   * far under the layer's storm top its top stands, part 6's stretch x and z in metres)), one tap of the same picture: no binding more.
   */
  stormTwoAt(layer: Tsl, rel: Tsl): Tsl;
  /**
   * The layer's type weights (vec3, summing to 1) at the map's mix channel. Pass 3, W2b part D: the channel holds the weights'
   * type coordinate worked at each place's own cuts (`mixCodeOf`), so the weights are `mixDecodeInto`'s on the card and need no
   * cut of the layer's.
   */
  weights(layer: Tsl, mix: Tsl): Tsl;
  // (Pass 3, W2b part D's `groundRise`, the ground under a place written for pass 5's fog, was never called by any graph and
  // never compiled; it was removed in the shape rebuild's step 2. In the density's layer loop a read of the ground cost High
  // 0.3 ms in flight inside six layers even with no layer asking, so a fog pass reads the ground in a graph of its own.)
  /** The layer's slot k (0 to `CLOUD_LAYER_VEC4 − 1`) of the stack: a vec4 node (`s0` to `s9` above). */
  slot(layer: Tsl, k: number): Tsl;
  /** A type's profile slot k (0 to `CLOUD_TYPE_VEC4 − 1`): a vec4 node (`p0` to `p2` above); `type` an int node. */
  typeSlot(type: Tsl, k: number): Tsl;
  /** The frame's vec4 (layers, bands, level, seconds) and band i's vec4 (loY, hiY, its reach (C2.3's `bandReachInto`), 0). */
  readonly frame: Tsl;
  band(i: Tsl): Tsl;
  /** The empty-air jump (`cloudJump.ts`): a layer's offsets into its wrapped rings, vec4 (the near ring's x and z, the far's). */
  ringOff(layer: Tsl): Tsl;
  /** The empty-air jump: a layer's bound at a cell of its grid (vec4: the lowest and highest height it can draw at there, 0, 0). */
  jumpBound(layer: Tsl, cell: Tsl): Tsl;
}
