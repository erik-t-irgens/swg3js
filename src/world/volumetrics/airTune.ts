// Every number the volumetrics pass invents or takes from the handoff's demos, in one table, live through
// `__debug.air({ tune })`; the numbers of feel among them are sliders too (`airDials.ts`). Each says where it is
// from: [demo] the handoff's demos, which the owner judged by eye at their own scale; [ours] invented here; [code]
// a fact of the game. Nothing in this table is a measurement of anybody's machine, and nothing here is chosen by
// measuring: a number of feel starts at the demo's value or one of ours with its reason, and the owner moves it.
//
// It is a literal of nested groups, each well under 128 keys: the engine moves an object of 128 keys or more out of
// itself, and a frame that reads one boxes what it reads (CLAUDE.md, the grapple's lesson). The frame reads the groups
// it needs by reference, never the whole table through a lookup by name.
//
// Pure: no three, nothing of the page, so the node tests read the very numbers the game runs on.

/** The classes of ground and how each answers the moving air: how far its pattern moves, how fast a mark heals, how deep it gives, how much dust it sheds. */
export interface GroundResponse {
  moves: number;
  heals: number;
  gives: number;
  dust: number;
}

/** Every class's numbers [demo `family_defaults.py`], with the two classes of ours (forest floor, wet shore sand). */
export const GROUND_RESPONSE_CLASSES = {
  sand: { moves: 1.0, heals: 1.0, gives: 1.0, dust: 1.0 },
  ash: { moves: 0.9, heals: 0.8, gives: 1.2, dust: 1.0 },
  snow: { moves: 0.8, heals: 0.6, gives: 1.8, dust: 0.7 },
  dirt: { moves: 0.4, heals: 0.9, gives: 0.6, dust: 0.6 },
  gravel: { moves: 0.2, heals: 1.0, gives: 0.3, dust: 0.3 },
  grass: { moves: 0.05, heals: 1.0, gives: 0.4, dust: 0.2 },
  mud: { moves: 0.35, heals: 0.2, gives: 2.6, dust: 0.0 },
  packed: { moves: 0.1, heals: 1.0, gives: 0.2, dust: 0.35 },
  rock: { moves: 0.0, heals: 1.0, gives: 0.0, dust: 0.12 },
  paved: { moves: 0.0, heals: 1.0, gives: 0.0, dust: 0.1 },
  // Ours (research3): forest floor, leaves and needles and moss; it hardly moves and sheds little.
  litter: { moves: 0.05, heals: 0.8, gives: 0.5, dust: 0.1 },
  // Ours (research3): wet shore sand, which takes a print and throws no dust at all.
  wetsand: { moves: 0.15, heals: 0.5, gives: 1.0, dust: 0.0 },
} as const satisfies Record<string, GroundResponse>;

export type GroundClass = keyof typeof GROUND_RESPONSE_CLASSES;

/** Every class name, in the table's order. */
export const GROUND_CLASS_NAMES = Object.keys(GROUND_RESPONSE_CLASSES) as GroundClass[];

/**
 * One world's fog (the third wave, the owner's answer of 2026-10-24: "the amount of fog and how often it happens should
 * be variable as well, so not every morning is foggy"): the chance a given morning, and a given evening, is foggy, the
 * range its thickness is drawn from (a level of 1 is the design's densest morning), and the height it fills to at dawn,
 * metres. Whether a day is foggy, and how thick, is drawn from the world and the day's number on the shared clock
 * (`FogDayCount`, `fogDayOf`, `airFog.ts`), so every player agrees and a player alone sees the same. It does not follow
 * the weather (the owner allowed a rainy area foggier the morning after, if cheap and shared): the weather's levels are an
 * area's rows while the draw is the world's, and joining them would make the day's draw ask which area the player stands
 * in, so two players on one world could see two fogs. Left out by choice; the chance is the row's alone.
 */
export interface FogLook {
  morning: number;
  evening: number;
  morningLo: number;
  morningHi: number;
  eveningLo: number;
  eveningHi: number;
  top: number;
}

/**
 * Every world that fogs, by its pack's id, every number [ours] and the owner's to judge (`__debug.air({ fogLooks })`,
 * the "Fog by world" dials). Rori and Naboo, lakes and marsh, most often of the temperate worlds (three mornings in
 * four); Corellia and Talus clearly less (one in three); the jungles and forests (Yavin 4, Endor, Kashyyyk's zones,
 * Dathomir) often and thick; Dantooine's dry plains sometimes and thin. **Never** Tatooine, Lok or Mustafar, nor a space
 * zone, the world of copies, the real-elevation worlds or anything else the table does not name: a world with no row
 * never fogs.
 */
export const GROUND_FOG_LOOKS: Record<string, FogLook> = {
  naboo: { morning: 0.75, evening: 0.35, morningLo: 0.4, morningHi: 0.8, eveningLo: 0.15, eveningHi: 0.35, top: 4 },
  rori: { morning: 0.75, evening: 0.4, morningLo: 0.4, morningHi: 0.8, eveningLo: 0.2, eveningHi: 0.4, top: 5 },
  yavin4: { morning: 0.7, evening: 0.5, morningLo: 0.5, morningHi: 1, eveningLo: 0.3, eveningHi: 0.6, top: 6 },
  endor: { morning: 0.65, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.25, eveningHi: 0.5, top: 6 },
  dathomir: { morning: 0.55, evening: 0.4, morningLo: 0.4, morningHi: 0.8, eveningLo: 0.25, eveningHi: 0.5, top: 5 },
  kashyyyk_main: { morning: 0.6, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.3, eveningHi: 0.6, top: 8 },
  kashyyyk_hunting: { morning: 0.6, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.3, eveningHi: 0.6, top: 8 },
  kashyyyk_dead_forest: { morning: 0.6, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.3, eveningHi: 0.6, top: 8 },
  kashyyyk_rryatt_trail: { morning: 0.6, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.3, eveningHi: 0.6, top: 8 },
  kashyyyk_north_dungeons: { morning: 0.6, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.3, eveningHi: 0.6, top: 8 },
  kashyyyk_south_dungeons: { morning: 0.6, evening: 0.45, morningLo: 0.5, morningHi: 0.9, eveningLo: 0.3, eveningHi: 0.6, top: 8 },
  dantooine: { morning: 0.35, evening: 0.2, morningLo: 0.3, morningHi: 0.6, eveningLo: 0.1, eveningHi: 0.3, top: 3 },
  corellia: { morning: 0.33, evening: 0.15, morningLo: 0.2, morningHi: 0.45, eveningLo: 0.05, eveningHi: 0.2, top: 3 },
  talus: { morning: 0.33, evening: 0.2, morningLo: 0.25, morningHi: 0.5, eveningLo: 0.1, eveningHi: 0.25, top: 4 },
};

/**
 * Move numbers of the fog's looks, as `{ world: { key: value } }` (`__debug.air({ fogLooks })`): a world the table has
 * not got, a key a row has not got, or a number that is not finite is refused in words; a chance is held to 0..1 and
 * every other number to nought or more. Answers the words.
 */
/** Moved whenever a fog look moves (`tuneFogLooks`): the world makes the day's draw again when it sees it change. */
export const FOG_LOOKS_STAMP = { n: 0 };

export function tuneFogLooks(o: Record<string, unknown>): string[] {
  FOG_LOOKS_STAMP.n++;
  const notes: string[] = [];
  for (const [w, v] of Object.entries(o)) {
    const row = GROUND_FOG_LOOKS[w];
    if (!row || v === null || typeof v !== 'object') {
      notes.push(`air: no world "${w}" fogs (a world with no row never fogs)`);
      continue;
    }
    const r = row as unknown as Record<string, number>;
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      if (!(k in r)) {
        notes.push(`air: no number "${w}.${k}" in a fog look`);
        continue;
      }
      if (typeof n !== 'number' || !Number.isFinite(n)) {
        notes.push(`air: ${w}.${k} must be a finite number`);
        continue;
      }
      r[k] = k === 'morning' || k === 'evening' ? Math.min(1, Math.max(0, n)) : Math.max(0, n);
    }
  }
  return notes;
}

/** The numbers of the pass. */
export const AIR_TUNE = {
  window: {
    /** Metres across the square that follows the camera [code: the ripples' own window at their default detail, `waterSim.ts`]. */
    size: 192,
    /** The share of the window, at each edge, across which what the window draws fades into its inflow [demo: the deck's 8% edge, `land.html:759`]. */
    edge: 0.08,
    /** A snapped origin that moves more than this share of the window in one frame is a jump: every field starts again at its inflow [ours]. */
    jump: 0.5,
    /** Rows and columns past those the window moved over that are filled again from the ground each frame [ours]. */
    stripMargin: 2,
    /** Milliseconds a frame spent asking cells still unknown (no chunk built yet) [ours]. */
    stripBudgetMs: 0.2,
  },
  obstacles: {
    /** How many windows across the solid boxes are gathered over [ours]. */
    gather: 1.5,
    /** The share of the window the window may drift before the boxes are gathered again [ours]. */
    regather: 0.25,
    /** Seconds between gathers whatever the drift, so a tier that loaded is taken in [ours]. */
    every: 4,
    /** The most boxes drawn; past it the nearest are kept and the rest counted [ours: 1.5 windows can hold about 2,000 where the densest town is]. */
    instances: 4096,
    /** A solid stops the air of a slab where it stands this far over the slab's floor, metres [demo `land.html:388`]. */
    over: 1,
    /**
     * A box wider than this either way (its half, metres) is not taken for a wall [ours]: a model box is the whole of a
     * compound, and the widest a town has are open ones -- Mos Eisley's starport is a box 160 m across and 48 m tall
     * round its own courtyard, which as a solid held every texel of the window and laid no dust anywhere near it.
     */
    widest: 40,
  },
  step: {
    /** Solver steps a second [ours]; the Low preset's rate is the setting's own. */
    rate: 60,
    /** At most this many steps a frame, however long the frame was [ours]. */
    most: 3,
  },
  solver: {
    /** The fastest the air may move, m/s [demo `land.html:207`]; above it a source shows as reach, width and impact. */
    cap: 40,
    /** The fastest the liquid may move, m/s [demo `water.html:176`] (from the fourth wave). */
    liquidCap: 30,
    /** The pressure kept between steps [demo, pitfall 3]. */
    keep: 0.8,
    /** Vorticity confinement at the demo's 0.86 m cell [demo Swirl 22]; applied as `swirl · swirlCell / cell` so the look holds across grids [ours]. */
    swirl: 22,
    /** The cell the swirl's number was set at, metres [demo: 110 m over 128 cells]. */
    swirlCell: 0.86,
    /** How fast the air's own motion dies, a second [demo `land.html:1809`]. */
    dissipation: 0.25,
    /** How fast the air is pulled toward the wind, a second [demo `land.html:1812`]. */
    relax: 0.45,
  },
  forces: {
    /** Velocity splats in one step's batch, two `vec4`s each [ours: 256 of D3D11's 1024 fragment vectors]. */
    splats: 128,
    /** Dust splats in a frame's batch [ours]. */
    dust: 32,
    /** Smoke splats in a step's batch (from the third wave) [ours]. */
    smoke: 32,
    /** Dent stamps in a draw (from the second wave) [ours]. */
    dents: 256,
    /** How many of the strongest engines take their whole 16 splats; the rest take 8 [ours]. */
    engineFull: 4,
    /** The Force's fronts alive at once, a kept table's rows: a ninth is dropped and counted [ours; sizes a table, not moved live]. */
    fronts: 8,
    /** The most shoves one front lays on a fixed step, and the most dust splats it lays a frame [ours, technical]. */
    frontShoves: 24,
    frontDust: 8,
  },
  wind: {
    /** The weather's wind speed taken as metres a second, times this [ours: the weather's `windSpeedScale` read as m/s, research1 §4.3]. */
    scale: 1,
    /** Gust cells about 29 m carried downwind, and a finer noise over them [demo `land.html:437-441`]. */
    gust: 0.8,
  },
  slabs: {
    /** A force at height y reaches a slab by exp(-((centre - y) / reach)²), metres [demo]. */
    reach: 1,
    /** Slab 0: from the ground to 3.5 m, its middle 1.5 m, its wind 0.72 of the weather's [demo `land.html:224`]. */
    floor: 0,
    ceiling: 3.5,
    centre: 1.5,
    windShare: 0.72,
    /** Slab 1 (the third wave): 3.5 to 9 m, its middle 6 m, the weather's own wind [demo `land.html:225`]. */
    floor1: 3.5,
    ceiling1: 9,
    centre1: 6,
    windShare1: 1,
    /** Slab 2: 9 to 16 m, its middle 12 m, a third again of the weather's wind: the shear that bends a plume [demo `land.html:226`]. */
    floor2: 9,
    ceiling2: 16,
    centre2: 12,
    windShare2: 1.32,
    /** How fast neighbouring slabs share their momentum, a second, each read from the state before the step [demo `land.html:586-598`]. */
    couple: 0.6,
  },
  dust: {
    /** Seconds the dust takes to settle: it decays as 1 / (1 + dt / settle) [demo `land.html:1850`]. */
    settle: 3,
    /** Dusty ground sheds this much dust a second in a storm, times the storm's level [ours]. */
    stormShed: 0.6,
    /** The storm's dust the window's inflow carries, times the storm's level [ours]. */
    stormInflow: 0.35,
    /**
     * H₀, metres: the unit that keeps a unit of dust's column at the first wave's optical depth (0.55 · D · 1.8) wherever
     * its mass sits [demo `land.html:1144`'s scale height]. From wave 2b it is no longer a height the dust stands
     * to (each source lifts its own, below) and no longer a slider: moving it would thicken every unit of dust at once.
     */
    height: 1.8,
    /** A full storm's mean height, metres: the storm's dust stands as the half-normal of this, and only the storm's [ours]. */
    stormHeight: 12,
    /**
     * Each source's own lift, 1; at 0 every source is laid as the storm is (on the ground, the half-normal of the calm
     * mean height, not rising), the nearest the carried shape comes to the first wave's column, for comparing [ours].
     */
    lift: 1,
    /** How fast a patch's rise relaxes toward its fall, a second (a time constant of 0.91 s) [demo grains' drag `land.html:1007`]. */
    drag: 1.1,
    /** How fast lifted dust sinks once its rise has died, m/s [ours: a 2 m lift is back down within what settling leaves of it]. */
    fall: 0.5,
    /** How fast a patch spreads, m² a second [ours: from 0.25 m to about 1 m in two seconds]. */
    spreadRate: 0.25,
    /** The thinnest and the widest a patch is, metres [ours]. */
    spreadMin: 0.15,
    spreadMax: 4,
    /** A patch's age is held under this, seconds (the wisps of the next wave erode older dust more) [ours]. */
    ageCap: 60,
    /**
     * The share of a family's picture, darkest first, left out of the dust's colour: 0.5 takes the lighter half, the
     * part the sun lights rather than the gaps between grains; 0 is the whole picture's mean, the first wave's [ours].
     */
    tone: 0.5,
    /** How much of the colour map's own tint the dust takes, 1 the drawn ground's own, 0 none, for comparing [ours]. */
    tint: 1,
    /** Seconds the storm's colour takes to come to the window's own as the storm moves over new ground [ours]. */
    stormEase: 3,
    /** How much light a unit of dust takes, a metre [demo `land.html:1144`]. */
    extinction: 0.55,
    /** The slope over which ground stops shedding, degrees: shed times 1 - smoothstep(from, to, slope) [ours, research3 Q8]. */
    slopeFrom: 25,
    slopeTo: 40,
    /** The colour dust takes where the ground's own is not known yet: the demo's sand, sRGB [demo `land.html:630`]. */
    fallbackColour: 0xcca875,
    /**
     * Streamers (the third wave): where the air near the ground runs past `streamWind` m/s, loose ground sheds off a dune's
     * crest facing the wind and within `streamEdge` metres of a solid's edge, gusty rather than constant [demo
     * `land.html:604-630`: 9 m/s and three texels, here in metres]. `streamCrest` and `streamOnEdge` are the demo's own
     * 3 and 2.4 a second; `streamCurve` is the crest's sharpness, metres of height over metres squared, at which a crest
     * sheds in full [ours: a dune's ridge bends about that much over a cell].
     */
    streamWind: 9,
    streamEdge: 3,
    streamCrest: 3,
    streamOnEdge: 2.4,
    streamCurve: 0.15,
    /** The shape a streamer is laid with: low, thin and barely rising, so it reads as a skin of sand blown off the crest [ours]. */
    streamHeight: 0.35,
    streamSpread: 0.3,
    streamRise: 0.6,
  },
  grains: {
    /** The pull on a grain thrown up, m/s² [ours: the world's own]. */
    gravity: 9.8,
    /** Seconds a grain lies on the ground before it fades [demo: the kick-up lingers]. */
    rest: 0.4,
    /** Grains a thermal detonator throws, scaled by radius / 7 [demo `land.html:1604`]. */
    blast: 300,
    /** Seconds a grain from a blast lives at most [demo `land.html:1609`]. */
    blastLife: 3,
    /**
     * The share of sand's grains a machine throws off rock and paving (the owner's "drastically reduced over pavement and
     * rock, but not fully gone", 2026-10-24): a tenth, so a speeder crossing a road still flicks a grit or two behind it
     * while on sand it throws a spray [ours]. Over water none at all: water throws spray, a later wave's.
     */
    hard: 0.1,
  },
  light: {
    /** Metres a step of the march toward the sun is long: 0.64 · min(3.5, 0.75 / tan elevation) [demo `land.html:648`, `:1552`]. */
    step: 0.64,
    sunCap: 3.5,
    sunScale: 0.75,
    /** The steps the demo's reach was set at; fewer steps are lengthened by 26 / steps so the reach in metres holds [ours]. */
    refSteps: 26,
    /**
     * The four heights over the ground the light toward the sun is taken at, metres, lowest first (the design's
     * `light.heights`) [ours: the band a speeder's dust and a storm's lower half live in]; the march interpolates between
     * them and holds the highest above it. How strongly the dust shades itself is the page's `volDustSelfShadow`, which
     * replaced the demo's per-step `dust` 0.55 and `k` 0.16, whose product counted no metres.
     */
    h0: 0,
    h1: 2,
    h2: 5,
    h3: 10,
  },
  volume: {
    /** The loop bound of the march: no setting asks for more [ours]. */
    maxSteps: 48,
    /** The ray is clipped to the window's lowest ground less this and its highest plus `above`, metres [demo's bands `land.html:1181`]. */
    below: 1.5,
    above: 20,
    /** Height-only taps that find where the ray lies inside the band of air [ours]. */
    findTaps: 8,
    /** Past the window, the inflow's dust is integrated in closed form along the rest of the ray to this far, metres [ours]. */
    farReach: 400,
    /** Seconds a source lifted dust before the pass says nothing is airborne and stands down [ours]. */
    airborneFor: 10,
    /** The share of the current march the history takes each frame [ours, pitfall 20]. */
    history: 0.1,
    /** The phase: 0.55 + 1.6 · max(mu, 0)^6 [demo `land.html:1162`]. */
    phaseBase: 0.55,
    phaseLift: 1.6,
    phasePower: 6,
    /** How much of the sky's own ambient lights the dust [ours]. */
    ambient: 1,
    /** How much the sun lights the dust, times the sun the scene is lit by [ours]. */
    sun: 1,
    /**
     * The clear bubble round the lens: dust within `nearFrom` metres of the camera is not drawn and is back in full by
     * `nearTo` [ours: the owner's "a metre or two"], extinction and in-scatter alike. Both at nought, no fade at all.
     */
    nearFrom: 0.5,
    nearTo: 2.5,
    /** The march looks this many of a patch's spreads over its peak height for dust [ours]. */
    bandSigmas: 3,
  },
  engine: {
    /** Exit speed by kind, times the engine's heat, m/s [ours]. */
    exitSpeeder: 28,
    exitFlyer: 35,
    exitPod: 45,
    exitShip: 60,
    /** The fastest exit [demo's top, `land.html:1394`]. */
    exitCap: 150,
    /** Reach of the free jet: 1.2 + 0.32 · exit, metres [demo `land.html:1437`]. */
    reachBase: 1.2,
    reachPerSpeed: 0.32,
    /** The jet's speed is held to this share of the cap [demo `land.html:1438`]. */
    capShare: 0.92,
    /** The nozzle: 0.3 + 0.012 · exit, metres [demo `land.html:1439`]. */
    nozzleBase: 0.3,
    nozzlePerSpeed: 0.012,
    /** The free jet widens this much a metre [demo `land.html:1454`]. */
    widen: 0.16,
    /** The free jet's push, times its speed, a second [demo `land.html:1456`]. */
    jetPush: 3,
    /** The impact's ring of shoves, metres out [demo `land.html:1493`]. */
    impactRing: 1.4,
    /** The impact's shoves, times its speed, a second [demo `land.html:1493`]. */
    impactPush: 2.4,
    /** How much of a slanted jet's impact goes the way it heads [demo `land.html:1492`]. */
    impactBias: 0.8,
    /** Dust from the impact, times its speed and the ground's dust, a second [demo `land.html:1495`]. */
    impactDust: 0.09,
    /** The impact reaches the ground within this many reaches [demo `land.html:1482`]. */
    impactReach: 1.25,
    /** The spread under a nozzle: clamp(1 - (h - spreadLow) / spreadSpan) · (spreadBase + speed / spreadSpeed) [demo `land.html:1717`]. */
    spreadLow: 0.5,
    spreadSpan: 3.4,
    spreadBase: 0.35,
    spreadSpeed: 12,
    /** The spread's ring of shoves, times its bite, a second [demo `land.html:1724`]. */
    spreadPush: 46,
    /** The spread's dust, times its bite and the ground's dust, a second [demo `land.html:1729`]. */
    spreadDust: 3.5,
    /**
     * A hovering ship's and a flyer's downwash straight down, exit m/s [ours]. The ship's is 40 rather than the design's
     * 30: the impact reaches the ground only within 1.25 reaches, and at 30 m/s (a reach of 10.8 m) a ship hovering at
     * 15 m -- one of the heights the design's own test asks to lift dust -- would stir nothing under it; at 40 the reach
     * is 14 m and the ground is met to 17.5 m. A number of feel all the same, and a dial.
     */
    downwashShip: 40,
    downwashFlyer: 18,
    /** The downwash is gone at this forward speed, m/s [ours]. */
    downwashFade: 25,
    /**
     * How a jet skimming the ground lifts its dust (the spread: a speeder, a bike, a pod): laid `spreadAt` metres up,
     * `spreadSigma` thick, rising at `spreadRise` of `(1.7 + 0.24 · speed) · bite`, the demo's grains' own throw [demo
     * `land.html:1717`, `:1738-1739`], halved because fine dust is lofted by the wake rather than thrown [ours]; the speed
     * held at `spreadRiseSpeed`, the demo's speeder's own top (`land.html:1705-1706`), so a racing pod's dust keeps the
     * arc's shape -- unheld it would climb 17.6 m and fade there, a wall for whoever follows [ours].
     */
    spreadAt: 0.3,
    spreadSigma: 0.25,
    spreadRise: 0.5,
    spreadRiseSpeed: 30,
    /** A jet meeting the ground (the impact): laid low, rising at this share of the impact's speed, so a hovering ship's ring rises at its edge [ours]. */
    impactAt: 0.3,
    impactSigma: 0.3,
    impactRise: 0.15,
    /**
     * A stood shuttle's engine (the sixth wave): straight down from each joint whose flame its clip lights, for as long
     * as that flame's window is open, exit m/s [ours: a ship's own, `exitShip`, since a shuttle's engines are a ship's;
     * the transport lights four, so its pad is blasted by four jets as its flames show].
     */
    exitShuttle: 60,
  },
  force: {
    /** A Force push's shove, m/s, and a pull's back toward the player [ours]. */
    push: 24,
    pull: 12,
    /** A repulse's ring of shoves, m/s [ours]. */
    repulse: 30,
    /** Metres up the column a power stirs [ours]. */
    column: 4,
    /**
     * The powers as fronts (wave 2b, the design's §2.15), every one [ours] and a dial: a push runs out over
     * `pushTime` from `pushFrom` to its reach, the quickest ("about a second, more gradual like the speeders"); a pull
     * rolls in from `pullFrom` times its reach to `pullTo`, a body's reach short of the player, slow at first; a repulse's
     * ring runs out from `repulseFrom` (the inner metre keeps 6.3% of its dust), a burst that outruns a push.
     */
    pushTime: 0.9,
    pullTime: 1.2,
    repulseTime: 0.8,
    pushFrom: 1,
    pullFrom: 1,
    pullTo: 1.5,
    repulseFrom: 1.5,
    /** Out: `1 - (1 - s)^ease`, fast then slowing, as a blast wave; in: `s^ease`, slow far out and quickening [ours]. */
    pushEase: 2,
    pullEase: 2,
    repulseEase: 2,
    /** Degrees either side of the aim a push or a pull sweeps: the first wave's shoves' own spread [ours]. */
    arc: 50,
    /** A front's shoves' radius as a share of its reach, never under a cell: one number where the first wave had 0.18 and 0.25 [ours]. */
    shoveShare: 0.16,
    /** A front's dust: a band seen travelling rather than a wall, a third of a blast's centre dust [ours]. */
    dust: 1.2,
    /** The band's width near the player, metres, and how much it grows a metre travelled: "starts small then expands" [ours]. */
    dustWidth: 0.6,
    dustGrow: 0.1,
    /** The dust over the way: `sin(π s)^this`, none at the start, most halfway, none at the end [ours]. */
    dustShape: 1,
    /** A push's or a pull's dust laid this low, this thick, rising this fast: about 0.6 m of rise over a second [ours]. */
    dustLow: 0.2,
    dustSpread: 0.2,
    dustKick: 1.5,
    /** A repulse's ring's dust, a little stronger than a push's [ours]. */
    repulseSpread: 0.25,
    repulseKick: 2,
  },
  blast: {
    /** A blast's ring of shoves: 22 of 75 m/s at 2 m [demo `land.html:1596-1598`], times push / 14 (the thermal detonator's) [ours]. */
    shoves: 22,
    shove: 75,
    ring: 2,
    pushRef: 14,
    /** Where the ring stands, as a share of the blast's own radius [ours]. */
    ringShare: 0.3,
    /** The dust a blast lifts: 3.2 at a thermal detonator's radius of 7, by radius / 7 [demo `land.html:1600`]. */
    dust: 3.2,
    radiusRef: 7,
    /** A wreck's blast: radius 6 + the hull's, push 14 [ours]. */
    wreckRadius: 6,
    wreckPush: 14,
    /**
     * A blast's dust: laid `liftAt` up, `liftSigma` thick and rising at `liftRise`, both times radius / 7 -- the demo's
     * grains leave at +0.4 m with a mean launch of about 12.6 m/s (`land.html:1605-1608`), and the dust half that [ours].
     */
    liftAt: 0.5,
    liftSigma: 0.5,
    liftRise: 6,
  },
  /**
   * The carry over the ground (the second wave, the design's §2.7): how fast the air must blow before the sand blows. The
   * threshold is `min(W · liftOver + liftAdd, liftCap)` m/s, `W` the weather's wind before any slab's share, so the
   * planet's own breeze never moves sand and a jet does, and a real gale's gusts still drift it [demo `land.html:1895`].
   * From wave 2b it carries the blowing sand of ours (`sand`), never the ground's own picture.
   */
  ground: {
    liftOver: 1.05,
    liftAdd: 1.5,
    liftCap: 13,
    /** The lift rises over this many m/s above the threshold: smoothstep(L, L + span, |v|) [demo `land.html:553`]. */
    liftSpan: 7,
    /** The blowing sand is carried at the air's speed times this, times the lift [demo `land.html:554`]. */
    lift: 0.35,
    /** How much darker pressed ground is at most [demo `land.html:939`], and the dent depth (metres) times this that reaches it. */
    darkening: 0.18,
    darkenScale: 6,
    /** How much of the sun the dust's shadow on the ground takes at most: the demo's mix(1, lit, 0.8) [demo `land.html:942`]. */
    shade: 0.8,
  },
  /**
   * The blowing sand of ours (wave 2b, the design's §2.7): a picture of our own laid over the still ground where
   * the air passes the threshold, carried by two phases of the carry above, each restarted every `cycle`. Every one
   * [ours] and a dial (research-amend-ground §2.10 says why each starts where it does).
   */
  sand: {
    /** Seconds a phase is carried before it starts again: a stretch at a jet's edge under 2.2 times, the streaks coming and going over about a cycle. */
    cycle: 1.6,
    /** A thin veil: the still ground shows through the thickest streak. */
    opacity: 0.6,
    /** Grains in flight are lit on every side and read lighter than the ground they leave. */
    bright: 1.25,
    /** Metres a repeat of the picture: grain clumps of 0.25-1 m and patches of 2-4 m. */
    scale: 8,
    /** Seconds of carry a streak is blurred along: 0.8 m at a 10 m/s carry. */
    streak: 0.08,
    /** The carry, m/s, at which it begins and is full: just over the threshold, full about halfway up the lift's span. */
    from: 0.2,
    full: 2,
    /** Where the grains are cut out of the picture's red, and how soft their edge (a bit over a third show at full). */
    grains: 0.55,
    soft: 0.12,
    /** The half width of the patches' step round a half on the picture's green. */
    patches: 0.2,
    /** How much grains in flight flatten the ripples' relief and shine. */
    flatten: 0.6,
    /** Picture texels a pixel at which it begins to fade and is gone: grains a quarter of a pixel and smaller are not drawn. */
    fadeFrom: 2,
    fadeTo: 8,
    /** Wet ground does not blow: none past this wetness. */
    wetFull: 0.3,
    /**
     * The sand in the air (the third wave, the owner's "if it starts on sand, it should continue over the rock but die off
     * normally"): it is lifted only where the ground blows and the air passes the threshold, carried by the air over any
     * ground, and dies away at this rate a second [ours: half gone in about half a second, so a streak blown off a dune runs
     * a few metres onto the rock below it and fades, and never a whole slab of rock streaked].
     */
    carryFade: 1.5,
  },
  /**
   * Smoke (the third wave, the design's §2.6): one channel a slab, carried by its own slab's air, dying at `decay` a
   * second and climbing a share of itself into the slab above each second [demo `land.html:571-579`, `:1829-1845`].
   */
  smoke: {
    decay: 0.1,
    /** Slab 0's and slab 1's share climbing a second [demo LAYERS' `up`]; slab 2 climbs nowhere. */
    climb0: 0.55,
    climb1: 0.28,
    /** A blast's smoke: 3 into slab 0 and 0.9 into slab 1 at once, slab 0 fed for `blastHold` seconds after, all times radius / 7 [demo `land.html:1601-1602`, `:1774-1779`]. */
    blast0: 3,
    blast1: 0.9,
    blastHold: 2.6,
    blastFeed: 2.4,
    /** A wreck: the same, held this many seconds [ours]. */
    wreckHold: 6,
    /** A gas cloud's smoke a second inside its sphere, about one unit of density held there [ours]. */
    cloud: 1,
    /** A burning part's smoke a second [ours: a plume that reads beside the game's own smoke effect]. */
    burning: 0.6,
    /** Below this volume amount the gas cloud's puffs come back: too faint a volume to show the danger [ours]. */
    puffsBelow: 0.25,
    /** How much light a unit of smoke takes a metre in the march [demo `land.html:1145`: 0.85]. */
    extinction: 0.85,
    /** A held source reaches the slabs by its height over the ground: exp(-((middle - h) / reach)²), metres [ours: a burning part 3 m up smokes slab 0 and 1 alike]. */
    reach: 2,
    /** The march's smoke colour where nothing tinted it, linear [demo `land.html:1158`]. */
    greyR: 0.3,
    greyG: 0.28,
    greyB: 0.27,
    /** Seconds the march keeps looking up to the band's ceiling after smoke was last laid, while it climbs and thins [ours: a decay of 0.1 leaves 5% after 30 s]. */
    linger: 30,
  },
  /**
   * Fog (the third wave): emitted and carried, never imposed (the design's §2.6), on a morning or evening the world's
   * own draw for the day says is foggy (`GROUND_FOG_LOOKS`, the owner's 2026-10-24 answer). Every number [ours] but the
   * decay [demo `land.html:1883`] and a dial.
   */
  fog: {
    decay: 0.05,
    /** The inflow's bank on the wind, times the hour's level. */
    bank: 0.8,
    /** What each land cell emits a second, times the level; patchy by a slow noise of `patchScale` metres a cell drifting at `patchDrift` m/s. */
    emit: 0.04,
    patchScale: 30,
    patchDrift: 0.3,
    /** Over water half as much again. */
    overWater: 1.5,
    /** Down the ground's fall line at this speed where it leans past `drainFrom` degrees: it pools in hollows. */
    drain: 0.6,
    drainFrom: 2,
    /**
     * The densest a hollow piles fog to as the drainage converges on it, in the field's own units (a level-1 morning's
     * ground settles at emit / decay, 0.8): pooled fog stands thick, never a solid wall however long the morning [ours].
     */
    poolMost: 3,
    /** The decay rises by this much a second as the morning's fog thins from its peak: it burns off. */
    burn: 0.15,
    /** The height it fills to rises from the look's toward this as it thins, metres. */
    topMax: 16,
    /**
     * The top is never one number (the owner's "height differences"): a slow noise of `topScale` metres a cell, drifting
     * on the wind, raises it by up to `topRise` and lowers it to `topLow` of itself, so banks stand taller in places and
     * thin to ground-hugging wisps in others [ours].
     */
    topScale: 60,
    topRise: 0.6,
    topLow: 0.35,
    /** How much light a unit of fog takes a metre in the march [demo `land.html:1152`: 0.32]. */
    extinction: 0.32,
    /** The share of the emission's noise below which a patch emits nothing at all: banks with gaps [ours]. */
    gaps: 0.35,
    /** Seconds the march keeps looking for fog after the hour stops bringing it, while what came thins away [ours]. */
    linger: 60,
  },
  /**
   * The wisps (the third wave, the design's §2.14): a 3D noise of ours carried by each layer's own air eroding the dust,
   * more at a patch's top and bottom and as it ages, so it breaks into curls and is no longer full from top to bottom.
   * Every one [ours] and a dial.
   */
  wisps: {
    /** The noise's scale, a repeat of 1 / scale metres (20 m), 31 cm a texel. */
    scale: 0.05,
    /** Taller than wide: the noise read with the height times this. */
    stretch: 2,
    /** Seconds a phase of the flow noise is carried before it starts again. */
    period: 1.5,
    /** How hard it erodes, and the erosion at which its cut pattern is in full (fresh dust stays whole). */
    erode: 0.45,
    erodeFull: 0.15,
    /** Seconds over which a patch comes to its full erosion as it ages; 0, no age term. */
    ageWisp: 1.5,
    /** 0 erosion takes mass away; 1 the mean opacity held, divided by the expected keep never under `keepFloor`. */
    keepColumn: 0,
    keepFloor: 0.25,
    /** The second octave's share in the noise ×2 mode [ours: the bench's 0.35]. */
    octave: 0.35,
  },
  /**
   * The dents: footprints, a speeder's rut, a scour pit under a jet, a crater (the second wave, the design's §2.7). Every
   * depth is metres, times the ground's own "gives" where it is stamped [demo `land.html:671-729`, `:1594-1614`,
   * `:1715-1767`]. The field is a square of `square` metres round the camera, read with its last `squareEdge` metres
   * faded [ours].
   */
  prints: {
    /** A footprint, toe and heel, its length and width, metres, and how deep, times the body's own scale [demo `land.html:1764`]. */
    footAlong: 0.32,
    footAcross: 0.15,
    footDepth: 0.035,
    /** Seconds a print takes to fade on ground that heals at 1 (sand): exp(-0.1 · heals / fade) a tick of the 10 Hz clock [demo `land.html:727`]. */
    fade: 25,
    /** A speeder's rut, its bowl's radius, metres, and how deep it digs a second at a bite of 1 [demo `land.html:1730`: 0.0055 a frame at 60]. */
    bowl: 1.7,
    rut: 0.33,
    /** A scour pit under a jet: metres a second at an impact of 1 m/s [demo `land.html:1498`: 2.5e-5 a frame at 60, read a second]. */
    scour: 1.5e-3,
    /** The pit's radius, `nozzle + widen · distance to the ground + add`, metres [demo `land.html:1498`]. */
    scourWiden: 0.12,
    scourAdd: 0.5,
    /** A crater: `across · radius` across and `depth · radius` deep at a blast's radius [ours, the demo's 3.4 and 1.15 m at a thermal detonator's 7]. */
    craterAcross: 0.49,
    craterDepth: 0.16,
    /**
     * How far over the ground a blast still presses it, as a share of its radius: a crater as deep as above at the
     * ground, shallower the higher it went off, none past this (a ship destroyed in flight, a splash on a wall metres
     * up press nothing) [ours: half its radius, so a grenade bouncing at knee height or a speeder wrecked at its ride
     * height still digs, and a fighter overhead does not].
     */
    craterReach: 0.5,
    /** Metres across the dent square round the camera, and the metres at its edge a dent fades over [ours]. */
    square: 128,
    squareEdge: 4,
    /** A continuous stamp's path is laid at this share of its radius apart, so a rut is a trough and not a row of pits [ours]. */
    spacing: 0.5,
    /** A foot more than this many metres off the ground under it (a crate, a step) leaves a decal, not a dent [ours]. */
    groundGap: 0.75,
  },
  /**
   * What the air carries besides dust (the fourth wave, the design's §2.16): leaves, puffs of sand, spray and fine streaks
   * of ours, each a particle on the graphics card pulled toward the air at its own height. Every number [ours] and a dial
   * unless it says otherwise; the spray thrown behind a machine crossing water takes the game's own trail's look (the
   * owner's Q14, `W4-notes.md`), read out of `appearance/pt_vehicle_water_trail.prt` on this machine and cited here.
   */
  particles: {
    /** Seconds each kind takes to come to the air's own speed: a lighter thing follows sooner (a speeder's swirl shows in a leaf within half a second). */
    tauLeaf: 0.6,
    tauPuff: 0.3,
    tauSpray: 0.4,
    /** A fine streak is the lightest thing the air carries: it follows a gust almost at once [ours]. */
    tauStreak: 0.15,
    /** Gravity by kind, a share of the world's 9.8 m/s² (a leaf floats, a puff hangs, spray falls back). */
    gravLeaf: 0.08,
    gravPuff: 0,
    gravSpray: 0.6,
    gravStreak: 0.02,
    /** A falling leaf's own drag on its fall, a second. */
    leafDrag: 0.8,
    /** A leaf's flutter, a side push along a phase of its own, m/s². */
    leafFlutter: 3,
    /** How fast each kind turns about its own middle, rad/s: a leaf tumbling about once a second, a puff barely, spray a little. */
    spinLeaf: 6,
    spinPuff: 0.4,
    spinSpray: 2,
    /** The orographic lift: air blown against a slope or a wall rises (and sinks in the lee), times this, over a fixed span, held under its most. */
    oroK: 0.5,
    oroSpan: 3,
    oroMax: 3,
    /** The vortex lift: a swirl tighter than `vortFrom` a second lofts what it carries, times this, held under its most. */
    vortK: 0.15,
    vortFrom: 0.5,
    vortMax: 3,
    /** Seconds a leaf lies where it lands before it fades, and the share of the sand's lift threshold that lifts it again. */
    leafRest: 4,
    liftLeaf: 0.8,
    /** A dead slot's chance a second of trying a random cell for a pickup by the wind alone (a pool of 2,048 tries about a hundred a second). */
    pickupRate: 0.05,
    /** What engines lay a second: leaves at a bite of 1, puffs, and spray at an impact of `sprayAt` m/s. */
    leafRate: 24,
    puffRate: 4,
    sprayRate: 30,
    sprayAt: 10,
    /** A blast's burst of each by its ground, at a thermal detonator's radius (`burstRadius`), scaled by radius over it. */
    leafBurst: 40,
    puffBurst: 12,
    sprayBurst: 60,
    burstRadius: 7,
    /** Sizes, metres: a leaf between the game's own two leaf effects' 0.05 and 0.1, a puff a clump of the dust round it, a drop of spray. */
    leafSize: 0.07,
    puffSize: 1.2,
    spraySize: 0.12,
    /** How much a puff and spray grow over their life (to 2.2 and 1.5 times their size). */
    puffGrow: 1.2,
    sprayGrow: 0.5,
    /** How opaque a puff and a drop of spray are at their thickest. */
    puffAlpha: 0.5,
    sprayAlpha: 0.6,
    /** Lives, seconds: a leaf flutters down over seconds, a puff goes a little before the dust it stands in, spray falls back within a second or so. */
    leafLife: 6,
    puffLife: 2.5,
    sprayLife: 1.2,
    /** How far a leaf's pale picture is tinted toward the ground's own carried colour, so it matches the cover it came off. */
    leafTint: 0.6,
    /** A sprite fades over the last `near` metres to the eye and is not drawn inside half of it; none stands taller than `clamp` of the screen's half-height. */
    near: 2.5,
    clamp: 0.15,
    /** A puff's lower edge fades over this many metres of its height over the ground. */
    puffFloor: 0.5,
    /**
     * The spray behind a machine crossing water, the game's own trail's look [code: `pt_vehicle_water_trail.prt`, its two
     * emitters]: particles a metre travelled (its spacings 0.25 and 0.15 m read as the distance between particles, an
     * inference), 0.25 m across growing to 1 m, 0.75 s, thrown at 4 m/s over a half sphere, under 1.25 times gravity, in by
     * a fifth of its life and out from 0.88 of it.
     */
    wakePerMetre: 10.67,
    wakeSize: 0.25,
    wakeGrow: 3,
    wakeLife: 0.75,
    wakeThrow: 4,
    wakeGrav: 1.25,
    wakeIn: 0.19,
    wakeOut: 0.88,
    wakeAlpha: 0.7,
    /**
     * The fine streaks of ours (the owner's Q7): thin streaks carried by the air and stretched along their own motion,
     * apart from the mass of dust, lifted in a dust storm and in a strong wash. A second at a wash of `streakWash` m/s;
     * a blast's burst; a storm's pickup at this share of the dead slots' tries.
     */
    streakRate: 40,
    streakWash: 10,
    streakBurst: 30,
    streakStorm: 1,
    /** A streak's life, seconds; its length is its speed over `streakTrail` seconds, held between its least and most, metres. */
    streakLife: 1.5,
    streakTrail: 0.08,
    streakMin: 0.25,
    streakMax: 3,
    /** A streak's width, metres (never under the rain's `minPx` on the screen), and how opaque it is at its thickest. */
    streakWidth: 0.025,
    streakAlpha: 0.35,
    /** How high over the ground a streak is lifted at its start, metres, between these. */
    streakLow: 0.2,
    streakHigh: 2.5,
    /**
     * The share of the sand's lift threshold the air must pass to lift a streak in a storm (the storm's strength scales
     * the tries). The threshold rises with the wind itself (`ground.liftOver`), and a storm's own air at half a metre is
     * its lowest layer's share of that wind, so at one share no storm ever lifted one (the smoke check: none in a full
     * storm at 15 m/s, the threshold held at its 13 m/s cap); at 0.4 a full storm's air near the ground passes it.
     */
    streakLift: 0.4,
    /** A running foot (over `feetRun` m/s from one step to the next) kicks up this many leaves off grass and litter, and this many drops of spray in water. */
    feetRun: 4,
    feetLeaves: 2,
    feetSpray: 6,
    /**
     * What a Force front lifts as it runs, a metre of its travel, at each of its four samples along the arc: leaves off
     * grass and litter, puffs and streaks off sand, ash and dirt, spray off water [ours: a front's band reads as a scatter
     * of each, the dust carrying its mass].
     */
    frontLeaves: 1.5,
    frontPuffs: 0.15,
    frontStreaks: 0.6,
    frontSpray: 3,
  },
  /**
   * The rain of ours (the fourth wave, the design's §2.16): drops of our own drawing in a box round the camera, carried by
   * the air, killed under roofs by the weather's own roof grid; and snow by the same programs, off until the owner says.
   * Every number [ours] and a dial unless it says otherwise.
   */
  rain: {
    /** The box's half-width, metres: inside the roof grid's 36 m half, so every drop is killed by a real roof. */
    reach: 32,
    /** How far under and over the camera the box reaches, metres. */
    below: 4,
    above: 18,
    /** How fast a drop falls in still air [code: the game's own sheets fall at 8 m/s], and how soon it takes the air's speed. */
    fall: 8,
    tau: 0.35,
    /** A streak's length in seconds of its fall (a frame and a half at 30 fps), its width, and the least it is on the screen in pixels. */
    streak: 0.045,
    width: 0.012,
    minPx: 1.2,
    /** How opaque a single streak is: faint, the rain read from thousands of them. */
    alpha: 0.35,
    /** A streak lit as a white surface under the sky's own light would be; its alpha decides how much of it shows. */
    bright: 1,
    /** The backlight, `base + lift · max(0, μ)^power` of the sun behind the drop: rain is most visible against the light. */
    backBase: 0.5,
    backLift: 1.5,
    backPower: 8,
    /** The main light comes in from nought to this height of the sun's direction (a streak at dusk takes only the sky's ambient). */
    sunUpTo: 0.1,
    /** The share of the box's outer edge a drop fades over. */
    edgeFade: 0.1,
    /** Snow: how fast a flake falls and follows the air, its slow flutter (a fifth of a leaf's) and its size, metres. */
    snowFall: 1.2,
    snowTau: 1.5,
    snowFlutter: 0.6,
    snowSize: 0.01,
    /** How opaque a flake is. */
    snowAlpha: 0.8,
  },
  /**
   * Small fixes 1, item 1 (`src/world/seeThrough.ts`): the weather's rain, snow and sandstorms and the client's smoke and dust
   * lit by the scene's light, so a night's rain is dim rather than white. Both dials start at today's picture: the owner's to
   * move by eye.
   *   - `lit` 0: off, today's (every particle as it was, the kick-up's light as it was); 1 takes the see-through light;
   *   - `floor` 0: the share of the noon look a particle keeps however dark the light (his call: rain that stays a little
   *     visible at night for play), as the eye shows it.
   */
  seeThrough: {
    lit: 0,
    floor: 0,
  },
  /**
   * Water and lava (the fifth wave, the design's §2.9): the liquid tile of the atlas, the same solver over the cells
   * whose medium is water or lava, land its obstacle. Every number a dial; tagged by where it came from.
   */
  liquid: {
    /**
     * Water: how fast it is pulled toward its share of the wind, a second, that share, and how fast its own motion dies,
     * a second [demo `water.html:1216`, the lake's row]; how much of the air's swirl it keeps [demo: the lake's swirl share
     * of 1]. The pull's target is one function (`LIQUID_TARGET_GLSL`, `airLiquid.ts`), which the seventh wave's one wind
     * will set by the air's own branch.
     */
    waterRelax: 0.25,
    waterWind: 0.12,
    waterDiss: 0.12,
    waterSwirl: 1,
    /** Lava: pulled hard toward stillness (or its ribbon's own flow), its motion dying fast, no wind and no swirl [demo `water.html:1217`]. */
    lavaRelax: 1.4,
    lavaDiss: 1.7,
    lavaWind: 0,
    lavaSwirl: 0,
    /**
     * How hard a push of the air pushes the liquid under it, a share of what the air takes [demo: the water demo's engine
     * shoved its current as the land demo's shoved the air].
     */
    push: 1,
    /**
     * A ribbon's own flow (Mustafar's lava falls, the terrain's `velocity` read as metres a second along its run): the
     * share of it the liquid is pulled toward [ours: 1, the file's own speed as it stands].
     */
    ribbonFlow: 1,
    /** How fast the water's own surface detail drifts with the current, a share of the current's own speed [ours: 1, its own speed]. */
    detailFlow: 1,
    /** The lava crust's flow cycle, seconds: two phases half a cycle apart, so a restart is never seen [ours: lava moves slowly, and a crust stretched over a longer cycle reads as torn]. */
    crustCycle: 3,
    /**
     * A jet or a blast over water presses the ripples (`pokeWaterSim`): field units a second at an impact of 1 m/s, and the
     * radius, metres, over the jet's own [ours: a hovering ship rings the water under it as a wading body does].
     */
    jetPoke: 0.006,
    jetPokeRadius: 1.2,
    /** A blast over water: field units at a thermal detonator's radius, scaled by radius over it [ours]. */
    blastPoke: 0.8,
    /** A drop of spray landing back on the water rings it: field units at its middle, and its radius in the drop's sizes [ours]. */
    ringDepth: 0.08,
    ringSize: 6,
  },
  /**
   * Other players' rides (the sixth wave, the design's §2.12 and decision 23): no engine heat crosses the wire, so a ride
   * drawn here stirs the air by a thrust of ours by its kind, times how hard it is reckoned to run off its speed alone, from
   * the rear of its box along its tail; a ship or a flyer holding itself up blows down as a hull of ours does. Every number
   * [ours] and a dial.
   */
  peers: {
    /** A peer's ride's exit by kind at full run, m/s [ours: a hull of ours of the same kind's own, `engine.exit*`, so a friend's speeder stirs as yours does]. */
    speeder: 28,
    pod: 45,
    flyer: 35,
    ship: 60,
    /** How hard a ride is reckoned to run: `idle` at rest [code: the glows' own floor for a running drive, `engineHeatOf`'s 0.3], all of it from `fullAt` m/s [ours: about a speeder's cruise]. */
    idle: 0.3,
    fullAt: 20,
    /** Under this speed a ride is taken for parked and its engines for off, m/s [code: the speeder's own `running` test, `speeder.ts`]. */
    runFrom: 1,
    /** How far back along the box's half length the nozzle stands: 1 the rear face [ours: the middle of the tail, 0.8]. */
    rear: 0.8,
    /**
     * A ship or a flyer whose underside stands more than this over the floor its kind flies from holds itself up and blows
     * down, metres [code: a hull of ours's own margin, `aboveFloor`'s `fly.floor + 0.05`, so a friend's ship resting on its
     * springs (1.5 m up, its floor) blows nothing, as yours does not, and one hovering higher blows as yours does].
     */
    hover: 0.05,
    /** How far round the camera rides are asked for, metres [ours: the window's corners and a jet's reach past them]. */
    reach: 200,
  },
  /**
   * The grass leaning in the moving air at its foot (the sixth wave, the design's §14): `clamp(|v| / full, 0, most)`
   * [demo `land.html:1230`'s wheat], the top sinking by `sink` of that at its tip [demo `land.html:1240`], laid on the
   * trees' own sway, never in place of it. Every number a dial; the share of it drawn is the page's `volArtGrass`.
   */
  grass: {
    full: 13,
    most: 0.85,
    sink: 0.45,
  },
  /**
   * The clouds (the seventh wave's second half, the design's §2.18): one cloud system fed by the sky's own mix per deck,
   * drifted at the world's wind aloft and smeared by the unified wind's own gust function at a cloud's scale, lit by the
   * dome's own sky. Every number a dial with its reason, the technical ones said so; nothing here builds a program (every
   * number a uniform). The march's own numbers start at the September march's [code, `cloudMath.ts`'s `CLOUD_MARCH`: a
   * start the owner has seen], and the calibration is worked out again in a worker when one of them moves.
   */
  clouds: {
    /** The slab, metres over sea level [code: the sheets' own altitudes, `sky.ts`'s 1,500 and 2,300 m]. */
    bottom: 1500,
    top: 2300,
    /** How far along a ray the high slab is marched, metres [code: the September's 26 km]: past it the haze has the sky. */
    reach: 26000,
    /** Metres a period of the base volume and of the detail volume [code: the September's]. */
    baseScale: 4200,
    detailScale: 260,
    /** How hard the detail and the base's own erosion eat a cloud's edge [code: the September's]. */
    detailBite: 0.32,
    erodeBite: 0.35,
    /** How thick a metre of cloud is, and toward the sun [code: the September's]. */
    density: 0.055,
    lightDensity: 0.9,
    /** The powder term that keeps a lit edge from a flat card [code: the September's]. */
    powder: 0.42,
    /** Scattering: forward, backward and their mix [code: the September's two lobes]. */
    gForward: 0.72,
    gBackward: -0.24,
    gMix: 0.42,
    /** How far the deck fades at its floor and ceiling, a share of its depth [code: the September's]. */
    feather: 0.22,
    /** Octaves of multiple scattering, each taking `msA` of the light, `msB` of the phase's g and `msC` of the extinction [ours: the usual start, so a cloud's body is not grey]. */
    msA: 0.5,
    msB: 0.5,
    msC: 0.5,
    octaves: 3,
    /** The ambient from the dome's own sky (1) or the ramp's row the September read (0) [ours]. */
    skyAmbient: 1,
    /** How much of the ambient a deck's top and base take [code: the September's]. */
    ambientTop: 0.55,
    ambientBottom: 0.22,
    /** How much of a picture's own brightness and colour a cloud takes (the albedo: `mix(1, brightness / albedoRef, artBright)` times the colour by `artTint`) [ours: half, so Mustafar's dark pictures stay darker and nothing goes brown]. */
    artBright: 0.5,
    artTint: 0.5,
    /** A fair cloud's picture brightness, kept at an albedo of one [ours: the fair-weather pictures read 0.68 to 0.74]. */
    albedoRef: 0.75,
    /** The share of the scene's fog the decks are hazed by [ours: the sheets were never fogged, the September took it whole]. */
    haze: 0.35,
    /** A picture's alpha to a share of sky [ours: the client's sheets are faint; 1 gives the September's mean]. */
    gain: 1.5,
    /** How much of the sky a layer covers, and how thin it is per share of its picture [ours: a veil covers nearly the whole sky and stays translucent]. */
    extent: 0.9,
    thin: 0.15,
    /** The picture's coefficient of variation read as heaps (at `kindTo` or over) or a layer (at `kindFrom` or under) [ours: the veils measure 0.16 to 0.31, the heaps 0.94 to 4.6]. */
    kindFrom: 0.25,
    kindTo: 1.0,
    /** A layer thins the profile to the slab's middle share and lowers the erosion's bite by this share [ours]. */
    layerDepth: 0.5,
    layerErode: 0.6,
    /** The wet overcast's layer where a row hangs a storm and no sheet: its cover and its thickness [ours]. */
    overcastCover: 1,
    overcastThick: 0.6,
    /** The wet overcast's and the low deck's picture brightness, which no picture gives them [ours: a rain row's own pictures read 0.30 (the storm) to 0.54 (Dathomir's veil)]. */
    overcastBright: 0.45,
    /** The decks' gusts, a lattice this many times the world's gust size: patches of 600 m to 1.6 km [ours]. */
    gustScale: 20,
    /** The smear's two phases restart half of this apart, seconds [ours: a cloud's features change over a minute or two]. */
    smearPeriod: 90,
    /** How much of the gusts' displacement the pictures take, and its most, metres [ours: a third of a deck gust's patch at its middle size, so a picture shears and is never scrambled]. */
    smearShare: 1,
    smearMost: 400,
    /** The detail volume's displacement's most, metres [ours: a quarter of the detail's 260 m period, so an edge streams and never slides past its own detail]. */
    detailSmearMost: 65,
    /** Streets: a deck's pictures drawn `1 + stretch · |wind|` times longer along its wind, at most `stretchMost`, frozen a smear phase [ours]. */
    stretch: 0.03,
    stretchMost: 2.5,
    /** The history's share of this frame [ours: clouds change slowly]. */
    history: 0.08,
    /** The clear round the lens, metres: none nearer than `nearFrom`, full from `nearTo` [ours: a deck flown through shows cloud passing, never a grey card]. */
    nearFrom: 15,
    nearTo: 80,
    /** A dust storm past this stands the decks down [code: the September's, `cloudLook.ts`]. */
    standDownDust: 0.5,
    /** Both decks under this coverage and no low deck: nothing to draw, nothing spent [code: the September's]. */
    minCoverage: 0.02,
    /** The march's empty steps grow by this, to at most this many times [ours, technical]. */
    stepGrow: 1.6,
    stepMost: 4,
    /** The weather pass's square round the camera, metres [ours, technical: its texel the square over `volCloudsWeather`]. */
    weatherSquare: 52000,
  },
  /**
   * The low deck (the design's §2.18): a layer of its own near the ground in rain and the sunless overcast, flown
   * through and holed by every hull. Every number a dial with its reason.
   */
  lowDeck: {
    /** Its share of the wet overcast, and of the bottom picture's own cut on any other day [ours: Q22, none on a fair day]. */
    cover: 1,
    fair: 0,
    /** Its floor over the regional ground and its depth, metres [ours: a flyer at its 260 m ceiling skims the base and every ship that climbs crosses it]. */
    floor: 200,
    depth: 180,
    /** Its volumes' scale, a share of the high deck's [ours: 1,260 m and 78 m periods]. */
    scale: 0.3,
    /** How far it is marched, metres, faded over the last share [ours: the sky deck carries the rest]. */
    reach: 6000,
    reachFade: 0.33,
    /** Seconds its ground is eased over [ours: a fast flight does not bob it]. */
    groundEase: 20,
    /** Its own gusts, this many times the world's gust size: patches of 180 to 480 m [ours]. */
    gustScale: 6,
    /** Its detail volume's displacement's most, metres [ours: a quarter of its detail's 78 m period, as the high slab's]. */
    smearMost: 20,
    /** Steps through it [ours, technical: a quality of its own; a hole's fine steps come on top]. */
    steps: 16,
    /** Its wind pass's square, metres [ours, technical: 256² over 8 km, 31 m texels]. */
    windSquare: 8000,
  },
  /** The holes a hull punches in the low deck and the high slab (the design's §2.18): every number a dial with its reason. */
  holes: {
    /** Seconds a hole takes to fill to a third, and how much of its four neighbours a tick blurs in [ours: a hole that lasts the length of a fly-past]. */
    fill: 45,
    blur: 0.05,
    /** A hole's radius: the hull's radius times `widen` and `wake` metres more [ours: a speeder's 10 m, a fighter's 15 to 20, a freighter's 30 to 60]. */
    widen: 1.5,
    wake: 6,
    /** The square's last metres over which the field fades out [ours]. */
    edge: 32,
    /** How raggedly a hole closes: `smoothstep(edgeLift · h − edgeSoft, edgeLift · h, n)` [ours, feel; `edgeSoft` held at 0.02 or more]. */
    edgeLift: 1.2,
    edgeSoft: 0.2,
    /** Seconds after a stamp its box asks for fine steps [ours: the fill's time to 1%]. */
    liveFor: 200,
    /** A stood shuttle's jet punches this radius, metres [ours: a shuttle is some 30 m across]. */
    jetRadius: 20,
    /** The fine steps through a live hole's box: at least `fineStep` metres, its own light every `fineLight` steps [ours, technical]. */
    fineStep: 5,
    fineLight: 4,
    /** [ours, technical, refused live]: the field's square (512² texels over it), the stamps a tick, the fine steps' most. */
    size: 1024,
    most: 32,
    fineMost: 32,
  },
};

export type AirTune = typeof AIR_TUNE;

/** What `tuneAir` answers with: the words for anything it refused, and whether a number the field's targets were made from moved. */
export interface TuneAnswer {
  notes: string[];
  rebuild: boolean;
}

/**
 * A tune key whose number is spent when the window (or the dent square) is placed, so a move of it starts every field
 * again at the next step (a jump: class T, never a program).
 */
const REBUILD_KEYS = new Set(['window.size', 'prints.square']);

/**
 * Move numbers of the table, as `{ group: { key: value } }`: a number that is not finite, a key the table has not got,
 * or a group that is not one, is refused in words and nothing else moves for it. The loop bounds compiled into the
 * programs (the splats a batch holds, the volume's most steps) are not offered: a move of one would build a program.
 */
export function tuneAir(o: Record<string, unknown>): TuneAnswer {
  const notes: string[] = [];
  let rebuild = false;
  const T = AIR_TUNE as unknown as Record<string, Record<string, number>>;
  for (const [g, v] of Object.entries(o)) {
    const group = T[g];
    if (!group || typeof group !== 'object' || v === null || typeof v !== 'object') {
      notes.push(`air: no group "${g}" in the tune`);
      continue;
    }
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      if (!(k in group)) {
        notes.push(`air: no number "${g}.${k}"`);
        continue;
      }
      if (typeof n !== 'number' || !Number.isFinite(n)) {
        notes.push(`air: ${g}.${k} must be a finite number`);
        continue;
      }
      if ((g === 'forces' && (k === 'splats' || k === 'dust' || k === 'dents' || k === 'smoke')) || (g === 'volume' && k === 'maxSteps')) {
        notes.push(`air: ${g}.${k} is a loop bound compiled into the programs and is not moved live`);
        continue;
      }
      if (g === 'obstacles' && k === 'instances') {
        notes.push('air: obstacles.instances sizes the obstacles\' buffers, made once with the field for the session, and is not moved live');
        continue;
      }
      if (g === 'forces' && k === 'fronts') {
        notes.push("air: forces.fronts sizes the Force's fronts' table, made once with the field, and is not moved live");
        continue;
      }
      // The clouds' (the seventh wave's): the hole field's square and its texels, the stamps a tick holds and the fine
      // steps' loop bound are made into the programs and the targets once.
      if (g === 'holes' && (k === 'size' || k === 'most' || k === 'fineMost')) {
        notes.push(`air: holes.${k} is a size made into the hole field's programs and targets once, and is not moved live`);
        continue;
      }
      group[k] = n;
      if (REBUILD_KEYS.has(`${g}.${k}`)) rebuild = true;
    }
  }
  return { notes, rebuild };
}
