// The record of a world's lamps, and which of them the frame's picture has.
//
// **One row a lamp.** A row is a number, and what is known of a lamp stands in columns beside each other, a typed array each: where it is,
// its colour, how large its glass is, how bright it burns, whether it burns by the hour or always, whether its light goes into the air, its
// own number for whatever shall not go alike in two of them, and how thick the air is where it stands. A lamp comes and goes with the thing
// that carries it: the streamer tells of everything it files, puts down, takes up, takes away or stands again (`LayoutStreamer.tellLamps`),
// the world of the editor's lights outdoors.
//
// **What comes later adds a column and nothing else**: a new array beside the others, named in `COLUMNS` and filled in `put`. Lamps that
// light a street will want the room a lamp stands in, how far its light reaches and whether it goes fast; lamps that cast want the number of
// its shadow's window. No reader of the other columns changes, and the drawing's own rows (`show`) are laid here from the columns they need.
// A kind of lamp is a row of `lampEffects.ts`, never a branch in here.
//
// **Who lights the air for a lamp** is one column, `airy`: the share of its light that whoever draws the lamps lays into the air about it.
// Whatever else comes to light the air by a lamp takes its share out of this one, so no lamp's light is counted twice.
//
// **A fire** is a row like any other: it burns at every hour, its light wavers by what burns (`burnIn` of `lightFlicker.ts`) and wanders a few
// centimetres, and the flames drawn there ask the same law with the same number of their own, so they and the light move as one.
//
// **The frame** (`step`) picks at most so many lamps as there are places for (`LAMP_PLACES`), the ones that matter most to the eye: bright and near. Nothing
// jumps as one comes in or goes out. A lamp's weight is nought at the far end of the range, and a lamp is laid at as much of itself as its
// weight stands over that of the first one left out, which is nought for the last one taken; both change only as the eye moves. Told from the
// eye in doubles, so a lamp far from the world's middle stands as still as one beside it.
//
// A frame makes nothing: numbers stand in the columns and in kept fields, and whole metres are handed to the one call that asks for a place.
// What an event does (a lamp put in, taken out, a world left) may make what it likes.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace, no constructor
// parameter properties, nothing that touches the page at load.
import type { LampShow } from '../../sky/air/lampAir.ts';
import { MURK, type HazeHere, type HazeThick, type Murk } from '../../sky/air/murkApi.ts';
import { burnAsk, burnIn, placeSeed } from '../lightFlicker.ts';
import { BLINKS, BLINK_POINTS, BLINK_SECONDS, type LampLook } from './lampEffects.ts';
import { LAMP_PLACES, LAMP_TUNE } from './lampTune.ts';

/** Numbers a lamp in the drawing's rows, three fours: `at` (x, y, z from the eye, the glass's radius), `light` (linear r, g, b at a luminance of 1, how strongly it burns now) and `air` (the haze where it stands, per km; `airy`; how bright it burns at its best beside a street lamp; `shines`). */
export const LAMP_ROW = 12;

/** Degrees the sun goes from where the lamps begin to burn to where they burn whole: a minute or two of the game's evening, so no eye catches them being switched. */
export const DUSK_DEG = 4;
/** The share of the range, at its far end, over which a lamp comes in. */
const FAR_FADE = 0.2;
/** A small light that blinks matters this much of a street lamp as near. */
const BLINK_WEIGHT = 0.15;
/** Metres nearer than which one lamp matters no more than another. */
const NEAR_M = 4;
/** The share of its light a fire out of doors shows by day, when the sun drowns what it gives the air. */
const FIRE_BY_DAY = 0.2;
/** Metres past which nobody tells a fire's glow in the air by day. */
const GLOW_BY_DAY_M = 300;
/** Metres from which a fire's light is steady, and from half of which it begins to be: a point a pixel wide that flickers reads as the picture crawling. */
const WAVER_M = 400;
/** Lamps whose air is asked for again each frame: the murk drifts by in minutes, and the whole of a world comes round in seconds. */
const AIR_EACH = 4;
/** Seconds in which a lamp takes the air last found for it: no lamp steps where a gap in the murk goes by. */
const AIR_EASE = 2;

/** A lamp's columns and the numbers of each: what moves together as a lamp's place among the others changes (`move`), and widens together (`grow`). */
const COLUMNS = [['at', 3], ['hue', 3], ['glass', 1], ['power', 1], ['day', 1], ['blink', 1], ['burns', 1], ['rise', 1], ['airy', 1], ['shines', 1], ['cell', 1], ['seed', 1], ['thick', 1], ['asked', 1]] as const;

export class Lamps {
  /** How many lamps the world has. */
  count = 0;
  /** Where each stands, the game's frame: three numbers a lamp. */
  at = new Float64Array(0);
  /** Its colour, linear, luminance 1: three numbers a lamp. */
  hue = new Float32Array(0);
  /** Radius of its glass, metres. */
  glass = new Float32Array(0);
  /** How bright it burns: 1 a street lamp, an editor's light by its own brightness. */
  power = new Float32Array(0);
  /** The share of its light it shows by day: none of a street lamp's, all of a small light's that blinks and of whatever burns in a building's rooms, a little of a fire's out of doors. */
  day = new Float32Array(0);
  /** The rhythm it blinks in (`BLINKS`, from 1), or 0. */
  blink = new Uint8Array(0);
  /** What burns in it (`BURNS`), or 0 where its light is steady; and how high over its foot that stands, metres. */
  burns = new Uint8Array(0);
  rise = new Float32Array(0);
  /** The share of its light the lamps' own drawing lays into the air: all of a street lamp's, none of a small blinking light's or of a lamp's in a room. */
  airy = new Float32Array(0);
  /** 1 where its model has glass of its own that shines while it burns. */
  shines = new Uint8Array(0);
  /** The room of its building it stands in, or 0 out of doors and where nobody knows. */
  cell = new Uint16Array(0);
  /** Its own number, 0 to 1, the same every time the same lamp stands. */
  seed = new Float32Array(0);
  /** How thick the haze is where it stands, extinction per km, and what was last found for it; under nought until it is asked for. */
  thick = new Float32Array(0);
  private asked = new Float32Array(0);
  /** What carries each, and how many each carrier has. */
  private readonly owners: (object | null)[] = [];
  private readonly has = new Map<object, number>();

  readonly show: LampShow = { count: 0, glows: 0, data: new Float32Array(LAMP_PLACES * LAMP_ROW), eye: new Float64Array(3) };
  /** How far the lamps out of doors are lit, 0 by day to 1 by night: one number for all of them, and what their glass goes dark by. */
  burn = 0.5;
  /** Lamps in reach of the eye that burn, whatever there were places for. */
  wanted = 0;

  // What a frame hands in, written before `step`: `show.eye`, and these.
  /** The sine of the highest sun's height, and the seconds since the last frame. */
  sine = 0.5;
  dt = 0.5;
  /** The shared clock's seconds, by which fires flicker and small lights blink alike for every player. */
  seconds = 0.5;
  /** The air's record in force (`AirRun.twin.record`), or null where the world has none. */
  air: ArrayLike<number> | null = null;
  /** How thick the haze is at a place, by the haze's own rules (`hazeThick` of `sky/air/murkNodes.ts`), handed in since they stand with what the card is told; null where nothing draws any. */
  hazeThick: HazeThick | null = null;
  /** Whether the eye is known to see nothing of the room a lamp's carrier stands in (`PortalRenderer.roomUnseen`): such a lamp is not there for it. */
  unseen: ((carrier: { readonly host?: object }, cell: number) => boolean) | null = null;
  /** Night for good, as in space. */
  dark = false;

  private next = 0;
  private fresh = false;
  private readonly here: HazeHere = { y: 0.5, extra: 0.5, surface: 0.5, thick: 0.5 };
  private readonly ask = burnAsk();
  /** Each lamp's weight this frame, and the room a frame picks in. */
  private weight = new Float64Array(0);
  private sift = new Float64Array(0);
  private readonly cut = new Float64Array(1);
  private readonly murk: Murk;

  constructor(murk: Murk = MURK) {
    this.murk = murk;
    this.burn = 0;
  }

  /**
   * A lamp put in, carried by `owner`: its look, its effect's foot in the game's frame, its glass's radius, whether its model has glass of
   * its own that shines, and whether it stands in a building's rooms, where no sun comes and no haze is drawn. An editor's light says its own
   * colour and brightness, and a lamp in a room whose number is known says it.
   */
  put(owner: object, look: LampLook, x: number, y: number, z: number, glass: number, shines: boolean, indoors: boolean, power = 1, cell = 0): void {
    if (this.count === this.glass.length) this.grow();
    const i = this.count++;
    const flame = look.flame;
    this.owners[i] = owner;
    this.has.set(owner, (this.has.get(owner) ?? 0) + 1);
    // A flame's middle stands over its foot, by as much more as its thing is larger.
    this.rise[i] = flame ? (flame.rise * glass) / look.glass : 0;
    this.at[i * 3] = x;
    this.at[i * 3 + 1] = y + this.rise[i];
    this.at[i * 3 + 2] = z;
    for (let k = 0; k < 3; k++) this.hue[i * 3 + k] = look.hue[k];
    this.glass[i] = glass;
    this.power[i] = flame ? flame.power * power : power;
    this.day[i] = indoors || look.blink > 0 ? 1 : flame ? FIRE_BY_DAY : look.burns === undefined ? 0 : 1;
    this.blink[i] = look.blink;
    this.burns[i] = look.burns ?? 0;
    this.airy[i] = indoors || look.blink > 0 ? 0 : 1;
    // A street lamp's glass goes by the street's hour, so one in a room is given the light that burns on; a flame and a house's shade are always there to be seen.
    this.shines[i] = flame || look.lit || (shines && !indoors) ? 1 : 0;
    this.cell[i] = indoors ? cell : 0;
    this.seed[i] = placeSeed(x, y, z);
    this.thick[i] = -1;
    this.fresh = true;
  }

  /** Everything `owner` carries taken out. */
  drop(owner: object): void {
    let left = this.has.get(owner) ?? 0;
    if (!left) return;
    this.has.delete(owner);
    for (let i = this.count - 1; i >= 0 && left > 0; i--) {
      if (this.owners[i] !== owner) continue;
      left--;
      const last = --this.count;
      if (i !== last) this.move(last, i);
      this.owners[last] = null;
    }
  }

  /** What carries lamps moved by the editor's hand, one lamp to a carrier: it stands now where the matrix says. */
  follow(owner: object, m: { readonly elements: ArrayLike<number> }): void {
    if (!this.has.has(owner)) return;
    const i = this.owners.indexOf(owner);
    for (let k = 0; k < 3; k++) this.at[i * 3 + k] = m.elements[12 + k];
    this.at[i * 3 + 1] += this.rise[i];
  }

  /** Every lamp taken out: the world is left. */
  clear(): void {
    this.count = this.wanted = this.show.count = this.show.glows = this.next = 0;
    this.owners.length = 0;
    this.has.clear();
  }

  private move(from: number, to: number): void {
    for (const [name, each] of COLUMNS) this[name].copyWithin(to * each, from * each, (from + 1) * each);
    this.owners[to] = this.owners[from];
  }

  private grow(): void {
    const cap = Math.max(64, this.glass.length * 2);
    for (const [name, each] of COLUMNS) {
      const was = this[name];
      const wide = new (was.constructor as new (n: number) => typeof was)(cap * each);
      wide.set(was);
      (this as unknown as Record<string, typeof was>)[name] = wide;
    }
    this.weight = new Float64Array(cap);
    this.sift = new Float64Array(cap);
  }

  /** A frame: the hour's one number, the air a few lamps stand in, and the rows of the lamps the picture has. */
  step(): void {
    const show = this.show;
    // Smooth at both ends, and a law of the sun's place alone: a day set back or forward finds the lamps as that hour has them.
    let lit = this.dark ? 1 : (LAMP_TUNE.sunDeg - Math.asin(this.sine < -1 ? -1 : this.sine > 1 ? 1 : this.sine) * (180 / Math.PI)) / DUSK_DEG;
    lit = lit > 0 ? (lit < 1 ? lit : 1) : 0;
    const burn = lit * lit * (3 - 2 * lit);
    this.burn = burn;
    show.count = show.glows = 0;
    this.wanted = 0;
    const n = this.count;
    if (n === 0) return;
    this.airAt(n);

    const { at, weight, power, day, blink, cell, owners, unseen } = this;
    const ex = show.eye[0];
    const ey = show.eye[1];
    const ez = show.eye[2];
    const far = LAMP_TUNE.far;
    const farthest = 1 / (far * far + NEAR_M * NEAR_M);
    let wanted = 0;
    for (let i = 0; i < n; i++) {
      weight[i] = 0;
      if (burn === 0 && day[i] === 0) continue;
      const x = at[i * 3] - ex;
      const y = at[i * 3 + 1] - ey;
      const z = at[i * 3 + 2] - ez;
      // Nought at the end of the range, so that one coming into it moves nobody.
      const w = (1 / (x * x + y * y + z * z + NEAR_M * NEAR_M) - farthest) * power[i] * (blink[i] === 0 ? 1 : BLINK_WEIGHT);
      if (!(w > 0)) continue;
      if (cell[i] !== 0 && unseen !== null && unseen(owners[i]!, cell[i])) continue;
      weight[i] = w;
      wanted++;
    }
    this.wanted = wanted;
    if (wanted === 0) return;
    this.cut[0] = 0;
    if (wanted > LAMP_PLACES) this.leftOut(n);
    const cut = this.cut[0];

    const d = show.data;
    const { hue, glass, airy, shines, seed, thick, asked, burns, ask } = this;
    const clock = (this.seconds / BLINK_SECONDS) % 1;
    const flames = LAMP_TUNE.flames;
    const ease = 1 - Math.exp(-this.dt / AIR_EASE);
    let row = 0;
    let glows = 0;
    for (let i = 0; i < n && row < LAMP_PLACES; i++) {
      const w = weight[i];
      if (!(w > cut)) continue;
      let x = at[i * 3] - ex;
      let y = at[i * 3 + 1] - ey;
      let z = at[i * 3 + 2] - ez;
      const away = Math.sqrt(x * x + y * y + z * z);
      // Whole from twice the weight of the first one left out, and at the near end of the range's fade.
      let s = cut > 0 && w < 2 * cut ? w / cut - 1 : 1;
      s = s * s * (3 - 2 * s);
      let r = (1 - away / far) / FAR_FADE;
      r = r > 0 ? (r < 1 ? r : 1) : 0;
      s *= r * r * (3 - 2 * r) * power[i] * (day[i] + (1 - day[i]) * burn);
      if (burns[i] !== 0 && away < WAVER_M) {
        ask.kind = burns[i];
        ask.seed = seed[i];
        ask.t = this.seconds;
        ask.much = flames * Math.min(1, 2 - (2 * away) / WAVER_M);
        burnIn(ask);
        s *= ask.light;
        x += ask.x;
        y += ask.y;
        z += ask.z;
      }
      const b = blink[i];
      if (b !== 0) {
        let t = clock + seed[i];
        if (t >= 1) t -= 1;
        let k = (b - 1) * BLINK_POINTS * 2;
        while (BLINKS[k + 2] < t) k += 2;
        s *= BLINKS[k + 1] + ((BLINKS[k + 3] - BLINKS[k + 1]) * (t - BLINKS[k])) / (BLINKS[k + 2] - BLINKS[k]);
      }
      thick[i] += (asked[i] - thick[i]) * ease;
      if (!(s > 0)) continue;
      if (airy[i] > 0 && (burn > 0 || away < GLOW_BY_DAY_M)) glows++;
      const o = row++ * LAMP_ROW;
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = z;
      d[o + 3] = glass[i];
      d[o + 4] = hue[i * 3];
      d[o + 5] = hue[i * 3 + 1];
      d[o + 6] = hue[i * 3 + 2];
      d[o + 7] = s;
      d[o + 8] = thick[i];
      d[o + 9] = airy[i];
      d[o + 10] = power[i];
      d[o + 11] = shines[i];
    }
    show.count = row;
    show.glows = glows;
  }

  /** How thick the haze is where a few of the lamps stand. Every lamp put in since the last frame is asked for at once. */
  private airAt(n: number): void {
    const { air, here, hazeThick } = this;
    const all = this.fresh;
    this.fresh = false;
    const each = all ? n : Math.min(n, AIR_EACH);
    here.thick = 0;
    for (let q = 0; q < each; q++) {
      const i = this.next < n ? this.next : 0;
      this.next = i + 1;
      here.y = this.at[i * 3 + 1];
      if (hazeThick !== null && air !== null) hazeThick(this.murk, air, this.at[i * 3] | 0, this.at[i * 3 + 2] | 0, here);
      this.asked[i] = here.thick;
      if (this.thick[i] < 0) this.thick[i] = here.thick;
    }
  }

  /** The weight of the first lamp there is no place for, into `cut`: found by halving what is looked through, as a sort would without sorting the rest. */
  private leftOut(n: number): void {
    const { weight, sift } = this;
    let m = 0;
    for (let i = 0; i < n; i++) if (weight[i] > 0) sift[m++] = weight[i];
    let lo = 0;
    let hi = m - 1;
    while (lo < hi) {
      const p = sift[(lo + hi) >> 1];
      let i = lo;
      let j = hi;
      while (i <= j) {
        while (sift[i] > p) i++;
        while (sift[j] < p) j--;
        if (i > j) break;
        const t = sift[i];
        sift[i] = sift[j];
        sift[j] = t;
        i++;
        j--;
      }
      if (LAMP_PLACES <= j) hi = j;
      else if (LAMP_PLACES >= i) lo = i;
      else break;
    }
    this.cut[0] = sift[LAMP_PLACES];
  }

  /** For the console: how many lamps the world has, how many burn in reach of the eye, how many the picture has, and the hour's number. */
  report(): { lamps: number; street: number; blinking: number; burning: number; rooms: number; wanted: number; shown: number; burn: number } {
    let blinking = 0;
    let burning = 0;
    let rooms = 0;
    for (let i = 0; i < this.count; i++) if (this.blink[i] > 0) blinking++; else if (this.burns[i] > 0) burning++; else if (this.day[i] > 0) rooms++;
    return { lamps: this.count, street: this.count - blinking - burning - rooms, blinking, burning, rooms, wanted: this.wanted, shown: this.show.count, burn: this.burn };
  }
}
