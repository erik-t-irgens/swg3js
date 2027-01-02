// The overlay: one plain 2D canvas over the game, under every panel, for the parts of the interface
// that are shapes and move every frame — the reticle, the arcs, the target bracket, the edge arrow,
// the damage arc, the cooldown sweeps.
//
// It touches no WebGL context, no shader, no light and no material, so nothing compiles because of it
// and the effects chain, the light count and the portal renderer never see it.
//
// Three rules hold it to nothing per frame:
//
//   - **No text, ever.** Canvas text costs a shaping pass per call and gives up the browser's subpixel
//     rendering; every string on the screen is a DOM element. The whole API takes numbers.
//   - **No allocation.** Colours are indices into the palette's frozen table of ready strings and alpha
//     is `globalAlpha`, so no `rgba()` is built; a polygon is read out of an array the caller owns.
//   - **The clear is the union of what was drawn last frame**, not the screen.
//
// Every stroke is drawn twice: once in `void`, two pixels wider, then once in its own colour. That is
// what lets a cyan hairline read against a noon dune and against a starfield, and it is applied inside
// each call so a caller cannot forget it.
//
// Angles are degrees, clockwise from twelve o'clock, as everywhere else in the interface.
//
// The soft shapes near the end (`shape`, `disc`, `pool`, `beam`, `image`) are the hologram display's (`src/ui/holo/`). They
// keep every rule above: numbers and colour indices in, nothing built, the union taken. They are filled and not stroked,
// with a soft dark under them in place of the under-stroke, and a light of their own where asked. Words reach them as
// pictures drawn once when they change (`src/ui/holo/holoWords.ts`), so the rule about text in a frame stands.
import { COL, COLOURS, colourOf, initPalette, onPaletteChange, parseColour } from '../core/palette.ts';

/**
 * The overlay's own invented numbers, all three of them, kept together and left mutable so they can be
 * tried live from a console knob rather than an edit and a reload. They take effect on the next frame
 * drawn; nothing caches them.
 *
 * The first two are the ones most likely to be asked for: if a hairline is lost against a noon dune
 * the answer is a higher `alpha` or a wider `widen`, and if the overlay turns out to be dear the
 * under-stroke is the first thing to give up (`alpha: 0`).
 */
export const OVERLAY_TUNE = {
  /** Invented: how much wider than the stroke the dark one under it sits, in CSS pixels at scale 1. */
  widen: 2,
  /** Invented: the under-stroke's alpha, times the caller's, so a faint band gets no halo. */
  alpha: 0.45,
  /** Invented: the slop in CSS pixels the union clear takes round its rectangle, for the round caps. */
  clearSlop: 1,
};

const DEG = Math.PI / 180;
/** Canvas angles run anticlockwise from three o'clock; ours run clockwise from twelve. */
const toCanvas = (deg: number) => (deg - 90) * DEG;

/** The sides of the two soft pictures every pool and beam of light is drawn from, one pair a colour. Ours. */
const POOL_PX = 64;
const BEAM_PX = 96;
/** How dark the soft shadow under a shape is, and how strong its light, at a whole alpha. Ours, by eye. */
const SHADE_ALPHA = 0.62;
const GLOW_ALPHA = 0.66;

/** A palette entry as `rgba()` at an alpha: a string, so only ever built when the palette is read. */
function withAlpha(colour: string, alpha: number): string {
  const n = parseColour(colour) ?? 0xffffff;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** How many drawn frames the overlay's own milliseconds are averaged over. Invented. */
const MS_WINDOW = 60;

export interface HudCanvasStats {
  /** The overlay's own milliseconds, a moving average of the last 60 frames it drew (0 while off). */
  ms: number;
  /** Operations in the last frame, counting each under-stroke as one of its own. */
  ops: number;
  /** The rectangle the next frame will clear, in CSS pixels. */
  clearX: number;
  clearY: number;
  clearW: number;
  clearH: number;
  /** The backing store in use. */
  dpr: number;
  scale: number;
  enabled: boolean;
}

export class HudCanvas {
  readonly el: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  /** CSS pixels. */
  w = 0;
  h = 0;
  private dpr = 1;
  private scale = 1;
  private enabled = true;
  private boxes = false;
  private drawing = false;
  /** What this frame has touched, in CSS pixels; empty while `dirty` is false. */
  private x0 = 0;
  private y0 = 0;
  private x1 = 0;
  private y1 = 0;
  private dirty = false;
  /** What the last frame touched, which is what the next clear takes out. */
  private lastX = 0;
  private lastY = 0;
  private lastW = 0;
  private lastH = 0;
  private ops = 0;
  private started = 0;
  /** A ring of the last `MS_WINDOW` drawn frames' milliseconds: a moving average, never a block one. */
  private readonly msRing = new Float64Array(MS_WINDOW);
  private msAt = 0;
  private msFilled = 0;
  private msSum = 0;
  private msAvg = 0;
  private readonly onResize = () => this.resize();

  /** Everything the soft shapes draw is multiplied by this: a whole group of them fading together. Put back to 1 after. */
  fade = 1;
  /** One unit of the soft shapes' shadows, in the canvas's own pixels (a shadow's blur takes no transform). */
  private soft = 1;
  /** The shadow's dark, and each colour's light, as ready strings; the pools' and beams' pictures, made the first time a colour asks. */
  private shade = '';
  private readonly glows: string[] = [];
  private readonly pools: (HTMLCanvasElement | null)[] = [];
  private readonly beams: (HTMLCanvasElement | null)[] = [];
  private rimPic: HTMLCanvasElement | null = null;
  private rimOf = -1;
  private stopPalette: (() => void) | null = null;
  /** The corners of the shape now being traced, or of whatever else was just drawn. */
  private bx0 = 0.5;
  private by0 = 0.5;
  private bx1 = 0.5;
  private by1 = 0.5;

  readonly stats: HudCanvasStats = { ms: 0, ops: 0, clearX: 0, clearY: 0, clearW: 0, clearH: 0, dpr: 1, scale: 1, enabled: true };

  /**
   * `parent` is the interface layer (`#ui`). The canvas goes in as its first child so every panel
   * draws over it, and it never takes the pointer (the layer already gives that up).
   */
  constructor(parent: HTMLElement) {
    initPalette();
    this.el = document.createElement('canvas');
    this.el.id = 'hud-overlay';
    parent.insertBefore(this.el, parent.firstChild);
    // Not `desynchronized`: an overlay presented out of step with the WebGL canvas under it would
    // show the reticle a frame behind the ship it is drawn over.
    const ctx = this.el.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('the interface overlay could not take a 2D context');
    this.ctx = ctx;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.readSoft();
    this.stopPalette = onPaletteChange(() => this.readSoft());
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  /** The soft shapes' colours out of the palette: at boot and when a theme is switched, never in a frame. */
  private readSoft(): void {
    this.shade = withAlpha(COLOURS[COL.void], SHADE_ALPHA);
    for (let i = 0; i < COLOURS.length; i++) {
      this.glows[i] = withAlpha(COLOURS[i], GLOW_ALPHA);
      this.pools[i] = null;
      this.beams[i] = null;
    }
    this.rimPic = null;
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.stopPalette?.();
    this.el.remove();
  }

  /** The canvas is sized on a resize and on a change of the backing store, never in a frame. */
  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = this.dpr;
    this.w = w;
    this.h = h;
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    const reallocated = this.el.width !== bw || this.el.height !== bh;
    if (reallocated) {
      this.el.width = bw;
      this.el.height = bh;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    // A picture laid down smaller than it is (a hologram off the projector) is smoothed rather than picked from.
    this.ctx.imageSmoothingQuality = 'medium';
    if (reallocated) {
      // A new backing store comes up empty, so what was on it is gone and nothing is owed a clear.
      this.lastW = 0;
      this.lastH = 0;
    } else {
      // A resize that did not change the store — a device-pixel-ratio change, a browser zoom step,
      // devtools docking — leaves the last frame's strokes on it. Forgetting them without clearing
      // would leave them there until something happened to draw over that patch.
      this.clearLast();
    }
    this.stats.dpr = dpr;
  }

  /**
   * One device pixel per CSS pixel by default. Two is sharper hairlines for four times the backing
   * store, which is the Interface page's "sharper HUD canvas". Anything else is taken as one.
   */
  setDpr(dpr: number): void {
    const next = dpr >= 2 ? 2 : 1;
    if (next === this.dpr) return;
    this.dpr = next;
    this.resize();
  }

  /** The HUD scale, which only widens the under-stroke here; every size comes from `hudMath`. */
  setScale(scale: number): void {
    this.scale = scale > 0 ? scale : 1;
    this.stats.scale = this.scale;
  }

  /** Off for a baseline (`__debug.hud({ overlay: false })`): the next call clears what is on it. */
  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    this.stats.enabled = on;
    if (on) return;
    this.idle();
    // A baseline must read as a baseline: leaving the last drawn frame's figures standing would have
    // `__debug.hud({ overlay: false })` still reporting the operations the overlay is no longer making.
    this.ops = 0;
    this.stats.ops = 0;
    this.msAt = 0;
    this.msFilled = 0;
    this.msSum = 0;
    this.msAvg = 0;
    this.stats.ms = 0;
  }

  /** Outline the region the clear takes out, which is how to see whether the union is doing its job. */
  setBoxes(on: boolean): void {
    this.boxes = on;
  }

  /**
   * Start a frame: take out what the last one drew and begin a new union. Returns whether to draw at
   * all — false while the overlay is off, and the caller may then skip its own work as well.
   */
  begin(): boolean {
    if (!this.enabled) return false;
    this.started = performance.now();
    this.clearLast();
    this.ops = 0;
    this.dirty = false;
    this.drawing = true;
    return true;
  }

  /** Finish a frame: keep the union for the next clear and update the figures `__debug.hud` reads. */
  end(): void {
    if (!this.drawing) return;
    this.drawing = false;
    if (this.boxes && this.dirty) {
      // Drawn last and taken into the union, so the outline itself is cleared with everything else.
      const x = this.x0;
      const y = this.y0;
      const w = this.x1 - this.x0;
      const h = this.y1 - this.y0;
      this.ctx.globalAlpha = 0.6;
      this.ctx.strokeStyle = colourOf(COL.warn);
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      this.ops++;
      this.box(x - 2, y - 2, x + w + 2, y + h + 2).mark();
    }
    if (this.dirty) {
      this.lastX = Math.max(0, Math.floor(this.x0));
      this.lastY = Math.max(0, Math.floor(this.y0));
      this.lastW = Math.min(this.w, Math.ceil(this.x1)) - this.lastX;
      this.lastH = Math.min(this.h, Math.ceil(this.y1)) - this.lastY;
    } else {
      this.lastW = 0;
      this.lastH = 0;
    }
    // A moving average over the ring, so the figure moves every frame instead of standing still for
    // sixty and then jumping. The ring is allocated once; nothing here allocates.
    const ms = performance.now() - this.started;
    this.msSum += ms - this.msRing[this.msAt];
    this.msRing[this.msAt] = ms;
    this.msAt = this.msAt + 1 >= MS_WINDOW ? 0 : this.msAt + 1;
    if (this.msFilled < MS_WINDOW) this.msFilled++;
    this.msAvg = this.msSum / this.msFilled;
    this.stats.ms = this.msAvg;
    this.stats.ops = this.ops;
    this.stats.clearX = this.lastX;
    this.stats.clearY = this.lastY;
    this.stats.clearW = Math.max(0, this.lastW);
    this.stats.clearH = Math.max(0, this.lastH);
  }

  /**
   * The game is not simulating — the loading screen, the death card, the character select, an open
   * panel, the mouse free. Nothing is drawn and what was on the canvas is taken off once; calling it
   * every frame after that costs a branch.
   */
  idle(): void {
    if (this.drawing) this.end();
    if (this.lastW <= 0 || this.lastH <= 0) return;
    this.clearLast();
    this.ops = 0;
    this.stats.ops = 0;
    this.stats.clearW = 0;
    this.stats.clearH = 0;
  }

  private clearLast(): void {
    if (this.lastW <= 0 || this.lastH <= 0) return;
    const slop = OVERLAY_TUNE.clearSlop;
    this.ctx.clearRect(this.lastX - slop, this.lastY - slop, this.lastW + slop * 2, this.lastH + slop * 2);
    this.lastW = 0;
    this.lastH = 0;
  }

  // --- the primitives ------------------------------------------------------------------------------
  // Each takes numbers only. `colour` is a `COL` index; `alpha` is 0 to 1.

  /** A straight stroke. */
  line(x1: number, y1: number, x2: number, y2: number, width: number, colour: number, alpha: number): void {
    if (!this.drawing || alpha <= 0) return;
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    this.stroke(width, colour, alpha);
    const pad = width / 2 + OVERLAY_TUNE.widen * this.scale + OVERLAY_TUNE.clearSlop;
    this.box(Math.min(x1, x2) - pad, Math.min(y1, y2) - pad, Math.max(x1, x2) + pad, Math.max(y1, y2) + pad).mark();
  }

  /**
   * An arc of a circle, from one angle to another. The span may run either way round; a span of zero
   * draws nothing, which is what an empty bar on a rail wants.
   */
  arc(cx: number, cy: number, r: number, from: number, to: number, width: number, colour: number, alpha: number): void {
    this.at(cx, cy, r).slant(from, to, width, 0).faint(alpha).arcAsked(colour);
  }
  /** The same with everything written first: `at` its middle and how far out, `slant` from, to and how wide, `faint`. */
  arcAsked(colour: number): void {
    const { px, py, pr, ax: from, ay: to, bx: width, alpha } = this;
    if (!this.drawing || alpha <= 0 || pr <= 0 || from === to) return;
    const c = this.ctx;
    c.beginPath();
    c.arc(px, py, pr, toCanvas(from), toCanvas(to), to < from);
    this.stroke(width, colour, alpha);
    this.markCircle(px, py, pr, width);
  }

  /** A whole circle. */
  ring(cx: number, cy: number, r: number, width: number, colour: number, alpha: number): void {
    if (!this.drawing || alpha <= 0 || r <= 0) return;
    const c = this.ctx;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    this.stroke(width, colour, alpha);
    this.markCircle(cx, cy, r, width);
  }

  /**
   * A polygon from a flat array of x, y pairs the caller owns (never a new one): `n` points from the
   * start of `pts`. `fill` fills it in its colour over a slightly wider dark outline; otherwise it is
   * stroked like everything else. `close` joins the last point back to the first.
   */
  poly(pts: ArrayLike<number>, n: number, width: number, colour: number, alpha: number, close = true, fill = false): void {
    if (!this.drawing || alpha <= 0 || n < 2) return;
    const c = this.ctx;
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    let minX = pts[0];
    let maxX = pts[0];
    let minY = pts[1];
    let maxY = pts[1];
    for (let i = 1; i < n; i++) {
      const x = pts[i * 2];
      const y = pts[i * 2 + 1];
      c.lineTo(x, y);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (close) c.closePath();
    const wide = width + OVERLAY_TUNE.widen * 2 * this.scale;
    if (fill) {
      c.globalAlpha = alpha * OVERLAY_TUNE.alpha;
      c.strokeStyle = COLOURS[COL.void];
      c.lineWidth = wide;
      c.stroke();
      c.globalAlpha = alpha;
      c.fillStyle = colourOf(colour);
      c.fill();
      this.ops += 2;
    } else {
      this.stroke(width, colour, alpha);
    }
    const pad = wide / 2 + OVERLAY_TUNE.clearSlop;
    this.box(minX - pad, minY - pad, maxX + pad, maxY + pad).mark();
  }

  /**
   * A filled wedge from the centre — the ability cells' cooldown sweep, which is a `void` pie over a
   * cell whose place is known. It takes no under-stroke: it is the dark itself.
   */
  wedge(cx: number, cy: number, r: number, from: number, to: number, colour: number, alpha: number): void {
    if (!this.drawing || alpha <= 0 || r <= 0 || from === to) return;
    const c = this.ctx;
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, r, toCanvas(from), toCanvas(to), to < from);
    c.closePath();
    c.globalAlpha = alpha;
    c.fillStyle = colourOf(colour);
    c.fill();
    this.ops++;
    this.markCircle(cx, cy, r, 2);
  }

  // --- the soft shapes -----------------------------------------------------------------------------
  // Filled polygons with no line round them. `dark` and `glow` are how far the shadow under a shape and the light it gives
  // off reach, in the units `setSoft` was told; nought is none. A shape with a glow is filled twice, so its middle is
  // denser than its alpha says.
  //
  // Where a thing goes, how large and how strong it is are written first, by the five calls below, and never handed to the one
  // that draws it: a fraction handed to a call the engine does not build into its caller is a number made, and the hologram
  // display draws some hundreds of things a frame. Each of the five is short enough to be built in wherever it stands, and a
  // longer one would not be. So: `c.at(x, y, r).lit(alpha, dark, glow).disc(colour)`.

  /** The soft things' place, size, strength and so on, for the next of them. */
  px = 0.5;
  py = 0.5;
  pr = 0.5;
  tallness = 0.5;
  turned = 0.5;
  alpha = 0.5;
  private dark = 0.5;
  private glow = 0.5;
  private ax = 0.5;
  private ay = 0.5;
  private bx = 0.5;
  private by = 0.5;

  /** Where it is, and how far it reaches (a radius, half a width, a length; a picture's left top corner and its width). */
  at(x: number, y: number, reach: number): this {
    this.px = x;
    this.py = y;
    this.pr = reach;
    return this;
  }
  /** How tall it is beside that (half a height, a beam's width, a picture's height), and how many radians round. */
  tall(height: number, turn: number): this {
    this.tallness = height;
    this.turned = turn;
    return this;
  }
  lit(alpha: number, dark: number, glow: number): this {
    this.alpha = alpha;
    this.dark = dark;
    this.glow = glow;
    return this;
  }
  /** The strength alone, for what has neither a shadow nor a light round it. */
  faint(alpha: number): this {
    this.alpha = alpha;
    return this;
  }
  /** One of a slanted picture's pixels across, and one down, on the screen. */
  slant(ax: number, ay: number, bx: number, by: number): this {
    this.ax = ax;
    this.ay = ay;
    this.bx = bx;
    this.by = by;
    return this;
  }

  /** How many canvas pixels one of the hologram display's units is (`HoloHud.setSize`). */
  setSoft(unit: number): void {
    this.soft = unit * this.dpr;
  }

  /** One polygon from a flat array of x, y pairs the caller owns. */
  shape(pts: ArrayLike<number>, n: number, colour: number): void {
    if (!this.drawing || n < 3 || this.alpha * this.fade <= 0.012) return;
    this.shapesBegin();
    this.shapeAdd(pts, n);
    this.shapesEnd(colour);
  }

  /** Many polygons as one shape of one colour: a ring of forty ticks then costs what one does. */
  shapesBegin(): void {
    this.ctx.beginPath();
    this.bx0 = Infinity;
    this.by0 = Infinity;
    this.bx1 = -Infinity;
    this.by1 = -Infinity;
  }

  shapeAdd(pts: ArrayLike<number>, n: number): void {
    const c = this.ctx;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2];
      const y = pts[i * 2 + 1];
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
      if (x < this.bx0) this.bx0 = x;
      if (x > this.bx1) this.bx1 = x;
      if (y < this.by0) this.by0 = y;
      if (y > this.by1) this.by1 = y;
    }
    c.closePath();
  }

  shapesEnd(colour: number): void {
    if (!this.drawing || this.alpha * this.fade <= 0.012 || this.bx0 > this.bx1) return;
    this.pour(colour);
  }

  /** A filled disc. */
  disc(colour: number): void {
    const { px, py, pr } = this;
    if (!this.drawing || this.alpha * this.fade <= 0.012 || pr <= 0) return;
    const c = this.ctx;
    c.beginPath();
    c.arc(px, py, pr, 0, Math.PI * 2);
    this.bx0 = px - pr;
    this.by0 = py - pr;
    this.bx1 = px + pr;
    this.by1 = py + pr;
    this.pour(colour);
  }

  private pour(colour: number): void {
    const c = this.ctx;
    const a = this.alpha * this.fade;
    const { dark, glow } = this;
    c.globalAlpha = a < 1 ? a : 1;
    c.fillStyle = colourOf(colour);
    if (dark > 0) {
      c.shadowColor = this.shade;
      c.shadowBlur = dark * this.soft;
    }
    c.fill();
    this.ops++;
    if (glow > 0) {
      c.shadowColor = this.glows[colour] ?? this.shade;
      c.shadowBlur = glow * this.soft;
      c.fill();
      this.ops++;
    }
    c.shadowBlur = 0;
    const pad = ((dark > glow ? dark : glow) * this.soft) / this.dpr + 1;
    this.box(this.bx0 - pad, this.by0 - pad, this.bx1 + pad, this.by1 + pad).mark();
  }

  /** A soft pool of light: brightest in the middle and nothing at its edge. `at` its middle and half its width, `tall` half its height and its turn. */
  pool(colour: number): void {
    const a = this.alpha * this.fade;
    const { px: x, py: y, pr: rx, tallness: ry, turned: turn } = this;
    if (!this.drawing || a <= 0.008 || rx <= 0 || ry <= 0) return;
    const pic = this.pools[colour] ?? this.makePool(colour);
    const c = this.ctx;
    c.globalAlpha = a < 1 ? a : 1;
    if (turn !== 0) {
      const d = this.dpr;
      const k = Math.cos(turn) * d;
      const q = Math.sin(turn) * d;
      c.setTransform(k, q, -q, k, x * d, y * d);
      c.drawImage(pic, -rx, -ry, rx * 2, ry * 2);
      c.setTransform(d, 0, 0, d, 0, 0);
      const r = rx > ry ? rx : ry;
      this.box(x - r, y - r, x + r, y + r).mark();
    } else {
      c.drawImage(pic, x - rx, y - ry, rx * 2, ry * 2);
      this.box(x - rx, y - ry, x + rx, y + ry).mark();
    }
    this.ops++;
  }

  /** A beam from a point (`at`, with its length; `tall`, its width and how far round from pointing right): whole where it starts and run out by its end. */
  beam(colour: number): void {
    const a = this.alpha * this.fade;
    const { px: x, py: y, pr: length, tallness: wide, turned: turn } = this;
    if (!this.drawing || a <= 0.008 || length <= 0) return;
    const pic = this.beams[colour] ?? this.makeBeam(colour);
    const c = this.ctx;
    const d = this.dpr;
    const k = Math.cos(turn) * d;
    const q = Math.sin(turn) * d;
    c.globalAlpha = a < 1 ? a : 1;
    c.setTransform(k, q, -q, k, x * d, y * d);
    c.drawImage(pic, 0, -wide / 2, length, wide);
    c.setTransform(d, 0, 0, d, 0, 0);
    this.ops++;
    const r = length + wide;
    this.box(x - r, y - r, x + r, y + r).mark();
  }

  /** Part of a picture onto the screen, its left top corner and its size in CSS pixels `at` and `tall`: a hologram's square off the projector, or a word. */
  image(pic: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): void {
    const a = this.alpha * this.fade;
    if (!this.drawing || a <= 0.008 || sw <= 0 || sh <= 0) return;
    const { px: x, py: y, pr: w, tallness: h } = this;
    const c = this.ctx;
    c.globalAlpha = a < 1 ? a : 1;
    c.drawImage(pic, sx, sy, sw, sh, x, y, w, h);
    this.ops++;
    this.box(x, y, x + w, y + h).mark();
  }

  /** A whole picture laid on a slant: its middle `at` a place, one of its pixels along (ax, ay) across and (bx, by) down (`slant`). */
  imageOn(pic: CanvasImageSource, pw: number, ph: number): void {
    const a = this.alpha * this.fade;
    if (!this.drawing || a <= 0.008) return;
    const { px: x, py: y, ax, ay, bx, by } = this;
    const c = this.ctx;
    const d = this.dpr;
    c.globalAlpha = a < 1 ? a : 1;
    c.setTransform(ax * d, ay * d, bx * d, by * d, x * d, y * d);
    c.drawImage(pic, -pw / 2, -ph / 2);
    c.setTransform(d, 0, 0, d, 0, 0);
    this.ops++;
    const r = (Math.abs(ax) + Math.abs(ay)) * pw + (Math.abs(bx) + Math.abs(by)) * ph;
    this.box(x - r, y - r, x + r, y + r).mark();
  }

  /** A colour gathering at the window's edges, for a body nearly done for. It takes the whole window into the clear while it shows. */
  rimLight(colour: number): void {
    const a = this.alpha * this.fade;
    if (!this.drawing || a <= 0.008) return;
    if (!this.rimPic || this.rimOf !== colour) this.makeRim(colour);
    if (!this.rimPic) return;
    this.ctx.globalAlpha = a < 1 ? a : 1;
    this.ctx.drawImage(this.rimPic, 0, 0, this.w, this.h);
    this.ops++;
    this.box(0, 0, this.w, this.h).mark();
  }

  private makeRim(colour: number): void {
    const el = document.createElement('canvas');
    el.width = 128;
    el.height = 72;
    const g = el.getContext('2d');
    if (g) {
      const f = g.createRadialGradient(64, 36, 36, 64, 36, 76);
      f.addColorStop(0, withAlpha(colourOf(colour), 0));
      f.addColorStop(1, withAlpha(colourOf(colour), 1));
      g.fillStyle = f;
      g.fillRect(0, 0, 128, 72);
    }
    this.rimPic = el;
    this.rimOf = colour;
  }

  private makePool(colour: number): HTMLCanvasElement {
    const el = document.createElement('canvas');
    el.width = POOL_PX;
    el.height = POOL_PX;
    const g = el.getContext('2d');
    if (g) {
      const m = POOL_PX / 2;
      const f = g.createRadialGradient(m, m, 0, m, m, m);
      f.addColorStop(0, withAlpha(colourOf(colour), 1));
      f.addColorStop(0.5, withAlpha(colourOf(colour), 0.42));
      f.addColorStop(1, withAlpha(colourOf(colour), 0));
      g.fillStyle = f;
      g.fillRect(0, 0, POOL_PX, POOL_PX);
    }
    this.pools[colour] = el;
    return el;
  }

  private makeBeam(colour: number): HTMLCanvasElement {
    const el = document.createElement('canvas');
    el.width = BEAM_PX;
    el.height = 16;
    const g = el.getContext('2d');
    if (g) {
      const along = g.createLinearGradient(0, 0, BEAM_PX, 0);
      along.addColorStop(0, withAlpha(colourOf(colour), 1));
      along.addColorStop(0.35, withAlpha(colourOf(colour), 0.72));
      along.addColorStop(1, withAlpha(colourOf(colour), 0));
      g.fillStyle = along;
      g.fillRect(0, 0, BEAM_PX, 16);
      // And soft across, so a wide beam is a glow and a narrow one a line.
      const across = g.createLinearGradient(0, 0, 0, 16);
      across.addColorStop(0, 'rgba(0, 0, 0, 0)');
      across.addColorStop(0.5, 'rgba(0, 0, 0, 1)');
      across.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = across;
      g.fillRect(0, 0, BEAM_PX, 16);
    }
    this.beams[colour] = el;
    return el;
  }

  /** The two strokes of rule 2, on whatever path is current. */
  private stroke(width: number, colour: number, alpha: number): void {
    const c = this.ctx;
    c.globalAlpha = alpha * OVERLAY_TUNE.alpha;
    c.strokeStyle = COLOURS[COL.void];
    c.lineWidth = width + OVERLAY_TUNE.widen * 2 * this.scale;
    c.stroke();
    c.globalAlpha = alpha;
    c.strokeStyle = colourOf(colour);
    c.lineWidth = width;
    c.stroke();
    this.ops += 2;
  }

  private markCircle(cx: number, cy: number, r: number, width: number): void {
    const pad = r + width / 2 + OVERLAY_TUNE.widen * this.scale + OVERLAY_TUNE.clearSlop;
    this.box(cx - pad, cy - pad, cx + pad, cy + pad).mark();
  }

  /** What was just drawn lies between two corners; `mark` takes it into what the next frame clears. */
  private box(x0: number, y0: number, x1: number, y1: number): this {
    this.bx0 = x0;
    this.by0 = y0;
    this.bx1 = x1;
    this.by1 = y1;
    return this;
  }

  private mark(): void {
    const { bx0: x0, by0: y0, bx1: x1, by1: y1 } = this;
    if (!this.dirty) {
      this.dirty = true;
      this.x0 = x0;
      this.y0 = y0;
      this.x1 = x1;
      this.y1 = y1;
      return;
    }
    if (x0 < this.x0) this.x0 = x0;
    if (y0 < this.y0) this.y0 = y0;
    if (x1 > this.x1) this.x1 = x1;
    if (y1 > this.y1) this.y1 = y1;
  }
}
