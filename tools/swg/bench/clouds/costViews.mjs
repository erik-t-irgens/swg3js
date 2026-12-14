// The cloud bench's cost views, one list for the bench's `--time` (`bench.mjs`, `--costs`) and the machine's own bench (`here.mjs`).
// Each is a view `stand.js` stands: a world, a place (null the arrival), a stack, a held level, an hour, a ship, a camera; a view
// with its own `clock` is timed at that moment, every other at the bench's (views.json's `clock`).

// The cost views (W2a's: the street, the open view at dusk, flight inside six layers at three held moments).
export const COSTS_STANDARD = [
  { id: 'street', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'start', level: 2, hour: 'noon', lowDeg: 3, camera: { look: [1.2, -0.42] } },
  { id: 'open dusk', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'six', level: 0, hour: 'dusk', lowDeg: 3, camera: { face: 'sun', up: 6.88, fov: 60, raise: 60 } },
  ...[1795988000, 1795988600, 1795990000].map((t) => ({ id: `flight ${t}`, world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'six', level: 0, hour: 'noon', lowDeg: 3, ship: true, clock: t, camera: { face: 'away', up: 2.86, fov: 60, raise: 3000 } })),
];
// Pass 3's step 3 (storms): stormy cost views (`--costs storms`, or `both` after the standard ones): each world's own start at a
// level SWG thunders at, reached at once, from the ground looking up into the sky and in flight at 3 km. Kashyyyk's low deck holds
// three types (its storms a deck of their own since step 3), Dantooine's lays cumulonimbus in its own deck, Naboo has a free slot.
export const COSTS_STORMS = [
  ...['kashyyyk', 'dantooine', 'naboo'].flatMap((w) => [
    { id: `${w} storm ground`, world: w, at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, camera: { face: 'away', up: 12, fov: 60, raise: 2 } },
    { id: `${w} storm flight`, world: w, at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, camera: { face: 'away', up: 2.86, fov: 60, raise: 3000 } },
  ]),
];
// Pass 3's step 3: a world's fair level beside a storm deck that lays nothing there (Naboo at level 0), `--costs fair`.
export const COSTS_FAIR = [
  { id: 'naboo fair ground', world: 'naboo', at: null, stack: 'start', level: 0, levelNow: true, hour: 'noon', lowDeg: 3, camera: { face: 'away', up: 12, fov: 60, raise: 2 } },
  { id: 'naboo fair flight', world: 'naboo', at: null, stack: 'start', level: 0, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, camera: { face: 'away', up: 2.86, fov: 60, raise: 3000 } },
];
// Pass 3's step 3, part 2: one storm stood by the stand's `storm` key (a build before it ignores the key, so the base's same views stand
// no storm): 40 km off on the horizon from the ground, and overhead, mature, in the Towers stack (cumulus and cumulonimbus, `--costs stood`).
export const COSTS_STOOD = [
  { id: 'storm 40 km', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'towers', level: 0, hour: 'noon', lowDeg: 3, storm: { at: [0, 40000], age: 0.35 }, camera: { face: 'away', up: 3, fov: 60, raise: 2 } },
  { id: 'storm overhead', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'towers', level: 0, hour: 'noon', lowDeg: 3, storm: { at: [0, 0], age: 0.35 }, camera: { face: 'away', up: 45, fov: 60, raise: 2 } },
];
// The empty-air jump (3 December): far storms, one stood by the stand's `storm` key 45 and 65 km ahead (the view faces away from the sun,
// north at the bench's clock on both worlds), mature, from 4 km over Kashyyyk at level 3 (inside its low deck's band, where the march's
// 64 and 128 steps ended before them) and from 120 m over Dantooine's arrival at level 3 (`--costs far`); `--costs jump` the standard
// five, the stormy worlds and these; `--costs reach` the far storms alone (timed at another storm reach by a snapshot's own start).
export const COSTS_FAR = [
  ...[45000, 65000].flatMap((d) => [
    { id: `kashyyyk storm ${d / 1000} km from 4 km`, world: 'kashyyyk', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 4, fov: 60, raise: 4000 } },
    { id: `dantooine storm ${d / 1000} km ground`, world: 'dantooine', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 8, fov: 60, raise: 120 } },
  ]),
];
// The flight flip (4 December): the same far storms from a ship, in flight mode (from 4 km inside Kashyyyk's deck, from 6 km inside
// Dantooine's), where a build since the flip takes its flight way (the skip, to start) and on foot its raised budget; `--costs flip` the
// standard five, the stormy worlds, the far storms on foot and these.
export const COSTS_FAR_FLIGHT = [
  ...[45000, 65000].flatMap((d) => [
    { id: `kashyyyk storm ${d / 1000} km from 4 km in flight`, world: 'kashyyyk', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, mode: 'flight', storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 4, fov: 60, raise: 4000 } },
    { id: `dantooine storm ${d / 1000} km from 6 km in flight`, world: 'dantooine', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, mode: 'flight', storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 3, fov: 60, raise: 6000 } },
  ]),
];

// Step 6 (the clouds cost less, 4 December): the cost split's views (`--costs split`): the standing views (the street, the open view at
// dusk), flight inside six layers at two moments, the stormy worlds from the ground and in flight at 3 km (inside Kashyyyk's deck and
// Dantooine's), and Kashyyyk's storm 45 km off from 4 km on foot.
const SPLIT_IDS = new Set(['street', 'open dusk', 'flight 1795988000', 'flight 1795990000', 'kashyyyk storm ground', 'kashyyyk storm flight', 'dantooine storm ground', 'dantooine storm flight', 'naboo storm flight', 'kashyyyk storm 45 km from 4 km']);
export const COSTS_SPLIT = [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR].filter((c) => SPLIT_IDS.has(c.id));

// Step 6: his "fewer clouds" and "only what you can see" (`--costs ideas`): the street, the open view at dusk, flight inside six layers,
// Kashyyyk's storm from the ground, in flight and 45 km off from 4 km, and Naboo's fair day from the ground and in flight (a sky
// mostly clear).
const IDEAS_IDS = new Set(['street', 'open dusk', 'flight 1795988000', 'kashyyyk storm ground', 'kashyyyk storm flight', 'kashyyyk storm 45 km from 4 km', 'naboo fair ground', 'naboo fair flight']);
export const COSTS_IDEAS = [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR, ...COSTS_FAIR].filter((c) => IDEAS_IDS.has(c.id));

// Step 6: the probe (`--costs probe`), three views where the march's own cost shows most: the open view at dusk, Kashyyyk's storm from
// the ground and from 4 km at 45 km.
const PROBE_IDS = new Set(['open dusk', 'kashyyyk storm ground', 'kashyyyk storm 45 km from 4 km']);
// The clouds' consolidation's timings (`--costs consolidation`): open sky, dusk, flight and a storm, at each tier.
const CONSOLIDATION_IDS = new Set(['street', 'open dusk', 'flight 1795988000', 'kashyyyk storm ground']);
export const COSTS_PROBE = COSTS_SPLIT.filter((c) => PROBE_IDS.has(c.id));
export const COSTS_CONSOLIDATION = COSTS_SPLIT.filter((c) => CONSOLIDATION_IDS.has(c.id));

// Step 6b (the research verdict's bench item): a storm stood 20 and 70 km ahead (inside and near the edge of the 80 km storm reach), from
// the ground on Dantooine and from 4 km over Kashyyyk as the far storms above, each with its twin in the same place and moment looking
// down at the ground, 35 degrees under the horizon (`--costs storms2`). From Dantooine's ground the twin's rays meet the ground at once,
// so it times the clouds' map, rain and storm table at work with almost no march (0.21 ms against the storm views' 2.2 to 2.3 on the PC),
// and the view's cost splits into the sky's pixels and what the clouds cost wherever one stands. From 4 km over Kashyyyk it does not
// split so: the rays looking down pass through the cloud deck under the camera before the ground (the twins 2.9 to 3.1 ms against the
// storm views' 3.8 to 4.0, step 6b's check), so those twins time the deck below, not the ground alone.
const TWIN_DOWN = { face: 'away', up: -35, fov: 60 };
export const COSTS_STORM_TWINS = [20000, 70000].flatMap((d) => [
  { id: `dantooine storm ${d / 1000} km ground`, world: 'dantooine', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 8, fov: 60, raise: 120 } },
  { id: `dantooine storm ${d / 1000} km ground, its twin at the ground`, world: 'dantooine', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { ...TWIN_DOWN, raise: 120 } },
  { id: `kashyyyk storm ${d / 1000} km from 4 km`, world: 'kashyyyk', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 4, fov: 60, raise: 4000 } },
  { id: `kashyyyk storm ${d / 1000} km from 4 km, its twin at the ground`, world: 'kashyyyk', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { ...TWIN_DOWN, raise: 4000 } },
]);

// The lean clouds experiment, round 1 (`--costs flight`): the three flight moments and the stormy worlds in flight at 3 km, where the
// lean's flight (`lean/1a`, on the raised budget) and flying drawn as on foot (`lean/1b`) are timed.
export const COSTS_FLIGHT = [...COSTS_STANDARD, ...COSTS_STORMS].filter((c) => c.ship === true);

// The clouds' layers experiment (14 December, the brief in the port's design folder, clouds-layers): the four views that stand in `six`
// (the open view at dusk and the three flights), each with its twin in `three` (the six's cumulus and cirrus as they stand and a storm
// deck as the worlds hold one: `stand.js`' `B.THREE`), ids the view's own and ' three'.
export const COSTS_THREE = COSTS_STANDARD.filter((c) => c.stack === 'six').map((c) => ({ ...c, id: `${c.id} three`, stack: 'three' }));
/**
 * The layers experiment's sets: `--costs layers` the eleven of `both` and the four `three` twins (Timing A, what he would see); `--costs
 * layers-low` the same fifteen with every alto and cirro layer off (`off`, switched off after the stack is stood: a world's Middle and
 * High decks, the six's s4 to s6, the three's s6), the older shaper's layers gone on both sides (Timing B, and the low-only check's
 * views); `--costs layers-cirrus` the fifteen with the High deck off as well as the experiment's own Middle deck (a world's High deck, the
 * six's cirro layers s5 and s6, the three's s6), timed on the experiment's side alone by `--off-on` (Timing C, cirrus out too).
 */
const OFF_LOW = { start: ['Middle deck', 'High deck'], six: ['s4', 's5', 's6'], three: ['s6'] };
const OFF_CIRRUS = { start: ['High deck'], six: ['s5', 's6'], three: ['s6'] };
const withOff = (list, off) => list.map((c) => ({ ...c, off: off[c.stack ?? 'start'] ?? [] }));
export const COSTS_LAYERS = [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_THREE];
export const COSTS_LAYERS_LOW = withOff(COSTS_LAYERS, OFF_LOW);
export const COSTS_LAYERS_CIRRUS = withOff(COSTS_LAYERS, OFF_CIRRUS);

/** The cost views `--costs <name>` times (the standard five when it names none of these). */
export function costsFor(name) {
  // Row 24a's item 7 (the calm twin and the storm light gate, `--costs gate`): every fair view (the standard five, Naboo's fair day),
  // where the calm twin is drawn, and every storm view (the stormy worlds, the far storms, the stood ones), where the gated program
  // is: Kashyyyk's storm-only deck over its low deck, where the gate skips most, and Dantooine's, its own low deck, where it skips nothing.
  if (name === 'gate') return [...COSTS_STANDARD, ...COSTS_FAIR, ...COSTS_STORMS, ...COSTS_FAR, ...COSTS_STOOD];
  // The clouds' layers experiment's three sets (above).
  if (name === 'layers') return COSTS_LAYERS;
  if (name === 'layers-low') return COSTS_LAYERS_LOW;
  if (name === 'layers-cirrus') return COSTS_LAYERS_CIRRUS;
  return name === 'storms2' ? COSTS_STORM_TWINS
    : name === 'step6b' ? [...COSTS_STANDARD, ...COSTS_STORM_TWINS]
    : name === 'split' ? COSTS_SPLIT
    : name === 'probe' ? COSTS_PROBE
    : name === 'consolidation' ? COSTS_CONSOLIDATION
    : name === 'ideas' ? COSTS_IDEAS
    : name === 'storms' ? COSTS_STORMS
    : name === 'fair' ? COSTS_FAIR
    // Row 16e (the water under a cloud, a fourth output on every scene draw): the standard five and Naboo's fair day from the
    // ground and in flight over its sea (`--costs water`).
    : name === 'water' ? [...COSTS_STANDARD, ...COSTS_FAIR]
      : name === 'stood' ? COSTS_STOOD
        : name === 'both' ? [...COSTS_STANDARD, ...COSTS_STORMS]
        : name === 'flight' ? COSTS_FLIGHT
          : name === 'far' || name === 'reach' ? COSTS_FAR
            : name === 'jump' ? [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR]
              : name === 'flip' ? [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR, ...COSTS_FAR_FLIGHT]
                : COSTS_STANDARD;
}
