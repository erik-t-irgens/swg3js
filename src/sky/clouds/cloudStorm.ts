// Storms (pass 3's shape rebuild, step 3: storm life and the anvil; the brief is `A:\swg3js\port\pass3-design\shape-rebuild\
// storm-life.md`, the owner's answers of 2 December bind it). A storm is today's cumulonimbus, drawn by the same noise and the same
// cut, only born, grown and dying as a storm: the deck's cumulonimbus share is how many are born.
//
// Part 1 (this file's first half): each world's storm ceiling (its climate's, `cloudClimate.ts`), the Storms switch, and the numbers a
// storm layer hands the march: a STORM LAYER (a layer holding cumulonimbus at any whole level the weather field spans now, or with a
// storm of its table alive in its window; since the check of step 3, a storm deck, which lays no cloud of its own, only while one of its
// storms is near enough to be seen: `STORM_NEAR`) has its storm's top in its stack slot, and whatever gates the layer by its top takes
// it (`top`, the ceiling here; part 5 raises it by the overshoot), the march walking its band to the storms near (`STORM_BAND`, the
// check of step 3; part 1 walked it to the ceiling). Off, every number is step 2's to the bit: no ceiling, today's anvil at the deck's
// top, a storm deck drawn nowhere.
//
// The dials of the Storms tab that the parts read are here (`STORM_TUNE`), with their starts and reasons; lengths and speeds go
// through the clouds' one scale where they are handed over (`cloudScale.ts`), lives never.
//
// Pure: no three, no DOM.
import { BORDER_NEVER, BORDER_NOW, BORDER_SEE } from './cloudBorder.ts';
import { BAND_HERO, BAND_UNDER, CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_LEVELS, CLOUD_TYPES, CLOUD_TYPE_VEC4 } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';

/** Cumulonimbus's index in `CLOUD_TYPES` (the storm type). */
export const CB_TYPE = CLOUD_TYPES.indexOf('cumulonimbus');
/** Towering cumulus's index (part 3's stand-in: a cumulonimbus weight with no storm on it is drawn by its numbers). */
export const TOWERING_TYPE = CLOUD_TYPES.indexOf('towering');

/**
 * Part 3's stand-in (decided: the brief's answer 3, "towering cumulus where the deck lays cumulonimbus but no storm stands"): with Storms
 * on, cumulonimbus's row of the types' layout (`packTypes`'s, which the map's computes, its twin and the march read) packed with towering's
 * numbers (how cellular, its stretch, its density, its wetness, and the free lanes between), its thickness kept cumulonimbus's as
 * the deck's tallest (every column's measure, so fair cumulus keep their heights) and its own column towering's thickness over that: the
 * free lane p2.z holds what its thickness stands over its own column (nought for every other type, so `thickness - p2.z` is every other
 * type's thickness to the bit). Off, the row as packed. Allocates nothing.
 */
export function standInTypesInto(types: Float32Array): void {
  if (STORM_TUNE.on < 0.5) return;
  const TV = CLOUD_TYPE_VEC4 * 4;
  const c = CB_TYPE * TV;
  const t = TOWERING_TYPE * TV;
  for (let k = 0; k < 10; k++) types[c + k] = types[t + k];
  types[c + 10] = types[c + 11] - types[t + 11];
}

/**
 * The Storms tab's dials (feel is the owner's: each start has its reason here and its note in `cloudDials.ts`; the brief's "The new
 * dials"). Every slider reads more = more of its label. The lifetime rule (his answer 2): "Storm lifetime (min)" is the one length of a
 * storm's life; the three parts (growing and mature, raining out, lingering) are weights normalised to one, the "comes in" times are
 * shares of the life, and every storm speed is given at a 130-minute life and multiplied by 130 over the lifetime, so a storm passes
 * through the same stages in the same proportions at any lifetime, its heights and reaches the same.
 */
export const STORM_TUNE = {
  /** Storms: 1 on, 0 off. On to start: the anchor and his side by side (off is step 2's sky exactly, today's towers and anvil). */
  on: 1,
  /** Storms at most (per 10,000 km²): every storm alive at once, lingering anvils included; 12.5 puts two in a 40 km cell (anvils of 25 to 50 km at maturity stay apart [S1]). */
  most: 12.5,
  /** Storms differ: a storm's strength is one plus or minus this (its rise, overshoot and upwind reach); 0.3 (updrafts differ; only strong ones overshoot and push upwind [S6][S10]). */
  differ: 0.3,
  /** Storm width (km): how wide a storm's rising column is; 10 (a tower about 8 km wide at 100 km, study 4; supercells to 16 km [S3]). */
  width: 10,
  /** Storm lifetime (min): birth to the anvil gone; 130 (his answer 2: a cell lives 30 to 60 minutes and its anvil 1 to 3 hours more [S2][S3][S8]). */
  life: 130,
  /** Growing and mature (a part of the life, weighed with the other two): 0.385, 50 minutes at 130 (a cell lives 30 to 60 minutes [S2][S3]). */
  grow: 0.385,
  /** Tower rise (m/s at a 130-minute life): how fast the top climbs; 6 (tops rise a few m/s [S1]; 16 to 24 minutes to the ceilings at the starts). */
  rise: 6,
  /** Raining out (a part of the life): 0.154, 20 minutes at 130 (light rain lingers [S2]; no opened source times it: an estimate). */
  rainOut: 0.154,
  /** Lingering (a part of the life): 0.462, 60 minutes at 130 (anvils last 1 to 3 hours [S8]). */
  linger: 0.462,
  /** Anvil spread speed (m/s at a 130-minute life): how fast the anvil widens; 5 (edge speeds 3 to 10 m/s [S1]). */
  spread: 5,
  /** Anvil streams downwind (m/s at a 130-minute life): how fast it stretches downwind; 6 (low, so a calm day's is near round [S8][S10]). */
  stream: 6,
  /** Anvil upwind (share): how far it reaches against the wind, times the storm's strength; 0.15 (Argolis's overhang about a tenth, an estimate; strong updrafts push upwind [S10]). */
  upwind: 0.15,
  /**
   * Part 3: Storm core fill: the least the cut allows in a storm's core (its allowance the larger of the place's own and this times the
   * core weight k); 1 (his word of 4 December after standing a storm in the lab: "Definitely need the storm core fill to be 1", one solid
   * tower; his answer 5 of 2 December had started it at 0.5, where a storm in a thin field read as a few separate towers of puffs and the
   * rain under it was hit or miss; the tower keeps today's cumulus shape, drawn by the same noise and cut).
   */
  fill: 1,
  /** Part 3: Storm takes hold (a share of the life): how slowly a new storm's core takes over its place; 0.04, 5 minutes at 130 (the growing stage is about 15 minutes [S2]; its first third, an estimate). */
  hold: 0.04,
  /**
   * Part 4: Rain comes in (a share of the life): how slowly the rain under a storm comes on from the moment its top meets the ceiling (a
   * failed storm's from the end of its growing-and-mature part); 0.04, 5 minutes at 130 (rain begins at maturity [S2]; how fast is an
   * estimate).
   */
  rainIn: 0.04,
  /** Part 5: Anvil grows in (a share of the life): how slowly the anvil (and the overshoot's dome) comes in from the moment the top meets the ceiling; 0.04, 5 minutes at 130, the brief's (as "Rain comes in"). */
  anvilIn: 0.04,
  /** Part 5: Anvil fades as it lingers: how much of the anvil is gone by the end of the life (eased over lingering); 1, the brief's (an anvil gone at its storm's end, none left to pop off when the slot's next storm is born). */
  anvilFade: 1,
  /**
   * His notes of 4 December: Base width: the broad, flat-bottomed base under the neck, times "Storm width"; 2.5, his "closer to the anvil's
   * breadth than the neck's" (a 25 km base under a 10 km column, the anvil some 25 to 50 km at maturity). 1, no wider than the column.
   */
  baseWidth: 2.5,
  /** His notes of 4 December: Base height: how far up the storm the broad base stands, a share of the storm's height over its base; 0.3, a thick base well under the neck (the neck stands at the ceiling less "Anvil depth"). */
  baseHeight: 0.3,
  /** His notes of 4 December: Cumulus round a storm: how many towering cumulus stand in a ring round each storm, born and dying with it; 6, a ring a few km apart at the starts (an estimate: his "posse"). 0, none. */
  ring: 6,
  /** His notes of 4 December: Ring distance: how far out the ring stands from the storm's core, times "Storm width"; 1.5, just past the broad base's edge at the starts (an estimate). */
  ringOut: 1.5,
  /** His notes of 4 December: Rain under the base and ring: how hard it rains under the broad base and the ring, a share of the core's; 0.4, his "lighter" (an estimate). */
  ringRain: 0.4,
  /**
   * His notes of 5 December: Heaps between storms: tall heaps of cumulus laid by the storm deck in the open sky between its storms, a share of
   * the low deck's cover weighed by the thunder at each level (at 1 the most thundering level lays the low deck's own cover; drawn as
   * towering cumulus, part 3's stand-in; `cloudClimate.ts`' `heapsLaid`); 0, today's open sky, the start being today's (his to judge from
   * the pictures).
   */
  heaps: 0,
  /**
   * Storms come in over (km): how far past the storm reach the nearest of a storm's own cloud still counts it, by less the farther it stands (`STORM_BAND`), so the march's
   * walk over the other decks rises little by little as one draws near, never at once. Not a look: nothing past the reach is drawn, and all of it costs. 3: 7.5 seconds
   * at the most the physics moves any body (`BODY_SPEED_CAP`, 399 m/s) and some 11 at the fastest fighter's boost with the best engine, where the wind alone takes minutes.
   */
  nearing: 3,
};

export type StormDial = keyof typeof STORM_TUNE;

/** Every dial's start, kept as the module loads (the lab's Defaults, a reset). */
export const STORM_START: Readonly<typeof STORM_TUNE> = Object.freeze({ ...STORM_TUNE });

/** The dials' ranges (the console's clamps, the sliders'). */
export const STORM_RANGE: Readonly<Record<StormDial, readonly [number, number]>> = {
  on: [0, 1],
  most: [0, 50],
  differ: [0, 1],
  width: [2, 30],
  life: [10, 200],
  grow: [0.05, 1],
  rise: [1, 20],
  rainOut: [0, 1],
  linger: [0, 1],
  spread: [0, 20],
  stream: [0, 30],
  upwind: [0, 0.5],
  fill: [0, 1],
  hold: [0, 0.15],
  rainIn: [0, 0.25],
  anvilIn: [0, 0.25],
  anvilFade: [0, 1],
  baseWidth: [1, 4],
  baseHeight: [0.05, 0.6],
  ring: [0, 12],
  ringOut: [0.5, 4],
  ringRain: [0, 1],
  heaps: [0, 1],
  nearing: [0.5, 20],
};

/** The life every storm speed is given at (minutes): a speed is multiplied by this over the lifetime (his answer 2). */
export const STORM_SPEED_LIFE = 130;

/** A world's storm ceiling's range (km over the ground, cloud space): the tropopause 9 to 16.6 km [S4], room either side. */
export const STORM_CEILING_RANGE: readonly [number, number] = [6, 20];

/**
 * The world's storm ceiling now, metres over the clouds' ground in cloud space (the run's: its climate's start, `cloudStartFor`, at an
 * arrival; the Storms tab's "Storm ceiling (km)" moves it for this world). A kept record the frame reads.
 */
export const STORM_WORLD = new Float64Array([11000, 11000]);
// [1]: the world's own (its climate's, the run's at an arrival), what a reset of the dial puts back.

/**
 * Part 5: cumulonimbus's sheet's overshoot now (`cloudSheets.ts`' "Overshoot (m)" and "Overshoot width (km)", cloud space, the sheet's
 * value with its situations), [0] metres and [1] km: the run writes them each frame before the table's step (this module reads no sheet).
 * A storm layer's top is the ceiling plus the scale times [0] times one plus "Storms differ" (the strongest storm's dome), so the dome is
 * under the storm's top in every gate. A kept record.
 */
export const STORM_ANVIL = new Float64Array([800, 4]);
/** Part 6: the storm slice's page two keeps the stretch in km (a lingering anvil's far end, some 90 km at the starts, lies past the 16-bit float's 65,504 m). */
export const STORM_STRETCH_KM = 0.001;

/** A part of a storm's life in minutes at the lifetime now (its weight over the three parts' sum): the notes' and the report's. */
export function stormPartMinutes(part: number): number {
  const T = STORM_TUNE;
  const sum = T.grow + T.rainOut + T.linger;
  return sum > 0 ? (T.life * part) / sum : 0;
}

/** The tune's change (`clouds({ tune: { storms: { ... } } })`): each held to its range; words for anything held or refused. */
export function tuneStorms(o: Record<string, unknown>): string[] {
  const words: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (k === 'ceiling') {
      const n = Number(v);
      if (!Number.isFinite(n)) {
        words.push(`storms.ceiling: ${String(v)} is not a number (km over the ground)`);
        continue;
      }
      const km = Math.min(STORM_CEILING_RANGE[1], Math.max(STORM_CEILING_RANGE[0], n));
      if (km !== n) words.push(`storms.ceiling held to ${km} km (its range ${STORM_CEILING_RANGE[0]} to ${STORM_CEILING_RANGE[1]})`);
      STORM_WORLD[0] = km * 1000;
      continue;
    }
    if (!(k in STORM_TUNE)) {
      words.push(`storms: "${k}" is not one of ${[...Object.keys(STORM_TUNE), 'ceiling'].join(', ')}`);
      continue;
    }
    const key = k as StormDial;
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : v === 'on' ? 1 : v === 'off' ? 0 : Number(v);
    if (!Number.isFinite(n)) {
      words.push(`storms.${k}: ${String(v)} is not a number`);
      continue;
    }
    const [lo, hi] = STORM_RANGE[key];
    const held = key === 'on' ? (n > 0.5 ? 1 : 0) : Math.min(hi, Math.max(lo, n));
    if (key !== 'on' && held !== n) words.push(`storms.${k} held to ${held} (its range ${lo} to ${hi})`);
    STORM_TUNE[key] = held;
  }
  return words;
}

// ------------------------------------------------------------------------------------------------ part 1: the storm layers

/**
 * What each layer hands the march and the twins (`STORM_LAYER_FLOATS` numbers a layer, `stormLayersInto`'s, the frame's):
 *   [0] 1 where the layer is a storm layer now (Storms on, and its cumulonimbus at a level the field spans or a storm of its table alive
 *       in its window; a storm deck's, a storm of its own near: `stormLayersInto`), else 0;
 *   [1] the ceiling, world y (the clouds' ground plus the scale times the world's ceiling);
 *   [2] the column's rise: the storm's top less the deck's own top (world metres, a 32-bit float the card subtracts back exactly) for a
 *       storm layer, nought otherwise, so a cumulonimbus weight's column reaches the ceiling (its weight times this added to its column)
 *       and every other column is the base's;
 *   [3] the storm's top, world y: the ceiling for a storm layer (held in the stack's top lane in the deck's place while it is one: every
 *       gate and walk of the layer by its top takes it as it stands), the layer's own top otherwise.
 */
export const STORM_LAYER_FLOATS = 4;
export const STORM_LAYERS = new Float64Array(CLOUD_LAYER_MAX * STORM_LAYER_FLOATS);
/** [0] how many storm layers now (the frame's). */
export const STORM_COUNT = new Float64Array(1);

/**
 * The check of step 3 (the storm layer by its storms): each layer's say from its storm table this frame (`cloudStormTable.ts`' `writeSlot`
 * writes them; nought where a layer has no table, or with Storms off):
 *   - `STORM_NEAR[l]`: how many of its storms have cloud of their own (their broad base, a heap of their ring, their anvil) within the
 *     march's storm reach, or within the ease past it ("Storms come in over": `STORM_TUNE.nearing`). A storm deck (`STORM_ONLY`) is a
 *     storm layer while any does (`stormLayersInto`), and drawn nowhere else: it lays
 *     no cloud of its own, so nothing of it is seen but its storms. A layer laying cloud of its own keeps part 1's and part 2's rule (a
 *     storm layer while the level the field spans holds its cumulonimbus, or a storm of its table lives in its window), since every texel
 *     of a storm layer reads its storm's top for its span and its rain's depth (`evalTexel`'s `span`, the rain's `dk`): moved as storms
 *     came and went, its whole look would move with them.
 *   - `STORM_BAND[l]`: a storm layer's band's top (world y), from `STORM_BAND_IN[l]` (the run's: the layer's own band top as packed, a
 *     storm deck's its base) raised toward each such storm's top by how near its nearest cloud stands (whole within the reach, falling to
 *     nought over the ease past it), so the band grows as a storm climbs or comes near, and the march's walk over the other
 *     decks neither spends its steps on an empty column to the ceiling nor jumps as a storm far off is born or comes into sight: since
 *     part 3 nothing of a storm layer rises past its own band but a storm's core.
 * Kept records, the frame's; allocates nothing.
 */
export const STORM_NEAR = new Float64Array(CLOUD_LAYER_MAX);
export const STORM_BAND = new Float64Array(CLOUD_LAYER_MAX);
export const STORM_BAND_IN = new Float64Array(CLOUD_LAYER_MAX);
/**
 * The same two said by the storm distance of the clouds that are walked (`cloudBorder.ts`' `BORDER_NOW`), nearer than the storm reach where a border ends the walk:
 * `STORM_WALKED[l]`, how many of a layer's storms have cloud the walk may meet, and `STORM_WALKED_BAND[l]`, how far up it stands. The map, the light, the shade, the rain
 * and the kept pictures go by the two above, whatever the walk leaves to the pictures.
 */
export const STORM_WALKED = new Float64Array(CLOUD_LAYER_MAX);
export const STORM_WALKED_BAND = new Float64Array(CLOUD_LAYER_MAX);
/**
 * Each layer that is a STORM DECK (the check of step 3): cumulonimbus alone laying no cloud of its own at any level and no swing by the
 * hour (`cloudClimate.ts`' `thunderDecks`: its covers nought, its share by level its storms' potential), 1, else 0; written when the
 * stack is packed (`cloudStormTable.ts`' `stormLayerRowsInto`). Idle (no storm of its near) it is drawn nowhere and walked by no loop of
 * the march (`stormLayersInto` keeps its count nought, whatever a place forcing its weather would lay; the run leaves it out of the
 * march's count where it ends the stack), so a sky with none of its storms in sight is the build before's.
 */
export const STORM_ONLY = new Float64Array(CLOUD_LAYER_MAX);

/**
 * Whether the packed layer at `o` (an offset into the stack) holds cumulonimbus at any whole level the weather field spans now (s9.zw,
 * its cuts by level s7 to s9: `writeReachInto`'s own walk, cumulonimbus alone), into `CB_HELD[0]` (1 or 0). Allocates nothing.
 */
export const CB_HELD = new Float64Array(1);
export function cbHeldAt(stack: Float32Array, o: number): void {
  CB_HELD[0] = 0;
  const kLo = Math.min(CLOUD_LEVELS - 1, Math.max(0, Math.floor(stack[o + 38])));
  const kHi = Math.min(CLOUD_LEVELS - 1, Math.max(0, Math.ceil(stack[o + 39])));
  for (let lv = kLo; lv <= kHi; lv++) {
    const c0 = stack[o + 28 + lv];
    const c1 = stack[o + 33 + lv];
    if (stack[o + 4] === CB_TYPE && c0 > 1e-3) CB_HELD[0] = 1;
    if (stack[o + 5] === CB_TYPE && c1 - c0 > 1e-3) CB_HELD[0] = 1;
    if (stack[o + 6] === CB_TYPE && 1 - c1 > 1e-3) CB_HELD[0] = 1;
  }
}

/**
 * Each layer's storm numbers for this frame from the packed stack (`count` slots), the clouds' ground `groundY` (world y), the world's
 * ceiling (`STORM_WORLD`), the clouds' scale, the switch and the storm table's say (after the table's step: `STORM_NEAR`, and `alive`, by
 * layer, its storms living in its window), into `STORM_LAYERS` and `STORM_COUNT`. With Storms off every layer's rise is nought and its
 * top its own. A STORM LAYER is (the check of step 3) a storm deck of density over nought with a storm of its own near, or a layer laying
 * cloud of its own that is drawn, of density over nought and holds cumulonimbus at a whole level the weather field spans now (part 1), or
 * with a storm of its table alive in its window (part 2: a lingering anvil never vanishes as the level falls); its count is its types'
 * though the level lays it nowhere, so its storms are drawn. Every other is no storm layer, and then nothing of it differs from the base;
 * a storm deck that is none is drawn nowhere (its count nought). Allocates nothing.
 */
export function stormLayersInto(stack: Float32Array, count: number, f: { readonly groundY: number }, alive: Float64Array): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  const S = STORM_LAYERS;
  const off = STORM_TUNE.on < 0.5;
  // The ground read off the frame's record (a double handed to a call the compiler leaves out is a number made).
  const ceil = f.groundY + CLOUD_SCALE[0] * STORM_WORLD[0];
  // Part 5: the storm's top in every gate the ceiling plus the strongest dome (the overshoot times one plus "Storms differ").
  const over = CLOUD_SCALE[0] * STORM_ANVIL[0] * (1 + STORM_TUNE.differ);
  STORM_COUNT[0] = 0;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const so = i * STORM_LAYER_FLOATS;
    const o = i * V;
    S[so] = 0;
    S[so + 1] = ceil;
    S[so + 2] = 0;
    // (Plain branches into the kept slots: a choice between a whole nought and a fraction makes the fraction a number.)
    S[so + 3] = 0;
    if (!(i < count)) continue;
    // Every layer's own top back in the stack first (the packing's, `DECK_TOP`), then a storm layer's raised to its storm's. Part 3:
    // and its storm mark taken back (s6.w, `STORM_MARK`: never under nought as packed).
    stack[o + 1] = DECK_TOP[i];
    if (stack[o + 27] < -0.5) stack[o + 27] = 0;
    S[so + 3] = stack[o + 1];
    let storm = false;
    if (!off) {
      if (STORM_ONLY[i] > 0.5) storm = STORM_NEAR[i] > 0 && stack[o + 2] > 0;
      else {
        if (stack[o + 7] > 0 && stack[o + 2] > 0) {
          cbHeldAt(stack, o);
          storm = CB_HELD[0] > 0.5;
        }
        if (alive[i] > 0) storm = true;
      }
    }
    if (!storm) {
      // A storm deck with none of its storms near: drawn nowhere (whatever a place forcing its weather would lay of its nought).
      if (STORM_ONLY[i] > 0.5) stack[o + 7] = 0;
      continue;
    }
    stormTopKept(DECK_TOP[i], ceil + over);
    S[so] = 1;
    S[so + 2] = TOP_IO[1];
    S[so + 3] = TOP_IO[0];
    stack[o + 1] = TOP_IO[0];
    stack[o + 27] = STORM_MARK;
    // Part 3 (part 2's note): a layer the level now lays nowhere (a storm deck always) is packed with count 0, which the map and the march
    // skip; while a storm of its table is near it is drawn (its storms' cores need no cover of the deck's), so its count is its types'
    // again (each slot a type index, a repeat where the layer holds fewer: `packStack`'s), by arithmetic.
    if (!(stack[o + 7] > 0)) stack[o + 7] = 1 + Math.min(1, Math.abs(stack[o + 5] - stack[o + 4])) + Math.min(1, Math.abs(stack[o + 6] - stack[o + 5]));
    STORM_COUNT[0] += 1;
  }
}

/**
 * The march's layer count (the frame's `frame[0]`, what the march's loops walk): the stack's, less a storm deck idle at its end (one or
 * more, count nought: `STORM_ONLY`), so a storm deck's world with none of its storms near walks the build before's loops. Into
 * `MARCH_COUNT[0]`; allocates nothing.
 */
export const MARCH_COUNT = new Float64Array(1);
export function marchCountKept(stack: Float32Array, count: number): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  let n = count < CLOUD_LAYER_MAX ? count : CLOUD_LAYER_MAX;
  while (n > 0 && STORM_ONLY[n - 1] > 0.5 && !(stack[(n - 1) * V + 7] > 0)) n--;
  MARCH_COUNT[0] = n;
}

/**
 * What the clouds that are walked every frame may meet (`cloudBorder.ts`): [0] the lowest foot of their layers and [1] the highest top, world y; [2] how many layers their
 * loops go through, never more than `MARCH_COUNT` (the smaller of the two is worked out here, once a frame, so every loop's own test asks the card one number);
 * [3] how many storm layers have a storm of their own there: with none the calm program draws them; [4] one where a storm in a made shape stands there, and its program
 * does. Wherever no border leaves a storm to the pictures, all that the march's own numbers say, its bands not cut at all.
 */
export const WALKED = Float64Array.of(-BORDER_NEVER, BORDER_NEVER, 0, 0, 0);
/**
 * The frame's `WALKED`, after its bands are packed and its layers counted: `tops` the layers' band tops as they were packed (a storm layer's raised to its storms), `hero` the made shape's say
 * (`cloudHeroRun.ts`' `HERO_NOW`: [0] drawn at all, [1] by the walk). A storm deck with none of its storms in the walk lays nothing there and is left out; any other storm
 * layer with none stands as high as its own cloud does. Allocates nothing.
 */
export function walkedInto(stack: Float32Array, count: number, tops: Float64Array, hero: Float64Array): void {
  const O = WALKED;
  O[0] = -BORDER_NEVER;
  O[1] = BORDER_NEVER;
  O[2] = MARCH_COUNT[0];
  O[3] = STORM_COUNT[0];
  O[4] = hero[0];
  if (!(BORDER_NOW[6] < BORDER_SEE[0])) return;
  const V = CLOUD_LAYER_VEC4 * 4;
  let any = 0;
  O[2] = 0;
  O[3] = 0;
  O[4] = hero[1];
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const o = i * V;
    if (!(i < count) || !(stack[o + 7] > 0) || !(stack[o + 2] > 0) || stack[o + 27] > 0.5) continue;
    const storm = STORM_LAYERS[i * STORM_LAYER_FLOATS] > 0.5;
    if (storm && STORM_WALKED[i] > 0) O[3] += 1;
    else if (STORM_ONLY[i] > 0.5) continue;
    const foot = stack[o] - BAND_UNDER[0];
    if (any === 0 || foot < O[0]) O[0] = foot;
    if (storm) {
      if (any === 0 || STORM_WALKED_BAND[i] > O[1]) O[1] = STORM_WALKED_BAND[i];
    } else if (any === 0 || tops[i] > O[1]) O[1] = tops[i];
    any = 1;
    O[2] = i + 1;
  }
  if (O[4] > 0.5) {
    if (BAND_HERO[1] < O[0]) O[0] = BAND_HERO[1];
    if (BAND_HERO[2] > O[1]) O[1] = BAND_HERO[2];
  }
  // (No cloud at all for the walk: a band of no height at the eye, which every look leaves where it begins.)
  if (any === 0) {
    O[0] = BORDER_SEE[1];
    O[1] = BORDER_SEE[1];
  }
}

/**
 * Part 3: a storm layer's mark in its stack slot's s6.w (nought as packed, or the high clouds' sheet's one, `cloudLayers.ts`'
 * `SHEET_MARK`, which no storm layer is): minus one, and the march, the map's compute and the twins read the storm layer flag in a lane
 * they already read (no read more). Written by `stormLayersInto`, taken back to nought at each frame's start.
 */
export const STORM_MARK = -1;

/**
 * Each packed layer's own top, world y (the stack's s0.y as `packStack` wrote it): a storm layer's slot holds its storm's top in its
 * place while it is one (`stormLayersInto`), and the deck's is this. The run writes it whenever the stack is packed (`deckTopsKept`).
 */
export const DECK_TOP = new Float64Array(CLOUD_LAYER_MAX);
/** The packed stack's own tops into `DECK_TOP` (the run's, right after `packStack`). */
export function deckTopsKept(stack: Float32Array, count: number): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) DECK_TOP[i] = i < count ? stack[i * V + 1] : 0;
}
/** Every packed layer's own top back in the stack (the run's, before the frame's packing reads it for the bands' tops). */
export function deckTopsBack(stack: Float32Array, count: number): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  for (let i = 0; i < count && i < CLOUD_LAYER_MAX; i++) stack[i * V + 1] = DECK_TOP[i];
}

/**
 * A storm layer's top (world y, a float the stack holds as it is) and its rise, the top less the deck's own top, into `TOP_IO` [top,
 * rise]: the ceiling (under the deck's top too: a storm stops at it, and the gates take it), and the difference kept a 32-bit float the card subtracts from the top back to the
 * deck's top to the bit (the exact difference of two floats within twice each other, Sterbenz's; where the ceiling stands further off,
 * the top is moved by the float's own step until the difference is one). In: the deck's top (a float, the stack's) and the ceiling.
 */
export const TOP_IO = new Float64Array(2);
export function stormTopKept(deck: number, ceil: number): void {
  let top = Math.fround(ceil);
  let rise = top - deck;
  for (let k = 0; k < 8 && Math.fround(rise) !== rise; k++) {
    top = Math.fround(deck + Math.fround(rise));
    rise = top - deck;
  }
  TOP_IO[0] = top;
  TOP_IO[1] = rise;
}
