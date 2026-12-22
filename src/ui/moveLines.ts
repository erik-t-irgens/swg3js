// The movement tools' lines: three channels, each on by itself and each drawing one kind of thing or all of them, over the
// picture on the interface's own overlay canvas (src/ui/hudCanvas.ts), so nothing of the scene, no material and no program has
// to do with them, and they show through walls.
//
//  - The feet: the rays they were placed by, with the ground each met; each foot as it is drawn against where its clip had it,
//    its sole, and the place it is held at; each leg and how far it could reach; and the ground the hips stand over.
//  - The climb: the lip held and the way it faces, each hand's place against its drawn grip, the feet on the wall, the capsule
//    and the line from it to the drawn hips, the body's spheres and their push, and the way a move takes the body.
//  - The camera: the place it follows, bare and eased, the point it looks at, and its ray out to where it was asked to stand and
//    where it stands. (Seen by that very camera the ray runs straight away from the eye: its words say what it cannot show.)
//
// Everything drawn is what the game kept of its own frame (src/player/moveSight.ts): what the graphs plot too is worked out there
// once for both, and no ray is cast to draw one. Shapes are written into kept pools as paths of points in the world; a shape
// that finds no room is left out and counted (`dropped`), never grown for. Then each is put on the screen, cut at the eye, and
// handed to the overlay as an array: a frame makes nothing, on or off.
//
// Five of the palette's eighteen colours, one meaning each: `good` a ray that met something (and the way a face or a floor
// faces), `bad` one that met nothing (and a sphere still in a wall), `accent` where something is asked to be, `ink` where it is
// drawn, `hot` what is held or eased. Where it is asked to be is a diamond and where it is drawn a cross, so the two are told
// apart without the colour.
//
// Pure arithmetic and an overlay handed in, so a node test runs every piece as the game does.
import { COL } from '../core/palette.ts';
import { FEET_RAYS, FEET_RAY_NUMBERS, FEET_READ, FEET_SOLES } from '../player/footIk.ts';
import { LEDGE_HANG, LEDGE_LINES, LEDGE_MOVE, LEDGE_NONE, LEDGE_READ } from '../player/ledge.ts';
import { LIMB_READ } from '../player/limbPlace.ts';
import { SPHERE_COUNT } from '../player/bodySpheres.ts';
import { CAMERA_READ } from '../core/camera.ts';
import { PLAYER_READ } from '../player/topOutTap.ts';
import { B_MIDDLE, B_X, C_DISTANCE, F_CLIP, F_SIDE, F_WEIGHT, J_ANKLE, J_HIP, J_PELVIS, J_SIDE, J_TOE, L_GRIP, L_PHASE, S_HEEL, S_SIDE, placeIn, type MoveSight } from '../player/moveSight.ts';
import { projectOf, projectPath, screenView } from './screenView.ts';

/** What the lines and the graphs need of the overlay: a path of points out of an array. */
export interface PathOverlay {
  poly(pts: ArrayLike<number>, n: number, width: number, colour: number, alpha: number, close?: boolean, fill?: boolean): void;
}
/** The little of a camera a view is read off: three's own two matrices, as the picture was drawn with them. */
export interface SeenBy {
  readonly projectionMatrix: { readonly elements: ArrayLike<number> };
  readonly matrixWorldInverse: { readonly elements: ArrayLike<number> };
}

export const CHANNELS = ['feet', 'climb', 'camera'] as const;
export type Channel = (typeof CHANNELS)[number];
/** What each channel can draw by itself; the first is all of it. */
export const KINDS: { readonly [K in Channel]: readonly string[] } = {
  feet: ['all', 'rays', 'feet', 'legs', 'hips'],
  climb: ['all', 'lip and hands', 'feet on the wall', 'capsule', 'spheres', 'path'],
  camera: ['all', 'followed', 'its ray'],
};

/**
 * How wide a line is, CSS pixels, a number of taste moved by the panel's dial: the interface's own hairlines are about this. It
 * stands in a list beside a word so that the number itself is kept, and handed on to the overlay as it is: read out of a field
 * of numbers it is a new number for every stroke handed over (16 bytes each, measured).
 */
export const PEN: [width: number, unit: string] = [1.5, 'px'];

/** What a stroke is: its meaning, and two marks beside it (fainter; given in the engine's frame, which aboard a ship is its rooms'). */
const HIT = 0;
const MISSED = 1;
const TARGET = 2;
const DRAWN = 3;
const EASED = 4;
const FAINT = 8;
const ENGINE = 16;
const MEANING = 7;
export const LINE_COLOURS: readonly number[] = [COL.good, COL.bad, COL.accent, COL.ink, COL.hot];

/**
 * The pools: about half again what the fullest frame could ask for (both feet over an edge with every pulled-in ray cast, in a
 * climb: some 90 strokes and 250 points); a climb takes 36, 140 and 20 (tools/swg/tests/moveLines.test.ts).
 */
export const STROKES = 128;
export const POINTS = 400;
export const MARKS = 40;
/** The most points one path has, and what a circle is drawn with. */
const PATH_MOST = 40;
const ROUND = 16;
/** A mark's half size on the screen, CSS pixels [ours]. */
const MARK_PX = 5;
/** How long a face's or a floor's way out is drawn, and half a lip's line and the hips' bars, metres [ours]. */
const NORMAL_LONG = 0.15;
const LIP_HALF = 0.6;
const BAR_HALF = 0.35;

/** The words, one a slot: which table's, by the numbers below. */
export const WORDS = 8;
const W_FOOT = 0;
const W_HIPS = 2;
const W_LIP = 3;
const W_HAND = 4;
const W_CAPSULE = 6;
const W_CAMERA = 7;
/** The slots that are the left one of a pair. */
export const LEFT_WORDS: readonly number[] = [W_FOOT, W_HAND];
const LIFT_LOW = -30;
const LIFT_HIGH = 60;
const HAND_MOST = 100;
const CAPSULE_MOST = 250;
const CAMERA_MOST = 300;

/** Every word a slot can say, made once when a channel is first turned on: a word is then picked by a number and never made in a frame. */
export function wordTables(): readonly (readonly string[])[] {
  const lifts = (what: string, still: string): string[] => {
    const t: string[] = [];
    for (let cm = LIFT_LOW; cm <= LIFT_HIGH; cm++) t.push(cm === 0 ? still : `${what} ${cm > 0 ? 'lifted' : 'lowered'} ${Math.abs(cm)} cm`);
    return t;
  };
  const upTo = (n: number, say: (k: number) => string): string[] => Array.from({ length: n + 1 }, (_, k) => say(k));
  const feet = ['left', 'right'].map((s) => [`${s} foot: its clip's own`, ...lifts(`${s} foot`, `${s} foot where its clip has it`)]);
  const hands = ['left', 'right'].map((s) => upTo(HAND_MOST, (k) => `${s} hand ${k}${k === HAND_MOST ? ' cm or more' : ' cm'} from its place`));
  return [
    feet[0],
    feet[1],
    // (The hips' number is how far they are let down: its table runs the other way.)
    lifts('hips', 'hips where the clip has them').reverse(),
    ['the lip held', 'the lip of the move'],
    hands[0],
    hands[1],
    upTo(CAPSULE_MOST, (k) => `hips ${k} cm from the capsule's middle`),
    [...upTo(CAMERA_MOST, (k) => `camera ${(k / 10).toFixed(1)} m out`), ...upTo(CAMERA_MOST, (k) => `camera held in at ${(k / 10).toFixed(1)} m`)],
  ];
}

// Where each number stands in what its owner wrote (those the graphs read too are the look's own, src/player/moveSight.ts).
const B_HEADING = placeIn(PLAYER_READ, 'body.heading');
const B_HALF = placeIn(PLAYER_READ, 'capsule.half');
const B_RAW = placeIn(PLAYER_READ, 'follow.rawX');
const B_FOLLOW_ON = placeIn(PLAYER_READ, 'follow.on');
const B_FOLLOW = placeIn(PLAYER_READ, 'follow.x');
const F_DROP = placeIn(FEET_READ, 'feet.drop');
const F_LINE = placeIn(FEET_READ, 'hips.line');
const F_LINE_EASED = placeIn(FEET_READ, 'hips.lineEased');
const F_PLANTED = placeIn(FEET_READ, 'lFoot.planted') - F_CLIP;
const F_LIFT = placeIn(FEET_READ, 'lFoot.lift') - F_CLIP;
const F_PIN_X = placeIn(FEET_READ, 'lFoot.pinX') - F_CLIP;
const F_PIN_Z = placeIn(FEET_READ, 'lFoot.pinZ') - F_CLIP;
const F_RAYS = FEET_READ.length;
/** A foot's rays, and in one of them: the x, the z, the start, how far down, hit, the ground, its way up. */
const FOOT_RAYS = (FEET_RAYS - 1) / 2;
const EDGE_RAYS = 4;
const S_CLIP = placeIn(FEET_SOLES, 'lFoot.clip.x');
const L_LIP = placeIn(LEDGE_READ, 'lip.x');
const L_OUT_X = placeIn(LEDGE_READ, 'lip.outX');
const L_OUT_Z = placeIn(LEDGE_READ, 'lip.outZ');
/** The hips' place among the joints. */
const PELVIS = J_PELVIS * 3;
const lineAt = (name: string): number => LEDGE_READ.length + placeIn(LEDGE_LINES, name);
const L_ALONG_X = lineAt('grip.alongX');
const L_ALONG_Z = lineAt('grip.alongZ');
const L_SLOPE = lineAt('grip.slope');
const L_KIND = lineAt('path.kind');
const L_FROM = lineAt('path.fromX');
const L_C = lineAt('path.cx');
const L_P1 = lineAt('path.p1x');
const L_P2 = lineAt('path.p2x');
const L_TO = lineAt('path.toX');
const M_HAND = placeIn(LIMB_READ, 'lHand.share');
const M_HAND_SIDE = placeIn(LIMB_READ, 'rHand.share') - M_HAND;
const M_WALL = placeIn(LIMB_READ, 'wall.share');
const M_FOOT = placeIn(LIMB_READ, 'lFoot.wall');
const M_FOOT_SIDE = placeIn(LIMB_READ, 'rFoot.wall') - M_FOOT;
const M_OWN = placeIn(LIMB_READ, 'lFoot.own') - M_FOOT;
const C_WANTED = placeIn(CAMERA_READ, 'cam.wanted');
const C_HELD = placeIn(CAMERA_READ, 'cam.heldIn');
const C_FIRST = placeIn(CAMERA_READ, 'cam.firstPerson');
const C_FOCUS = placeIn(CAMERA_READ, 'cam.focusX');
const C_PUT = placeIn(CAMERA_READ, 'cam.putX');

const COS = Float64Array.from({ length: ROUND }, (_, i) => Math.cos((i / ROUND) * Math.PI * 2));
const SIN = Float64Array.from({ length: ROUND }, (_, i) => Math.sin((i / ROUND) * Math.PI * 2));

export class MoveLines {
  /** Whether any channel is on: the one question a frame with none of them asks. */
  on = false;
  /** Which channels are on, and the kind each draws (nought: all of it), in `CHANNELS`' order. */
  readonly shown = [false, false, false];
  readonly kind = [0, 0, 0];
  /** What the last frame drew, and what found no room (and the most any frame ever left out). */
  strokes = 0;
  marks = 0;
  balls = 0;
  dropped = 0;
  droppedMost = 0;
  /** The words' places on the screen and which word each says (its table's, -1 for none), as the last frame left them. */
  readonly wordAt = new Int32Array(WORDS).fill(-1);
  readonly wordX = new Int32Array(WORDS);
  readonly wordY = new Int32Array(WORDS);
  readonly view = screenView();
  private points = 0;
  private pts = new Float64Array(0);
  private from = new Int32Array(0);
  private what = new Uint8Array(0);
  private markPts = new Float64Array(0);
  private markWhat = new Uint8Array(0);
  private ballPts = new Float64Array(0);
  private ballWhat = new Uint8Array(0);
  private readonly wordPts = new Float64Array(WORDS * 3);
  /** A shape as it is laid out before it goes into the pool, and a path and a mark on the screen. */
  private readonly q = new Float64Array(PATH_MOST * 3);
  private readonly xy = new Float64Array(PATH_MOST * 4);
  private readonly ends = new Int32Array(PATH_MOST);
  private readonly c = new Float64Array(8);
  /** A point on the screen: its place, and how far in front of the eye. */
  private readonly at = new Float64Array(3);
  private carry = false;
  private lost = false;
  private room = new Float64Array(16);

  /** A channel turned on or off (an event: the pools are made the first time any is). */
  set(channel: Channel, on: boolean): void {
    this.shown[CHANNELS.indexOf(channel)] = on;
    this.on = this.shown.includes(true);
    if (this.on && this.pts.length === 0) {
      this.pts = new Float64Array(POINTS * 3);
      this.from = new Int32Array(STROKES + 1);
      this.what = new Uint8Array(STROKES);
      this.markPts = new Float64Array(MARKS * 3);
      this.markWhat = new Uint8Array(MARKS);
      this.ballPts = new Float64Array(SPHERE_COUNT * 4);
      this.ballWhat = new Uint8Array(SPHERE_COUNT);
    }
    if (!this.on) this.clear();
  }

  /** Nothing drawn and nothing said. */
  clear(): void {
    this.strokes = 0;
    this.points = 0;
    this.marks = 0;
    this.balls = 0;
    this.dropped = 0;
    for (let i = 0; i < WORDS; i++) this.wordAt[i] = -1;
  }

  /** What the camera shows, off the matrices the picture was drawn with. */
  look(cam: SeenBy, w: number, h: number): void {
    const v = this.view;
    const p = cam.projectionMatrix.elements;
    const m = cam.matrixWorldInverse.elements;
    const out = v.vp;
    for (let c = 0; c < 16; c += 4) {
      const x = m[c];
      const y = m[c + 1];
      const z = m[c + 2];
      const q = m[c + 3];
      for (let r = 0; r < 4; r++) out[c + r] = p[r] * x + p[4 + r] * y + p[8 + r] * z + p[12 + r] * q;
    }
    v.w = w;
    v.h = h;
    v.focal = p[5] * h * 0.5;
  }

  /** A frame's shapes laid out from what was looked at. */
  build(s: MoveSight): void {
    this.clear();
    this.carry = s.aboard;
    this.lost = s.lost;
    this.room = s.room;
    const k = this.kind;
    if (this.shown[0]) {
      const all = k[0] === 0;
      if (s.feet[F_WEIGHT] > 0) {
        if (all || k[0] === 1) this.rays(s);
        if (all || k[0] === 4) this.hips(s);
      }
      if (all || k[0] === 2) this.soles(s);
      if (all || k[0] === 3) this.legs(s);
    }
    if (this.shown[1]) {
      const all = k[1] === 0;
      if (s.ledge[L_PHASE] !== LEDGE_NONE || s.walled) {
        if (all || k[1] === 1) this.lip(s);
        if (all || k[1] === 2) this.wallFeet(s);
        if (all || k[1] === 4) this.spheres(s);
        if ((all || k[1] === 5) && s.ledge[L_PHASE] === LEDGE_MOVE) this.way(s);
      }
      if (all || k[1] === 3) this.capsule(s);
    }
    if (this.shown[2]) {
      if (k[2] !== 2) this.followed(s);
      if (k[2] !== 1) this.ray(s);
    }
    if (this.dropped > this.droppedMost) this.droppedMost = this.dropped;
  }

  // ---- the pools

  /** A path of `n` points out of `src` from its number `at` on. One with a number that is none is not drawn; one that finds no room is counted. */
  private path(src: Float64Array, at: number, n: number, what: number): void {
    // (Looked at whole before any of it is carried over: a path is drawn or it is not, and only one that could be is counted.)
    if ((what & ENGINE) !== 0 && this.lost) return;
    for (let i = at; i < at + n * 3; i++) if (src[i] !== src[i]) return;
    if (this.strokes === STROKES || this.points + n > POINTS) {
      this.dropped++;
      return;
    }
    for (let i = 0; i < n; i++) this.point(src, at + i * 3, what, this.pts, (this.points + i) * 3);
    this.what[this.strokes] = what;
    this.from[this.strokes] = this.points;
    this.strokes++;
    this.points += n;
    this.from[this.strokes] = this.points;
  }

  /** One point of an array put into another, carried into the world where it is the engine's frame's. False where it is none. */
  private point(src: Float64Array, at: number, what: number, out: Float64Array, k: number): boolean {
    const engine = (what & ENGINE) !== 0;
    const x = src[at];
    const y = src[at + 1];
    const z = src[at + 2];
    if ((engine && this.lost) || x !== x || y !== y || z !== z) return false;
    const m = this.room;
    if (engine && this.carry) {
      out[k] = m[0] * x + m[4] * y + m[8] * z + m[12];
      out[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      out[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    } else {
      out[k] = x;
      out[k + 1] = y;
      out[k + 2] = z;
    }
    return true;
  }

  /** A mark at the point `src` holds at `at`: a cross where something is drawn, a diamond for the rest. */
  private mark(src: Float64Array, at: number, what: number): void {
    if (this.marks === MARKS) {
      this.dropped++;
      return;
    }
    if (!this.point(src, at, what, this.markPts, this.marks * 3)) return;
    this.markWhat[this.marks] = what;
    this.marks++;
  }

  /** The line between two points held in two arrays of one frame. */
  private join(a: Float64Array, i: number, b: Float64Array, j: number, what: number): void {
    const q = this.q;
    for (let c = 0; c < 3; c++) {
      q[c] = a[i + c];
      q[3 + c] = b[j + c];
    }
    this.path(q, 0, 2, what);
  }

  /** What a slot says (its table's `say`th word) at the point `src` holds at `at`. */
  private word(slot: number, say: number, src: Float64Array, at: number, what: number): void {
    if (this.point(src, at, what, this.wordPts, slot * 3)) this.wordAt[slot] = say;
  }

  // ---- the feet

  /**
   * The rays asked this frame. A ray keeps its last answer, so which of them were asked is read off what the feet's rule does
   * with them: a foot's heel's whenever its clip has it down at all, its pulled-in ones in turn while the heel's met nothing,
   * until one met something; the toe's once either did; the ball's and the reach's now and then, drawn while they stand by it.
   */
  private rays(s: MoveSight): void {
    const f = s.feet;
    for (let side = 0; side < 2; side++) {
      if (!(f[F_CLIP + side * F_SIDE] > 0)) continue;
      const a = F_RAYS + side * FOOT_RAYS * FEET_RAY_NUMBERS;
      this.oneRay(f, a);
      let found = f[a + 4] === 1;
      for (let k = EDGE_RAYS; k < FOOT_RAYS && !found; k++) {
        const r = a + k * FEET_RAY_NUMBERS;
        if (f[r] !== f[r]) break;
        this.oneRay(f, r);
        found = f[r + 4] === 1;
      }
      if (!found) continue;
      const toe = a + FEET_RAY_NUMBERS;
      this.oneRay(f, toe);
      for (let k = 2; k < EDGE_RAYS; k++) {
        const r = a + k * FEET_RAY_NUMBERS;
        const x = f[r] - f[toe];
        const z = f[r + 1] - f[toe + 1];
        if (x * x + z * z < 0.06) this.oneRay(f, r);
      }
    }
    // The one under the body's middle, by which the hips stand (asked for only where no stairs are measured).
    const mid = F_RAYS + (FEET_RAYS - 1) * FEET_RAY_NUMBERS;
    const x = f[mid] - s.body[B_X];
    const z = f[mid + 1] - s.body[B_X + 2];
    if (x * x + z * z < 1e-4) this.oneRay(f, mid);
  }

  /** One ray down, to where it met the ground (and the way that faces) or as far as it looked. */
  private oneRay(f: Float64Array, r: number): void {
    const q = this.q;
    const x = f[r];
    const z = f[r + 1];
    const hit = f[r + 4] === 1;
    q[0] = x;
    q[1] = f[r + 2];
    q[2] = z;
    q[3] = x;
    q[4] = hit ? f[r + 5] : f[r + 2] - f[r + 3];
    q[5] = z;
    this.path(q, 0, 2, hit ? HIT | ENGINE | FAINT : MISSED | ENGINE | FAINT);
    if (!hit) return;
    q[0] = x + f[r + 6] * NORMAL_LONG;
    q[1] = q[4] + f[r + 7] * NORMAL_LONG;
    q[2] = z + f[r + 8] * NORMAL_LONG;
    this.path(q, 0, 2, HIT | ENGINE);
  }

  /** Each foot as it is drawn, its sole, where its clip had its ankle, and the place it is held at. */
  private soles(s: MoveSight): void {
    const f = s.feet;
    for (let side = 0; side < 2; side++) {
      const foot = F_CLIP + side * F_SIDE;
      const ankle = (J_ANKLE + side * J_SIDE) * 3;
      const clip = S_CLIP + side * S_SIDE;
      this.path(s.soles, S_HEEL + side * S_SIDE, 3, DRAWN);
      this.join(s.soles, clip, s.joints, ankle, TARGET);
      this.mark(s.soles, clip, TARGET);
      this.mark(s.joints, ankle, DRAWN);
      // (The place a planted foot is held at has no height of its own: on the ground its heel's ray met.)
      const ray = F_RAYS + side * FOOT_RAYS * FEET_RAY_NUMBERS;
      const q = this.q;
      q[0] = f[foot + F_PIN_X];
      q[1] = f[ray + 4] === 1 ? f[ray + 5] : s.body[B_X + 1];
      q[2] = f[foot + F_PIN_Z];
      if (f[F_WEIGHT] > 0) this.mark(q, 0, EASED | ENGINE);
      const on = f[F_WEIGHT] > 0 && f[foot + F_PLANTED] > 0.5;
      const cm = Math.round(Math.max(LIFT_LOW, Math.min(LIFT_HIGH, f[foot + F_LIFT] * 100)));
      this.word(W_FOOT + side, on ? cm - LIFT_LOW + 1 : 0, s.joints, ankle, DRAWN);
    }
  }

  /** Each leg as it is drawn, and from its hip toward its ankle as far as it would reach straight. */
  private legs(s: MoveSight): void {
    const j = s.joints;
    const l = s.legs;
    const q = this.q;
    for (let side = 0; side < 2; side++) {
      const h = (J_HIP + side * J_SIDE) * 3;
      const a = (J_ANKLE + side * J_SIDE) * 3;
      this.path(j, h, 3, DRAWN);
      const now = l[side * 3];
      const t = now > 1e-6 ? (l[side * 3 + 1] + l[side * 3 + 2]) / now : 1;
      for (let c = 0; c < 3; c++) {
        q[c] = j[h + c];
        q[3 + c] = j[h + c] + (j[a + c] - j[h + c]) * t;
      }
      this.path(q, 0, 2, TARGET | FAINT);
      this.mark(q, 3, TARGET);
    }
  }

  /** The ground the hips stand over, as it was found and as it is eased, across the figure, and the hips over it. */
  private hips(s: MoveSight): void {
    const b = s.body;
    const f = s.feet;
    this.bar(b, f, F_LINE, TARGET | ENGINE);
    this.bar(b, f, F_LINE_EASED, EASED | ENGINE);
    const q = this.q;
    q[0] = q[3] = s.here[PELVIS];
    q[1] = s.here[PELVIS + 1];
    q[2] = q[5] = s.here[PELVIS + 2];
    q[4] = f[F_LINE_EASED];
    this.path(q, 0, 2, DRAWN | FAINT | ENGINE);
    this.mark(s.joints, PELVIS, DRAWN);
    const cm = Math.round(Math.max(LIFT_LOW, Math.min(LIFT_HIGH, -f[F_DROP] * 100)));
    this.word(W_HIPS, LIFT_HIGH - cm, s.joints, PELVIS, DRAWN);
  }

  /** A level bar across the figure at the height `f` holds at `at`. */
  private bar(b: Float64Array, f: Float64Array, at: number, what: number): void {
    const q = this.q;
    const h = b[B_HEADING];
    const x = Math.cos(h) * BAR_HALF;
    const z = -Math.sin(h) * BAR_HALF;
    q[0] = b[B_X] - x;
    q[2] = b[B_X + 2] - z;
    q[3] = b[B_X] + x;
    q[5] = b[B_X + 2] + z;
    q[1] = q[4] = f[at];
    this.path(q, 0, 2, what);
  }

  // ---- the climb

  /** The lip and the way it faces, the line the hands go on, and each hand's place against its drawn grip. */
  private lip(s: MoveSight): void {
    const l = s.ledge;
    const m = s.limbs;
    const q = this.q;
    if (l[L_PHASE] !== LEDGE_NONE) {
      this.along(l, L_LIP, TARGET | ENGINE);
      this.along(l, L_GRIP, TARGET | FAINT | ENGINE);
      q[0] = l[L_LIP];
      q[1] = q[4] = l[L_LIP + 1];
      q[2] = l[L_LIP + 2];
      q[3] = q[0] + l[L_OUT_X] * NORMAL_LONG * 2;
      q[5] = q[2] + l[L_OUT_Z] * NORMAL_LONG * 2;
      this.path(q, 0, 2, HIT | ENGINE);
      this.word(W_LIP, l[L_PHASE] === LEDGE_HANG ? 0 : 1, l, L_LIP, ENGINE);
    } else if (m[M_WALL] > 0) {
      for (let c = 0; c < 3; c++) {
        q[c] = m[M_WALL + 1 + c];
        q[3 + c] = q[c] + m[M_WALL + 4 + c] * NORMAL_LONG * 2;
      }
      this.path(q, 0, 2, HIT | ENGINE);
    }
    for (let h = 0; h < 2; h++) {
      const at = M_HAND + h * M_HAND_SIDE;
      if (m[at] > 0) {
        this.join(m, at + 1, s.gripsHere, h * 3, TARGET | ENGINE);
        this.mark(m, at + 1, TARGET | ENGINE);
        const x = m[at + 1] - s.gripsHere[h * 3];
        const y = m[at + 2] - s.gripsHere[h * 3 + 1];
        const z = m[at + 3] - s.gripsHere[h * 3 + 2];
        this.word(W_HAND + h, Math.round(Math.min(HAND_MOST, Math.sqrt(x * x + y * y + z * z) * 100)), s.grips, h * 3, DRAWN);
      }
      this.mark(s.grips, h * 3, DRAWN);
    }
  }

  /** A line along the lip through the point the ledge holds at `at`, risen by the lip's slope. */
  private along(l: Float64Array, at: number, what: number): void {
    const q = this.q;
    const x = l[L_ALONG_X] * LIP_HALF;
    const y = l[L_SLOPE] * LIP_HALF;
    const z = l[L_ALONG_Z] * LIP_HALF;
    q[0] = l[at] - x;
    q[1] = l[at + 1] - y;
    q[2] = l[at + 2] - z;
    q[3] = l[at] + x;
    q[4] = l[at + 1] + y;
    q[5] = l[at + 2] + z;
    this.path(q, 0, 2, what);
  }

  /** Each foot's drawn ball, and the hold it is on, the place of the face it is put against, or a target of its own (a pole's). */
  private wallFeet(s: MoveSight): void {
    const m = s.limbs;
    for (let side = 0; side < 2; side++) {
      const ball = (J_TOE + side * J_SIDE) * 3;
      const at = M_FOOT + side * M_FOOT_SIDE;
      if (s.walled) this.foothold(s, s.holds, side * 3, ball);
      else if (m[at] > 0 && m[M_WALL] > 0) this.foothold(s, m, at + 1, ball);
      else if (m[at + M_OWN] > 0) this.foothold(s, m, at + M_OWN + 1, ball);
      this.mark(s.joints, ball, DRAWN);
    }
  }
  private foothold(s: MoveSight, src: Float64Array, at: number, ball: number): void {
    this.join(src, at, s.here, ball, TARGET | ENGINE);
    this.mark(src, at, TARGET | ENGINE);
  }

  /** The engine's own body: two rounds and two outlines of its capsule, and the line from its middle to the drawn hips. */
  private capsule(s: MoveSight): void {
    const b = s.body;
    const q = this.q;
    const x = b[B_X];
    const y = b[B_X + 1] + b[B_MIDDLE];
    const z = b[B_X + 2];
    const half = b[B_HALF];
    const r = b[B_MIDDLE] - half;
    for (let e = -1; e <= 1; e += 2) {
      for (let i = 0; i <= ROUND; i++) {
        const a = i === ROUND ? 0 : i;
        q[i * 3] = x + COS[a] * r;
        q[i * 3 + 1] = y + half * e;
        q[i * 3 + 2] = z + SIN[a] * r;
      }
      this.path(q, 0, ROUND + 1, TARGET | FAINT | ENGINE);
    }
    for (let turn = 0; turn < 2; turn++) {
      // Round from one side over the top to the other, down it, under the foot and back up.
      let n = 0;
      for (let i = 0; i <= ROUND + 2; i++) {
        const top = i <= ROUND / 2;
        const a = i === ROUND + 2 ? 0 : top ? i : i - 1 === ROUND ? 0 : i - 1;
        const across = COS[a] * r;
        q[n * 3] = turn === 0 ? x + across : x;
        q[n * 3 + 1] = y + SIN[a] * r + (i === ROUND + 2 || top ? half : -half);
        q[n * 3 + 2] = turn === 0 ? z : z + across;
        n++;
      }
      this.path(q, 0, n, TARGET | FAINT | ENGINE);
    }
    q[0] = x;
    q[1] = y;
    q[2] = z;
    this.join(q, 0, s.here, PELVIS, DRAWN | ENGINE);
    this.mark(q, 0, TARGET | ENGINE);
    this.mark(s.joints, PELVIS, DRAWN);
    this.word(W_CAPSULE, Math.round(Math.min(CAPSULE_MOST, s.gap[0] * 100)), q, 0, ENGINE);
  }

  /** The body's spheres, one still in something in the colour of a miss, and their push from the drawn hips. */
  private spheres(s: MoveSight): void {
    const S = s.spheres;
    const B = this.ballPts;
    for (let i = 0; i < SPHERE_COUNT; i++) {
      const k = i * 5;
      if (!(S[k + 3] > 0)) continue;
      const n = this.balls * 4;
      B[n] = S[k];
      B[n + 1] = S[k + 1];
      B[n + 2] = S[k + 2];
      B[n + 3] = S[k + 3];
      this.ballWhat[this.balls] = S[k + 4] > 0.001 ? MISSED : DRAWN | FAINT;
      this.balls++;
    }
    const q = this.q;
    for (let c = 0; c < 3; c++) {
      q[c] = s.joints[PELVIS + c];
      q[3 + c] = q[c] + s.push[c];
    }
    this.path(q, 0, 2, EASED);
  }

  /** The way a move takes the body, and the body on it. */
  private way(s: MoveSight): void {
    const l = s.ledge;
    const q = this.q;
    const kind = l[L_KIND];
    let n = 0;
    if (kind === 1) {
      for (let i = 0; i <= ROUND; i++) {
        const u = i / ROUND;
        const a = (1 - u) * (1 - u);
        const b = 2 * u * (1 - u);
        const c = u * u;
        for (let k = 0; k < 3; k++) q[n * 3 + k] = l[L_FROM + k] * a + l[L_C + k] * b + l[L_TO + k] * c;
        n++;
      }
    } else {
      for (let k = 0; k < 3; k++) q[k] = l[L_FROM + k];
      n = 1;
      if (kind === 2) {
        for (let k = 0; k < 3; k++) {
          q[3 + k] = l[L_P1 + k];
          q[6 + k] = l[L_P2 + k];
        }
        n = 3;
      }
      for (let k = 0; k < 3; k++) q[n * 3 + k] = l[L_TO + k];
      n++;
    }
    this.path(q, 0, n, TARGET | ENGINE);
    this.mark(s.body, B_X, DRAWN | ENGINE);
  }

  // ---- the camera

  /** The place the camera follows, bare and eased, and the point it looks at over it. */
  private followed(s: MoveSight): void {
    const b = s.body;
    const c = s.cam;
    this.mark(b, B_RAW, TARGET);
    if (b[B_FOLLOW_ON] === 1) {
      this.join(b, B_RAW, b, B_FOLLOW, EASED);
      this.mark(b, B_FOLLOW, EASED);
    }
    this.join(b, B_FOLLOW, c, C_FOCUS, DRAWN | FAINT);
    this.mark(c, C_FOCUS, DRAWN);
  }

  /** The camera's ray from the point it looks at: out to where it stands, and on to where it was asked to where something held it in. */
  private ray(s: MoveSight): void {
    const c = s.cam;
    if (c[C_FIRST] === 1) return;
    const held = c[C_HELD] === 1;
    const q = this.q;
    const x = c[C_PUT] - c[C_FOCUS];
    const y = c[C_PUT + 1] - c[C_FOCUS + 1];
    const z = c[C_PUT + 2] - c[C_FOCUS + 2];
    const now = Math.sqrt(x * x + y * y + z * z);
    const t = now > 1e-6 ? c[C_WANTED] / now : 1;
    this.join(c, C_FOCUS, c, C_PUT, HIT | FAINT);
    if (held) {
      q[0] = c[C_PUT];
      q[1] = c[C_PUT + 1];
      q[2] = c[C_PUT + 2];
      q[3] = c[C_FOCUS] + x * t;
      q[4] = c[C_FOCUS + 1] + y * t;
      q[5] = c[C_FOCUS + 2] + z * t;
      this.path(q, 0, 2, MISSED | FAINT);
      this.mark(q, 3, TARGET);
    }
    this.mark(c, 0, DRAWN);
    const dm = Math.round(Math.min(CAMERA_MOST, c[C_DISTANCE] * 10));
    this.word(W_CAMERA, held ? CAMERA_MOST + 1 + dm : dm, c, C_FOCUS, DRAWN);
  }

  // ---- on the screen

  /** Everything laid out put on the screen and handed to the overlay, and the words' places worked out. */
  draw(o: PathOverlay): void {
    const v = this.view;
    const xy = this.xy;
    const ends = this.ends;
    for (let s = 0; s < this.strokes; s++) {
      const runs = projectPath(v, this.pts, this.from[s], this.from[s + 1], xy, ends);
      let begun = 0;
      for (let r = 0; r < runs; r++) {
        const n = ends[r] - begun;
        // (The overlay reads an array from its start: a second run, of a path that went behind the eye and came back, is moved there.)
        if (begun > 0) for (let i = 0; i < n * 2; i++) xy[i] = xy[begun * 2 + i];
        if (n > 1) this.stroke(o, xy, n, this.what[s], false);
        begun = ends[r];
      }
    }
    this.drawBalls(o);
    this.drawMarks(o);
    this.placeWords();
  }

  private stroke(o: PathOverlay, xy: Float64Array, n: number, what: number, close: boolean): void {
    const colour = LINE_COLOURS[what & MEANING];
    // (Two calls, not one handed whichever of the two numbers it is: a number chosen and handed over is a number made.)
    if ((what & FAINT) !== 0) o.poly(xy, n, PEN[0], colour, 0.45, close);
    else o.poly(xy, n, PEN[0], colour, 0.95, close);
  }

  /** Each sphere as the round it is seen as. */
  private drawBalls(o: PathOverlay): void {
    const v = this.view;
    const B = this.ballPts;
    const xy = this.xy;
    const at = this.at;
    for (let i = 0; i < this.balls; i++) {
      if (!projectOf(v, B, i * 4, at)) continue;
      const sx = at[0];
      const sy = at[1];
      const r = (B[i * 4 + 3] * v.focal) / at[2];
      for (let k = 0; k < ROUND; k++) {
        xy[k * 2] = sx + COS[k] * r;
        xy[k * 2 + 1] = sy + SIN[k] * r;
      }
      this.stroke(o, xy, ROUND, this.ballWhat[i], true);
    }
  }

  private drawMarks(o: PathOverlay): void {
    const c = this.c;
    const at = this.at;
    for (let i = 0; i < this.marks; i++) {
      if (!projectOf(this.view, this.markPts, i * 3, at)) continue;
      const sx = at[0];
      const sy = at[1];
      const what = this.markWhat[i];
      if ((what & MEANING) === DRAWN) {
        c[0] = sx - MARK_PX;
        c[1] = sy;
        c[2] = sx + MARK_PX;
        c[3] = sy;
        this.stroke(o, c, 2, what, false);
        c[0] = c[2] = sx;
        c[1] = sy - MARK_PX;
        c[3] = sy + MARK_PX;
        this.stroke(o, c, 2, what, false);
        continue;
      }
      c[0] = c[4] = sx;
      c[1] = sy - MARK_PX;
      c[2] = sx + MARK_PX;
      c[3] = c[7] = sy;
      c[5] = sy + MARK_PX;
      c[6] = sx - MARK_PX;
      this.stroke(o, c, 4, what, true);
    }
  }

  /** Each word beside its point, in whole pixels; one behind the eye or off the screen says nothing. */
  private placeWords(): void {
    const v = this.view;
    const at = this.at;
    for (let i = 0; i < WORDS; i++) {
      if (this.wordAt[i] < 0) continue;
      if (projectOf(v, this.wordPts, i * 3, at) && at[0] >= 0 && at[0] <= v.w && at[1] >= 0 && at[1] <= v.h) {
        this.wordX[i] = at[0];
        this.wordY[i] = at[1];
      } else this.wordAt[i] = -1;
    }
  }
}
