// Words on the overlay, as pictures.
//
// The overlay draws no text (`hudCanvas.ts`), because shaping a string costs the same whether it changed or not. Here each
// word is a small canvas of its own, drawn when what it says changes and laid down as a picture on every other frame, so a
// frame that says the same things shapes nothing and makes nothing. A title may arrive in Aurebesh and turn into letters you
// read, which draws it again for each letter over its first third of a second and then never again.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`, no parameter properties.
import { COL, COLOURS, colourOf } from '../../core/palette.ts';
import { FACES, isRune, type HoloFace } from './holoFonts.ts';

/** What a word is laid on: the part of `HudCanvas` this needs. */
export interface WordCanvas {
  at(x: number, y: number, reach: number): this;
  tall(height: number, turn: number): this;
  faint(alpha: number): this;
  image(pic: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): void;
}

/** How many of a new title's letters turn in a second, and how many stand ahead of them in Aurebesh. By eye. */
const TURN_RATE = 40;
const TURN_AHEAD = 7;
/** The dark round the letters, in units, and its alpha. */
const EDGE = 2.1;
const EDGE_ALPHA = 0.6;

/** One thing the display can say: its size and face are its own for good, what it says is not. */
export class Word {
  readonly size: number;
  readonly face: HoloFace;
  readonly script: HoloFace | null;
  text = '';
  colour = 0;
  /** What a number was last written from, so a number that has not moved builds no string. */
  num = Number.NaN;
  /** Its width as laid down, in CSS pixels, and where its letters begin and stand in its picture. (Begun as fractions, as they will be.) */
  width = 0.5;
  pad = 0.5;
  rise = 0.5;
  el: HTMLCanvasElement | null = null;
  ctx: CanvasRenderingContext2D | null = null;
  /** The part of the canvas in use, in its own pixels. */
  pw = 0;
  ph = 0;
  stamp = -1;
  born = 0.5;
  /** How many of its letters have turned; all of them once it has arrived. */
  turned = 0;

  /** `size` is in the display's units. With `script` its letters arrive in that hand of Aurebesh. */
  constructor(size: number, face: HoloFace, script: HoloFace | null = null) {
    this.size = size;
    this.face = face;
    this.script = script;
  }
}

export class HoloWords {
  /** One unit in CSS pixels and the overlay's own dots to a pixel. */
  private u = 1;
  private dpr = 1;
  /** Everything drawn at another stamp is drawn again: a size, a theme or a font that has changed. */
  private stamp = 0;
  private t = 0;
  /** Pictures drawn this second and the last full one, for the console. */
  private made = 0;
  private lastMade = 0;
  private windowStart = 0;

  /** A frame's own: how many pixels a unit is, the overlay's dots to a pixel, and the display's clock. Then `begin`. */
  frame(u: number, dpr: number, t: number): this {
    this.nextU = u;
    this.nextDpr = dpr;
    this.t = t;
    return this;
  }
  private nextU = 0.5;
  private nextDpr = 1;

  /** A theme switched or a font landed: every word is drawn again the next time it is laid down. */
  fresh(): void {
    this.stamp++;
  }

  /** Once a frame: a word is drawn again where the unit or the dots have changed. */
  begin(): void {
    if (this.nextU !== this.u || this.nextDpr !== this.dpr) {
      this.u = this.nextU;
      this.dpr = this.nextDpr;
      this.stamp++;
    }
    const t = this.t;
    if (t - this.windowStart >= 1) {
      this.lastMade = this.made;
      this.made = 0;
      this.windowStart = t;
    }
  }

  get drawnLastSecond(): number {
    return this.lastMade;
  }

  /** What a word says now. Nothing is drawn here: a word nobody lays down costs nothing. */
  say(w: Word, text: string, colour: number): Word {
    if (w.text !== text) {
      w.text = text;
      w.born = this.t;
      w.turned = w.script ? 0 : text.length;
      w.num = Number.NaN;
      w.stamp = -1;
    }
    if (w.colour !== colour) {
      w.colour = colour;
      w.stamp = -1;
    }
    return w;
  }

  /** A whole number, with what stands after it: the string is built only when the number has moved. */
  count(w: Word, n: number, after: string, colour: number): Word {
    if (w.num !== n) {
      this.say(w, `${n}${after}`, colour);
      w.num = n;
    } else if (w.colour !== colour) {
      w.colour = colour;
      w.stamp = -1;
    }
    return w;
  }

  /** Where the next word stands and how strong it is: written and not handed over, as the overlay's own are (`HudCanvas.at`). */
  at(x: number, y: number, alpha: number): this {
    this.x = x;
    this.y = y;
    this.alpha = alpha;
    return this;
  }
  x = 0.5;
  y = 0.5;
  alpha = 0.5;
  /** How much larger or smaller than it is the next word is drawn: itself, unless whoever lays it writes otherwise. (Begun as a fraction, so that it is kept as one.) */
  k = 1.5;
  constructor() {
    this.k = 1;
  }
  /** A word's picture drawn now if it is not, for whoever has to know how wide it is before it is laid (`width`). */
  measure(w: Word): void {
    if (w.stamp !== this.stamp) this.draw(w);
  }
  /** Which drawing of everything this is: it grows with every theme, face and size. */
  get drawing(): number {
    return this.stamp;
  }
  /** How wide the last one is there, in CSS pixels: nought where it was not laid. */
  wide = 0.5;

  /** Lay a word down with its letters standing on `y`: `side` -1 begins it at `x`, 0 puts its middle there and 1 its end. */
  put(c: WordCanvas, w: Word, side: number): void {
    const { x, y, alpha, k } = this;
    this.k = 1;
    this.wide = 0;
    if (!w.text || alpha < 0.02) return;
    if (w.turned < w.text.length) {
      const n = Math.min(w.text.length, Math.floor((this.t - w.born) * TURN_RATE));
      if (n !== w.turned) {
        w.turned = n;
        w.stamp = -1;
      }
    }
    if (w.stamp !== this.stamp) this.draw(w);
    const el = w.el;
    if (!el) return;
    const d = this.dpr;
    const wide = w.width * k;
    let left = side < 0 ? x : side > 0 ? x - wide : x - wide / 2;
    let top = y;
    if (k === 1) {
      // On a whole dot, or every hairline of a letter is smeared over two.
      left = Math.round(left * d) / d;
      top = Math.round(top * d) / d;
    }
    this.wide = wide;
    c.at(left - w.pad * k, top - w.rise * k, (w.pw / d) * k).tall((w.ph / d) * k, 0).faint(alpha).image(el, 0, 0, w.pw, w.ph);
  }

  /** How tall the letters are on the screen. Nothing you have to read is let go under nine pixels. */
  private pixels(w: Word): number {
    const px = w.size * this.u;
    if (isRune(w.face)) return px * FACES[w.face].wide * 1.5;
    return Math.max(px, w.size < 9 ? 9 : 10.5);
  }

  private draw(w: Word): void {
    w.stamp = this.stamp;
    if (!w.el) {
      w.el = document.createElement('canvas');
      w.ctx = w.el.getContext('2d');
    }
    const g = w.ctx;
    if (!g || !w.el) return;
    this.made++;
    const d = this.dpr;
    const face = FACES[w.face];
    const px = this.pixels(w);
    const font = `${face.weight} ${px * d}px ${face.family}`;
    g.font = font;
    const wide = g.measureText(w.text).width;
    const edge = (isRune(w.face) ? 1.2 : EDGE) * this.u;
    w.pad = edge + 1;
    w.rise = px * 1.1 + w.pad;
    w.width = wide / d;
    // A hand of Aurebesh reaches as far under its line as it likes; the plain faces never past a third.
    const pw = Math.ceil(wide + w.pad * 2 * d);
    const ph = Math.ceil((px * 1.5 + w.pad * 2) * d);
    if (w.el.width < pw || w.el.height < ph) {
      w.el.width = Math.max(w.el.width, pw);
      w.el.height = Math.max(w.el.height, ph);
    } else g.clearRect(0, 0, w.el.width, w.el.height);
    w.pw = pw;
    w.ph = ph;
    g.font = font;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.lineJoin = 'round';
    g.lineWidth = edge * d;
    const x = w.pad * d;
    const y = w.rise * d;
    const n = w.turned;
    if (n >= w.text.length) {
      this.ink(g, w.text, x, y, w.colour, 1);
      return;
    }
    if (n > 0) this.ink(g, w.text.slice(0, n), x, y, w.colour, 1);
    if (!w.script) return;
    const to = Math.min(w.text.length, n + TURN_AHEAD);
    const rune = FACES[w.script];
    for (let i = n; i < to; i++) {
      if (w.text[i] === ' ') continue;
      g.font = font;
      const at = x + g.measureText(w.text.slice(0, i)).width;
      g.font = `${px * d * rune.wide}px ${rune.family}`;
      this.ink(g, w.text[i], at, y, COL.accent, 1 - (i - n) / TURN_AHEAD);
    }
  }

  private ink(g: CanvasRenderingContext2D, s: string, x: number, y: number, colour: number, alpha: number): void {
    g.globalAlpha = EDGE_ALPHA * alpha;
    g.strokeStyle = COLOURS[COL.void];
    g.strokeText(s, x, y);
    g.globalAlpha = alpha;
    g.fillStyle = colourOf(colour);
    g.fillText(s, x, y);
    g.globalAlpha = 1;
  }
}

/** The letters of a name that Aurebesh has. */
export function runeText(s: string): string {
  return s.replace(/[^A-Za-z ]/g, '').trim();
}

/** What a word is cut into the plate with: each letter's own small picture, and how much room it takes. */
export interface PlateCanvas {
  at(x: number, y: number, reach: number): this;
  faint(alpha: number): this;
  slant(ax: number, ay: number, bx: number, by: number): this;
  imageOn(pic: CanvasImageSource, pw: number, ph: number): void;
}
/** And the plate it is cut into (`Plate`). */
export interface CutPlate {
  ring(deg: number, r: number): this;
  orbit(): void;
  readonly x: number;
  readonly y: number;
}

const CUT_PX = 44;

/** A name cut into the plate's rim in Aurebesh, each letter lying as the plate lies there. */
export class Etched {
  private text = '';
  private face: HoloFace = 'rim';
  private stamp = -1;
  private readonly pics: HTMLCanvasElement[] = [];
  /** Each letter's width in ems of the size it is asked for, a space among them. */
  private readonly wide: number[] = [];
  private letters = '';

  /** What it says; its letters are drawn once, here, when that (or the theme) changes. */
  set(text: string, face: HoloFace, stamp: number): void {
    if (text === this.text && face === this.face && stamp === this.stamp) return;
    this.text = text;
    this.face = face;
    this.stamp = stamp;
    const s = runeText(text);
    this.letters = s;
    const f = FACES[face];
    for (let i = 0; i < s.length; i++) {
      const el = (this.pics[i] ??= document.createElement('canvas'));
      const g = el.getContext('2d');
      el.width = CUT_PX * 2;
      el.height = CUT_PX * 2;
      if (!g || s[i] === ' ') {
        this.wide[i] = 0.45;
        continue;
      }
      g.font = `${CUT_PX * (f.wide / 0.62)}px ${f.family}`;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.fillStyle = colourOf(COL.accent);
      g.fillText(s[i], CUT_PX, CUT_PX * 1.4);
      this.wide[i] = g.measureText(s[i]).width / CUT_PX + 0.13;
    }
  }

  /** Where its middle lies round the plate (degrees), how many pixels the plate's half-width is and how many a unit: written before `draw`. */
  place(deg: number, px: number, u: number): this {
    this.deg = deg;
    this.px = px;
    this.u = u;
    return this;
  }
  private deg = 0.5;
  private px = 0.5;
  private u = 0.5;

  /**
   * Lay it round the plate, `r` of its half-width out, its letters `z` units tall and standing outward (`up` 1) or inward
   * (-1, to be read on the near side).
   */
  draw(c: PlateCanvas, plate: CutPlate, r: number, z: number, alpha: number, up: number): void {
    const { deg, px, u } = this;
    const n = this.letters.length;
    if (!n || alpha < 0.02) return;
    const size = z * u;
    const turn = 180 / Math.PI / px / r;
    let all = 0;
    for (let i = 0; i < n; i++) all += this.wide[i] * size * turn;
    let a = deg - (up * all) / 2;
    const step = 1.2;
    const k = size / CUT_PX;
    for (let i = 0; i < n; i++) {
      const w = this.wide[i] * size * turn;
      a += (up * w) / 2;
      plate.ring(a, r).orbit();
      const x = plate.x;
      const y = plate.y;
      plate.ring(a + up * step, r).orbit();
      // One pixel along the rim and one outward, as they come out on the screen there.
      const along = (step * Math.PI * r * px) / 180;
      const ax = (plate.x - x) / along;
      const ay = (plate.y - y) / along;
      plate.ring(a, r - up * 0.02).orbit();
      const bx = (plate.x - x) / (0.02 * px);
      const by = (plate.y - y) / (0.02 * px);
      // The picture's middle stands 0.4 of its letter over the line.
      const lift = CUT_PX * 0.4 * k;
      if (this.letters[i] !== ' ') c.at(x - bx * lift, y - by * lift, 0).slant(ax * k, ay * k, bx * k, by * k).faint(alpha).imageOn(this.pics[i], CUT_PX * 2, CUT_PX * 2);
      a += (up * w) / 2;
    }
  }
}
