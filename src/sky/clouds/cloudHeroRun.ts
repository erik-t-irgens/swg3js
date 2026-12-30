// Which storm wears a made shape, and what a frame hands on about it: the list of shapes, the one loaded, and the hero of the frame. A storm says itself which
// shape it wears (`cloudStormTable.ts`' own record of it: nought is our own storm, else a number of the list below), so nothing here or after it holds that there
// is one storm or one shape.
//
//   - The shape is a packed file that ships with the game (`public/clouds/storms/`, its credit beside it). It is fetched, opened and handed to the card as a world
//     whose weather may bring one loads, else the first time a storm that wears it is stood, away from the frame; with no file, a damaged one, or a card without the
//     room, our own storm stands in its place and the console says why.
//   - Its programs are made then too, away from the frame, by the clouds' pass (`cloudMarch.ts`' `followHero`), which says here once they have landed
//     (`HERO_RUN.landed`). Only from the next frame on does our own storm step aside in that storm's slot, so nothing is ever drawn by neither. A card that
//     refuses one of them sets the hero alone down, for good (`heroRefused`): the clouds and our own storm go on.
//   - Each frame: `heroAsk` before the storm table's step (which shape is drawn, how wide), the table answers with the nearest storm that wears it and its age, and
//     `heroRunStep` works its life at that age and writes its numbers for the card before the bands are packed.
//
// A frame allocates nothing here: kept records, typed arrays.
import { BAKE_ROOM } from './cloudBake.ts';
import { BORDER_NOW } from './cloudBorder.ts';
import { HERO_AGE, HERO_GROWN, HERO_LENGTHS, HERO_REACH, HERO_SPAN, HERO_TUNE, heroLifeInto, heroMinutesInto, heroShareInto, heroSpan, type HeroLife, type HeroStand } from './cloudHero.ts';
import { heroFrame, heroNone, heroTableInto, openHero, type HeroShape } from './cloudHeroGpu.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4 } from './cloudLayers.ts';
import { RECIPE_CUT_N, RECIPE_TUNE, recipeCutRowInto } from './cloudRecipe.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { STORM_ANVIL, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_TUNE, STORM_WORLD } from './cloudStorm.ts';
import { LIST_REACH, STOOD_BY_HAND, STORM_FRAME_IN, STORM_HERO, STORM_HERO_IN, STORM_IN, STORM_IN_FLOATS, STORM_LIST, STORM_LIST_FLOATS, STORM_MOMENTS, STORM_STAND, STORM_WORN, stormStoodMoments } from './cloudStormTable.ts';

/** A made shape: its name on the console, in words, and its file under the game's own address (it lies in `public/`, and says whose tool it was made with in its own header). */
export interface HeroEntry {
  readonly id: string;
  readonly words: string;
  readonly file: string;
}
/** The shapes a storm may wear, numbered from one. */
export const HERO_SHAPES: readonly HeroEntry[] = [{ id: 'large-storm', words: 'the large storm', file: 'clouds/storms/large-storm.hero' }];

/**
 * What stands now: the shape loaded and its number (nought: none), the number being fetched, the number whose programs have landed (the pass writes it), whether the
 * card refused one of them, and why none is drawn, in words.
 */
export const HERO_RUN = {
  shape: null as HeroShape | null,
  number: 0,
  loading: 0,
  landed: 0,
  refused: false,
  why: '',
  /** What the last shape took to be fetched and opened, and its last set of programs to be made, ms (each while other work went on). */
  shapeMs: 0,
  programsMs: 0,
};
/** The file's bytes (the tests put their own here). */
export const HERO_IO = {
  bytes: async (file: string): Promise<Uint8Array<ArrayBuffer>> => {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    const got = await fetch(`${base}${file}`);
    if (!got.ok) throw new Error(`the server answers ${got.status}`);
    return new Uint8Array(await got.arrayBuffer());
  },
};
/**
 * [0] 1 while a hero is drawn: one stands within its storm layer's reach, its shape and its programs here. [1] 1 while the clouds that are walked may meet it, by their own
 * storm distance (`cloudBorder.ts`): the march then takes the hero's program. One past the border is the kept pictures': its field is written and its cloud lit all the same.
 */
export const HERO_NOW = new Float64Array(2);

const CUT_ROW = new Float64Array(RECIPE_CUT_N);
const CUT_AT = new Float64Array([-1.5]);
/** The stand handed to the card's writer, and the one the light bake's room is worked for: kept records, written in place (each number started as a fraction, so none is ever made). */
const STAND: HeroStand = { layer: 0.5, x: 0.5, z: 0.5, base: 0.5, ceiling: 0.5, over: 0.5, ax: 0.5, az: 0.5, seed: 0.5, cut: 0.5, scale: 0.5 };
const ROOM: HeroStand = { layer: 0.5, x: 0.5, z: 0.5, base: 0.5, ceiling: 0.5, over: 0.5, ax: 0.5, az: 0.5, seed: 0.5, cut: 0.5, scale: 0.5 };
/** The storm's life of the frame, written in place the same way. */
const LIFE: HeroLife = { lid: 0.5, round: 0.5, under: 0.5, wear: 0.5, reveal: 0.5, anvil: 0.5, base: 0.5, down: 0.5, up: 0.5, hours: 0.5 };

/** The calibrated cut of "Hero fill" (`recipeCutOf` over the row, in line, as our own anvil's is worked), into the stand. */
function cutInto(): void {
  if (CUT_AT[0] !== RECIPE_TUNE.dilate) {
    CUT_AT[0] = RECIPE_TUNE.dilate;
    recipeCutRowInto(RECIPE_TUNE.dilate, CUT_ROW);
  }
  const t = Math.min(1, Math.max(0, HERO_TUNE.fill)) * (RECIPE_CUT_N - 1);
  const i = Math.min(Math.floor(t), RECIPE_CUT_N - 2);
  STAND.cut = CUT_ROW[i] + (CUT_ROW[i + 1] - CUT_ROW[i]) * (t - i);
}

/** The reason a hero is not drawn, kept for the report and said on the console, each reason once. */
const said = new Set<string>();
function sayWhy(words: string): void {
  HERO_RUN.why = words;
  if (said.has(words)) return;
  said.add(words);
  console.info(`[clouds] ${words}`);
}
/** An error's own words, or its name where it has none (a squeezed block cut short throws with neither in some browsers). */
const wordsOf = (err: unknown): string => (err instanceof Error ? err.message || err.name : String(err)) || 'it cannot be read';

let job: Promise<void> | null = null;
/**
 * A shape asked for: fetched and opened away from the frame, once; answers when it is here or cannot be. A file that cannot be had, or that is no packed storm or a
 * damaged one (a dev server answers a missing file with a page), leaves our own storm standing and says so on the console; the next ask tries again. Nothing of
 * the shape is put in its place before the whole of it is made, so no frame ever meets a half of one.
 */
export function heroShapeAsk(number: number): Promise<void> {
  const e = HERO_SHAPES[number - 1];
  const R = HERO_RUN;
  if (!e || R.number === number || R.refused) return Promise.resolve();
  if (R.loading === number && job) return job;
  R.loading = number;
  R.why = `${e.words} is being fetched; our own storm stands meanwhile`;
  job = (async () => {
    const t0 = performance.now();
    let bytes: Uint8Array<ArrayBuffer> | null = null;
    try {
      bytes = await HERO_IO.bytes(e.file);
      const shape = await openHero(bytes);
      if (R.loading !== number || R.refused) {
        shape.picture.dispose();
        return;
      }
      heroTableInto(shape.head);
      // (Its reach, before the first frame that asks how far off it can be seen: it moves with its dials and the scale alone.)
      reachNow(shape);
      R.shape = shape;
      R.number = number;
      R.shapeMs = performance.now() - t0;
      R.why = 'its programs are being made; our own storm stands meanwhile';
    } catch (err) {
      if (R.loading !== number) return;
      sayWhy(`${bytes === null ? `no file of ${e.words}` : `the file of ${e.words} is damaged`} (${e.file}: ${wordsOf(err)}), so our own storm stands in its place`);
    } finally {
      if (R.loading === number) R.loading = 0;
    }
  })();
  return job;
}
function reachNow(shape: HeroShape): void {
  STAND.scale = CLOUD_SCALE[0];
  STAND.base = STORM_FRAME_IN.groundY;
  STAND.ceiling = STORM_FRAME_IN.groundY + CLOUD_SCALE[0] * STORM_WORLD[0];
  STAND.over = CLOUD_SCALE[0] * STORM_ANVIL[0];
  heroFrame(STAND, HERO_GROWN, shape.head, false);
}

/** The card refused one of the hero's programs, or it could not be made (the pass's own say, `why` in words): none is drawn or made again before a reload, and our own storm stands in its place. */
export function heroRefused(why: string): void {
  const R = HERO_RUN;
  if (R.refused) return;
  R.refused = true;
  R.shape = null;
  R.number = 0;
  R.landed = 0;
  sayWhy(`a made shape's program cannot be drawn on this card (${why}), so our own storm stands in its place until a reload; the other clouds go on`);
}

/** Whether a storm wears a made shape now, one of the table's or the one that stands wherever it is told to (nothing of a frame's: asked as programs are made). */
export function heroWorn(): boolean {
  return STORM_WORN[0] > 0.5 || (STORM_STAND[0] > 0.5 && STORM_STAND[7] > 0.5);
}
/**
 * What the weather of the world that stands may bring (`cloudHeroWeather.ts` writes it). [0] The shape its storms come in, by its number (nought: no big storms here):
 * its file is fetched and its programs made as the world loads, with the clouds' others, and again behind the curtain of any change that makes the clouds anew, though
 * no storm stands, so none of it is ever made in play. [1] One while such a storm lives or is to be born within some hours: the light bake then keeps room for it.
 */
export const HERO_WANT = new Float64Array(2);
/** Whether a made shape's programs are wanted: a storm wears one, or the weather here may bring one that does. */
export function heroWanted(): boolean {
  return HERO_WANT[0] > 0.5 || heroWorn();
}

/** Before the storm table's step: which shape is drawn this frame, and the circle that holds it and its top (the last frame's own: a storm grows a few metres in one). */
export function heroAsk(): void {
  STORM_HERO_IN[0] = 0;
  if (HERO_RUN.landed > 0 && HERO_RUN.landed === HERO_RUN.number) STORM_HERO_IN[0] = HERO_RUN.landed;
  STORM_HERO_IN[1] = HERO_REACH[0];
  STORM_HERO_IN[2] = HERO_REACH[2];
}

/**
 * The run's step of a frame, after the storm layers are known: the nearest storm that wears the shape written for the card (`writeHero`), and whether it is near
 * enough to draw (its circle within the storm layer's reach, that layer a storm layer now). Its age, strength, axis and seed are the storm's own, and its life is
 * worked from that age (`heroLifeInto`). And the light bake's room for one that may come.
 */
export function heroRunStep(stack: Float32Array, count: number): void {
  const H = STORM_HERO;
  const shape = HERO_RUN.shape;
  HERO_NOW[0] = 0;
  HERO_NOW[1] = 0;
  heroRoomInto(stack, count);
  if (shape === null || !(H[0] >= 0) || !(H[0] < count)) {
    heroNone();
    return;
  }
  const l = H[0] | 0;
  const sc = CLOUD_SCALE[0];
  STAND.layer = H[0];
  STAND.x = H[1];
  STAND.z = H[2];
  STAND.base = stack[l * CLOUD_LAYER_VEC4 * 4];
  STAND.ceiling = STORM_FRAME_IN.groundY + sc * STORM_WORLD[0];
  STAND.over = sc * STORM_ANVIL[0] * H[4];
  STAND.ax = H[5];
  STAND.az = H[6];
  STAND.seed = H[7];
  STAND.scale = sc;
  cutInto();
  if (H[9] < LIST_REACH[0] + STORM_HERO_IN[1] && STORM_LAYERS[l * STORM_LAYER_FLOATS] > 0.5) HERO_NOW[0] = 1;
  if (HERO_NOW[0] > 0.5 && H[9] < BORDER_NOW[6] + STORM_HERO_IN[1]) HERO_NOW[1] = 1;
  heroAgeInto();
  heroLifeInto(STAND, shape.head, LIFE);
  heroFrame(STAND, LIFE, shape.head, HERO_NOW[0] > 0.5);
  if (HERO_NOW[0] > 0.5) heroListInto();
}
/**
 * The drawn storm's age and the moments it is read by, from the table's answer into its clock's record (`HERO_AGE`); and one stood by hand its own life besides, which
 * the weather's keeper writes for the weather's.
 */
function heroAgeInto(): void {
  const H = STORM_HERO;
  HERO_AGE[0] = H[3];
  HERO_AGE[1] = H[11];
  HERO_AGE[2] = H[12];
  HERO_AGE[3] = H[13];
  if (STORM_STAND[0] === STOOD_BY_HAND) handLifeInto();
}

/** How long a storm stood by hand stands grown, minutes: it has no rain of the weather's to last as long as, so an hour, as a long rain. */
const HAND_STANDS = 60;
/** The own moments of a storm stood by hand (`HERO_AGE[5]` to `[7]`): grown and gone by the player's two sliders, an hour between. */
export function handLifeInto(): void {
  HERO_AGE[5] = HERO_TUNE.grows;
  HERO_AGE[6] = HERO_TUNE.grows + HAND_STANDS;
  HERO_AGE[7] = HERO_TUNE.grows + HAND_STANDS + HERO_TUNE.fades;
}

/** The moments a storm stood where the stand says has, into the clock's record. */
function stoodMomentsInto(): void {
  stormStoodMoments();
  HERO_AGE[1] = STORM_MOMENTS[0];
  HERO_AGE[2] = STORM_MOMENTS[1];
  HERO_AGE[3] = STORM_MOMENTS[2];
}
/**
 * The age the stand is told (`STORM_STAND[4]`) from the minutes since that storm's birth, given in `HERO_AGE[4]` with its own moments in [5] to [7]: a big storm stands
 * where the stand says, its layer and place written already. One, or over, once its life is done. (By kept records: no number crosses the call.)
 */
export function heroStandAge(): void {
  stoodMomentsInto();
  heroShareInto();
  STORM_STAND[4] = HERO_AGE[0];
}
/**
 * The storm stood by hand moved on in its life by `minutes` of its own (the lab's "Let its life run"): a made storm's by its own clock, our own's by "Storm lifetime";
 * past its end it is born again in the same place. Local, as the stand is.
 */
export function heroStoodOn(minutes: number): void {
  if (STORM_STAND[0] !== STOOD_BY_HAND) return;
  if (STORM_STAND[7] > 0.5) {
    HERO_AGE[0] = STORM_STAND[4];
    stoodMomentsInto();
    handLifeInto();
    heroMinutesInto();
    HERO_AGE[4] += minutes;
    heroStandAge();
  } else STORM_STAND[4] += minutes / Math.max(STORM_TUNE.life, 1);
  if (!(STORM_STAND[4] < 1)) STORM_STAND[4] = 0;
}

/**
 * The room the light bake's grids keep for a storm in the shape loaded (`BAKE_ROOM`): from the lowest foot to the highest top it could stand with, the strongest one in
 * any layer that can hold storms. A moved floor or stretch starts the whole bake again, four seconds of the plainer light, so it moves once and is kept (`ROOM_KEPT`)
 * till the world is left: from the arrival where one lives or is due within hours, else hours before one is born, with none standing in the light that starts again. So
 * its birth, its life and its end move nothing; and a sky with none near in time has the grids it had without any of this, to the bit.
 */
const ROOM_KEPT = new Float64Array(1);
/** A world is left (`cloudRun.ts`' `detach`): the next one's grids keep no room but for storms of its own. */
export function heroRoomLeft(): void {
  ROOM_KEPT[0] = 0;
}
function heroRoomInto(stack: Float32Array, count: number): void {
  const B = BAKE_ROOM;
  const shape = HERO_RUN.shape;
  B[0] = 0;
  if (HERO_WANT[1] > 0.5 || heroWorn()) ROOM_KEPT[0] = 1;
  if (shape === null || STORM_TUNE.on < 0.5 || ROOM_KEPT[0] < 0.5) return;
  const sc = CLOUD_SCALE[0];
  ROOM.scale = sc;
  ROOM.ceiling = STORM_FRAME_IN.groundY + sc * STORM_WORLD[0];
  ROOM.over = sc * STORM_ANVIL[0] * (1 + STORM_TUNE.differ);
  for (let l = 0; l < count && l < CLOUD_LAYER_MAX; l++) {
    if (!(STORM_IN[l * STORM_IN_FLOATS] > 0.5)) continue;
    ROOM.base = stack[l * CLOUD_LAYER_VEC4 * 4];
    heroSpan(ROOM, HERO_GROWN, shape.head);
    if (B[0] < 0.5 || HERO_SPAN[5] < B[1]) B[1] = HERO_SPAN[5];
    if (B[0] < 0.5 || HERO_SPAN[6] > B[2]) B[2] = HERO_SPAN[6];
    B[0] = 1;
  }
}

/** The hero's own top and lengths into its row of the storm list, in place of those our own storm would have there (a piece of ours keeps ours). */
function heroListInto(): void {
  const row = STORM_HERO[10];
  if (!(row >= 0)) return;
  const L = STORM_LIST;
  const G = HERO_LENGTHS;
  const o = (row | 0) * STORM_LIST_FLOATS;
  if (G[0] >= 0) L[o + 6] = G[0];
  if (!(G[1] >= 0)) return;
  L[o + 7] = G[1];
  L[o + 8] = G[2];
  L[o + 9] = G[3];
}

/** The number a name, or a number, of the list means (nought: our own storm), or -1 where the list has none of it. */
export function heroShapeOf(v: unknown): number {
  if (v === undefined || v === null || v === 0 || v === false || v === 'ours') return 0;
  const k = typeof v === 'number' ? v : HERO_SHAPES.findIndex((s) => s.id === v) + 1;
  return Number.isInteger(k) && k > 0 && k <= HERO_SHAPES.length ? k : -1;
}

/** Why a storm that wears a shape is not drawn in it, in words: its shape or its programs are not here, no layer of this world holds it now, or it is far off. */
function whyNot(): string {
  if (!(HERO_RUN.landed > 0)) return HERO_RUN.why;
  if (STORM_TUNE.on < 0.5) return 'Storms is off, so none stands';
  if (!(STORM_IN[STORM_STAND[1] * STORM_IN_FLOATS] > 0.5)) return 'no layer here holds storms, so none stands';
  return 'it stands farther off than the storm layer reaches';
}
/** The part of its life the drawn storm is in, in words (`LIFE`, the frame's). */
function heroStage(): string {
  if (!(LIFE.reveal > 0)) return 'growing';
  if (LIFE.under <= HERO_GROWN.under) return LIFE.reveal < HERO_GROWN.reveal ? 'its anvil spreading' : 'full grown';
  return LIFE.base > 0 || LIFE.wear < 1 ? 'raining out' : 'its anvil lingering';
}
/** The hero in words (the console's). */
export function heroReport(): Record<string, unknown> {
  const R = HERO_RUN;
  const H = STORM_HERO;
  const wears = STORM_STAND[0] > 0.5 ? STORM_STAND[7] : 0;
  return {
    shapes: HERO_SHAPES.map((s) => s.id),
    asked: wears > 0 ? HERO_SHAPES[wears - 1].id : null,
    loaded: R.number > 0 ? { shape: HERO_SHAPES[R.number - 1].id, credit: R.shape?.head.credit } : null,
    programs: R.refused ? 'refused by this card' : R.landed > 0 ? 'landed' : R.number > 0 ? 'being made' : 'not made',
    tookMs: { shape: Math.round(R.shapeMs), programs: Math.round(R.programsMs) },
    drawn: HERO_NOW[0] > 0.5,
    ...(wears > 0 && !(HERO_NOW[0] > 0.5) ? { why: whyNot() } : {}),
    ...(H[0] >= 0 ? { layer: H[0], km: Math.round(H[9] / 100) / 10, slot: H[8], minutes: Math.round(HERO_AGE[4]), stage: heroStage(), reachKm: Math.round(HERO_REACH[0] / 100) / 10, footM: Math.round(HERO_REACH[1]), topM: Math.round(HERO_REACH[2]) } : {}),
    tune: { ...HERO_TUNE },
    note: "clouds({ storm: { shape: 'large-storm', km: 40, bearing: 90, age: 0.35 } }) stands one (bearing in degrees, 0 toward +z and 90 toward +x; without it, straight ahead; age the share of its life it is held at, `minutes` that age by its own clock); clouds({ storm: null }) lets it go; clouds({ tune: { hero: { carving: 0.3, base: 'our own' } } }) moves its dials",
  };
}
