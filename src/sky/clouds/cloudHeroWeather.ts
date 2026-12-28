// The big storms the weather brings, kept for the world the player is on: which ones come is a pure rule (`cloudHeroBorn.ts`), and here the one that lives now is
// written into the same record a storm stood by hand is (`STORM_STAND`), with its age running, so there is one path to the picture and not two.
//
//   - The storms that live in the half day behind and those born in the day ahead are laid as a world arrives, behind its loading screen, and again away from the frame
//     before they run out. Each is given its place once: the world place the rule says it stands at in the middle of its rain, less how far its layer has drifted by that
//     moment, which every browser sums alike; before and after it drifts with its layer, as every cloud does.
//   - A row holds a storm's own moments (born, grown, rains out, gone), and its age is worked from them: its rain's, but for how long it grows and fades, which are this
//     player's own sliders.
//   - A storm stood by hand wins while it stands. None comes while the weather is held or forced on this machine, or where no layer holds storms.
//   - The common storms make way for it by the same rows (`STORM_CLEAR`, `cloudStormTable.ts`' `makeWay`), and the light bake keeps room for it once one is near in
//     time (`HERO_WANT`), so a sky with none about is what it was without them.
//   - It asks to wear a made shape. With no shape file, a damaged one or a card that refuses it our own storm stands in the same place at the same time.
//
// A frame reads kept arrays and makes nothing; the lists are made at an arrival, in a timer, and where a slider moves.
import { levelAtStep, STEP_SECONDS } from '../../world/weatherSchedule.ts';
import { HERO_AGE, HERO_TUNE } from './cloudHero.ts';
import { BIG_CHANCE, BIG_FADES, BIG_GROWS, BIG_RAIN_MOST, BIG_SHAPE, bigStormAfter, bigStormBefore, bigStormFar, bigStormHours, bigStormRains, bigStormsOf, type BigStorm, type BigStormRule } from './cloudHeroBorn.ts';
import { HERO_SHAPES, HERO_WANT, heroStandAge } from './cloudHeroRun.ts';
import { CLOUD_LAYER_MAX, type CloudLayer } from './cloudLayers.ts';
import { CloudDrift } from './cloudMap.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { STORM_TUNE } from './cloudStorm.ts';
import { STOOD_BY_HAND, STOOD_BY_WEATHER, STORM_CLEAR, STORM_CLEAR_FLOATS, STORM_CLEAR_IN, STORM_CLEAR_MOST, STORM_FRAME_IN, STORM_IN, STORM_IN_FLOATS, STORM_STAND, stormLetGo } from './cloudStormTable.ts';

/** "Big storm chance" on this world: [0] now, [1] its start (`BIG_CHANCE`); nought between worlds. */
export const BIG_WORLD = new Float64Array(2);

/** How far behind and ahead of the clock the rains' storms are laid, and how near an end they are laid again, seconds: so a storm to be born within `AGAIN` is always known. */
const BEHIND = 12 * 3600;
const AHEAD = 24 * 3600;
const AGAIN = 6 * 3600;
/** The longest one of them may live, seconds: how much farther back the rule is asked, for one that was born long before and lives yet. */
const LONGEST = BIG_GROWS + BIG_RAIN_MOST * STEP_SECONDS + BIG_FADES;
/** How far round a big storm no other is born while it lives, metres at a cloud scale of 1: wider than its tower and its skirt, so it stands in the clear. */
const CLEAR_ROUND = 30_000;
/** How long before its rain the console's look puts the clock, seconds, less what a whole minute rounds up: its anvil is all but out to its rim, and the sky is still the dry one's. */
const LOOK_BEFORE = 90;

/** A rain's storm with its place: the wind's drift in the middle of the rain, and the way the wind goes as it is grown; and where that puts it in the layer and at the scale it was placed for. */
interface Placed {
  storm: BigStorm;
  driftX: number;
  driftZ: number;
  headX: number;
  headZ: number;
  layer: number;
  scale: number;
  x: number;
  z: number;
  ax: number;
  az: number;
}

/** Where the console's look puts the clock: the moment (shared seconds), the storm it is for, and the level the sky is at then. */
export interface BigLook {
  tau: number;
  storm: BigStorm;
  level: number;
}
/**
 * What the keeper is told of a world as it arrives. The seed and the weights are the schedule's own, the wind's drift is the clouds', `clearKm` the world's own clear day,
 * and `rains` whether rain falls at each of its levels: the world's own, the same for everybody on it, never the place's one player stands in.
 */
export interface BigWorld {
  seed: number;
  weights: readonly number[];
  rains: readonly boolean[];
  clearKm: number;
}

export class BigStorms {
  /** What the rule asks of this world, or null between worlds. */
  rule: BigStormRule | null = null;
  /** Whether it ever rains on this world: without that none can come. */
  private rains = false;
  /** The run's anchors of its layers' drifts (`cloudRun.ts`: six numbers a layer), read as a place is worked. */
  private readonly anchors: Float64Array;
  /** A drift of its own, asked at the storms' own moments, so the clouds' is never walked off the clock. */
  private readonly drift = new CloudDrift();
  /** Every rain's storm of a stretch round the clock, each with its place, whatever the chance; and that stretch (shared seconds). */
  private laid: Placed[] = [];
  private from = 0.5;
  private until = 0.5;
  /** How many rows stand in `STORM_CLEAR`, the layer they stand in (-1: none here holds storms), and what they were worked at; and whether the weather brings any now (1), which the rows do not hang on. */
  private n = 0;
  private layer = -1;
  private version = -1;
  private scale = 0.5;
  private grows = 0.5;
  private fades = 0.5;
  private live = 0;
  /** A laying asked for and not come yet, and the world it was asked for. */
  private asked = false;
  private token = 0;

  constructor(anchors: Float64Array) {
    this.anchors = anchors;
  }

  /** A world arrives, behind its loading screen, at the moment `now`; `clouds` is its drift, summed as far as `earliest(now)` and no farther, so this one goes on from there. */
  attach(w: BigWorld, now: number, clouds: CloudDrift, speeds: ArrayLike<number>, period: number): void {
    this.detach();
    BIG_WORLD[0] = BIG_CHANCE;
    BIG_WORLD[1] = BIG_CHANCE;
    this.rule = { seed: w.seed, weights: w.weights.slice(), rains: w.rains.slice(), chance: BIG_CHANCE, far: bigStormFar(w.clearKm) };
    this.rains = this.rule.rains.includes(true);
    this.drift.setWorld(w.seed, w.weights, speeds, period);
    this.drift.standAs(clouds);
    this.lay(now, true);
  }
  /** Before the earliest moment the drift is asked for on arriving at `now`: the middle of the longest rain there may be, over as the stretch behind begins. */
  earliest(now: number): number {
    return now - BEHIND - LONGEST;
  }
  /** Between worlds: no rule, no rows, and the weather's storm let go. (One stood by hand is the run's to let go.) */
  detach(): void {
    this.token++;
    this.asked = false;
    this.rule = null;
    this.laid = [];
    this.live = 0;
    BIG_WORLD[0] = 0;
    BIG_WORLD[1] = 0;
    HERO_WANT.fill(0);
    this.place(true);
    this.letGo();
  }
  /** The wind's own numbers moved: every place is worked again from the new drift. */
  windMoved(speeds: ArrayLike<number>, period: number): void {
    if (this.rule === null) return;
    this.drift.setWorld(this.rule.seed, this.rule.weights, speeds, period);
    this.laid = [];
    this.lay(STORM_FRAME_IN.tau, true);
  }
  /** "Big storm chance" set for this world: the rains and their places are what they were, and more or fewer of them bring a storm. */
  setChance(v: number): void {
    BIG_WORLD[0] = Math.min(1, Math.max(0, v));
    if (this.rule !== null) this.rule.chance = BIG_WORLD[0];
    this.place(true);
  }

  /** The storms round a moment laid, each placed once. `moved` where one that may be living now could be another than the rows said. */
  lay(about: number, moved: boolean): void {
    const r = this.rule;
    if (r === null) return;
    this.from = about - BEHIND;
    this.until = about + AHEAD;
    const was = new Map(this.laid.map((p) => [p.storm.rain, p]));
    const here = bigStormRains(r, this.from - LONGEST, this.until).filter((storm) => storm.gone > this.from);
    this.laid = here.map((storm) => was.get(storm.rain) ?? this.placed(storm));
    this.place(moved);
  }
  /** One rain's storm with the wind's drift in the middle of it, and the wind's heading at the moment it is grown. */
  private placed(storm: BigStorm): Placed {
    const D = this.drift;
    D.tau = 0.5 * (storm.grown + storm.rainsOut);
    D.at();
    D.askT = storm.grown;
    D.headingAsked();
    return { storm, driftX: D.x, driftZ: D.z, headX: D.askSx, headZ: D.askCz, layer: -1, scale: 0, x: 0, z: 0, ax: 1, az: 0 };
  }

  /**
   * The rows of the storms that would come, for the frames after: those the chance lets come, each in the first layer that holds storms, its place less that layer's drift
   * in the middle of its rain (the frame's own rule of a layer's drift, `CloudRun.frame`) and its axis the layer's wind as it is grown. One that lives keeps its place
   * while its layer and the scale stand, whatever is done to the layers' drift on this machine, as the clouds round it do.
   */
  private place(moved: boolean): void {
    const F = STORM_FRAME_IN;
    const sc = CLOUD_SCALE[0];
    this.version = F.version;
    this.scale = sc;
    this.grows = HERO_TUNE.grows;
    this.fades = HERO_TUNE.fades;
    this.layer = -1;
    for (let i = CLOUD_LAYER_MAX - 1; i >= 0; i--) if (STORM_IN[i * STORM_IN_FLOATS] > 0.5) this.layer = i;
    const l = this.layer;
    const grows = HERO_TUNE.grows * 60;
    const fades = HERO_TUNE.fades * 60;
    const R = STORM_CLEAR;
    let n = 0;
    if (l >= 0) {
      for (const p of this.thatCome()) {
        if (n === STORM_CLEAR_MOST) break;
        const s = p.storm;
        const o = n * STORM_CLEAR_FLOATS;
        const before = o - STORM_CLEAR_FLOATS;
        let born = s.grown - grows;
        // (Longer sliders on this machine than the dry between two rains has room for: the two storms share it, each in its proportion, so one is gone as the next is born.)
        if (n > 0 && R[before + 1] > born) {
          born = R[before + 8] + ((s.grown - R[before + 8]) * fades) / (fades + grows);
          R[before + 1] = born;
        }
        const gone = s.rainsOut + fades;
        const lives = F.tau >= born && F.tau < gone;
        if (!(lives && p.layer === l && p.scale === sc)) {
          const A = this.anchors;
          const a = l * 6;
          const ex = p.driftX - A[a + 2];
          const ez = p.driftZ - A[a + 3];
          const c = Math.cos(A[a + 5]);
          const q = Math.sin(A[a + 5]);
          const m = A[a + 4];
          p.layer = l;
          p.scale = sc;
          p.x = s.x - sc * (A[a] + m * (ex * c + ez * q));
          p.z = s.z - sc * (A[a + 1] + m * (ez * c - ex * q));
          const way = m < 0 ? -1 : 1;
          p.ax = way * (p.headX * c + p.headZ * q);
          p.az = way * (p.headZ * c - p.headX * q);
        }
        R.set([born, gone, p.x, p.z, p.ax, p.az, s.shape, s.grown, s.rainsOut], o);
        n++;
      }
    }
    this.n = n;
    STORM_CLEAR_IN[0] = this.live * n;
    STORM_CLEAR_IN[1] = l;
    STORM_CLEAR_IN[2] = CLEAR_ROUND * sc;
    if (moved) STORM_CLEAR_IN[3]++;
  }
  /** Of the storms laid, those the chance lets come. */
  private thatCome(): Placed[] {
    const come = new Set(bigStormsOf(this.laid.map((p) => p.storm), BIG_WORLD[0]).map((s) => s.rain));
    return this.laid.filter((p) => come.has(p.storm.rain));
  }

  /**
   * Why none can come here, by the world and the sliders, in words ('' where one may): the one question behind the frame's step, the shape's fetching (`want`) and what
   * the console says (`whyNone`).
   */
  private barred(): string {
    if (this.rule === null) return 'no world stands';
    if (!this.rains) return 'it never rains on this world, so none comes';
    if (HERO_TUNE.weather < 0.5) return '"Big storms" is off';
    if (STORM_TUNE.on < 0.5) return '"Storms" is off';
    if (!(STORM_TUNE.most > 0)) return '"Storms at most" is at nought';
    if (!(BIG_WORLD[0] > 0)) return '"Big storm chance" is at nought here';
    return '';
  }
  /**
   * The frame's step, before the storm table's: whether the weather brings any now (`barred`, and a weather that follows its schedule), the rows worked again where
   * something they hang on moved, whether one lives or is near in time (`HERO_WANT`), and the storm that lives now into the stand with its age.
   */
  step(): void {
    const F = STORM_FRAME_IN;
    const B = STORM_STAND;
    if (this.rule !== null && !this.asked && (F.tau > this.until - AGAIN || F.tau < this.from + AGAIN)) this.askLay();
    let live = 0;
    if (F.levelFrom < 0.5 && this.barred() === '') live = 1;
    if (this.version !== F.version || this.scale !== CLOUD_SCALE[0] || this.grows !== HERO_TUNE.grows || this.fades !== HERO_TUNE.fades) this.place(true);
    // (Come or gone as the weather is let follow its schedule or held: the clear ring with them, and nothing made for it.)
    if (this.live !== live) {
      this.live = live;
      STORM_CLEAR_IN[0] = live * this.n;
      STORM_CLEAR_IN[3]++;
    }
    const R = STORM_CLEAR;
    let o = -1;
    HERO_WANT[1] = 0;
    for (let i = 0; i < live * this.n; i++) {
      const at = i * STORM_CLEAR_FLOATS;
      if (!(F.tau < R[at + 1]) || !(F.tau >= R[at] - AGAIN)) continue;
      HERO_WANT[1] = 1;
      if (F.tau >= R[at]) o = at;
    }
    if (B[0] === STOOD_BY_HAND) return;
    if (o < 0) {
      this.letGo();
      return;
    }
    B[0] = STOOD_BY_WEATHER;
    B[1] = this.layer;
    B[2] = R[o + 2];
    B[3] = R[o + 3];
    B[5] = R[o + 4];
    B[6] = R[o + 5];
    B[7] = R[o + 6];
    // (Its own number: the schedule's step its rain begins at.)
    B[8] = (R[o + 7] / STEP_SECONDS) % 16777216;
    HERO_AGE[4] = (F.tau - R[o]) / 60;
    HERO_AGE[5] = (R[o + 7] - R[o]) / 60;
    HERO_AGE[6] = (R[o + 8] - R[o]) / 60;
    HERO_AGE[7] = (R[o + 1] - R[o]) / 60;
    heroStandAge();
  }
  /** The weather's storm out of the stand (one stood by hand is not its to let go). */
  private letGo(): void {
    if (STORM_STAND[0] === STOOD_BY_WEATHER) stormLetGo();
  }
  /** The storms laid again before they run out, or where the clock was moved past them: in a timer, so no frame makes a list. */
  private askLay(): void {
    this.asked = true;
    const token = this.token;
    setTimeout(() => {
      if (token !== this.token) return;
      this.asked = false;
      const tau = STORM_FRAME_IN.tau;
      this.lay(tau, !(tau > this.from + AGAIN && tau < this.until));
    }, 0);
  }

  /** Whether this world's weather may bring one, by the sliders and its layers: its shape is then fetched and its programs made as the world loads (`HERO_WANT`). */
  want(layers: readonly CloudLayer[]): boolean {
    const wants = this.barred() === '' && layers.some((l) => l.on && l.types.includes('cumulonimbus'));
    HERO_WANT[0] = wants ? BIG_SHAPE : 0;
    return wants;
  }

  /** Why none comes here now, in words ('' where they come). */
  whyNone(): string {
    const barred = this.barred();
    if (barred) return barred;
    if (this.layer < 0) return 'no cloud layer here holds storms now';
    if (STORM_FRAME_IN.levelFrom > 0.5) return 'the weather is held or forced on this machine, and while it is none comes by itself; let it follow its schedule and they come again';
    return '';
  }
  /** The hours between this world's big storms at a chance, by its own schedule; nought where none come. */
  hours(chance: number): number {
    return this.rule === null ? 0 : bigStormHours({ ...this.rule, chance });
  }
  /** What the slider says beside its number. */
  hoursWords(chance: number): string {
    if (this.rule === null) return '';
    if (!this.rains) return 'it never rains here';
    const h = this.hours(chance);
    return h > 0 ? `one in about ${h < 10 ? h.toFixed(1) : Math.round(h)} hours here` : 'none here';
  }
  /** The next moment the console's look puts the clock at: the one that lives, if that moment of it is still to come, or the next; null where none comes. */
  look(): BigLook | null {
    const r = this.rule;
    if (r === null || this.whyNone()) return null;
    const now = STORM_FRAME_IN.tau;
    const here = bigStormBefore(r, now);
    const mine = here && this.clearest(r, here);
    if (mine && now < mine.tau) return mine;
    const next = bigStormAfter(r, now);
    return next && this.clearest(r, next);
  }
  /** The moment a storm stands under its world's clearest sky, by the schedule's level: just before its rain, or in the dry between two that share it, the first of the lowest. */
  private clearest(r: BigStormRule, storm: BigStorm): BigLook {
    const levelAt = (tau: number): number => levelAtStep(r.seed, r.weights, Math.floor(tau / STEP_SECONDS));
    const best: BigLook = { tau: storm.grown - LOOK_BEFORE, storm, level: levelAt(storm.grown - LOOK_BEFORE) };
    for (let tau = storm.grown; tau < storm.rainsOut; tau += STEP_SECONDS) {
      const level = levelAt(tau);
      if (level < best.level) {
        best.tau = tau;
        best.level = level;
      }
    }
    return best;
  }
  /** The big storms in words (the console's `clouds().storms.bigStorms`): the one now, the last and the next, and how often. Its search walks some thousand hours of the schedule at most, a few milliseconds. */
  report(): Record<string, unknown> {
    const why = this.whyNone();
    const F = STORM_FRAME_IN;
    const r = this.rule;
    const tenth = (v: number): number => Math.round(v * 10) / 10;
    const place = (x: number, z: number): Record<string, unknown> => ({
      at: [Math.round(x), Math.round(z)],
      kmFromYou: tenth(Math.hypot(x - F.camX, z - F.camZ) / 1000),
      bearing: Math.round(((Math.atan2(x - F.camX, z - F.camZ) * 180) / Math.PI + 360) % 360),
    });
    const B = STORM_STAND;
    const mine = B[0] === STOOD_BY_WEATHER;
    let last: BigStorm | null = null;
    let next: BigStorm | null = null;
    if (r !== null && this.rains) {
      const t = F.tau;
      last = bigStormBefore(r, t);
      if (last !== null && t < last.gone) last = bigStormBefore(r, last.born - STEP_SECONDS);
      next = bigStormAfter(r, t);
    }
    return {
      on: HERO_TUNE.weather > 0.5,
      chance: BIG_WORLD[0],
      worldsOwn: BIG_WORLD[1],
      oneInHours: tenth(this.hours(BIG_WORLD[0])),
      withinKm: r === null ? null : tenth(r.far / 1000),
      ...(why ? { noneBecause: why } : B[0] === STOOD_BY_HAND ? { noneBecause: "one stands by hand, and stands in the weather's place until it is let go (clouds({ storm: null }))" } : {}),
      now: mine ? { ...place(B[2] + STORM_IN[B[1] * STORM_IN_FLOATS + 1], B[3] + STORM_IN[B[1] * STORM_IN_FLOATS + 2]), minutesOld: Math.round(HERO_AGE[4]), grownFrom: Math.round(HERO_AGE[5]), rainsOutFrom: Math.round(HERO_AGE[6]), livesMinutes: Math.round(HERO_AGE[7]), shape: HERO_SHAPES[B[7] - 1]?.id ?? 'our own' } : null,
      last: last && { bornHoursAgo: tenth((F.tau - last.born) / 3600), inItsRain: place(last.x, last.z) },
      next: next && { bornInHours: tenth((next.born - F.tau) / 3600), rainsInHours: tenth((next.grown - F.tau) / 3600), rainsForMinutes: Math.round((next.rainsOut - next.grown) / 60), inItsRain: place(next.x, next.z) },
      note: "clouds({ storm: 'next' }) moves this world's weather on to the next one, grown and a minute or so before its rain, for a look; clouds({ tune: { hero: { weather: 'off' } } }) is \"Big storms\" off, clouds({ tune: { hero: { chance: 0.25 } } }) this world's \"Big storm chance\"",
    };
  }
}
