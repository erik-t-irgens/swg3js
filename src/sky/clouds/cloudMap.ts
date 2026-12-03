// The cloud map's pure twin (pass 3, wave 1, the design's 2.1 as the owner's layers remade it): one function of the world,
// the shared clock and the world's day, the same in every browser, that `cloudMapGpu.ts` runs on compute into both rings
// and this file runs in JavaScript, so a read-back can be held to it and the twin can stand in for the card before it lands.
//
// What is here:
//   - the integer hash every seed is (PCG, Jarzynski and Olano's `pcg` of 2020, written from the paper's method), the same
//     bits in a browser's JavaScript and in WGSL's u32, since a float sine hash differs between Apple and NVIDIA;
//   - each layer's texel: its cover (heaps for its cellular types, continuous noise for the rest, blended by its types'
//     weights where its mix noise lays them), its mix value, its wetness and its heaps' tops, and the regional term of a
//     place that forces its weather (a locations row's `weather`); since pass 3's W2b part B, the sky's layout: the level a
//     world-fixed weather field gives each place, a cascade of scales that lays the cover unevenly with its mean held, the heaps
//     a ranked peak field cut at the local cover, each heap's own base (the first slice's b since part C), and a second slice
//     of the rain rate, each heap's core and tower, and the level;
//   - the rings' plan: each layer's two squares centred on the camera and snapped to their own texels in the layer's
//     drifting frame, and each lattice's place split into a wrapped integer and a fraction worked in doubles, so the card
//     never holds a place measured from far away in a 32-bit number;
//   - the closed forms the design asks for: the schedule's level eased from its step (never `stepLevel`, whose history and
//     snap after a jump would leave a late joiner a level apart), and the drift integrated from the one wind aloft knot by
//     knot (`wind.ts`'s aloft rule over `windAt`'s heading walk), from one fixed moment, so every browser has the same.
//
// Pure: no three, no DOM. The frame's path (`CloudSchedule.at`, `CloudDrift.at`, `planRings`) allocates nothing: every
// answer is written into a field or a kept array (CLAUDE.md: a number handed back from a call the compiler leaves out is a
// number made). The ring's whole evaluation (`evalRing`) is the tests' and the check's, and allocates its output only.
import {
  CLOUD_LAYER_MAX,
  CLOUD_LAYER_VEC4,
  CLOUD_MAP_RINGS,
  CLOUD_TYPES,
  CLOUD_TYPE_VEC4,
  CLOUD_DRIFT_WRAP,
  mixWeights,
} from './cloudLayers.ts';
import { ANCHOR_STEPS, BRIDGE_STEPS, LEVEL_RATE, MOVE_CHANCE, STEP_SECONDS } from '../../world/weatherSchedule.ts';
// Pass 3, W2b part B: the layout's four rank tables, shipped as constants (cloudLayout.test.ts builds them again).
import { SHIPPED_HEAP_KEY, SHIPPED_LUTS } from './cloudMapTables.ts';
// Pass 3, W2b part D: the ground under the clouds (the brief's item 5).
import { CLOUD_GROUND, GROUND_FADE, GROUND_N } from './cloudGround.ts';
// The shape proof's preparation: the third slice's rule, the same functions the card's graph calls over nodes.
import { PROFILE_SCALE_ENC, PROFILE_SPREAD_SALT, mapGradeOf, mapScaleOf, type ProfileMapIn, type ProfileMapLook } from './cloudProfile.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
// The one model: the cut's rank among the heaps (the heap's and the sheet's ranked together).
import { RECIPE_TUNE, rankBlendOf } from './cloudRecipe.ts';
// Step 2's part A: the clouds' one scale, folded into the map's metre dials and its weather field's lattice.
import { CLOUD_SCALE } from './cloudScale.ts';
// Step 3's part 3: a storm core's least allowance, the larger of which and the cut's cover the map writes (`stormLeastKept`).
import { LEAST_OUT, READ_IN, stormLeastKept } from './cloudStormSlice.ts';

// ------------------------------------------------------------------------------------------------ the dials

/**
 * The map's dials (the design's `CLOUD_MAP_TUNE`), each with its start and reason. Live: written into the map's uniform at
 * every frame (`packMapTune`), so a slider moves the next frame's map. Feel is the owner's.
 *
 * Pass 3, W2b part B (the sky's layout, the brief's items 2 and 4; `A:\swg3js\port\pass3-design\layout-trials\verdict.md`):
 * wave 1's one jittered cell a square, its presence, radius, size, top, dome, growth and decay, and the look wave's clusters
 * are gone (`cellJitter`, `cellPresence`, `cellRadiusMin`, `cellRadiusMax`, `cellSizeJitter`, `cellTopMin`, `cellDome`,
 * `cellGrow`, `cellDecay`, `clusters`): a cellular layer's cloud is now wherever a heap field passes a cut set per place by a
 * cascade of scales (the region, the field, the living group), each step holding the mean, so a layer at 0.35 is 35% cloud
 * laid unevenly, in groups and fields with wide clear stretches between, sizes falling off as a power law, and full cover
 * whole. A heap grows and fades as its living height crosses the cut (`cellLife`). Scales are in the layer's cells (cumulus
 * 1,600 m) unless named in metres.
 */
export const CLOUD_MAP_TUNE = {
  /** A heap's life, seconds (0 lives for ever): half an hour, a real cumulus's, so heaps grow and fade while they drift. */
  cellLife: 1800,
  // ---- the cascade: where a layer's cover goes (item 2)
  /**
   * The region's lattice, cells (two octaves, the second at half): 45, 72 km for a cumulus, so whole clear regions and wide
   * fields of 30 to 100 km come and go (a lake's, a lee's, a front's back). Wider made a 400 km view's cover wander too far
   * from the layer's (the trials' C, ±25% on 448 km).
   */
  regionCells: 45,
  /**
   * The share of regions left wholly clear on a fair day: 0.3, the real frames' 19 to 33% of 25 km squares nearly clear (the
   * reference library). It gives way as the cover passes 0.5 − this / 2, so a broken sky has no clear region.
   */
  regionClear: 0.3,
  /** How hard the region splits the cover (0 even, 1 full): 1. `gapFade` takes it down in the wet. */
  regionK: 1,
  /** The field's lattice, cells: 8 (12.8 km), fields and clear stretches of 10 to 30 km at their own densities. */
  fieldCells: 8,
  /** How hard the field moves the cover up or down (a share of the room to the nearer end): 1, full. */
  fieldK: 1,
  /** The group's lattice, cells: 3.5 (5.6 km), groups of heaps a few km across. */
  groupCells: 3.5,
  /** How hard the group gathers the cover: 1 (the layout judge's; 0.85 left the field too even at 2 km). */
  groupK: 1,
  /** A group's life, seconds (0 for ever): two hours, so groups outlive their heaps and a field reshapes slowly as it drifts. */
  groupLife: 7200,
  /** At full wetness, the share of the region's and the field's contrast taken away: 0.85, so a rain deck closes and showers keep the group's gaps. */
  gapFade: 0.85,
  /**
   * Pass 3, W2b fix 2 (the realism checker's defect 2): how much of that fade a deck takes where it is heaps (its types there
   * cumulus, towering cumulus and cumulonimbus, which rain as showers; each type's shower share, `showeryOf` its cells): 0, none,
   * so a showery day keeps its clear regions and fields between the cells and the sun comes out between showers (his words:
   * "storm clouds that dump rain on you randomly then it becomes sunny again"), while a sheet (nimbostratus, stratus,
   * stratocumulus, a veil) closes as before, by its share of the deck at the place. 1 is part B's, every deck faded alike by the
   * level's wetness (Yavin 4 at level 2.5 laid its low deck whole: 93% of the "sun between" still was grey cloud).
   */
  gapShowers: 0,
  // ---- the heaps (items 2 and 3)
  /** The candidate heaps' lattice, cells: 1.2 (1.9 km apart; the judge's, from the trial's 1.4), heaps 1 to 10 km across and a size slope of 2.9. */
  heapCells: 1.2,
  /** How far a candidate may sit from its square's middle, a share of the square: 0.9, anywhere but its edge. Rebuilds the heap table. */
  peakJitter: 0.9,
  /** How fast a heap's cone falls per square lattice unit: 1.5, a lone heap up to 0.8 of a square across. Rebuilds the heap table. */
  peakFall: 1.5,
  /** The rough octave's share: 0.3, ragged rims (the size law barely moves with it). Rebuilds the heap table. */
  heapRough: 0.3,
  /**
   * The heaps' cut's soft band, half its width in rank: 0.03, a rim a few hundred metres soft; held under the local cover and
   * its room to one, so the mean stays exact (the verdict's `edge`, named apart from the layer's own edge).
   */
  heapEdge: 0.03,
  /**
   * Bases, metres either way about the layer's, and the group's share of that (the rest the region's): 300 m, 0.3. The
   * condensation level moves about 125 m per degree of dew-point spread; neighbours sit within tens of metres (31 m RMS under
   * 3 km apart), air masses a couple of hundred apart (120 m at 30 to 100 km). Written to the first slice's b channel (since
   * part C: the slice is cover, mix, base, top), where the march reads it in the tap it already takes; the march's bands reach
   * this much (and the ground's share, `baseTerrain`) under each layer's base (`BAND_UNDER`).
   */
  baseSpread: 300,
  baseGroup: 0.3,
  /** An ordinary heap's top, a share of its column: 0.4; and the least share of that at a heap's rim, 0.45: heaps 18 to 40% of the layer, domed by their core. */
  restShare: 0.4,
  topLow: 0.45,
  /** How much taller a tower stands: 1.5, 2.5 times an ordinary heap (the real 95th over median top, 2 to 3). */
  towerGain: 1.5,
  /** The share of the cloud under a tower's spot: 0.08, few towers among many heaps. */
  towerShare: 0.08,
  /** How much the towers' spots follow dense groups: 0.5, more of them where the heaps crowd. */
  towerCluster: 0.5,
  /** The towers' spot noise's lattice, cells: 2 (3.2 km), one or two heaps a spot. */
  towerCells: 2,
  /**
   * Pass 3, W2b fixer (part C's checker, item 4): how much a storm type's weight here widens the towers' spots: 0.5, so where the
   * mix lays towering cumulus or cumulonimbus whole about half its cloud stands under a tower's spot (its heaps rise as towers
   * among the smaller heaps that feed them), while a fair cumulus deck keeps `towerShare`. 0 is part B's, the towers by the spot
   * noise alone, whatever the type: a cumulonimbus deck then stood as low lenses (V7's five towers drew as one flat lens).
   */
  towerStorm: 0.5,
  /**
   * Pass 3, W2b part D (part B's checker, item 6): a top for each heap of a merged mass. Where neighbouring heaps join into one
   * mass their tops were one low dome over the whole mass (the core's square root), a flat lens from below; now the top dips
   * toward the seam between two heaps (where the highest and the next highest cone of the peak field meet), so the mass reads as
   * its heaps' domes side by side with creases between, as a real field of merged cumulus does (his 1192). `heapCrease` the share
   * of a heap's top lost at the seam: 0.5, a crease half the heap's height deep; 0 is part B's one dome a mass.
   */
  heapCrease: 0.5,
  /**
   * The crease's width, in the peak field's own height (a cone falls `peakFall` a square lattice unit): 0.15, a shoulder of about
   * a third of a heap's spacing (some 600 m at cumulus), so each heap keeps a round dome and only the joins dip. A lone heap,
   * with no neighbour's cone near its own, keeps its whole top.
   */
  creaseWidth: 0.15,
  // ---- the weather across the sky (item 4): world-fixed, one field for every layer
  /**
   * The weather field's lattice, metres (two octaves, the second at half): 80 km, fair to showery across one view (towers 40
   * km off while the sky overhead is fair, the web `ref4.jpg`). In metres, not cells, so every layer of the sky reads one
   * field (the verdict's 50 cumulus cells).
   */
  weatherScale: 80000,
  /** The field's reach, levels either way about the schedule's: 1.2. 0 is one level everywhere, as before. */
  weatherAmp: 1.2,
  /** How much a wet day narrows it (at full wetness, this share of its reach taken away; and it only adds weather there): 0.7. */
  wetNarrow: 0.7,
  /** How much the field's rise widens the towers' spots, a share a level: 0.35, so a showery place holds more towers. */
  weatherTower: 0.35,
  /**
   * Pass 3, W2b part D (part B's checker, item 2): how much a deck's cover is held to its cover at the schedule's level on
   * average while the weather field moves the level by place: 1, the brief's rule ("a layer at 0.35 is about 35% cloud, laid
   * unevenly"). The field's level averages the schedule's, but a deck's cover line bends between whole levels, so its cover
   * averaged over the field drifted (Taanab's low deck +0.053 at level 2, 41 decks and levels over 0.02); a shift worked in
   * closed form each frame takes the drift off every place. It fades out as the level's wetness rises, since on a wet day the
   * field only adds weather by design. 0 is part B's: the cover line averaged over the field.
   */
  holdMean: 1,
  /**
   * The cover at either end of a deck over which the hold eases in: 0.1, held whole from a tenth of cover to nine tenths. Near an
   * end the field's rise (or fall) elsewhere is most of the deck's cloud, so holding its mean exactly would take that cloud off
   * the places at the schedule's level: a deck at 0.05 on a fair day (its cover rising with the level), held whole, lays 0.049 on
   * average but nothing where the field leaves the level, all of it where the field raises it; at this start it keeps 0.013 there
   * and lays 0.079 on average, half held, drifting up with the field as part B's did. A deck at exactly nought or one is never
   * shifted at any setting (the ease is nought there), so this is not what keeps part B's slot rule. Pass 3, W2b fixer: the reason
   * measured (part D's checker, item 4; `cloudLayout.test.ts` section 15). His to judge.
   */
  holdEnds: 0.1,
  /** The continuous noise's largest feature, in cells: two and a half, so a sheet's holes and thickenings are several km. */
  sheetScale: 2.5,
  /**
   * How hard the mix's noise is stretched toward even (1 as it comes): about 2.4 gives each type its share of the ground. Pass 3,
   * W2b part D: the sheet's own stretch (`sheetContrast`, 2.2) is gone: the sheet is ranked through a table as the heaps are
   * (part B's checker, item 1: its clamped ends, 4% of places exactly 0 and 4% exactly 1, passed a cut shrunk to nothing).
   */
  mixContrast: 2.4,
  /** The edge band where cover meets clear sky, in the noise's units, at a layer's edge 0 and its widening at 1. */
  edgeMin: 0.03,
  edgeSpan: 0.22,
  /**
   * The level at which the wet types begin to rain and the level at which they rain their most (the schedule's 0 to 4). Pass
   * 3, W2b part C: read at the level the weather field gives each place, so a showery place under the field's rise rains while
   * the schedule's level is fair elsewhere.
   */
  wetFrom: 1.5,
  wetFull: 3.5,
  // ---- where rain falls (item 4b, part C): the map's rate (its second slice's r) and the camera's read of it (`cloudRain.ts`)
  /**
   * A shower falls from its heap's core, not its whole floor: the share of the way from a heap's rim to its field's top under
   * which nothing falls, 0.35, so the outer third of a showery heap's radius is dry and the shaft stands under its middle, as a
   * real cell's rain does under its updraught (about a third to a half of the base's width).
   */
  rainCore: 0.35,
  /** How much harder a whole tower rains than an ordinary heap's core: 1, twice (rain grows with the updraught's depth). */
  rainTower: 1,
  /**
   * The depth of cloud over which a column rains its whole rate, metres: 1,500, so a 500 m stratus drizzles a third of its
   * rate and a 3 km nimbostratus or a towering heap rains it whole (warm rain wants a kilometre or more of cloud; drizzle falls
   * from thinner decks).
   */
  rainDepth: 1500,
  /**
   * How much the falling strength follows the cloud over the camera (his to judge): 1 rains today's strength only under a
   * raining cloud, scaled by its rate, and none between cells; 0 is today's, rain by the level alone everywhere.
   */
  rainFollowsCloud: 1,
  /**
   * The rate at the camera at which today's falling strength falls whole: 0.5, so a full nimbostratus deck, a shower's core and
   * a tower rain it whole, and a stratus's drizzle (its type's wet 0.15) falls at a third or less of it.
   */
  rainFull: 0.5,
  /**
   * Seconds the rain takes to ease to what the cloud now over the camera rains: 20, a heap's soft rim (a few hundred metres)
   * passing at the wind aloft's 10 to 20 m/s, so a shower arrives and leaves instead of switching.
   */
  rainFade: 20,
  /** Seconds of the shared clock between reads of the twin at the camera and its ring: 0.25, a few times a second. */
  rainEvery: 0.25,
  /** The ring round the camera read for rain coming, metres: 4,000, a few minutes of drift away at the wind aloft. */
  rainRing: 4000,
  /**
   * Pass 3, W2b fixer (part C's checker, item 1): how much the world's own weather rows say which levels are wet for the rain: 1,
   * so the level's wetness the rate takes is the larger of the ramp (`wetFrom` to `wetFull`) and the rows' (whole at every level
   * whose rows rain or snow in the area now, eased between whole levels, `RAIN_ROWS`), and a world whose rows rain from the first
   * level (Talus, Dantooine, Dathomir) has its clouds rain there too. 0 is part C's ramp alone, which called levels 1 and 2 dry
   * and so took those worlds' rain away under every cloud (Talus at level 1: none at 5 of 7 places 20 km apart).
   */
  wetFromRows: 1,
  /**
   * Pass 3, W2b fixer (part C's checker, item 2): how much a raining deck's sheet rain falls through the heaps the mix lays inside
   * it: 1, so a place's types rain at least the deck's sheet types' wetness by their shares at the place's own level (the share of
   * nimbostratus, stratus and stratocumulus in the deck there, each its `wet`), as a real rain deck's rain falls through the
   * convection embedded in it; a showery deck of heap types alone keeps its dry gaps between cores. 0 is part C's: the fair
   * cumulus patches of a closed rain deck left a tenth to a fifth of it dry at level 4 (Kashyyyk 85% of land raining).
   */
  rainEmbed: 1,
  /** A place's region: its edge's width (m), the cover its rain or snow lays at its heart, the wetness least there, how much clear a dust storm makes of the low layers, and the height (m over the ground) under which a layer is low. */
  regionEdge: 2000,
  regionCover: 0.85,
  regionWet: 0.6,
  regionDustClear: 0.8,
  regionDustBelow: 3000,
  // ---- the look wave, round 1: the turrets (kept, on the heaps' lattice since W2b)
  /**
   * How much the turrets on a heap's top differ, a share of its top: 0.3, each turret (a value noise of four to a square of the
   * heaps' lattice) at its own height, the cauliflower's; 0 none.
   */
  cellTurrets: 0.3,
  // ---- the ground (pass 3, W2b part D, the brief's item 5; `cloudGround.ts`): every term off where no ground was made.
  //      The ground's say follows the clouds' one scale (the owner's word of 2 December, after step 2's part A): every length and
  //      height in it is cloud metres, the scale times its own (`slopeReach`, `leeReach`, `hScale`, `groundSmooth`), folded where
  //      the CPU already hands them over (`planRings`' upwind reads, `packMapTune`'s t12, the twin's `evalTexel`, the run's
  //      smoothing). The terrain is the world's and is read at the world place; the shares stay as they are; a base's rise
  //      (`baseTerrain`) is a share of the terrain's own rise, which over a terrain the same shape at another scale is already the
  //      scale times its own, so the scale is not taken into it again.
  /**
   * More cloud over high ground: the share of the room to full cover (or to none, below the reference) a place takes at
   * `hScale` over the world's ground: 0.35, so a range a kilometre up lays about a third more of what the layer can still lay
   * (the verdict's start; on the test ridge a fair day's 0.32 upwind rose to 0.65 on the windward slope with the slope's term).
   */
  orogHigh: 0.35,
  /** More on the slopes facing the wind aloft (the layer's own wind), less on those turned from it: 0.6 of the room at `slopeRef`. Forced ascent lifts the air to its condensation level. */
  orogWind: 0.6,
  /**
   * Clearer air in the lee: the share of a layer's cover taken away where the ground `leeReach` upwind stands `hScale` over the
   * place: 0.9, so the lee of a high range is almost clear (the föhn gap); his to soften.
   */
  orogLee: 0.9,
  /** How much the ground's lift widens the towers' spots (a share at a whole lift): 0.5, so the windward high ground holds more towers. */
  orogTower: 0.5,
  /** How far upwind the slope is read, cloud metres (the clouds' scale times it): 600, a few of the ground's texels, the scale on which a slope forces the air up. */
  slopeReach: 600,
  /** How far upwind the lee is read, cloud metres (the scale times it): 8,000, a lee of about 8 km behind a range (the wave's first trough downwind). */
  leeReach: 8000,
  /** The height that counts as high, cloud metres over the world's ground (the scale times it): 1,200, a range of about a kilometre. */
  hScale: 1200,
  /** The slope that counts as steep: 0.08, 8%, a rise of 48 m over the slope's reach. */
  slopeRef: 0.08,
  /**
   * The share of the ground's rise under a heap that its base follows: 0.3, so a heap over a ridge 600 m up stands 180 m higher
   * (the condensation level rises a little with the ground as the air over it is drier and warmer). Metres of the first slice's
   * base channel (b, since part C); the march's bands reach as far under the layer as the lowest ground takes a base.
   */
  baseTerrain: 0.3,
  /**
   * Pass 3, W2b fixer (part D's checker, item 1): the scale the ground's say on the cover is read at, metres, the spread of a
   * Gaussian laid over the grid when it is made (`cloudGround.ts`' `smoothGround`): 1,500, about a heap's spacing (1.9 km at
   * cumulus), so the high ground, the windward slopes and the lee move the cover over whole heaps and fields. Read off the bare
   * 256 m grid the slope followed every small hill and the heaps' cut broke into specks (Dathomir 2.1 → 35 pieces a 100 km²).
   * The bases still ride the bare grid. 0 reads the bare grid. Cloud metres: the grid is smoothed at the clouds' scale times it
   * (a heap's spacing at that scale), made again by the run when the scale moves.
   */
  groundSmooth: 1500,
  /**
   * Pass 3, W2b fixer (part D's checker, item 3): where the ground's rise takes its room: 1, the cover here, as its fall does, so
   * the ground moves a deck's cloud about rather than adding to it (the brief's rule: a deck's cover is still its cover on
   * average); 0, the deck's own cover before the region's split, so high ground grows heaps even in a region the cascade cleared
   * (the verdict's form), which on a hilly world lays more cloud than the deck has (Dathomir's 0.35 deck at level 1, 0.123 →
   * 0.257 over its grid). His to choose.
   */
  orogRoom: 1,
  // ---- the shape proof's preparation: the third slice, read by the density (`cloudProfile.ts`' `mapGradeOf` and
  //      `mapScaleOf`)
  /**
   * How far into a cloud its graded cover reaches whole, a share of the room its cut leaves to the nearer end (the heap's own
   * rank over the cut where the cover is low, the gaps' where it is high): 1, so a lone heap is graded from its rim to its own
   * peak (the peak field's cone, a dome under the profile), a broken deck's merged heaps plateau inside with dips at their seams,
   * and a whole deck is whole. Under one, a solid body inside a thinner graded shell (the 2023 profile's cross-section, C-075);
   * over one, a softer and thinner body throughout.
   */
  gradeReach: 1,
  /** The grade's power: 1, as the cut's rank gives it (the peak field already rises fastest at a heap's rim). Under one, a fuller body. */
  gradePower: 1,
  /**
   * The density of a heap whose apex just passes its cut (a young heap, a dying one, a fractus), a share of a full heap's: 0.4, so
   * small heaps are see-through (his ask: "I should be able to see through thin parts of a cloud").
   */
  smallScale: 0.4,
  /** How soon a heap's density grows to whole with its size (its apex's rank over the cut, to this power): 0.5, most heaps near whole, the smallest thin. */
  sizePower: 0.5,
  /**
   * The column, metres, at which a heap's density is one (its factor the root of its column over this): 600, an ordinary
   * cumulus heap's (18 to 40% of a 1.5 km layer), since a cloud's water grows with its height over its base.
   */
  tallRef: 600,
  /** The least and the most of that factor: 0.6 (a flat young heap of 200 m) and 2 (a tower of 2.4 km and up: storms are dense). */
  tallLeast: 0.6,
  tallMost: 2,
  /** Each heap's own seeded spread, a share either way: 0.25, so neighbours of one size differ as real heaps do. */
  cloudSpread: 0.25,
  /** A sheet's slow spread over the living group's patches (5.6 km at cumulus cells), a share either way: 0.15, a deck thicker and thinner in patches. */
  sheetSpread: 0.15,
  /** How much denser a cloud is where it rains, a share at a full rate: 0.5, its rain core's water loading. */
  rainDensity: 0.5,
};
export type CloudMapTune = typeof CLOUD_MAP_TUNE;

/** The tune's ranges (the debug menu's sliders and `__debug.clouds({ tune })`'s clamps). */
export const CLOUD_MAP_TUNE_RANGE: Record<keyof CloudMapTune, [number, number]> = {
  cellLife: [0, 14400],
  regionCells: [5, 200],
  regionClear: [0, 0.9],
  regionK: [0, 1],
  fieldCells: [1, 60],
  fieldK: [0, 1],
  groupCells: [1, 20],
  groupK: [0, 1],
  groupLife: [0, 43200],
  gapFade: [0, 1],
  gapShowers: [0, 1],
  heapCells: [0.3, 6],
  // Jitter to the whole square and a cone as flat as half a level a unit: the floor's proof holds over all of it (`peakFloor`).
  peakJitter: [0, 1],
  peakFall: [0.5, 4],
  heapRough: [0, 1],
  heapEdge: [0.001, 0.2],
  baseSpread: [0, 2000],
  baseGroup: [0, 1],
  restShare: [0.05, 1],
  topLow: [0, 1],
  towerGain: [0, 4],
  towerShare: [0, 0.5],
  towerCluster: [0, 1],
  towerCells: [0.5, 10],
  towerStorm: [0, 1],
  heapCrease: [0, 1],
  creaseWidth: [0.01, 1],
  weatherScale: [10000, 400000],
  weatherAmp: [0, 4],
  wetNarrow: [0, 1],
  weatherTower: [0, 2],
  holdMean: [0, 1],
  holdEnds: [0.001, 0.5],
  sheetScale: [0.5, 8],
  mixContrast: [1, 4],
  edgeMin: [0.005, 0.3],
  edgeSpan: [0, 0.5],
  wetFrom: [0, 4],
  wetFull: [0.5, 4],
  rainCore: [0, 0.95],
  rainTower: [0, 4],
  rainDepth: [100, 9000],
  rainFollowsCloud: [0, 1],
  rainFull: [0.05, 1],
  rainFade: [0, 300],
  rainEvery: [0.05, 5],
  rainRing: [500, 30000],
  wetFromRows: [0, 1],
  rainEmbed: [0, 1],
  regionEdge: [100, 10000],
  regionCover: [0, 1],
  regionWet: [0, 1],
  regionDustClear: [0, 1],
  regionDustBelow: [0, 20000],
  cellTurrets: [0, 0.9],
  orogHigh: [0, 1],
  orogWind: [0, 1],
  orogLee: [0, 1],
  orogTower: [0, 2],
  slopeReach: [100, 5000],
  leeReach: [1000, 40000],
  hScale: [100, 5000],
  slopeRef: [0.01, 0.5],
  baseTerrain: [0, 1],
  groundSmooth: [0, 6000],
  orogRoom: [0, 1],
  gradeReach: [0.05, 4],
  gradePower: [0.1, 4],
  smallScale: [0, 1],
  sizePower: [0.1, 4],
  tallRef: [100, 5000],
  tallLeast: [0.05, 1],
  tallMost: [1, 4],
  cloudSpread: [0, 0.9],
  sheetSpread: [0, 0.9],
  rainDensity: [0, 2],
};

/**
 * The look wave, round 1: the turrets' lattice against the heaps' (a power of two: the place stays exact, `fbm`'s way), and
 * the turrets' salt. Not dials: the noise's frame.
 */
export const TURRET_SHIFT = 2;
export const SALT_TURRETS = 7;

/** The sheet's octaves and the mix's: shader structure, not dials (a change would build another program). */
export const SHEET_OCTAVES = 4;
export const MIX_OCTAVES = 2;

/** The regions the map takes at once (a place forcing its weather): the nearest this many. */
export const CLOUD_REGION_MAX = 8;
/** A region's kind on the card. */
export const REGION_RAIN = 1;
export const REGION_DUST = 2;
export const REGION_SNOW = 3;

// ------------------------------------------------------------------------------------------------ the hash

/** PCG's output for one 32-bit input (the paper's `pcg_hash`): every seed of the map, the same bits in WGSL's u32. */
export function pcg(v: number): number {
  const state = (Math.imul(v | 0, 747796405) + 2891336453) >>> 0;
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) | 0, 277803737) >>> 0;
  return ((word >>> 22) ^ word) >>> 0;
}

/** A hash's 24 high bits as a number in [0, 1), exactly as the card makes it. */
export function unit(h: number): number {
  return (h >>> 8) / 16777216;
}

/** A lattice point's hash: its two 16-bit coordinates in one word, mixed with a salt. */
export function hash2(ix: number, iz: number, salt: number): number {
  const key = ((ix & 0xffff) | ((iz & 0xffff) << 16)) >>> 0;
  return pcg((key ^ salt) >>> 0);
}

/** A layer's salt for one use (0 cells, 1 to 4 the sheet's octaves, 5 to 6 the mix's): its seed's 24 bits and the use. */
export function saltOf(seed: number, which: number): number {
  return pcg(((seed & 0xffffff) * 16 + which) >>> 0);
}

// ------------------------------------------------------------------------------------------------ the noises

/** Value noise at a lattice cell (ix, iz) and a place in it (fx, fz), smoothstepped, 0 to 1. */
export function valueNoise(ix: number, iz: number, fx: number, fz: number, salt: number): number {
  const ix1 = (ix + 1) & 0xffff;
  const iz1 = (iz + 1) & 0xffff;
  const a = unit(hash2(ix, iz, salt));
  const b = unit(hash2(ix1, iz, salt));
  const c = unit(hash2(ix, iz1, salt));
  const d = unit(hash2(ix1, iz1, salt));
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sz;
}

/**
 * fBm of `octaves` value noises from a lattice place given as a wrapped integer `iw` and a running fraction `g` on each axis
 * (the place is iw + g lattice units): octave k reads at 2^k times the place, its integer part `(iw << k) + floor(2^k g)`
 * wrapped to 16 bits, so a place far from anywhere is exact. 0 to 1, normalised.
 */
export function fbm(iwx: number, gx: number, iwz: number, gz: number, octaves: number, seed: number, saltFirst: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let scale = 1;
  for (let k = 0; k < octaves; k++) {
    const ux = gx * scale;
    const uz = gz * scale;
    const fx = Math.floor(ux);
    const fz = Math.floor(uz);
    const ix = ((iwx << k) + fx) & 0xffff;
    const iz = ((iwz << k) + fz) & 0xffff;
    sum += amp * valueNoise(ix, iz, ux - fx, uz - fz, saltOf(seed, saltFirst + k));
    norm += amp;
    amp *= 0.5;
    scale *= 2;
  }
  return sum / norm;
}

/** A noise stretched toward even about its middle (`contrast`), clamped to 0 to 1. */
export function ranked(n: number, contrast: number): number {
  const v = (n - 0.5) * contrast + 0.5;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const smooth01 = (a: number, b: number, x: number): number => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------------------------------------ the layout (W2b part B)
//
// The chosen design of the layout trials (`A:\swg3js\port\pass3-design\layout-trials\chosen\cascadeCut.mjs`, judged in
// `verdict.md`), ported so the twin and the card read every lattice from the ring's plan as the rest of the map does: a
// cellular layer's cloud is wherever a heap field passes a cut, and the cut is set per place by a local cover that comes down
// a cascade of scales, each step keeping the mean exactly. Integer PCG hashing only; the float arithmetic is + − × ÷, floor,
// sqrt and smoothstep.

/**
 * Each lattice's rotation (Pythagorean pairs, exact as the card's constants are, so no two scales share an axis and no grid
 * lines up with another), and each noise's rotation and salt slot (the trials' `N`). Not dials: the noise's frame.
 */
export const LAYOUT_ROT: readonly (readonly [number, number])[] = [
  [0.8, 0.6], [0.28, 0.96], [0.6, -0.8], [0.96, -0.28], [5 / 13, 12 / 13], [8 / 17, -15 / 17],
  [20 / 29, 21 / 29], [-0.28, 0.96], [0.8, -0.6], [12 / 13, 5 / 13], [-8 / 17, 15 / 17], [21 / 29, -20 / 29],
];
export const LAYOUT_N = { region0: 0, region1: 1, field: 2, group: 3, peaks: 4, rough: 6, base: 9, tower: 10, weather0: 11, weather1: 7 } as const;
/** The layout's salts start here (`saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.x)`; the weather's from the world's seed at + 11 and + 12). */
export const LAYOUT_SALT0 = 20;

/**
 * The plan's ten lattices, in the order the plan keeps them (`RING_LAT0` on): each its noise's rotation, its spacing as a
 * share of its scale (the region's and the weather's second octaves at half, the rough octave at half the heaps', the bases'
 * at 1.3 of the group's), and whether it is the world's weather field (laid in the aloft drift's frame, its scale in metres)
 * or the layer's (in the layer's drifting frame, its scale in the layer's cells times the named dial).
 */
export const LAT = { region0: 0, region1: 1, field: 2, group: 3, peaks: 4, rough: 5, tower: 6, base: 7, weather0: 8, weather1: 9 } as const;
export const LAT_COUNT = 10;
const LAT_ROT = [LAYOUT_N.region0, LAYOUT_N.region1, LAYOUT_N.field, LAYOUT_N.group, LAYOUT_N.peaks, LAYOUT_N.rough, LAYOUT_N.tower, LAYOUT_N.base, LAYOUT_N.weather0, LAYOUT_N.weather1];

/** The salt every table is built with: the tables are a property of the noise's form, not of a layer, so one set serves all. */
export const TABLE_SALT = saltOf(424242, 3);

const sm = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Value noise at lattice place (u, v) given whole, 0 to 1: four hashes (the tables' form of `valueNoise`). */
function vnAt(u: number, v: number, salt: number): number {
  const fu = Math.floor(u);
  const fv = Math.floor(v);
  return valueNoise(fu & 0xffff, fv & 0xffff, u - fu, v - fv, salt);
}

/**
 * A living lattice value: each point has its own phase in its life, and its value turns from one epoch's draw to the next
 * along a quarter circle written rationally (wa² + wb² = 1, no trigonometry), so the field's spread is the same at every moment
 * and the cover holds while heaps grow and fade; at an epoch's end the value is the next epoch's draw exactly, so nothing
 * jumps. `LI`, `LF` the life clock (a wrapped whole number and a fraction of the shared seconds over the life). Three hashes.
 */
export function living(h: number, LI: number, LF: number, phase: number): number {
  const ph = LF + phase;
  const pf = Math.floor(ph);
  const e = (LI + pf) & 0xffff;
  const f = ph - pf;
  const a = unit(pcg((h + e) >>> 0));
  const b = unit(pcg((h + e + 1) >>> 0));
  const f2 = f * f;
  const d = 1 / (1 + f2);
  return 0.5 + (a - 0.5) * (1 - f2) * d + (b - 0.5) * 2 * f * d;
}

/** Living value noise at a lattice cell (ix, iz) and a place in it (fx, fz): twelve hashes. */
export function livingNoise(ix: number, iz: number, fx: number, fz: number, salt: number, LI: number, LF: number): number {
  const ix1 = (ix + 1) & 0xffff;
  const iz1 = (iz + 1) & 0xffff;
  let h = hash2(ix, iz, salt);
  const a = living(h, LI, LF, unit(h));
  h = hash2(ix1, iz, salt);
  const b = living(h, LI, LF, unit(h));
  h = hash2(ix, iz1, salt);
  const c = living(h, LI, LF, unit(h));
  h = hash2(ix1, iz1, salt);
  const d = living(h, LI, LF, unit(h));
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sz;
}

/**
 * The floor under which no cone outside the 3 × 3 search can stand: a living height is at most 0.5 + 0.5√2, and a point two
 * squares off lies at least 1 + (1 − jitter)/2 from any place in the middle square. Held at this floor the 3 × 3 search is
 * exact: the field is the highest of every cone there is, so it is continuous across every lattice line on every card.
 */
export function peakFloor(jitter: number, fall: number): number {
  const d = 1 + (1 - jitter) / 2;
  return 0.5 + 0.5 * Math.SQRT2 - fall * d * d;
}

/**
 * The peak field at lattice cell (ix, iz) and a place in it (fx, fz): the highest cone over the place among the 3 × 3 nearest
 * jittered points, each cone's height a living draw (its phase from the hash's high 16 bits), falling by `fall` per square
 * lattice unit, held at `floor` (`peakFloor`). 27 hashes.
 */
export function peaks(ix: number, iz: number, fx: number, fz: number, salt: number, LI: number, LF: number, jit: number, fall: number, floor: number): number {
  let best = floor;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hash2((ix + dx) & 0xffff, (iz + dz) & 0xffff, salt);
      const px = dx + 0.5 + ((h & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
      const pz = dz + 0.5 + (((h >>> 8) & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
      const hgt = living(h, LI, LF, (h >>> 16) * (1 / 65536));
      const ddx = fx - px;
      const ddz = fz - pz;
      const v = hgt - fall * (ddx * ddx + ddz * ddz);
      if (v > best) best = v;
    }
  }
  return best;
}

/**
 * Pass 3, W2b part D (part B's checker, item 6): the peak field's highest cone and the next highest, both held at `floor`, into
 * `out` (0, 1): where the two meet is the seam between two heaps of one mass (`heapCrease`). The next highest is exact too: any
 * cone outside the 3 × 3 stands under the floor everywhere in the middle square. The tests' (the map's texel works it in line).
 */
export function peaksPairInto(ix: number, iz: number, fx: number, fz: number, salt: number, LI: number, LF: number, jit: number, fall: number, floor: number, out: Float64Array): void {
  let best = floor;
  let next = floor;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hash2((ix + dx) & 0xffff, (iz + dz) & 0xffff, salt);
      const px = dx + 0.5 + ((h & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
      const pz = dz + 0.5 + (((h >>> 8) & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
      const hgt = living(h, LI, LF, (h >>> 16) * (1 / 65536));
      const ddx = fx - px;
      const ddz = fz - pz;
      const cone = hgt - fall * (ddx * ddx + ddz * ddz);
      next = Math.max(next, Math.min(best, cone));
      best = Math.max(best, cone);
    }
  }
  out[0] = best;
  out[1] = next;
}

/**
 * The region's step: a share `z` of the regions clear (their rank under z), the rest ramping linearly from none to the most
 * that keeps the mean (2c / (1 − z)); `z` gives way as the cover passes 0.5 − z/2, and above a half the ramp runs from 2c − 1
 * to 1. Blended with the even `c` by `k`. Mean exactly `c` for a uniform rank `u`; 1 at full cover.
 */
export function regionSplit(u: number, c: number, z: number, k: number): number {
  if (c >= 1) return 1;
  if (c <= 0) return 0;
  let r: number;
  if (c <= 0.5) {
    const ze = z < 1 - 2 * c ? z : 1 - 2 * c;
    const t = (u - ze) / (1 - ze);
    r = t > 0 ? ((2 * c) / (1 - ze)) * t : 0;
  } else r = 2 * c - 1 + (2 - 2 * c) * u;
  return (1 - k) * c + k * r;
}

/** The field's and the group's step: the cover moved up or down by a uniform rank `u`, `k` of the room to the nearer end. */
export function spread(u: number, c: number, k: number): number {
  const m = c < 1 - c ? c : 1 - c;
  return c + k * (2 * u - 1) * m;
}

// ---- the ranks: four cumulative tables

/** The tables' entries: 65 shares from `lo` to `hi`, read with one index and one lerp. */
export const LUT_N = 64;

/**
 * A cumulative table: the share of a noise's values at or under each of `LUT_N + 1` evenly spaced values from `lo` to `hi`,
 * built by sampling the noise itself along a fixed low-discrepancy walk, in doubles, with one sort: the same numbers in every
 * browser (no transcendental, IEEE arithmetic only). `count` samples.
 */
export function lutBuild(sample: (u: number, v: number) => number, count = 1 << 18): { lo: number; hi: number; cdf: Float64Array } {
  const v = new Float64Array(count);
  const a1 = 0.7548776662466927;
  const a2 = 0.5698402909980532;
  for (let i = 0; i < count; i++) v[i] = sample(((0.5 + a1 * i) % 1) * 4096, ((0.5 + a2 * i) % 1) * 4096);
  v.sort();
  const lo = v[0];
  const hi = v[count - 1];
  const cdf = new Float64Array(LUT_N + 1);
  let j = 0;
  for (let k = 0; k <= LUT_N; k++) {
    const g = lo + ((hi - lo) * k) / LUT_N;
    while (j < count && v[j] <= g) j++;
    cdf[k] = j / count;
  }
  cdf[0] = 0;
  cdf[LUT_N] = 1;
  return { lo, hi, cdf };
}

/**
 * The four tables, each `LUT_FLOATS` numbers (lo, hi, then the 65 shares): one static octave, one living octave, two octaves
 * (the region's and the weather's), the heap field (peaks and the rough octave, at the dials it was built at). Shipped as
 * constants (`cloudMapTables.ts`, which `cloudLayout.test.ts` builds again and holds to the bit), the heap table built again
 * when `peakJitter`, `peakFall` or `heapRough` move (the debug path, never a frame's: about 0.1 s).
 */
export const LUT_FLOATS = LUT_N + 3;
export const LUT_ONE = 0;
export const LUT_LIFE = 1;
export const LUT_TWO = 2;
export const LUT_HEAP = 3;
/**
 * Pass 3, W2b part D (part B's checker, item 1): the sheet's four octaves of fBm, so the sheet's cut reads a uniform rank as the
 * heaps' does. Its stretched and clamped value (`sheetContrast`) put 4% of places at exactly 0 and 4% at exactly 1, which passed
 * a cut shrunk to nothing: a whole patch popped to full cover the instant a clear region's cover left nought.
 */
export const LUT_SHEET = 4;
export const LUT_COUNT = 5;
export const MAP_LUTS = new Float64Array(LUT_COUNT * LUT_FLOATS);
/**
 * Pass 3, W2b part D (part B's checker, item 1): every rank a cut reads is held this far inside 0 to 1 (`RANK_END + (1 − 2
 * RANK_END) · rank`), so a rank at a table's end (a value past the table's least or most, about 2e-5 of places) never passes a
 * band shrunk to nothing: as the local cover goes to nought the cut gives nothing at every noise value, and as it goes to one,
 * everything. A thousandth: the mean it moves is under a thousandth of cover. Not a dial: the cut's continuity.
 */
export const RANK_END = 1e-3;
/**
 * Pass 3, W2b part D (part B's checker, item 7): the level the second slice stores, `(level − LEVEL_ENC_LO) / LEVEL_ENC_SPAN`,
 * from −2 to 6, since the weather field's level runs past 0 and 4 (−1.2 to 5.2 at its starts; part B stored a quarter of it,
 * clamped, and lost the ends). Not dials: the slice's encoding.
 */
export const LEVEL_ENC_LO = -2;
export const LEVEL_ENC_SPAN = 8;
/** The heap table's dials, and a count that moves whenever a table is written (the card copies them again). */
export const MAP_LUT_STATE: { jitter: number; fall: number; rough: number; version: number } = { jitter: SHIPPED_HEAP_KEY[0], fall: SHIPPED_HEAP_KEY[1], rough: SHIPPED_HEAP_KEY[2], version: 0 };
MAP_LUTS.set(SHIPPED_LUTS);

/** The tables' builders (the form of each noise, `TABLE_SALT`'s draws, life frozen at one moment). */
export function buildLut(which: number, jitter: number, fall: number, rough: number): { lo: number; hi: number; cdf: Float64Array } {
  if (which === LUT_ONE) return lutBuild((u, v) => vnAt(u, v, TABLE_SALT));
  if (which === LUT_LIFE) {
    return lutBuild((u, v) => {
      const fu = Math.floor(u);
      const fv = Math.floor(v);
      return livingNoise(fu & 0xffff, fv & 0xffff, u - fu, v - fv, TABLE_SALT, 77, 0.31);
    });
  }
  if (which === LUT_TWO) {
    const r = LAYOUT_ROT[LAYOUT_N.region1];
    return lutBuild((u, v) => (vnAt(u, v, TABLE_SALT) + 0.5 * vnAt((u * r[0] - v * r[1]) * 2, (u * r[1] + v * r[0]) * 2, (TABLE_SALT ^ 0x9e3779b9) >>> 0)) / 1.5);
  }
  if (which === LUT_SHEET) {
    // The sheet's own form: `fbm`'s four octaves at whole powers of two, each its own salt (the table's seed).
    return lutBuild((u, v) => {
      const fu = Math.floor(u);
      const fv = Math.floor(v);
      return fbm(fu & 0xffff, u - fu, fv & 0xffff, v - fv, SHEET_OCTAVES, 424242, 1);
    });
  }
  const floor = peakFloor(jitter, fall);
  const r = LAYOUT_ROT[LAYOUT_N.rough];
  return lutBuild((u, v) => {
    const fu = Math.floor(u);
    const fv = Math.floor(v);
    return peaks(fu & 0xffff, fv & 0xffff, u - fu, v - fv, TABLE_SALT, 77, 0.31, jitter, fall, floor) + rough * (vnAt((u * r[0] - v * r[1]) * 2, (u * r[1] + v * r[0]) * 2, (TABLE_SALT ^ 0x27d4eb2f) >>> 0) - 0.5);
  });
}

/** A built table into its place in `out` (lo, hi, the shares). */
export function lutInto(t: { lo: number; hi: number; cdf: Float64Array }, which: number, out: Float64Array): void {
  const o = which * LUT_FLOATS;
  out[o] = t.lo;
  out[o + 1] = t.hi;
  for (let k = 0; k <= LUT_N; k++) out[o + 2 + k] = t.cdf[k];
}

/**
 * The heap table at the tune's dials, built again where they moved from the ones it holds (the debug menu's and the console's
 * path, never a frame's). True when it was built.
 */
export function ensureHeapLut(T: { readonly peakJitter: number; readonly peakFall: number; readonly heapRough: number }): boolean {
  const S = MAP_LUT_STATE;
  if (S.jitter === T.peakJitter && S.fall === T.peakFall && S.rough === T.heapRough) return false;
  lutInto(buildLut(LUT_HEAP, T.peakJitter, T.peakFall, T.heapRough), LUT_HEAP, MAP_LUTS);
  S.jitter = T.peakJitter;
  S.fall = T.peakFall;
  S.rough = T.heapRough;
  S.version++;
  return true;
}

/** A table read at `x`: one index and one lerp (the card's `lutN`). */
export function lutRead(L: Float64Array, which: number, x: number): number {
  const o = which * LUT_FLOATS;
  const lo = L[o];
  const hi = L[o + 1];
  let t = ((x - lo) / (hi - lo)) * LUT_N;
  t = t < 0 ? 0 : t > LUT_N ? LUT_N : t;
  let i = Math.floor(t);
  if (i > LUT_N - 1) i = LUT_N - 1;
  const c0 = L[o + 2 + i];
  return c0 + (L[o + 3 + i] - c0) * (t - i);
}

// ------------------------------------------------------------------------------------------------ the rings' plan

/**
 * Per layer and ring, what the card's compute and the twin read (`RING_FLOATS` numbers), worked in doubles:
 *
 *  r0 = (offX, offZ, cellStep, sheetStep)   the camera's place in the ring past its centre corner, metres (0 to a texel),
 *                                            and a texel in each lattice's units
 *  r1 = (cellIwX, cellFX, cellIwZ, cellFZ)   the ring's centre corner in the cell lattice: wrapped integer and fraction
 *  r2 = (sheetIwX, sheetFX, sheetIwZ, sheetFZ)
 *  r3 = (mixIwX, mixFX, mixIwZ, mixFZ)
 *  r4 = (mixStep, ringHalf, texel, 0)
 *  r5 = (baseX, baseZ, 0, 0)                 pass 3, wave 2 (maker B): the centre corner's lattice index modulo the ring's
 *                                            size on each axis, where the card's wrapped ring keeps it (`ringStoreOf`)
 *  r6 … r15 = (iwU, fU, iwV, fV)             pass 3, W2b part B: the centre corner on each of the layout's ten rotated lattices
 *                                            (`LAT`), split into a wrapped integer and a fraction in doubles: the point is
 *                                            (x·r0 − z·r1)/L and (x·r1 + z·r0)/L for the lattice's rotation (r0, r1) and spacing L,
 *                                            the layer's lattices at the corner in its drifting frame, the weather field's at the
 *                                            corner carried into the aloft drift's frame (the world's one field)
 *  r16 … r20 = (a, b) two lattices a vec4    each lattice's step a texel: a = r0·texel/L, b = r1·texel/L, so a texel tx, tz from
 *                                            the corner is u = iwU + (fU + tx·a − tz·b), v = iwV + (fV + tx·b + tz·a)
 *  r1 = (groundU, groundV, texelOver, 0)     pass 3, W2b part D: the ground's grid (`cloudGround.ts`) at the middle of the
 *                                            ring's centre texel as the face draws it (the corner, carried into the world's
 *                                            frame by the layer's drift, and half a texel), in the grid's texels, and a ring's
 *                                            texel in the grid's: texel tx, tz reads the ground at (groundU + tx·texelOver,
 *                                            groundV + tz·texelOver); nought where no ground was made
 *  r21 = (slopeU, slopeV, leeU, leeV)        the upwind reads, in the grid's texels: the layer's own wind's heading (eased to
 *                                            nought in a calm) times `slopeReach` and `leeReach` (each the clouds' scale times
 *                                            its own), upwind
 *
 * r0.z, wave 1's unrotated cell lattice's step, is written nought: nothing reads it since W2b part B.
 *
 * Pass 3, wave 2 (maker B): the card keeps each ring WRAPPED in the layer's drifting frame: the texel of lattice index K (on
 * each axis) is stored at K modulo the ring's size, so a texel keeps its place in the world while the ring's centre snaps
 * on (nothing is moved when the camera or the drift crosses a texel), and the ring can be refreshed in parts (`CLOUD_MAP_PARTS`)
 * with no texel ever read from the wrong place but the strip just come into the ring. The twin keeps the ring as it always
 * did, centred (canonical index i is the texel `i − size/2` from the centre corner); `unwrapRing` turns the card's into it.
 */
export const RING_VEC4 = 22;
export const RING_FLOATS = RING_VEC4 * 4;
/** Where the lattices' corners (r6 on) and their steps (r16 on) start in a ring's plan, in vec4. */
export const RING_LAT0 = 6;
export const RING_STEP0 = RING_LAT0 + LAT_COUNT;
/** Pass 3, W2b part D: the ground's corner (r1) and its upwind reads (r21) in a ring's plan, in vec4. */
export const RING_GROUND = 1;
export const RING_UPWIND = 21;
/** The plan's layout: layer l's near ring at l·2·RING_FLOATS, its far ring after it. */
export const PLAN_FLOATS = CLOUD_LAYER_MAX * 2 * RING_FLOATS;
/** Each layout lattice's spacing, `planRings`' kept scratch. */
const LAT_SCALE = new Float64Array(LAT_COUNT);

/**
 * The frame's numbers the map reads besides the stack and the plan, a kept record: the heaps' life as a wrapped integer and a
 * fraction of the shared seconds over it, the ground's y, and the regions (`CLOUD_REGION_MAX` of (relX, relZ, radius, kind)
 * relative to the camera) and how many. Pass 3, W2b part B: the groups' life the same way, the level the weather field moves
 * about (the run's: the schedule's, or held), the world's seed (the weather field's salts: one field for every layer), and the
 * one wind aloft's full drift (metres, never wrapped: the weather field's frame).
 */
export class CloudMapFrame {
  lifeI = 0;
  lifeF = 0.5;
  groupI = 0;
  groupF = 0.5;
  level = 0.5;
  worldSeed = 0;
  aloftX = 0.5;
  aloftZ = 0.5;
  groundY = 0.5;
  regions = new Float64Array(CLOUD_REGION_MAX * 4);
  regionCount = 0;
  /** Pass 3, W2b part D: the base channel's scale, metres either way (`baseScaleOf` of the tune and the ground): the run's. */
  baseScale = 300.5;
  /**
   * Pass 3, W2b fixer (part C's checker, item 1): the weather's own rows' say on each whole level's wetness for the rain, 0 to 1
   * (`wetFromRows` at a level whose rows rain or snow, else nought: the run's, from `RAIN_ROWS`; all nought with no rows).
   */
  readonly rowsWet = new Float64Array(5);
}

/** A level's rows count as wet for the clouds' rain where they fall at least this hard (a thousandth: any rain or snow at all). Not a dial: where a row falls. */
export const ROWS_FALL_LEAST = 1e-3;

/** A life clock at shared second `tau` over `life` seconds into `out` at `at` (a wrapped whole number, a fraction); nought for no life. */
export function lifeClockInto(tau: number, life: number, out: Float64Array, at: number): void {
  if (life > 0) {
    const u = tau / life;
    const fl = Math.floor(u);
    let li = fl % 65536;
    if (li < 0) li += 65536;
    out[at] = li;
    out[at + 1] = u - fl;
  } else {
    out[at] = 0;
    out[at + 1] = 0;
  }
}

/**
 * Each layer's two rings for a camera at world (`cam.camX`, `cam.camZ`) and each layer's drift (x, z from `drift`, four numbers a layer,
 * the full drift in metres, never wrapped), from the packed stack (cell size, mix scale), into `out` (`PLAN_FLOATS`).
 * Pass 3, W2b part B: the layout's ten lattices too, the weather field's in the frame of the aloft drift `mf` hands (none: at
 * nought). Allocates nothing.
 */
export function planRings(stack: Float32Array, layers: number, cam: { readonly camX: number; readonly camZ: number }, drift: Float64Array, T: CloudMapTune, out: Float64Array, idx?: Float64Array, mf?: CloudMapFrame): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  // The camera and the sheet's scale read off their records (doubles handed to a call the compiler leaves out are made).
  const camX = cam.camX;
  const camZ = cam.camZ;
  const sheetScale = T.sheetScale;
  const aloftX = mf ? mf.aloftX : 0;
  const aloftZ = mf ? mf.aloftZ : 0;
  const sc = CLOUD_SCALE[0];
  // Each layout lattice's spacing in the layer's cells (the weather's two in metres), into a kept array: read back as doubles,
  // whatever the dials hold (a whole number in one dial and a fraction in the next would make a local boxed).
  const LS = LAT_SCALE;
  LS[LAT.region0] = T.regionCells;
  LS[LAT.region1] = T.regionCells * 0.5;
  LS[LAT.field] = T.fieldCells;
  LS[LAT.group] = T.groupCells;
  LS[LAT.peaks] = T.heapCells;
  LS[LAT.rough] = T.heapCells * 0.5;
  LS[LAT.tower] = T.towerCells;
  LS[LAT.base] = T.groupCells * 1.3;
  // Step 2's part A: the weather field's lattice is cloud metres (the clouds' one scale times it, `cloudScale.ts`); the layers' own
  // lattices are counted in their cells, which the stack already holds at the scale (`packStack`).
  LS[LAT.weather0] = CLOUD_SCALE[0] * T.weatherScale;
  LS[LAT.weather1] = CLOUD_SCALE[0] * T.weatherScale * 0.5;
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    for (let ring = 0; ring < 2; ring++) {
      const o = (l * 2 + ring) * RING_FLOATS;
      if (l >= layers) {
        for (let k = 0; k < RING_FLOATS; k++) out[o + k] = 0;
        continue;
      }
      const R = ring === 0 ? CLOUD_MAP_RINGS.near : CLOUD_MAP_RINGS.far;
      const texel = R.span / R.size;
      // The camera in the layer's frame (the clouds have moved by the drift: a cloud at q stands at q + drift).
      const qx = camX - drift[l * 4];
      const qz = camZ - drift[l * 4 + 1];
      const cx = Math.floor(qx / texel) * texel;
      const cz = Math.floor(qz / texel) * texel;
      // Step 2's part A: a texel holds the field at its corner and the sampler shows it at its middle, half a texel on, and a
      // texel is world metres (the map's reach is what can be seen), so at another scale that half texel is another share of a
      // cloud. Each lattice's corner is taken on by half a texel times one less the scale, so the map shows the field where its
      // cloud-space place does at 1 (nought at 1: the corners as they were). The ground's reads stay the world's.
      const dl = 0.5 * texel * (1 - sc);
      const lx = cx + dl;
      const lz = cz + dl;
      const cell = stack[l * V + 16];
      const mixS = stack[l * V + 17];
      const sheet = cell * sheetScale;
      out[o] = qx - cx;
      out[o + 1] = qz - cz;
      out[o + 2] = 0;
      out[o + 3] = texel / sheet;
      // Each lattice's split of the centre corner (x and z over the sheet and the mix; r1, wave 1's cells, nought): the wrapped
      // integer and the fraction, written out here (a double handed to a helper the compiler leaves out is a number made a call).
      for (let s = 2; s < 6; s++) {
        const u = ((s & 1) === 0 ? lx : lz) / (s < 4 ? sheet : mixS);
        const i = Math.floor(u);
        out[o + 4 + s * 2] = ((i % 65536) + 65536) % 65536;
        out[o + 5 + s * 2] = u - i;
      }
      // Pass 3, W2b part D: the ground (r1): the centre texel's middle as the face draws it, in the world's frame (the corner
      // plus the layer's drift plus half a texel), in the grid's texels; and the upwind reads (r21) along the layer's own wind,
      // its heading eased to nought in a calm (w / √(w² + ½²)), so no slope and no lee is read where the air does not move.
      // The ground's say follows the clouds' one scale: the ground is read at the world place (the terrain is the world's), and
      // how far upwind it is read is the scale times each reach (cloud metres; the wind's lanes are the cloud space's, so the
      // calm's ease is a share at every scale).
      const G = CLOUD_GROUND;
      const gOn = G.on > 0 ? 1 : 0;
      const gs = G.step;
      out[o + 4] = gOn * ((cx + drift[l * 4] + 0.5 * texel - G.x0) / gs);
      out[o + 5] = gOn * ((cz + drift[l * 4 + 1] + 0.5 * texel - G.z0) / gs);
      out[o + 6] = gOn * (texel / gs);
      out[o + 7] = 0;
      const wx = stack[l * V + 14];
      const wz = stack[l * V + 15];
      const wk = gOn / Math.sqrt(wx * wx + wz * wz + 0.25) / gs;
      const up = o + RING_UPWIND * 4;
      out[up] = -wx * wk * (sc * T.slopeReach);
      out[up + 1] = -wz * wk * (sc * T.slopeReach);
      out[up + 2] = -wx * wk * (sc * T.leeReach);
      out[up + 3] = -wz * wk * (sc * T.leeReach);
      // Pass 3, W2b part B: the layout's ten rotated lattices. The layer's at its corner (cx, cz), the weather field's at the
      // same place carried into the aloft drift's frame (the layer's drift added back, the one wind's taken off), all in doubles.
      const ax = lx + drift[l * 4] - aloftX;
      const az = lz + drift[l * 4 + 1] - aloftZ;
      for (let k = 0; k < LAT_COUNT; k++) {
        const r = LAYOUT_ROT[LAT_ROT[k]];
        const isW = k >= LAT.weather0;
        const L = isW ? LS[k] : cell * LS[k];
        const px = isW ? ax : lx;
        const pz = isW ? az : lz;
        const u = (px * r[0] - pz * r[1]) / L;
        const v = (px * r[1] + pz * r[0]) / L;
        const iu = Math.floor(u);
        const iv = Math.floor(v);
        const c = o + (RING_LAT0 + k) * 4;
        out[c] = ((iu % 65536) + 65536) % 65536;
        out[c + 1] = u - iu;
        out[c + 2] = ((iv % 65536) + 65536) % 65536;
        out[c + 3] = v - iv;
        const st = o + RING_STEP0 * 4 + k * 2;
        out[st] = (r[0] * texel) / L;
        out[st + 1] = (r[1] * texel) / L;
      }
      out[o + 16] = texel / mixS;
      out[o + 17] = R.span / 2;
      out[o + 18] = texel;
      out[o + 19] = 0;
      // Pass 3, wave 2 (maker B): where the wrapped ring keeps the centre corner (its lattice index modulo the size), and the
      // index itself into `idx` (never to the card: it is measured from far away) for the run's jump check.
      const N = R.size;
      const kx = Math.floor(qx / texel);
      const kz = Math.floor(qz / texel);
      out[o + 20] = ((kx % N) + N) % N;
      out[o + 21] = ((kz % N) + N) % N;
      out[o + 22] = 0;
      out[o + 23] = 0;
      if (idx) {
        idx[(l * 2 + ring) * 2] = kx;
        idx[(l * 2 + ring) * 2 + 1] = kz;
      }
    }
  }
}

/**
 * Pass 3, wave 2 (maker B): the map refreshed in parts, a budget and not a look: the card rewrites every `near`-th row of the
 * near ring and every `far`-th of the far ring a frame (a quarter and an eighth: up to three quarters of the map's time saved),
 * each row's turn coming round in as many frames. A texel's content is a function of the world and the moment alone, and the
 * wrapped ring keeps it in place, so a part a few frames old differs only by those frames' change (a cell's life, the level's
 * ease): nothing jumps. The whole ring is written at once where a part would leave too much behind (an arrival, the stack or
 * the places changed, the ring jumping more than a texel, a read-back). Read when the map is made (the computes' sizes).
 */
export const CLOUD_MAP_PARTS = { near: 4, far: 8 } as const;

/**
 * The storage index (0 to `n` − 1, on one axis) of a ring's canonical index `i` (the texel `i − n/2` from the centre corner)
 * where the centre corner's lattice index modulo `n` is `base`. The card's compute is its inverse line for line (`relOfStore`).
 */
export function ringStoreOf(i: number, base: number, n: number): number {
  return (((i - n / 2 + base) % n) + n) % n;
}

/** The texel's offset from the centre corner (−n/2 to n/2 − 1) of storage index `s` on one axis (`ringStoreOf`'s inverse). */
export function relOfStore(s: number, base: number, n: number): number {
  return ((((s - base + n / 2) % n) + n) % n) - n / 2;
}

/**
 * The offset the card's face adds to a place relative to the camera before it reads a ring (`cloudMapGpu.ts`' `offV`), on one
 * axis: the camera's place past the centre corner plus where the wrapped ring keeps that corner, less half the ring (the
 * face's `+ 0.5`). With the sampler repeating, `(rel + this) / span + 0.5` lands on the stored texel of the place. `axis` 0 x, 1 z.
 */
export function faceOffsetOf(plan: Float64Array, layer: number, ring: number, axis: number): number {
  const o = (layer * 2 + ring) * RING_FLOATS;
  const R = ring === 0 ? CLOUD_MAP_RINGS.near : CLOUD_MAP_RINGS.far;
  const texel = R.span / R.size;
  return plan[o + axis] + (plan[o + 20 + axis] - R.size / 2) * texel;
}

/** One layer's ring as the card keeps it (wrapped: `ringStoreOf`) turned into the twin's centred layout. Allocates its output. */
export function unwrapRing(stored: Uint8Array, plan: Float64Array, layer: number, ring: number): Uint8Array {
  const N = ring === 0 ? CLOUD_MAP_RINGS.near.size : CLOUD_MAP_RINGS.far.size;
  const o = (layer * 2 + ring) * RING_FLOATS;
  const bx = plan[o + 20];
  const bz = plan[o + 21];
  const out = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    const sj = ringStoreOf(j, bz, N);
    for (let i = 0; i < N; i++) {
      const si = ringStoreOf(i, bx, N);
      const a = (sj * N + si) * 4;
      const b = (j * N + i) * 4;
      out[b] = stored[a];
      out[b + 1] = stored[a + 1];
      out[b + 2] = stored[a + 2];
      out[b + 3] = stored[a + 3];
    }
  }
  return out;
}

/**
 * A wrapped ring read as the card's face reads it (bilinear, the sampler repeating), at a place relative to the camera, into
 * `out`: the test's mirror of the face's near read through `faceOffsetOf`. Nought past the ring's half.
 */
export function sampleWrapped(stored: Uint8Array, plan: Float64Array, layer: number, ring: number, relX: number, relZ: number, out: Float64Array): void {
  const R = ring === 0 ? CLOUD_MAP_RINGS.near : CLOUD_MAP_RINGS.far;
  const N = R.size;
  for (let c = 0; c < 4; c++) out[c] = 0;
  if (Math.abs(relX) > R.span / 2 || Math.abs(relZ) > R.span / 2) return;
  const u = ((relX + faceOffsetOf(plan, layer, ring, 0)) / R.span + 0.5) * N - 0.5;
  const v = ((relZ + faceOffsetOf(plan, layer, ring, 1)) / R.span + 0.5) * N - 0.5;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fu = u - i0;
  const fv = v - j0;
  const w = (k: number): number => ((k % N) + N) % N;
  for (let c = 0; c < 4; c++) {
    const at = (i: number, j: number): number => stored[(w(j) * N + w(i)) * 4 + c] / 255;
    const a = at(i0, j0);
    const b = at(i0 + 1, j0);
    const d = at(i0, j0 + 1);
    const e = at(i0 + 1, j0 + 1);
    out[c] = (a + (b - a) * fu) * (1 - fv) + (d + (e - d) * fu) * fv;
  }
}

// ------------------------------------------------------------------------------------------------ one texel

/**
 * What a texel evaluation hands back, in a kept record (the twin's frame path writes it; nothing crosses a call). Pass 3, W2b
 * part B: the map's second slice beside the first (`evalRing`'s `out2`, the card's slice `layer + CLOUD_LAYER_MAX`), read by
 * the march from part C on and by item 4b's rain: the heap's base (metres about the layer's base), the core's depth (0 at a
 * heap's rim, 1 at its field's top: a big heap's core stands far over the cut), the tower factor (0 an ordinary heap, 1 a
 * whole tower) and the level the weather field gives the place (0 to 4).
 *
 * Part C: `wet` is the rain rate falling here (item 4b, 0 to 1: how wet the types are, how thick and how covered the column,
 * at the level here, a shower's under its heap's core and towers), and its three kinds beside it, the twin's alone (no card
 * holds them; their sum is the rate): showers from the heaps of the cellular types, steady rain from a wet sheet
 * (nimbostratus), drizzle from a sheet of a type that rains little (stratus, stratocumulus). The stored layout moves with it:
 * the first slice is (cover, mix, base, top), every number the march reads in one picture, and the second (rate, core, tower,
 * level / 4), the rain's.
 */
export class TexelOut {
  cover = 0.5;
  mix = 0.5;
  wet = 0.5;
  top = 0.5;
  base = 0.5;
  core = 0.5;
  tower = 0.5;
  level = 0.5;
  shower = 0.5;
  steady = 0.5;
  drizzle = 0.5;
  // The shape proof's preparation: what the third slice is worked from (`profileTexelInto`, `cloudProfile.ts`' `ProfileMapIn`),
  // written by `evalTexel` with no call (the twin's alone; the card works them in its own variables), each started as a
  // fraction so a fraction written never makes a number. The hashes are whole numbers under 2^32, kept as doubles.
  heapRank = 0.5;
  sheetRank = 0.5;
  cut = 0.5;
  heapBand = 0.5;
  sheetBand = 0.5;
  cells = 0.5;
  coverPre = 0.5;
  apexA = 0.5;
  hashA = 0.5;
  seam = 0.5;
  group = 0.5;
  reach = 0.5;
  span = 0.5;
  keep = 0.5;
  /** The third slice itself (`profileTexelInto`'s): the graded cover and the per-cloud density scale (decoded). */
  grade = 0.5;
  scale = 0.5;
  /**
   * The one model (the shape rebuild, 3 December): whether the layer is high (its stack's s6.w: ours draws it and its third slice
   * is the profile's two above), and for every other layer what the cut on our map reads in its third slice instead
   * (`profileTexelInto`'s): the local cover (the cascade's, the places that force their weather counted), the place's rank among
   * the heaps (the heap's and the sheet's ranked together, `rankBlendOf`), its wetness (`evalTexel`'s, the rain rate's own wetness
   * term) and the heap's whole top (its apex's, not the dome falling to its rim).
   */
  high = 0.5;
  localCover = 0.5;
  rankMix = 0.5;
  wetPlace = 0.5;
  /**
   * The role swap: in the third slice's last lane, the towers' soft spot the column may rise by (the spot eased over its edge, never
   * a cylinder's wall, the heaps' share taken), in place of the heap's whole top the cut no longer reads. `coverNoGroup` the
   * cascade's cover before the living group's say (the cut takes the group by "Groups gather the cover"), `towerSoft` the spot's
   * eased value before the heaps' share (`evalTexel`'s: the third slice's inputs).
   */
  towerCut = 0.5;
  coverNoGroup = 0.5;
  towerSoft = 0.5;
  /**
   * The role swap's fixer (the twin's alone, for the player's rain under the cut's own clouds, `cloudRain.ts`): the shares of the
   * place's whole rate (its wetness the cut reads, `wetPlace`) that fall as showers and as drizzle, steady rain the rest: the kinds
   * the place would rain under a whole cloud, ours' heaps' cover and core left out.
   */
  cutShower = 0.5;
  cutDrizzle = 0.5;
  /**
   * Step 3's part 3: in a storm layer, the storm's least allowance at the texel's place ("Storm core fill" times the storm slice's core
   * weight there, `cloudStormSlice.ts`' `stormLeastKept`; nought in every other layer): the cut's local cover takes the larger of its
   * own and this (`cutTexelInto`, the rain's gate), as the card's rings write it into the third slice's cover.
   */
  stormLeast = 0.5;
  /**
   * Step 3's part 4: in a storm layer, the storm's wetness at the texel's place (k times its rain phase, the storm slice's life page there,
   * `stormLeastKept`; nought in every other layer): the cut's wetness takes the larger of its own and this (`slicesInto`, the rain's
   * `addTexel`), as the card's rings write it into the third slice's wetness, and what it adds falls as showers.
   */
  stormWet = 0.5;
}

/**
 * The base's encoding in the first slice's b (RGBA8): 0.5 + 0.5 · base / `baseScaleOf` of the tune (the spread, at least a
 * metre: the march decodes it with the same scale, `CLOUD_FEED.baseScale`), clamped to 0 to 1.
 */
export function baseScaleOf(T: { readonly baseSpread: number; readonly baseTerrain?: number }, G?: { readonly on: number; readonly hRef: number; readonly hMin: number; readonly hMax: number } | null): number {
  // Pass 3, W2b part D: and as far as the ground takes a base either way (`baseTerrain` of the ground's farthest from the
  // reference), so the channel holds every base the map writes; the run hands it to the frame (`CloudMapFrame.baseScale`).
  // The W2b fixer (part D's checker, item 6): one rule with the run's (`baseScaleKept`).
  baseScaleKept(T, G ?? NO_GROUND);
  return BASE_IO[1];
}
const NO_GROUND = { on: 0, hRef: 0, hMin: 0, hMax: 0 };
/**
 * Pass 3, W2b fixer (part D's checker, item 6): the base channel's scale and how far the march's bands reach under a layer's base,
 * one rule for the run's frame and the tests' (the tests' frames once took a scale that left out a layer measured over the
 * ground). Out: `BASE_IO[1]` the scale (metres either way, at least one), `BASE_IO[2]` the reach under the base: the spread, plus
 * the share of the ground's reach under and over the reference a base follows (`baseTerrain`). Through kept records: the frame's
 * path. (`BASE_IO[0]` is free: it held the most any layer's base rode the ground, `overGround`, written for pass 5's fog and set
 * by no world, removed in the shape rebuild's step 2.)
 */
export const BASE_IO = new Float64Array(3);
export function baseScaleKept(T: { readonly baseSpread: number; readonly baseTerrain?: number }, G: { readonly on: number; readonly hRef: number; readonly hMin: number; readonly hMax: number }): void {
  const gOn = G.on > 0 ? 1 : 0;
  const gUnder = gOn * Math.max(0, G.hRef - G.hMin);
  const gOver = gOn * Math.max(0, G.hMax - G.hRef);
  const share = T.baseTerrain ?? 0;
  // Step 2's part A: the spread is cloud metres (the clouds' one scale times it, `cloudScale.ts`), the ground's reach the world's.
  const spread = CLOUD_SCALE[0] * T.baseSpread;
  BASE_IO[2] = Math.max(0, spread) + share * gUnder;
  const s = spread + share * Math.max(gUnder, gOver);
  BASE_IO[1] = s > 1 ? s : 1;
}
export function baseEncOf(base: number, scale: number): number {
  const b = 0.5 + (0.5 * base) / scale;
  return b < 0 ? 0 : b > 1 ? 1 : b;
}

/**
 * Part C: a type's share of showers by how cellular it is (`cells`): `2 · cells − 1` held to 0 to 1, so a heap type (cumulus,
 * towering cumulus, cumulonimbus: cells 1) rains as showers from its cores and a half-cellular deck (stratocumulus) as a sheet.
 * Not a dial: which kind a type's rain is.
 */
export function showeryOf(cells: number): number {
  const s = 2 * cells - 1;
  return s < 0 ? 0 : s > 1 ? 1 : s;
}
/** Part C: a sheet type at or over this wetness rains steadily (nimbostratus), under it drizzles (stratus, stratocumulus). Not a dial: the kind's line. */
export const STEADY_WET = 0.5;
/**
 * Part C: the cover at the level, and the heaps' share, under which a texel's numbers ease to the empty texel's (`evalTexel`'s
 * end): a ten-thousandth and a thousandth, far under anything drawn, far over a single's rounding. Not dials: where the card's
 * float32 and the twin's doubles must agree.
 */
export const EMPTY_FROM = 1e-4;
export const HEAP_FROM = 1e-3;

/** The weights' scratch. */
const wScratch = new Float32Array(3);
/** A layout lattice's place at a texel (`latAt`): the wrapped integer and the running fraction on each axis (iu, gu, iv, gv). */
const LP = new Float64Array(4);

/** Layout lattice `k`'s place at texel (tx, tz) of the ring whose plan starts at `o`, into `LP`. */
function latAt(plan: Float64Array, o: number, k: number, tx: number, tz: number): void {
  const c = o + (RING_LAT0 + k) * 4;
  const st = o + RING_STEP0 * 4 + k * 2;
  const a = plan[st];
  const b = plan[st + 1];
  LP[0] = plan[c];
  LP[1] = plan[c + 1] + tx * a - tz * b;
  LP[2] = plan[c + 2];
  LP[3] = plan[c + 3] + tx * b + tz * a;
}

/** Value noise at the place `latAt` left in `LP` (the card's `vnRotN`). */
function vnLat(salt: number): number {
  const fu = Math.floor(LP[1]);
  const fv = Math.floor(LP[3]);
  return valueNoise((LP[0] + fu) & 0xffff, (LP[2] + fv) & 0xffff, LP[1] - fu, LP[3] - fv, salt);
}

/** A texel where the layer lays nothing: no cover, top whole, its base the layer's, no core, no tower, no rain; the caller writes the level as found. */
function emptyTexel(out: TexelOut): void {
  out.cover = 0;
  out.mix = 0;
  out.wet = 0;
  out.top = 1;
  out.base = 0;
  out.core = 0;
  out.tower = 0;
  out.shower = 0;
  out.steady = 0;
  out.drizzle = 0;
  // The shape proof's preparation: nothing laid, so no grade, and a scale of one (an empty texel's, the card's start).
  out.heapRank = 0;
  out.sheetRank = 0;
  out.cut = 1;
  out.heapBand = 0;
  out.sheetBand = 0;
  out.cells = 0;
  out.coverPre = 0;
  out.apexA = 0;
  out.hashA = 0;
  out.seam = 1;
  out.group = 0.5;
  out.reach = 1;
  out.span = 0;
  out.keep = 0;
  // The one model: nothing for the cut either (no cover, no rank, dry, its top the layer's).
  out.localCover = 0;
  out.rankMix = 0;
  out.wetPlace = 0;
  out.towerCut = 0;
  out.coverNoGroup = 0;
  out.towerSoft = 0;
  out.cutShower = 0;
  out.cutDrizzle = 0;
}

/**
 * Part C: the texel's scratch, kept (the texel hands no number across a call, and keeps every number written in a branch or
 * carried round a loop here rather than in a local: a conditional write of a whole number, or a fraction carried round a loop
 * from a whole start, makes the local a number made). `VN` the value noises of the jobs (the weather's two octaves, the
 * region's two, the field, the rough octave, the towers' spots, the bases), `CR` a noise's four corners, `LX`/`LU` the rank
 * tables' inputs and answers, `JOB_LAT`/`JOB_N` each job's lattice and salt slot (the first two from the world's seed, the rest
 * from the layer's), `OCT_AMP`/`OCT_SCALE` an fBm octave's weight and frequency, and `K` the texel's numbers by name (`K_*`).
 */
const VN = new Float64Array(8);
const CR = new Float64Array(4);
const LX = new Float64Array(6);
const LU = new Float64Array(6);
const JOB_LAT = new Int32Array([LAT.weather0, LAT.weather1, LAT.region0, LAT.region1, LAT.field, LAT.rough, LAT.tower, LAT.base]);
const JOB_N = new Int32Array([11, 12, LAYOUT_N.region0, LAYOUT_N.region1, LAYOUT_N.field, LAYOUT_N.rough, LAYOUT_N.tower, LAYOUT_N.base]);
/** The rank tables the six reads after the weather's take: the region's two octaves, the field, the group, the heaps, the towers, the bases. */
const LUT_OF = new Int32Array([LUT_TWO, LUT_ONE, LUT_LIFE, LUT_HEAP, LUT_ONE, LUT_ONE]);
const OCT_AMP = new Float64Array([1, 0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625, 0.0078125]);
const OCT_SCALE = new Float64Array([1, 2, 4, 8, 16, 32, 64, 128]);
const K = new Float64Array(52);
/** Pass 3, W2b part D: the ground's three reads (here, the slope's upwind, the lee's upwind), metres. */
const GH = new Float64Array(3);
const K_LEVEL = 0;
const K_DLEVEL = 1;
const K_C0 = 2;
const K_MIX = 3;
const K_CELLS = 4;
const K_WETSHARE = 5;
const K_SHEET = 6;
const K_GROUP = 7;
const K_PEAK = 8;
const K_PGU = 9;
const K_PGV = 10;
const K_PIW = 11;
const K_PIVW = 12;
const K_C1 = 13;
const K_CC = 14;
const K_TOP = 15;
const K_CORE = 16;
const K_TOWER = 17;
const K_CS = 18;
const K_SUM = 19;
const K_BEST = 20;
const K_COV = 21;
const K_WET = 22;
const K_SHOWER = 23;
const K_STEADY = 24;
const K_DRIZZLE = 25;
const K_NORM = 26;
// Pass 3, W2b part D: the next highest cone (the crease), the ground's say and its rise here, the type coordinate, the cuts here.
const K_BEST2 = 27;
const K_DTER = 28;
const K_HREL = 29;
const K_TAU = 30;
const K_CUT0 = 31;
const K_CUT1 = 32;
const K_CREASE = 33;
// The W2b fixer: the deck's sheet rain at the place's level and its steady share (the embedded rain), the storm types' weight.
const K_DECK = 34;
const K_DECKST = 35;
const K_STORM = 36;
// Pass 3, W2b fix 2: the deck's share at the place's level that is a sheet (what closes its gaps on a wet day).
const K_SHEETDECK = 37;
// The shape proof's preparation (the third slice's inputs): the highest cone's apex and hash, how far it stands over the next
// by the crease's width (the seam), the heaps' rank and band, the sheet's band, the cover before the places that force their
// weather.
const K_APEX = 38;
const K_HASH = 40;
const K_SEAM = 42;
const K_US = 43;
const K_ED = 44;
const K_WD = 45;
const K_COVPRE = 46;
// The one model: the place's wetness the cut reads (the rain rate's own wetness term, before the cover, the core and the depth).
const K_WETP = 47;
// The role swap: the cascade's cover before the living group (the cut takes the group by "Groups gather the cover") and the towers'
// soft spot (the spot's rank eased over its edge, the column's raise).
const K_C2 = 48;
const K_TSOFT = 49;
// The role swap's fixer: the shares of the place's whole rate the cut's clouds rain as showers and as drizzle (the twin's alone).
const K_CSH = 50;
const K_CDR = 51;
/** Pass 3, W2b fixer: the ground's three reads smoothed (`groundSmooth`) and each read place's edge weight (`groundEdgeOf`). */
const GS = new Float64Array(3);
const GW = new Float64Array(3);
/**
 * Step 3's part 3: a storm layer's (s6.w the storm mark, minus one) least allowance at a texel `evalTexel` has just written into `out`
 * (the same layer, ring and texel): "Storm core fill" times the storm slice's core weight at the place the sampler shows the texel at (its
 * middle), into `out.stormLeast` (`cloudStormSlice.ts`' `stormLeastKept`; nought in every other layer). The cut's local cover then takes
 * the larger of its own and it (`cutTexelInto`, the rain's gate), as the card's rings write it, an empty texel's too (a storm lives in a
 * layer the level lays nowhere). Every twin that holds a storm layer's cut cover calls it after `evalTexel` (which stays call-free).
 * Fields read, nothing made.
 */
export function texelLeastInto(stack: Float32Array, plan: Float64Array, layer: number, ring: number, tx: number, tz: number, out: TexelOut): void {
  out.stormLeast = 0;
  out.stormWet = 0;
  if (!(stack[layer * CLOUD_LAYER_VEC4 * 4 + 27] < -0.5)) return;
  const o = (layer * 2 + ring) * RING_FLOATS;
  const tex = plan[o + 18];
  READ_IN[0] = layer;
  READ_IN[1] = (tx + 0.5) * tex - plan[o];
  READ_IN[2] = (tz + 0.5) * tex - plan[o + 1];
  stormLeastKept(plan);
  out.stormLeast = LEAST_OUT[0];
  // Part 4: and the storm's wetness there (k times its rain phase), the larger of which and its own the cut's wetness takes.
  out.stormWet = LEAST_OUT[1];
}

/** The storm types (towering cumulus and cumulonimbus: the march's `STORM_TYPES`), by index into the types' table. Not dials. */
export const STORM_TYPE_A = CLOUD_TYPES.indexOf('towering');
export const STORM_TYPE_B = CLOUD_TYPES.indexOf('cumulonimbus');

/**
 * A layer's map at a place given by a ring's plan and an offset from the ring's centre corner in texels (`tx`, `tz`: a
 * texel's middle is i + 0.5 − size/2), into `out`. `stack` the packed stack, `types` the packed types, `T` the tune.
 * The card's compute (`cloudMapGpu.ts`) is this, line for line.
 *
 * Pass 3, W2b part B, the chosen layout (`verdict.md`): the level here (the weather field), the layer's cover at it, the
 * cascade (the region, the field, the living group) to the local cover, the heaps cut at it, their core, towers, tops and
 * bases, and the sheet cut at the same local cover, so a mixed layer shares one cascade. About 63 hashes for a heap layer, 8
 * more for the weather field, the mix's and the sheet's as before.
 *
 * Part C: written with no call but `Math`'s, every hash, noise, rank and step worked in line, the same expressions in the same
 * order as the functions of the same names above (`pcg`, `hash2`, `saltOf`, `valueNoise`, `living`, `livingNoise`, `peaks`,
 * `fbm`, `ranked`, `mixWeights`, `lutRead`, `regionSplit`, `spread`, `sm`), and every number a branch writes or a loop carries
 * kept in `K`, so the rain's read at the camera, a few times a second on the frame's path (`cloudRain.ts`), makes nothing (part
 * B's form made 86 to 94 bytes a heap texel: its helpers were left out of it, and every fraction handed to or back from one is a
 * number made). `cloudRain.test.ts` holds it to those functions, bit for bit, over every channel. Whole `tx`, `tz` cross a call
 * as themselves; the far ring's quarter-texel samples are the tests' and the check's.
 */
export function evalTexel(
  stack: Float32Array,
  types: Float32Array,
  plan: Float64Array,
  frame: CloudMapFrame,
  T: CloudMapTune,
  layer: number,
  ring: number,
  tx: number,
  tz: number,
  out: TexelOut,
): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  const s = layer * V;
  const o = (layer * 2 + ring) * RING_FLOATS;
  // The one model: whether ours draws this layer (its third slice the profile's) or the cut does (s6.w, `packStack`'s).
  out.high = stack[s + 27];
  // Step 3's part 3: a storm core's least allowance nought here (the texel stays call-free); `texelLeastInto` writes a storm layer's after.
  // Part 4: and its wetness so.
  out.stormLeast = 0;
  out.stormWet = 0;
  const count = stack[s + 7];
  if (!(count > 0)) {
    emptyTexel(out);
    out.level = frame.level;
    return;
  }
  const seed = stack[s + 19];
  const wetNow = stack[s + 18];
  // 1. The level here: the run's (the schedule's, or held) moved by the world-fixed weather field, two octaves ranked to
  //    uniform, which on a wet day narrows and only adds weather (item 4). Never clamped to the scale's ends: its mean over
  //    the world is the run's level exactly (a level-0 day's clearer places stand under 0).
  //    Then (pass 1) the layout's value noises: the region's two octaves, the field, the rough octave, the towers' spots and
  //    the bases, each on its own rotated lattice from the plan (`latAt`, `vnLat`), its salt the layer's (`saltOf`).
  K[K_LEVEL] = frame.level;
  K[K_DLEVEL] = 0;
  for (let pass = 0; pass < 2; pass++) {
    const qa = pass === 0 ? 0 : 2;
    const qb = pass === 0 ? (T.weatherAmp > 0 ? 2 : 0) : 8;
    for (let q = qa; q < qb; q++) {
      const k = JOB_LAT[q];
      const c = o + (RING_LAT0 + k) * 4;
      const sp = o + RING_STEP0 * 4 + k * 2;
      const la = plan[sp];
      const lb = plan[sp + 1];
      const gu = plan[c + 1] + tx * la - tz * lb;
      const gv = plan[c + 3] + tx * lb + tz * la;
      const fu = Math.floor(gu);
      const fv = Math.floor(gv);
      const ix = (plan[c] + fu) & 0xffff;
      const iz = (plan[c + 2] + fv) & 0xffff;
      // saltOf: pcg of the seed's 24 bits times 16 plus the use.
      const sv = ((((q < 2 ? frame.worldSeed : seed) & 0xffffff) * 16 + LAYOUT_SALT0 + JOB_N[q]) >>> 0) | 0;
      const ss = (Math.imul(sv, 747796405) + 2891336453) >>> 0;
      const sw = Math.imul(((ss >>> ((ss >>> 28) + 4)) ^ ss) | 0, 277803737) >>> 0;
      const salt = ((sw >>> 22) ^ sw) >>> 0;
      const ix1 = (ix + 1) & 0xffff;
      const iz1 = (iz + 1) & 0xffff;
      for (let cn = 0; cn < 4; cn++) {
        const cx = (cn & 1) === 0 ? ix : ix1;
        const cz = (cn & 2) === 0 ? iz : iz1;
        // hash2 and pcg, then unit.
        const hs = (Math.imul(((((cx & 0xffff) | ((cz & 0xffff) << 16)) >>> 0) ^ salt) | 0, 747796405) + 2891336453) >>> 0;
        const hw = Math.imul(((hs >>> ((hs >>> 28) + 4)) ^ hs) | 0, 277803737) >>> 0;
        CR[cn] = (((hw >>> 22) ^ hw) >>> 8) / 16777216;
      }
      const fx = gu - fu;
      const fz = gv - fv;
      const sx = fx * fx * (3 - 2 * fx);
      const sz = fz * fz * (3 - 2 * fz);
      const ab = CR[0] + (CR[1] - CR[0]) * sx;
      const cd = CR[2] + (CR[3] - CR[2]) * sx;
      VN[q] = ab + (cd - ab) * sz;
    }
    if (pass === 0) {
      if (T.weatherAmp > 0) {
        // lutRead(LUT_TWO) of the two octaves.
        const x = (VN[0] + 0.5 * VN[1]) / 1.5;
        const lb2 = LUT_TWO * LUT_FLOATS;
        const t = Math.min(LUT_N, Math.max(0, ((x - MAP_LUTS[lb2]) / (MAP_LUTS[lb2 + 1] - MAP_LUTS[lb2])) * LUT_N));
        const i = Math.min(LUT_N - 1, Math.floor(t));
        const c0l = MAP_LUTS[lb2 + 2 + i];
        const u = c0l + (MAP_LUTS[lb2 + 3 + i] - c0l) * (t - i);
        K[K_DLEVEL] = T.weatherAmp * (1 - T.wetNarrow * wetNow) * (2 * u - 1);
        if (K[K_DLEVEL] < 0) K[K_DLEVEL] *= 1 - wetNow;
        K[K_LEVEL] += K[K_DLEVEL];
      }
      // The layer's cover at that level: its covers by level and its swing now (s5, s6), the line between the two whole
      // levels about it, carried on past levels 0 and 4 by their end segments (`coverLineAt`), clamped as a cover.
      const lv = K[K_LEVEL];
      const lo = Math.min(3, Math.max(0, Math.floor(lv)));
      const ca = stack[s + 20 + lo];
      // Pass 3, W2b part D (part B's checker, item 2): less the shift that holds the deck's mean over the field (s6.z,
      // `meanShiftInto`), so a deck's cover on average is its cover at the schedule's level.
      K[K_C0] = Math.min(1, Math.max(0, ca + (lv - lo) * (stack[s + 21 + lo] - ca) + stack[s + 25] - stack[s + 26]));
      // No cover here and no place forcing its weather: nothing to lay.
      if (!(K[K_C0] > 0) && frame.regionCount === 0) {
        emptyTexel(out);
        out.level = lv;
        return;
      }
    }
  }
  const level = K[K_LEVEL];
  const dLevel = K[K_DLEVEL];
  const c0 = K[K_C0];
  const edge = stack[s + 3];
  const texel = plan[o + 18];
  const TV = CLOUD_TYPE_VEC4 * 4;
  const t0 = stack[s + 4];
  const t1 = stack[s + 5];
  const t2 = stack[s + 6];
  // The mix and the weights (fq 0), then the sheet's noise where the layer is not wholly cells (fq 1): `fbm`, ranked.
  K[K_MIX] = 0;
  K[K_CELLS] = 0;
  K[K_SHEET] = 0;
  for (let fq = 0; fq < 2; fq++) {
    const run = fq === 0 ? count > 1 : K[K_CELLS] < 1;
    if (run) {
      const step = fq === 0 ? plan[o + 16] : plan[o + 3];
      const b0 = fq === 0 ? o + 12 : o + 8;
      const iwx = plan[b0];
      const gx = plan[b0 + 1] + tx * step;
      const iwz = plan[b0 + 2];
      const gz = plan[b0 + 3] + tz * step;
      const octaves = fq === 0 ? MIX_OCTAVES : SHEET_OCTAVES;
      const first = fq === 0 ? 5 : 1;
      K[K_SUM] = 0;
      K[K_NORM] = 0;
      for (let k = 0; k < octaves; k++) {
        const amp = OCT_AMP[k];
        const scale = OCT_SCALE[k];
        const ux = gx * scale;
        const uz = gz * scale;
        const fx = Math.floor(ux);
        const fz = Math.floor(uz);
        const ix = ((iwx << k) + fx) & 0xffff;
        const iz = ((iwz << k) + fz) & 0xffff;
        const ss = (Math.imul((((seed & 0xffffff) * 16 + first + k) >>> 0) | 0, 747796405) + 2891336453) >>> 0;
        const sw = Math.imul(((ss >>> ((ss >>> 28) + 4)) ^ ss) | 0, 277803737) >>> 0;
        const salt = ((sw >>> 22) ^ sw) >>> 0;
        const ix1 = (ix + 1) & 0xffff;
        const iz1 = (iz + 1) & 0xffff;
        for (let cn = 0; cn < 4; cn++) {
          const cx = (cn & 1) === 0 ? ix : ix1;
          const cz = (cn & 2) === 0 ? iz : iz1;
          const hs = (Math.imul(((((cx & 0xffff) | ((cz & 0xffff) << 16)) >>> 0) ^ salt) | 0, 747796405) + 2891336453) >>> 0;
          const hw = Math.imul(((hs >>> ((hs >>> 28) + 4)) ^ hs) | 0, 277803737) >>> 0;
          CR[cn] = (((hw >>> 22) ^ hw) >>> 8) / 16777216;
        }
        const ffx = ux - fx;
        const ffz = uz - fz;
        const sx = ffx * ffx * (3 - 2 * ffx);
        const sz = ffz * ffz * (3 - 2 * ffz);
        const ab = CR[0] + (CR[1] - CR[0]) * sx;
        const cd = CR[2] + (CR[3] - CR[2]) * sx;
        K[K_SUM] += amp * (ab + (cd - ab) * sz);
        K[K_NORM] += amp;
      }
      if (fq === 0) K[K_MIX] = Math.min(1, Math.max(0, (K[K_SUM] / K[K_NORM] - 0.5) * T.mixContrast + 0.5));
      else {
        // Pass 3, W2b part D (part B's checker, item 1): the sheet ranked through its table (`LUT_SHEET`, `lutRead` in line),
        // held `RANK_END` inside its ends, so its cut gives nothing as the local cover goes to nought at every place.
        const lb5 = LUT_SHEET * LUT_FLOATS;
        const t = Math.min(LUT_N, Math.max(0, ((K[K_SUM] / K[K_NORM] - MAP_LUTS[lb5]) / (MAP_LUTS[lb5 + 1] - MAP_LUTS[lb5])) * LUT_N));
        const i = Math.min(LUT_N - 1, Math.floor(t));
        const c0l = MAP_LUTS[lb5 + 2 + i];
        K[K_SHEET] = RANK_END + (1 - 2 * RANK_END) * (c0l + (MAP_LUTS[lb5 + 3 + i] - c0l) * (t - i));
      }
    }
    if (fq === 0) {
      // mixWeights, into the kept weights (a Float32Array, as before: each weight is a single's). Pass 3, W2b part D (part B's
      // checker, item 3): the cuts at the level the weather field gives the place (the layer's cuts by whole level, s7 to s9),
      // so a far place the field raises holds the types of its own weather, the types' mix by place; the weights' type
      // coordinate (`mixCodeOf`) is what the map stores for the march.
      const m = K[K_MIX];
      const lc = Math.min(4, Math.max(0, K[K_LEVEL]));
      const kl = Math.min(3, Math.floor(lc));
      const a0 = stack[s + 28 + kl];
      const a1 = stack[s + 33 + kl];
      K[K_CUT0] = a0 + (lc - kl) * (stack[s + 29 + kl] - a0);
      K[K_CUT1] = a1 + (lc - kl) * (stack[s + 34 + kl] - a1);
      if (count <= 1) {
        wScratch[0] = 1;
        wScratch[1] = 0;
        wScratch[2] = 0;
      } else {
        const soft = stack[s + 10];
        const sf = Math.max(soft, 1e-4);
        const a = Math.min(1, Math.max(0, (m - (K[K_CUT0] - sf)) / (2 * sf)));
        const w1 = a * a * (3 - 2 * a);
        if (count === 2) {
          wScratch[0] = 1 - w1;
          wScratch[1] = w1;
          wScratch[2] = 0;
        } else {
          const b = Math.min(1, Math.max(0, (m - (K[K_CUT1] - sf)) / (2 * sf)));
          const w2 = b * b * (3 - 2 * b);
          wScratch[0] = 1 - w1;
          wScratch[1] = w1 - w2;
          wScratch[2] = w2;
        }
      }
      K[K_TAU] = 0.5 * wScratch[1] + wScratch[2];
      K[K_CELLS] = wScratch[0] * types[t0 * TV + 4] + wScratch[1] * types[t1 * TV + 4] + wScratch[2] * types[t2 * TV + 4];
      K[K_WETSHARE] = wScratch[0] * types[t0 * TV + 9] + wScratch[1] * types[t1 * TV + 9] + wScratch[2] * types[t2 * TV + 9];
      // The W2b fixer (part C's checker, item 4): the storm types' weight here, what widens the towers' spots (`towerStorm`).
      K[K_STORM] = (t0 === STORM_TYPE_A || t0 === STORM_TYPE_B ? wScratch[0] : 0) + (t1 === STORM_TYPE_A || t1 === STORM_TYPE_B ? wScratch[1] : 0) + (t2 === STORM_TYPE_A || t2 === STORM_TYPE_B ? wScratch[2] : 0);
      // And (item 2) the deck's sheet rain at this level: each type's share of the deck at the place's level (its cuts' steps:
      // the mix is near-uniform) times the wetness of its sheet part (`wet` times one less its shower share), and the steady share.
      const q0 = types[t0 * TV + 9] * (1 - Math.min(1, Math.max(0, 2 * types[t0 * TV + 4] - 1)));
      const q1 = types[t1 * TV + 9] * (1 - Math.min(1, Math.max(0, 2 * types[t1 * TV + 4] - 1)));
      const q2 = types[t2 * TV + 9] * (1 - Math.min(1, Math.max(0, 2 * types[t2 * TV + 4] - 1)));
      const p0 = K[K_CUT0];
      const p1 = K[K_CUT1] - K[K_CUT0];
      const p2 = 1 - K[K_CUT1];
      K[K_DECK] = p0 * q0 + p1 * q1 + p2 * q2;
      K[K_DECKST] = (types[t0 * TV + 9] >= STEADY_WET ? p0 * q0 : 0) + (types[t1 * TV + 9] >= STEADY_WET ? p1 * q1 : 0) + (types[t2 * TV + 9] >= STEADY_WET ? p2 * q2 : 0);
      // Pass 3, W2b fix 2 (the realism checker's defect 2): the share of the deck at the place's level that is a sheet (each type's
      // sheet part, one less its shower share: nimbostratus, stratus, stratocumulus, the veils), what `gapFade` closes on a wet day;
      // the rest is heaps, towers and storms, whose showers keep their gaps.
      K[K_SHEETDECK] =
        p0 * (1 - Math.min(1, Math.max(0, 2 * types[t0 * TV + 4] - 1))) +
        p1 * (1 - Math.min(1, Math.max(0, 2 * types[t1 * TV + 4] - 1))) +
        p2 * (1 - Math.min(1, Math.max(0, 2 * types[t2 * TV + 4] - 1)));
    }
  }
  const m = K[K_MIX];
  const cells = K[K_CELLS];
  const wetShare = K[K_WETSHARE];
  // The group's living noise (`livingNoise` on its lattice, the group's life clock) and, for a heap layer, the peak field
  // (`peaks`, the 3 × 3 at its proven floor, the heaps' life clock): `living`'s rational quarter circle in line in each.
  K[K_PEAK] = 0;
  K[K_SEAM] = 1;
  for (let lq = 0; lq < 2; lq++) {
    if (lq === 1 && !(cells > 0)) continue;
    const k = lq === 0 ? LAT.group : LAT.peaks;
    const c = o + (RING_LAT0 + k) * 4;
    const sp = o + RING_STEP0 * 4 + k * 2;
    const la = plan[sp];
    const lb = plan[sp + 1];
    const gu = plan[c + 1] + tx * la - tz * lb;
    const gv = plan[c + 3] + tx * lb + tz * la;
    const fu = Math.floor(gu);
    const fv = Math.floor(gv);
    const ix = (plan[c] + fu) & 0xffff;
    const iz = (plan[c + 2] + fv) & 0xffff;
    const fx = gu - fu;
    const fz = gv - fv;
    const ss = (Math.imul((((seed & 0xffffff) * 16 + LAYOUT_SALT0 + (lq === 0 ? LAYOUT_N.group : LAYOUT_N.peaks)) >>> 0) | 0, 747796405) + 2891336453) >>> 0;
    const sw = Math.imul(((ss >>> ((ss >>> 28) + 4)) ^ ss) | 0, 277803737) >>> 0;
    const salt = ((sw >>> 22) ^ sw) >>> 0;
    const LI = lq === 0 ? frame.groupI : frame.lifeI;
    const LF = lq === 0 ? frame.groupF : frame.lifeF;
    const jit = T.peakJitter;
    const fall = T.peakFall;
    const dd = 1 + (1 - jit) / 2;
    K[K_BEST] = 0.5 + 0.5 * Math.SQRT2 - fall * dd * dd;
    // Pass 3, W2b part D (part B's checker, item 6): the next highest cone, held at the same floor (so it too is exact: any cone
    // outside the 3 × 3 stands under the floor everywhere in the middle square).
    K[K_BEST2] = K[K_BEST];
    // The shape proof's preparation: the highest cone's apex and hash, from the floor and no heap.
    K[K_APEX] = K[K_BEST];
    K[K_HASH] = 0;
    const n = lq === 0 ? 4 : 9;
    for (let j = 0; j < n; j++) {
      // The group: the four corners (ix, iz), (ix1, iz), (ix, iz1), (ix1, iz1). The peaks: dx, dz from −1 to 1, x fastest.
      const dx = lq === 0 ? j & 1 : (j % 3) - 1;
      const dz = lq === 0 ? j >> 1 : ((j / 3) | 0) - 1;
      const cx = (ix + dx) & 0xffff;
      const cz = (iz + dz) & 0xffff;
      const hs = (Math.imul(((((cx & 0xffff) | ((cz & 0xffff) << 16)) >>> 0) ^ salt) | 0, 747796405) + 2891336453) >>> 0;
      const hw = Math.imul(((hs >>> ((hs >>> 28) + 4)) ^ hs) | 0, 277803737) >>> 0;
      const h = ((hw >>> 22) ^ hw) >>> 0;
      // living(h, LI, LF, phase): the group's phase is the hash's unit, a peak's its high 16 bits.
      const ph = LF + (lq === 0 ? (h >>> 8) / 16777216 : (h >>> 16) * (1 / 65536));
      const pf = Math.floor(ph);
      const e = (LI + pf) & 0xffff;
      const f = ph - pf;
      const as = (Math.imul(((h + e) >>> 0) | 0, 747796405) + 2891336453) >>> 0;
      const aw = Math.imul(((as >>> ((as >>> 28) + 4)) ^ as) | 0, 277803737) >>> 0;
      const ua = (((aw >>> 22) ^ aw) >>> 8) / 16777216;
      const bs = (Math.imul(((h + e + 1) >>> 0) | 0, 747796405) + 2891336453) >>> 0;
      const bw = Math.imul(((bs >>> ((bs >>> 28) + 4)) ^ bs) | 0, 277803737) >>> 0;
      const ub = (((bw >>> 22) ^ bw) >>> 8) / 16777216;
      const f2 = f * f;
      const d = 1 / (1 + f2);
      const hgt = 0.5 + (ua - 0.5) * (1 - f2) * d + (ub - 0.5) * 2 * f * d;
      if (lq === 0) CR[j] = hgt;
      else {
        const px = dx + 0.5 + ((h & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
        const pz = dz + 0.5 + (((h >>> 8) & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
        const ddx = fx - px;
        const ddz = fz - pz;
        const cone = hgt - fall * (ddx * ddx + ddz * ddz);
        K[K_BEST2] = Math.max(K[K_BEST2], Math.min(K[K_BEST], cone));
        K[K_BEST] = Math.max(K[K_BEST], cone);
        // The shape proof's preparation: whose apex and hash the highest is (`peaksApexInto`'s rule, read off the highest just
        // written: this cone where it took the highest's place).
        const isA = K[K_BEST] === cone;
        K[K_APEX] = isA ? hgt : K[K_APEX];
        K[K_HASH] = isA ? h : K[K_HASH];
      }
    }
    if (lq === 0) {
      const sx = fx * fx * (3 - 2 * fx);
      const sz = fz * fz * (3 - 2 * fz);
      const ab = CR[0] + (CR[1] - CR[0]) * sx;
      const cd = CR[2] + (CR[3] - CR[2]) * sx;
      K[K_GROUP] = ab + (cd - ab) * sz;
    } else {
      K[K_PEAK] = K[K_BEST];
      // The crease: a top's share kept at a place from how far its own heap's cone stands over the next (nought on the seam
      // between two heaps of one mass, eased to whole over `creaseWidth`).
      const cw = Math.min(1, Math.max(0, (K[K_BEST] - K[K_BEST2]) / Math.max(T.creaseWidth, 1e-4)));
      K[K_CREASE] = 1 - T.heapCrease * (1 - cw * cw * (3 - 2 * cw));
      K[K_SEAM] = cw;
      K[K_PGU] = gu;
      K[K_PGV] = gv;
      K[K_PIW] = plan[c];
      K[K_PIVW] = plan[c + 2];
    }
  }
  // The rank tables (`lutRead`): the region's two octaves, the field, the group, the heaps (peaks and their rough octave),
  // the towers' spots and the bases.
  LX[0] = (VN[2] + 0.5 * VN[3]) / 1.5;
  LX[1] = VN[4];
  LX[2] = K[K_GROUP];
  LX[3] = K[K_PEAK] + T.heapRough * (VN[5] - 0.5);
  LX[4] = VN[6];
  LX[5] = VN[7];
  for (let r = 0; r < 6; r++) {
    const lb2 = LUT_OF[r] * LUT_FLOATS;
    const t = Math.min(LUT_N, Math.max(0, ((LX[r] - MAP_LUTS[lb2]) / (MAP_LUTS[lb2 + 1] - MAP_LUTS[lb2])) * LUT_N));
    const i = Math.min(LUT_N - 1, Math.floor(t));
    const c0l = MAP_LUTS[lb2 + 2 + i];
    LU[r] = c0l + (MAP_LUTS[lb2 + 3 + i] - c0l) * (t - i);
  }
  // 2. The region (two octaves, ranked): a share of it clear on a fair day, its contrast fading with the wetness (`regionSplit`:
  //    a cover already whole or none is itself, the room ramped below a half, the rest above).
  //    Pass 3, W2b fix 2: faded by the deck's sheet share at the place (`K_SHEETDECK`), so a rain deck closes as before while a
  //    showery deck of heaps keeps its regions and fields and shines between its showers (`gapShowers` of the fade it takes too).
  const fade = 1 - T.gapFade * wetNow * (T.gapShowers + (1 - T.gapShowers) * K[K_SHEETDECK]);
  const U1 = LU[0];
  K[K_C1] = c0;
  if (c0 < 1 && c0 > 0) {
    const kr = T.regionK * fade;
    const z = T.regionClear;
    if (c0 <= 0.5) {
      const ze = Math.min(z, 1 - 2 * c0);
      const t = (U1 - ze) / (1 - ze);
      K[K_C1] = (1 - kr) * c0 + kr * (((2 * c0) / (1 - ze)) * Math.max(t, 0));
    } else K[K_C1] = (1 - kr) * c0 + kr * (2 * c0 - 1 + (2 - 2 * c0) * U1);
  }
  // 3. Pass 3, W2b part D (the brief's item 5): the ground's say, where a ground was made (the plan's r1.z over nought): more
  //    cloud over high ground and on the slopes facing the layer's wind, less in the lee of high ground upwind, a share of the
  //    room either way (so a full deck stays full and a clear layer clear; a rise scales with the layer's own cover here, so the
  //    hills grow heaps in a cleared region). Three reads of the ground's grid, each the four poles round the place and a lerp,
  //    the place clamped to the grid (`cloudGround.ts`' `groundAt`, the card's `groundN`), in the world's frame: the ground
  //    does not drift with the clouds.
  //    The W2b fixer (part D's checker, items 1 to 3): the cover's terms read the smoothed grid (`groundSmooth`, the bases the bare
  //    one), each term faded by its read places' edge weights (`groundEdgeOf`: nought past the grid, so no slope is made at its
  //    edge and no lee is read from past it), and the rise takes its room by the cover here as the fall does (`orogRoom` 1).
  const c1 = K[K_C1];
  K[K_DTER] = 0;
  K[K_HREL] = 0;
  if (plan[o + 6] > 0) {
    const G = CLOUD_GROUND;
    const D = G.data;
    const S = G.smooth;
    const last = G.n - 1;
    const upw = o + RING_UPWIND * 4;
    for (let g = 0; g < 3; g++) {
      const gu = plan[o + 4] + tx * plan[o + 6] + (g === 0 ? 0 : plan[upw + (g - 1) * 2]);
      const gv = plan[o + 5] + tz * plan[o + 6] + (g === 0 ? 0 : plan[upw + (g - 1) * 2 + 1]);
      // groundEdgeOf, in line.
      const ec = Math.min(1, Math.max(0, Math.min(gu, gv, last - gu, last - gv) / GROUND_FADE));
      GW[g] = ec * ec * (3 - 2 * ec);
      const u = Math.min(last, Math.max(0, gu));
      const v = Math.min(last, Math.max(0, gv));
      const i = Math.min(last - 1, Math.floor(u));
      const j = Math.min(last - 1, Math.floor(v));
      const fu = u - i;
      const fv = v - j;
      const ga = D[j * GROUND_N + i];
      const gb = D[j * GROUND_N + i + 1];
      const gc = D[(j + 1) * GROUND_N + i];
      const gd = D[(j + 1) * GROUND_N + i + 1];
      const gab = ga + (gb - ga) * fu;
      GH[g] = gab + (gc + (gd - gc) * fu - gab) * fv;
      const sa = S[j * GROUND_N + i];
      const sb = S[j * GROUND_N + i + 1];
      const sc = S[(j + 1) * GROUND_N + i];
      const sd = S[(j + 1) * GROUND_N + i + 1];
      const sab = sa + (sb - sa) * fu;
      GS[g] = sab + (sc + (sd - sc) * fu - sab) * fv;
    }
    const href = frame.groundY;
    K[K_HREL] = (GH[0] - href) * GW[0];
    // The ground's say follows the clouds' one scale (`packMapTune`'s t12 the same): the slope over the scale times its reach,
    // the height that counts as high the scale times its own. The rise under a base (K_HREL) is the terrain's own, a share of it.
    const slope = (GS[0] - GS[1]) / (CLOUD_SCALE[0] * T.slopeReach * T.slopeRef);
    const high = (GS[0] - href) / (CLOUD_SCALE[0] * T.hScale);
    const lee = (GS[2] - GS[0]) / (CLOUD_SCALE[0] * T.hScale);
    K[K_DTER] = GW[0] * (T.orogHigh * Math.min(1, Math.max(-1, high)) + T.orogWind * GW[1] * Math.min(1, Math.max(-1, slope)) - T.orogLee * GW[2] * Math.min(1, Math.max(0, lee)));
    const dter = K[K_DTER];
    const room = Math.min(c1, 1 - c1) + (1 - T.orogRoom) * (Math.min(c0, 1 - c1) - Math.min(c1, 1 - c1));
    K[K_C1] = Math.min(1, Math.max(0, c1 + 2 * Math.max(dter, 0) * room + 2 * Math.min(dter, 0) * Math.min(c1, 1 - c1)));
  }
  const c1g = K[K_C1];
  // 4. The field and the living group, each moving the cover by a uniform rank, a share of the room to the nearer end (`spread`).
  const c2 = c1g + T.fieldK * fade * (2 * LU[1] - 1) * Math.min(c1g, 1 - c1g);
  K[K_C2] = c2;
  const U3 = LU[2];
  const c3 = c2 + T.groupK * (2 * U3 - 1) * Math.min(c2, 1 - c2);
  // 5 to 7. The heaps: the peak field and its rough octave at twice its frequency, ranked, cut at one less the local cover over
  //    a band centred on the cut and no wider than the room either side (so the soft cover's mean is the local cover); the
  //    core's depth; the tower factor (the top share of a ranked spot noise, more where the group is dense and where the
  //    weather field raises the level, smooth in every input); the top, the ordinary share domed by the core times the tower.
  K[K_CC] = 0;
  K[K_TOP] = 1;
  K[K_CORE] = 0;
  K[K_TOWER] = 0;
  K[K_TSOFT] = 0;
  K[K_US] = 0;
  K[K_ED] = 0;
  if (cells > 0) {
    // Pass 3, W2b part D (part B's checker, item 1): the heaps' rank held `RANK_END` inside its ends (the table reads a value
    // past its most as exactly one, which passed a cut shrunk to nothing: specks popping to full cover as a cover left nought).
    const US = RANK_END + (1 - 2 * RANK_END) * LU[3];
    const th = 1 - c3;
    const ed = Math.min(T.heapEdge, c3, 1 - c3);
    K[K_US] = US;
    K[K_ED] = ed;
    if (c3 >= 1) K[K_CC] = 1;
    else if (ed > 1e-6) {
      const x = Math.min(1, Math.max(0, (US - (th - ed)) / (2 * ed)));
      K[K_CC] = x * x * (3 - 2 * x);
    } else K[K_CC] = US > th ? 1 : 0;
    K[K_CORE] = Math.min(1, Math.max(0, (US - th) / Math.max(1 - th, 1e-4)));
    const core = K[K_CORE];
    const Ut = LU[4];
    // Part D: the ground's lift widens the towers' spots too (`orogTower`), so the windward high ground holds more towers.
    // The W2b fixer (part C's checker, item 4): and a storm type's weight here (`towerStorm`), so a cumulonimbus deck stands as towers.
    const ts = Math.min(1, Math.max(1e-4, T.towerShare * (1 + T.towerCluster * (2 * U3 - 1)) + T.towerStorm * K[K_STORM] + T.weatherTower * Math.max(dLevel, 0) + T.orogTower * Math.max(K[K_DTER], 0)));
    K[K_TOWER] = Math.sqrt(Math.min(1, Math.max(0, (Ut - (1 - ts)) / ts)));
    // The role swap: the same spot eased over its edge for the cut's column (a smoothstep of its rank, never the root's wall).
    const tsx = Math.min(1, Math.max(0, (Ut - (1 - ts)) / ts));
    K[K_TSOFT] = tsx * tsx * (3 - 2 * tsx);
    // Part D (part B's checker, item 6): each heap of a merged mass its own top, dipping toward the seam with the next (`K_CREASE`).
    K[K_TOP] = Math.min(1, T.restShare * (T.topLow + (1 - T.topLow) * Math.sqrt(core)) * (1 + T.towerGain * K[K_TOWER]) * K[K_CREASE]);
    // The look wave, round 1: the turrets, a value noise of four to a square on the heaps' own lattice, each at its own height.
    if (T.cellTurrets > 0) {
      const ux = K[K_PGU] * (1 << TURRET_SHIFT);
      const uz = K[K_PGV] * (1 << TURRET_SHIFT);
      const tfx = Math.floor(ux);
      const tfz = Math.floor(uz);
      const tix = ((K[K_PIW] << TURRET_SHIFT) + tfx) & 0xffff;
      const tiz = ((K[K_PIVW] << TURRET_SHIFT) + tfz) & 0xffff;
      const ss = (Math.imul((((seed & 0xffffff) * 16 + SALT_TURRETS) >>> 0) | 0, 747796405) + 2891336453) >>> 0;
      const sw = Math.imul(((ss >>> ((ss >>> 28) + 4)) ^ ss) | 0, 277803737) >>> 0;
      const salt = ((sw >>> 22) ^ sw) >>> 0;
      const ix1 = (tix + 1) & 0xffff;
      const iz1 = (tiz + 1) & 0xffff;
      for (let cn = 0; cn < 4; cn++) {
        const cx = (cn & 1) === 0 ? tix : ix1;
        const cz = (cn & 2) === 0 ? tiz : iz1;
        const hs = (Math.imul(((((cx & 0xffff) | ((cz & 0xffff) << 16)) >>> 0) ^ salt) | 0, 747796405) + 2891336453) >>> 0;
        const hw = Math.imul(((hs >>> ((hs >>> 28) + 4)) ^ hs) | 0, 277803737) >>> 0;
        CR[cn] = (((hw >>> 22) ^ hw) >>> 8) / 16777216;
      }
      const fx = ux - tfx;
      const fz = uz - tfz;
      const sx = fx * fx * (3 - 2 * fx);
      const sz = fz * fz * (3 - 2 * fz);
      const ab = CR[0] + (CR[1] - CR[0]) * sx;
      const cd = CR[2] + (CR[3] - CR[2]) * sx;
      K[K_TOP] = K[K_TOP] * (1 - T.cellTurrets * (ab + (cd - ab) * sz));
    }
  }
  const core = K[K_CORE];
  const tower = K[K_TOWER];
  // 8. The base, metres about the layer's: the group's own (slow over a few km, so neighbours agree) and the region's (lower
  //    where the region is cloudier: moister air condenses lower).
  //    Part D: and a share of the ground's rise under it (`baseTerrain`), nought where no ground was made. (A layer measured over
  //    the ground, `overGround`, took the rest of that rise by its share; written for pass 5's fog and set by no world, it was
  //    removed in the shape rebuild's step 2, its slot s6.w free.)
  const Ub = LU[5];
  // Step 2's part A: the spread is cloud metres, the ground's rise the world's (`cloudScale.ts`; `packMapTune`'s t7.x the same).
  const base = CLOUD_SCALE[0] * T.baseSpread * (T.baseGroup * (2 * Ub - 1) - (1 - T.baseGroup) * (2 * U1 - 1)) + T.baseTerrain * K[K_HREL];
  // The continuous sheet for the stratiform weights, cut at the cascade's local cover over a band centred on the cut (wave
  // 1's `(1 − c)(1 + 2w) − w` lost about w of cover where the cover was small).
  K[K_CS] = 0;
  K[K_WD] = 0;
  if (cells < 1) {
    const w = Math.min(T.edgeMin + T.edgeSpan * edge, c3, 1 - c3);
    const th = 1 - c3;
    K[K_WD] = w;
    if (c3 >= 1) K[K_CS] = 1;
    else if (w > 1e-6) {
      const x = Math.min(1, Math.max(0, (K[K_SHEET] - (th - w)) / (2 * w)));
      K[K_CS] = x * x * (3 - 2 * x);
    } else K[K_CS] = K[K_SHEET] > th ? 1 : 0;
  }
  const cs = K[K_CS];
  K[K_COV] = cs + (K[K_CC] - cs) * cells;
  K[K_COVPRE] = K[K_COV];
  const top = 1 + (K[K_TOP] - 1) * cells;
  // 9. Part C (item 4b): the rain rate here, from the column above: how wet its types are (each type's `wet` by its weight
  //    here), how covered, how thick (its column over `rainDepth`) and how wet the level here is (`wetFrom` to `wetFull` at the
  //    level the weather field gives the place, never the schedule's alone), a cellular type's share (`showeryOf`) falling only
  //    from its heaps' cores (`rainCore`) and harder from a tower (`rainTower`): showers come and go with each heap's drift and
  //    its life. A sheet's share falls evenly under its cover: steady from a wet type, drizzle from one that rains little.
  const ta = t0 * TV;
  const tb = t1 * TV;
  const tc = t2 * TV;
  const sha = Math.min(1, Math.max(0, 2 * types[ta + 4] - 1));
  const shb = Math.min(1, Math.max(0, 2 * types[tb + 4] - 1));
  const shc = Math.min(1, Math.max(0, 2 * types[tc + 4] - 1));
  const wea = wScratch[0] * types[ta + 9];
  const web = wScratch[1] * types[tb + 9];
  const wec = wScratch[2] * types[tc + 9];
  const showerWet = wea * sha + web * shb + wec * shc;
  const sheetWet = wetShare - showerWet;
  const wetSpan = Math.max(T.wetFull - T.wetFrom, 0.01);
  const wlc = Math.min(1, Math.max(0, (level - T.wetFrom) / wetSpan));
  // The W2b fixer (part C's checker, item 1): the larger of the ramp and the world's own rows' say (`rowsWet`, whole at each level
  // whose rows rain or snow, eased between whole levels by the level here).
  const rl = Math.min(4, Math.max(0, level));
  const rk0 = Math.min(3, Math.floor(rl));
  const rf = rl - rk0;
  const rw0 = frame.rowsWet[rk0];
  const rwl = rw0 + (frame.rowsWet[rk0 + 1] - rw0) * rf * rf * (3 - 2 * rf);
  const wl = Math.max(wlc * wlc * (3 - 2 * wlc), rwl);
  // The one model: the place's wetness the cut reads, the rain rate's own wetness term (how wet its types are here, at least the
  // deck's sheet rain at its level, times how wet the level here is), before the cover, the heap's core and the column's depth take
  // their share: a storm cloud's types rain wherever the cut draws them, not only under ours' cores.
  K[K_WETP] = wl * Math.max(wetShare, T.rainEmbed * K[K_DECK]);
  const dk = Math.min(1, Math.max(0, (top * (stack[s + 1] - stack[s])) / Math.max(CLOUD_SCALE[0] * T.rainDepth, 1)));
  const ckc = Math.min(1, Math.max(0, (core - T.rainCore) / Math.max(1 - T.rainCore, 1e-4)));
  const ck = ckc * ckc * (3 - 2 * ckc) * (1 + T.rainTower * tower);
  const rk = K[K_COV] * wl * dk;
  // The W2b fixer (part C's checker, item 2): a place rains at least the deck's sheet rain at its level (`rainEmbed`), so the fair
  // heaps the mix lays inside a raining deck rain with it; what that adds is the deck's kind (steady, or drizzle).
  const own = sheetWet + showerWet * ck;
  const emb = T.rainEmbed * K[K_DECK];
  const extra = Math.max(0, emb - own);
  K[K_WET] = rk * (own + extra);
  // The kinds, the twin's alone (the card writes their sum): showers, and the sheet's share split by its types' wetness.
  const steadyWet = (types[ta + 9] >= STEADY_WET ? wea * (1 - sha) : 0) + (types[tb + 9] >= STEADY_WET ? web * (1 - shb) : 0) + (types[tc + 9] >= STEADY_WET ? wec * (1 - shc) : 0);
  K[K_DECKST] = K[K_DECK] > 1e-9 ? K[K_DECKST] / K[K_DECK] : 0;
  const stShare = K[K_DECKST];
  K[K_SHOWER] = rk * showerWet * ck;
  K[K_STEADY] = rk * (steadyWet + extra * stShare);
  K[K_DRIZZLE] = Math.max(0, rk * (sheetWet - steadyWet + extra * (1 - stShare)));
  // The role swap's fixer: the kinds the place would rain under a whole cloud of the cut's (ours' heaps' cover and core left out:
  // the core whole, so its own is its types' whole wetness), as shares of that whole rate; steady rain takes the rest.
  const extraW = Math.max(0, emb - wetShare);
  const fullW = Math.max(wetShare + extraW, 1e-12);
  K[K_CSH] = showerWet / fullW;
  K[K_CDR] = Math.max(0, sheetWet - steadyWet + extraW * (1 - stShare)) / fullW;
  // The regions: world-fixed, so a place forced to rain holds its rain clouds while the layer drifts over it.
  const rc = frame.regionCount;
  if (rc > 0) {
    // The texel's middle relative to the camera: (tx + 0.5) texels past the ring's centre corner, less the camera's own place
    // past that corner.
    const px = (tx + 0.5) * texel - plan[o];
    const pz = (tz + 0.5) * texel - plan[o + 1];
    const R = frame.regions;
    for (let r = 0; r < rc; r++) {
      const ddx = px - R[r * 4];
      const ddz = pz - R[r * 4 + 1];
      const dist = Math.sqrt(ddx * ddx + ddz * ddz);
      const rad = R[r * 4 + 2];
      const kind = R[r * 4 + 3];
      // smooth01, in line.
      const ra = rad - T.regionEdge;
      const rb = rad + T.regionEdge;
      const rt = Math.min(1, Math.max(0, (dist - ra) / (rb - ra)));
      const k = 1 - rt * rt * (3 - 2 * rt);
      if (!(k > 0)) continue;
      if (kind === REGION_DUST) {
        if (stack[s] < frame.groundY + CLOUD_SCALE[0] * T.regionDustBelow) {
          K[K_COV] = K[K_COV] * (1 - k * T.regionDustClear);
          K[K_WET] = K[K_WET] * (1 - k);
          K[K_WETP] = K[K_WETP] * (1 - k);
        }
      } else {
        const cov = K[K_COV];
        K[K_COV] = cov + k * (Math.max(cov, T.regionCover) - cov);
        const ws = Math.max(wetShare, T.regionWet);
        const wet = K[K_WET];
        K[K_WET] = wet + k * (Math.max(K[K_COV] * ws, wet) - wet);
        const wp = K[K_WETP];
        K[K_WETP] = wp + k * (Math.max(ws, wp) - wp);
      }
    }
  }
  // Part C: the numbers of a place eased to the empty texel's as its cover at the level comes to none (under `EMPTY_FROM` of
  // it, with no place forcing its weather), and the heaps' core and tower as their share comes to none (under `HEAP_FROM`):
  // where the card's singles and the twin's doubles fall either side of none (the early answer above, the heaps' branch), the
  // mix, base, top, core and tower no longer jump (part C's check on Naboo: 174 and 233 of 255 at a handful of such texels).
  const keep = frame.regionCount > 0 ? 1 : Math.min(1, c0 / EMPTY_FROM);
  const hk = keep * Math.min(1, cells / HEAP_FROM);
  out.cover = Math.min(1, Math.max(0, K[K_COV]));
  // Part D (part B's checker, item 3): the mix channel holds the weights' type coordinate at this place's own cuts (`mixCodeOf`).
  out.mix = K[K_TAU] * keep;
  out.wet = Math.min(1, Math.max(0, K[K_WET]));
  out.top = Math.min(1, Math.max(0, keep < 1 ? 1 + (top - 1) * keep : top));
  out.base = base * keep;
  out.core = core * hk;
  out.tower = tower * hk;
  out.level = level;
  // The kinds held to the rate as it stands: a place forced to rain adds steady rain, a dust storm or the clamp takes from each.
  const parts = K[K_SHOWER] + K[K_STEADY] + K[K_DRIZZLE];
  const rate = out.wet;
  if (rate > parts) K[K_STEADY] += rate - parts;
  else if (parts > 0) {
    const f = rate / parts;
    K[K_SHOWER] *= f;
    K[K_STEADY] *= f;
    K[K_DRIZZLE] *= f;
  }
  out.shower = K[K_SHOWER];
  out.steady = K[K_STEADY];
  out.drizzle = K[K_DRIZZLE];
  // The shape proof's preparation: what the third slice is worked from (`profileTexelInto`), every number the card's graph
  // works in its own variables beside the same lines. The types' column in the layer is `blendProfile`'s `reach`.
  out.heapRank = K[K_US];
  out.sheetRank = K[K_SHEET];
  out.cut = 1 - c3;
  out.heapBand = K[K_ED];
  out.sheetBand = K[K_WD];
  out.cells = cells;
  out.coverPre = Math.min(1, Math.max(0, K[K_COVPRE]));
  out.coverNoGroup = K[K_C2];
  // The towers' soft spot as the cut takes it: the heaps' share (as the tower's) and how cellular the types are here (a sheet never towers).
  out.towerSoft = K[K_TSOFT] * hk * Math.min(1, Math.max(0, cells));
  out.apexA = K[K_APEX];
  out.hashA = K[K_HASH];
  out.seam = K[K_SEAM];
  out.group = U3;
  // Step 3's part 3: a type's own column its thickness less p2.z (nought but for cumulonimbus's stand-in: `cloudStorm.ts`' `standInTypesInto`).
  out.reach = (wScratch[0] * (types[ta + 11] - types[ta + 10]) + wScratch[1] * (types[tb + 11] - types[tb + 10]) + wScratch[2] * (types[tc + 11] - types[tc + 10])) / Math.max(Math.max(types[ta + 11], types[tb + 11]), Math.max(types[tc + 11], 1));
  out.span = stack[s + 1] - stack[s];
  out.keep = keep;
  // The one model: the place's wetness (eased to the empty texel's as its cover at the level comes to none); the cut's other three
  // numbers are `profileTexelInto`'s (off the frame's path).
  out.wetPlace = Math.min(1, Math.max(0, K[K_WETP])) * keep;
  out.cutShower = Math.min(1, Math.max(0, K[K_CSH]));
  out.cutDrizzle = Math.min(1 - out.cutShower, Math.max(0, K[K_CDR]));
}

/**
 * The far ring's samples a texel, on its diagonal (-¼, ¼) and (¼, -¼): two, not four, since the far ring is read only past
 * 29 km where a texel is a few pixels, and four cost the map a third of its time (measured on the 5080: 0.041 of 0.065 ms).
 */
export const FAR_SAMPLES = 2;

/**
 * A texel's two slices as stored, 0 to 1, into `out` from `at` (eight numbers). Part C: the first (cover, mix, base by
 * `baseEncOf`, top), all the march reads, and the second (the rain rate, core, tower, level over four).
 */
function slicesInto(t: TexelOut, scale: number, out: Float64Array, at: number): void {
  out[at] = t.cover;
  out[at + 1] = t.mix;
  let b = 0.5 + (0.5 * t.base) / scale;
  b = b < 0 ? 0 : b > 1 ? 1 : b;
  out[at + 2] = b;
  out[at + 3] = t.top;
  out[at + 4] = t.wet;
  out[at + 5] = t.core;
  out[at + 6] = t.tower;
  // Part D (part B's checker, item 7): the level from −2 to 6 (`LEVEL_ENC_LO`, `LEVEL_ENC_SPAN`), the weather field's ends kept.
  const lv = (t.level - LEVEL_ENC_LO) / LEVEL_ENC_SPAN;
  out[at + 7] = lv < 0 ? 0 : lv > 1 ? 1 : lv;
  // The shape proof's preparation: the third slice (the graded cover, the per-cloud scale over `PROFILE_SCALE_ENC`, two spare
  // channels written nought), worked by `profileTexelInto` before this is called. The one model: that for a high layer (ours
  // draws it); for every other layer the cut's four (the local cover, the rank, the wetness, the towers' soft spot: the role swap's).
  if (t.high > 0.5) {
    out[at + 8] = t.grade;
    const sc = t.scale / PROFILE_SCALE_ENC;
    out[at + 9] = sc < 0 ? 0 : sc > 1 ? 1 : sc;
    out[at + 10] = 0;
    out[at + 11] = 0;
  } else {
    out[at + 8] = t.localCover;
    out[at + 9] = t.rankMix;
    // (Step 3's part 4: the larger of the place's wetness and a storm's there, as the card's rings write it; nought outside a storm layer.)
    out[at + 10] = Math.max(t.wetPlace, t.stormWet);
    out[at + 11] = t.towerCut;
  }
}

/**
 * A whole ring of one layer as the card stores it (RGBA8: each channel × 255 rounded), the far ring two samples a texel as
 * the card takes it; pass 3, W2b part B: its second slice into `out2` where handed. Part C: the first slice is (cover, mix,
 * base, top) and the second (rate, core, tower, level / 4) (`slicesInto`). The tests' and the check's; allocates its output.
 * The shape proof's preparation: the third slice (the graded cover, the per-cloud scale encoded, two spare) into `out3` where
 * handed (`profileTexelInto` worked at each sample only then, so the first two slices' callers pay nothing for it).
 */
export function evalRing(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, layer: number, ring: number, out?: Uint8Array, out2?: Uint8Array, out3?: Uint8Array): Uint8Array {
  const R = ring === 0 ? CLOUD_MAP_RINGS.near : CLOUD_MAP_RINGS.far;
  const N = R.size;
  const px = out ?? new Uint8Array(N * N * 4);
  const t = new TexelOut();
  const h = N / 2;
  const scale = frame.baseScale;
  const b2 = new Float64Array(12);
  const acc = new Float64Array(12);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      acc.fill(0);
      const samples = ring === 0 ? 1 : FAR_SAMPLES;
      for (let k = 0; k < samples; k++) {
        const sx = ring === 0 ? 0 : k === 0 ? -0.25 : 0.25;
        const sz = ring === 0 ? 0 : k === 0 ? 0.25 : -0.25;
        evalTexel(stack, types, plan, frame, T, layer, ring, i - h + sx, j - h + sz, t);
        // (Step 3's part 3: a storm layer's least allowance at the sample, which its third slice's cover takes.)
        if (out3) {
          texelLeastInto(stack, plan, layer, ring, i - h + sx, j - h + sz, t);
          profileTexelInto(t, T);
        }
        const wgt = ring === 0 ? 1 : 0.5;
        slicesInto(t, scale, b2, 0);
        for (let c = 0; c < 12; c++) acc[c] += b2[c] * wgt;
      }
      const o = (j * N + i) * 4;
      for (let c = 0; c < 4; c++) px[o + c] = Math.round(acc[c] * 255);
      if (out2) for (let c = 0; c < 4; c++) out2[o + c] = Math.round(acc[4 + c] * 255);
      if (out3) for (let c = 0; c < 4; c++) out3[o + c] = Math.round(acc[8 + c] * 255);
    }
  }
  return px;
}

/**
 * A ring's stored texels read as the card's linear sampler reads them, at a place relative to the camera (metres), into
 * `out` (four numbers 0 to 1). `rgba` one layer's ring (`evalRing`'s or a read-back), `plan` the frame's. Nought outside.
 */
export function sampleRing(rgba: Uint8Array, plan: Float64Array, layer: number, ring: number, relX: number, relZ: number, out: Float64Array): void {
  const R = ring === 0 ? CLOUD_MAP_RINGS.near : CLOUD_MAP_RINGS.far;
  const N = R.size;
  const o = (layer * 2 + ring) * RING_FLOATS;
  const u = ((relX + plan[o]) / R.span + 0.5) * N - 0.5;
  const v = ((relZ + plan[o + 1]) / R.span + 0.5) * N - 0.5;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fu = u - i0;
  const fv = v - j0;
  for (let c = 0; c < 4; c++) out[c] = 0;
  if (i0 < -1 || j0 < -1 || i0 > N - 1 || j0 > N - 1) return;
  for (let c = 0; c < 4; c++) {
    const at = (i: number, j: number): number => {
      const ii = i < 0 ? 0 : i > N - 1 ? N - 1 : i;
      const jj = j < 0 ? 0 : j > N - 1 ? N - 1 : j;
      return rgba[(jj * N + ii) * 4 + c] / 255;
    };
    const a = at(i0, j0);
    const b = at(i0 + 1, j0);
    const d = at(i0, j0 + 1);
    const e = at(i0 + 1, j0 + 1);
    out[c] = (a + (b - a) * fu) * (1 - fv) + (d + (e - d) * fu) * fv;
  }
}

/**
 * The shape proof's preparation: the third slice's two numbers at a texel `evalTexel` has just written (`t`, the twin's), into
 * its `grade` and `scale`: the graded cover and the per-cloud density scale, by `cloudProfile.ts`' `mapGradeOf` and
 * `mapScaleOf` over numbers, the very functions the card's graph calls over nodes. The heaps' two apexes are ranked through the
 * heap table as their rank is, and each heap's own draw is its hash drawn again (`PROFILE_SPREAD_SALT`). Off the frame's path
 * (the rain's read at the camera never asks for it): `evalRing` and the tests call it.
 */
export function profileTexelInto(t: TexelOut, T: CloudMapTune): void {
  const S = PROFILE_IN;
  S.heapRank = t.heapRank;
  S.sheetRank = t.sheetRank;
  S.cut = t.cut;
  S.heapBand = t.heapBand;
  S.sheetBand = t.sheetBand;
  S.cells = t.cells;
  S.coverPre = t.coverPre;
  S.cover = t.cover;
  S.rankA = RANK_END + (1 - 2 * RANK_END) * lutRead(MAP_LUTS, LUT_HEAP, t.apexA);
  S.unitA = unit(pcg((t.hashA ^ PROFILE_SPREAD_SALT) >>> 0));
  S.seam = t.seam;
  S.group = t.group;
  S.top = t.top;
  S.reach = t.reach;
  S.span = t.span;
  S.wet = t.wet;
  S.keep = t.keep;
  profileMapLookInto(T, PROFILE_MAP_LOOK);
  t.grade = mapGradeOf(SHAPE_NUM, S, PROFILE_MAP_LOOK);
  t.scale = mapScaleOf(SHAPE_NUM, S, PROFILE_MAP_LOOK);
  cutTexelInto(t, T, S.rankA);
}

/**
 * Step 3's part 2 (the storms' potential, `cloudStormTable.ts`): the world-fixed weather field's level offset at a place in the field's
 * own frame (world metres less the one wind aloft's drift at the scale: the frame `planRings` lays the field's two lattices in), read
 * with the wetness of the level it is read for, as `evalTexel` reads it (its item 1: the two octaves on their rotated lattices, the
 * world's seed's salts, ranked to uniform through `LUT_TWO`, narrowed by `wetNarrow` on a wet day and its downward half taken in by one
 * less the wetness), from the place itself rather than a ring's corner (the same field: `cloudStorms.test.ts` holds the two together).
 * In: `FIELD_IN` (x, z, the wetness, the world's seed); out: `FIELD_AT[0]`, levels. Fields read, no number across a call; allocates nothing.
 */
export const FIELD_IN = new Float64Array(4);
export const FIELD_AT = new Float64Array(1);
const FIELD_VN = new Float64Array(2);
const FIELD_CR = new Float64Array(4);
export function weatherFieldKept(T: CloudMapTune): void {
  FIELD_AT[0] = 0;
  if (!(T.weatherAmp > 0)) return;
  const px = FIELD_IN[0];
  const pz = FIELD_IN[1];
  const wet = FIELD_IN[2];
  const seed = FIELD_IN[3];
  for (let q = 0; q < 2; q++) {
    const k = JOB_LAT[q];
    const r = LAYOUT_ROT[LAT_ROT[k]];
    const L = CLOUD_SCALE[0] * T.weatherScale * (q === 0 ? 1 : 0.5);
    const u = (px * r[0] - pz * r[1]) / L;
    const v = (px * r[1] + pz * r[0]) / L;
    const fu = Math.floor(u);
    const fv = Math.floor(v);
    const ix = (((fu % 65536) + 65536) % 65536) & 0xffff;
    const iz = (((fv % 65536) + 65536) % 65536) & 0xffff;
    // `valueNoise` at the world seed's salt (`saltOf`), written in line as `evalTexel` writes it (a hash or a fraction handed to or
    // back from a call the compiler leaves out is a number made, and the storm table asks this on its frame's path).
    const sv = (((seed & 0xffffff) * 16 + LAYOUT_SALT0 + JOB_N[q]) >>> 0) | 0;
    const ss = (Math.imul(sv, 747796405) + 2891336453) >>> 0;
    const sw = Math.imul(((ss >>> ((ss >>> 28) + 4)) ^ ss) | 0, 277803737) >>> 0;
    const salt = ((sw >>> 22) ^ sw) >>> 0;
    const ix1 = (ix + 1) & 0xffff;
    const iz1 = (iz + 1) & 0xffff;
    for (let cn = 0; cn < 4; cn++) {
      const cx = (cn & 1) === 0 ? ix : ix1;
      const cz = (cn & 2) === 0 ? iz : iz1;
      const hs = (Math.imul(((((cx & 0xffff) | ((cz & 0xffff) << 16)) >>> 0) ^ salt) | 0, 747796405) + 2891336453) >>> 0;
      const hw = Math.imul(((hs >>> ((hs >>> 28) + 4)) ^ hs) | 0, 277803737) >>> 0;
      FIELD_CR[cn] = (((hw >>> 22) ^ hw) >>> 8) / 16777216;
    }
    const fx = u - fu;
    const fz = v - fv;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const ab = FIELD_CR[0] + (FIELD_CR[1] - FIELD_CR[0]) * sx;
    const cd = FIELD_CR[2] + (FIELD_CR[3] - FIELD_CR[2]) * sx;
    FIELD_VN[q] = ab + (cd - ab) * sz;
  }
  const x = (FIELD_VN[0] + 0.5 * FIELD_VN[1]) / 1.5;
  const lb2 = LUT_TWO * LUT_FLOATS;
  const t = Math.min(LUT_N, Math.max(0, ((x - MAP_LUTS[lb2]) / (MAP_LUTS[lb2 + 1] - MAP_LUTS[lb2])) * LUT_N));
  const i = Math.min(LUT_N - 1, Math.floor(t));
  const c0 = MAP_LUTS[lb2 + 2 + i];
  const un = c0 + (MAP_LUTS[lb2 + 3 + i] - c0) * (t - i);
  FIELD_AT[0] = T.weatherAmp * (1 - T.wetNarrow * wet) * (2 * un - 1);
  if (FIELD_AT[0] < 0) FIELD_AT[0] *= 1 - wet;
}

/**
 * The one model: what the cut on our map reads in a low layer's third slice, at a texel `evalTexel` has just written (`t`), by
 * `cutPlaceOf` over numbers (the card's graph calls it over nodes): the local cover (the living group's say by "Groups gather the
 * cover", `RECIPE_TUNE.groupsGather`, which the card reads from the map's tune, t17.z), the rank and the towers' soft spot.
 * (`rankA`, the heap's apex ranked, was the whole top's, which the cut no longer reads since the role swap.)
 */
function cutTexelInto(t: TexelOut, _T: CloudMapTune, _rankA: number): void {
  const C = CUT_PLACE;
  cutPlaceOf(SHAPE_NUM, t.coverNoGroup, 1 - t.cut, t.cover, t.coverPre, t.sheetRank, t.heapRank, t.cells, t.towerSoft, RECIPE_TUNE.groupsGather, C);
  // Step 3's part 3: the larger of it and a storm core's least allowance (nought outside a storm layer: the cover itself).
  t.localCover = Math.max(C.cover, t.stormLeast);
  t.rankMix = C.rank;
  t.towerCut = C.tower;
}
const CUT_PLACE: CutPlace<number> = { cover: 0, rank: 0, tower: 0 };

/** The cut's three numbers at a place (`cutPlaceOf`'s). */
export interface CutPlace<N> {
  cover: N;
  rank: N;
  tower: N;
}

/**
 * The cut's numbers at a place from the map's own (one rule for the twin and the card; the role swap of 3 December: the map does
 * only the slow work and the noise draws every cloud):
 *   - the local cover: the cascade's region and field (`c2`), the living group's say (`c3` less `c2`, groups of 5.6 km at a cumulus,
 *     a cloud's own size) by "Groups gather the cover" `gather` (0 none, his noise gathers its own groups; 1 as the map lays it: a
 *     share of a uniform rank either way, so the mean cover holds at every setting), and what the places that force their weather
 *     added or took (`cover - coverPre`), held to [0, 1];
 *   - the rank among the heaps: the sheet's and the heap's ranked together by how cellular the types are (`rankBlendOf`), uniform
 *     over the layer at any mix;
 *   - the towers' soft spot (`towerSoft`, `evalTexel`'s: the spot's rank eased over its edge, the heaps' share and the types' cells
 *     taken), what the column may rise by ("Towers raise", `recipeColumnOf`). Into `out`.
 */
export function cutPlaceOf<N>(o: ShapeOps<N>, c2: N, c3: N, cover: N, coverPre: N, sheetRank: N, heapRank: N, cells: N, towerSoft: N, gather: N, out: CutPlace<N>): CutPlace<N> {
  out.cover = o.clamp01(o.add(o.add(c2, o.mul(o.clamp01(gather), o.sub(c3, c2))), o.sub(cover, coverPre)));
  out.rank = rankBlendOf(o, sheetRank, heapRank, cells);
  out.tower = o.clamp01(towerSoft);
  return out;
}
const PROFILE_IN: ProfileMapIn<number> = { heapRank: 0, sheetRank: 0, cut: 0, heapBand: 0, sheetBand: 0, cells: 0, coverPre: 0, cover: 0, rankA: 0, unitA: 0, seam: 0, group: 0, top: 0, reach: 0, span: 0, wet: 0, keep: 0 };
const PROFILE_MAP_LOOK: ProfileMapLook<number> = { gradeReach: 1, gradePower: 1, smallScale: 1, sizePower: 1, tallInv: 1, tallLeast: 1, tallMost: 1, cloudSpread: 0, sheetSpread: 0, rainDensity: 0 };
/** The tune's dials of the third slice as `cloudProfile.ts` reads them (`tallRef` as one over it, as the card holds it). */
export function profileMapLookInto(T: CloudMapTune, out: ProfileMapLook<number>): ProfileMapLook<number> {
  out.gradeReach = T.gradeReach;
  out.gradePower = T.gradePower;
  out.smallScale = T.smallScale;
  out.sizePower = T.sizePower;
  out.tallInv = 1 / Math.max(CLOUD_SCALE[0] * T.tallRef, 1);
  out.tallLeast = T.tallLeast;
  out.tallMost = T.tallMost;
  out.cloudSpread = T.cloudSpread;
  out.sheetSpread = T.sheetSpread;
  out.rainDensity = T.rainDensity;
  return out;
}

/**
 * The shape proof's preparation, the tests' reference for the card's and the twin's tracking: the peak field's two highest cones
 * (as `peaksPairInto`), and the highest one's apex (its living height at its own point) and its lattice point's hash, into
 * `out` (best, next, apex, hash). The same order and rule as the texel's lines.
 */
export function peaksApexInto(ix: number, iz: number, fx: number, fz: number, salt: number, LI: number, LF: number, jit: number, fall: number, floor: number, out: Float64Array): void {
  let best = floor;
  let next = floor;
  let apex = floor;
  let hash = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hash2((ix + dx) & 0xffff, (iz + dz) & 0xffff, salt);
      const px = dx + 0.5 + ((h & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
      const pz = dz + 0.5 + (((h >>> 8) & 255) * (1 / 256) + 1 / 512 - 0.5) * jit;
      const hgt = living(h, LI, LF, (h >>> 16) * (1 / 65536));
      const ddx = fx - px;
      const ddz = fz - pz;
      const cone = hgt - fall * (ddx * ddx + ddz * ddz);
      next = Math.max(next, Math.min(best, cone));
      best = Math.max(best, cone);
      const isA = best === cone;
      apex = isA ? hgt : apex;
      hash = isA ? h : hash;
    }
  }
  out[0] = best;
  out[1] = next;
  out[2] = apex;
  out[3] = hash;
}

/**
 * The tune into the card's layout (`MAP_TUNE_FLOATS`): ten vec4, in the order `cloudMapGpu.ts` reads them (pass 3, W2b part B):
 *
 *  t0 = (1 / creaseWidth, mixContrast, edgeMin, edgeSpan)  t5 = (gapFade, heapEdge, heapRough, rainCore)
 *  t1 = (regionEdge, regionCover, regionWet, dustClear)     t6 = (peakJitter, peakFall, peakFloor, baseScale)
 *  t2 = (dustBelow, cellTurrets, lifeI, lifeF)              t7 = (baseSpread, baseGroup, restShare, topLow)
 *  t3 = (groupI, groupF, worldSeed, level)                  t8 = (towerGain, towerShare, towerCluster, weatherTower)
 *  t4 = (regionClear, regionK, fieldK, groupK)              t9 = (weatherAmp, wetNarrow, wetFrom, 1 / wetSpan)
 *                                                           t10 = (rainTower, 1 / rainDepth, heapCrease, groundLast)
 *  t11 = (orogHigh, orogWind, orogLee, orogTower)           t12 = (1 / (s · slopeReach · slopeRef), 1 / (s · hScale), baseTerrain, orogRoom)
 *  t13 = (rowsWet at levels 0 to 3)                         t14 = (rowsWet at level 4, rainEmbed, towerStorm, gapShowers)
 *
 * Part C: t5.w is `rainCore`; t9's last two and t10's first two the rain's (the level's wetness worked at each place's own
 * level). Part D: t0.x is one over `creaseWidth` (the sheet's stretch it held is gone), t6.w the frame's base scale (the ground's
 * reach in it), t10.z the crease, t10.w the ground grid's last texel, t11 and t12 the ground's dials. The W2b fixer: t12.w where
 * the ground's rise takes its room, t13 and t14.x the rows' wet levels (the frame's `rowsWet`), t14.y the embedded rain, t14.z
 * the storm types' towers. The W2b fix 2: t14.w the share of the wet day's fade a deck that rains no sheet takes.
 *
 * The shape proof's preparation (the third slice, read by the density):
 *
 *  t15 = (gradeReach, gradePower, smallScale, sizePower)    t16 = (1 / tallRef, tallLeast, tallMost, cloudSpread)
 *  t17 = (sheetSpread, rainDensity, the cut's groupsGather, free)
 */
export const MAP_TUNE_FLOATS = 18 * 4;
export function packMapTune(T: CloudMapTune, f: CloudMapFrame, out: Float32Array): void {
  out[0] = 1 / (T.creaseWidth > 1e-4 ? T.creaseWidth : 1e-4);
  out[1] = T.mixContrast;
  out[2] = T.edgeMin;
  out[3] = T.edgeSpan;
  out[4] = T.regionEdge;
  out[5] = T.regionCover;
  out[6] = T.regionWet;
  out[7] = T.regionDustClear;
  // Step 2's part A: the map's dials of a cloud's metres are the clouds' one scale times their own (`cloudScale.ts`; the twin's
  // `evalTexel` and `profileMapLookInto` the same): the dust's low layers, the bases' spread, the rain's depth, the column's
  // density reference. The places' edge stays the world's. The ground's say follows the scale too (its reaches and the height that
  // counts as high, t12.xy; the reads' places are the plan's, `planRings`), the terrain itself the world's.
  const sc = CLOUD_SCALE[0];
  out[8] = sc * T.regionDustBelow;
  out[9] = T.cellTurrets;
  out[10] = f.lifeI;
  out[11] = f.lifeF;
  out[12] = f.groupI;
  out[13] = f.groupF;
  out[14] = f.worldSeed;
  out[15] = f.level;
  out[16] = T.regionClear;
  out[17] = T.regionK;
  out[18] = T.fieldK;
  out[19] = T.groupK;
  out[20] = T.gapFade;
  out[21] = T.heapEdge;
  out[22] = T.heapRough;
  out[23] = T.rainCore;
  out[24] = T.peakJitter;
  out[25] = T.peakFall;
  // `peakFloor` and `baseScaleOf` written out: a number handed back from a call the compiler leaves out is a number made.
  const d = 1 + (1 - T.peakJitter) / 2;
  out[26] = 0.5 + 0.5 * Math.SQRT2 - T.peakFall * d * d;
  out[27] = f.baseScale;
  out[28] = sc * T.baseSpread;
  out[29] = T.baseGroup;
  out[30] = T.restShare;
  out[31] = T.topLow;
  out[32] = T.towerGain;
  out[33] = T.towerShare;
  out[34] = T.towerCluster;
  out[35] = T.weatherTower;
  out[36] = T.weatherAmp;
  out[37] = T.wetNarrow;
  // Part C: the rain's, as the twin works them (`evalTexel`'s item 9).
  out[38] = T.wetFrom;
  out[39] = 1 / (T.wetFull - T.wetFrom > 0.01 ? T.wetFull - T.wetFrom : 0.01);
  out[40] = T.rainTower;
  const rd = sc * T.rainDepth;
  out[41] = 1 / (rd > 1 ? rd : 1);
  // Part D: the crease, and the ground's grid (its last texel, the clamp) and dials.
  out[42] = T.heapCrease;
  out[43] = CLOUD_GROUND.n - 1;
  out[44] = T.orogHigh;
  out[45] = T.orogWind;
  out[46] = T.orogLee;
  out[47] = T.orogTower;
  const sr = sc * T.slopeReach * T.slopeRef;
  const hs = sc * T.hScale;
  out[48] = 1 / (sr > 1e-6 ? sr : 1e-6);
  out[49] = 1 / (hs > 1 ? hs : 1);
  out[50] = T.baseTerrain;
  // The W2b fixer: the rise's room, the rows' wet levels, the embedded rain and the storm types' towers.
  out[51] = T.orogRoom;
  const rw = f.rowsWet;
  out[52] = rw[0];
  out[53] = rw[1];
  out[54] = rw[2];
  out[55] = rw[3];
  out[56] = rw[4];
  out[57] = T.rainEmbed;
  out[58] = T.towerStorm;
  out[59] = T.gapShowers;
  // The shape proof's preparation: the third slice's dials (`cloudProfile.ts`' `ProfileMapLook`, `profileMapLookInto`'s rule).
  out[60] = T.gradeReach;
  out[61] = T.gradePower;
  out[62] = T.smallScale;
  out[63] = T.sizePower;
  out[64] = 1 / Math.max(sc * T.tallRef, 1);
  out[65] = T.tallLeast;
  out[66] = T.tallMost;
  out[67] = T.cloudSpread;
  out[68] = T.sheetSpread;
  out[69] = T.rainDensity;
  // The role swap: t17.z is the cut's "Groups gather the cover" (`RECIPE_TUNE.groupsGather`, the living group's say in a low layer's
  // local cover, `cutPlaceOf`). (It gated the third slice's work on the density model drawn until the shape rebuild's step 2; t17.w
  // is free.)
  out[70] = RECIPE_TUNE.groupsGather;
  out[71] = 0;
}

// ------------------------------------------------------------------------------------------------ the level, in closed form

/** The weather's hash (`weatherSchedule.ts`'s `rand3`), through kept records: the frame's form, no number across a call. */
const RQ = new Int32Array(3);
const RR = new Float64Array(1);
function mixQ(h: number, v: number): number {
  h = Math.imul(h ^ (v | 0), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h;
}
function rand3Q(): void {
  const h = mixQ(mixQ(mixQ(0x9e3779b9, RQ[0]), RQ[1]), RQ[2]);
  RR[0] = (h >>> 0) / 4294967296;
}

/**
 * The schedule's level in closed form (the design's 2.1): at shared second τ, the level of the step before eased toward the
 * step's own at the weather's own rate (`LEVEL_RATE`, a level in 40 s) from the step's start, exactly as the weather's
 * continuous level stands whenever nothing is held (a step moves one level at most and lasts 300 s, so the ease is always
 * done before the next). Every browser at the same τ has the same level, whenever it joined. Two steps' levels are kept.
 */
export class CloudSchedule {
  seed = 0;
  weights: number[] = [1];
  /** The answer: the level at the last `at`. */
  level = 0.5;
  /** The τ asked (a field: the frame's form). */
  tau = 0.5;
  private stepKept = Number.NaN;
  private here = 0;
  private before = 0;
  private ls = 0;
  private lsStep = 0.5;
  private lp = 0;

  /** The last four steps' levels worked out: [step] and [level], written round (the walk's own memo). */
  private readonly memoStep = new Float64Array(4).fill(Number.NaN);
  private readonly memoLevel = new Int32Array(4);
  private memoAt = 0;

  setWorld(seed: number, weights: readonly number[]): void {
    this.seed = seed | 0;
    this.weights = weights.slice();
    this.stepKept = Number.NaN;
    this.memoStep.fill(Number.NaN);
  }

  /**
   * The level at `this.tau` into `this.level`, and the next step's worked out every frame into the memo: so the walk is hot
   * and optimised (one worked out only when a step turns, every 300 s, ran unoptimised and made its numbers: the wind's lesson,
   * `windMath.ts`'s `levelAhead`), and the next step's level is kept before it is asked for. Allocates nothing.
   */
  at(): void {
    const tau = this.tau;
    const step = Math.floor(tau / STEP_SECONDS);
    // The step's levels read through the memo every frame (four comparisons), so the memo's path is hot when a step turns.
    this.lsStep = step - 1;
    this.walkKept();
    this.before = this.ls;
    this.lsStep = step;
    this.walkKept();
    this.here = this.ls;
    this.stepKept = step;
    // Clamped by Math.min and Math.max, never a conditional write of 0 or 1 (that makes the local a boxed value: CLAUDE.md).
    const f = Math.min(1, Math.max(0, (tau - step * STEP_SECONDS) * LEVEL_RATE));
    this.level = this.before + f * (this.here - this.before);
    // The step ahead, every frame.
    this.lsStep = step + 1;
    this.walk();
    this.keep();
  }

  /** The step asked and its level (`levelAsked`'s: the frame's form, no number across a call). */
  askStep = 0.5;
  asked = 0;

  /** The level at `askStep` into `asked` (from the memo when it holds it). */
  levelAsked(): void {
    this.lsStep = this.askStep;
    this.walkKept();
    this.asked = this.ls;
  }

  /** `walk` at `lsStep` through the memo: a step kept is read, another worked out and kept. */
  private walkKept(): void {
    const s = this.lsStep;
    const m = this.memoStep;
    for (let i = 0; i < 4; i++) {
      if (m[i] === s) {
        this.ls = this.memoLevel[i];
        return;
      }
    }
    this.walk();
    this.keep();
  }

  /** `ls` at `lsStep` into the memo (in place where the step is kept already). */
  private keep(): void {
    const s = this.lsStep;
    const m = this.memoStep;
    for (let i = 0; i < 4; i++) {
      if (m[i] === s) {
        this.memoLevel[i] = this.ls;
        return;
      }
    }
    const at = this.memoAt;
    m[at] = s;
    this.memoLevel[at] = this.ls;
    this.memoAt = (at + 1) & 3;
  }

  /** The level at a whole step (the tests' form, held to the weather's own `levelAtStep`). */
  levelAtStep(step: number): number {
    this.lsStep = step;
    this.walk();
    return this.ls;
  }

  /** `levelAtStep(seed, weights, lsStep)` into `ls`, through the kept hash records. */
  private walk(): void {
    const step = this.lsStep;
    const W = this.weights;
    const a = Math.floor(step / ANCHOR_STEPS);
    RQ[0] = this.seed;
    RQ[1] = a;
    RQ[2] = 1;
    rand3Q();
    this.pick();
    let level = this.lp;
    RQ[1] = a + 1;
    rand3Q();
    this.pick();
    const next = this.lp;
    const steps = step - a * ANCHOR_STEPS;
    for (let k = 1; k <= steps; k++) {
      const s = a * ANCHOR_STEPS + k;
      const left = ANCHOR_STEPS - k;
      const dist = next - level;
      if (Math.abs(dist) > left || (k > ANCHOR_STEPS - BRIDGE_STEPS && dist !== 0)) {
        level += Math.sign(dist);
        continue;
      }
      RQ[1] = s;
      RQ[2] = 2;
      rand3Q();
      const r = RR[0];
      if (r >= MOVE_CHANCE) continue;
      const cand = level + (r < MOVE_CHANCE / 2 ? 1 : -1);
      if (cand < 0 || cand >= W.length || Math.abs(next - cand) > left) continue;
      const wOld = W[level];
      const accept = wOld > 0 ? Math.min(1, W[cand] / wOld) : 1;
      RQ[2] = 3;
      rand3Q();
      if (RR[0] < accept) level = cand;
    }
    this.ls = level;
  }

  private pick(): void {
    const W = this.weights;
    let total = 0;
    for (let i = 0; i < W.length; i++) total += W[i];
    let x = RR[0] * total;
    let out = W.length - 1;
    for (let i = 0; i < W.length; i++) {
      x -= W[i];
      if (x < 0) {
        out = i;
        break;
      }
    }
    this.lp = out;
  }
}

// ------------------------------------------------------------------------------------------------ the drift, in closed form

/**
 * The moment every world's drift is summed from (shared seconds): the first of January 2026, a fixed moment before any
 * clock this game will share. The sum from it to a moment now is about 100,000 of the schedule's steps (a few tens of
 * milliseconds behind a loading screen, growing by a twelfth a month); every later step is one more on a step's turn.
 */
export const DRIFT_EPOCH = Date.UTC(2026, 0, 1) / 1000;

/** The step starts the drift keeps behind it (a clock walked back, the console's asked moment): eight, 40 minutes. */
export const KEPT_STEPS = 8;

/** Gauss–Legendre's six points on [−1, 1] and their weights (the quadrature of each piece of a step). */
const GL_X = [-0.9324695142031521, -0.6612093864662645, -0.2386191860831969, 0.2386191860831969, 0.6612093864662645, 0.9324695142031521];
const GL_W = [0.1713244923791704, 0.3607615730481386, 0.467913934572691, 0.467913934572691, 0.3607615730481386, 0.1713244923791704];

/**
 * The one wind aloft integrated in closed form (the design's 2.1): its heading `windAt`'s walk (the weather's value noise over
 * `wanderPeriod` seconds times 4π, the wobble left out since it is under a player's own setting), its speed the world's
 * travel at the schedule's level (`levelSpeeds`, one a whole level, already times the aloft factor and floored as
 * `wind.ts`'s aloft rule does), eased between levels as the schedule's level is. Summed knot by knot: a step of the
 * schedule (300 s, within one knot of the heading's walk) at a time, each in two pieces (the level's ease, then the rest),
 * each piece by six-point Gauss–Legendre; from `DRIFT_EPOCH` at the world's arrival, and one step more at each step's turn.
 * Every browser sums the same pieces in the same order, so every browser has the same drift.
 *
 * `at()` writes the drift at `tau` (metres, x and z) and the wind there (m/s). Allocates nothing on the frame's path.
 */
export class CloudDrift {
  /** In: the world's schedule (its seed and weights), the speeds by whole level, the walk's period. */
  readonly sched = new CloudSchedule();
  speeds = new Float64Array(5);
  period = 1200;
  /** In: the moment asked. */
  tau = 0.5;
  /** Out: the drift and the wind at `tau`. */
  x = 0.5;
  z = 0.5;
  vx = 0.5;
  vz = 0.5;
  /** Steps summed since the world was set, and the milliseconds the first sum took (the console's). */
  steps = 0;
  primeMs = 0.5;
  /** The drift at the start of step `k`. */
  private k = Number.NaN;
  private kx = 0.5;
  private kz = 0.5;
  /** The heading's walk's two knots kept for the knot `knot`. */
  private knot = Number.NaN;
  private ka = 0.5;
  private kb = 0.5;
  /** A step's level before and after, and its first piece's sum (the ease's 40 s, the same whatever τ is within the step). */
  private pk = Number.NaN;
  private lvB = 0.5;
  private lvH = 0.5;
  private p0x = 0.5;
  private p0z = 0.5;
  /** A piece's ends and sum (fields: no number across a call). */
  private a0 = 0.5;
  private a1 = 0.5;
  private sx = 0.5;
  private sz = 0.5;
  /** The integrand's point and answer. */
  private t = 0.5;
  private wx = 0.5;
  private wz = 0.5;

  /** A world: its schedule's seed and weights and its aloft speeds by whole level. Sums from the epoch at the next `at`. */
  setWorld(seed: number, weights: readonly number[], speeds: ArrayLike<number>, period = 1200): void {
    this.sched.setWorld(seed, weights);
    this.speeds = new Float64Array(5);
    for (let i = 0; i < 5; i++) this.speeds[i] = speeds[Math.min(i, speeds.length - 1)] ?? 0;
    this.period = period;
    this.k = Number.NaN;
    this.kept.fill(Number.NaN);
    this.knot = Number.NaN;
    this.pk = Number.NaN;
  }

  /** The wind at `t` (the step `pk`'s levels and the knot's values in force), into `wx`, `wz`. */
  private wind(): void {
    const t = this.t;
    const u = t / this.period;
    const i = Math.floor(u);
    if (i !== this.knot) {
      this.knot = i;
      RQ[0] = this.sched.seed;
      RQ[1] = i;
      RQ[2] = 11;
      rand3Q();
      this.ka = RR[0];
      RQ[1] = i + 1;
      rand3Q();
      this.kb = RR[0];
    }
    const f = u - i;
    const s = f * f * (3 - 2 * f);
    const h = (this.ka + (this.kb - this.ka) * s) * Math.PI * 4;
    // The level at t within the step: eased from the step's start.
    const st = this.pk * STEP_SECONDS;
    const e = Math.min(1, Math.max(0, (t - st) * LEVEL_RATE));
    const L = this.lvB + e * (this.lvH - this.lvB);
    const lo = Math.floor(L);
    const hi = lo + 1 < 5 ? lo + 1 : lo;
    const fl = L - lo;
    const sp = this.speeds[lo] + fl * (this.speeds[hi] - this.speeds[lo]);
    this.wx = Math.sin(h) * sp;
    this.wz = Math.cos(h) * sp;
  }

  /**
   * Step 3's part 2 (a storm's anvil axis, frozen at the moment its top meets the ceiling): the heading's walk at `askT`, the same walk
   * `wind` reads (its knots by the schedule's seed, eased between them), as its unit vector into `askSx` (east, the heading's sine) and
   * `askCz` (its cosine), with knots of its own so the frame's are never touched. Fields read and written; allocates nothing.
   */
  askT = 0.5;
  askSx = 0.5;
  askCz = 0.5;
  private askKnot = Number.NaN;
  private askKa = 0.5;
  private askKb = 0.5;
  headingAsked(): void {
    const u = this.askT / this.period;
    const i = Math.floor(u);
    if (i !== this.askKnot) {
      this.askKnot = i;
      RQ[0] = this.sched.seed;
      RQ[1] = i;
      RQ[2] = 11;
      rand3Q();
      this.askKa = RR[0];
      RQ[1] = i + 1;
      rand3Q();
      this.askKb = RR[0];
    }
    const f = u - i;
    const s = f * f * (3 - 2 * f);
    const h = (this.askKa + (this.askKb - this.askKa) * s) * Math.PI * 4;
    this.askSx = Math.sin(h);
    this.askCz = Math.cos(h);
  }

  /** The integral of the wind over [a0, a1] (within one step `pk`) into `sx`, `sz`. */
  private piece(): void {
    const a = this.a0;
    const b = this.a1;
    const m = (a + b) * 0.5;
    const r = (b - a) * 0.5;
    let x = 0;
    let z = 0;
    for (let i = 0; i < 6; i++) {
      this.t = m + r * GL_X[i];
      this.wind();
      x += GL_W[i] * this.wx;
      z += GL_W[i] * this.wz;
    }
    this.sx = x * r;
    this.sz = z * r;
  }

  /** The step `stepIn` works on (a field: no number across a call). */
  private kIn = 0.5;

  /** Step `kIn`'s levels and its first piece's sum, kept. */
  private stepIn(): void {
    // Worked out whole every frame (the levels from the schedule's memo, the ease's piece of six winds), so this path is hot
    // and optimised when a step turns: run only then, it ran unoptimised and made its numbers (the wind's lesson).
    const k = this.kIn;
    this.sched.askStep = k - 1;
    this.sched.levelAsked();
    this.lvB = this.sched.asked;
    this.sched.askStep = k;
    this.sched.levelAsked();
    this.lvH = this.sched.asked;
    this.pk = k;
    const st = k * STEP_SECONDS;
    this.a0 = st;
    this.a1 = st + 1 / LEVEL_RATE;
    this.piece();
    this.p0x = this.sx;
    this.p0z = this.sz;
  }

  /** The drift and the wind at `tau` into `x`, `z`, `vx`, `vz`. Sums from the epoch the first time; allocates nothing after. */
  at(): void {
    // Math.max: a module's constant and a field's double meeting in a conditional made the local a boxed value (a number a call).
    const tau = Math.max(this.tau, DRIFT_EPOCH);
    const step = Math.floor(tau / STEP_SECONDS);
    // A moment a few steps back (a clock walked back a little, the console's asked moment): the step's start taken from the
    // kept sums, the very numbers summed on the way, so nothing is summed again from the epoch and the answer is the same.
    if (step < this.k && this.k === this.k) {
      const m = this.kept;
      for (let i = 0; i < KEPT_STEPS; i++) {
        if (m[i * 3] === step) {
          this.k = step;
          this.kx = m[i * 3 + 1];
          this.kz = m[i * 3 + 2];
          break;
        }
      }
    }
    if (!(this.k === this.k) || step < this.k) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      this.k = Math.floor(DRIFT_EPOCH / STEP_SECONDS);
      this.kx = 0;
      this.kz = 0;
      this.pk = Number.NaN;
      this.advTo = step;
      this.advance();
      this.primeMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    } else {
      // Every frame, nought steps but at a step's turn (so the sum's path is hot when it turns).
      this.advTo = step;
      this.advance();
    }
    // Within the step: the ease's piece (whole once past it) and the rest up to τ.
    this.kIn = step;
    this.stepIn();
    const st = step * STEP_SECONDS;
    const easeEnd = st + 1 / LEVEL_RATE;
    let x = this.kx;
    let z = this.kz;
    if (tau <= easeEnd) {
      this.a0 = st;
      this.a1 = tau;
      this.piece();
      x += this.sx;
      z += this.sz;
    } else {
      x += this.p0x;
      z += this.p0z;
      this.a0 = easeEnd;
      this.a1 = tau;
      this.piece();
      x += this.sx;
      z += this.sz;
    }
    this.x = x;
    this.z = z;
    this.t = tau;
    this.wind();
    this.vx = this.wx;
    this.vz = this.wz;
    // The epoch's own clamp: before it the drift runs on at the epoch's wind.
    if (this.tau < DRIFT_EPOCH) {
      this.x += this.vx * (this.tau - DRIFT_EPOCH);
      this.z += this.vz * (this.tau - DRIFT_EPOCH);
    }
  }

  /** The last `KEPT_STEPS` step starts summed: [step, x, z] each, written round. */
  private readonly kept = new Float64Array(KEPT_STEPS * 3).fill(Number.NaN);
  private keptAt = 0;

  /** The step `advance` sums up to (a field: no number across a call). */
  private advTo = 0.5;

  /** Whole steps summed from `k` up to (not including) `advTo`, each its two pieces; each step's start kept as it is reached. */
  private advance(): void {
    const to = this.advTo;
    while (this.k < to) {
      const k = this.k;
      this.kIn = k;
      this.stepIn();
      const st = k * STEP_SECONDS;
      this.a0 = st + 1 / LEVEL_RATE;
      this.a1 = st + STEP_SECONDS;
      this.piece();
      this.kx += this.p0x + this.sx;
      this.kz += this.p0z + this.sz;
      this.k = k + 1;
      this.steps++;
      if (to - this.k < KEPT_STEPS) {
        const i = this.keptAt;
        this.kept[i * 3] = this.k;
        this.kept[i * 3 + 1] = this.kx;
        this.kept[i * 3 + 2] = this.kz;
        this.keptAt = (i + 1) % KEPT_STEPS;
      }
    }
  }
}

/** A double's positive remainder (the drift handed to the card modulo `CLOUD_DRIFT_WRAP`). */
export function wrapDrift(v: number): number {
  const r = v % CLOUD_DRIFT_WRAP;
  return r < 0 ? r + CLOUD_DRIFT_WRAP : r;
}

/** The diurnal swing at a day's time (0 midnight, 0.5 noon): 1 at mid-afternoon (15:00), −1 at 03:00. */
export function hourSwing(time: number): number {
  return Math.cos(2 * Math.PI * (time - 0.625));
}

/** The level's wetness: nought under `wetFrom`, one at `wetFull`, smoothstepped. */
export function levelWet(level: number, T: CloudMapTune): number {
  return smooth01(T.wetFrom, T.wetFull > T.wetFrom ? T.wetFull : T.wetFrom + 0.01, level);
}
