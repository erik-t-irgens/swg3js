// The light shafts near you: the sun's light in the air between trunks, under an arch, past a roof. They are the haze's own near cells and
// nothing beside it. From half a metre to where the sun's shadow maps end the haze's volume is laid in fine slices, each cell of which asks
// those maps how much of the sun gets to it; past that end come the volume's far slices, as ever (`airTables.ts`). Whoever reads the haze
// reads the shafts with it. What those cells are too coarse for, a ray between leaves and the edge of a hill's shade kilometres off, is worked
// along lines round the sun and laid beside them (`thinRays.ts`, `longRays.ts`), at the same strength.
//
// How strong they are is told as a sight: as strong as they would be in air one sees `SHAFT_SIGHT_KM` through, on every world alike. What
// such air has more of than a clear world's is haze, so it is haze's light that is put on, white and most toward the sun, and not more of
// the clean air's, which is blue. Only light is put on, never air: nothing behind a shaft is dimmed more, and where no shade stands about
// nothing is put on at all, so an open field on a clear day does not turn to fog. Air already that thick, by its own haze or by a place's
// murk, gets nothing on top; the shade in it stands all the same.
//
// They go out with the first sun, whose maps they read: none by night, none on a frame with Shadows off, and none with Effects off, where no
// pass lays the haze over the sky.
//
// Here stand the numbers, what the sun hands over and the console's line. Pure: no three's build here.
import { START_TIER, startRowsOf, tierStart } from '../../ui/qualityTiers.ts';
import { QualityStarts } from '../../ui/qualityStarts.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** How far one would see through air that sends as much light as the shafts do, km, at a strength of 1: the owner's pick by eye. */
export const SHAFT_SIGHT_KM = 5;

/** The shafts' numbers, read each frame. The counts lay the volume again before the next one, and none of them builds a program. */
export const SHAFTS = {
  /** The Graphics page's "God rays", and its strength: 1 is `SHAFT_SIGHT_KM`, 2 as much light as air half as clear would send. */
  on: true,
  strength: 1,
  /**
   * Columns and rows over the screen (their product a whole number of 64s, the compute's own group), slices from half a metre to the maps'
   * end, slices from there to the volume's reach, and the looks a cell takes at the maps. By quality; no columns, no shafts.
   */
  cols: tierStart('shafts.cols', START_TIER),
  rows: tierStart('shafts.rows', START_TIER),
  slices: tierStart('shafts.slices', START_TIER),
  far: tierStart('shafts.far', START_TIER),
  looks: tierStart('shafts.looks', START_TIER),
  /** The thin rays' ways along each of their lines (`thinRays.ts`), and the long rays' lines round the sun (`longRays.ts`): none, none of them. */
  thin: tierStart('shafts.thin', START_TIER),
  long: tierStart('shafts.long', START_TIER),
};

/** Where the first near slice ends, metres: nearer than this the air is nothing to see. */
export const SHAFT_FROM_M = 0.5;

/**
 * The arithmetic a law of the shafts or the rays is worked in, so that each stands once: plain numbers (`LAW_NUM`), or the card's where a
 * program is built (`lawNodes`).
 */
export interface LawOps<N> {
  add(a: N, b: N | number): N;
  sub(a: N, b: N | number): N;
  mul(a: N, b: N | number): N;
  div(a: N, b: N | number): N;
  neg(a: N): N;
  abs(a: N): N;
  sign(a: N): N;
  floor(a: N): N;
  sqrt(a: N): N;
  exp(a: N): N;
  log(a: N): N;
  /** The greater of the two, and a number held between nought and one. */
  max(a: N, b: N | number): N;
  share(a: N): N;
  /** A plain number as one of these. */
  of(a: number): N;
  /** The number kept, where it is asked for more than once. */
  kept(a: N): N;
}
export const LAW_NUM: LawOps<number> = {
  add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, neg: (a) => -a,
  abs: Math.abs, sign: Math.sign, floor: Math.floor, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, max: Math.max, share: (a) => Math.min(Math.max(a, 0), 1), of: (a) => a, kept: (a) => a,
};
/** The same out of the shading language `K`. */
export const lawNodes = (K: Any): LawOps<Any> => ({
  add: (a, b) => a.add(b), sub: (a, b) => a.sub(b), mul: (a, b) => a.mul(b), div: (a, b) => a.div(b), neg: (a) => a.negate(),
  abs: (a) => K.abs(a), sign: (a) => a.sign(), floor: (a) => K.floor(a), sqrt: (a) => K.sqrt(a), exp: (a) => K.exp(a), log: (a) => K.log(a),
  max: (a, b) => K.max(a, b), share: (a) => K.clamp(a, 0, 1), of: (a) => K.float(a), kept: (a) => a.toVar(),
});

/**
 * Metres to the end of near slice `i` of `slices`, each a share longer than the last: `law` is the logarithm of the last one's end over the
 * first's.
 */
export const nearSliceEnd = <N>(o: LawOps<N>, i: N, slices: N, law: N): N => o.mul(o.exp(o.div(o.mul(law, i), o.sub(slices, 1))), SHAFT_FROM_M);
/** The other way round: among which of those ends `metres` lies, a fraction, from the first one's (0) to the last one's. */
export const nearSliceAt = <N>(o: LawOps<N>, metres: N, slices: N, law: N): N => o.mul(o.sub(slices, 1), o.share(o.div(o.log(o.div(o.max(metres, SHAFT_FROM_M), SHAFT_FROM_M)), law)));
/**
 * Metres to the end of a far slice, `f` its place among them (1 the last), `end` the maps' end and `span` from there to the volume's reach: by
 * the square of the place.
 */
export const farSliceEnd = <N>(o: LawOps<N>, f: N, end: N, span: N): N => o.add(end, o.mul(o.mul(span, f), f));
/** Cornette and Shanks' phase: the share of its light a haze throws on by the cosine `c` between the two ways, `g` how far forward it throws it. */
export const hazePhase = <N>(o: LawOps<N>, c: N, g: N): N => {
  const g2 = o.mul(g, g);
  const den = o.sub(o.add(g2, 1), o.mul(o.mul(g, c), 2));
  return o.div(o.mul(o.mul(o.of(3 / (8 * Math.PI)), o.sub(o.of(1), g2)), o.add(o.mul(c, c), 1)), o.mul(o.mul(o.add(g2, 2), den), o.sqrt(den)));
};

/**
 * How near a map's edge a place is no longer asked there but in the next wider map, a share of its width: some eight dots of 2,048, well over
 * what rounding moves a look, for past the picture's own edge the card answers with nothing that was drawn.
 */
export const SHAFT_EDGE = 0.004;
/** How wide a near cell looks at the maps, in cells: as far as its neighbours' middles, which lays a shade's edge across them smoothly. */
export const SHAFT_WIDE = 2;
/** The looks a cell takes at once; `SHAFTS.looks` is a whole number of them. */
export const SHAFT_LOOKS = 4;

/**
 * How much shade stands round about a place, which says whether a shaft is there to be seen at all, is told on two grids that stand in the
 * world: a cell's own edge in metres, cells across (east and north alike) and cells high. The camera is in the middle of both, and they
 * move with it by whole cells, so neither a turn of the head nor a step changes what a cell says. Each cell takes `looks` looks at the maps
 * within itself; its answer is then the mean over the three cells each way round it, some 12 m about in the fine grid and 39 m in the wide
 * one, which reaches past the maps' end. Columns times rows times layers a whole number of 64s.
 */
export const SHAFT_ROUND = { cells: [8, 26], across: 24, high: 12, looks: 16 } as const;

/**
 * What this frame made of them, for the console: the haze whose light the lit air is given besides, a km, and how much of the first sun's shade
 * was asked for (nought: none stand).
 */
export const SHAFTS_NOW = { haze: 0.5, sun: 0.5 };

/** Those that start from the quality, laid as one is taken but for any set by hand. */
const SHAFT_STARTS = new QualityStarts(SHAFTS, startRowsOf('shafts'));

/** The sun whose near maps are read: three's cascade node and the light it stands for (`sun.ts` hands them over and takes them back), or none. */
export const SHAFT_SUN: { node: Any; light: Any } = { node: null, light: null };

/** What each count may be set to by hand: the least, the most, and what it must be a whole number of. */
const HOLDS: Record<string, readonly [number, number, number]> = { cols: [0, 320, 16], rows: [0, 180, 4], slices: [8, 96, 1], far: [16, 64, 1], looks: [SHAFT_LOOKS, 64, SHAFT_LOOKS], thin: [0, 128, 16], long: [0, 1024, 16] };
/** The counts the near cells cannot do without: Low has none of any, so there one set by hand lays nothing by itself. */
const CELLS = ['cols', 'rows', 'slices', 'far', 'looks'] as const;
/** Whether the counts lay any cells at all. */
export const shaftsCounted = (): boolean => SHAFTS.cols > 0 && SHAFTS.rows > 0 && SHAFTS.slices > 0 && SHAFTS.far > 0 && SHAFTS.looks > 0;

/**
 * The console's line (`__debug.shafts({ cols, rows, slices, far, looks, thin, long })`), for a price or a look: each number held to its range, and
 * standing over the quality's until it is let go (`null`). Answers words for what was held or refused.
 */
export function tuneShafts(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  const S = SHAFTS as unknown as Record<string, number>;
  for (const [k, v] of Object.entries(o)) {
    const hold = Object.hasOwn(HOLDS, k) ? HOLDS[k] : null;
    if (hold === null) {
      said.push(`no word '${k}' here: it knows ${Object.keys(HOLDS).join(', ')} (the switch and the strength are the Graphics page's)`);
      continue;
    }
    if (v === null) {
      SHAFT_STARTS.free(k);
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) {
      said.push(`${k}: ${String(v)} is not a number`);
      continue;
    }
    const [least, most, each] = hold;
    S[k] = Math.min(most, Math.max(least, Math.round(n / each) * each));
    if (S[k] !== n) said.push(`${k}: held to ${S[k]}`);
    SHAFT_STARTS.hold(k);
  }
  if ((SHAFTS.cols * SHAFTS.rows) % 64 !== 0) {
    said.push(`${SHAFTS.cols} by ${SHAFTS.rows} is no whole number of 64s: both back at the quality's`);
    SHAFT_STARTS.free('cols');
    SHAFT_STARTS.free('rows');
  }
  const lacks = CELLS.filter((k) => SHAFTS[k] === 0);
  if (lacks.length > 0 && lacks.length < CELLS.length) said.push(`none stand: this quality has no ${lacks.join(', ')} of its own, so set ${CELLS.join(', ')} together`);
  return said;
}

/** How they stand, for the console. */
export function shaftsReport(): Record<string, unknown> {
  return { ...SHAFTS, sightKm: SHAFT_SIGHT_KM / SHAFTS.strength, now: { ...SHAFTS_NOW } };
}
