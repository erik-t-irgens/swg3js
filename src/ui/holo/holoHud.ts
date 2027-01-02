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
// changed. Nor does it make a number: a fraction handed to, or back from, a call the engine does not build into its caller is a
// number made. So what one part of it hands another is written in a kept field first -- the pen (`PEN`), the overlay's own
// (`c.at`), the plate's (`P.to`), the words' (`W.at`) and the few under "what one part hands another" here -- and only whole
// numbers, constants, flags and things are handed over. `holoHud.test.ts` holds every seat of it to nothing.
//
// Every colour is one of the interface's eighteen, by index. Nothing a player has to read is ever set in Aurebesh.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`, no parameter properties.
import { COL } from '../../core/palette.ts';
import type { HudCanvas } from '../hudCanvas.ts';
import { PlaceAsk, projectOf, type PlateCamera } from '../nameplate.ts';
import { markColour, waypointStep, waypointWords } from '../waypointHud.ts';
import { PEN, PTS, arch, barb, barbOf, blade, claw, crescent, dart, jaw, square, star, strokeEnd, strokePoint, triangle, type Pen } from './holoShapes.ts';
import { GAUGES, G_AFT, G_FORE, G_HEAT, G_LIFE, G_SPEND, G_WIND, PLANS, Plate, SEAT_FOOT, SEAT_RIDE, SEAT_SHIP, Seats, arcOf, type HoloLook } from './holoPlate.ts';
import type { HoloProjector, ShotLook } from './holoProjector.ts';
import { HoloRoad, STRETCH } from './holoRoad.ts';
import { signFor } from './holoSigns.ts';
import { DOT_FOE, DOT_FRIEND, DOT_RIDER, DOT_STRIDE, DOTS_MOST, PLACE_BANK, PLACE_PORT, PLACE_STRIDE, ROAD_STRIDE, SCOPE_DISRUPTOR, SCOPE_DOT, SCOPE_LONG, SCOPE_RIFLE, SIGHT_CARBINE, SIGHT_FORCE, SIGHT_HEAVY, SIGHT_NONE, SIGHT_RIFLE, SIGHT_SCATTER, makeHoloView, type HoloHook, type HoloMark, type HoloView } from './holoView.ts';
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
  /**
   * In a race the map reaches as far as you go in so many seconds, never nearer than this (m) nor further than the player has it at the
   * controls. Seven seconds: at a hundred and thirty metres a second the whole of the usual reach, in a slow bend a quarter of it.
   */
  roadSeconds: 7,
  roadLeast: 240,
  /** How dark it is made behind the map, and by how much more behind the map and what you hold where the ground is as bright as it gets. */
  dark: 0.34,
  darkDay: 0.5,
  /** How strong the houses stand on the map: 1 is as solid as they can be told from the land, and hides your own arrow in a town. */
  houses: 0.6,
  /** How many times a second the turning models are drawn; nought is in every frame. Thirty, since on a large screen each drawing costs a frame two to four milliseconds. */
  modelRate: 30,
};

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => {
  const q = a % TAU;
  return q > Math.PI ? q - TAU : q < -Math.PI ? q + TAU : q;
};
/** How strong a gauge stands so long after it was last taken from. */
const firm = (since: number) => {
  const k = since > 1.7 ? 0 : since < 0.7 ? 1 : 1.7 - since;
  return HOLO_TUNE.gaugeRest + (HOLO_TUNE.gaugeFirm - HOLO_TUNE.gaugeRest) * k;
};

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
const E_BRIGHT = 37;
const EASES = 38;
/** How far out a scope's round reaches, as a share of the screen's shorter side (`--scope` in hud.css is the same), and how close a view is, in words. */
export const SCOPE_ROUND = 0.46;
const ZOOMS = ['1×', '2×', '3×', '4×', '5×', '6×', '7×', '8×', '9×', '10×'];
/** Seconds the keys of a scope stand under it, each time it is put to the eye while they are still said. */
const KEYS_SECONDS = 7;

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

/** No end to it. (A name of this file's: a choice between a fraction and the bare word makes the fraction anew.) */
const INF = Infinity;
/** How much of a slot's square stands over the foot of what is in it. */
const THING_FOOT = 0.87;

/** A fan of blades, written before `HoloHud.fan` draws it (see `Pen`): about where and how far out, which way it faces and how far round, how much of it is lit and how strong, and how long and thick its blades are. */
class Fan {
  x = 0.5;
  y = 0.5;
  r = 0.5;
  mid = 0.5;
  wide = 0.5;
  of = 0.5;
  alpha = 0.5;
  rest = 0.5;
  thick = 0.5;
  l0 = 0.5;
  l1 = 0.5;
  about(x: number, y: number, r: number): this {
    this.x = x;
    this.y = y;
    this.r = r;
    return this;
  }
  /** The way it faces (radians from the right), how far round it goes, and how much of it is lit. */
  open(mid: number, wide: number, of: number): this {
    this.mid = mid;
    this.wide = wide;
    this.of = of;
    return this;
  }
  /** How strong it is, what share of that the unlit ones have, and how thick they all are. */
  strong(alpha: number, rest: number, thick: number): this {
    this.alpha = alpha;
    this.rest = rest;
    this.thick = thick;
    return this;
  }
  /** How long the first is and how long the last. */
  long(first: number, last: number): this {
    this.l0 = first;
    this.l1 = last;
    return this;
  }
}

/** What the projector has ready to be laid: its four squares by their own numbers, the land and the slots. */
const LIT_LAND = 16;
const LIT_THINGS = 32;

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
  private readonly seat = new Seats();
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
  private readonly pr = new PlaceAsk();

  // --- what one part hands another, written before the call and read after it
  /** What an ease goes toward, a number `sinceNumber` is told, and how long ago it or a word last changed (s). */
  private want = 0.5;
  private told = 0.5;
  private since = 0.5;
  /** A direction in the game's frame and the angle it lies at on the screen (`bearing`). */
  private dx = 0.5;
  private dz = 0.5;
  private ba = 0.5;
  private best = 0.5;
  /** A place on the screen and how far in from its edge an arrow stands; where the arrow goes and which way it points (`edgeFor`). */
  private ex = 0.5;
  private ey = 0.5;
  private ea = 0.5;
  private inset = 0.5;
  /** A place in the world; where it is on the plate, right and away, how far out, and how high the land stands over it there (`place`, `rise`). */
  private wx = 0.5;
  private wz = 0.5;
  private rx = 0.5;
  private rz = 0.5;
  private rl = 0.5;
  private hi = 0.5;
  /** How much of the foot's own things, of the craft's and of everything is up, how far the gauges stand out of the quiet, and how strong the map is. */
  private foot = 0.5;
  private craft = 0.5;
  private all = 0.5;
  private out = 0.5;
  private most = 0.5;
  /** A gauge: how full, how full it was, how strong, its second share, its tick, and the piece of it being drawn. */
  private gv = 0.5;
  private gw = 0.5;
  private ga = 0.5;
  private g2 = 0.5;
  private gt = 0.5;
  private gs = 0.5;
  private gk = 0.5;
  /** How much of its way to where it is to lie a gauge goes in this frame. */
  private ride = 0.5;
  /** How much Force there is to spend, as a share. */
  private force = 0.5;
  /** What the next fan of blades is. */
  private readonly f = new Fan();
  /** How far out from the sight's middle its fans stand, and how much room the hook's petals have inside it. */
  private sr = 0.5;
  private room = 0.5;
  /** Where a list of words or a row of bars has come to, and how high up that row is. */
  private at = 0.5;
  private row = 0.5;
  private readonly look1: ShotLook = { colour: COL.accent, hot: COL.hot, lean: 0.3, mark: 0, jolt: 0, body: 0.36, line: 0.8, rake: 0.26, hurt: null };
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
  /** What of each of those two is left for a line under it, where it is too long for one (`broken`). */
  private readonly wWeather2 = new Word(11, 'plain');
  private readonly wHeld2 = new Word(10.5, 'plain');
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
  private readonly wScopeKeys = new Word(11.5, 'plain');
  /** When the eye was last at a scope, and when it went to it. */
  private scopeAt = -99;
  private scopeFrom = -99;
  private readonly wHold = [new Word(8, 'plain'), new Word(8, 'plain'), new Word(8, 'plain'), new Word(8, 'plain')];
  /** The middle of the sight, for what is drawn about it. */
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
    this.view.houses?.clear();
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
    this.dx = dx;
    this.dz = dz;
    this.bearing();
    this.m.joltX = -Math.sin(this.ba);
    this.m.joltY = Math.cos(this.ba);
  }

  /** A blow of yours that told. */
  hit(killed: boolean): void {
    if (this.tickKill && !killed && this.t - this.tickAt < 0.1) return;
    this.tickAt = this.t;
    this.tickKill = killed;
  }

  /** The angle on the screen of a direction in the game's frame (`dx`, `dz`), into `ba`: 0 ahead, growing to the right. */
  private bearing(): void {
    const { dx, dz } = this;
    const s = Math.sin(this.view.heading);
    const c = Math.cos(this.view.heading);
    this.ba = Math.atan2(-dx * c + dz * s, dx * s + dz * c);
  }

  // ------------------------------------------------------------------------------------------------------ small things

  /** How much of a thing there is (`e`), going toward `want`: an ease with a time constant of `t` seconds covers `1 - exp(-dt / t)` of what is left. */
  private ease(i: number, quick = 0.1, slow = 0.35): void {
    const v = this.e[i];
    this.e[i] = v + (this.want - v) * (1 - Math.exp(-this.dt / (this.want > v ? quick : slow)));
  }

  /** Seconds since a number (`told`) last moved by more than `by`, or a word changed, into `since`. */
  private sinceNumber(i: number, by: number): void {
    const v = this.told;
    if (!(Math.abs(this.stirV[i] - v) <= by)) {
      // The first it is ever told is not a change.
      this.stirAt[i] = Number.isNaN(this.stirV[i]) ? -99 : this.t;
      this.stirV[i] = v;
    }
    this.since = this.t - this.stirAt[i];
  }
  private sinceWord(i: number, v: string): void {
    if (this.stirS[i] !== v) {
      this.stirS[i] = v;
      this.stirAt[i] = this.t;
    }
    this.since = this.t - this.stirAt[i];
  }

  /** The arrow at the screen's edge: the pen has its point, its size and the way it points, and the overlay its strength. */
  private pointer(colour: number): void {
    const c = this.c!;
    const alpha = c.alpha;
    PEN.swell(1.25 * this.u, 0);
    c.lit(alpha, 4.5, 4).shape(PTS, barbOf(PEN, 1), colour);
    c.lit(alpha, 4.5, 4).shape(PTS, barbOf(PEN, -1), colour);
  }

  /** Where the arrow for something out of sight (`ex`, `ey`) goes, clear of the instruments at the foot; false when it is in sight. */
  private edgeFor(behind: boolean): boolean {
    const { w, h, u } = this;
    const y = this.ey;
    let dx = this.ex - w / 2;
    let dy = y - h / 2;
    if (behind) {
      dx = -dx;
      dy = -dy;
    }
    const side = w / 2 - this.inset;
    const tall = h / 2 - (dy > 0 ? 120 : 62) * u;
    if (!behind && Math.abs(dx) < side && y > 16 * u && y < h - 16 * u) return false;
    const s = Math.min(side / Math.max(1, Math.abs(dx)), tall / Math.max(1, Math.abs(dy)));
    this.ex = w / 2 + dx * s;
    this.ey = h / 2 + dy * s;
    this.ea = Math.atan2(dy, dx);
    return true;
  }

  /** A word with its own Aurebesh under it or over it, where the words were told (`W.at`). */
  private title(main: Word, rune: Word, text: string, colour: number, side: number): void {
    const c = this.c!;
    const W = this.words;
    const u = this.u;
    const { x, y, alpha } = W;
    W.say(main, text, colour);
    if (!this.runes) {
      W.put(c, main, side);
      return;
    }
    if (rune.num !== text.length || this.runeOf.get(rune) !== text) {
      this.runeOf.set(rune, text);
      W.say(rune, runeText(text), COL.accent);
      rune.num = text.length;
    }
    const drop = (rune.size * 0.95 + 1.5) * u;
    if (this.runes === 2) {
      W.at(x, y - main.size * 0.86 * u, alpha * 0.85).put(c, rune, side);
      W.at(x, y, alpha).put(c, main, side);
      return;
    }
    W.at(x, y, alpha).put(c, main, side);
    W.at(x, y + drop, alpha * 0.72).put(c, rune, side);
  }
  private readonly runeOf = new Map<Word, string>();

  // ------------------------------------------------------------------------------------------------------------ a frame

  /** The frame's own seconds, written before it is drawn. */
  seconds = 0.016;

  /** One frame, after the world is drawn: everything the record says, on the overlay. */
  draw(camera: PlateCamera, w: number, h: number): void {
    const c = this.c;
    if (!c) return;
    const v = this.view;
    this.w = w;
    this.h = h;
    this.begin();
    const { u } = this;
    c.setSoft(u);
    this.words.frame(u, c.stats.dpr, this.t).begin();
    if (!this.started) {
      this.started = true;
      this.boot = 0;
      this.seat.craft = v.seat === SEAT_FOOT ? 0 : 1;
      this.settle();
    }
    this.seats();
    const P = this.plate;
    P.ring(this.seat.craft, u).standing(this.look, w, h);
    this.watch();
    P.cx += this.m.joltX * this.m.jolt * 3.2 * u;
    P.cy += this.m.joltY * this.m.jolt * 3.2 * u;
    const all = this.all;
    c.fade = all;
    if (this.projector) {
      this.projector.now = this.t;
      this.projector.beat.each = HOLO_TUNE.modelRate;
      this.projector.houses = HOLO_TUNE.houses;
      this.projector.begin();
    }
    this.want = v.bright;
    this.ease(E_BRIGHT, 0.6, 0.6);
    const { foot, craft } = this;
    const onFoot = v.seat === SEAT_FOOT;
    this.calm();
    this.project();
    if (onFoot) this.dread();
    if (this.showWaypoints) this.waypoints(camera, onFoot);
    if (this.look !== 'compass' && foot > 0.02 && v.ground) {
      c.fade = all * foot;
      this.compassStrip();
      c.fade = all;
    }
    if (this.showMap) this.map(onFoot);
    this.out = onFoot ? this.e[E_QUIET] : 1;
    this.rim();
    this.breath(onFoot);
    if (foot > 0.02) {
      this.slots();
      this.hands();
    }
    if (craft > 0.02 && this.showCraft) this.mine();
    if (this.showTarget) this.theirs();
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
        this.sx = w / 2;
        this.sy = h / 2;
        this.ticks();
      }
      if (v.racing) this.race();
    }
    c.fade = 1;
  }

  /**
   * Everything the projector is asked for this frame, all of it before any of it is laid on the overlay. Its one canvas is
   * copied whole by the browser whenever a picture is taken off it after something new was drawn on it: drawn and laid by
   * turns -- the land, the slots, each hand, the craft, whoever you have picked -- it was copied up to six times a frame.
   * What there is to lay is in `lit`, a bit a square and one each for the land and the slots.
   */
  private project(): void {
    this.lit = 0;
    if (this.showMap) this.projectLand();
    if (this.foot > 0.02) {
      this.projectSlots();
      this.projectHands();
    }
    if (this.craft > 0.02 && this.showCraft) this.projectMine();
    if (this.showTarget) this.projectTheirs();
  }
  private lit = 0;

  /** Its clock and its unit. These two are small sums in methods of their own, so that what they are worked out by is sure to be built in. */
  private begin(): void {
    const dt = this.seconds;
    this.dt = dt > 0.05 ? 0.05 : dt > 0 ? dt : 0;
    this.ride = 1 - Math.exp(-this.dt / 0.2);
    this.t += this.dt;
    // A unit is a pixel at 1280 by 760, never under six tenths of one nor over one and a half, and then as large as the player has the display.
    const u = Math.max(0.6, Math.min(1.5, Math.min(this.w / 1280, this.h / 760))) * this.scale;
    if (u === this.u) return;
    this.u = u;
    this.onUnit?.(u);
  }
  /** How far it is there at all, how far you have gone over from one seat to another, and what of each is up. */
  private seats(): void {
    this.boot = Math.min(2, this.boot + this.dt);
    const S = this.seat;
    S.dt = this.dt;
    S.step(this.view.seat === SEAT_FOOT ? 0 : 1);
    this.foot = S.foot;
    this.craft = S.aboard;
    const k0 = 1 - Math.min(1, this.boot * 2.4);
    this.all = 1 - k0 * k0 * k0;
  }

  /** What is remembered set to what is, with nothing to ease from: the first frame, and after a travel. */
  private settle(): void {
    const v = this.view;
    const m = this.m;
    // It opens whole, and folds away only after its first quiet spell.
    m.fight = this.t;
    m.hp = m.hpTrail = v.hp;
    m.hull = m.hullTrail = v.hull;
    this.forceShare();
    m.force = this.force;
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

  private forceShare(): void {
    const r = this.view.kit?.resource;
    this.force = 1;
    if (r) this.force = Math.max(0, Math.min(1, r.value / Math.max(1e-6, r.max)));
  }

  /** What has changed since the last frame: the trail a loss leaves, when things last happened, and the eased numbers. */
  private watch(): void {
    const v = this.view;
    const m = this.m;
    const { t, dt } = this;
    if (v.hp < m.hp - 0.004) m.hpAt = t;
    m.hp = v.hp;
    // (Written as ifs: a choice one side of which never runs hands the other side on as a number made.)
    if (m.hpTrail < v.hp) m.hpTrail = v.hp;
    else if (t - m.hpAt > 0.55) m.hpTrail = Math.max(v.hp, m.hpTrail - dt * 0.55);
    if (v.hull < m.hull - 0.004) {
      m.hullAt = t;
      m.joltV += 5;
      m.tear = 1;
    }
    m.hull = v.hull;
    if (m.hullTrail < v.hull) m.hullTrail = v.hull;
    else if (t - m.hullAt > 0.5) m.hullTrail = Math.max(v.hull, m.hullTrail - dt * 0.5);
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
    this.forceShare();
    m.force += (this.force - m.force) * (1 - Math.exp(-dt / 0.07));
    m.stamina += ((v.stamina === v.stamina ? v.stamina : 1) - m.stamina) * (1 - Math.exp(-dt / 0.07));
    m.speed += (v.speed - m.speed) * (1 - Math.exp(-dt / 0.09));
    m.spread += (v.spread - m.spread) * (1 - Math.exp(-dt / 0.045));
    m.blade += (v.blade - m.blade) * (1 - Math.exp(-dt / 0.07));
    m.tilt += (v.tilt - m.tilt) * (1 - Math.exp(-dt / 0.1));
    this.watchAim();
    if (v.who && v.whoHp === v.whoHp) {
      m.whoHp = v.whoHp;
      m.whoTrail = Math.max(v.whoHp, m.whoTrail - dt * 0.7);
    }
    const key = v.target ? v.targetKey : 0;
    if (key !== m.target) {
      m.target = key;
      if (key) m.targetAt = t;
    }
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
  private calm(): void {
    const v = this.view;
    const m = this.m;
    const { t } = this;
    if (t - m.hpAt < 0.1 || t - this.tickAt < 0.1 || t - m.hurtAt < 0.1 || m.heat > 0.05 || v.vent === v.vent || (v.who && v.whoAimed && v.whoFoe) || v.hook?.anchorOn) m.fight = t;
    let busy = false;
    for (let i = 0; i < this.things; i++) if (this.slotWas[i] > 0 || v.kit!.slotActive(this.thing[i])) busy = true;
    const fold = !this.kept && t - m.fight > HOLO_TUNE.quiet && v.hp > 0.995 && m.force > 0.99 && m.stamina > 0.98 && !busy;
    this.want = fold ? 0 : 1;
    this.ease(E_QUIET, 0.14, 0.7);
  }

  private dread(): void {
    const v = this.view;
    this.want = v.hp < 0.3 ? (0.3 - v.hp) * 1.6 : 0;
    this.ease(E_DREAD, 0.2, 0.6);
    const a = this.e[E_DREAD] * (0.8 + 0.2 * Math.sin(this.t * 5));
    if (a > 0.01) this.c!.faint(a).rimLight(COL.health);
  }

  // ---------------------------------------------------------------------------------------------------- finding your way

  /** One of the three marks, where the overlay was told and as strong (`c.at`, `faint`). */
  private glyph(kind: number, colour: number): void {
    const c = this.c!;
    const { px, py, pr, alpha } = c;
    if (kind === DOT_FOE) c.lit(alpha, 4, 6).shape(PTS, barb(PEN.at(px, py, pr)), colour);
    else if (kind === DOT_FRIEND) c.at(px, py, pr * 0.72).lit(alpha, 4, 4).disc(colour);
    else c.lit(alpha, 4, 4).shape(PTS, star(PEN.at(px, py, pr * 0.95)), colour);
  }

  /** A small point over a mark for a place well above you, or under it for one below (`high`, metres), as large as the mark the overlay was last told of. */
  private high = 0.5;
  private storey(colour: number): void {
    const { high } = this;
    if (!(high > 12 || high < -12)) return;
    const c = this.c!;
    const { px: x, py: y, pr: r } = c;
    const s = high > 0 ? -1 : 1;
    c.lit(0.9, 4.5, 0).shape(PTS, blade(PEN.from(x, y + s * r * 1.42).to(x, y + s * r * 2.36).wide(Math.max(2.4 * this.u, r * 0.4), 0.2 * this.u, 0)), colour);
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
      projectOf(this.pr.of(p.x, p.y, p.z), camera, w, h);
      const { x, y } = this.pr;
      this.ex = x;
      this.ey = y;
      this.inset = 36 * u;
      if (this.edgeFor(this.pr.behind)) {
        if (!p.tracked) continue;
        PEN.at(this.ex + Math.cos(this.ea) * 6 * u, this.ey + Math.sin(this.ea) * 6 * u, 10 * u).face(this.ea);
        c.faint(1);
        this.pointer(colour);
        continue;
      }
      // The compass has the top of the screen on foot, and says the same.
      if (strip && y < 66 * u && Math.abs(x - w / 2) < 200 * u) continue;
      c.at(x, y, (p.tracked ? 6.4 : 4.6) * u).faint(p.tracked ? 1 : 0.8);
      this.glyph(DOT_RIDER, colour);
      this.high = p.y - this.view.y;
      this.storey(colour);
      if (p.tracked) {
        const step = waypointStep(p.d);
        if (step !== this.farStep) {
          this.farStep = step;
          this.words.say(this.wFar, waypointWords(p.d), COL.ink);
        }
        this.words.at(x, y + 17 * u, 0.9).put(c, this.wFar, 0);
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
        c.shapeAdd(PTS, blade(PEN.from(w / 2 + q, y - l).to(w / 2 + q, y + l * 0.7).wide(0.3 * u, 0.3 * u, (big ? 1.6 : 1.1) * u)));
      }
      c.lit(b / 4 - 0.1, 3, 0).shapesEnd(COL.ink);
    }
    for (let i = 0; i < 4; i++) {
      const a = wrap(i * 90 * D2R - bearing);
      if (a > span || a < -span) continue;
      const q = (a / span) * half;
      const y = y0 + R - Math.sqrt(R * R - q * q);
      this.words.at(w / 2 + q, y + 3.6 * u, 1 - (a / span) * (a / span)).k = 12.5 / 11.5;
      this.letter(i);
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
        this.dx = p.x - v.x;
        this.dz = p.z - v.z;
        this.bearing();
        const a0 = this.ba;
        const out = a0 > span || a0 < -span;
        if (out && !p.tracked) continue;
        const a = clamp(a0, -span, span);
        const q = (a / span) * half;
        const x = w / 2 + q;
        const y = y0 + R - Math.sqrt(R * R - q * q);
        const colour = markColour(p.colour);
        if (out) {
          PEN.at(x + (a > 0 ? 14 : -14) * u, y, 6 * u).face(a > 0 ? 0 : Math.PI);
          c.faint(1);
          this.pointer(colour);
          continue;
        }
        c.at(x, y + 13 * u, (p.tracked ? 5 : 3.9) * u).faint(mix(0.5, 1, 1 - Math.abs(a) / span));
        this.glyph(DOT_RIDER, colour);
        this.high = p.y - v.y;
        this.storey(colour);
        if (Math.abs(a) < best) {
          best = Math.abs(a);
          said = i;
          sx = x;
          sy = y;
        }
      }
    }
    this.words.at(sx, sy + 31 * u, 1);
    this.sayMark(said);
  }

  /** The name of the place you are facing, and how far off it is unless its mark in the world is saying so already: where the words were told. */
  private sayMark(i: number): void {
    this.want = i >= 0 ? 1 : 0;
    this.ease(E_SAID);
    if (i < 0) return;
    const p = this.view.marks!.marks[i];
    const step = p.tracked ? -2 : waypointStep(p.d);
    const w = this.wSaid;
    if (this.saidOf !== p.name || this.saidStep !== step) {
      this.saidOf = p.name;
      this.saidStep = step;
      this.words.say(w, p.tracked ? p.name : `${p.name}  ${waypointWords(p.d)}`, COL.ink);
    }
    this.words.alpha = this.e[E_SAID];
    this.words.put(this.c!, w, 0);
  }
  private saidOf = '';
  private saidStep = -1;

  /** One of the four letters, where the words were told. */
  private letter(i: number): void {
    const w = this.wNorth[i];
    if (!w.text) this.words.say(w, 'NESW'[i], COL.ink);
    this.words.put(this.c!, w, 0);
  }

  // ------------------------------------------------------------------------------------------------------------- the map

  /** A place on the land (`wx`, `wz`) as the plate has it: how far out it is in `rl`, and where it is in `rx` (right) and `rz` (away). */
  private place(): void {
    const v = this.view;
    const s = Math.sin(v.heading);
    const c = Math.cos(v.heading);
    const dx = this.wx - v.x;
    const dz = this.wz - v.z;
    this.rx = (-dx * c + dz * s) / v.reach;
    this.rz = (dx * s + dz * c) / v.reach - this.plate.off;
    this.rl = Math.sqrt(this.rx * this.rx + this.rz * this.rz);
  }

  /** How high the land stands over the plate at that place, into `hi`. */
  private rise(): void {
    const v = this.view;
    this.hi = 0;
    const land = v.land;
    if (!land || !land.version || !this.projector) return;
    // (As tall as the land itself is drawn: `landLift`, written out.)
    const lift = land.reach < 300 ? 2 : land.reach < 800 ? 1.7 : 1.4;
    land.askX = this.wx;
    land.askZ = this.wz;
    const q = ((land.data[land.nearest()] - this.m.base) * lift) / v.reach;
    this.hi = q < -0.3 ? -0.3 : q > 0.3 ? 0.3 : q;
  }

  /** How strong the whole map stands: the player's own, coming up as the display does. */
  private mapMost = 0.5;
  /** The land for the map to lay, where there is any: it comes up out of the bare rings the first time there is, and goes back into them. */
  private projectLand(): void {
    const v = this.view;
    const m = this.m;
    const k0 = 1 - Math.min(1, this.boot * 1.2);
    this.mapMost = this.landStrength * (1 - k0 * k0 * k0);
    const land = v.land;
    const pr = this.projector;
    if (!land || !land.version || !v.ground || !pr || pr.failed) {
      this.e[E_LAND] = 0;
      return;
    }
    this.want = 1;
    this.ease(E_LAND, 0.35);
    land.askX = v.x;
    land.askZ = v.z;
    const b = land.data[land.nearest()];
    m.base = Number.isNaN(m.base) || Math.abs(m.base - b) > v.reach ? b : m.base + (b - m.base) * (1 - Math.exp(-this.dt / 0.35));
    pr.dim = Math.min(0.9, HOLO_TUNE.darkDay * this.e[E_BRIGHT]);
    const q = pr.asked;
    q.x = v.x;
    q.z = v.z;
    q.heading = v.heading;
    q.base = m.base;
    q.reach = v.reach;
    q.most = this.mapMost * this.e[E_LAND];
    q.tear = m.tear * m.tear;
    pr.drawLand(land, this.plate, v.houses);
    this.lit |= LIT_LAND;
  }

  private map(onFoot: boolean): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const { u } = this;
    const flat = P.flat;
    const still = P.still;
    const low = this.look === 'compass';
    this.roomAbove(onFoot);
    const most = this.mapMost;
    // A breath of dark behind it, with no edge to it: deeper and wider the brighter the ground is that it is seen against.
    const T = HOLO_TUNE;
    const day = this.e[E_BRIGHT];
    const r = P.r * u * (1.14 + 0.5 * day);
    c.at(P.cx, P.cy, r).tall(r * P.sin * (1 + 0.15 * P.cos), 0).faint(Math.min(0.95, T.dark + T.darkDay * day) * most).pool(COL.void);
    const up = this.e[E_LAND];
    if (this.lit & LIT_LAND) this.projector!.layLand(c, P);
    if (up < 0.98) {
      this.most = 0.42 * most * (1 - up);
      this.thread(0.34);
      this.most = 0.34 * most * (1 - up);
      this.thread(0.67);
      this.most = 0.16 * most * (1 - up);
      this.spokes();
    }
    this.most = 0.52 * most;
    this.thread(1);
    this.most = 0.055 * most;
    this.sightLine();
    if (v.ground) this.outlines();
    if (v.racing && v.roadN > 1) this.road();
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
      // (A line that had to be broken takes two: known from the frame before.)
      if (v.held) n += this.wHeld2.text ? 28 : 14;
      if (v.weather) {
        this.sinceWord(S_WEATHER, v.weather);
        if (this.since < 6) n += this.wWeather2.text ? 28 : 14;
      }
      if (v.city) {
        this.sinceWord(S_CITY, v.city);
        if (this.since < 6) n += top ? 24 : 14;
      }
    }
    if (n === this.aboveAt) return;
    this.aboveAt = n;
    this.onAbove?.(n);
  }

  /** A circle round the plate, stronger on its far side: as strong as `most`, as the spokes and the fan after it are. */
  private thread(r: number): void {
    const c = this.c!;
    const alpha = this.most;
    const P = this.plate;
    for (let b = 1; b <= 3; b++) {
      c.shapesBegin();
      for (let i = 0; i < 24; i++) {
        const s = 0.5 + 0.5 * Math.cos((i * 15 + 7.5) * D2R);
        if (Math.min(3, 1 + Math.floor(s * 3)) !== b) continue;
        for (let k = 0; k < 4; k++) {
          P.ring(i * 15 + k * 5, r).orbit();
          strokePoint(PEN.at(P.x, P.y, 0.45 * this.u), k);
        }
        c.shapeAdd(PTS, strokeEnd(4));
      }
      c.lit(alpha * (0.3 + b * 0.22), 0, 0).shapesEnd(COL.accent);
    }
  }

  private spokes(): void {
    const c = this.c!;
    const P = this.plate;
    const turn = degrees(-this.view.heading);
    c.shapesBegin();
    for (let i = 0; i < 12; i++) {
      P.ring(i * 30 - turn, 0.12).orbit();
      const x = P.x;
      const y = P.y;
      P.ring(i * 30 - turn, 1).orbit();
      c.shapeAdd(PTS, blade(PEN.from(x, y).to(P.x, P.y).wide(0.8 * this.u, 0.8 * this.u, 0)));
    }
    c.lit(this.most, 0, 0).shapesEnd(COL.accent);
  }

  /** What you can see from here: a fan of light ahead of you, going out with distance. */
  private sightLine(): void {
    const c = this.c!;
    const P = this.plate;
    const alpha = this.most;
    const far = 0.92 + P.off * 0.9;
    for (let k = 1; k <= 7; k++) {
      const l = (far * k) / 7;
      P.to(0, 0, -P.off).over();
      PTS[0] = P.x;
      PTS[1] = P.y;
      for (let i = 0; i <= 8; i++) {
        const a = mix(-26, 26, i / 8) * D2R;
        P.to(Math.sin(a) * l, 0, Math.cos(a) * l - P.off).over();
        PTS[2 + i * 2] = P.x;
        PTS[3 + i * 2] = P.y;
      }
      c.lit(alpha * 0.45, 0, 0).shape(PTS, 10, COL.ink);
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
        this.wx = o.pts[q];
        this.wz = o.pts[q + 1];
        this.place();
        const inside = this.rl < 0.97;
        if (inside) {
          this.rise();
          P.to(this.rx, this.hi, this.rz).over();
          if (was) c.shapeAdd(PTS, blade(PEN.from(x0, y0).to(P.x, P.y).wide(0.9 * this.u, 0.9 * this.u, 0)));
          x0 = P.x;
          y0 = P.y;
        }
        was = inside;
      }
      c.lit(0.5, 2, 0).shapesEnd(o.bad ? COL.warn : COL.ink);
    }
  }

  /** The road of a race ahead of you, as wide as it is, lying on the land, and the next gate across it. */
  private readonly way = new HoloRoad();
  /** Where each end of each stretch of it is on the screen: its middle and its two sides (two rows of six a stretch). */
  private readonly wayAt = new Float64Array(12 * 200);
  private road(): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const u = this.u;
    const R = this.way;
    R.back(P.off).lay(v);
    const r = R.rows;
    const at = this.wayAt;
    // As wide as it is where somebody drew it. Between two gates there is no road, only the way, and that is a narrow one.
    const most = v.roadDrawn ? 1 : 0.018;
    for (let i = 0; i < R.n * 2; i++) {
      const a = (i >> 1) * STRETCH;
      const o = a + (i & 1) * 2;
      const dx = r[a + 2] - r[a];
      const dz = r[a + 3] - r[a + 1];
      const k = Math.min(most, Math.max(0.006, r[a + 10 + (i & 1)] / v.reach)) / Math.max(1e-9, Math.sqrt(dx * dx + dz * dz));
      this.wx = r[o + 4];
      this.wz = r[o + 5];
      this.rise();
      const up = this.hi + 0.004;
      // (Across it on the plate and not on the screen, or a wide road seen lying down would be a row of slanted tiles.)
      const q = i * 6;
      P.to(r[o], up, r[o + 1]).over();
      at[q] = P.x;
      at[q + 1] = P.y;
      P.to(r[o] - dz * k, up, r[o + 1] + dx * k).over();
      at[q + 2] = P.x;
      at[q + 3] = P.y;
      P.to(r[o] + dz * k, up, r[o + 1] - dx * k).over();
      at[q + 4] = P.x;
      at[q + 5] = P.y;
    }
    c.shapesBegin();
    for (let i = 0; i < R.n; i++) {
      const q = i * 12;
      PTS[0] = at[q + 2];
      PTS[1] = at[q + 3];
      PTS[2] = at[q + 4];
      PTS[3] = at[q + 5];
      PTS[4] = at[q + 10];
      PTS[5] = at[q + 11];
      PTS[6] = at[q + 8];
      PTS[7] = at[q + 9];
      c.shapeAdd(PTS, 4);
    }
    c.lit(0.24, 0, 0).shapesEnd(COL.ink);
    // And a line of light down its middle that thins as it goes.
    c.shapesBegin();
    for (let i = 0; i < R.n; i++) {
      const o = i * STRETCH;
      const q = i * 12;
      c.shapeAdd(PTS, blade(PEN.from(at[q], at[q + 1]).to(at[q + 6], at[q + 7]).wide((1.5 - 1.1 * r[o + 8]) * u, (1.5 - 1.1 * r[o + 9]) * u, 0)));
    }
    c.lit(0.9, 2, 3).shapesEnd(COL.ink);
    if (v.gateX !== v.gateX) return;
    this.wx = v.gateX;
    this.wz = v.gateZ;
    this.place();
    if (this.rl < 0.95) {
      const a = this.rx;
      const b = this.rz;
      const half = Math.max(0.07, (v.gateHalf / v.reach) * 1.7);
      this.rise();
      const up = this.hi;
      P.to(a - half, up, b).over();
      const x = P.x;
      const y = P.y;
      P.to(a + half, up, b).over();
      c.lit(1, 4.5, 5).shape(PTS, blade(PEN.from(x, y).to(P.x, P.y).wide(0.4 * u, 0.4 * u, 2.6 * u)), COL.component);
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
    // (As tall as `rise` has it, which goes by the reach the land was read at.)
    const lift = (land === null || land.reach < 300 ? 2 : land.reach < 800 ? 1.7 : 1.4) / v.reach;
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
    c.lit(0.95, 3, 3).shapesEnd(COL.component);
  }

  /** Everything that stands on the plate, the far ones first: services, waypoints, people and ships, and you. */
  private standing(flat: boolean, onFoot: boolean): void {
    const v = this.view;
    const P = this.plate;
    const places = Math.min(48, v.placeN);
    const marks = v.marks ? Math.min(40, v.marks.count) : 0;
    let n = 0;
    if (v.ground) {
      for (let i = 0; i < places; i++) {
        this.wx = v.places[i * PLACE_STRIDE];
        this.wz = v.places[i * PLACE_STRIDE + 1];
        this.place();
        if (this.rl < 0.96) this.stand(n++, i);
      }
    }
    for (let i = 0; i < marks; i++) {
      const p = v.marks!.marks[i];
      this.wx = p.x;
      this.wz = p.z;
      this.place();
      const l = this.rl;
      if (l > 0.97 && (flat || !onFoot) && !p.tracked) continue;
      if (l > 0.97) this.rz /= l;
      this.stand(n++, 100 + i);
    }
    for (let i = 0; i < v.dotN; i++) {
      this.wx = v.dots[i * DOT_STRIDE];
      this.wz = v.dots[i * DOT_STRIDE + 2];
      this.place();
      const l = this.rl;
      if (l > 0.97 && v.dots[i * DOT_STRIDE + 3] !== DOT_FOE) continue;
      if (l > 0.97 && onFoot) continue;
      if (l > 0.97) this.rz /= l;
      this.stand(n++, 200 + i);
    }
    this.rz = -P.off;
    this.stand(n++, 1000);
    for (let i = 0; i < n; i++) this.standOne(this.order[i], flat);
  }

  /** One more on the plate, `rz` away, put in its place far to near. */
  private stand(n: number, what: number): void {
    const away = this.rz;
    let i = n;
    while (i > 0 && this.depth[i - 1] < away) {
      this.depth[i] = this.depth[i - 1];
      this.order[i] = this.order[i - 1];
      i--;
    }
    this.depth[i] = away;
    this.order[i] = what;
  }

  /**
   * One of them, by what it is. Each kind has a method of its own: a call on a way through that is taken one time in seven or
   * fewer is never built into its caller, however short, and every fraction it is handed is then a number made.
   */
  private standOne(what: number, flat: boolean): void {
    if (what === 1000) this.standYou(flat);
    else if (what < 100) this.standPlace(what);
    else if (what < 200) this.standMark(what - 100, flat);
    else if (this.view.dots[(what - 200) * DOT_STRIDE + 3] === DOT_RIDER) this.standRider(what - 200);
    else this.standDot(what - 200, flat);
  }

  private standYou(flat: boolean): void {
    const v = this.view;
    const P = this.plate;
    P.to(0, 0, -P.off).over();
    const turn = v.facing - v.heading;
    const near = (flat ? 11 : 11 * P.n) * this.u;
    this.c!.at(P.x, P.y, near).tall(near * (flat ? 1 : 0.6), 0).faint(0.7).pool(COL.void);
    this.c!.lit(1, 4.5, 5).shape(PTS, dart(PEN.at(P.x, P.y, 5.4 * 1.15 * this.u * (flat ? 1 : P.n)).face(-wrap(turn))), COL.ink);
  }

  private standPlace(i: number): void {
    const v = this.view;
    const P = this.plate;
    const c = this.c!;
    const o = i * PLACE_STRIDE;
    this.wx = v.places[o];
    this.wz = v.places[o + 1];
    this.place();
    this.rise();
    P.to(this.rx, this.hi, this.rz).over();
    const kind = v.places[o + 2];
    c.at(P.x, P.y, 2.7 * this.u).lit(0.85, 3, 0);
    PEN.at(P.x, P.y, 2.7 * this.u);
    if (kind === PLACE_PORT) c.shape(PTS, triangle(PEN, 1), COL.accent);
    else if (kind === PLACE_BANK) c.shape(PTS, square(PEN), COL.accent);
    else c.disc(COL.accent);
  }

  private standMark(i: number, flat: boolean): void {
    const v = this.view;
    const P = this.plate;
    const c = this.c!;
    const u = this.u;
    const p = v.marks!.marks[i];
    this.wx = p.x;
    this.wz = p.z;
    this.place();
    const l = this.rl;
    const out = l > 0.97;
    const a = out ? this.rx / l : this.rx;
    const b = out ? this.rz / l : this.rz;
    if (out) this.hi = 0;
    else this.rise();
    const up = this.hi;
    const colour = markColour(p.colour);
    P.to(a, up, b).over();
    const r = (p.tracked ? 5 : 3.8) * u * (flat ? 1 : mix(0.85, P.n, 0.5));
    if (!flat && !out) {
      const x = P.x;
      const y = P.y;
      P.to(a, up + 0.11, b).over();
      c.lit(0.8, 2, 0).shape(PTS, blade(PEN.from(x, y).to(P.x, P.y).wide(0.5 * u, u, 0)), colour);
    }
    c.at(P.x, P.y, r).faint(1);
    this.glyph(DOT_RIDER, colour);
    this.high = p.y - v.y;
    this.storey(colour);
  }

  /** Somebody racing you: small, with more light than body. */
  private standRider(i: number): void {
    const v = this.view;
    const P = this.plate;
    const c = this.c!;
    const u = this.u;
    const o = i * DOT_STRIDE;
    this.wx = v.dots[o];
    this.wz = v.dots[o + 2];
    this.place();
    const l = this.rl;
    const a = l > 0.97 ? this.rx / l : this.rx;
    const b = l > 0.97 ? this.rz / l : this.rz;
    this.hi = 0;
    if (v.ground) this.rise();
    P.to(a, this.hi, b).over();
    const colour = DOT_COLOURS[DOT_RIDER];
    c.at(P.x, P.y, 6.5 * u * P.n).tall(3.4 * u * P.n, 0).faint(0.42).pool(colour);
    c.at(P.x, P.y, 1.75 * u * P.n).lit(1, 2, 6).disc(colour);
  }

  private standDot(i: number, flat: boolean): void {
    const v = this.view;
    const P = this.plate;
    const c = this.c!;
    const u = this.u;
    const o = i * DOT_STRIDE;
    const kind = v.dots[o + 3] | 0;
    const picked = v.dots[o + 4] > 0;
    const colour = DOT_COLOURS[kind] ?? COL.ink;
    this.wx = v.dots[o];
    this.wz = v.dots[o + 2];
    this.place();
    const l = this.rl;
    const a = l > 0.97 ? this.rx / l : this.rx;
    const b = l > 0.97 ? this.rz / l : this.rz;
    // In the air a contact stands on a stalk from the plate to where it is, over you or under you.
    const high = (v.dots[o + 1] - v.y) / v.reach;
    const air = v.seat === SEAT_SHIP;
    this.hi = air ? Math.max(-0.5, Math.min(0.5, high * 1.4)) : 0;
    if (!air && v.ground) this.rise();
    const hi = this.hi;
    P.to(a, air ? 0 : hi, b).over();
    const r = (picked ? 5.4 : 4) * u * (flat ? 1 : mix(0.85, P.n, 0.5));
    if (air && !flat) {
      const gx = P.x;
      const gy = P.y;
      c.at(gx, gy, 5 * u).tall(2 * u, 0).faint(0.6).pool(colour);
      P.to(a, hi, b).over();
      c.lit(0.75, 2, 0).shape(PTS, blade(PEN.from(gx, gy).to(P.x, P.y).wide(0.4 * u, 1.2 * u, 0)), colour);
    }
    c.at(P.x, P.y, r).faint(1);
    this.glyph(kind, colour);
    if (!picked) return;
    PEN.at(P.x, P.y, 9.5 * u).swell(1.5 * u, 0.75);
    for (let s = 0; s < 2; s++) c.lit(1, 4.5, 0).shape(PTS, crescent(PEN.turn(s * Math.PI - 0.7, s * Math.PI + 0.7)), colour);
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
      P.ring(a, flat ? 0.87 : 1).orbit();
      this.words.at(P.x, P.y + 3.6 * u, flat ? 0.95 : mix(0.45, 1, 0.5 + 0.5 * Math.cos(a * D2R))).k = (i ? 10 / 11.5 : 1) * (flat ? 1 : mix(0.95, P.n, 0.4));
      this.letter(i);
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
        P.ring(a, 0.975).orbit();
        const x = P.x;
        const y = P.y;
        P.ring(a, i % 3 ? 1.01 : 1.035).orbit();
        c.shapeAdd(PTS, blade(PEN.from(x, y).to(P.x, P.y).wide(u, 0.5 * u, 0)));
      }
      c.lit(mix(0.16, 0.75, (b - 0.5) / 4) * (low ? 1 : 0.75), 2, 0).shapesEnd(COL.ink);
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
      this.cutFar.place(180, px, u).draw(c, P, 0.915, 6.6, 0.75, -1);
      return;
    }
    const turn = degrees(-v.heading);
    this.cutNear.set(v.region || v.planet, 'rim', this.stamp);
    this.cutFar.place(45 - turn, px, u).draw(c, P, 0.84, 11, 0.62, 1);
    this.cutNear.place(225 - turn, px, u).draw(c, P, 0.84, 11, 0.62, 1);
  }

  /** A stroke of red on the rim toward each blow. */
  private hurtRim(): void {
    if (!this.showBlows) return;
    const c = this.c!;
    const P = this.plate;
    for (let k = 0; k < BLOWS; k++) {
      const f = 1 - (this.t - this.blowAt[k]) / HOLO_TUNE.blowSeconds;
      if (f <= 0) continue;
      const a = wrap(this.blowAngle[k] - this.view.heading) * -1;
      for (let i = 0; i <= 16; i++) {
        P.ring(a / D2R + mix(-26, 26, i / 16) * f, 0.97).orbit();
        strokePoint(PEN.at(P.x, P.y, 1.5 * this.u * Math.sin((i / 16) * Math.PI)), i);
      }
      c.lit(0.5 * f, 2, 5).shape(PTS, strokeEnd(17), COL.bad);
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
      // (The nearest so far is kept in a field: one now and then written over by a mark is made anew each time otherwise.)
      this.best = 0.3;
      for (let i = 0; i < v.marks.count; i++) {
        const p = v.marks.marks[i];
        if (p.d <= v.reach) continue;
        this.dx = p.x - v.x;
        this.dz = p.z - v.z;
        this.bearing();
        const a = Math.abs(this.ba);
        if (a >= this.best) continue;
        this.best = a;
        said = i;
      }
      if (said >= 0) this.toward(v.marks.marks[said]);
      const x = P.x;
      P.ring(0, 1).orbit();
      W.at(x, P.y - 18 * u, 1);
      this.sayMark(said);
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
        W.at(P.cx, P.cy - 38 * u, 0.95).put(c, this.wPlanet, 0);
        if (here) W.at(P.cx, P.cy + 44 * u, 0.85).put(c, this.wPlace, 0);
        if (v.clock) {
          W.say(this.wClock, v.clock, COL.ink);
          W.at(P.cx, P.cy + 33 * u, 0.85).put(c, this.wClock, 0);
        }
      }
      this.at = P.cy - 84 * u;
      this.want = v.held ? 1 : 0;
      this.over(E_HELD, this.wHeld, this.wHeld2, v.held, COL.warn);
      this.sinceWord(S_WEATHER, v.weather);
      this.want = this.since < 6 && v.weather ? 1 : 0;
      this.over(E_WEATHER, this.wWeather, this.wWeather2, v.weather, COL.ink);
      this.cityUp();
      const a = this.e[E_CITY];
      if (v.city && a > 0.02) {
        // (A long name is moved in from the edge of the screen and never cut by it.)
        W.at(Math.max(P.cx, this.wCity.width / 2 + 8 * u), this.at - 9 * u, a);
        this.title(this.wCity, this.wCityRune, v.city, COL.ink, 0);
      }
      return;
    }
    if (here && v.ground) {
      P.ring(180, low ? 0.7 : onFoot ? 1.13 : 1.24).orbit();
      W.at(P.cx, low ? P.y + 3 * u : Math.min(h - 6 * u, P.y + 12 * u), low ? 0.9 : 0.8).put(c, this.wPlace, 0);
    }
    if (!onFoot) return;
    this.at = P.cy - P.r * P.sin * u - 36 * u;
    this.want = v.held ? 1 : 0;
    this.over(E_HELD, this.wHeld, this.wHeld2, v.held, COL.warn);
    this.cityUp();
    const a = this.e[E_CITY];
    if (v.city && a > 0.02) {
      W.say(this.wCityLine, v.city, COL.ink);
      W.at(P.cx, this.at, a).put(c, this.wCityLine, 0);
      this.at -= 14 * u * a;
    }
    this.sinceWord(S_WEATHER, v.weather);
    this.want = this.since < 6 && v.weather ? 1 : 0;
    this.over(E_WEATHER, this.wWeather, this.wWeather2, v.weather, COL.ink);
  }
  private locClock = '';
  /** The point of the plate's rim toward a mark. */
  private toward(p: HoloMark): void {
    this.dx = p.x - this.view.x;
    this.dz = p.z - this.view.z;
    this.bearing();
    this.plate.ring(this.ba / D2R, 1).orbit();
  }

  /** How much of a town's name is up: for six seconds after you come into one. */
  private cityUp(): void {
    const city = this.view.city;
    this.want = 0;
    if (city) {
      this.sinceWord(S_CITY, city);
      if (this.since < 6) this.want = 1;
    }
    this.ease(E_CITY);
  }

  /**
   * One of the lines that stand over the map while they have something to say (`want`). `at` is where it goes, and then where the next
   * one does. One wider than there is room for about the map's middle is broken in two, and whatever is still too wide is moved in
   * from the edge of the screen: none is ever cut by it.
   */
  private over(ease: number, w: Word, rest: Word, text: string, colour: number): void {
    this.ease(ease);
    const a = this.e[ease];
    if (a < 0.02) return;
    if (text) this.broken(w, rest, text, colour);
    const W = this.words;
    const { u } = this;
    const { cx } = this.plate;
    if (rest.text) {
      W.at(Math.max(cx, rest.width / 2 + 8 * u), this.at, a).put(this.c!, rest, 0);
      this.at -= 14 * u;
    }
    W.at(Math.max(cx, w.width / 2 + 8 * u), this.at, a).put(this.c!, w, 0);
    this.at -= 14 * u;
  }

  /** A line into one word or two: worked out when it says something else, or when everything is drawn afresh. */
  private broken(w: Word, rest: Word, text: string, colour: number): void {
    const W = this.words;
    if (this.brokenOf.get(w) === text && this.brokenIn.get(w) === W.drawing) {
      W.say(w, w.text, colour);
      W.say(rest, rest.text, colour);
      return;
    }
    this.brokenOf.set(w, text);
    this.brokenIn.set(w, W.drawing);
    W.say(w, text, colour);
    W.say(rest, '', colour);
    W.measure(w);
    if (w.width <= 2 * (this.plate.cx - 8 * this.u)) return;
    // At the gap nearest its middle, the longer half first.
    let at = -1;
    for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) if (at < 0 || Math.abs(i * 2 - text.length) <= Math.abs(at * 2 - text.length)) at = i;
    if (at < 0) return;
    W.say(w, text.slice(0, at), colour);
    W.say(rest, text.slice(at + 1), colour);
    W.measure(w);
    W.measure(rest);
  }
  private readonly brokenOf = new Map<Word, string>();
  private readonly brokenIn = new Map<Word, number>();

  // ---------------------------------------------------------------------------------------------- what you are made of

  /**
   * One gauge on the plate's rim: a faint thread the length of it with a mote at each quarter, what there is on top swelling
   * from nothing to a point of light, and what has just gone in red. Where it lies is only ever a place to move to, so when
   * you change seats they travel.
   */
  /** How full the next gauge is, how full it was, and how strong it stands (none at all: it is going). `g2` and `gt` are its second share and its tick, where it has one. */
  private full(v: number, was: number, alpha: number): this {
    this.gv = v;
    this.gw = was;
    this.ga = alpha;
    return this;
  }
  private gauge(k: number, colour: number, colour2 = -1): void {
    const view = this.view;
    let { gv: v, gw: was, g2: v2, gt: tick } = this;
    this.g2 = 0;
    this.gt = 0;
    const want = this.ga > 0 ? arcOf(this.look, view.seat, k, !!view.kit?.resource) : null;
    this.want = want ? this.ga : 0;
    this.ease(E_GAUGE + k, 0.18, 0.3);
    const al = this.e[E_GAUGE + k];
    const o = k * 4;
    const s = k * 6;
    const A = this.arcs;
    const S = this.said;
    if (want) {
      if (!this.arcSet[k]) {
        this.arcSet[k] = 1;
        for (let i = 0; i < 4; i++) A[o + i] = want[i];
      }
      for (let i = 0; i < 4; i++) A[o + i] += (want[i] - A[o + i]) * this.ride;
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
      colour = S[s + 2] | 0;
      colour2 = S[s + 3] | 0;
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
      P.ring(mix(from, to, i / 26), r).orbit();
      strokePoint(PEN.at(P.x, P.y, 0.42 * u * Math.pow(Math.sin(clamp(i / 26, 0.02, 0.98) * Math.PI), 0.4)), i);
    }
    c.lit(0.5 * al, 3, 0).shape(PTS, strokeEnd(27), colour);
    for (let i = 1; i < 4; i++) {
      P.ring(mix(from, to, i / 4), r).orbit();
      c.at(P.x, P.y, 0.85 * u).lit(0.75 * al, 0, 0).disc(colour);
    }
    if (was > v + 0.004) {
      this.gk = wide * 0.8;
      this.gs = Math.max(0, Math.min(1, was));
      c.lit(0.85 * al, 4.5, 4).shape(PTS, this.gaugeStroke(o), COL.bad);
    }
    this.gk = wide;
    if (v2 > 0.004 && colour2 >= 0) {
      this.gs = Math.max(0, Math.min(1, v2));
      c.lit(al * (v > 0.02 ? 0.5 : 1), 4.5, 0).shape(PTS, this.gaugeStroke(o), colour2);
    }
    if (v > 0.004) {
      const q = Math.max(0, Math.min(1, v));
      this.gs = q;
      // A shape with a glow is filled twice: this is the alpha that comes out as the one asked for.
      c.lit(1 - Math.sqrt(1 - Math.min(0.99, al)), 3.5, 3).shape(PTS, this.gaugeStroke(o), colour);
      P.ring(mix(from, to, q), r).orbit();
      c.at(P.x, P.y, (wide * 0.34 * P.n) * u).lit(al * 0.7, 3.5, 4).disc(COL.ink);
    }
    if (tick > 0 && tick < 0.995) {
      P.ring(mix(from, to, tick), r - 0.045).orbit();
      const x = P.x;
      const y = P.y;
      P.ring(mix(from, to, tick), r + 0.05).orbit();
      c.lit(al, 4.5, 0).shape(PTS, blade(PEN.from(x, y).to(P.x, P.y).wide(1.5 * u, 1.5 * u, 0)), COL.ink);
    }
  }

  /** A piece of the gauge in row `o`: `gk` units wide and `gs` of its length. */
  private gaugeStroke(o: number): number {
    const P = this.plate;
    const from = this.arcs[o];
    const to = this.arcs[o + 1];
    const r = this.arcs[o + 2];
    const { gk: wide, gs: share } = this;
    for (let i = 0; i <= 26; i++) {
      const s = i / 26;
      P.ring(mix(from, to, s * share), r).orbit();
      strokePoint(PEN.at(P.x, P.y, (wide * P.n * this.u * clamp(s * 9 * share + 0.12, 0, 1)) / 2), i);
    }
    return strokeEnd(27);
  }

  /** What a gauge is, said for a moment when it (`told`) moves. */
  private named(k: number, text: string, colour: number): void {
    this.sinceNumber(S_NAME + k, 0.012);
    if (!this.arcSet[k] || !this.plate.still) return;
    this.want = this.since < 1.8 ? 1 : 0;
    this.ease(E_NAME + k, 0.1, 0.4);
    const a = this.e[E_NAME + k];
    if (a < 0.02) return;
    const P = this.plate;
    const u = this.u;
    const o = k * 4;
    const W = this.words;
    W.say(this.wGauge[k], text, colour);
    if (k === G_LIFE) {
      const flat = P.flat;
      P.ring(flat ? 180 : 218, this.arcs[o + 2] + (flat ? 0.16 : 0.26)).orbit();
      W.at(Math.max(P.x, flat ? 0 : 34 * u), P.y + (flat ? 9 : 5) * u, a * 0.9).put(this.c!, this.wGauge[k], flat ? 0 : 1);
    } else {
      P.ring(this.arcs[o + 1], this.arcs[o + 2] + 0.12).orbit();
      W.at(P.x, P.y, a * 0.9).put(this.c!, this.wGauge[k], P.x > P.cx ? -1 : 1);
    }
  }

  private rim(): void {
    const v = this.view;
    const m = this.m;
    const { t, out } = this;
    const foot = v.seat === SEAT_FOOT;
    const life = foot ? v.hp : v.hull;
    const low = life < 0.3;
    const blink = low ? 0.72 + 0.28 * Math.sin(t * 7) : 1;
    if (foot) {
      const forced = !!v.kit?.resource;
      this.full(v.hp, m.hpTrail, blink * (low ? 0.9 : firm(t - m.hpAt)) * out).gauge(G_LIFE, low ? COL.bad : COL.ink);
      this.full(m.force, 0, forced ? 0.66 * out : 0).gauge(G_SPEND, COL.accent);
      const has = v.stamina === v.stamina;
      this.full(m.stamina, 0, has && (m.stamina < 0.99 || this.kept) ? (v.tired ? 0.9 : 0.7) * out : 0).gauge(G_WIND, v.tired ? COL.bad : COL.muted);
      this.full(0, 0, 0).gauge(G_FORE, COL.shield);
      this.full(0, 0, 0).gauge(G_AFT, COL.shield);
      this.full(0, 0, 0).gauge(G_HEAT, COL.hot);
      this.told = v.hp;
      this.named(G_LIFE, 'Health', low ? COL.bad : COL.ink);
      this.told = m.force;
      if (forced) this.named(G_SPEND, GAUGE_NAMES[1], COL.accent);
      this.told = m.stamina;
      if (has) this.named(G_WIND, v.tired ? 'Out of breath' : GAUGE_NAMES[2], COL.muted);
      return;
    }
    const most = Math.max(1, v.most);
    this.full(v.hull, m.hullTrail, v.hull === v.hull ? blink * (low ? 0.9 : firm(t - m.hullAt)) : 0).gauge(G_LIFE, low ? COL.bad : COL.ink);
    this.gt = v.top / most;
    this.full(Math.max(0, Math.min(1, m.speed / most)), 0, v.boosting ? 0.76 : 0.64).gauge(G_SPEND, v.boosting ? COL.hot : COL.accent);
    const has = v.boost === v.boost;
    this.full(has ? v.boost : 0, 0, has ? (v.boost > 0.99 ? 0.4 : 0.66) : 0).gauge(G_WIND, COL.hot);
    const warm = v.engineHeat;
    const bad = warm > 0.7 || v.locked;
    if (warm === warm) this.full(warm, 0, bad ? 0.9 : warm < 0.03 ? 0.3 : 0.66).gauge(G_HEAT, bad ? COL.bad : COL.hot);
    else {
      // With no engine to overheat the same place under the hull's is the rider's own health, while there is any to win back.
      const sore = v.seat === SEAT_RIDE && v.hp < 0.995;
      const dying = v.hp < 0.3;
      this.full(v.hp, m.hpTrail, sore ? (dying ? 0.9 : firm(t - m.hpAt)) : 0).gauge(G_HEAT, dying ? COL.bad : COL.ink);
      this.told = v.hp;
      // (In a race the place, the lap and the clock stand where its name would.)
      if (sore && !v.racing) this.named(G_HEAT, 'Health', dying ? COL.bad : COL.ink);
    }
    for (let i = 0; i < 2; i++) {
      const s = v.shield[i];
      const a = v.armour[i];
      const any = s === s || a === a;
      this.g2 = a === a ? a : 0;
      this.full(s === s ? s : 0, 0, any ? Math.min(1, firm(t - this.sideAt[i]) * 1.04) : 0).gauge(i ? G_AFT : G_FORE, COL.shield, COL.armour);
    }
    this.told = v.hull;
    this.named(G_LIFE, 'Hull', COL.ink);
  }

  /** What is left of a breath: a still row of small lights over the prompts, going out one at a time. */
  private breath(onFoot: boolean): void {
    const v = this.view;
    const on = onFoot && v.breath === v.breath;
    if (!on) {
      this.m.under = -99;
      this.want = 0;
      this.ease(E_BREATH);
      return;
    }
    if (this.m.under < 0) this.m.under = this.t;
    const c = this.c!;
    const u = this.u;
    const n = 11;
    const colour = v.breath < 0.25 && Math.sin(this.t * 9) > 0 ? COL.bad : COL.shield;
    const y = this.h - (this.footRoom() + 24) * u;
    const full = Math.ceil(v.breath * n);
    for (let i = 0; i < n; i++) c.at(this.w / 2 + (i - (n - 1) / 2) * 6.5 * u, y, 1.15 * u).lit(i < full ? 0.85 : 0.2, 2.5, i < full ? 2 : 0).disc(colour);
    this.words.say(this.wBreath, 'Breath', v.breath < 0.25 ? COL.bad : COL.shield);
    this.want = this.t - this.m.under < 2.5 ? 1 : 0;
    this.ease(E_BREATH);
    this.words.at(this.w / 2, y - 7 * u, 0.7 * this.e[E_BREATH]).put(c, this.wBreath, 0);
  }

  /** How many units up from the foot of the screen the prompts stand (`hud.css` has the same three). */
  private footRoom(): number {
    return this.view.seat !== SEAT_FOOT ? 142 : this.slotsMiddle || this.look === 'compass' ? 96 : 42;
  }

  // ------------------------------------------------------------------------------------------------- what stands beside it

  /** A slot's drawn shape, its middle and its size where the overlay was told (`c.at`), and as strong. */
  private sign(id: string, colour: number): void {
    const c = this.c!;
    const s = signFor(id);
    const { px: x, py: y, pr: k, alpha } = c;
    c.shapesBegin();
    for (let i = 0; i < s.length; i++) {
      const p = s[i];
      for (let j = 0; j < p.length; j += 2) {
        PTS[j] = x + p[j] * k;
        PTS[j + 1] = y + p[j + 1] * k;
      }
      c.shapeAdd(PTS, p.length / 2);
    }
    c.lit(alpha, 0, 0).shapesEnd(colour);
  }

  /** How far the slots are up: as far as the foot's things are and the quiet lets them be. Nought with none. */
  private show = 0.5;
  /** Each slot's thing for them to lay, come up or gone down. */
  private projectSlots(): void {
    const v = this.view;
    // (Quick at first and slow to its end, as everything here that comes up does: written out, since a call for it would be just too long to be sure of being built in.)
    const k0 = 1 - this.e[E_QUIET];
    this.show = this.foot * (1 - k0 * k0 * k0);
    const kit = v.kit;
    const n = this.things;
    if (!kit || !n) this.show = 0;
    if (!kit || this.show < 0.02) return;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    for (let i = 0; i < n; i++) {
      const cold = this.slotWas[i] > 0;
      const k = E_SLOT + i;
      this.e[k] += ((cold ? 0 : 1) - this.e[k]) * (1 - Math.exp(-this.dt / (cold ? 0.05 : 0.11)));
      const at = this.thing[i];
      if (!pr) continue;
      pr.up = this.e[k] * this.show;
      pr.setThing(i, v.slotIcons[at] ?? '', kit.slotActive(at), this.slotModel?.(at, kit.slots[at].name) ?? null);
    }
    if (!pr) return;
    pr.drawThings(n);
    this.lit |= LIT_THINGS;
  }

  /** What you can do, as small things of light, each on its own patch of it. */
  private slots(): void {
    const v = this.view;
    const show = this.show;
    const kit = v.kit;
    const n = this.things;
    if (!kit || show < 0.02) return;
    const c = this.c!;
    const pr = this.lit & LIT_THINGS ? this.projector : null;
    const { u, t, h, w } = this;
    const gap = 34 * u;
    const z = 36 * u;
    const foot = PLANS[this.look].foot;
    const x0 = this.slotsMiddle ? w / 2 - ((n - 1) * gap) / 2 : (foot.x + PLANS[this.look].side) * u;
    const y = h - 40 * u;
    const pool = kit.resource ? kit.resource.value : INF;
    const was = c.fade;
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
      c.at(x, y, rx * (1.15 + fresh)).tall(ry * (1.15 + fresh), 0).faint(on ? 0.75 : wait ? 0.16 : 0.42 + fresh * 0.4).pool(fresh > 0.05 ? COL.ink : colour);
      if (wait) {
        // What is left to wait, run round its patch, and the thing itself laid flat and faint where it will be.
        const share = cold ? 1 - Math.max(0, Math.min(1, this.slotWas[i])) : Math.max(0, Math.min(1, pool / Math.max(1e-6, cost)));
        for (let j = 0; j <= 24; j++) {
          const a = -Math.PI / 2 + (j / 24) * TAU * share;
          strokePoint(PEN.at(x + Math.cos(a) * rx, y + Math.sin(a) * ry, (mix(0.3, 1.05, j / 24) * u) / 2 + 0.2), j);
        }
        if (share > 0.01) c.lit(0.95, 3, 3).shape(PTS, strokeEnd(25), COL.ink);
        c.at(x, y - z * 0.34, (z / 27) * 0.8).faint(0.26);
        this.sign(id, COL.ink);
      }
      const up = this.e[E_SLOT + i];
      if (pr) {
        c.at(x - z / 2, y + 1.5 * u - z * THING_FOOT, z).tall(z, 0).faint(dear ? 0.28 : 1);
        pr.putThing(c, i);
      } else if (up > 0.05 && !wait) {
        c.at(x, y - z * 0.36, z / 27).faint(up);
        this.sign(id, colour);
      }
      this.words.say(this.wKeys[i], v.slotKeys[at] ?? slot.key, COL.ink);
      this.words.at(x, y + 15 * u, wait ? 0.3 : 0.55).put(c, this.wKeys[i], 0);
    }
    c.fade = was;
  }

  /** How a hilt lies (rad over level): the stance by it, the strong one raised, the fast one low. The second of a pair crosses the first. */
  private hilt = 0.5;
  /** What you hold, for the hands to lay. */
  private projectHands(): void {
    const v = this.view;
    const m = this.m;
    const pair = !!v.left && v.left !== v.right;
    this.hilt = (0.62 - (m.tilt * 0.425) / 45) * (pair ? 1.25 : 1);
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (!pr) return;
    const look = this.look1;
    look.colour = COL.accent;
    look.hot = COL.hot;
    look.mark = 0;
    look.hurt = null;
    look.jolt = 0;
    look.lean = v.saber ? 0 : 0.16;
    look.body = v.saber ? 0.6 : 0.36;
    look.line = v.saber ? 0.5 : 0.75;
    look.rake = v.saber ? 0.16 : 0.26;
    if (!v.saber && m.heat > 0.6) look.mark = (m.heat - 0.6) * 1.6;
    const cs = Math.cos(this.hilt);
    const sn = -Math.sin(this.hilt);
    for (let k = pair ? 1 : 0; k >= 0; k--) {
      const root = k ? v.left : (v.right ?? v.left ?? (v.saber ? pr.hilt : null));
      if (!root) continue;
      if (v.saber) pr.along(k ? cs : -cs, sn, 0.5 + this.t * 0.12);
      else pr.along(-1, 0, 0.32 + Math.sin(this.t * 0.8) * 0.1);
      if (pr.shot(2 + k, root, pr.turnAlong(root, v.saber), look)) this.lit |= 4 << k;
    }
  }

  /** What you hold, as itself: the gun turning a little, or a saber's hilt with the start of a thin beam while it is lit. */
  private hands(): void {
    const v = this.view;
    const c = this.c!;
    const { u, w, h, t, foot: show } = this;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    const was = c.fade;
    c.fade = was * clamp(show, 0, 1);
    const x = w - 76 * u;
    const y = h - 46 * u + (1 - show) * 22 * u;
    const pair = !!v.left && v.left !== v.right;
    if (v.saber) {
      const a = this.hilt;
      const z = 42 * u;
      const out = z * 0.455;
      const l = 47 * u * clamp(this.m.blade, 0, 1);
      for (let k = 0; k < (pair ? 2 : 1); k++) {
        const X = x + (k ? -38 : 20) * u;
        const dx = k ? Math.cos(a) : -Math.cos(a);
        const dy = -Math.sin(a);
        if (l > 1) {
          PEN.at(X + dx * out, y + dy * out, l).to(dx, dy);
          this.edgeOfLight();
          if (v.staff) {
            PEN.at(X - dx * out, y - dy * out, l * 0.8).to(-dx, -dy);
            this.edgeOfLight();
          }
        }
        const root = k ? v.left : (v.right ?? v.left ?? pr?.hilt ?? null);
        if (pr && root) {
          const wide = z * 1.12;
          c.at(X - wide / 2, y - wide / 2, wide).tall(wide, 0).faint(1);
          if (this.lit & (4 << k)) pr.put(c, 2 + k);
        } else c.lit(0.8, 3, 0).shape(PTS, blade(PEN.from(X - dx * out, y - dy * out).to(X + dx * out, y + dy * out).wide(3.4 * u, 4.2 * u, 0.6 * u)), COL.accent);
      }
    } else if (pr) {
      this.ex = x;
      this.ey = y;
      if (this.lit & 12) this.handDark();
      for (let k = pair ? 1 : 0; k >= 0; k--) {
        if (!(this.lit & (4 << k))) continue;
        const wide = 108 * u;
        c.at(x - (k ? 20 : 0) * u - wide / 2, y - (k ? 16 : 0) * u - wide / 2, wide).tall(wide, 0).faint(k ? 0.5 : 0.86);
        pr.put(c, 2 + k);
      }
    }
    if (v.style !== this.styleWas) {
      this.styleWas = v.style;
      this.styleAt = t;
    }
    this.sinceWord(S_WEAPON, v.weapon);
    this.want = Math.min(this.since, t - this.styleAt) < 2.6 ? 1 : 0;
    this.ease(E_WEAPON);
    const a = this.e[E_WEAPON];
    if (v.weapon && a > 0.02) {
      this.words.at(w - 26 * u, h - 84 * u, a);
      this.title(this.wWeapon, this.wWeaponRune, v.weapon, COL.ink, 1);
    }
    if (v.style && a > 0.02) {
      this.words.say(this.wStyle, v.style, COL.ink);
      this.words.at(w - 26 * u, h - 22 * u, a * 0.8).put(c, this.wStyle, 1);
    }
    c.fade = was;
  }
  /** The same breath of dark behind what is held, where the ground is bright: none at night. */
  private handDark(): void {
    const a = Math.min(0.9, HOLO_TUNE.darkDay * 1.5 * this.e[E_BRIGHT]);
    this.c!.at(this.ex, this.ey, 88 * this.u).tall(50 * this.u, 0).faint(a).pool(COL.void);
  }
  /** The start of a lit blade: a soft light round a thin one, whole at the hilt and run out a little way along. The pen has where it starts, how long it is and the way it goes. */
  private edgeOfLight(): void {
    const c = this.c!;
    const u = this.u;
    const { x, y, r: l } = PEN;
    const turn = Math.atan2(PEN.y1, PEN.x1);
    c.at(x, y, l).tall(9 * u, turn).faint(0.24).beam(COL.accent);
    c.at(x, y, l).tall(4.4 * u, turn).faint(0.46).beam(COL.accent);
    c.at(x, y, l).tall(2.2 * u, turn).faint(1).beam(COL.ink);
  }
  private styleWas = '';
  private styleAt = -99;

  /** Your craft, for `mine` to lay, and whoever you have picked, for `theirs`. */
  private projectMine(): void {
    const v = this.view;
    const m = this.m;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (!pr || !v.own || !v.ownTurn) return;
    const look = this.look1;
    look.colour = COL.accent;
    look.hot = COL.bad;
    // All of it warm when it is about to go, and what is hurt on it in red where it is.
    look.mark = v.hull < 0.35 ? 0.4 : 0;
    look.hurt = v.ownHurt;
    look.jolt = 0;
    if (m.tear > 0.05) look.jolt = 0.08 * m.tear;
    look.lean = v.seat === SEAT_RIDE ? 0.5 : 0.34;
    look.body = 0.36;
    look.line = 0.85;
    look.rake = 0.26;
    if (pr.shot(0, v.own, v.ownTurn, look)) this.lit |= 1;
  }
  private projectTheirs(): void {
    const v = this.view;
    this.want = v.target ? 1 : 0;
    this.ease(E_TARGET, 0.12, 0.2);
    if (!v.target || this.e[E_TARGET] * this.craft < 0.02) return;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (!pr || !v.targetModel || !v.targetTurn) return;
    const look = this.look1;
    look.colour = v.targetFriend ? COL.good : v.targetFoe ? COL.bad : COL.accent;
    look.hot = v.targetFoe || v.targetFriend ? COL.hot : COL.bad;
    look.mark = v.targetHull < 0.35 ? 0.4 : 0;
    look.hurt = v.targetHurt;
    look.jolt = this.t - this.tickAt < 0.2 ? 0.07 : 0;
    look.lean = 0.16;
    look.body = 0.36;
    look.line = 0.8;
    look.rake = 0.26;
    if (pr.shot(1, v.targetModel, v.targetTurn, look)) this.lit |= 2;
  }

  /** Your craft on the left of the land, turned as it is turned, with its speed by the gauge and whatever is wrong with it. */
  private mine(): void {
    const v = this.view;
    const c = this.c!;
    const P = this.plate;
    const W = this.words;
    const { u, w, h } = this;
    const show = this.craft;
    const x = w / 2 - (PLANS[this.look].craft.r * 1.22 + 102) * u;
    const y = h - 54 * u;
    const was = c.fade;
    c.fade = was * show;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (pr && v.own && v.ownTurn) {
      c.at(x, y + 24 * u, 52 * u).tall(13 * u, 0).faint(0.4).pool(COL.accent);
      const wide = 124 * u;
      const k0 = 1 - show;
      c.at(x - wide / 2, y + (1 - (1 - k0 * k0 * k0)) * 30 * u - wide / 2, wide).tall(wide, 0).faint(1);
      if (this.lit & 1) pr.put(c, 0);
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
      W.at(x, b, 1).put(c, word, 0);
      b -= 14 * u;
    }
    const arc = arcOf(this.look, v.seat === SEAT_FOOT ? SEAT_SHIP : v.seat, G_SPEND, false);
    if (arc && v.seat !== SEAT_FOOT) {
      P.ring(mix(arc[0], arc[1], 0.56), arc[2] + 0.085).orbit();
      W.count(this.wSpeed, Math.round(this.m.speed * 3.6), '', v.boosting ? COL.hot : COL.ink);
      W.at(P.x - 2 * u, P.y + 3 * u, 0.68).put(c, this.wSpeed, 1);
    }
    this.want = v.stateBad && v.state ? 1 : 0;
    if (v.state) {
      this.sinceWord(S_STATE, v.state);
      if (this.since < 2.4) this.want = 1;
    }
    this.ease(E_STATE);
    const a = this.e[E_STATE];
    if (v.state) W.say(this.wState, v.state, v.stateBad ? COL.bad : COL.ink);
    W.at(x, h - 11 * u, a).put(c, this.wState, 0);
    if (this.runes && v.craft) {
      if (this.craftOf !== v.craft) {
        this.craftOf = v.craft;
        W.say(this.wCraft, runeText(v.craft), COL.accent);
      }
      W.at(x, h - 11 * u, 0.55 * (1 - a)).put(c, this.wCraft, 0);
    }
    c.fade = was;
  }
  private readonly partOf = ['', '', ''];
  private readonly partAt = new Float64Array(3).fill(-1);
  private craftOf = '';

  /** Whoever you have picked, on the right of the land, turned the way they are turned, with their one line of health under them. */
  private theirs(): void {
    const v = this.view;
    const c = this.c!;
    const W = this.words;
    const { u, w, h } = this;
    const a = this.e[E_TARGET] * this.craft;
    if (!v.target || a < 0.02) return;
    // (In a race the place, the lap and the clock stand there, and whoever you look at beyond them.)
    const x = w / 2 + (PLANS[this.look].craft.r * 1.22 + (v.racing ? 236 : 102)) * u;
    const y = h - 54 * u;
    const colour = v.targetFriend ? COL.good : v.targetFoe ? COL.bad : COL.accent;
    const was = c.fade;
    c.fade = was * a;
    const pr = this.projector && !this.projector.failed ? this.projector : null;
    if (pr && v.targetModel && v.targetTurn) {
      c.at(x, y + 20 * u, 48 * u).tall(12 * u, 0).faint(0.38).pool(colour);
      const wide = 116 * u;
      c.at(x - wide / 2, y - 4 * u - wide / 2, wide).tall(wide, 0).faint(v.targetActive ? 1 : 0.5);
      if (this.lit & 2) pr.put(c, 1);
    }
    W.at(x, y - 60 * u, 1);
    this.title(this.wTarget, this.wTargetRune, v.targetName, COL.ink, 0);
    const step = Math.round(v.targetRange / 5) * 5;
    if (step !== this.rangeStep) {
      this.rangeStep = step;
      W.say(this.wRange, step < 10000 ? `${step} m` : `${(step / 1000).toFixed(1)} km`, COL.ink);
    }
    W.at(x, y - 37 * u, 0.85).put(c, this.wRange, 0);
    if (!v.targetActive) {
      W.say(this.wNot, 'Can’t be fired on', COL.warn);
      W.at(x, y - 74 * u, 1).put(c, this.wNot, 0);
    } else if (v.targetHull === v.targetHull) {
      // Shields, armour and hull are lost in that order, so they share one line, which shortens through its colours. What has no
      // shields or no armour (a pod, a beast, a person) has the whole line for the rest, or whole and well it would read as half gone.
      const wide = 92 * u;
      const k = wide / (0.44 + (v.targetArmour === v.targetArmour ? 0.24 : 0) + (v.targetShield === v.targetShield ? 0.32 : 0));
      const X0 = x - wide / 2;
      const Y = y + 34 * u;
      c.lit(0.5, 3, 0).shape(PTS, blade(PEN.from(X0, Y).to(X0 + wide, Y).wide(0.4 * u, 0.4 * u, 0.5 * u)), colour);
      this.at = X0;
      this.row = Y;
      this.gk = k * 0.44;
      this.gs = v.targetHull;
      this.bar(colour);
      this.gk = k * 0.24;
      this.gs = v.targetArmour;
      this.bar(COL.armour);
      this.gk = k * 0.32;
      this.gs = v.targetShield;
      this.bar(COL.shield);
    }
    c.fade = was;
  }

  /** The next of the bars in a row, `gs` of `gk` pixels long from `at`, which goes on to its end. */
  private bar(colour: number): void {
    const { at: x, row: y, gs: share } = this;
    const l = this.gk * (share === share ? Math.max(0, Math.min(1, share)) : 0);
    if (l > 0.5) this.c!.lit(1, 4.5, 3).shape(PTS, blade(PEN.from(x, y).to(x + l, y).wide(2.6 * this.u, 2.6 * this.u, 0)), colour);
    this.at = x + l;
  }

  // ----------------------------------------------------------------------------------------------------------- the sights

  /** Somebody's name and a shallow arch of their health over whoever the sight is on. */
  private whoever(): void {
    const v = this.view;
    const c = this.c!;
    const u = this.u;
    const m = this.m;
    this.want = v.who ? 1 : 0;
    this.ease(E_WHO, 0.07, 0.15);
    if (!v.who) return;
    const a = this.e[E_WHO];
    const y = v.whoY - 10 * u;
    const colour = v.whoFriend ? COL.good : v.whoAimed && v.whoFoe ? COL.bad : COL.ink;
    if (v.whoHp === v.whoHp) {
      const wide = 44 * u;
      c.lit(0.5 * a, 3, 0).shape(PTS, arch(PEN.at(v.whoX, y, wide).swell(1, 0.45 * u), true), colour);
      if (m.whoTrail > m.whoHp + 0.003) c.lit(0.9 * a, 4.5, 0).shape(PTS, arch(PEN.at(v.whoX, y, wide).swell(m.whoTrail, 0.9 * u), false), COL.bad);
      if (m.whoHp > 0.01) c.lit(a, 4.5, 4).shape(PTS, arch(PEN.at(v.whoX, y, wide).swell(m.whoHp, 1.25 * u), false), colour);
    }
    this.words.say(this.wWho, v.whoName, COL.ink);
    this.words.at(v.whoX, y - 9.5 * u, a).put(c, this.wWho, 0);
  }

  /**
   * A few short blades fanned round a point (`f`), for a count or a level: `n` of them, lit from the first, each a little longer than the last.
   */
  private fan(n: number, lit: number, late: number): void {
    const { x, y, r, mid, wide, of, alpha, l0, l1, rest, thick } = this.f;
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
        const f = Math.max(0, Math.min(1, of * n - i));
        if (f > 0.5 !== on) continue;
        const b = mid + wide * (q - 0.5);
        const l = mix(l0, l1, q) * u;
        const cs = Math.cos(b);
        const sn = Math.sin(b);
        c.shapeAdd(PTS, blade(PEN.from(x + cs * r, y + sn * r).to(x + cs * (r + l), y + sn * (r + l)).wide(thick * (0.35 + f * 0.25) * u, thick * (0.9 + f * 1.1) * u, 0)));
      }
      c.lit(alpha * (on ? 1 : rest), 2.8, on ? 2.4 : 0).shapesEnd(tail ? late : lit);
    }
  }

  /** The four strokes of a blow that told, about the sight's middle; red and longer for a kill. */
  private ticks(): void {
    const T = HOLO_TUNE;
    const since = this.t - this.tickAt;
    if (since > T.tickSeconds) return;
    const { sx: x, sy: y } = this;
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
      c.shapeAdd(PTS, blade(PEN.from(x + cs * a, y + sn * a).to(x + cs * (a + l), y + sn * (a + l)).wide((this.tickKill ? 2.3 : 1.6) * u, 0.2 * u, 0)));
    }
    c.lit(0.9 * f, 3, this.tickKill ? 6 : 3).shapesEnd(this.tickKill ? COL.bad : COL.ink);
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
        c.at(w / 2 + Math.sin(b) * R, h / 2 - Math.cos(b) * R, 76 * u).tall(24 * u, b).faint(T.blush * (i ? 0.55 : 1) * f).pool(COL.bad);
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
      this.ticks();
      this.blows();
      return;
    }
    const c = this.c!;
    const m = this.m;
    const { u, w, h } = this;
    const S = HOLO_TUNE.sight;
    const X = Math.round(w / 2);
    const Y = Math.round(h / 2);
    this.sx = X;
    this.sy = Y;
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
          for (let i = -1; i <= 1; i += 2) c.shapeAdd(PTS, crescent(PEN.at(X, Y, 11 * s).turn(i * 1.571 - 0.62, i * 1.571 + 0.62).swell(1.5 * fat, 0.75)));
          wide = low = 12 * s;
          break;
        case SIGHT_RIFLE:
          for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI) / 2;
            const l = (i === 1 ? 24 : 17) * s;
            const cs = Math.cos(a);
            const sn = Math.sin(a);
            c.shapeAdd(PTS, blade(PEN.from(X + cs * r, Y + sn * r).to(X + cs * (r + l), Y + sn * (r + l)).wide(0.7 * s, 1.4 * s, 1.5 * s)));
          }
          for (let i = 1; i <= 3; i++) {
            const q = r + (i * 6 - 1) * s;
            const l = (5 - i) * s;
            c.shapeAdd(PTS, blade(PEN.from(X - l, Y + q).to(X + l, Y + q).wide(0.2 * s, 0.2 * s, 1.7 * s)));
          }
          wide = r + 17 * s;
          low = r + 24 * s;
          break;
        case SIGHT_SCATTER:
          for (let i = 0; i < 4; i++) c.shapeAdd(PTS, crescent(PEN.at(X, Y, r + s).turn(Math.PI / 4 + (i * Math.PI) / 2 - 0.5, Math.PI / 4 + (i * Math.PI) / 2 + 0.5).swell(2.5 * fat, 0.75)));
          wide = low = r + 3 * s;
          break;
        case SIGHT_HEAVY:
          for (let i = -1; i <= 1; i += 2) c.shapeAdd(PTS, blade(PEN.from(X + i * r, Y).to(X + i * (r + 11 * s), Y).wide(0.8 * s, 3.2 * fat, 0)));
          for (let i = 1; i <= 3; i++) {
            const q = (5 + i * 7) * s;
            const l = (9 - i * 1.8) * s;
            c.shapeAdd(PTS, blade(PEN.from(X - l, Y + q).to(X + l, Y + q).wide(0.2 * s, 0.2 * s, 1.5 * fat)));
          }
          wide = r + 11 * s;
          low = 27 * s;
          break;
        default: {
          const long = kind === SIGHT_CARBINE;
          const deep = (long ? 4 : 3.3) * s;
          for (let i = -1; i <= 1; i += 2) c.shapeAdd(PTS, jaw(PEN.at(X, Y, r).wide((long ? 6.4 : 5) * s, deep, 2.3 * fat), i));
          wide = r + deep + 4 * s;
          low = r;
          if (long) {
            c.shapeAdd(PTS, blade(PEN.from(X, Y + r + s).to(X, Y + r + 10 * s).wide(2.3 * fat, 0.3 * s, 0)));
            low = r + 10 * s;
          }
        }
      }
      c.lit(al, 2.6, glow).shapesEnd(colour);
    }
    const R = Math.max(11.5 * u, wide + 3.5 * u);
    this.sr = Math.max(12.5 * u, low + 4.5 * u);
    this.room = kind === SIGHT_NONE ? 4 * u : r;
    const bite = this.showHook && v.hook ? this.hook(v.hook) : false;
    if (kind !== SIGHT_NONE && !bite) c.at(X, Y, (kind === SIGHT_RIFLE ? 0.6 : 0.75) * u).lit(al, 3.5, 2).disc(colour);
    // A dot sight, aimed: the dot itself, lit, in a thin ring.
    this.want = v.scope === SCOPE_DOT && v.zoom > 1.01 && v.spread < 30 * u ? 1 : 0;
    this.ease(E_DOT, 0.05, 0.1);
    const dot = this.e[E_DOT];
    if (dot > 0.02) {
      c.at(X, Y, 15 * s).slant(0, 360, 0.8 * u, 0).faint(0.4 * dot * this.sightStrength).arcAsked(colour);
      c.at(X, Y, 1.5 * u).lit(dot * this.sightStrength, 3.5, 5).disc(lock > 0.5 ? COL.bad : COL.hot);
    }
    const vent = v.vent === v.vent;
    this.want = vent || m.heat > 0.05 ? 1 : 0;
    this.ease(E_HEAT, 0.08, 0.3);
    const warm = this.e[E_HEAT];
    const F = this.f;
    this.sr = R;
    if (warm > 0.02) {
      const wd = -Math.min(1.6, (19 * u) / R);
      F.about(X, Y, R).open(0, wd, vent ? 1 - v.vent : m.heat).strong(0.85 * warm, 0.2, 0.66).long(2.4, 5.4);
      this.fan(10, COL.hot, COL.bad);
      if (vent) {
        // The good moment of a vent, and the hand running down to it.
        for (let i = 0; i < 10; i++) {
          const q = i / 9;
          if (q < 1 - v.ventTo || q > 1 - v.ventFrom) continue;
          PEN.from(R, R + 7 * u).face(wd * (q - 0.5)).swell(0.9, 2);
          c.lit(0.85 * warm, 3, 2.4);
          this.ray(COL.ink);
        }
        PEN.from(R - 1.5 * u, R + 9.5 * u).face(wd * (0.5 - v.vent)).swell(0.5, 2);
        c.lit(0.85 * warm, 3, 5);
        this.ray(COL.bad);
      }
    }
    const busy = v.reload === v.reload;
    if (v.rounds === v.rounds || busy) {
      const n = Math.max(1, Math.round(v.roundsMost === v.roundsMost ? v.roundsMost : 5));
      this.told = v.rounds;
      this.sinceNumber(S_ROUNDS, 0.5);
      this.want = busy || this.since < 2.4 ? 1 : 0.62;
      this.ease(E_ROUNDS);
      F.about(X, Y, R).open(Math.PI, Math.min(1.5, (Math.min(9, n) * 3.1 * u) / R), v.rounds / n).strong(0.85 * this.e[E_ROUNDS], 0.2, 0.85).long(4.2, 4.2);
      if (busy) F.of = v.reload;
      this.fan(n, busy ? COL.hot : COL.ink, busy ? COL.hot : COL.ink);
    } else {
      this.want = 0;
      this.ease(E_ROUNDS);
    }
    if (v.charge > 0.01) {
      const full = v.charge > 0.97;
      const q = Math.max(8 * u, wide + u);
      c.shapesBegin();
      for (let i = -1; i <= 1; i += 2) {
        for (let k = 0; k <= 20; k++) {
          const a = Math.PI / 2 + i * (k / 20) * Math.PI * v.charge;
          strokePoint(PEN.at(X + Math.cos(a) * q, Y + Math.sin(a) * q, mix(0.2, 0.75, k / 20) * u), k);
        }
        c.shapeAdd(PTS, strokeEnd(21));
      }
      c.lit(0.85, 2.6, full ? 6 : 2).shapesEnd(full ? COL.hot : COL.ink);
    }
    this.ticks();
    this.blows();
  }

  /** What the sight itself is eased by: the gun's heat, and whether it is on somebody to fight; afresh for another body. */
  private watchAim(): void {
    const v = this.view;
    const m = this.m;
    const dt = this.dt;
    m.heat += ((v.heat === v.heat ? v.heat : 0) - m.heat) * (1 - Math.exp(-dt / 0.05));
    if (v.who && v.whoKey !== m.who) {
      m.who = v.whoKey;
      m.whoTrail = v.whoHp === v.whoHp ? v.whoHp : 1;
      m.lock = 0;
    }
    const good = v.seat === SEAT_FOOT ? v.who && v.whoAimed && v.whoFoe : v.onLead;
    m.lock += ((good ? 1 : 0) - m.lock) * (1 - Math.exp(-dt / 0.07));
  }

  /** A scope's lines and nothing else, for the display before this one (Classic), which has everything but them of its own. Its record is filled as for `draw`. */
  drawScope(w: number, h: number): void {
    const c = this.c;
    if (!c) return;
    this.w = w;
    this.h = h;
    this.begin();
    c.setSoft(this.u);
    c.fade = 1;
    this.words.frame(this.u, c.stats.dpr, this.t).begin();
    this.watchAim();
    this.scope();
  }

  /**
   * Through a scope. The dark round it is the page's own (`#ui.scoped` in hud.css, `SCOPE_ROUND` of the screen's shorter side across, which costs a frame
   * nothing); here are its lines: a rifle's chevron on a level, a long one's cross with a mark for each hundred metres a slug falls short by, and a
   * disruptor's closing brackets with its charge between them. Only the slug's has anything under its middle: a bolt does not fall, and marks there would
   * say it did. Under them the metres, how much closer it sees, the breath while it is held, and the first few times the keys for both.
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
      this.hair(PEN.from(-11 * u, 11 * u).to(0, 0), 1.5);
      this.hair(PEN.from(0, 0).to(11 * u, 11 * u), 1.5);
      for (let i = -1; i <= 1; i += 2) {
        this.hair(PEN.from(i * R * 0.3, 0).to(i * R * 0.82, 0), 1.1);
        for (let k = 1; k <= 3; k++) this.hair(PEN.from(i * R * (0.3 + k * 0.13), 0).to(i * R * (0.3 + k * 0.13), 5 * u), 1);
      }
    } else if (v.scope === SCOPE_LONG) {
      for (let i = -1; i <= 1; i += 2) {
        this.hair(PEN.from(i * 7 * u, 0).to(i * R * 0.94, 0), 0.9);
        this.hair(PEN.from(0, i * 7 * u).to(0, i * R * 0.94), 0.9);
        this.hair(PEN.from(i * R * 0.6, 0).to(i * R * 0.94, 0), 2.6);
        this.hair(PEN.from(0, i * R * 0.6).to(0, i * R * 0.94), 2.6);
      }
      for (let k = 1; k <= 4; k++) {
        const y = v.drop * k * 100 * px;
        if (y > R * 0.56) break;
        this.hair(PEN.from(-(14 - k * 2) * u, y).to((14 - k * 2) * u, y), 1.5);
      }
    } else {
      const q = Math.round((26 - 12 * v.charge) * u);
      for (let i = -1; i <= 1; i += 2) {
        this.hair(PEN.from(i * q, -11 * u).to(i * q, 11 * u), 1.7);
        this.hair(PEN.from(i * q, -11 * u).to(i * (q - 6 * u), -11 * u), 1.7);
        this.hair(PEN.from(i * q, 11 * u).to(i * (q - 6 * u), 11 * u), 1.7);
        this.hair(PEN.from(i * R * 0.42, 0).to(i * R * 0.9, 0), 1);
      }
    }
    c.lit(al, 2.4, lock > 0.5 ? 4 : 1.6).shapesEnd(colour);
    if (v.scope !== SCOPE_LONG || v.charge > 0.01) c.at(X, Y, 0.6 * u).lit(al, 3.5, 2).disc(colour);
    if (v.scope === SCOPE_LONG) for (let k = 1; k <= 4; k++) {
      const y = v.drop * k * 100 * px;
      if (y > R * 0.56) break;
      const q = this.wHold[k - 1];
      if (!q.text) this.words.count(q, k * 100, '', COL.ink);
      this.words.at(X + 20 * u, Y + y + 3.5 * u, 0.55 * al).put(c, q, -1);
    }
    if (v.range === v.range) this.words.count(this.wFarOff, Math.round(v.range), ' m', colour);
    else this.words.say(this.wFarOff, '', colour);
    // (A breath of dark behind what has to be read, with no edge to it: over sand at noon the words alone are lost.)
    if (this.wFarOff.text) {
      c.at(X + R * 0.34, Y + R * 0.66 - 4 * u, 34 * u).tall(13 * u, 0).faint(0.55 * al).pool(COL.void);
      this.words.at(X + R * 0.34, Y + R * 0.66, al).put(c, this.wFarOff, 0);
    }
    c.at(X - R * 0.34, Y + R * 0.66 - 4 * u, 24 * u).tall(12 * u, 0).faint(0.55 * al).pool(COL.void);
    this.words.say(this.wZoom, ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, Math.round(v.zoom) - 1))], COL.ink);
    this.words.at(X - R * 0.34, Y + R * 0.66, 0.85 * al).put(c, this.wZoom, 0);
    if (this.t - this.scopeAt > 0.3) this.scopeFrom = this.t;
    this.scopeAt = this.t;
    const since = this.t - this.scopeFrom;
    if (v.scopeKeys && since < KEYS_SECONDS) {
      const k = Math.min(1, since / 0.3, KEYS_SECONDS - since) * al;
      c.at(X, Y + R * 0.82 - 4 * u, 190 * u).tall(14 * u, 0).faint(0.42 * k).pool(COL.void);
      this.words.say(this.wScopeKeys, v.scopeKeys, COL.ink);
      this.words.at(X, Y + R * 0.82, k).put(c, this.wScopeKeys, 0);
    }
    const busy = v.reload === v.reload;
    const vent = v.vent === v.vent;
    // Left of the foot: its heat, or what is loaded. Right of it: the breath, once some of it has gone.
    this.sr = R;
    this.ga = 0.85 * al;
    if (v.rounds === v.rounds || busy) {
      this.gs = busy ? v.reload : v.rounds / Math.max(1, v.roundsMost);
      this.scopeBar(193, busy ? COL.hot : COL.ink);
    } else {
      this.gs = vent ? 1 - v.vent : this.m.heat;
      this.scopeBar(193, this.m.heat > 0.75 || vent ? COL.hot : COL.warn);
    }
    if (v.breathHeld < 0.995) {
      this.ga = 0.8 * al;
      this.gs = v.breathHeld;
      this.scopeBar(103, v.breathHeld < 0.35 ? COL.bad : COL.shield);
    }
    if (v.charge > 0.01) c.at(X, Y, 34 * u).slant(-150 * v.charge, 150 * v.charge, 2 * u, 0).faint(0.85 * al).arcAsked(v.charge > 0.97 ? COL.hot : COL.ink);
  }

  /** One line of a scope, the pen's from and to being off its middle, `t` units thick. */
  private hair(p: Pen, t: number): void {
    this.c!.shapeAdd(PTS, blade(p.from(this.sx + p.x, this.sy + p.y).to(this.sx + p.x1, this.sy + p.y1).wide(t * this.u, t * this.u, 0)));
  }
  /** How much there is of something (`gs`), along the scope's rim (`sr` out) from an angle, as strong as `ga`. */
  private scopeBar(from: number, of: number): void {
    const c = this.c!;
    const { sr: R, gs: much, ga: alpha } = this;
    c.at(this.sx, this.sy, R * 0.955).slant(from, from + 64, 2.4 * this.u, 0).faint(0.13 * this.sightStrength).arcAsked(COL.ink);
    if (much > 0.01) c.at(this.sx, this.sy, R * 0.955).slant(from, from + 64 * Math.min(1, much), 2.4 * this.u, 0).faint(alpha).arcAsked(of);
  }

  /** A short blade out from the sight's middle: the pen has from how far out to how far, the way it points and its two widths in units, and the overlay its strength. */
  private ray(colour: number): void {
    const { x: r0, y: r1, a0: a, w0, w1 } = PEN;
    const { sx: x, sy: y, u } = this;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    this.c!.shape(PTS, blade(PEN.from(x + cs * r0, y + sn * r0).to(x + cs * r1, y + sn * r1).wide(w0 * u, w1 * u, 0)), colour);
  }

  /**
   * The grapple, inside the sight. The dot in the middle opens into three petals when there is something there to bite:
   * green when a press fires, the caution colour on a hull, fainter while it holds the last place, thrown open and red when
   * it is refused, grey for the next one while you hang from this. Claws shut on the anchor once it has hold, and the rope
   * pays out in a fan under the sight (`sr` out from its middle), in caution past half. Answers whether the petals have the dot's place.
   */
  private hook(q: HoloHook): boolean {
    const { sx: x, sy: y, sr: R, room } = this;
    const T = HOLO_TUNE;
    const c = this.c!;
    const m = this.m;
    const { u, t } = this;
    let said = false;
    const no = q.flash > 0;
    const shows = q.enabled && q.onScreen && (q.shows || no);
    // Somebody in the sight is what the sight is for; the hook's mark stands aside for them.
    // And bare ground is bitten like anything else, but is not worth a mark that would stand there all day.
    this.want = !shows ? 0 : no ? 0.8 : this.view.hookGround && !q.next ? 0 : q.next ? 0.4 : q.held ? 0.35 : this.view.who && this.view.whoAimed ? 0 : T.petalAlpha;
    this.ease(E_BITE, 0.06, 0.16);
    const a = this.e[E_BITE] * this.sightStrength;
    m.claw += ((no ? 1 : 0) - m.claw) * (1 - Math.exp(-this.dt / 0.07));
    if (shows && a > 0.03) {
      const on = (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < 24 * u * 24 * u;
      const px = on ? x : q.x;
      const py = on ? y : q.y;
      const colour = no ? COL.bad : q.next ? COL.muted : q.vehicle ? COL.warn : COL.good;
      const r0 = (0.9 + m.claw * 2.6) * u;
      const r1 = Math.max(3 * u, Math.min(T.petal * u, room - 0.5 * u)) + m.claw * 2.4 * u;
      c.shapesBegin();
      for (let i = 0; i < 3; i++) {
        const b = m.claw * 0.5 - Math.PI / 2 + (i * TAU) / 3;
        const cs = Math.cos(b);
        const sn = Math.sin(b);
        c.shapeAdd(PTS, blade(PEN.from(px + cs * r0, py + sn * r0).to(px + cs * r1, py + sn * r1).wide(0.5 * u, 0.3 * u, 1.5 * u)));
      }
      c.lit(a, 2.4, 2.5).shapesEnd(colour);
      said = on && a > 0.2;
    }
    if (q.anchorOn) {
      c.shapesBegin();
      for (let i = 0; i < 3; i++) c.shapeAdd(PTS, claw(PEN.at(q.ax, q.ay, 1.8 * u).face(t * 0.4).swell(u, 0), i));
      c.lit(0.9, 3, 5).shapesEnd(COL.accent);
      c.at(q.ax, q.ay, 1 * u).lit(0.9, 3.5, 4).disc(COL.ink);
    }
    if (q.ropeUsed > 0) {
      const late = q.ropeUsed > 0.5;
      this.f.about(x, y, R).open(Math.PI / 2, -1.25, q.ropeUsed).strong(0.85, 0.25, 0.8).long(3.2, 3.2);
      this.fan(9, late ? COL.warn : COL.ink, late ? COL.warn : COL.ink);
      this.words.count(this.wRope, Math.round(this.view.rope), ' m', late ? COL.warn : COL.ink);
      this.words.at(x, y + R + 14 * u, 0.75).put(c, this.wRope, 0);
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
    const ax = lx - mx;
    const ay = ly - my;
    // (As `Math.hypot` has it, which makes a number of each side it is handed.)
    const far = Math.max(Math.abs(ax), Math.abs(ay));
    const off = v.leadOn && far > 0 ? Math.min(1, (Math.sqrt((ax / far) * (ax / far) + (ay / far) * (ay / far)) * far) / (90 * u)) : v.leadOn ? 0 : 1;
    this.want = 0;
    if (!hot) this.want = mix(0.16, 1, Math.pow(off, 0.7));
    m.gate += (this.want - m.gate) * (1 - Math.exp(-this.dt / 0.09));
    const str = this.sightStrength;
    for (let s = -1; s <= 1; s += 2) {
      const down = (v.gunsDown & (s > 0 ? 0b01010101 : 0b10101010)) !== 0;
      const cs = Math.cos(-v.roll) * s;
      const sn = Math.sin(-v.roll) * s;
      c.lit((down ? 0.4 + 0.3 * Math.sin(t * 7) : 0.27) * str, 2, 0).shape(PTS, blade(PEN.from(cx + cs * 11 * u, cy + sn * 11 * u).to(cx + cs * 23 * u, cy + sn * 23 * u).wide(1.5 * u, 0.1 * u, 0)), down ? COL.bad : COL.ink);
    }
    if (v.cx * v.cx + v.cy * v.cy > 81 * u * u) c.at(cx, cy, 0.7 * u).lit(0.3 * str, 3.5, 0).disc(COL.ink);
    if (v.target && this.showTarget) this.aimTarget();
    if (v.leadOn) this.aimLead();
    const R = (mix(5, 5.8, m.gate) + (1 - v.gunReady) * 1.1) * u;
    const half = mix(1.5, 0.62, m.gate);
    c.shapesBegin();
    for (let s = 0; s < 2; s++) c.shapeAdd(PTS, crescent(PEN.at(mx, my, R).turn(s * Math.PI - half - v.roll, s * Math.PI + half - v.roll).swell(mix(1.9, 1.7, m.gate) * u, 0.55)));
    c.lit((hot ? 0.95 : 0.74) * str, 2.8, hot ? 6 : 2).shapesEnd(hot ? COL.bad : COL.ink);
    this.sx = mx;
    this.sy = my;
    this.ticks();
    this.blows();
  }

  /** Whoever you have picked, or the arrow to them. */
  private aimTarget(): void {
    const v = this.view;
    const c = this.c!;
    const { u, t } = this;
    const m = this.m;
    const colour = v.targetFriend ? COL.good : COL.bad;
    this.ex = v.targetX;
    this.ey = v.targetY;
    this.inset = 42 * u;
    if (this.edgeFor(v.targetBehind)) {
      PEN.at(this.ex + Math.cos(this.ea) * 9 * u, this.ey + Math.sin(this.ea) * 9 * u, 11 * u).face(this.ea);
      c.faint(0.85);
      this.pointer(colour);
    } else {
      const age = t - m.targetAt;
      const q = Math.max(12 * u, v.targetSize / 2 + 6 * u);
      const k0 = 1 - Math.max(0, Math.min(1, age * 3.2));
      const o = mix(q * 1.8, q, 1 - k0 * k0 * k0);
      const a = (v.targetActive ? 0.62 : 0.35) + 0.35 * clamp(1.5 - age, 0, 1);
      const half = Math.min(0.34, (17 * u) / o);
      c.shapesBegin();
      for (let i = 0; i < 3; i++) c.shapeAdd(PTS, crescent(PEN.at(v.targetX, v.targetY, o).turn(t * 0.24 + (i * TAU) / 3 - half, t * 0.24 + (i * TAU) / 3 + half).swell(1.7 * u, 0.6)));
      c.lit(a, 3, 4).shapesEnd(colour);
    }
  }

  /** The spot ahead of them where your shots would meet them. */
  private aimLead(): void {
    const v = this.view;
    const c = this.c!;
    const u = this.u;
    const lx = this.w / 2 + v.leadX;
    const ly = this.h / 2 + v.leadY;
    if (v.onLead) c.at(lx, ly, 1.2 * u).lit(0.95, 3.5, 5).disc(COL.hot);
    else {
      c.shapesBegin();
      for (let s = 0; s < 2; s++) c.shapeAdd(PTS, crescent(PEN.at(lx, ly, 3.3 * u).turn(s * Math.PI - 1.45, s * Math.PI + 1.45).swell(1.3 * u, 0.4)));
      c.lit(0.85, 2.6, 3).shapesEnd(COL.hot);
    }
  }

  // ------------------------------------------------------------------------------------------------------------- a race

  /** The place, the lap and the clock beside the land, a split as it is made, the count at the start, and the course itself. */
  private race(): void {
    const v = this.view;
    const c = this.c!;
    const W = this.words;
    const { u, w, h } = this;
    const was = c.fade;
    c.fade = was * this.craft;
    const X = w / 2 + (PLANS[this.look].craft.r * 1.22 + 24) * u;
    const y = h - 27 * u;
    let x = X;
    if (v.place > 0) {
      W.at(X, y, 0.92).put(c, W.count(this.wPos, v.place, '', COL.ink), -1);
      const n = W.wide;
      W.at(X + n + 6 * u, y, 0.62).put(c, W.count(this.wOf, v.placeOf, '', COL.ink), -1);
      c.lit(0.62, 2, 0).shape(PTS, blade(PEN.from(X + n + 1.5 * u, y + 1 * u).to(X + n + 4.5 * u, y - 9 * u).wide(1.1 * u, 1.1 * u, 0)), COL.ink);
      x = X + n + 34 * u;
    }
    W.at(x, y, 0.88).put(c, W.say(this.wTime, v.time, COL.ink), -1);
    W.at(x, y - 15.5 * u, 0.66).put(c, W.say(this.wLap, v.lap, COL.ink), -1);
    const lap = W.wide;
    this.want = v.split ? 1 : 0;
    this.ease(E_SPLIT);
    const a = this.e[E_SPLIT];
    if (v.split) W.at(x + Math.max(44 * u, lap + 10 * u), y - 15.5 * u, a).put(c, W.say(this.wSplit, v.split, v.splitGood ? COL.good : COL.bad), -1);
    if (v.note) W.at(w / 2, h * 0.24, 1).put(c, W.say(this.wNote, v.note, COL.warn), 0);
    if (v.count) W.at(w / 2, h * 0.36, 1).put(c, W.say(this.wCount, v.count, COL.ink), 0);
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
    projectOf(this.pr.of((corners[b] + corners[b + 6]) / 2, (corners[b + 1] + corners[b + 7]) / 2, (corners[b + 2] + corners[b + 8]) / 2), camera, w, h);
    this.ex = this.pr.x;
    this.ey = this.pr.y;
    this.inset = 36 * this.u;
    if (!this.edgeFor(this.pr.behind)) return;
    PEN.at(this.ex, this.ey, 12 * this.u).face(this.ea);
    this.c.faint(1);
    this.pointer(COL.component);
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
      projectOf(this.pr.of(corners[b + k * 3], corners[b + k * 3 + 1], corners[b + k * 3 + 2]), camera, w, h);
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
        c.shapeAdd(PTS, blade(PEN.from(x, y).to(x + dx * f, y + dy * f).wide(2.6 * u, 0.3 * u, 0)));
      }
    }
    c.lit(alpha, 4, 5).shapesEnd(COL.component);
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
      if (px === px) c.shapeAdd(PTS, blade(PEN.from(px, py).to(x, y).wide(1.3 * u, 1.3 * u, 0)));
      px = x;
      py = y;
    }
    c.lit(0.9, 3, 0).shapesEnd(COL.accent);
    for (let i = 0; i < v.dotN; i++) {
      const o = i * DOT_STRIDE;
      if (v.dots[o + 3] !== DOT_RIDER) continue;
      const x = x0 + (-v.dots[o] - b[0]) * k;
      const y = y0 + (-v.dots[o + 2] - b[1]) * k;
      c.at(x, y, 4 * u).tall(4 * u, 0).faint(0.4).pool(COL.bad);
      c.at(x, y, 1.15 * u).lit(1, 2, 4).disc(COL.bad);
    }
    c.lit(1, 4, 4).shape(PTS, star(PEN.at(x0 + (-v.x - b[0]) * k, y0 + (-v.z - b[1]) * k, 4.4 * u)), COL.ink);
    this.words.at(x0, y0 + (b[3] - b[1]) * k + 16 * u, 0.95);
    this.title(this.wCourse, this.wCourseRune, v.course, COL.ink, -1);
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
