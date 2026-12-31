// The lamps' shadow sheet: one depth picture cut into square windows, six for a lamp that shines all round and one for a spot, and what says
// which lamp holds which.
//
// The rooms' lights are asked for by row (`ask`), and a program that lights with them reads by row (`row`, `eye`, `spot`): which window is the
// lamp's first, how much of its shadow counts, the two numbers its depth was written with, and the place it was drawn from. So a lamp that
// gains its windows, loses them or moves to another row changes numbers and nothing else. A row is any lamp at all: the pool's plain lights
// have the first eight, its spots the next four, and the last four are free.
//
// How many windows there are is part of the key of every program that draws the sheet, so `setLamps` is called behind a loading screen alone.
// Where more lamps ask than there are places, the brightest for its distance from the eye has one, and two near each other do not swap back
// and forth (`HOLD`). A lamp that has to give its place up fades its shadow out first and one that takes it fades it in; one whose light
// itself came on in this very frame has its shadow whole with it.
//
// How the windows lie, turned as they are drawn and as they are read:
//  - window `i` stands at column `i % ACROSS` and line `floor(i / ACROSS)`, counted from the top left;
//  - it sees a little more than its share (`EDGE` texels all round), so whoever reads a few texels off a spot finds the right thing in the
//    same window and no seam where two of them meet;
//  - the depth in it is `a + b / z`, near at one and far at nought, with `z` the metres along the way the window looks.
//
// A frame makes nothing: numbers stand in typed arrays and none is handed to a call. Rule for this file (node runs it with type stripping):
// every value import with its `.ts` extension, no enum, no namespace, no constructor parameter properties.
import * as THREE from 'three';

/** Rows a program reads: the pool's eight plain lights, its four spots, and four for lamps out of doors. */
export const LAMP_ROWS = 16;
export const SPOT_ROW = 8;
export const SPOT_ROWS = 4;
/** Windows of a lamp that shines all round, and windows beside one another in the sheet. */
export const FACES = 6;
export const ACROSS = 8;
/** Texels all round a window that show what the window beside it shows. */
export const EDGE = 8;
/** Seconds a shadow takes to come or go where its lamp stays lit, and how much brighter a lamp must be to take another's place. */
const FADE_S = 1 / 3;
const HOLD = 1.5;
/** The widest a spot's window opens, half of it, radians. */
const SPOT_MOST = 1.35;
/** Numbers kept of what a row asked. */
const ASK = 5;

/** The way each window of a lamp all round looks, its right in the sheet and its up, nine numbers a window. */
export const FACE_WAYS: readonly number[] = [
  1, 0, 0, 0, 0, 1, 0, 1, 0, //
  -1, 0, 0, 0, 0, -1, 0, 1, 0, //
  0, 1, 0, -1, 0, 0, 0, 0, -1, //
  0, -1, 0, -1, 0, 0, 0, 0, 1, //
  0, 0, 1, -1, 0, 0, 0, 1, 0, //
  0, 0, -1, 1, 0, 0, 0, 1, 0, //
];

export type SheetLight = THREE.PointLight | THREE.SpotLight;

/** Numbers kept of a place: where its windows are seen from, its reach, where they begin, and a spot's way and half its opening. */
export const PLACE = { x: 0, y: 1, z: 2, far: 3, near: 4, dx: 5, dy: 6, dz: 7, half: 8, size: 9 } as const;

/** The sheet as a program reads it: how it is laid, and the rows as this frame's windows were drawn. */
export type LampSheetRead = Readonly<Pick<LampSheet, 'windows' | 'lines' | 'side' | 'edge' | 'texture' | 'row' | 'eye' | 'spot' | 'open'>>;
/** What the pool tells the sheet as it lights a room, and reads back. */
export type LampSheetAsk = Pick<LampSheet, 'setLamps' | 'ask' | 'askNone'> & Readonly<Pick<LampSheet, 'windows' | 'row'>>;

/** How many windows `lamps` lamps take with the spots', made up to whole lines. */
export function windowsFor(lamps: number): number {
  return lamps > 0 ? Math.ceil((lamps * FACES + SPOT_ROWS) / ACROSS) * ACROSS : 0;
}

export class LampSheet {
  /** Lamps all round that may hold windows at once, and all the windows there are: both nought where no lamp may cast. */
  lamps = 0;
  /** The most of them there may ever be: none where nothing can draw a sheet. */
  most = SPOT_ROW;
  windows = 0;
  lines = 0;
  side = 512;
  readonly edge = EDGE;
  /** Moves whenever `texture` is made again: another number of windows, or another size. */
  version = 0;
  texture: THREE.DepthTexture | null = null;
  /** How a picture made again in play reaches whatever reads the old one, which `make` lets go of (`lampShade.ts`); null where nothing draws. */
  swap: ((old: THREE.DepthTexture, make: () => THREE.DepthTexture) => void) | null = null;
  /** Four numbers a row: the first window (-1: none), the shadow's share, and `a` and `b` of its depth. */
  readonly row = new Float32Array(LAMP_ROWS * 4);
  /** Four numbers a row: the place its windows were drawn from, and how far they see. */
  readonly eye = new Float32Array(LAMP_ROWS * 4);
  /** A spot's matrix, a row from `SPOT_ROW` on: from the world to the sheet (across, down, depth, and what they are divided by). */
  readonly spot = new Float32Array(SPOT_ROWS * 16);
  /** How far a spot's window opens to each side of its middle at a metre, a number a spot. */
  readonly open = new Float32Array(SPOT_ROWS);

  /** Places: one for each lamp all round, then one for each spot. Whose it is ('' free), the row that asks for it, and its light. */
  places = 0;
  readonly placeKey: string[] = [];
  readonly placeLight: (SheetLight | null)[] = [];
  placeRow = new Int8Array(0);
  /** The first window of a place, and how many it has. */
  placeFirst = new Int16Array(0);
  placeWindows = new Int16Array(0);
  /** `PLACE.size` numbers a place, as the light has them this frame, and as its windows were last drawn. */
  at = new Float64Array(0);
  drawnAt = new Float64Array(0);
  /** 1 once anything of a place was drawn for the lamp that holds it. */
  placeDrawn = new Uint8Array(0);
  private share = new Float64Array(0);
  private going = new Uint8Array(0);
  /** The place whose windows a row reads, -1 for none: a lamp that lights by two rows is drawn once. */
  private readonly rowPlace = new Int8Array(LAMP_ROWS).fill(-1);

  private readonly askKey: string[] = new Array<string>(LAMP_ROWS).fill('');
  private readonly askLight: (SheetLight | null)[] = new Array<SheetLight | null>(LAMP_ROWS).fill(null);
  /** Near, the three metres the shadow's place stands off the light, and the strength of the light as it was asked for; and 1 where it burned already. */
  private readonly askAt = new Float64Array(LAMP_ROWS * ASK);
  private readonly askLate = new Uint8Array(LAMP_ROWS);
  private readonly lastKey: string[] = new Array<string>(LAMP_ROWS).fill('');
  private readonly power = new Float64Array(LAMP_ROWS);
  private readonly score = new Float64Array(LAMP_ROWS);

  constructor() {
    for (let r = 0; r < LAMP_ROWS; r++) this.row[r * 4] = -1;
  }

  /** How many lamps all round may cast: behind a loading screen alone. */
  setLamps(lamps: number): boolean {
    const n = Math.min(this.most, Math.max(0, Math.floor(lamps)));
    if (n === this.lamps) return false;
    this.lamps = n;
    this.windows = windowsFor(n);
    this.lines = this.windows / ACROSS;
    this.places = n > 0 ? n + SPOT_ROWS : 0;
    this.placeKey.length = 0;
    this.placeLight.length = 0;
    for (let p = 0; p < this.places; p++) {
      this.placeKey.push('');
      this.placeLight.push(null);
    }
    this.placeRow = new Int8Array(this.places).fill(-1);
    this.placeFirst = new Int16Array(this.places);
    this.placeWindows = new Int16Array(this.places);
    for (let p = 0; p < this.places; p++) {
      this.placeFirst[p] = p < n ? p * FACES : n * FACES + (p - n);
      this.placeWindows[p] = p < n ? FACES : 1;
    }
    this.at = new Float64Array(this.places * PLACE.size);
    this.drawnAt = new Float64Array(this.places * PLACE.size);
    this.placeDrawn = new Uint8Array(this.places);
    this.share = new Float64Array(this.places);
    this.going = new Uint8Array(this.places);
    this.rowPlace.fill(-1);
    this.remake();
    this.write();
    return true;
  }

  /** How many texels a side a window has (`LAMP_TUNE.sharp`, held to its sizes where it is set). */
  setSide(side: number): boolean {
    if (side === this.side) return false;
    this.side = side;
    this.remake();
    return true;
  }

  private remake(): void {
    const old = this.texture;
    this.version++;
    this.placeDrawn.fill(0);
    if (this.windows === 0) {
      old?.dispose();
      this.texture = null;
    } else if (old !== null && this.swap !== null) this.swap(old, () => this.lay());
    else this.lay();
  }

  /** The picture made at the size the sheet has now, the one before it let go. */
  private lay(): THREE.DepthTexture {
    this.texture?.dispose();
    const t = new THREE.DepthTexture(ACROSS * this.side, this.lines * this.side, THREE.FloatType);
    t.name = 'lamp sheet';
    t.compareFunction = THREE.GreaterEqualCompare;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    this.texture = t;
    return t;
  }

  /** Bytes the sheet takes on the card. */
  get bytes(): number {
    return this.windows * this.side * this.side * 4;
  }

  /** How far a window opens to each side of its middle at a metre: a little past the forty-five degrees of a sixth of all round. */
  get wide(): number {
    return this.side / (this.side - 2 * EDGE);
  }

  /** Nobody asks any more: what comes before the rows of a new plan. Who held windows keeps them if it is asked for again before the frame. */
  askNone(): void {
    this.askKey.fill('');
    this.askLight.fill(null);
  }

  /**
   * Row `row` is lit by `light`, the lamp known by `key`. `near` is how far from the lamp its shadow begins (what holds it lies nearer), and
   * `sx`, `sy`, `sz` how far off the light, in the world's axes, the place stands that its shadow is seen from. `late` where the light has
   * burned without its shadow until now: it fades in, however new the lamp is here. Called as a plan is put on the lights, never a frame.
   */
  ask(row: number, key: string, light: SheetLight, near = 0.1, sx = 0, sy = 0, sz = 0, late = false): void {
    this.askKey[row] = key;
    this.askLight[row] = light;
    const a = this.askAt;
    const o = row * ASK;
    this.askLate[row] = late ? 1 : 0;
    a[o] = near;
    a[o + 1] = sx;
    a[o + 2] = sy;
    a[o + 3] = sz;
    const c = light.color;
    a[o + 4] = light.intensity * (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
  }

  /** The seconds gone since places were given out last, which the world adds to a frame, and the eye. */
  readonly step = new Float64Array(4);

  /** A frame's places given out, by `step`. Who is not asked for any more leaves at once; what a lamp holds goes with it whatever row it is asked for by. */
  place(): void {
    const { places, placeKey, placeRow, askKey, askLight, lastKey, share, going, score, power, lamps } = this;
    if (places === 0) return;
    for (let p = 0; p < places; p++) {
      if (placeKey[p] === '') continue;
      const r = askKey.indexOf(placeKey[p]);
      if (r < 0) this.free(p);
      else {
        placeRow[p] = r;
        this.placeLight[p] = askLight[r];
      }
    }
    this.rank();
    // Those without a place, the brightest first: a free one of their kind, or else the faintest holder's, once it has faded out.
    let gone = 0;
    for (let p = 0; p < lamps; p++) if (going[p] === 1) gone++;
    for (;;) {
      const r = this.next(false);
      if (r < 0) break;
      const p = this.freePlace(false);
      if (p < 0) break;
      this.give(p, r);
    }
    for (;;) {
      const r = this.next(true);
      if (r < 0) break;
      const p = this.freePlace(true);
      if (p < 0) break;
      this.give(p, r);
    }
    let waiting = 0;
    for (let r = 0; r < LAMP_ROWS; r++) if (score[r] >= 0 && !isSpot(r)) waiting++;
    if (waiting > gone) {
      const best = this.next(false);
      // (Kept as whose it is: a fraction carried round a loop from no number at all is a number made.)
      let least = -1;
      for (let p = 0; p < lamps; p++) if (going[p] === 0 && (least < 0 || power[placeRow[p]] < power[placeRow[least]])) least = p;
      if (least >= 0 && score[best] > power[placeRow[least]] * HOLD) going[least] = 1;
    } else if (waiting === 0 && gone > 0) going.fill(0);
    const d = Math.min(0.1, Math.max(0, this.step[0])) / FADE_S;
    for (let p = 0; p < places; p++) {
      if (placeKey[p] === '') continue;
      if (going[p] === 1) {
        share[p] = Math.max(0, share[p] - d);
        if (share[p] === 0) this.free(p);
      } else if (this.placeDrawn[p] === 1 && share[p] < 1) share[p] = Math.min(1, share[p] + d);
    }
    for (let r = 0; r < LAMP_ROWS; r++) {
      lastKey[r] = askKey[r];
      this.rowPlace[r] = askKey[r] === '' ? -1 : placeKey.indexOf(askKey[r]);
    }
    for (let p = 0; p < places; p++) if (placeKey[p] !== '') this.read(p);
  }

  /** Whether the lamp of a place burns, in any of the rows it lights by. */
  burns(p: number): boolean {
    for (let r = 0; r < LAMP_ROWS; r++) if (this.rowPlace[r] === p && this.askLight[r]!.intensity > 0) return true;
    return false;
  }

  /** How bright each row's lamp is for its distance from the eye; and the same as its score where it has no place yet, -1 else. */
  private rank(): void {
    const { askKey, askLight, askAt, placeKey, power, score, step: e } = this;
    for (let r = 0; r < LAMP_ROWS; r++) {
      power[r] = 0;
      score[r] = -1;
      if (askKey[r] === '') continue;
      const m = askLight[r]!.matrixWorld.elements;
      const x = m[12] - e[1];
      const y = m[13] - e[2];
      const z = m[14] - e[3];
      power[r] = askAt[r * ASK + 4] / (1 + x * x + y * y + z * z);
      if (placeKey.indexOf(askKey[r]) < 0) score[r] = power[r];
    }
  }

  /** The brightest row still waiting, among the spots or the others; -1 for none. */
  private next(spots: boolean): number {
    let best = -1;
    for (let r = 0; r < LAMP_ROWS; r++) if (this.score[r] >= 0 && isSpot(r) === spots && (best < 0 || this.score[r] > this.score[best])) best = r;
    return best;
  }

  private freePlace(spots: boolean): number {
    for (let p = spots ? this.lamps : 0; p < (spots ? this.places : this.lamps); p++) if (this.placeKey[p] === '') return p;
    return -1;
  }

  private give(p: number, r: number): void {
    this.placeKey[p] = this.askKey[r];
    this.placeLight[p] = this.askLight[r];
    this.placeRow[p] = r;
    this.placeDrawn[p] = 0;
    this.going[p] = 0;
    // Its light came on in this very frame: its shadow comes with it.
    this.share[p] = this.askLate[r] === 0 && this.lastKey.indexOf(this.askKey[r]) < 0 ? 1 : 0;
    for (let o = 0; o < LAMP_ROWS; o++) if (this.askKey[o] === this.askKey[r]) this.score[o] = -1;
  }

  private free(p: number): void {
    this.placeKey[p] = '';
    this.placeLight[p] = null;
    this.placeRow[p] = -1;
    this.placeDrawn[p] = 0;
    this.going[p] = 0;
    this.share[p] = 0;
  }

  /** Where a place's light stands now, how far it shines, and a spot's way. */
  private read(p: number): void {
    const light = this.placeLight[p]!;
    const a = this.askAt;
    const q = this.placeRow[p] * ASK;
    const o = p * PLACE.size;
    const { at } = this;
    const m = light.matrixWorld.elements;
    const sx = a[q + 1];
    const sy = a[q + 2];
    const sz = a[q + 3];
    at[o + PLACE.x] = m[12] + sx;
    at[o + PLACE.y] = m[13] + sy;
    at[o + PLACE.z] = m[14] + sz;
    at[o + PLACE.near] = Math.max(0.02, a[q]);
    // (As far as the light itself shines, from where its shadow is seen.)
    at[o + PLACE.far] = Math.max(at[o + PLACE.near] + 0.1, (light.distance > 0 ? light.distance : 50) + Math.sqrt(sx * sx + sy * sy + sz * sz));
    const spot = light as THREE.SpotLight;
    if (spot.isSpotLight === true) {
      const t = spot.target.matrixWorld.elements;
      const x = t[12] - m[12];
      const y = t[13] - m[13];
      const z = t[14] - m[14];
      const l = Math.sqrt(x * x + y * y + z * z);
      at[o + PLACE.dx] = l > 0 ? x / l : 0;
      at[o + PLACE.dy] = l > 0 ? y / l : -1;
      at[o + PLACE.dz] = l > 0 ? z / l : 0;
      at[o + PLACE.half] = Math.min(SPOT_MOST, spot.angle);
    } else {
      at[o + PLACE.dx] = 0;
      at[o + PLACE.dy] = 0;
      at[o + PLACE.dz] = 0;
      at[o + PLACE.half] = 0;
    }
  }

  /** Whether a place's lamp stands, shines and looks as it did when its windows were drawn. */
  same(p: number): boolean {
    if (this.placeDrawn[p] === 0) return false;
    const o = p * PLACE.size;
    for (let k = 0; k < PLACE.size; k++) if (this.at[o + k] !== this.drawnAt[o + k]) return false;
    return true;
  }

  /** The three ways of window `w` of place `p` written into `out`: the way it looks, its right, its up; and how far it opens at a metre, last. */
  ways(p: number, w: number, out: Float64Array): void {
    const o = p * PLACE.size;
    const { at } = this;
    if (p < this.lamps) {
      const k = (w - this.placeFirst[p]) * 9;
      for (let i = 0; i < 9; i++) out[i] = FACE_WAYS[k + i];
      out[9] = this.wide;
      return;
    }
    const fx = at[o + PLACE.dx];
    const fy = at[o + PLACE.dy];
    const fz = at[o + PLACE.dz];
    // Its up is the world's, and the world's north where it looks straight up or down.
    const flat = Math.abs(fy) < 0.99;
    let rx = flat ? -fz : -fy;
    let ry = flat ? 0 : fx;
    let rz = flat ? fx : 0;
    const l = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    rx /= l;
    ry /= l;
    rz /= l;
    out[0] = fx;
    out[1] = fy;
    out[2] = fz;
    out[3] = rx;
    out[4] = ry;
    out[5] = rz;
    out[6] = ry * fz - rz * fy;
    out[7] = rz * fx - rx * fz;
    out[8] = rx * fy - ry * fx;
    out[9] = Math.tan(at[o + PLACE.half]) * this.wide;
  }

  /** The windows of place `p` have been drawn as its lamp stands now. */
  drawn(p: number): void {
    const o = p * PLACE.size;
    for (let k = 0; k < PLACE.size; k++) this.drawnAt[o + k] = this.at[o + k];
    this.placeDrawn[p] = 1;
  }

  private readonly way = new Float64Array(10);

  /** What the programs read, written once the frame's windows are drawn. */
  write(): void {
    const { row, eye, spot, drawnAt: d, way } = this;
    for (let r = 0; r < LAMP_ROWS; r++) {
      row[r * 4] = -1;
      row[r * 4 + 1] = 0;
      const p = this.rowPlace[r];
      if (p < 0 || this.placeDrawn[p] === 0) continue;
      const o = p * PLACE.size;
      const near = d[o + PLACE.near];
      const far = d[o + PLACE.far];
      const a = -near / (far - near);
      const b = (near * far) / (far - near);
      const first = this.placeFirst[p];
      row[r * 4] = first;
      row[r * 4 + 1] = this.share[p];
      row[r * 4 + 2] = a;
      row[r * 4 + 3] = b;
      eye[r * 4] = d[o];
      eye[r * 4 + 1] = d[o + 1];
      eye[r * 4 + 2] = d[o + 2];
      eye[r * 4 + 3] = far;
      if (p < this.lamps) continue;
      this.ways(p, first, way);
      this.open[r - SPOT_ROW] = way[9];
      const k = 1 / way[9];
      const col = first % ACROSS;
      const line = Math.floor(first / ACROSS);
      const m = (r - SPOT_ROW) * 16;
      for (let i = 0; i < 3; i++) {
        const f = way[i];
        spot[m + i * 4] = ((col + 0.5) * f + 0.5 * k * way[3 + i]) / ACROSS;
        spot[m + i * 4 + 1] = ((line + 0.5) * f - 0.5 * k * way[6 + i]) / this.lines;
        spot[m + i * 4 + 2] = a * f;
        spot[m + i * 4 + 3] = f;
      }
      for (let i = 0; i < 4; i++) spot[m + 12 + i] = (i === 2 ? b : 0) - (spot[m + i] * d[o] + spot[m + 4 + i] * d[o + 1] + spot[m + 8 + i] * d[o + 2]);
    }
  }

  /** For the console: the sheet, who holds windows and how much of each shadow counts. */
  report(): { lamps: number; windows: number; side: number; megabytes: number; held: { key: string; row: number; first: number; share: number }[] } {
    const held: { key: string; row: number; first: number; share: number }[] = [];
    for (let p = 0; p < this.places; p++) if (this.placeKey[p] !== '') held.push({ key: this.placeKey[p], row: this.placeRow[p], first: this.placeFirst[p], share: +this.share[p].toFixed(3) });
    return { lamps: this.lamps, windows: this.windows, side: this.side, megabytes: +(this.bytes / (1 << 20)).toFixed(1), held };
  }
}

function isSpot(row: number): boolean {
  return row >= SPOT_ROW && row < SPOT_ROW + SPOT_ROWS;
}
