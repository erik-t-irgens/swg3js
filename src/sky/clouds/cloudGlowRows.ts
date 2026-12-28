// Which engines and bolts light the clouds this frame, and which ships shade them: the rows of `CLOUD_GLOW`, written once a frame from what the
// engines, the bolts and the hulls already know of themselves.
//
// A row is asked for only by what is **near a cloud**: a light whose reach comes to a band of heights cloud is drawn in, a ship with such a band
// under it. Everything else in a world is turned away by that one question, so over a town under a high deck nothing is asked of the card at all.
// Of the lights that are left the eight stand that give the eye the most light, bolts in no more than half of the places, so that a volley never
// puts out the engines of the ships it is flown among; of the ships the eight whose shade it sees best. Who stands keeps its place against one only a
// little better, comes in and goes out over a few frames, and is followed as it does: a place is handed on only once its light is gone.
//
// Called once a frame after the camera is placed and before the clouds are drawn. Makes nothing: numbers go through kept rows, a ship's outline
// is worked from its plating once, a little at a time between frames, the first time it is near a cloud, and its small picture is drawn again only
// as the ship turns against the light (`shipOutline.ts`).
import * as THREE from 'three';
import type { Bolt } from '../../combat/bolts.ts';
import { ENGINE_LOOK, FAMILY_COLOURS } from '../../vehicles/engineTune.ts';
import { BURN, NOZZLE_AT, burnOf, nozzleAt, shown, type EngineShow } from '../../vehicles/engineThrust.ts';
import { CLOUD_GLOW, GLOW_LIGHTS, GLOW_SHIPS, GLOW_TUNE, LIGHT_FLOATS, MARK_AIR, MARK_FAST, ALL_ROUND, OUTLINE, SHAPE_FLOATS } from './cloudGlow.ts';
import { LAID, TOWARD, drawOutline, layOutline, shipOutlineWork, type ShipOutline } from './shipOutline.ts';

/** What of a bolt is read. */
export type GlowBolt = Pick<Bolt, 'pos' | 'dir' | 'speed' | 'age' | 'lead' | 'fx' | 'frame' | 'color' | 'size' | 'projectile'> & { sound?: { ship: boolean } | null };
/** What of one of our vehicles is read. */
export interface GlowRide {
  readonly group: THREE.Object3D;
  readonly engineShow: EngineShow | null;
  readonly spec: { id: string; animal?: unknown };
}

/** What the frame says: [0..2] the camera's place, world metres; [3] the frame's seconds; [4..6] the way toward the light the clouds are lit by; [7] that light's half width as an angle. */
export const GLOW_SEE = new Float64Array([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
/** The bands of heights cloud is drawn in, as the clouds' frame packed them (four numbers a band, the first two its foot and its top, world metres), and how many. */
export const GLOW_BANDS: { rows: ArrayLike<number> | null; n: number } = { rows: null, n: 0 };

export const GLOW_ROW_FIXED = {
  /** The light under which a cloud shows nothing, of white paper's: a light's reach is where it has fallen to this. A little under one step of a screen's 256. */
  least: 0.003,
  /** How much of the farthest a light may reach (`GLOW_TUNE.reach`) is its own as it stands: past it the reach bends over, and the farthest is never quite come to. */
  bends: 0.5,
  /** How much of a light's colour is the hot middle's and how much the edge's: what falls on a cloud is the whole fire's. */
  middle: 0.5,
  edge: 0.5,
  /** How much of an engine's light goes only backward: nearly all, with its own hull in the way of the rest; what is left is the flame's, which stands clear of it. */
  aims: 0.9,
  /** A bolt's light, as an engine's is counted (how bright times half its width times half its length, metres): a ship's gun's, and a hand gun's. */
  shipBolt: 0.9,
  handBolt: 0.15,
  /** A bolt's own half width, metres. */
  boltHalf: 0.15,
  /** The most of the eight places bolts take: a volley has more of them than there are places, each nearer than the ships it is flown among. */
  bolts: 4,
  /** A bolt this young (seconds) is a light just made, and stands at once; anything else comes in softly. */
  young: 0.1,
  /** How much better another must be to take a place that is held. */
  keep: 1.3,
  /** Seconds a light takes to come in, to go when another has its place, and to go when what gave it is gone. */
  comes: 0.12,
  goes: 0.15,
  ends: 0.06,
  /** And a ship's shade. */
  shadeComes: 0.4,
  /**
   * How far sunlight spreads sideways in a cloud before it comes back out, metres: the light of the lit cloud round a narrow shade fills it in, so that of a
   * ship no longer than this is a faint one, as an airliner's is, and a great ship's is whole.
   */
  shadeFill: 60,
  /** How far off a bolt is asked for, metres: past it the glow of one on a cloud is a few pixels, not worth the program that draws it. */
  boltSeen: 6000,
  /** The most of the sun a shade takes, however great the ship: the lit cloud round it always lights it a little, and without that it is a hole in the deck. */
  shadeMost: 0.85,
  /**
   * How much faster at first a shade comes than the sun is hidden, at the most (`shadeOnOf`): what a fighter's comes to at the dial's start. Past it the edge of a great ship's would lie
   * well outside the ship's own outline, and be hard. And at the least: nothing is divided by it at nought, where the dial is.
   */
  shadeFast: 1.5,
  shadeSlow: 0.01,
  /** After how long at a stretch the working of a hull's outline waits for the next frame, milliseconds: the step in hand is finished first, and one of them takes 0.9 to 1.6 now and then. */
  workMs: 0.8,
  /** How far a ship's outermost point may lie from where its picture has it before that is drawn again, in the picture's texels, and how many are drawn in one frame at the most, the worst first. */
  redraw: 0.12,
  draws: 2,
  /** The least a shade must darken where it falls, of what it takes away whole, and the least it must span of the view, to be asked for. */
  darkLeast: 0.02,
  spanLeast: 0.003,
  /** The least height of the light over the level at which ships shade: lower, and the shade runs along the deck's top for kilometres. */
  sunLeast: 0.05,
} as const;

// ---------------------------------------------------------------- one light weighed

/** The light being weighed: its row with its places in world metres, then [16] how much of it the eye gets and [17] whether it was made just now. */
const E = new Float64Array(LIGHT_FLOATS + 2);
const SCORE = 16;
const NEW = 17;

/** Whether the light in `E` reaches a band of heights cloud is drawn in. */
function nearCloud(): boolean {
  const b = GLOW_BANDS.rows;
  if (b === null) return false;
  const lo = (E[1] < E[5] ? E[1] : E[5]) - E[7];
  const hi = (E[1] > E[5] ? E[1] : E[5]) + E[7];
  for (let i = 0; i < GLOW_BANDS.n; i++) if (hi > b[i * 4] && lo < b[i * 4 + 1]) return true;
  return false;
}

/**
 * The reach of the strength in `E`, into `E`: where it has fallen to nothing a cloud shows, and no farther than the slider lets any. A small ship's is as it stands. One that would go on
 * past bends over smoothly, and its strength goes down by as many times as its reach is held in: held in reach alone it would be white to its very edge there, a lit
 * ball with a rim, and held in strength by as much as that takes there would be next to nothing left of a great ship's.
 */
function reachIn(): void {
  const K = GLOW_ROW_FIXED;
  const most = GLOW_TUNE.reach * 1000;
  const knee = most * K.bends;
  const r = Math.sqrt(E[11] / K.least);
  E[7] = r;
  if (r > knee) {
    E[7] = most - (most - knee) * Math.exp((knee - r) / (most - knee));
    E[11] *= E[7] / r;
  }
}
/** How much of the light in `E` the eye gets, into `E`. */
function scoreIn(): void {
  const x = (E[0] + E[4]) / 2 - GLOW_SEE[0];
  const y = (E[1] + E[5]) / 2 - GLOW_SEE[1];
  const z = (E[2] + E[6]) / 2 - GLOW_SEE[2];
  E[SCORE] = E[11] / (x * x + y * y + z * z + E[3] * E[3] + 1);
}

/** A machine's engines as one light: the middle of those that burn, as wide as they lie apart, shining backward. Its score is nought where it lights no cloud. */
function weighEngines(show: EngineShow): void {
  E[SCORE] = 0;
  E[NEW] = 0;
  const T = ENGINE_LOOK;
  const K = GLOW_ROW_FIXED;
  const thrust = show.thrust;
  if (!show.nozzles.length || (thrust.level < 0.003 && thrust.boost < 0.003) || !(GLOW_TUNE.light > 0)) return;
  const C = FAMILY_COLOURS[show.family];
  // How bright all of it is, first, by its nozzles alone: most machines are nowhere near a cloud and are done with here. A nozzle gives a cloud what it is
  // drawn to give the eye: its light climbs with how hard it burns, and its mouth is as wide as it is.
  let hot = 0;
  let rim = 0;
  for (let i = 0; i < show.nozzles.length; i++) {
    const z = show.nozzles[i];
    burnOf(show, i);
    const w = Math.pow(BURN[0], T.climbs) * z.a * z.b;
    hot += w * (z.band ? T.bright.band : T.bright.core);
    rim += w * T.bright.edge;
  }
  hot *= K.middle * T.glow;
  rim *= K.edge * T.glow;
  const r = C.core[0] * hot + C.edge[0] * rim;
  const g = C.core[1] * hot + C.edge[1] * rim;
  const b = C.core[2] * hot + C.edge[2] * rim;
  const most = r > g ? (r > b ? r : b) : g > b ? g : b;
  if (!(most > 0)) return;
  E[8] = r / most;
  E[9] = g / most;
  E[10] = b / most;
  E[11] = most * GLOW_TUNE.light;
  reachIn();
  const at = show.group.matrixWorld.elements;
  E[0] = E[4] = at[12];
  E[1] = E[5] = at[13];
  E[2] = E[6] = at[14];
  E[3] = show.long;
  // (Its length to spare: the nozzles are not at its middle.)
  E[7] += show.long;
  const near = nearCloud();
  E[7] -= show.long;
  if (!near) return;
  const dx = at[12] - GLOW_SEE[0];
  const dy = at[13] - GLOW_SEE[1];
  const dz = at[14] - GLOW_SEE[2];
  const seen = T.reach + show.long;
  if (dx * dx + dy * dy + dz * dz > seen * seen || !shown(show.group)) return;
  // Where those that burn stand, the way they blow and how far they lie apart.
  let sum = 0;
  let x = 0;
  let y = 0;
  let z = 0;
  let sq = 0;
  let wx = 0;
  let wy = 0;
  let wz = 0;
  let carrier: THREE.Object3D | null = null;
  for (let i = 0; i < show.nozzles.length; i++) {
    const n = show.nozzles[i];
    burnOf(show, i);
    const w = Math.pow(BURN[0], T.climbs) * n.a * n.b;
    if (!(w > 0)) continue;
    carrier = nozzleAt(n.object, carrier);
    const e = NOZZLE_AT.elements;
    const px = e[12] - at[12];
    const py = e[13] - at[13];
    const pz = e[14] - at[14];
    sum += w;
    x += w * px;
    y += w * py;
    z += w * pz;
    sq += w * (px * px + py * py + pz * pz + n.a * n.b);
    wx += w * e[8];
    wy += w * e[9];
    wz += w * e[10];
  }
  if (!(sum > 0)) return;
  x /= sum;
  y /= sum;
  z /= sum;
  const apart = sq / sum - (x * x + y * y + z * z);
  E[0] = E[4] = at[12] + x;
  E[1] = E[5] = at[13] + y;
  E[2] = E[6] = at[14] + z;
  E[3] = Math.sqrt(apart > 0.04 ? apart : 0.04);
  const wl = Math.sqrt(wx * wx + wy * wy + wz * wz);
  if (wl > 1e-6) {
    E[12] = wx / wl;
    E[13] = wy / wl;
    E[14] = wz / wl;
    E[15] = K.aims;
  } else {
    E[12] = 0;
    E[13] = 0;
    E[14] = 1;
    E[15] = ALL_ROUND;
  }
  if (nearCloud()) scoreIn();
}

/** A colour as the bolts have it (a screen's, 0xrrggbb) as light with its strongest channel one: worked once a colour. */
const lights = new Map<number, Float64Array>();
const mixing = new THREE.Color();
function lightOf(color: number): Float64Array {
  let c = lights.get(color);
  if (c === undefined) {
    mixing.set(color);
    const most = Math.max(mixing.r, mixing.g, mixing.b, 1e-4);
    c = Float64Array.of(mixing.r / most, mixing.g / most, mixing.b / most);
    lights.set(color, c);
  }
  return c;
}

/**
 * A bolt as one light: a line as long as it flew in this frame, its middle where the bolt is drawn, so that each frame's begins where the one before it ended.
 * Its score is nought where it lights no cloud, and inside a ship's rooms.
 */
function weighBolt(b: GlowBolt): void {
  E[SCORE] = 0;
  if (b.frame !== null) return;
  const K = GLOW_ROW_FIXED;
  const ofShip = b.projectile !== null ? b.projectile.pack !== 'weapons' : b.sound !== undefined && b.sound !== null && b.sound.ship;
  E[11] = (ofShip ? K.shipBolt : K.handBolt) * b.size * b.size * GLOW_TUNE.light;
  if (!(E[11] > 0)) return;
  reachIn();
  // It has flown no longer than it has lived.
  const t = b.age < GLOW_SEE[3] ? b.age : GLOW_SEE[3];
  const half = (b.speed * t) / 2;
  // (One of the game's own bolts is drawn from its place on to its tip, nineteen metres for a fighter's; our own plain one lies about its place.)
  const ahead = b.fx ? b.lead / 2 : 0;
  const from = ahead - half;
  const to = ahead + half;
  E[0] = b.pos.x + b.dir.x * from;
  E[1] = b.pos.y + b.dir.y * from;
  E[2] = b.pos.z + b.dir.z * from;
  E[4] = b.pos.x + b.dir.x * to;
  E[5] = b.pos.y + b.dir.y * to;
  E[6] = b.pos.z + b.dir.z * to;
  E[3] = K.boltHalf;
  if (!nearCloud()) return;
  const x = b.pos.x - GLOW_SEE[0];
  const y = b.pos.y - GLOW_SEE[1];
  const z = b.pos.z - GLOW_SEE[2];
  if (x * x + y * y + z * z > K.boltSeen * K.boltSeen) return;
  const c = lightOf(b.color);
  E[8] = c[0];
  E[9] = c[1];
  E[10] = c[2];
  E[12] = 0;
  E[13] = 0;
  E[14] = 1;
  E[15] = ALL_ROUND;
  E[NEW] = b.age < K.young ? 1 : 0;
  scoreIn();
}

// ---------------------------------------------------------------- the eight lights

const ENGINES = 1;
const BOLT = 2;
/** Who holds each place, what kind it is, its row in world metres, how far it is in (nought to one), what this frame says of it (0 gone, 1 there and not chosen, 2 chosen) and its number. */
const who: (EngineShow | GlowBolt | null)[] = new Array(GLOW_LIGHTS).fill(null);
const kind = new Uint8Array(GLOW_LIGHTS);
const held = new Float64Array(GLOW_LIGHTS * LIGHT_FLOATS);
const inBy = new Float64Array(GLOW_LIGHTS);
const says = new Uint8Array(GLOW_LIGHTS);
const number = new Int32Array(GLOW_LIGHTS);
let numbers = 0;
/** The best of this frame, best first: who, their kind, their score and the place they hold (-1 none). */
const best: (EngineShow | GlowBolt | null)[] = new Array(GLOW_LIGHTS).fill(null);
const bestKind = new Uint8Array(GLOW_LIGHTS);
const bestScore = new Float64Array(GLOW_LIGHTS);
const bestPlace = new Int32Array(GLOW_LIGHTS);
let bestN = 0;
/** How many of them are bolts. */
let bestBolts = 0;
/** What each is called, for the console. */
const names: string[] = new Array(GLOW_LIGHTS).fill('');
const bestName: string[] = new Array(GLOW_LIGHTS).fill('');
const THEIRS = "another player's machine";

/** What `E` holds offered as `ref`'s: into its own place where it holds one, and into the best where it belongs there. */
function offer(ref: EngineShow | GlowBolt, k: number, name: string): void {
  if (!(E[SCORE] > 0)) return;
  let place = -1;
  for (let i = 0; i < GLOW_LIGHTS; i++) if (who[i] === ref) place = i;
  let score = E[SCORE];
  if (place >= 0) {
    for (let j = 0; j < LIGHT_FLOATS; j++) held[place * LIGHT_FLOATS + j] = E[j];
    says[place] = 1;
    score *= GLOW_ROW_FIXED.keep;
  }
  // Whose place in the row it takes, if it is the better: the last one's where the row is full, and for a bolt the least bolt's where they have as many as they may.
  let i = bestN;
  if (k === BOLT && bestBolts === GLOW_ROW_FIXED.bolts) {
    i--;
    while (bestKind[i] !== BOLT) i--;
  } else if (bestN === GLOW_LIGHTS) i--;
  if (i === bestN) bestN++;
  else if (score <= bestScore[i]) return;
  else if (bestKind[i] === BOLT) bestBolts--;
  if (k === BOLT) bestBolts++;
  for (; i > 0 && bestScore[i - 1] < score; i--) {
    best[i] = best[i - 1];
    bestKind[i] = bestKind[i - 1];
    bestScore[i] = bestScore[i - 1];
    bestPlace[i] = bestPlace[i - 1];
    bestName[i] = bestName[i - 1];
  }
  bestName[i] = name;
  best[i] = ref;
  bestKind[i] = k;
  bestScore[i] = score;
  bestPlace[i] = place;
}

/** Those that stand moved on by the frame, the free places given to the best without one, and the record written. */
function settleLights(): void {
  const K = GLOW_ROW_FIXED;
  const G = CLOUD_GLOW;
  const dt = GLOW_SEE[3];
  for (let i = 0; i < bestN; i++) if (bestPlace[i] >= 0) says[bestPlace[i]] = 2;
  for (let i = 0; i < GLOW_LIGHTS; i++) {
    if (who[i] === null) continue;
    const to = inBy[i] + (says[i] === 2 ? dt / K.comes : says[i] === 1 ? -dt / K.goes : -dt / K.ends);
    inBy[i] = to < 1 ? to : 1;
    if (!(to > 0)) {
      inBy[i] = 0;
      who[i] = null;
    }
  }
  let bolts = 0;
  for (let i = 0; i < GLOW_LIGHTS; i++) if (who[i] !== null && kind[i] === BOLT) bolts++;
  let free = 0;
  for (let i = 0; i < bestN; i++) {
    // (A bolt that goes out holds its place while it does: another waits for it, and never takes one the engines have to themselves.)
    if (bestPlace[i] >= 0 || (bestKind[i] === BOLT && bolts >= K.bolts)) continue;
    while (free < GLOW_LIGHTS && who[free] !== null) free++;
    if (free === GLOW_LIGHTS) break;
    const ref = best[i]!;
    if (bestKind[i] === ENGINES) weighEngines(ref as EngineShow);
    else weighBolt(ref as GlowBolt);
    for (let j = 0; j < LIGHT_FLOATS; j++) held[free * LIGHT_FLOATS + j] = E[j];
    who[free] = ref;
    names[free] = bestName[i];
    kind[free] = bestKind[i];
    if (kind[free] === BOLT) bolts++;
    number[free] = ++numbers;
    const first = dt / K.comes;
    inBy[free] = E[NEW] > 0 || first > 1 ? 1 : first;
  }
  let last = 0;
  for (let i = 0; i < GLOW_LIGHTS; i++) {
    const o = i * LIGHT_FLOATS;
    if (who[i] === null) {
      G.light[o + 11] = 0;
      G.owner[i] = 0;
      G.marks[i] = 0;
      continue;
    }
    for (let j = 0; j < LIGHT_FLOATS; j++) G.light[o + j] = held[o + j];
    for (let j = 0; j < 3; j++) {
      G.light[o + j] -= GLOW_SEE[j];
      G.light[o + 4 + j] -= GLOW_SEE[j];
    }
    const e = inBy[i];
    G.light[o + 11] *= e * e * (3 - 2 * e);
    G.owner[i] = number[i];
    G.marks[i] = kind[i] === BOLT ? MARK_FAST | MARK_AIR : MARK_AIR;
    last = i + 1;
  }
  G.lights = last;
}

// ---------------------------------------------------------------- the ships that shade

/** Who holds each place, which is also the number of its pictures; how far its shade is in; what this frame says of it (as a light's); its hull; whether its pictures are its own yet; and how far they are off. */
const shades: (THREE.Object3D | null)[] = new Array(GLOW_SHIPS).fill(null);
const shadeIn = new Float64Array(GLOW_SHIPS);
const shadeSays = new Uint8Array(GLOW_SHIPS);
const shadeHull: (Hull | null)[] = new Array(GLOW_SHIPS).fill(null);
const shadeDrawn = new Uint8Array(GLOW_SHIPS);
const shadeOff = new Float64Array(GLOW_SHIPS);
/** How many pictures were drawn since the page began. */
const drawnSoFar = new Uint32Array(1);
const topShade: (THREE.Object3D | null)[] = new Array(GLOW_SHIPS).fill(null);
const topScore = new Float64Array(GLOW_SHIPS);
const topPlace = new Int32Array(GLOW_SHIPS);
let topN = 0;
const shadeNames: string[] = new Array(GLOW_SHIPS).fill('');
const topName: string[] = new Array(GLOW_SHIPS).fill('');

/**
 * A hull as it shades: its outline (null while it is being worked, and for one with no plating), how much of a shade the lit cloud round it leaves of one as wide
 * as it is, and the longest the work took at a stretch, milliseconds.
 */
interface Hull {
  shape: ShipOutline | null;
  whole: number;
  ms: number;
}
/** Every hull's, by what it hangs under. */
const hulls = new WeakMap<THREE.Object3D, Hull>();
function hullOf(group: THREE.Object3D): Hull {
  return hulls.get(group) ?? workSoon(group);
}
/** The hulls waiting to be worked, one after another, so that however many come over a cloud at once a frame waits for one stretch of the work at the most. */
const waiting: { group: THREE.Object3D; hull: Hull }[] = [];
let inWork: Generator<void, ShipOutline | null> | null = null;
function workSoon(group: THREE.Object3D): Hull {
  const hull: Hull = { shape: null, whole: 0.5, ms: 0.5 };
  hulls.set(group, hull);
  if (waiting.push({ group, hull }) === 1) setTimeout(workOn, 0);
  return hull;
}
function workOn(): void {
  const { group, hull } = waiting[0];
  const t0 = performance.now();
  let done = false;
  try {
    if (inWork === null) {
      // What the machine's own model is: the thing that hangs under the group first, or the group itself where that is the model.
      inWork = shipOutlineWork(group, group.userData.shapeFile !== undefined || !group.children.length ? group : group.children[0]);
    } else {
      while (!done && performance.now() - t0 < GLOW_ROW_FIXED.workMs) {
        const w = inWork.next();
        if (!w.done) continue;
        if (w.value !== null) hull.whole = w.value.long / (w.value.long + 2 * GLOW_ROW_FIXED.shadeFill);
        hull.shape = w.value;
        done = true;
      }
    }
  } catch (err) {
    done = true;
    console.warn('a ship lays no shade on the clouds: its hull could not be read', err);
  }
  hull.ms = Math.max(hull.ms, performance.now() - t0);
  if (done) {
    inWork = null;
    waiting.shift();
  }
  if (waiting.length) setTimeout(workOn, 0);
}
/** A ship weighed for its shade and offered: how much it darkens where it falls on a band under it, times how large it is seen there. */
function offerShade(group: THREE.Object3D, name: string): void {
  const K = GLOW_ROW_FIXED;
  const b = GLOW_BANDS.rows;
  const ly = GLOW_SEE[5];
  if (b === null || !(ly > K.sunLeast) || !(GLOW_TUNE.shade > 0)) return;
  const at = group.matrixWorld.elements;
  const y = at[13];
  let t = Infinity;
  for (let i = 0; i < GLOW_BANDS.n; i++) {
    if (b[i * 4] > y - 1) continue;
    // (By `Math.max`: a choice between a fraction and a plain nought is a number made.)
    const far = Math.max(0, (y - b[i * 4 + 1]) / ly);
    if (far < t) t = far;
  }
  if (t === Infinity || !shown(group)) return;
  const hull = hullOf(group);
  if (hull.shape === null) return;
  const long = hull.shape.long;
  if (long < GLOW_TUNE.shadeLeast) return;
  const half = long / 2;
  const edge = t * GLOW_SEE[7] * GLOW_TUNE.shadeSoft;
  // (A ship is a third as wide as it is long, or so, and its shade thins by both ways its edge spreads.)
  const dark = hull.whole * (half / Math.sqrt(half * half + edge * edge)) * (half / Math.sqrt(half * half + 9 * edge * edge));
  if (dark * GLOW_TUNE.shade < K.darkLeast) return;
  const dx = at[12] - GLOW_SEE[4] * t - GLOW_SEE[0];
  const dy = y - ly * t - GLOW_SEE[1];
  const dz = at[14] - GLOW_SEE[6] * t - GLOW_SEE[2];
  const span = long / Math.sqrt(dx * dx + dy * dy + dz * dz + long * long);
  if (span < K.spanLeast) return;
  let place = -1;
  for (let i = 0; i < GLOW_SHIPS; i++) if (shades[i] === group) place = i;
  let score = dark * span * span;
  if (place >= 0) {
    shadeSays[place] = 1;
    score *= K.keep;
  }
  if (topN === GLOW_SHIPS && score <= topScore[GLOW_SHIPS - 1]) return;
  let i = topN < GLOW_SHIPS ? topN++ : GLOW_SHIPS - 1;
  for (; i > 0 && topScore[i - 1] < score; i--) {
    topShade[i] = topShade[i - 1];
    topScore[i] = topScore[i - 1];
    topPlace[i] = topPlace[i - 1];
    topName[i] = topName[i - 1];
  }
  topName[i] = name;
  topShade[i] = group;
  topScore[i] = score;
  topPlace[i] = place;
}

/** The ship in a place laid down by its pictures as it stands now, its numbers into the record's row; those are drawn first where `draw` says so. */
function layShade(i: number, draw: boolean): void {
  const G = CLOUD_GLOW;
  const s = shadeHull[i]!.shape!;
  if (draw) {
    drawOutline(s, G.outlines, i * OUTLINE.across * OUTLINE.up);
    G.redrawn[i] = 1;
    shadeDrawn[i] = 1;
    drawnSoFar[0]++;
  }
  layOutline(s);
  shadeOff[i] = LAID[9];
  const o = i * SHAPE_FLOATS;
  for (let j = 0; j < 9; j++) G.shape[o + j] = LAID[j];
  G.shape[o] -= GLOW_SEE[0];
  G.shape[o + 1] -= GLOW_SEE[1];
  G.shape[o + 2] -= GLOW_SEE[2];
  G.shape[o + 9] = s.texel;
}

function settleShades(): void {
  const K = GLOW_ROW_FIXED;
  const G = CLOUD_GLOW;
  const dt = GLOW_SEE[3];
  for (let i = 0; i < topN; i++) if (topPlace[i] >= 0) shadeSays[topPlace[i]] = 2;
  for (let i = 0; i < GLOW_SHIPS; i++) {
    if (shades[i] === null) continue;
    const to = shadeIn[i] + (shadeSays[i] === 2 ? dt / K.shadeComes : shadeSays[i] === 1 ? -dt / K.shadeComes : -dt / K.ends);
    shadeIn[i] = to < 1 ? to : 1;
    if (!(to > 0)) {
      shadeIn[i] = 0;
      shades[i] = null;
      shadeHull[i] = null;
    }
  }
  for (let i = 0, free = 0; i < topN; i++) {
    if (topPlace[i] >= 0) continue;
    while (free < GLOW_SHIPS && shades[free] !== null) free++;
    if (free === GLOW_SHIPS) break;
    shades[free] = topShade[i];
    shadeNames[free] = topName[i];
    shadeHull[free] = hullOf(topShade[i]!);
    shadeDrawn[free] = 0;
    shadeIn[free] = 0;
  }
  let last = 0;
  for (let k = 0; k < 3; k++) TOWARD[k] = GLOW_SEE[4 + k];
  for (let i = 0; i < GLOW_SHIPS; i++) {
    const hull = shadeHull[i];
    if (hull === null || hull.shape === null) {
      G.shape[i * SHAPE_FLOATS + 10] = 0;
      continue;
    }
    last = i + 1;
    if (shadeDrawn[i] > 0) layShade(i, false);
    // (One that has no picture of its own yet is farther off than any.)
    else shadeOff[i] = 1e9;
  }
  for (let n = 0; n < K.draws; n++) {
    let worst = -1;
    for (let i = 0; i < last; i++) if (shadeHull[i] !== null && shadeHull[i]!.shape !== null && shadeOff[i] > (worst < 0 ? K.redraw : shadeOff[worst])) worst = i;
    if (worst < 0) break;
    layShade(worst, true);
  }
  for (let i = 0; i < last; i++) {
    const hull = shadeHull[i];
    if (hull === null || hull.shape === null) continue;
    const o = i * SHAPE_FLOATS;
    // How dark it is where the whole of the sun is hidden is the dial's and the ship's own; how it comes to that is held in for a great ship.
    const all = -GLOW_TUNE.shade * Math.log(1 - hull.whole);
    const fast = Math.max(K.shadeSlow, Math.min(all, K.shadeFast));
    const e = shadeDrawn[i] > 0 ? shadeIn[i] : 0;
    G.shape[o + 10] = (e * e * (3 - 2 * e) * K.shadeMost * (1 - Math.exp(-all))) / (1 - Math.exp(-fast));
    G.shape[o + 11] = fast;
  }
  G.shapes = last;
}

// ---------------------------------------------------------------- the frame

/** The frame's lights and shades into `CLOUD_GLOW`, from our vehicles, the other players' engines and the bolts in flight. `GLOW_SEE` and `GLOW_BANDS` say where from. */
export function glowRows(vehicles: readonly GlowRide[], peers: readonly EngineShow[], bolts: readonly GlowBolt[]): void {
  bestN = 0;
  bestBolts = 0;
  topN = 0;
  says.fill(0);
  shadeSays.fill(0);
  if (GLOW_BANDS.n > 0) {
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v.engineShow !== null) {
        weighEngines(v.engineShow);
        offer(v.engineShow, ENGINES, v.spec.id);
      }
      if (!v.spec.animal) offerShade(v.group, v.spec.id);
    }
    for (let i = 0; i < peers.length; i++) {
      weighEngines(peers[i]);
      offer(peers[i], ENGINES, THEIRS);
      offerShade(peers[i].group, THEIRS);
    }
    for (let i = 0; i < bolts.length; i++) {
      weighBolt(bolts[i]);
      offer(bolts[i], BOLT, 'a bolt');
    }
  }
  settleLights();
  settleShades();
  CLOUD_GLOW.eye[0] = GLOW_SEE[0];
  CLOUD_GLOW.eye[1] = GLOW_SEE[1];
  CLOUD_GLOW.eye[2] = GLOW_SEE[2];
  // Nothing of the frame is held on to: what has gone from the world is let go.
  for (let i = 0; i < GLOW_LIGHTS; i++) best[i] = null;
  for (let i = 0; i < GLOW_SHIPS; i++) topShade[i] = null;
}

/** Nothing lights or shades the clouds: another world, or the clouds not drawn. */
export function glowRowsNone(): void {
  who.fill(null);
  inBy.fill(0);
  shades.fill(null);
  shadeHull.fill(null);
  shadeIn.fill(0);
  shadeDrawn.fill(0);
  CLOUD_GLOW.lights = 0;
  CLOUD_GLOW.shapes = 0;
}

/** What stands in the record now, in words and numbers, for the console: each light and each shade, from what and how far off, or why there is none. */
export function glowReport(): Record<string, unknown> {
  const G = CLOUD_GLOW;
  const r = (x: number, d = 0): number => Number(x.toFixed(d));
  const far = (a: Float64Array, o: number): number => Math.hypot(a[o], a[o + 1], a[o + 2]);
  const lit: Record<string, unknown>[] = [];
  for (let i = 0; i < G.lights; i++) {
    const o = i * LIGHT_FLOATS;
    if (!(G.light[o + 11] > 0)) continue;
    lit.push({ of: kind[i] === BOLT ? names[i] : `the engines of ${names[i]}`, metresOff: r(far(G.light, o)), strength: r(G.light[o + 11], 1), reach: r(G.light[o + 7]), colour: [0, 1, 2].map((k) => r(G.light[o + 8 + k], 2)), in: r(inBy[i], 2) });
  }
  const shade: Record<string, unknown>[] = [];
  for (let i = 0; i < GLOW_SHIPS; i++) {
    const h = shadeHull[i];
    const s = h?.shape;
    if (!h || !s) continue;
    shade.push({ of: shadeNames[i], long: r(s.long, 1), points: s.points.length / 3, texel: r(s.texel, 2), offTexels: r(shadeOff[i], 3), longestStepMs: r(h.ms, 1), in: r(shadeIn[i], 2) });
  }
  const bands: string[] = [];
  for (let i = 0; i < GLOW_BANDS.n; i++) bands.push(`${r(GLOW_BANDS.rows![i * 4])} to ${r(GLOW_BANDS.rows![i * 4 + 1])} m`);
  const why = G.wanted ? 'the clouds are drawn with these in them' : !GLOW_BANDS.n ? 'no cloud is drawn at any height' : 'nothing that shines or flies is near enough to a cloud, and nothing flashes: the clouds are drawn as they always were';
  return { drawn: G.wanted, why, lights: lit, shades: shade, outlinesDrawn: drawnSoFar[0], flashes: G.flashes, cloudAt: bands };
}
