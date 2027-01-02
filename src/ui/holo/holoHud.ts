// The hologram display: the land round you as a small map of light, what you are made of round its rim, what you can do
// beside it, and a sight that says which gun you hold. On foot, in ships, and in anything that rides the ground.
//
// The plate is the one big thing on the screen and everything else keeps clear of the view. On foot it stands at the lower
// left; as you take the controls it slides to the middle and lies down in front of you, and your craft comes up on its left
// and whoever you have picked on its right (`holoPlate.ts` has the three ways of holding it a player may choose). The land
// is the real ground, faint, and fainter toward the foot of the screen; what stands on it is not.
//
// It is a drawing of one record (`view`, `holoView.ts`), filled in place by the game, on the overlay canvas every other part
// of the display uses (`HudCanvas`): soft shapes with no outlines, words as kept pictures (`holoWords.ts`), and the
// projector's holograms where there is one (`holoProjector.ts`). A steady frame makes no object, array or string: every number
// it remembers is in a kept array, every shape goes through one (`PTS`), and a string is built only when what it says has
// changed. What is left is fractions boxed as they are handed from one function to another (`holoHud.test.ts` holds them).
//
// Every colour is one of the interface's eighteen, by index. Nothing a player has to read is ever set in Aurebesh.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`, no parameter properties.
import { COL } from '../../core/palette.ts';
import type { HudCanvas } from '../hudCanvas.ts';
import { makeProjected, projectPoint, type PlateCamera } from '../nameplate.ts';
import { markColour, waypointStep, waypointWords } from '../waypointHud.ts';
import { PTS, arch, barb, barbOf, blade, claw, crescent, dart, jaw, square, star, strokeEnd, strokePoint, triangle } from './holoShapes.ts';
import { GAUGES, G_AFT, G_FORE, G_HEAT, G_LIFE, G_SPEND, G_WIND, PLANS, Plate, SEAT_FOOT, SEAT_RIDE, SEAT_SHIP, arcOf, craftShare, easeOut, footShare, holoUnit, seatStep, type HoloLook } from './holoPlate.ts';
import type { HoloProjector, ShotLook } from './holoProjector.ts';
import { signFor } from './holoSigns.ts';
import { DOT_FOE, DOT_FRIEND, DOT_RIDER, DOT_STRIDE, DOTS_MOST, PLACE_BANK, PLACE_PORT, PLACE_STRIDE, ROAD_STRIDE, SCOPE_DISRUPTOR, SCOPE_DOT, SCOPE_LONG, SCOPE_RIFLE, SIGHT_CARBINE, SIGHT_FORCE, SIGHT_HEAVY, SIGHT_NONE, SIGHT_RIFLE, SIGHT_SCATTER, makeHoloView, type HoloHook, type HoloView } from './holoView.ts';
import { Etched, HoloWords, Word, runeText } from './holoWords.ts';

/** Numbers of the display's own, live from the console (`__debug.hud({ holo: { ... } })`). Ours, by eye, each settled on the study page. */
export const HOLO_TUNE = {
  /** How much smaller the sights are drawn than they were first. */
  sight: 0.45,
  /** How strong a gauge stands while nothing is happening to it, and for a moment after something has. */
  gaugeRest: 0.58,
  gaugeFirm: 0.9,
  /** Seconds of quiet before the gauges and the slots fold away on foot. */
  quiet: 6,
  /** How strong the blush on the side a blow came from is, and how long it stands (s). */
  blush: 0.26,
  blowSeconds: 1.1,
  /** How far the grapple's petals reach from the middle, in units, and how strong they are. */
  petal: 3.8,
  petalAlpha: 0.66,
  /** How far a hit's four strokes stand from the middle, in units, and for how long (s). */
  tick: 5.5,
  tickSeconds: 0.28,
  /** The line to what you are guided to: how many dashes reach across the plate, what share of a dash and its gap is drawn, and how wide it is. */
  guideDashes: 14,
  guideShare: 0.56,
  guideWide: 1.5,
};

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => {
  const q = a % TAU;
  return q > Math.PI ? q - TAU : q < -Math.PI ? q + TAU : q;
};
/** How much of the way an ease with time constant `t` covers in `dt`. */
const near = (dt: number, t: number) => 1 - Math.exp(-dt / t);

// The eases, by index into one kept array: how much of a thing is there now. Each comes quickly and goes slowly.
const E_QUIET = 0;
const E_WHO = 1;
const E_TARGET = 2;
const E_WEAPON = 3;
const E_STATE = 4;
const E_HEAT = 5;
const E_ROUNDS = 6;
const E_BITE = 7;
const E_BREATH = 8;
const E_SAID = 9;
const E_HELD = 10;
const E_CITY = 11;
const E_WEATHER = 12;
const E_DREAD = 13;
const E_SPLIT = 14;
const E_NAME = 15; // and the five after it, one a gauge
const E_GAUGE = 21; // and the five after it
const E_SLOT = 27; // and the seven after it: how far each slot's thing is up
const E_LAND = 35;
const E_DOT = 36;
const EASES = 37;
/** How far out a scope's round reaches, as a share of the screen's shorter side (`--scope` in hud.css is the same), and how close a view is, in words. */
export const SCOPE_ROUND = 0.46;
const ZOOMS = ['1×', '2×', '3×', '4×', '5×', '6×', '7×', '8×', '9×', '10×'];

// When something was last seen to change, by index into two kept arrays.
const S_WEAPON = 0;
const S_STATE = 1;
const S_CITY = 2;
const S_WEATHER = 3;
const S_ROUNDS = 4;
const S_NAME = 5; // and the five after it
const STIRS = 11;

const DOT_COLOURS = [COL.bad, COL.good, COL.component, COL.bad] as const;
const GAUGE_NAMES = ['', 'Force', 'Stamina', '', '', ''] as const;

/** One blow's own mark: which way it came from (the game's frame) and how long ago, in rows of a kept array. */
const BLOWS = 6;
const SLOTS = 8;

export class HoloHud {
  readonly view: HoloView = makeHoloView();
  readonly words = new HoloWords();
  readonly plate = new Plate();
  /** The projector, where the player has it on and the machine gave it a context. Without one the map is its rings alone. */
  projector: HoloProjector | null = null;
  /**
   * Where a slot's real item comes from, once the game has a model loaded for it: any object the scene could draw. Nothing
   * is ours to dispose. Null (the whole hook, or its answer) leaves the drawn shape.
   */
  slotModel: ((slot: number, name: string) => import('three').Object3D | null) | null = null;

  look: HoloLook = 'round';
  /** Where the slots stand: beside the map, or in the middle of the foot of the screen. */
  slotsMiddle = false;
  /** Titles carry themselves a second time in Aurebesh: 0 not at all, 1 under the word, 2 over it. */
  runes = 1;
  /** How strong the land is and how strong the sights are, as the player has them. */
  landStrength = 1;
  sightStrength = 1;
  /** Gauges and slots stay up when there is nothing to say. */
  kept = false;
  showWaypoints = true;
  showWho = true;
  showHook = true;
  showTarget = true;
  showCraft = true;
  showBlows = true;
  showMap = true;

  private c: HudCanvas | null = null;
  private scale = 1;
  private w = 1;
  private h = 1;
  private u = 1;
  private t = 0.5;
  private dt = 0.016;
  private boot = 0.5;
  /** How far you have gone from standing on your feet to sitting at the controls. */
  private craftAt = 0;
  private started = false;
  /** Called when the size of a unit changes, which is how the page's own pieces keep in step. */
  onUnit: ((u: number) => void) | null = null;
  /** Called when the room the map's own words take over it changes, in units up from the foot of the screen: the news stands on top of them. */
  onAbove: ((units: number) => void) | null = null;
  private aboveAt = -1;

  private readonly e = new Float64Array(EASES);
  private readonly stirV = new Float64Array(STIRS).fill(NaN);
  private readonly stirAt = new Float64Array(STIRS).fill(-99);
  private readonly stirS: string[] = new Array<string>(STIRS).fill('');

  /** Each gauge where it lies now, and what it last said, so one going away goes as it was. */
  private readonly arcs = new Float64Array(GAUGES * 4);
  private readonly arcSet = new Uint8Array(GAUGES);
  private readonly said = new Float64Array(GAUGES * 6);

  /** What is remembered from one frame to the next: see `watch`. */
  private readonly m = {
    hp: 1, hpTrail: 1, hpAt: -99, hull: 1, hullTrail: 1, hullAt: -99, force: 1, stamina: 1, speed: 0.5, heat: 0, spread: 7.5, lock: 0, gate: 1, base: NaN,
    who: 0, whoHp: 1, whoTrail: 1, target: 0, targetAt: -99, fight: -99, claw: 1, blade: 0, tilt: 0.5, jolt: 0, joltV: 0, joltX: 0, joltY: 0, tear: 0, under: -99, hurtAt: -99,
  };
  private readonly shieldWas = new Float64Array([1, 1]);
  private readonly armourWas = new Float64Array([1, 1]);
  private readonly sideAt = new Float64Array([-99, -99]);
  private readonly blowAngle = new Float64Array(BLOWS);
  private readonly blowAt = new Float64Array(BLOWS).fill(-99);
  private blowNext = 0;
  private tickAt = -99;
  private tickKill = false;
  private readonly slotWas = new Float64Array(SLOTS);
  private readonly slotAt = new Float64Array(SLOTS).fill(-99);
  private readonly slotCost = new Float64Array(SLOTS);
  private readonly slotCostOf: string[] = new Array<string>(SLOTS).fill('');

  /** What stands on the plate this frame, sorted far to near before it is drawn. */
  private readonly order = new Int16Array(DOTS_MOST + 96);
  private readonly depth = new Float64Array(DOTS_MOST + 96);
  private readonly pr = makeProjected();
  private ex = 0;
  private ey = 0;
  private ea = 0;
  private readonly look1: ShotLook = { colour: COL.accent, hot: COL.hot, lean: 0.3, mark: 0, jolt: 0, body: 0.36, line: 0.8, rake: 0.26 };
  /** Which of the kit's slots stand: all but the saber's, which is in your hand and lit for you to see. */
  private things = 0;
  private readonly thing = new Uint8Array(SLOTS);

  // --- the words, each of them a picture drawn when it changes
  private readonly wPlanet = new Word(10.5, 'strong', 'rim');
  private readonly wPlace = new Word(9.5, 'plain');
  private readonly wClock = new Word(9.5, 'plain');
  private readonly wCity = new Word(12, 'strong', 'rim');
  private readonly wCityRune = new Word(6.9, 'rim');
  private readonly wCityLine = new Word(11, 'strong', 'rim');
  private readonly wWeather = new Word(11, 'plain');
  private readonly wHeld = new Word(10.5, 'plain');
  private readonly wNorth = ['N', 'E', 'S', 'W'].map(() => new Word(11.5, 'strong'));
  private readonly wSaid = new Word(11, 'plain');
  private readonly wFar = new Word(10.5, 'plain');
  private readonly wWho = new Word(11.5, 'plain', 'basic');
  private readonly wWeapon = new Word(11.5, 'plain', 'basic');
  private readonly wWeaponRune = new Word(6.7, 'basic');
  private readonly wStyle = new Word(10, 'plain');
  private readonly wKeys = Array.from({ length: SLOTS }, () => new Word(8.5, 'plain'));
  private readonly wGauge = Array.from({ length: GAUGES }, () => new Word(9.5, 'plain'));
  private readonly wBreath = new Word(9, 'plain');
  private readonly wFarOff = new Word(13, 'plain');
  private readonly wZoom = new Word(11, 'plain');
  private readonly wHold = [new Word(8, 'plain'), new Word(8, 'plain'), new Word(8, 'plain'), new Word(8, 'plain')];
  /** The scope's middle, for its lines. */
  private sx = 0.5;
  private sy = 0.5;
  private readonly wRope = new Word(9.5, 'plain');
  private readonly wSpeed = new Word(12, 'plain');
  private readonly wState = new Word(10, 'plain');
  private readonly wCraft = new Word(6.8, 'basic');
  private readonly wParts = [0, 1, 2].map(() => new Word(10.5, 'plain'));
  private readonly wTarget = new Word(12, 'strong', 'basic');
  private readonly wTargetRune = new Word(6.96, 'basic');
  private readonly wRange = new Word(10, 'plain');
  private readonly wNot = new Word(10, 'plain');
  private readonly wPos = new Word(30, 'crawl');
  private readonly wOf = new Word(13, 'crawl');
  private readonly wTime = new Word(14, 'crawl');
  private readonly wLap = new Word(11, 'crawl');
  private readonly wSplit = new Word(11.5, 'crawl');
  private readonly wCount = new Word(62, 'crawl');
  private readonly wNote = new Word(11, 'strong');
  private readonly wCourse = new Word(11, 'plain', 'racer');
  private readonly wCourseRune = new Word(6.4, 'racer');
  private readonly cutFar = new Etched();
  private readonly cutNear = new Etched();
  private stamp = 0;
  /** What the coordinates were last written from. */
  private locA = NaN;
  private locB = NaN;
  private locOf = '';
  private rangeStep = -1;
  private farStep = -1;

  attach(canvas: HudCanvas): void {
    this.c = canvas;
  }

  setScale(scale: number): void {
    this.scale = scale > 0 ? scale : 1;
  }

  /** A theme switched or a font landed: every word is drawn again, and the projector's colours are read again. */
  fresh(): void {
    this.stamp++;
    this.words.fresh();
    this.projector?.repaint();
  }

  /** A travel, a death, another character: nothing carried over, and the map starts empty. */
  clear(): void {
    this.view.land?.clear();
    this.aboveAt = -1;
    this.blowAt.fill(-99);
    this.tickAt = -99;
    this.started = false;
    this.m.base = NaN;
    this.e.fill(0);
    this.stirV.fill(NaN);
    this.stirAt.fill(-99);
    this.arcSet.fill(0);
  }

  /** A blow on you from (dx, dz) away in the game's frame; with no direction it is felt and not pointed at. */
  blow(dx: number, dz: number): void {
    this.m.joltV += 7;
    this.m.hurtAt = this.t;
    this.m.tear = 1;
    if (!(dx || dz)) return;
    const i = this.blowNext;
    this.blowNext = (i + 1) % BLOWS;
    this.blowAngle[i] = Math.atan2(dx, dz);
    this.blowAt[i] = this.t;
    // The knock runs the way the blow did.
    const a = this.bearingOf(dx, dz);
    this.m.joltX = -Math.sin(a);
    this.m.joltY = Math.cos(a);
  }

  /** A blow of yours that told. */
  hit(killed: boolean): void {
    if (this.tickKill && !killed && this.t - this.tickAt < 0.1) return;
    this.tickAt = this.t;
    this.tickKill = killed;
  }

  /** The angle on the screen of a direction in the game's frame: 0 ahead, growing to the right. */
  private bearingOf(dx: number, dz: number): number {
    const s = Math.sin(this.view.heading);
    const c = Math.cos(this.view.heading);
    return Math.atan2(-dx * c + dz * s, dx * s + dz * c);
  }

  // ------------------------------------------------------------------------------------------------------ small things

  /** How much of a thing there is, going toward `want`. */
  private ease(i: number, want: number, quick = 0.1, slow = 0.35): number {
    const v = this.e[i];
    return (this.e[i] = v + (want - v) * near(this.dt, want > v ? quick : slow));
  }

  /** Seconds since a number last moved by more than `by`, or a word changed. */
  private sinceNumber(i: number, v: number, by: number): number {
    if (!(Math.abs(this.stirV[i] - v) <= by)) {
      // The first it is ever told is not a change.
      this.stirAt[i] = Number.isNaN(this.stirV[i]) ? -99 : this.t;
      this.stirV[i] = v;
    }
    return this.t - this.stirAt[i];
  }
  private sinceWord(i: number, v: string): number {
    if (this.stirS[i] !== v) {
      this.stirS[i] = v;
      this.stirAt[i] = this.t;
    }
    return this.t - this.stirAt[i];
  }

  /** What the last maker wrote, filled. */
  private fill(n: number, colour: number, alpha: number, dark = 4.5, glow = 0): void {
    this.c!.shape(PTS, n, colour, alpha, dark, glow);
  }

  private spark(x: number, y: number, r: number, colour: number, alpha: number, glow: number): void {
    this.c!.disc(x, y, r * this.u, colour, alpha, 3.5, glow);
  }

  /** The arrow at the screen's edge. */
  private pointer(x: number, y: number, a: number, r: number, colour: number, alpha: number): void {
    this.fill(barbOf(x, y, a, r, 1, 1.25 * this.u), colour, alpha, 4.5, 4);
    this.fill(barbOf(x, y, a, r, -1, 1.25 * this.u), colour, alpha, 4.5, 4);
  }

  /** Where the arrow for something out of sight goes, clear of the instruments at the foot; false when it is in sight. */
  private edgeFor(x: number, y: number, behind: boolean, inset: number): boolean {
    const { w, h, u } = this;
    let dx = x - w / 2;
    let dy = y - h / 2;
    if (behind) {
      dx = -dx;
      dy = -dy;
    }
    const side = w / 2 - inset;
    const tall = h / 2 - (dy > 0 ? 120 : 62) * u;
    if (!behind && Math.abs(dx) < side && y > 16 * u && y < h - 16 * u) return false;
    const s = Math.min(side / Math.max(1, Math.abs(dx)), tall / Math.max(1, Math.abs(dy)));
    this.ex = w / 2 + dx * s;
    this.ey = h / 2 + dy * s;
    this.ea = Math.atan2(dy, dx);
    return true;
  }

  /** A word with its own Aurebesh under it or over it. Answers how much room it took below its line. */
  private title(main: Word, rune: Word, text: string, colour: number, x: number, y: number, side: number, alpha: number): number {
    const c = this.c!;
    const W = this.words;
    const u = this.u;
    W.say(main, text, colour);
    if (!this.runes) {
      W.put(c, main, x, y, side, alpha);
      return 0;
    }
    if (rune.num !== text.length || this.runeOf.get(rune) !== text) {
      this.runeOf.set(rune, text);
      W.say(rune, runeText(text), COL.accent);
      rune.num = text.length;
    }
    const drop = (rune.size * 0.95 + 1.5) * u;
    if (this.runes === 2) {
      W.put(c, rune, x, y - main.size * 0.86 * u, side, alpha * 0.85);
      W.put(c, main, x, y, side, alpha);
      return 0;
    }
    W.put(c, main, x, y, side, alpha);
    W.put(c, rune, x, y + drop, side, alpha * 0.72);
    return drop;
  }
  private readonly runeOf = new Map<Word, string>();

  // ------------------------------------------------------------------------------------------------------------ a frame

  /** One frame, after the world is drawn: everything the record says, on the overlay. */
  draw(camera: PlateCamera, w: number, h: number, dt: number): void {
    const c = this.c;
    if (!c) return;
    const v = this.view;
    this.dt = dt > 0.05 ? 0.05 : dt > 0 ? dt : 0;
    this.t += this.dt;
    this.w = w;
    this.h = h;
    const u = holoUnit(w, h) * this.scale;
    if (u !== this.u) {
      this.u = u;
      this.onUnit?.(u);
    }
    this.words.setSize(u, c.stats.dpr);
    this.words.tick(this.t);
    c.setSoft(u);
    if (!this.started) {
      this.started = true;
      this.boot = 0;
      this.craftAt = v.seat === SEAT_FOOT ? 0 : 1;
      this.settle();
    }
    this.boot = Math.min(2, this.boot + this.dt);
    this.craftAt = seatStep(this.craftAt, v.seat === SEAT_FOOT ? 0 : 1, this.dt);
    const P = this.plate;
    P.stand(this.look, this.craftAt, w, h, u);
    this.watch();
    P.cx += this.m.joltX * this.m.jolt * 3.2 * u;
    P.cy += this.m.joltY * this.m.jolt * 3.2 * u;
    const all = easeOut(this.boot * 2.4);
    c.fade = all;
    this.projector?.begin();
    const foot = footShare(this.craftAt);
    const craft = craftShare(this.craftAt);
    const onFoot = v.seat === SEAT_FOOT;
    if (onFoot) this.dread();
    if (this.showWaypoints) this.waypoints(camera, onFoot);
    if (this.look !== 'compass' && foot > 0.02 && v.ground) {
      c.fade = all * foot;
      this.compassStrip();
      c.fade = all;
    }
    const calm = this.calm();
    if (this.showMap) this.map(onFoot);
    this.rim(onFoot ? calm : 1);
    this.breath(onFoot);
    this.slots(foot * easeOut(calm));
    if (foot > 0.02) this.hands(foot);
    if (craft > 0.02 && this.showCraft) this.mine(craft);
    if (this.showTarget) this.theirs(craft);
    if (onFoot) {
      if (this.showWho) this.whoever();
      this.sights();
    } else {
      if (craft > 0.4 && v.flying) {
        c.fade = all * clamp(craft * 2 - 0.8, 0, 1);
        this.aim();
        c.fade = all;
      } else {
        this.blows();
        this.ticks(w / 2, h / 2);
      }
      if (v.racing) this.race(craft);
    }
    c.fade = 1;
  }

  /** What is remembered set to what is, with nothing to ease from: the first frame, and after a travel. */
  private settle(): void {
    const v = this.view;
    const m = this.m;
    // It opens whole, and folds away only after its first quiet spell.
    m.fight = this.t;
    m.hp = m.hpTrail = v.hp;
    m.hull = m.hullTrail = v.hull;
    m.force = this.forceShare();
    m.stamina = Number.isNaN(v.stamina) ? 1 : v.stamina;
    m.speed = v.speed;
    m.spread = v.spread;
    m.blade = v.blade;
    m.tilt = v.tilt;
    for (let i = 0; i < 2; i++) {
      this.shieldWas[i] = Number.isNaN(v.shield[i]) ? 0 : v.shield[i];
      this.armourWas[i] = Number.isNaN(v.armour[i]) ? 0 : v.armour[i];
    }
  }

  private forceShare(): number {
    const r = this.view.kit?.resource;
    return r ? clamp(r.value / Math.max(1e-6, r.max), 0, 1) : 1;
  }

  /** What has changed since the last frame: the trail a loss leaves, when things last happened, and the eased numbers. */
  private watch(): void {
    const v = this.view;
    const m = this.m;
    const { t, dt } = this;
    if (v.hp < m.hp - 0.004) m.hpAt = t;
    m.hp = v.hp;
    m.hpTrail = m.hpTrail < v.hp ? v.hp : t - m.hpAt > 0.55 ? Math.max(v.hp, m.hpTrail - dt * 0.55) : m.hpTrail;
    if (v.hull < m.hull - 0.004) {
      m.hullAt = t;
      m.joltV += 5;
      m.tear = 1;
    }
    m.hull = v.hull;
    m.hullTrail = m.hullTrail < v.hull ? v.hull : t - m.hullAt > 0.5 ? Math.max(v.hull, m.hullTrail - dt * 0.5) : m.hullTrail;
    for (let i = 0; i < 2; i++) {
      const s = v.shield[i];
      const a = v.armour[i];
      if (s < this.shieldWas[i] - 0.004 || a < this.armourWas[i] - 0.004) {
        this.sideAt[i] = t;
        m.joltV += 4;
        m.joltX = 0;
        m.joltY = i ? -1 : 1;
        m.tear = 1;
      }
      if (s === s) this.shieldWas[i] = s;
      if (a === a) this.armourWas[i] = a;
    }
    m.force += (this.forceShare() - m.force) * near(dt, 0.07);
    m.stamina += ((v.stamina === v.stamina ? v.stamina : 1) - m.stamina) * near(dt, 0.07);
    m.speed += (v.speed - m.speed) * near(dt, 0.09);
    m.heat += ((v.heat === v.heat ? v.heat : 0) - m.heat) * near(dt, 0.05);
    m.spread += (v.spread - m.spread) * near(dt, 0.045);
    m.blade += (v.blade - m.blade) * near(dt, 0.07);
    m.tilt += (v.tilt - m.tilt) * near(dt, 0.1);
    if (v.who && v.whoKey !== m.who) {
      m.who = v.whoKey;
      m.whoTrail = v.whoHp === v.whoHp ? v.whoHp : 1;
      m.lock = 0;
    }
    if (v.who && v.whoHp === v.whoHp) {
      m.whoHp = v.whoHp;
      m.whoTrail = Math.max(v.whoHp, m.whoTrail - dt * 0.7);
    }
    const key = v.target ? v.targetKey : 0;
    if (key !== m.target) {
      m.target = key;
      if (key) m.targetAt = t;
    }
    const good = v.seat === SEAT_FOOT ? v.who && v.whoAimed && v.whoFoe : v.onLead;
    m.lock += ((good ? 1 : 0) - m.lock) * near(dt, 0.07);
    // A knock: the plate jumps and is sprung back.
    m.joltV += (-m.jolt * 420 - m.joltV * 24) * dt;
    m.jolt += m.joltV * dt;
    m.tear = Math.max(0, m.tear - dt / 0.28);
    const kit = v.kit;
    const all = kit ? kit.slots.length : 0;
    let n = 0;
    for (let i = 0; i < all && n < SLOTS; i++) {
      if (v.slotIcons[i] === 'ic-saber') continue;
      const cd = kit!.slotCooldown(i);
      if (this.slotWas[n] > 0 && cd <= 0) this.slotAt[n] = t;
      this.slotWas[n] = cd;
      this.thing[n++] = i;
    }
    this.things = n;
  }

  /** Whether there is anything to say on foot. Full, unhurt and out of a fight for a while, the gauges and slots fold. */
  private calm(): number {
    const v = this.view;
    const m = this.m;
    const { t } = this;
    if (t - m.hpAt < 0.1 || t - this.tickAt < 0.1 || t - m.hurtAt < 0.1 || m.heat > 0.05 || v.vent === v.vent || (v.who && v.whoAimed && v.whoFoe) || v.hook?.anchorOn) m.fight = t;
    let busy = false;
    for (let i = 0; i < this.things; i++) if (this.slotWas[i] > 0 || v.kit!.slotActive(this.thing[i])) busy = true;
    const fold = !this.kept && t - m.fight > HOLO_TUNE.quiet && v.hp > 0.995 && m.force > 0.99 && m.stamina > 0.98 && !busy;
    return this.ease(E_QUIET, fold ? 0 : 1, 0.14, 0.7);
  }

  private dread(): void {
    const v = this.view;
    const low = v.hp < 0.3 ? (0.3 - v.hp) * 1.6 : 0;
    const a = this.ease(E_DREAD, low, 0.2, 0.6) * (0.8 + 0.2 * Math.sin(this.t * 5));
    if (a > 0.01) this.c!.rimLight(COL.health, a);
  }

  // ---------------------------------------------------------------------------------------------------- finding your way

  private glyph(kind: number, x: number, y: number, r: number, colour: number, alpha: number): void {
    if (kind === DOT_FOE) this.fill(barb(x, y, r), colour, alpha, 4, 6);
    else if (kind === DOT_FRIEND) this.c!.disc(x, y, r * 0.72, colour, alpha, 4, 4);
    else this.fill(star(x, y, r * 0.95), colour, alpha, 4, 4);
  }

  /** Every waypoint where it stands in the world, and the arrow when the tracked one is out of sight. */
  private waypoints(camera: PlateCamera, onFoot: boolean): void {
    const src = this.view.marks;
    if (!src) return;
    const { w, h, u } = this;
    const c = this.c!;
    const strip = onFoot && this.look !== 'compass';
    for (let i = 0; i < src.count; i++) {
      const p = src.marks[i];
      const colour = markColour(p.colour);
      projectPoint(p.x, p.y, p.z, camera, w, h, this.pr);
      const { x, y } = this.pr;
      if (this.edgeFor(x, y, this.pr.behind, 36 * u)) {
        if (p.tracked) this.pointer(this.ex + Math.cos(this.ea) * 6 * u, this.ey + Math.sin(this.ea) * 6 * u, this.ea, 10 * u, colour, 1);
        continue;
      }
      // The compass has the top of the screen on foot, and says the same.
      if (strip && y < 66 * u && Math.abs(x - w / 2) < 200 * u) continue;
      this.glyph(DOT_RIDER, x, y, (p.tracked ? 6.4 : 4.6) * u, colour, p.tracked ? 1 : 0.8);
      const up = p.y - this.view.y;
      if (up > 12 || up < -12) {
        const s = up > 0 ? 1 : -1;
        this.fill(blade(x, y - s * 9 * u, x, y - s * 15 * u, 2.4 * u, 0.2 * u, 0), colour, 0.9);
      }
      if (p.tracked) {
        const step = waypointStep(p.d);
        if (step !== this.farStep) {
          this.farStep = step;
          this.words.say(this.wFar, waypointWords(p.d), COL.ink);
        }
        this.words.put(c, this.wFar, x, y + 17 * u, 0, 0.9);
      }
    }
  }

  /** The compass along the top: a piece of the horizon. With the map up it carries only what the map cannot reach. */
  private compassStrip(): void {
    const v = this.view;
    const { w, u } = this;
    const c = this.c!;
    const R = 760 * u;
    const half = Math.min(w * 0.16, 172 * u);
    const y0 = 26 * u;
    const span = 1.05;
    const bearing = -v.heading;
    // The ticks in four strengths, each strength one shape.
    for (let b = 1; b <= 4; b++) {
      c.shapesBegin();
      for (let d = 0; d < 48; d++) {
        if (d % 12 === 0) continue;
        const a = wrap(d * 7.5 * D2R - bearing);
        if (a > span || a < -span) continue;
        const f = 1 - (a / span) * (a / span);
        const big = d % 6 === 0;
        const even = d % 2 === 0;
        if (Math.ceil(f * (big ? 0.95 : even ? 0.8 : 0.45) * 4) !== b) continue;
        const q = (a / span) * half;
        const y = y0 + R - Math.sqrt(R * R - q * q);
        const l = (big ? 4.4 : even ? 2.6 : 1.2) * u;
        c.shapeAdd(PTS, blade(w / 2 + q, y - l, w / 2 + q, y + l * 0.7, 0.3 * u, 0.3 * u, (big ? 1.6 : 1.1) * u));
      }
      c.shapesEnd(COL.ink, b / 4 - 0.1, 3, 0);
    }
    for (let i = 0; i < 4; i++) {
      const a = wrap(i * 90 * D2R - bearing);
      if (a > span || a < -span) continue;
      const q = (a / span) * half;
      const y = y0 + R - Math.sqrt(R * R - q * q);
      this.letter(i, w / 2 + q, y + 3.6 * u, 1 - (a / span) * (a / span), 12.5 / 11.5);
    }
    const src = v.marks;
    let said = -1;
    let best = 0.16;
    let sx = 0;
    let sy = 0;
    if (src) {
      for (let i = 0; i < src.count; i++) {
        const p = src.marks[i];
        if (this.showMap && p.d <= v.reach) continue;
        const a0 = this.bearingOf(p.x - v.x, p.z - v.z);
        const out = a0 > span || a0 < -span;
        if (out && !p.tracked) continue;
        const a = clamp(a0, -span, span);
        const q = (a / span) * half;
        const x = w / 2 + q;
        const y = y0 + R - Math.sqrt(R * R - q * q);
        const colour = markColour(p.colour);
        if (out) {
          this.pointer(x + (a > 0 ? 14 : -14) * u, y, a > 0 ? 0 : Math.PI, 6 * u, colour, 1);
          continue;
        }
        this.glyph(DOT_RIDER, x, y + 13 * u, (p.tracked ? 5 : 3.9) * u, colour, mix(0.5, 1, 1 - Math.abs(a) / span));
        if (Math.abs(a) < best) {
          best = Math.abs(a);
          said = i;
          sx = x;
          sy = y;
        }
      }
    }
    this.sayMark(said, sx, sy + 31 * u);
  }

  /** The name of the place you are facing, and how far off it is unless its mark in the world is saying so already. */
  private sayMark(i: number, x: number, y: number): void {
    const al = this.ease(E_SAID, i >= 0 ? 1 : 0);
    if (i < 0) return;
    const p = this.view.marks!.marks[i];
    const step = p.tracked ? -2 : waypointStep(p.d);
    const w = this.wSaid;
    if (this.saidOf !== p.name || this.saidStep !== step) {
      this.saidOf = p.name;
      this.saidStep = step;
      this.words.say(w, p.tracked ? p.name : `${p.name}  ${waypointWords(p.d)}`, COL.ink);
    }
    this.words.put(this.c!, w, x, y, 0, al);
  }
  private saidOf = '';
  private saidStep = -1;

  private letter(i: number, x: number, y: number, alpha: number, k: number): void {
    const w = this.wNorth[i];
    if (!w.text) this.words.say(w, 'NESW'[i], COL.ink);
    this.words.put(this.c!, w, x, y, 0, alpha, k);
  }

  // ------------------------------------------------------------------------------------------------------------- the map

  /** A place on the land as the plate has it: answers how far out it is, with where it is in `rx` (right) and `rz` (away). */
  private rx = 0;
  private rz = 0;
  private place(x: number, z: number): number {
    const v = this.view;
    const s = Math.sin(v.heading);
    const c = Math.cos(v.heading);
    const dx = x - v.x;
    const dz = z - v.z;
    this.rx = (-dx * c + dz * s) / v.reach;
    this.rz = (dx * s + dz * c) / v.reach - this.plate.off;
    return Math.sqrt(this.rx * this.rx + this.rz * this.rz);
  }

  /** How high the land stands over the plate at a place on it. */
  private rise(x: number, z: number): number {
    const v = this.view;
    if (!v.land?.version || !this.projector) return 0;
    const lift = v.reach < 300 ? 2 : v.reach < 800 ? 1.7 : 1.4;
    return clamp(((v.land.tallAt(x, z) - this.m.base) * lift) / v.reach, -0.3, 0.3);
  }

  private map(onFoot: boolean): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const m = this.m;
    const { u, t } = this;
    const flat = P.flat;
    const still = P.still;
    const low = this.look === 'compass';
    this.roomAbove(onFoot);
    const most = this.landStrength * easeOut(this.boot * 1.2);
    // A breath of dark behind it, with no edge to it.
    const r = P.r * u * 1.14;
    c.pool(P.cx, P.cy, r, r * P.sin * (1 + 0.15 * P.cos), COL.void, 0.34 * most);
    const land = v.land;
    const pr = this.projector;
    const lit = !!land && land.version > 0 && v.ground && !!pr && !pr.failed;
    // The land comes up out of the bare rings the first time there is any, and goes back into them.
    const up = lit ? this.ease(E_LAND, 1, 0.35) : (this.e[E_LAND] = 0);
    if (lit) {
      const b = land.tallAt(v.x, v.z);
      m.base = Number.isNaN(m.base) || Math.abs(m.base - b) > v.reach ? b : m.base + (b - m.base) * near(this.dt, 0.35);
      pr.drawLand(land, P, v.x, v.z, v.heading, m.base, v.reach, most * up, t, m.tear * m.tear, v.houses);
      pr.layLand(c, P);
    }
    if (up < 0.98) {
      this.thread(0.34, 0.42 * most * (1 - up));
      this.thread(0.67, 0.34 * most * (1 - up));
      this.spokes(0.16 * most * (1 - up));
    }
    this.thread(1, 0.52 * most);
    this.sightLine(0.055 * most);
    if (v.ground) this.outlines();
    if (v.roadN > 1) this.road();
    if (v.guideX === v.guideX) this.guide();
    this.standing(flat, onFoot);
    this.round(flat, low, still);
    if (still && v.ground) this.cut(flat);
    this.hurtRim();
    this.mapWords(flat, still, low, onFoot);
  }

  /** How far up the screen the news begins: over the map and whatever it is saying on foot, and in the corner at any controls. */
  private roomAbove(onFoot: boolean): void {
    const v = this.view;
    let n = 26;
    if (onFoot) {
      const f = PLANS[this.look].foot;
      const top = f.tip > 62;
      n = top ? 189 : Math.round(f.y + f.r * Math.sin(f.tip * D2R) + 41);
      if (v.held) n += 14;
      if (v.weather && this.sinceWord(S_WEATHER, v.weather) < 6) n += 14;
      if (v.city && this.sinceWord(S_CITY, v.city) < 6) n += top ? 24 : 14;
    }
    if (n === this.aboveAt) return;
    this.aboveAt = n;
    this.onAbove?.(n);
  }

  /** A circle round the plate, stronger on its far side. */
  private thread(r: number, alpha: number): void {
    const c = this.c!;
    const P = this.plate;
    for (let b = 1; b <= 3; b++) {
      c.shapesBegin();
      for (let i = 0; i < 24; i++) {
        const s = 0.5 + 0.5 * Math.cos((i * 15 + 7.5) * D2R);
        if (Math.min(3, 1 + Math.floor(s * 3)) !== b) continue;
        for (let k = 0; k < 4; k++) {
          P.orbit(i * 15 + k * 5, r);
          strokePoint(k, P.x, P.y, 0.45 * this.u);
        }
        c.shapeAdd(PTS, strokeEnd(4));
      }
      c.shapesEnd(COL.accent, alpha * (0.3 + b * 0.22), 0, 0);
    }
  }

  private spokes(alpha: number): void {
    const c = this.c!;
    const P = this.plate;
    const turn = degrees(-this.view.heading);
    c.shapesBegin();
    for (let i = 0; i < 12; i++) {
      P.orbit(i * 30 - turn, 0.12);
      const x = P.x;
      const y = P.y;
      P.orbit(i * 30 - turn, 1);
      c.shapeAdd(PTS, blade(x, y, P.x, P.y, 0.8 * this.u, 0.8 * this.u, 0));
    }
    c.shapesEnd(COL.accent, alpha, 0, 0);
  }

  /** What you can see from here: a fan of light ahead of you, going out with distance. */
  private sightLine(alpha: number): void {
    const P = this.plate;
    const far = 0.92 + P.off * 0.9;
    for (let k = 1; k <= 7; k++) {
      const l = (far * k) / 7;
      P.over(0, 0, -P.off);
      PTS[0] = P.x;
      PTS[1] = P.y;
      for (let i = 0; i <= 8; i++) {
        const a = mix(-26, 26, i / 8) * D2R;
        P.over(Math.sin(a) * l, 0, Math.cos(a) * l - P.off);
        PTS[2 + i * 2] = P.x;
        PTS[3 + i * 2] = P.y;
      }
      this.fill(10, COL.ink, alpha * 0.45, 0, 0);
    }
  }

  private outlines(): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    for (let k = 0; k < v.outlines.length; k++) {
      const o = v.outlines[k];
      const n = o.pts.length / 2;
      c.shapesBegin();
      let was = false;
      let x0 = 0;
      let y0 = 0;
      for (let i = 0; i <= n; i++) {
        const q = (i % n) * 2;
        const inside = this.place(o.pts[q], o.pts[q + 1]) < 0.97;
        if (inside) {
          P.over(this.rx, this.rise(o.pts[q], o.pts[q + 1]), this.rz);
          if (was) c.shapeAdd(PTS, blade(x0, y0, P.x, P.y, 0.9 * this.u, 0.9 * this.u, 0));
          x0 = P.x;
          y0 = P.y;
        }
        was = inside;
      }
      c.shapesEnd(o.bad ? COL.warn : COL.ink, 0.5, 2, 0);
    }
  }

  /** The road of a race, as wide as it is, and the next gate across it. */
  private road(): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const u = this.u;
    const n = v.roadN;
    const to = v.roadLoop ? n : n - 1;
    // Whichever pieces of it are on the plate. A piece shorter than a pixel says nothing, so they are taken a few at a time.
    const step = Math.max(1, Math.round(v.reach / 260));
    for (let pass = 0; pass < 2; pass++) {
      c.shapesBegin();
      let was = false;
      let x0 = 0;
      let y0 = 0;
      let w0 = 0;
      for (let i = 0; i <= to; i += step) {
        const q = (i % n) * ROAD_STRIDE;
        const inside = this.place(v.road[q], v.road[q + 1]) < 0.97;
        if (inside) {
          P.over(this.rx, 0.004, this.rz);
          const wide = pass ? 1 * u : Math.max(1.6 * u, ((v.road[q + 2] * 2) / v.reach) * P.r * u * P.n);
          if (was) c.shapeAdd(PTS, blade(x0, y0, P.x, P.y, w0, wide, 0));
          x0 = P.x;
          y0 = P.y;
          w0 = wide;
        }
        was = inside;
      }
      c.shapesEnd(pass ? COL.ink : COL.accent, pass ? 0.85 : 0.2, pass ? 2 : 0, pass ? 3 : 0);
    }
    if (v.gateX === v.gateX && this.place(v.gateX, v.gateZ) < 0.95) {
      const a = this.rx;
      const b = this.rz;
      const half = Math.max(0.07, (v.gateHalf / v.reach) * 1.7);
      P.over(a - half, 0, b);
      const x = P.x;
      const y = P.y;
      P.over(a + half, 0, b);
      this.fill(blade(x, y, P.x, P.y, 0.4 * u, 0.4 * u, 2.6 * u), COL.component, 1, 4.5, 5);
    }
  }

  /**
   * The way to what you are guided to: dashes over the ground, straight, out to the plate's rim. They are counted from the far
   * end, so they lie still on the land while you walk along them. A straight line on the ground is one on the plate, so a point
   * of it is its distance times two numbers; worked out here and not through `place` and `over`, nothing is made for a dash.
   */
  private guide(): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const dx = v.guideX - v.x;
    const dz = v.guideZ - v.z;
    const far = Math.sqrt(dx * dx + dz * dz);
    // Nothing under your own arrow, and nothing once you are all but there.
    const from = v.reach * 0.08;
    if (!(far > from)) return;
    const sin = Math.sin(v.heading);
    const cos = Math.cos(v.heading);
    const gx = dx / far;
    const gz = dz / far;
    const right = (-gx * cos + gz * sin) / v.reach;
    const ahead = (gx * sin + gz * cos) / v.reach;
    // How far along it the rim lies: you may stand nearer one side of the plate than the other.
    const w = ahead * P.off;
    const l = right * right + ahead * ahead;
    const rim = (w + Math.sqrt(w * w + l * (0.94 - P.off * P.off))) / l;
    const to = far < rim ? far : rim;
    const step = (v.reach * 2) / HOLO_TUNE.guideDashes;
    const long = step * HOLO_TUNE.guideShare;
    const half = (HOLO_TUNE.guideWide * this.u) / 2;
    const land = v.ground && this.projector && v.land?.version ? v.land : null;
    const lift = (v.reach < 300 ? 2 : v.reach < 800 ? 1.7 : 1.4) / v.reach;
    c.shapesBegin();
    for (let end = far - Math.floor((far - from) / step) * step; end - long < to; end += step) {
      let x0 = 0;
      let y0 = 0;
      for (let i = 0; i < 2; i++) {
        let d = i ? end : end - long;
        d = d < from ? from : d > to ? to : d;
        // The land's height there, as `rise` has it.
        let up = 0;
        if (land) {
          const cell = land.span / land.n;
          let ci = Math.round((v.x + gx * d - land.x0) / cell - 0.5);
          let cj = Math.round((v.z + gz * d - land.z0) / cell - 0.5);
          ci = ci < 0 ? 0 : ci >= land.n ? land.n - 1 : ci;
          cj = cj < 0 ? 0 : cj >= land.n ? land.n - 1 : cj;
          up = (land.data[cj * land.n + ci] - this.m.base) * lift;
          up = up < -0.3 ? -0.3 : up > 0.3 ? 0.3 : up;
        }
        const z = ahead * d - P.off;
        const n = P.away - (up * P.sin - z * P.cos);
        const x = P.cx + (P.k * right * d) / n;
        const y = P.cy - (P.k * (up * P.cos + z * P.sin)) / n;
        if (!i) {
          x0 = x;
          y0 = y;
          continue;
        }
        const q = half / (Math.sqrt((x - x0) * (x - x0) + (y - y0) * (y - y0)) || 1);
        const nx = (y0 - y) * q;
        const ny = (x - x0) * q;
        PTS[0] = x0 + nx;
        PTS[1] = y0 + ny;
        PTS[2] = x + nx;
        PTS[3] = y + ny;
        PTS[4] = x - nx;
        PTS[5] = y - ny;
        PTS[6] = x0 - nx;
        PTS[7] = y0 - ny;
        c.shapeAdd(PTS, 4);
      }
    }
    c.shapesEnd(COL.component, 0.95, 3, 3);
  }

  /** Everything that stands on the plate, the far ones first: services, waypoints, people and ships, and you. */
  private standing(flat: boolean, onFoot: boolean): void {
    const v = this.view;
    const P = this.plate;
    const places = Math.min(48, v.placeN);
    const marks = v.marks ? Math.min(40, v.marks.count) : 0;
    let n = 0;
    if (v.ground) for (let i = 0; i < places; i++) if (this.place(v.places[i * PLACE_STRIDE], v.places[i * PLACE_STRIDE + 1]) < 0.96) this.stand(n++, i, this.rz);
    for (let i = 0; i < marks; i++) {
      const p = v.marks!.marks[i];
      const l = this.place(p.x, p.z);
      if (l > 0.97 && (flat || !onFoot) && !p.tracked) continue;
      this.stand(n++, 100 + i, l > 0.97 ? this.rz / l : this.rz);
    }
    for (let i = 0; i < v.dotN; i++) {
      const l = this.place(v.dots[i * DOT_STRIDE], v.dots[i * DOT_STRIDE + 2]);
      if (l > 0.97 && v.dots[i * DOT_STRIDE + 3] !== DOT_FOE) continue;
      if (l > 0.97 && onFoot) continue;
      this.stand(n++, 200 + i, l > 0.97 ? this.rz / l : this.rz);
    }
    this.stand(n++, 1000, -P.off);
    for (let i = 0; i < n; i++) this.standOne(this.order[i], flat);
  }

  /** One more on the plate, put in its place far to near. */
  private stand(n: number, what: number, away: number): void {
    let i = n;
    while (i > 0 && this.depth[i - 1] < away) {
      this.depth[i] = this.depth[i - 1];
      this.order[i] = this.order[i - 1];
      i--;
    }
    this.depth[i] = away;
    this.order[i] = what;
  }

  private standOne(what: number, flat: boolean): void {
    const v = this.view;
    const P = this.plate;
    const c = this.c!;
    const u = this.u;
    if (what === 1000) {
      P.over(0, 0, -P.off);
      this.fill(dart(P.x, P.y, 5.4 * 1.15 * u * (flat ? 1 : P.n), -wrap(v.facing - v.heading)), COL.ink, 1, 4.5, 5);
      return;
    }
    if (what < 100) {
      const o = what * PLACE_STRIDE;
      this.place(v.places[o], v.places[o + 1]);
      P.over(this.rx, this.rise(v.places[o], v.places[o + 1]), this.rz);
      const kind = v.places[o + 2];
      const r = 2.7 * u;
      if (kind === PLACE_PORT) this.fill(triangle(P.x, P.y, r, 1), COL.accent, 0.85, 3, 0);
      else if (kind === PLACE_BANK) this.fill(square(P.x, P.y, r), COL.accent, 0.85, 3, 0);
      else c.disc(P.x, P.y, r, COL.accent, 0.85, 3, 0);
      return;
    }
    if (what < 200) {
      const p = v.marks!.marks[what - 100];
      const l = this.place(p.x, p.z);
      const out = l > 0.97;
      const a = out ? this.rx / l : this.rx;
      const b = out ? this.rz / l : this.rz;
      const up = out ? 0 : this.rise(p.x, p.z);
      const colour = markColour(p.colour);
      P.over(a, up, b);
      const r = (p.tracked ? 5 : 3.8) * u * (flat ? 1 : mix(0.85, P.n, 0.5));
      if (flat || out) this.glyph(DOT_RIDER, P.x, P.y, r, colour, 1);
      else {
        const x = P.x;
        const y = P.y;
        P.over(a, up + 0.11, b);
        this.fill(blade(x, y, P.x, P.y, 0.5 * u, u, 0), colour, 0.8, 2, 0);
        this.glyph(DOT_RIDER, P.x, P.y, r, colour, 1);
      }
      return;
    }
    const o = (what - 200) * DOT_STRIDE;
    const x = v.dots[o];
    const z = v.dots[o + 2];
    const kind = v.dots[o + 3];
    const picked = v.dots[o + 4] > 0;
    const colour = DOT_COLOURS[kind] ?? COL.ink;
    const l = this.place(x, z);
    const a = l > 0.97 ? this.rx / l : this.rx;
    const b = l > 0.97 ? this.rz / l : this.rz;
    if (kind === DOT_RIDER) {
      // Somebody racing you: small, with more light than body.
      P.over(a, v.ground ? this.rise(x, z) : 0, b);
      c.pool(P.x, P.y, 6.5 * u * P.n, 3.4 * u * P.n, colour, 0.42);
      c.disc(P.x, P.y, 1.75 * u * P.n, colour, 1, 2, 6);
      return;
    }
    // In the air a contact stands on a stalk from the plate to where it is, over you or under you.
    const high = (v.dots[o + 1] - v.y) / v.reach;
    const air = v.seat === SEAT_SHIP;
    const hi = air ? clamp(high * 1.4, -0.5, 0.5) : v.ground ? this.rise(x, z) : 0;
    P.over(a, air ? 0 : hi, b);
    const r = (picked ? 5.4 : 4) * u * (flat ? 1 : mix(0.85, P.n, 0.5));
    let gx = P.x;
    let gy = P.y;
    if (air && !flat) {
      c.pool(gx, gy, 5 * u, 2 * u, colour, 0.6);
      P.over(a, hi, b);
      this.fill(blade(gx, gy, P.x, P.y, 0.4 * u, 1.2 * u, 0), colour, 0.75, 2, 0);
      gx = P.x;
      gy = P.y;
    }
    this.glyph(kind, gx, gy, r, colour, 1);
    if (picked) for (let s = 0; s < 2; s++) this.fill(crescent(gx, gy, 9.5 * u, s * Math.PI - 0.7, s * Math.PI + 0.7, 1.5 * u, 0.75), colour, 1);
  }

  /** The way round it: a letter for north (all four on the compass), and ticks where there is room for them. */
  private round(flat: boolean, low: boolean, still: boolean): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const u = this.u;
    if (!v.ground) return;
    const turn = degrees(-v.heading);
    for (let i = 0; i < (low ? 4 : 1); i++) {
      const a = i * 90 - turn;
      P.orbit(a, flat ? 0.87 : 1);
      this.letter(i, P.x, P.y + 3.6 * u, flat ? 0.95 : mix(0.45, 1, 0.5 + 0.5 * Math.cos(a * D2R)), (i ? 10 / 11.5 : 1) * (flat ? 1 : mix(0.95, P.n, 0.4)));
    }
    if (!low && !flat) return;
    if (!still) return;
    for (let b = 1; b <= 4; b++) {
      c.shapesBegin();
      for (let i = 0; i < 36; i++) {
        if (i % 9 === 0 && (low || i === 0)) continue;
        const a = i * 10 - turn;
        const f = 0.5 + 0.5 * Math.cos(a * D2R);
        if (Math.max(1, Math.ceil(f * 4)) !== b) continue;
        P.orbit(a, 0.975);
        const x = P.x;
        const y = P.y;
        P.orbit(a, i % 3 ? 1.01 : 1.035);
        c.shapeAdd(PTS, blade(x, y, P.x, P.y, u, 0.5 * u, 0));
      }
      c.shapesEnd(COL.ink, mix(0.16, 0.75, (b - 0.5) / 4) * (low ? 1 : 0.75), 2, 0);
    }
  }

  /** The world's name cut into the plate in Aurebesh, and the sector's on the other side of it. */
  private cut(flat: boolean): void {
    if (!this.runes) return;
    const v = this.view;
    const P = this.plate;
    const c = this.c!;
    const u = this.u;
    const px = P.r * u;
    this.cutFar.set(v.planet, 'rim', this.stamp);
    if (flat) {
      this.cutFar.draw(c, P, 180, 0.915, 6.6, px, u, 0.75, -1);
      return;
    }
    const turn = degrees(-v.heading);
    this.cutNear.set(v.region || v.planet, 'rim', this.stamp);
    this.cutFar.draw(c, P, 45 - turn, 0.84, 11, px, u, 0.62, 1);
    this.cutNear.draw(c, P, 225 - turn, 0.84, 11, px, u, 0.62, 1);
  }

  /** A stroke of red on the rim toward each blow. */
  private hurtRim(): void {
    if (!this.showBlows) return;
    const P = this.plate;
    for (let k = 0; k < BLOWS; k++) {
      const f = 1 - (this.t - this.blowAt[k]) / HOLO_TUNE.blowSeconds;
      if (f <= 0) continue;
      const a = wrap(this.blowAngle[k] - this.view.heading) * -1;
      for (let i = 0; i <= 16; i++) {
        P.orbit(a / D2R + mix(-26, 26, i / 16) * f, 0.97);
        strokePoint(i, P.x, P.y, 1.5 * this.u * Math.sin((i / 16) * Math.PI));
      }
      this.fill(strokeEnd(17), COL.bad, 0.5 * f, 2, 5);
    }
  }

  private mapWords(flat: boolean, still: boolean, low: boolean, onFoot: boolean): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const W = this.words;
    const { u, h } = this;
    // What a place is called when you face it, where there is no strip along the top to say it.
    if (!flat && still && v.marks && v.ground && (low || !onFoot)) {
      let said = -1;
      let best = 0.3;
      for (let i = 0; i < v.marks.count; i++) {
        const p = v.marks.marks[i];
        if (p.d <= v.reach) continue;
        const a = Math.abs(this.bearingOf(p.x - v.x, p.z - v.z));
        if (a >= best) continue;
        best = a;
        said = i;
      }
      if (said >= 0) P.orbit(this.bearingOf(v.marks.marks[said].x - v.x, v.marks.marks[said].z - v.z) / D2R, 1);
      const x = P.x;
      P.orbit(0, 1);
      this.sayMark(said, x, P.y - 18 * u);
    }
    if (!still) return;
    const here = v.locX === v.locX;
    if (here) {
      const a = Math.round(v.locX);
      const b = Math.round(v.locZ);
      const of = flat ? '' : v.city || v.planet;
      const clock = flat ? '' : v.clock;
      if (a !== this.locA || b !== this.locB || of !== this.locOf || clock !== this.locClock) {
        this.locA = a;
        this.locB = b;
        this.locOf = of;
        this.locClock = clock;
        W.say(this.wPlace, `${of ? `${of}  ` : ''}${a}, ${b}${clock ? `  ${clock}` : ''}`, COL.ink);
      }
    }
    if (flat) {
      if (v.ground) {
        W.say(this.wPlanet, v.planet, COL.ink);
        W.put(c, this.wPlanet, P.cx, P.cy - 38 * u, 0, 0.95);
        if (here) W.put(c, this.wPlace, P.cx, P.cy + 44 * u, 0, 0.85);
        if (v.clock) {
          W.say(this.wClock, v.clock, COL.ink);
          W.put(c, this.wClock, P.cx, P.cy + 33 * u, 0, 0.85);
        }
      }
      let y = P.cy - 84 * u;
      y = this.over(E_HELD, this.wHeld, v.held, COL.warn, y, v.held ? 1 : 0);
      const sky = this.sinceWord(S_WEATHER, v.weather) < 6 && v.weather ? 1 : 0;
      y = this.over(E_WEATHER, this.wWeather, v.weather, COL.ink, y, sky);
      const a = this.ease(E_CITY, v.city && this.sinceWord(S_CITY, v.city) < 6 ? 1 : 0);
      if (v.city && a > 0.02) this.title(this.wCity, this.wCityRune, v.city, COL.ink, P.cx, y - 9 * u, 0, a);
      return;
    }
    if (here && v.ground) {
      P.orbit(180, low ? 0.7 : onFoot ? 1.13 : 1.24);
      W.put(c, this.wPlace, P.cx, low ? P.y + 3 * u : Math.min(h - 6 * u, P.y + 12 * u), 0, low ? 0.9 : 0.8);
    }
    if (!onFoot) return;
    let y = P.cy - P.r * P.sin * u - 36 * u;
    y = this.over(E_HELD, this.wHeld, v.held, COL.warn, y, v.held ? 1 : 0);
    const a = this.ease(E_CITY, v.city && this.sinceWord(S_CITY, v.city) < 6 ? 1 : 0);
    if (v.city && a > 0.02) {
      W.say(this.wCityLine, v.city, COL.ink);
      W.put(c, this.wCityLine, P.cx, y, 0, a);
      y -= 14 * u * a;
    }
    this.over(E_WEATHER, this.wWeather, v.weather, COL.ink, y, this.sinceWord(S_WEATHER, v.weather) < 6 && v.weather ? 1 : 0);
  }
  private locClock = '';

  /** One of the lines that stand over the map while they have something to say. Answers where the next one goes. */
  private over(ease: number, w: Word, text: string, colour: number, y: number, want: number): number {
    const a = this.ease(ease, want);
    if (a < 0.02) return y;
    if (text) this.words.say(w, text, colour);
    this.words.put(this.c!, w, this.plate.cx, y, 0, a);
    return y - 14 * this.u;
  }

  // ---------------------------------------------------------------------------------------------- what you are made of

  /**
   * One gauge on the plate's rim: a faint thread the length of it with a mote at each quarter, what there is on top swelling
   * from nothing to a point of light, and what has just gone in red. Where it lies is only ever a place to move to, so when
   * you change seats they travel.
   */
  private gauge(k: number, v: number, was: number, colour: number, alpha: number, colour2 = -1, v2 = 0, tick = 0): void {
    const view = this.view;
    const want = alpha > 0 ? arcOf(this.look, view.seat, k, !!view.kit?.resource) : null;
    const al = this.ease(E_GAUGE + k, want ? alpha : 0, 0.18, 0.3);
    const o = k * 4;
    const s = k * 6;
    const A = this.arcs;
    const S = this.said;
    if (want) {
      if (!this.arcSet[k]) {
        this.arcSet[k] = 1;
        for (let i = 0; i < 4; i++) A[o + i] = want[i];
      }
      const q = near(this.dt, 0.2);
      for (let i = 0; i < 4; i++) A[o + i] += (want[i] - A[o + i]) * q;
      S[s] = v;
      S[s + 1] = was;
      S[s + 2] = colour;
      S[s + 3] = colour2;
      S[s + 4] = v2;
      S[s + 5] = tick;
    } else {
      // Going: it goes as it last was.
      v = S[s];
      was = S[s + 1];
      colour = S[s + 2];
      colour2 = S[s + 3];
      v2 = S[s + 4];
      tick = S[s + 5];
    }
    if (!this.arcSet[k] || al < 0.02) {
      if (!want) this.arcSet[k] = 0;
      return;
    }
    const c = this.c!;
    const P = this.plate;
    const u = this.u;
    const from = A[o];
    const to = A[o + 1];
    const r = A[o + 2];
    const wide = A[o + 3];
    for (let i = 0; i <= 26; i++) {
      P.orbit(mix(from, to, i / 26), r);
      strokePoint(i, P.x, P.y, 0.42 * u * Math.pow(Math.sin(clamp(i / 26, 0.02, 0.98) * Math.PI), 0.4));
    }
    this.fill(strokeEnd(27), colour, 0.5 * al, 3, 0);
    for (let i = 1; i < 4; i++) {
      P.orbit(mix(from, to, i / 4), r);
      c.disc(P.x, P.y, 0.85 * u, colour, 0.75 * al, 0, 0);
    }
    if (was > v + 0.004) this.fill(this.gaugeStroke(from, to, r, wide * 0.8, clamp(was, 0, 1)), COL.bad, 0.85 * al, 4.5, 4);
    if (v2 > 0.004 && colour2 >= 0) this.fill(this.gaugeStroke(from, to, r, wide, clamp(v2, 0, 1)), colour2, al * (v > 0.02 ? 0.5 : 1), 4.5, 0);
    if (v > 0.004) {
      const q = clamp(v, 0, 1);
      // A shape with a glow is filled twice: this is the alpha that comes out as the one asked for.
      this.fill(this.gaugeStroke(from, to, r, wide, q), colour, 1 - Math.sqrt(1 - Math.min(0.99, al)), 3.5, 3);
      P.orbit(mix(from, to, q), r);
      this.spark(P.x, P.y, wide * 0.34 * P.n, COL.ink, al * 0.7, 4);
    }
    if (tick > 0 && tick < 0.995) {
      P.orbit(mix(from, to, tick), r - 0.045);
      const x = P.x;
      const y = P.y;
      P.orbit(mix(from, to, tick), r + 0.05);
      this.fill(blade(x, y, P.x, P.y, 1.5 * u, 1.5 * u, 0), COL.ink, al);
    }
  }

  private gaugeStroke(from: number, to: number, r: number, wide: number, share: number): number {
    const P = this.plate;
    for (let i = 0; i <= 26; i++) {
      const s = i / 26;
      P.orbit(mix(from, to, s * share), r);
      strokePoint(i, P.x, P.y, (wide * P.n * this.u * clamp(s * 9 * share + 0.12, 0, 1)) / 2);
    }
    return strokeEnd(27);
  }

  /** What a gauge is, said for a moment when it moves. */
  private named(k: number, text: string, value: number, colour: number, alpha = 1): void {
    const since = this.sinceNumber(S_NAME + k, value, 0.012);
    if (!this.arcSet[k] || !this.plate.still) return;
    const a = this.ease(E_NAME + k, since < 1.8 ? 1 : 0, 0.1, 0.4) * alpha;
    if (a < 0.02) return;
    const P = this.plate;
    const u = this.u;
    const o = k * 4;
    const W = this.words;
    W.say(this.wGauge[k], text, colour);
    if (k === G_LIFE) {
      const flat = P.flat;
      P.orbit(flat ? 180 : 218, this.arcs[o + 2] + (flat ? 0.16 : 0.26));
      W.put(this.c!, this.wGauge[k], Math.max(P.x, flat ? 0 : 34 * u), P.y + (flat ? 9 : 5) * u, flat ? 0 : 1, a * 0.9);
    } else {
      P.orbit(this.arcs[o + 1], this.arcs[o + 2] + 0.12);
      W.put(this.c!, this.wGauge[k], P.x, P.y, P.x > P.cx ? -1 : 1, a * 0.9);
    }
  }

  /** How strong a gauge stands so long after it was last taken from. */
  private firm(since: number): number {
    return mix(HOLO_TUNE.gaugeRest, HOLO_TUNE.gaugeFirm, clamp(1.7 - since, 0, 1));
  }

  private rim(calm: number): void {
    const v = this.view;
    const m = this.m;
    const { t } = this;
    const foot = v.seat === SEAT_FOOT;
    const life = foot ? v.hp : v.hull;
    const low = life < 0.3;
    const blink = low ? 0.72 + 0.28 * Math.sin(t * 7) : 1;
    if (foot) {
      const forced = !!v.kit?.resource;
      this.gauge(G_LIFE, v.hp, m.hpTrail, low ? COL.bad : COL.ink, blink * (low ? 0.9 : this.firm(t - m.hpAt)) * calm);
      this.gauge(G_SPEND, m.force, 0, COL.accent, forced ? 0.66 * calm : 0);
      const has = v.stamina === v.stamina;
      this.gauge(G_WIND, m.stamina, 0, v.tired ? COL.bad : COL.muted, has && (m.stamina < 0.99 || this.kept) ? (v.tired ? 0.9 : 0.7) * calm : 0);
      this.gauge(G_FORE, 0, 0, COL.shield, 0);
      this.gauge(G_AFT, 0, 0, COL.shield, 0);
      this.gauge(G_HEAT, 0, 0, COL.hot, 0);
      this.named(G_LIFE, 'Health', v.hp, low ? COL.bad : COL.ink);
      if (forced) this.named(G_SPEND, GAUGE_NAMES[1], m.force, COL.accent);
      if (has) this.named(G_WIND, v.tired ? 'Out of breath' : GAUGE_NAMES[2], m.stamina, COL.muted);
      return;
    }
    const most = Math.max(1, v.most);
    this.gauge(G_LIFE, v.hull, m.hullTrail, low ? COL.bad : COL.ink, v.hull === v.hull ? blink * (low ? 0.9 : this.firm(t - m.hullAt)) : 0);
    this.gauge(G_SPEND, clamp(m.speed / most, 0, 1), 0, v.boosting ? COL.hot : COL.accent, v.boosting ? 0.76 : 0.64, -1, 0, v.top / most);
    const has = v.boost === v.boost;
    this.gauge(G_WIND, has ? v.boost : 0, 0, COL.hot, has ? (v.boost > 0.99 ? 0.4 : 0.66) : 0);
    const warm = v.engineHeat;
    const bad = warm > 0.7 || v.locked;
    if (warm === warm) this.gauge(G_HEAT, warm, 0, bad ? COL.bad : COL.hot, bad ? 0.9 : warm < 0.03 ? 0.3 : 0.66);
    else {
      // With no engine to overheat the same place under the hull's is the rider's own health, while there is any to win back.
      const sore = v.seat === SEAT_RIDE && v.hp < 0.995;
      const dying = v.hp < 0.3;
      this.gauge(G_HEAT, v.hp, m.hpTrail, dying ? COL.bad : COL.ink, sore ? (dying ? 0.9 : this.firm(t - m.hpAt)) : 0);
      if (sore) this.named(G_HEAT, 'Health', v.hp, dying ? COL.bad : COL.ink);
    }
    for (let i = 0; i < 2; i++) {
      const s = v.shield[i];
      const a = v.armour[i];
      const any = s === s || a === a;
      this.gauge(i ? G_AFT : G_FORE, s === s ? s : 0, 0, COL.shield, any ? Math.min(1, this.firm(t - this.sideAt[i]) * 1.04) : 0, COL.armour, a === a ? a : 0);
    }
    this.named(G_LIFE, 'Hull', v.hull, COL.ink);
  }

  /** What is left of a breath: a still row of small lights over the prompts, going out one at a time. */
  private breath(onFoot: boolean): void {
    const v = this.view;
    const on = onFoot && v.breath === v.breath;
    if (!on) {
      this.m.under = -99;
      this.ease(E_BREATH, 0);
      return;
    }
    if (this.m.under < 0) this.m.under = this.t;
    const c = this.c!;
    const u = this.u;
    const n = 11;
    const colour = v.breath < 0.25 && Math.sin(this.t * 9) > 0 ? COL.bad : COL.shield;
    const y = this.h - (this.footRoom() + 24) * u;
    const full = Math.ceil(v.breath * n);
    for (let i = 0; i < n; i++) c.disc(this.w / 2 + (i - (n - 1) / 2) * 6.5 * u, y, 1.15 * u, colour, i < full ? 0.85 : 0.2, 2.5, i < full ? 2 : 0);
    this.words.say(this.wBreath, 'Breath', v.breath < 0.25 ? COL.bad : COL.shield);
    this.words.put(c, this.wBreath, this.w / 2, y - 7 * u, 0, 0.7 * this.ease(E_BREATH, this.t - this.m.under < 2.5 ? 1 : 0));
  }

  /** How many units up from the foot of the screen the prompts stand (`hud.css` has the same three). */
  private footRoom(): number {
    return this.view.seat !== SEAT_FOOT ? 142 : this.slotsMiddle || this.look === 'compass' ? 96 : 42;
  }

  // ------------------------------------------------------------------------------------------------- what stands beside it

  private sign(id: string, x: number, y: number, k: number, colour: number, alpha: number): void {
    const c = this.c!;
    const s = signFor(id);
    c.shapesBegin();
    for (let i = 0; i < s.length; i++) {
      const p = s[i];
      for (let j = 0; j < p.length; j += 2) {
        PTS[j] = x + p[j] * k;
        PTS[j + 1] = y + p[j + 1] * k;
      }
      c.shapeAdd(PTS, p.length / 2);
    }
    c.shapesEnd(colour, alpha, 0, 0);
  }

  /** What you can do, as small things of light, each on its own patch of it. `show` is how far they have come up. */
  private slots(show: number): void {
    const v = this.view;
    const kit = v.kit;
    const n = this.things;
    if (!kit || !n || show < 0.02) return;
    const c = this.c!;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    const { u, t, h, w } = this;
    const gap = 34 * u;
    const z = 36 * u;
    const foot = PLANS[this.look].foot;
    const x0 = this.slotsMiddle ? w / 2 - ((n - 1) * gap) / 2 : (foot.x + PLANS[this.look].side) * u;
    const y = h - 40 * u;
    const pool = kit.resource ? kit.resource.value : Infinity;
    const was = c.fade;
    for (let i = 0; i < n; i++) {
      const cold = this.slotWas[i] > 0;
      const k = E_SLOT + i;
      this.e[k] += ((cold ? 0 : 1) - this.e[k]) * near(this.dt, cold ? 0.05 : 0.11);
      const at = this.thing[i];
      if (pr) pr.setThing(i, v.slotIcons[at] ?? '', this.e[k] * show, kit.slotActive(at), t, this.slotModel?.(at, kit.slots[at].name) ?? null);
    }
    pr?.drawThings(n, t);
    c.fade = was * clamp(show * 1.4, 0, 1);
    for (let i = 0; i < n; i++) {
      const at = this.thing[i];
      const slot = kit.slots[at];
      if (slot.cost !== this.slotCostOf[i]) {
        this.slotCostOf[i] = slot.cost;
        this.slotCost[i] = Number.parseFloat(slot.cost) || 0;
      }
      const cost = this.slotCost[i];
      const cold = this.slotWas[i] > 0;
      const dear = !cold && cost > pool + 0.001;
      const on = kit.slotActive(at);
      const x = x0 + i * gap;
      const fresh = clamp(1 - (t - this.slotAt[i]) / 0.6, 0, 1);
      const wait = cold || dear;
      const rx = z * 0.46;
      const ry = rx * 0.3;
      const colour = on ? COL.hot : COL.accent;
      const id = v.slotIcons[at] ?? '';
      c.pool(x, y, rx * (1.15 + fresh), ry * (1.15 + fresh), fresh > 0.05 ? COL.ink : colour, on ? 0.75 : wait ? 0.16 : 0.42 + fresh * 0.4);
      if (wait) {
        // What is left to wait, run round its patch, and the thing itself laid flat and faint where it will be.
        const share = cold ? 1 - clamp(this.slotWas[i], 0, 1) : clamp(pool / Math.max(1e-6, cost), 0, 1);
        for (let j = 0; j <= 24; j++) {
          const a = -Math.PI / 2 + (j / 24) * TAU * share;
          strokePoint(j, x + Math.cos(a) * rx, y + Math.sin(a) * ry, (mix(0.3, 1.05, j / 24) * u) / 2 + 0.2);
        }
        if (share > 0.01) this.fill(strokeEnd(25), COL.ink, 0.95, 3, 3);
        this.sign(id, x, y - z * 0.34, (z / 27) * 0.8, COL.ink, 0.26);
      }
      const up = this.e[E_SLOT + i];
      if (pr) pr.putThing(c, i, x, y + 1.5 * u, z, dear ? 0.28 : 1);
      else if (up > 0.05 && !wait) this.sign(id, x, y - z * 0.36, z / 27, colour, up);
      this.words.say(this.wKeys[i], v.slotKeys[at] ?? slot.key, COL.ink);
      this.words.put(c, this.wKeys[i], x, y + 15 * u, 0, wait ? 0.3 : 0.55);
    }
    c.fade = was;
  }

  /** What you hold, as itself: the gun turning a little, or a saber's hilt with the start of a thin beam while it is lit. */
  private hands(show: number): void {
    const v = this.view;
    const c = this.c!;
    const { u, w, h, t } = this;
    const m = this.m;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    const was = c.fade;
    c.fade = was * clamp(show, 0, 1);
    const x = w - 76 * u;
    const y = h - 46 * u + (1 - show) * 22 * u;
    const pair = !!v.left && v.left !== v.right;
    const look = this.look1;
    look.colour = COL.accent;
    look.hot = COL.hot;
    look.mark = 0;
    look.jolt = 0;
    if (v.saber) {
      look.lean = 0;
      look.body = 0.6;
      look.line = 0.5;
      look.rake = 0.16;
      // The stance by how the hilt lies: the strong stance raised, the fast one low. The second of a pair crosses the first.
      const a = (0.62 - (m.tilt * 0.425) / 45) * (pair ? 1.25 : 1);
      const z = 42 * u;
      const out = z * 0.455;
      const l = 47 * u * clamp(m.blade, 0, 1);
      for (let k = 0; k < (pair ? 2 : 1); k++) {
        const X = x + (k ? -38 : 20) * u;
        const dx = k ? Math.cos(a) : -Math.cos(a);
        const dy = -Math.sin(a);
        if (l > 1) {
          this.edgeOfLight(X + dx * out, y + dy * out, dx, dy, l);
          if (v.staff) this.edgeOfLight(X - dx * out, y - dy * out, -dx, -dy, l * 0.8);
        }
        const root = k ? v.left : (v.right ?? v.left ?? pr?.hilt ?? null);
        if (pr && root) {
          if (pr.shot(2 + k, root, pr.turnAlong(root, t, dx, dy, 0.5 + t * 0.12, true), look, t)) pr.put(c, 2 + k, X, y, z * 1.12, 1);
        } else this.fill(blade(X - dx * out, y - dy * out, X + dx * out, y + dy * out, 3.4 * u, 4.2 * u, 0.6 * u), COL.accent, 0.8, 3, 0);
      }
    } else if (pr) {
      look.lean = 0.16;
      look.body = 0.36;
      look.line = 0.75;
      look.rake = 0.26;
      look.mark = m.heat > 0.6 ? (m.heat - 0.6) * 1.6 : 0;
      for (let k = pair ? 1 : 0; k >= 0; k--) {
        const root = k ? v.left : (v.right ?? v.left);
        if (root && pr.shot(2 + k, root, pr.turnAlong(root, t, -1, 0, 0.32 + Math.sin(t * 0.8) * 0.1, false), look, t)) pr.put(c, 2 + k, x - (k ? 20 : 0) * u, y - (k ? 16 : 0) * u, 108 * u, k ? 0.5 : 0.86);
      }
    }
    const since = Math.min(this.sinceWord(S_WEAPON, v.weapon), this.sinceStyle(v.style));
    const a = this.ease(E_WEAPON, since < 2.6 ? 1 : 0);
    if (v.weapon && a > 0.02) this.title(this.wWeapon, this.wWeaponRune, v.weapon, COL.ink, w - 26 * u, h - 84 * u, 1, a);
    if (v.style && a > 0.02) {
      this.words.say(this.wStyle, v.style, COL.ink);
      this.words.put(c, this.wStyle, w - 26 * u, h - 22 * u, 1, a * 0.8);
    }
    c.fade = was;
  }
  /** The start of a lit blade: a soft light round a thin one, whole at the hilt and run out a little way along. */
  private edgeOfLight(x: number, y: number, dx: number, dy: number, l: number): void {
    const c = this.c!;
    const u = this.u;
    const turn = Math.atan2(dy, dx);
    c.beam(x, y, turn, l, 9 * u, COL.accent, 0.24);
    c.beam(x, y, turn, l, 4.4 * u, COL.accent, 0.46);
    c.beam(x, y, turn, l, 2.2 * u, COL.ink, 1);
  }
  private styleWas = '';
  private styleAt = -99;
  private sinceStyle(s: string): number {
    if (s !== this.styleWas) {
      this.styleWas = s;
      this.styleAt = this.t;
    }
    return this.t - this.styleAt;
  }

  /** How far to either side of the middle the two models stand, in units. */
  private aside(): number {
    return PLANS[this.look].craft.r * 1.22 + 102;
  }

  /** Your craft on the left of the land, turned as it is turned, with its speed by the gauge and whatever is wrong with it. */
  private mine(show: number): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const W = this.words;
    const { u, w, h, t } = this;
    const m = this.m;
    const x = w / 2 - this.aside() * u;
    const y = h - 54 * u;
    const was = c.fade;
    c.fade = was * show;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (pr && v.own && v.ownTurn) {
      c.pool(x, y + 24 * u, 52 * u, 13 * u, COL.accent, 0.4);
      const look = this.look1;
      look.colour = COL.accent;
      look.hot = COL.bad;
      look.mark = v.hull < 0.35 ? 0.55 : 0;
      look.jolt = m.tear > 0.05 ? 0.08 * m.tear : 0;
      look.lean = v.seat === SEAT_RIDE ? 0.5 : 0.34;
      look.body = 0.36;
      look.line = 0.85;
      look.rake = 0.26;
      if (pr.shot(0, v.own, v.ownTurn, look, t)) pr.put(c, 0, x, y + (1 - easeOut(show)) * 30 * u, 124 * u, 1);
    }
    let b = y - 50 * u;
    for (let i = 0; i < v.parts && i < 3; i++) {
      const left = v.partLeft[i];
      const gone = left <= 0;
      const pct = Math.round(left * 100);
      const word = this.wParts[i];
      if (this.partOf[i] !== v.partName[i] || this.partAt[i] !== pct) {
        this.partOf[i] = v.partName[i];
        this.partAt[i] = pct;
        W.say(word, gone ? `${v.partName[i]} down` : `${v.partName[i]} ${pct}%`, gone ? COL.bad : COL.warn);
      }
      W.put(c, word, x, b, 0, 1);
      b -= 14 * u;
    }
    const arc = arcOf(this.look, v.seat === SEAT_FOOT ? SEAT_SHIP : v.seat, G_SPEND, false);
    if (arc && v.seat !== SEAT_FOOT) {
      P.orbit(mix(arc[0], arc[1], 0.56), arc[2] + 0.085);
      W.count(this.wSpeed, Math.round(m.speed * 3.6), '', v.boosting ? COL.hot : COL.ink);
      W.put(c, this.wSpeed, P.x - 2 * u, P.y + 3 * u, 1, 0.68);
    }
    const a = this.ease(E_STATE, v.state && this.sinceWord(S_STATE, v.state) < 2.4 ? 1 : v.stateBad && v.state ? 1 : 0);
    if (v.state) W.say(this.wState, v.state, v.stateBad ? COL.bad : COL.ink);
    W.put(c, this.wState, x, h - 11 * u, 0, a);
    if (this.runes && v.craft) {
      if (this.craftOf !== v.craft) {
        this.craftOf = v.craft;
        W.say(this.wCraft, runeText(v.craft), COL.accent);
      }
      W.put(c, this.wCraft, x, h - 11 * u, 0, 0.55 * (1 - a));
    }
    c.fade = was;
  }
  private readonly partOf = ['', '', ''];
  private readonly partAt = new Float64Array(3).fill(-1);
  private craftOf = '';

  /** Whoever you have picked, on the right of the land, turned the way they are turned, with their one line of health under them. */
  private theirs(show: number): void {
    const v = this.view;
    const c = this.c!;
    const W = this.words;
    const { u, w, h, t } = this;
    const a = this.ease(E_TARGET, v.target ? 1 : 0, 0.12, 0.2) * show;
    if (!v.target || a < 0.02) return;
    const x = w / 2 + this.aside() * u;
    const y = h - 54 * u;
    const colour = v.targetFriend ? COL.good : COL.bad;
    const was = c.fade;
    c.fade = was * a;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (pr && v.targetModel && v.targetTurn) {
      c.pool(x, y + 20 * u, 48 * u, 12 * u, colour, 0.38);
      const look = this.look1;
      look.colour = colour;
      look.hot = COL.hot;
      look.mark = 0;
      look.jolt = this.t - this.tickAt < 0.2 ? 0.07 : 0;
      look.lean = 0.16;
      look.body = 0.36;
      look.line = 0.8;
      look.rake = 0.26;
      if (pr.shot(1, v.targetModel, v.targetTurn, look, t)) pr.put(c, 1, x, y - 4 * u, 116 * u, v.targetActive ? 1 : 0.5);
    }
    this.title(this.wTarget, this.wTargetRune, v.targetName, COL.ink, x, y - 60 * u, 0, 1);
    const step = Math.round(v.targetRange / 5) * 5;
    if (step !== this.rangeStep) {
      this.rangeStep = step;
      W.say(this.wRange, step < 10000 ? `${step} m` : `${(step / 1000).toFixed(1)} km`, COL.ink);
    }
    W.put(c, this.wRange, x, y - 37 * u, 0, 0.85);
    if (!v.targetActive) {
      W.say(this.wNot, 'Can’t be fired on', COL.warn);
      W.put(c, this.wNot, x, y - 74 * u, 0, 1);
    } else {
      // Shields, armour and hull are lost in that order, so they share one line, which shortens through its colours.
      const wide = 92 * u;
      const X0 = x - wide / 2;
      const Y = y + 34 * u;
      this.fill(blade(X0, Y, X0 + wide, Y, 0.4 * u, 0.4 * u, 0.5 * u), colour, 0.5, 3, 0);
      let X = this.bar(X0, Y, wide * 0.44, v.targetHull, colour);
      X = this.bar(X, Y, wide * 0.24, v.targetArmour, COL.armour);
      this.bar(X, Y, wide * 0.32, v.targetShield, COL.shield);
    }
    c.fade = was;
  }

  private bar(x: number, y: number, wide: number, share: number, colour: number): number {
    const l = wide * (share === share ? clamp(share, 0, 1) : 0);
    if (l > 0.5) this.fill(blade(x, y, x + l, y, 2.6 * this.u, 2.6 * this.u, 0), colour, 1, 4.5, 3);
    return x + l;
  }

  // ----------------------------------------------------------------------------------------------------------- the sights

  /** Somebody's name and a shallow arch of their health over whoever the sight is on. */
  private whoever(): void {
    const v = this.view;
    const c = this.c!;
    const u = this.u;
    const m = this.m;
    const a = this.ease(E_WHO, v.who ? 1 : 0, 0.07, 0.15);
    if (!v.who) return;
    const y = v.whoY - 10 * u;
    const colour = v.whoFriend ? COL.good : v.whoAimed && v.whoFoe ? COL.bad : COL.ink;
    if (v.whoHp === v.whoHp) {
      const wide = 44 * u;
      this.fill(arch(v.whoX, y, wide, 1, 0.45 * u, true), colour, 0.5 * a, 3, 0);
      if (m.whoTrail > m.whoHp + 0.003) this.fill(arch(v.whoX, y, wide, m.whoTrail, 0.9 * u, false), COL.bad, 0.9 * a);
      if (m.whoHp > 0.01) this.fill(arch(v.whoX, y, wide, m.whoHp, 1.25 * u, false), colour, a, 4.5, 4);
    }
    this.words.say(this.wWho, v.whoName, COL.ink);
    this.words.put(c, this.wWho, v.whoX, y - 9.5 * u, 0, a);
  }

  /**
   * A few short blades fanned round a point, for a count or a level: lit from the first, each a little longer than the last.
   * `mid` is the way it faces (radians from the right) and `wide` how far round it goes.
   */
  private fan(x: number, y: number, r: number, mid: number, wide: number, n: number, of: number, alpha: number, lit: number, late: number, l0: number, l1: number, rest: number, thick: number): void {
    if (alpha < 0.02 || n < 1) return;
    const c = this.c!;
    const u = this.u;
    // Two colours at most (`late` is what the last quarter of them turn to) and lit or not: four shapes at most.
    for (let pass = 0; pass < 4; pass++) {
      const on = pass < 2;
      const tail = pass % 2 === 1;
      if (tail && late === lit) continue;
      c.shapesBegin();
      for (let i = 0; i < n; i++) {
        const q = n > 1 ? i / (n - 1) : 0.5;
        if ((late !== lit && q > 0.72) !== tail) continue;
        const f = clamp(of * n - i, 0, 1);
        if (f > 0.5 !== on) continue;
        const b = mid + wide * (q - 0.5);
        const l = mix(l0, l1, q) * u;
        const cs = Math.cos(b);
        const sn = Math.sin(b);
        c.shapeAdd(PTS, blade(x + cs * r, y + sn * r, x + cs * (r + l), y + sn * (r + l), thick * (0.35 + f * 0.25) * u, thick * (0.9 + f * 1.1) * u, 0));
      }
      c.shapesEnd(tail ? late : lit, alpha * (on ? 1 : rest), 2.8, on ? 2.4 : 0);
    }
  }

  /** The four strokes of a blow that told; red and longer for a kill. */
  private ticks(x: number, y: number): void {
    const T = HOLO_TUNE;
    const since = this.t - this.tickAt;
    if (since > T.tickSeconds) return;
    const c = this.c!;
    const u = this.u;
    const f = 1 - since / T.tickSeconds;
    const a = (T.tick + since * 22) * u;
    const l = (this.tickKill ? 7 : 4.6) * u;
    c.shapesBegin();
    for (let i = 0; i < 4; i++) {
      const r = 0.79 + i * 1.5708;
      const cs = Math.cos(r);
      const sn = Math.sin(r);
      c.shapeAdd(PTS, blade(x + cs * a, y + sn * a, x + cs * (a + l), y + sn * (a + l), (this.tickKill ? 2.3 : 1.6) * u, 0.2 * u, 0));
    }
    c.shapesEnd(this.tickKill ? COL.bad : COL.ink, 0.9 * f, 3, this.tickKill ? 6 : 3);
  }

  /** Where a blow came from: a blush of red that way, with no edge to it. */
  private blows(): void {
    if (!this.showBlows) return;
    const T = HOLO_TUNE;
    const c = this.c!;
    const { w, h, u } = this;
    const R = Math.min(w, h) * 0.31;
    for (let k = 0; k < BLOWS; k++) {
      const q = 1 - (this.t - this.blowAt[k]) / T.blowSeconds;
      if (q <= 0) continue;
      const f = Math.pow(q, 1.4);
      const a = -wrap(this.blowAngle[k] - this.view.heading);
      for (let i = -1; i <= 1; i++) {
        const b = a + i * 0.3;
        c.pool(w / 2 + Math.sin(b) * R, h / 2 - Math.cos(b) * R, 76 * u, 24 * u, COL.bad, T.blush * (i ? 0.55 : 1) * f, b);
      }
    }
  }

  /**
   * The gun's own sight. What it is made of says which gun you hold, and it opens as the gun strays. It is small and half
   * see-through until it is on somebody. Heat climbs a fan at its right shoulder and rounds stand in one at its left, both
   * clear of whatever the sight itself reaches, and a charge draws a halo shut.
   */
  private sights(): void {
    const v = this.view;
    if (v.scoped && v.scope > SCOPE_DOT) {
      this.scope();
      this.ticks(Math.round(this.w / 2), Math.round(this.h / 2));
      this.blows();
      return;
    }
    const c = this.c!;
    const m = this.m;
    const { u, w, h } = this;
    const S = HOLO_TUNE.sight;
    const X = Math.round(w / 2);
    const Y = Math.round(h / 2);
    const lock = m.lock;
    const colour = lock > 0.5 ? COL.bad : v.who && v.whoAimed && v.whoFriend ? COL.good : COL.ink;
    const al = mix(0.66, 0.92, lock) * this.sightStrength;
    const glow = lock > 0.5 ? 4 : 1.6;
    const r = Math.max(8 * u, m.spread + 4.5 * u) * S;
    const s = S * u;
    const fat = 1.45 * s;
    let wide = 0;
    let low = 0;
    const kind = v.sight;
    if (al > 0.02) {
      c.shapesBegin();
      switch (kind) {
        case SIGHT_NONE:
          break;
        case SIGHT_FORCE:
          for (let i = -1; i <= 1; i += 2) c.shapeAdd(PTS, crescent(X, Y, 11 * s, i * 1.571 - 0.62, i * 1.571 + 0.62, 1.5 * fat, 0.75));
          wide = low = 12 * s;
          break;
        case SIGHT_RIFLE:
          for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI) / 2;
            const l = (i === 1 ? 24 : 17) * s;
            const cs = Math.cos(a);
            const sn = Math.sin(a);
            c.shapeAdd(PTS, blade(X + cs * r, Y + sn * r, X + cs * (r + l), Y + sn * (r + l), 0.7 * s, 1.4 * s, 1.5 * s));
          }
          for (let i = 1; i <= 3; i++) {
            const q = r + (i * 6 - 1) * s;
            const l = (5 - i) * s;
            c.shapeAdd(PTS, blade(X - l, Y + q, X + l, Y + q, 0.2 * s, 0.2 * s, 1.7 * s));
          }
          wide = r + 17 * s;
          low = r + 24 * s;
          break;
        case SIGHT_SCATTER:
          for (let i = 0; i < 4; i++) c.shapeAdd(PTS, crescent(X, Y, r + s, Math.PI / 4 + (i * Math.PI) / 2 - 0.5, Math.PI / 4 + (i * Math.PI) / 2 + 0.5, 2.5 * fat, 0.75));
          wide = low = r + 3 * s;
          break;
        case SIGHT_HEAVY:
          for (let i = -1; i <= 1; i += 2) c.shapeAdd(PTS, blade(X + i * r, Y, X + i * (r + 11 * s), Y, 0.8 * s, 3.2 * fat, 0));
          for (let i = 1; i <= 3; i++) {
            const q = (5 + i * 7) * s;
            const l = (9 - i * 1.8) * s;
            c.shapeAdd(PTS, blade(X - l, Y + q, X + l, Y + q, 0.2 * s, 0.2 * s, 1.5 * fat));
          }
          wide = r + 11 * s;
          low = 27 * s;
          break;
        default: {
          const long = kind === SIGHT_CARBINE;
          const deep = (long ? 4 : 3.3) * s;
          for (let i = -1; i <= 1; i += 2) c.shapeAdd(PTS, jaw(X, Y, i, r, (long ? 6.4 : 5) * s, deep, 2.3 * fat));
          wide = r + deep + 4 * s;
          low = r;
          if (long) {
            c.shapeAdd(PTS, blade(X, Y + r + s, X, Y + r + 10 * s, 2.3 * fat, 0.3 * s, 0));
            low = r + 10 * s;
          }
        }
      }
      c.shapesEnd(colour, al, 2.6, glow);
    }
    const R = Math.max(11.5 * u, wide + 3.5 * u);
    const bite = this.showHook && v.hook ? this.hook(v.hook, X, Y, Math.max(12.5 * u, low + 4.5 * u), kind === SIGHT_NONE ? 4 * u : r) : false;
    if (kind !== SIGHT_NONE && !bite) this.spark(X, Y, kind === SIGHT_RIFLE ? 0.6 : 0.75, colour, al, 2);
    // A dot sight, aimed: the dot itself, lit, in a thin ring.
    const dot = this.ease(E_DOT, v.scope === SCOPE_DOT && v.zoom > 1.01 && v.spread < 30 * u ? 1 : 0, 0.05, 0.1);
    if (dot > 0.02) {
      c.arc(X, Y, 15 * s, 0, 360, 0.8 * u, colour, 0.4 * dot * this.sightStrength);
      this.spark(X, Y, 1.5, lock > 0.5 ? COL.bad : COL.hot, dot * this.sightStrength, 5);
    }
    const vent = v.vent === v.vent;
    const warm = this.ease(E_HEAT, vent || m.heat > 0.05 ? 1 : 0, 0.08, 0.3);
    if (warm > 0.02) {
      const wd = -Math.min(1.6, (19 * u) / R);
      this.fan(X, Y, R, 0, wd, 10, vent ? 1 - v.vent : m.heat, 0.85 * warm, COL.hot, COL.bad, 2.4, 5.4, 0.2, 0.66);
      if (vent) {
        // The good moment of a vent, and the hand running down to it.
        for (let i = 0; i < 10; i++) {
          const q = i / 9;
          if (q < 1 - v.ventTo || q > 1 - v.ventFrom) continue;
          this.ray(X, Y, wd * (q - 0.5), R, R + 7 * u, 0.9, 2, COL.ink, 0.85 * warm, 2.4);
        }
        this.ray(X, Y, wd * (0.5 - v.vent), R - 1.5 * u, R + 9.5 * u, 0.5, 2, COL.bad, 0.85 * warm, 5);
      }
    }
    const busy = v.reload === v.reload;
    if (v.rounds === v.rounds || busy) {
      const n = Math.max(1, Math.round(v.roundsMost === v.roundsMost ? v.roundsMost : 5));
      const lately = this.sinceNumber(S_ROUNDS, v.rounds, 0.5) < 2.4;
      const a = this.ease(E_ROUNDS, busy || lately ? 1 : 0.62);
      this.fan(X, Y, R, Math.PI, Math.min(1.5, (Math.min(9, n) * 3.1 * u) / R), n, busy ? v.reload : v.rounds / n, 0.85 * a, busy ? COL.hot : COL.ink, busy ? COL.hot : COL.ink, 4.2, 4.2, 0.2, 0.85);
    } else this.ease(E_ROUNDS, 0);
    if (v.charge > 0.01) {
      const full = v.charge > 0.97;
      const q = Math.max(8 * u, wide + u);
      c.shapesBegin();
      for (let i = -1; i <= 1; i += 2) {
        for (let k = 0; k <= 20; k++) {
          const a = Math.PI / 2 + i * (k / 20) * Math.PI * v.charge;
          strokePoint(k, X + Math.cos(a) * q, Y + Math.sin(a) * q, mix(0.2, 0.75, k / 20) * u);
        }
        c.shapeAdd(PTS, strokeEnd(21));
      }
      c.shapesEnd(full ? COL.hot : COL.ink, 0.85, 2.6, full ? 6 : 2);
    }
    this.ticks(X, Y);
    this.blows();
  }

  /**
   * Through a scope. The dark round it is the page's own (`.hud-scope`, `SCOPE_ROUND` of the screen's shorter side across, which costs a frame
   * nothing); here are its lines: a rifle's chevron on a level, a long one's cross with a mark for each hundred metres a slug falls short by, and a
   * disruptor's closing brackets with its charge between them. Under them the metres, how much closer it sees, and the breath while it is held.
   */
  private scope(): void {
    const v = this.view;
    const c = this.c!;
    const { u, w, h } = this;
    const X = Math.round(w / 2);
    const Y = Math.round(h / 2);
    const R = Math.min(w, h) * SCOPE_ROUND;
    const lock = this.m.lock;
    const colour = lock > 0.5 ? COL.bad : v.who && v.whoAimed && v.whoFriend ? COL.good : v.scope === SCOPE_DISRUPTOR ? COL.accent : COL.ink;
    const al = 0.9 * this.sightStrength;
    this.sx = X;
    this.sy = Y;
    const px = v.focal;
    c.shapesBegin();
    if (v.scope === SCOPE_RIFLE) {
      this.hair(-11 * u, 11 * u, 0, 0, 1.5);
      this.hair(0, 0, 11 * u, 11 * u, 1.5);
      for (let i = -1; i <= 1; i += 2) {
        this.hair(i * R * 0.3, 0, i * R * 0.82, 0, 1.1);
        for (let k = 1; k <= 3; k++) this.hair(i * R * (0.3 + k * 0.13), 0, i * R * (0.3 + k * 0.13), 5 * u, 1);
      }
      for (let k = 1; k <= 3; k++) this.hair(-(9 - k * 2) * u, (16 + k * 10) * u, (9 - k * 2) * u, (16 + k * 10) * u, 1.1);
    } else if (v.scope === SCOPE_LONG) {
      for (let i = -1; i <= 1; i += 2) {
        this.hair(i * 7 * u, 0, i * R * 0.94, 0, 0.9);
        this.hair(0, i * 7 * u, 0, i * R * 0.94, 0.9);
        this.hair(i * R * 0.6, 0, i * R * 0.94, 0, 2.6);
        this.hair(0, i * R * 0.6, 0, i * R * 0.94, 2.6);
      }
      for (let k = 1; k <= 4; k++) {
        const y = v.drop * k * 100 * px;
        if (y > R * 0.56) break;
        this.hair(-(14 - k * 2) * u, y, (14 - k * 2) * u, y, 1.5);
      }
    } else {
      const q = Math.round((26 - 12 * v.charge) * u);
      for (let i = -1; i <= 1; i += 2) {
        this.hair(i * q, -11 * u, i * q, 11 * u, 1.7);
        this.hair(i * q, -11 * u, i * (q - 6 * u), -11 * u, 1.7);
        this.hair(i * q, 11 * u, i * (q - 6 * u), 11 * u, 1.7);
        this.hair(i * R * 0.42, 0, i * R * 0.9, 0, 1);
      }
    }
    c.shapesEnd(colour, al, 2.4, lock > 0.5 ? 4 : 1.6);
    if (v.scope !== SCOPE_LONG || v.charge > 0.01) this.spark(X, Y, 0.6, colour, al, 2);
    if (v.scope === SCOPE_LONG) for (let k = 1; k <= 4; k++) {
      const y = v.drop * k * 100 * px;
      if (y > R * 0.56) break;
      const q = this.wHold[k - 1];
      if (!q.text) this.words.count(q, k * 100, '', COL.ink);
      this.words.put(c, q, X + 20 * u, Y + y + 3.5 * u, -1, 0.55 * al);
    }
    if (v.range === v.range) this.words.count(this.wFarOff, Math.round(v.range), ' m', colour);
    else this.words.say(this.wFarOff, '', colour);
    if (this.wFarOff.text) this.words.put(c, this.wFarOff, X + R * 0.34, Y + R * 0.66, 0, al);
    this.words.say(this.wZoom, ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, Math.round(v.zoom) - 1))], COL.ink);
    this.words.put(c, this.wZoom, X - R * 0.34, Y + R * 0.66, 0, 0.7 * al);
    const busy = v.reload === v.reload;
    const vent = v.vent === v.vent;
    // Left of the foot: its heat, or what is loaded. Right of it: the breath, once some of it has gone.
    if (v.rounds === v.rounds || busy) this.scopeBar(R, 193, busy ? v.reload : v.rounds / Math.max(1, v.roundsMost), busy ? COL.hot : COL.ink, 0.85 * al);
    else this.scopeBar(R, 193, vent ? 1 - v.vent : this.m.heat, this.m.heat > 0.75 || vent ? COL.hot : COL.warn, 0.85 * al);
    if (v.breathHeld < 0.995) this.scopeBar(R, 103, v.breathHeld, v.breathHeld < 0.35 ? COL.bad : COL.shield, 0.8 * al);
    if (v.charge > 0.01) c.arc(X, Y, 34 * u, -150 * v.charge, 150 * v.charge, 2 * u, v.charge > 0.97 ? COL.hot : COL.ink, 0.85 * al);
  }

  /** One line of a scope, from its middle. */
  private hair(x0: number, y0: number, x1: number, y1: number, t: number): void {
    this.c!.shapeAdd(PTS, blade(this.sx + x0, this.sy + y0, this.sx + x1, this.sy + y1, t * this.u, t * this.u, 0));
  }
  /** How much there is of something, along the scope's rim. */
  private scopeBar(R: number, from: number, much: number, of: number, alpha: number): void {
    const c = this.c!;
    c.arc(this.sx, this.sy, R * 0.955, from, from + 64, 2.4 * this.u, COL.ink, 0.13 * this.sightStrength);
    if (much > 0.01) c.arc(this.sx, this.sy, R * 0.955, from, from + 64 * Math.min(1, much), 2.4 * this.u, of, alpha);
  }

  private ray(x: number, y: number, a: number, r0: number, r1: number, w0: number, w1: number, colour: number, alpha: number, glow: number): void {
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    this.fill(blade(x + cs * r0, y + sn * r0, x + cs * r1, y + sn * r1, w0 * this.u, w1 * this.u, 0), colour, alpha, 3, glow);
  }

  /**
   * The grapple, inside the sight. The dot in the middle opens into three petals when there is something there to bite:
   * green when a press fires, the caution colour on a hull, fainter while it holds the last place, thrown open and red when
   * it is refused, grey for the next one while you hang from this. Claws shut on the anchor once it has hold, and the rope
   * pays out in a fan under the sight, in caution past half. Answers whether the petals have the dot's place.
   */
  private hook(q: HoloHook, x: number, y: number, R: number, room: number): boolean {
    const T = HOLO_TUNE;
    const c = this.c!;
    const m = this.m;
    const { u, t } = this;
    let said = false;
    const no = q.flash > 0;
    const shows = q.enabled && q.onScreen && (q.shows || no);
    // Somebody in the sight is what the sight is for; the hook's mark stands aside for them.
    // And bare ground is bitten like anything else, but is not worth a mark that would stand there all day.
    const want = !shows ? 0 : no ? 0.8 : this.view.hookGround && !q.next ? 0 : q.next ? 0.4 : q.held ? 0.35 : this.view.who && this.view.whoAimed ? 0 : T.petalAlpha;
    const a = this.ease(E_BITE, want, 0.06, 0.16) * this.sightStrength;
    m.claw += ((no ? 1 : 0) - m.claw) * near(this.dt, 0.07);
    if (shows && a > 0.03) {
      const on = Math.hypot(q.x - x, q.y - y) < 24 * u;
      const px = on ? x : q.x;
      const py = on ? y : q.y;
      const colour = no ? COL.bad : q.next ? COL.muted : q.vehicle ? COL.warn : COL.good;
      const r0 = (0.9 + m.claw * 2.6) * u;
      const r1 = clamp(room - 0.5 * u, 3 * u, T.petal * u) + m.claw * 2.4 * u;
      c.shapesBegin();
      for (let i = 0; i < 3; i++) {
        const b = m.claw * 0.5 - Math.PI / 2 + (i * TAU) / 3;
        const cs = Math.cos(b);
        const sn = Math.sin(b);
        c.shapeAdd(PTS, blade(px + cs * r0, py + sn * r0, px + cs * r1, py + sn * r1, 0.5 * u, 0.3 * u, 1.5 * u));
      }
      c.shapesEnd(colour, a, 2.4, 2.5);
      said = on && a > 0.2;
    }
    if (q.anchorOn) {
      c.shapesBegin();
      for (let i = 0; i < 3; i++) c.shapeAdd(PTS, claw(q.ax, q.ay, 1.8 * u, u, t * 0.4, i));
      c.shapesEnd(COL.accent, 0.9, 3, 5);
      this.spark(q.ax, q.ay, 1, COL.ink, 0.9, 4);
    }
    if (q.ropeUsed > 0) {
      const late = q.ropeUsed > 0.5;
      this.fan(x, y, R, Math.PI / 2, -1.25, 9, q.ropeUsed, 0.85, late ? COL.warn : COL.ink, late ? COL.warn : COL.ink, 3.2, 3.2, 0.25, 0.8);
      this.words.count(this.wRope, Math.round(this.view.rope), ' m', late ? COL.warn : COL.ink);
      this.words.put(c, this.wRope, x, y + R + 14 * u, 0, 0.75);
    }
    return said;
  }

  /**
   * The ship's sight. The mark is where your guns point: two small curves that reach round as your aim comes onto the spot
   * ahead of them, and are a whole ring, in red, when the shot is good. Where the nose points is a whisper behind it, two
   * whiskers that roll as you roll; one goes red while a gun on that side is down. Whoever you have picked keeps three slow
   * marks going round them, bright when you pick them and dim after, so they are never lost against the dark.
   */
  private aim(): void {
    const v = this.view;
    const c = this.c!;
    const m = this.m;
    const { u, w, h, t } = this;
    const cx = w / 2 + v.ox;
    const cy = h / 2 + v.oy;
    const mx = cx + v.cx;
    const my = cy + v.cy;
    const lx = w / 2 + v.leadX;
    const ly = h / 2 + v.leadY;
    const hot = m.lock > 0.5;
    const off = v.leadOn ? clamp(Math.hypot(lx - mx, ly - my) / (90 * u), 0, 1) : 1;
    m.gate += ((hot ? 0 : mix(0.16, 1, Math.pow(off, 0.7))) - m.gate) * near(this.dt, 0.09);
    const str = this.sightStrength;
    for (let s = -1; s <= 1; s += 2) {
      const down = (v.gunsDown & (s > 0 ? 0b01010101 : 0b10101010)) !== 0;
      const cs = Math.cos(-v.roll) * s;
      const sn = Math.sin(-v.roll) * s;
      this.fill(blade(cx + cs * 11 * u, cy + sn * 11 * u, cx + cs * 23 * u, cy + sn * 23 * u, 1.5 * u, 0.1 * u, 0), down ? COL.bad : COL.ink, (down ? 0.4 + 0.3 * Math.sin(t * 7) : 0.27) * str, 2, 0);
    }
    if (v.cx * v.cx + v.cy * v.cy > 81 * u * u) this.spark(cx, cy, 0.7, COL.ink, 0.3 * str, 0);
    if (v.target && this.showTarget) {
      const colour = v.targetFriend ? COL.good : COL.bad;
      if (this.edgeFor(v.targetX, v.targetY, v.targetBehind, 42 * u)) this.pointer(this.ex + Math.cos(this.ea) * 9 * u, this.ey + Math.sin(this.ea) * 9 * u, this.ea, 11 * u, colour, 0.85);
      else {
        const age = t - m.targetAt;
        const q = Math.max(12 * u, v.targetSize / 2 + 6 * u);
        const o = mix(q * 1.8, q, easeOut(age * 3.2));
        const a = (v.targetActive ? 0.62 : 0.35) + 0.35 * clamp(1.5 - age, 0, 1);
        const half = Math.min(0.34, (17 * u) / o);
        c.shapesBegin();
        for (let i = 0; i < 3; i++) c.shapeAdd(PTS, crescent(v.targetX, v.targetY, o, t * 0.24 + (i * TAU) / 3 - half, t * 0.24 + (i * TAU) / 3 + half, 1.7 * u, 0.6));
        c.shapesEnd(colour, a, 3, 4);
      }
    }
    if (v.leadOn) {
      if (v.onLead) this.spark(lx, ly, 1.2, COL.hot, 0.95, 5);
      else {
        c.shapesBegin();
        for (let s = 0; s < 2; s++) c.shapeAdd(PTS, crescent(lx, ly, 3.3 * u, s * Math.PI - 1.45, s * Math.PI + 1.45, 1.3 * u, 0.4));
        c.shapesEnd(COL.hot, 0.85, 2.6, 3);
      }
    }
    const R = (mix(5, 5.8, m.gate) + (1 - v.gunReady) * 1.1) * u;
    const half = mix(1.5, 0.62, m.gate);
    c.shapesBegin();
    for (let s = 0; s < 2; s++) c.shapeAdd(PTS, crescent(mx, my, R, s * Math.PI - half - v.roll, s * Math.PI + half - v.roll, mix(1.9, 1.7, m.gate) * u, 0.55));
    c.shapesEnd(hot ? COL.bad : COL.ink, (hot ? 0.95 : 0.74) * str, 2.8, hot ? 6 : 2);
    this.ticks(mx, my);
    this.blows();
  }

  // ------------------------------------------------------------------------------------------------------------- a race

  /** The place, the lap and the clock beside the land, a split as it is made, the count at the start, and the course itself. */
  private race(show: number): void {
    const v = this.view;
    const c = this.c!;
    const W = this.words;
    const { u, w, h } = this;
    const was = c.fade;
    c.fade = was * show;
    const X = w / 2 + (PLANS[this.look].craft.r * 1.22 + 24) * u;
    const y = h - 27 * u;
    let x = X;
    if (v.place > 0) {
      const n = W.put(c, W.count(this.wPos, v.place, '', COL.ink), X, y, -1, 0.92);
      W.put(c, W.count(this.wOf, v.placeOf, '', COL.ink), X + n + 6 * u, y, -1, 0.62);
      this.fill(blade(X + n + 1.5 * u, y + 1 * u, X + n + 4.5 * u, y - 9 * u, 1.1 * u, 1.1 * u, 0), COL.ink, 0.62, 2, 0);
      x = X + n + 34 * u;
    }
    W.put(c, W.say(this.wTime, v.time, COL.ink), x, y, -1, 0.88);
    const lap = W.put(c, W.say(this.wLap, v.lap, COL.ink), x, y - 15.5 * u, -1, 0.66);
    const a = this.ease(E_SPLIT, v.split ? 1 : 0);
    if (v.split) W.put(c, W.say(this.wSplit, v.split, v.splitGood ? COL.good : COL.bad), x + Math.max(44 * u, lap + 10 * u), y - 15.5 * u, -1, a);
    if (v.note) W.put(c, W.say(this.wNote, v.note, COL.warn), w / 2, h * 0.24, 0, 1);
    if (v.count) W.put(c, W.say(this.wCount, v.count, COL.ink), w / 2, h * 0.36, 0, 1);
    if (v.roadN > 2) this.course();
    c.fade = was;
  }

  /**
   * The next gate where it stands, and the one after it fainter: each corner of its window turned in light, with nothing
   * drawn between them, and the arrow at the screen's edge while the next is out of sight. `corners` holds twelve numbers a
   * gate (`gateCorners`), and -1 is no gate. Called with the display's own frame, just before it is drawn.
   */
  gates(corners: Float64Array, n: number, next: number, after: number, camera: PlateCamera, w: number, h: number): void {
    if (!this.c) return;
    this.w = w;
    this.h = h;
    if (after >= 0 && after < n && after !== next) this.gate(corners, after, camera, 0.4);
    if (next < 0 || next >= n || this.gate(corners, next, camera, 0.95)) return;
    const b = next * 12;
    projectPoint((corners[b] + corners[b + 6]) / 2, (corners[b + 1] + corners[b + 7]) / 2, (corners[b + 2] + corners[b + 8]) / 2, camera, w, h, this.pr);
    if (this.edgeFor(this.pr.x, this.pr.y, this.pr.behind, 36 * this.u)) this.pointer(this.ex, this.ey, this.ea, 12 * this.u, COL.component, 1);
  }

  private readonly gateAt = new Float64Array(8);
  private gate(corners: Float64Array, i: number, camera: PlateCamera, alpha: number): boolean {
    const c = this.c!;
    const { w, h, u } = this;
    const g = this.gateAt;
    const b = i * 12;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      projectPoint(corners[b + k * 3], corners[b + k * 3 + 1], corners[b + k * 3 + 2], camera, w, h, this.pr);
      if (this.pr.behind) return false;
      const { x, y } = this.pr;
      g[k * 2] = x;
      g[k * 2 + 1] = y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < 0 || x0 > w || y1 < 0 || y0 > h) return false;
    c.shapesBegin();
    for (let k = 0; k < 4; k++) {
      const x = g[k * 2];
      const y = g[k * 2 + 1];
      for (let d = 1; d <= 3; d += 2) {
        const q = ((k + d) % 4) * 2;
        const dx = g[q] - x;
        const dy = g[q + 1] - y;
        const l = Math.sqrt(dx * dx + dy * dy);
        // A third of the way to the next corner, and never so far that a near gate is a box again.
        const f = l > 0 ? Math.min(0.3, (70 * u) / l) : 0;
        c.shapeAdd(PTS, blade(x, y, x + dx * f, y + dy * f, 2.6 * u, 0.3 * u, 0));
      }
    }
    c.shapesEnd(COL.component, alpha, 4, 5);
    return true;
  }

  /** The whole course small at the top left, north up, with everybody on it. */
  private course(): void {
    const v = this.view;
    const c = this.c!;
    const u = this.u;
    if (this.courseIn !== v.road) {
      this.courseIn = v.road;
      const b = this.courseBox;
      b[0] = Infinity;
      b[1] = Infinity;
      b[2] = -Infinity;
      b[3] = -Infinity;
      for (let i = 0; i < v.roadN; i++) {
        // North up with east to the right, as the map window has it: the game's own x runs west.
        const x = -v.road[i * ROAD_STRIDE];
        const z = -v.road[i * ROAD_STRIDE + 1];
        if (x < b[0]) b[0] = x;
        if (z < b[1]) b[1] = z;
        if (x > b[2]) b[2] = x;
        if (z > b[3]) b[3] = z;
      }
    }
    const b = this.courseBox;
    const k = Math.min((104 * u) / Math.max(1, b[2] - b[0]), (104 * u) / Math.max(1, b[3] - b[1]));
    const x0 = 26 * u;
    const y0 = 30 * u;
    const n = v.roadN;
    const step = Math.max(1, Math.floor(n / 160));
    const to = v.roadLoop ? n : n - 1;
    c.shapesBegin();
    let px = NaN;
    let py = 0;
    for (let i = 0; i <= to; i += step) {
      const q = (i + step > to ? to % n : i % n) * ROAD_STRIDE;
      const x = x0 + (-v.road[q] - b[0]) * k;
      const y = y0 + (-v.road[q + 1] - b[1]) * k;
      if (px === px) c.shapeAdd(PTS, blade(px, py, x, y, 1.3 * u, 1.3 * u, 0));
      px = x;
      py = y;
    }
    c.shapesEnd(COL.accent, 0.9, 3, 0);
    for (let i = 0; i < v.dotN; i++) {
      const o = i * DOT_STRIDE;
      if (v.dots[o + 3] !== DOT_RIDER) continue;
      const x = x0 + (-v.dots[o] - b[0]) * k;
      const y = y0 + (-v.dots[o + 2] - b[1]) * k;
      c.pool(x, y, 4 * u, 4 * u, COL.bad, 0.4);
      c.disc(x, y, 1.15 * u, COL.bad, 1, 2, 4);
    }
    this.fill(star(x0 + (-v.x - b[0]) * k, y0 + (-v.z - b[1]) * k, 4.4 * u), COL.ink, 1, 4, 4);
    this.title(this.wCourse, this.wCourseRune, v.course, COL.ink, x0, y0 + (b[3] - b[1]) * k + 16 * u, -1, 0.95);
  }
  private courseIn: Float64Array | null = null;
  private readonly courseBox = new Float64Array(4);

  /** How it stands, for the console: built when it is asked for and never in a frame. */
  report(): Record<string, unknown> {
    const v = this.view;
    return {
      look: this.look,
      seat: v.seat === SEAT_FOOT ? 'foot' : v.seat === SEAT_SHIP ? 'ship' : 'ride',
      unit: +this.u.toFixed(3),
      holograms: this.projector ? !this.projector.failed : false,
      projectorDraws: this.projector?.draws ?? 0,
      land: v.land ? { shown: v.land.version, whole: +v.land.whole.toFixed(3), across: Math.round(v.land.span) } : null,
      reach: v.reach,
      dots: v.dotN,
      wordsDrawn: this.words.drawnLastSecond,
    };
  }
}

/** Radians to degrees. */
function degrees(a: number): number {
  return a / D2R;
}
