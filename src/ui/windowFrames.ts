// What a window is made of in the glass look: dark glass over the ground you are standing on, one clean line either side, and
// on the left one a stroke of light that slides to whatever you are pointing at.
//
// A window's picture is drawn on a canvas that lies under its panel, in the same breath as the panel is shown, so it is there on
// the first frame and is never seen arriving; it is drawn again as the window is sized, and only moved as it is moved. Nothing
// here runs in a steady frame: it is all answers to a window opening, closing, moving or sizing, or to the pointer inside one,
// and the light asks for frames only while it is on its way somewhere.
//
// The panels themselves are not touched, and with the look off this file takes its canvases away and the windows are what they
// were. How everything else about them looks is `windows.css`, under the same one class on the page (`html.rim`).

import { RIM_TUNE, glide, lightLength, lineStep, madeGround, onRim, rimOf, type Glide } from './windowRim.ts';

/** How far past its panel a window's picture reaches: room for the edge's lean. */
const OVER = 40;
/** The light's own strip: how much of it lies outside the panel's side and how much inside. */
const STRIP = { out: 40, in: 14 };
/** The ground's picture, drawn once and cut to fit each window: its size, and how many squares of ground across and deep. */
const SHEET = { w: 1320, h: 430, across: 110, deep: 60 };
/** How the ground is looked at: from `up` metres over where you stand, from `near` out to `far`, and its heights stretched. */
const VIEW = { near: 170, far: 1700, up: 210, stretch: 1.7 };
/** Metres you go before the ground is drawn afresh at the next window, and the seconds the made-up hills stand before it is asked for again. */
const GROUND_AGAIN = 300;
const HILLS_AGAIN = 20;
/** How many windows that have been shut keep their pictures: the last ones used, which are the likeliest to be opened next. */
const KEPT = 2;
/** How dark the glass is: over a world gone soft and dark, in a small card, and over a world left as it is, where the glass alone has to keep the words apart from it. */
const GLASS = { soft: 0.68, small: 0.77, clear: 0.84 };

/** How long windows are shown behind a loading screen for the browser to make their programs: in frames, and in milliseconds at most. */
const REHEARSAL = { frames: 8, most: 2000 };

/** What a panel is, in each kind of root a window hangs in. */
const PANELS: readonly (readonly [string, string])[] = [
  ['.overlay:not(#start, #loading)', ':scope > :is(.wardrobe-panel, .map-panel, .ship-panel, .menu-panel)'],
  ['.trade-root', '.trade-panel'],
  ['#death', '.death-card'],
];
/**
 * What a window leaves of the world behind it. `clear`: as it is, for it is being looked at or goes on meanwhile -- what a slider does
 * (the Escape menu puts the class on itself on its Graphics and Interface pages), a trade, and what the developer's tools bring.
 * `dim`: sharp, and a little darker by the overlay alone. Every other window has it dark and out of focus.
 */
type Behind = 'clear' | 'dim' | 'soft';
const CLEAR = '.clear, .trade-root, #garage, #shipedit, #npcs, #wardrobe, #weapons';
const DIM = '#worldmap, #terminal, #shuttle, #lift, #hyperspace';
/** A window the display stays whole behind: the page its own settings are on. Behind every other it is put away. */
const SHOWS_DISPLAY = '.shows-display';
/**
 * But behind a trade only its words are: the world goes on round it, so what is drawn of your health and of a blow stays, and the
 * news with what the other player says.
 */
const BESIDE = '.trade-root';
/** What the light may lie beside when you point at it, and what it goes back to. */
const POINTED = 'button, input, select, summary, .knob, .key-row';
const PICKED = '[aria-current="true"], .on:not(.tab, .win), .sel';
/** The headings that carry themselves a second time in Aurebesh: for looking at, never the only way to read a thing. */
const ECHOED = '.map-header h2, .ship-header h2, .menu-body > h2, .trade-head h3, .housing-examine h3, .bp-examine-head, .death-card h2, .hs-info > h3, .galaxy-info h3';

type Rgb = readonly [number, number, number];
interface Inks {
  accent: Rgb;
  ink: Rgb;
  dark: Rgb;
}
interface Framed {
  readonly root: HTMLElement;
  readonly panel: HTMLElement;
  readonly glass: HTMLCanvasElement;
  readonly light: HTMLCanvasElement;
  /** What the glass was last drawn for: the theme, the size and the sharpness. */
  key: string;
  height: number;
  shown: boolean;
  behind: Behind;
}
/** Where you stand and the ground round you, or null for `where` when there is none (the first screen, space). */
export interface GroundUnder {
  where(): { x: number; z: number; heading: number; world: string } | null;
  height(x: number, z: number): number | null;
}

const wash = (c: Rgb, a: number): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, a).toFixed(3)})`;
const pen = (c: HTMLCanvasElement): CanvasRenderingContext2D => c.getContext('2d')!;

function sheet(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

export class WindowFrames {
  /** The ground under you, once there is a world: the game fills it in. */
  ground: GroundUnder | null = null;
  /** The world behind goes soft while a window is up; off, it is only darkened (`hudWindowBlur`). */
  soften = true;

  private readonly ui: HTMLElement;
  private readonly page = document.documentElement;
  private readonly windows = new Map<HTMLElement, Framed>();
  private readonly seen = new Set<HTMLElement>();
  private on = false;
  private inks: Inks | null = null;
  private theme = '';
  private land: HTMLCanvasElement | null = null;
  /** Where you stood when it was drawn (`world` is '' for nowhere), whether it is that ground or the made-up hills, and when; and a count of the pictures drawn, which a window's key carries. */
  private landAt = { x: 0, z: 0, world: '', real: false, when: 0 };
  private landDrawn = 0;
  /** A window has been painted since the page was loaded. */
  private painted = false;
  /** The windows shut last, which keep their pictures; one pushed out of this gives its canvas back. */
  private readonly kept: Framed[] = [];

  /** The window the light is in, where it is, the thing it was last over, and the two clocks it runs by. */
  private front: Framed | null = null;
  private readonly lit: Glide = { at: 0, to: 0, speed: 0 };
  private over: Element | null = null;
  private wait = 0;
  private raf = 0;
  private last = 0;

  private readonly sized = new ResizeObserver((rows) => {
    for (const r of rows) {
      const w = this.windowOf(r.target as HTMLElement);
      if (w?.shown) this.place(w);
    }
  });
  /** A window's root or its panel changed its class, was hidden, or was moved. */
  private readonly changed = new MutationObserver((rows) => {
    let all = false;
    for (const r of rows) {
      const w = this.windowOf(r.target as HTMLElement);
      if (r.attributeName === 'style' && w?.shown && w.panel === r.target) this.place(w);
      else all = true;
    }
    if (all) this.look();
  });
  /** Something inside an open window was written again: its headings' second line, and what is picked in it. */
  private readonly written = new MutationObserver((rows) => {
    let heads = false;
    for (const r of rows) {
      const at = r.target as Element;
      if (at.matches(ECHOED) || (r.addedNodes.length > 0 && r.addedNodes[0].nodeType === 1 && at !== this.front?.glass)) heads = true;
    }
    if (!heads) return;
    for (const w of this.windows.values()) if (w.shown) this.echo(w.root);
    this.send(0.04);
  });
  private readonly grown = new MutationObserver(() => this.look());

  constructor(ui: HTMLElement) {
    this.ui = ui;
  }

  /** The look on or off: every window dressed, or every one put back as it was. */
  setOn(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.page.classList.toggle('rim', on);
    if (on) {
      this.grown.observe(this.ui, { childList: true });
      window.addEventListener('resize', this.again);
      this.ui.addEventListener('pointerover', this.pointed);
      this.ui.addEventListener('pointerleave', this.left);
      this.ui.addEventListener('click', this.clicked);
      this.ui.addEventListener('scroll', this.scrolled, true);
      this.ui.addEventListener('focusin', this.focused);
      this.look();
      return;
    }
    for (const o of [this.grown, this.changed, this.written, this.sized]) o.disconnect();
    window.removeEventListener('resize', this.again);
    this.ui.removeEventListener('pointerover', this.pointed);
    this.ui.removeEventListener('pointerleave', this.left);
    this.ui.removeEventListener('click', this.clicked);
    this.ui.removeEventListener('scroll', this.scrolled, true);
    this.ui.removeEventListener('focusin', this.focused);
    for (const w of this.windows.values()) {
      w.glass.remove();
      w.light.remove();
    }
    for (const root of this.windows.keys()) delete root.dataset.behind;
    this.windows.clear();
    this.seen.clear();
    this.kept.length = 0;
    this.land = null;
    this.stop();
    this.front = null;
    this.page.classList.remove('rim-alone', 'rim-beside', 'rim-soft', 'rim-dark');
  }

  /** The switches changed: what is up is looked at again. */
  refresh(): void {
    this.look();
  }

  /** The colours changed: everything drawn in them is drawn again, the ground first, which the windows' glass is drawn from. */
  themed(): void {
    this.inks = null;
    this.land = null;
    if (!this.on) return;
    if ([...this.windows.values()].some((w) => w.shown)) this.landNow();
    this.look();
  }

  /** What is up, for the console. */
  report(): { on: boolean; up: string[]; behind: string[]; light: number | null; ground: string; picturesMb: number } {
    const all = [...this.windows.values()];
    const up = all.filter((w) => w.shown);
    const held = [this.land, ...all.flatMap((w) => [w.glass, w.light])].reduce((sum, c) => sum + (c ? c.width * c.height * 4 : 0), 0);
    return {
      on: this.on,
      up: up.map((w) => w.root.id || w.root.className),
      behind: up.map((w) => w.behind),
      light: this.front ? Math.round(this.lit.at) : null,
      ground: this.landAt.real ? this.landAt.world : 'made up',
      picturesMb: Number((held / 1e6).toFixed(1)),
    };
  }

  // ---- which windows are up, and putting each one's picture under it -------------------------------------------------------

  private windowOf(el: HTMLElement): Framed | undefined {
    for (const w of this.windows.values()) if (w.panel === el || w.root === el) return w;
    return undefined;
  }

  private readonly again = (): void => this.look();

  /** Dress whatever has come up and undress whatever has gone. It runs before the page is painted, so nothing arrives late. */
  private look(): void {
    if (!this.on) return;
    for (const child of this.ui.children) {
      if (!(child instanceof HTMLElement) || this.seen.has(child)) continue;
      const kind = PANELS.find(([root]) => child.matches(root));
      const panel = kind && child.querySelector<HTMLElement>(kind[1]);
      if (!panel) continue;
      this.seen.add(child);
      const glass = document.createElement('canvas');
      const light = document.createElement('canvas');
      glass.className = 'rim-glass';
      light.className = 'rim-light';
      for (const c of [glass, light]) {
        c.hidden = true;
        c.setAttribute('aria-hidden', 'true');
      }
      panel.before(glass);
      panel.after(light);
      // Nothing held until it is first shown (a canvas is made 300 by 150).
      glass.width = light.width = 0;
      this.windows.set(child, { root: child, panel, glass, light, key: '', height: 0, shown: false, behind: 'soft' });
      const watch = { attributes: true, attributeFilter: ['class', 'hidden', 'style'] };
      this.changed.observe(child, watch);
      if (panel !== child) this.changed.observe(panel, watch);
      this.sized.observe(panel);
    }
    let soft = false;
    let alone = false;
    let beside = false;
    let any = false;
    for (const w of this.windows.values()) {
      // The character creator is laid along the edges of the place it looks out on and has no glass of its own; and the card for
      // falling is always on the page, seen only while it wears `on`.
      const up = w.root.isConnected && !w.root.classList.contains('creation') && (w.root.id !== 'death' || w.root.classList.contains('on')) && w.panel.checkVisibility({ visibilityProperty: true });
      if (up !== w.shown) {
        w.shown = up;
        w.glass.hidden = w.light.hidden = !up;
        const at = this.kept.indexOf(w);
        if (at >= 0) this.kept.splice(at, 1);
        if (up) {
          this.painted = true;
          this.landNow();
          this.echo(w.root);
          this.written.observe(w.root, { childList: true, subtree: true });
        } else this.keep(w);
      }
      if (!up) continue;
      // The card for falling is a small thing over the world, which goes on round it as it was, the display with it.
      const card = w.root.id === 'death';
      w.behind = card || w.root.matches(CLEAR) ? 'clear' : w.root.matches(DIM) ? 'dim' : 'soft';
      w.root.dataset.behind = w.behind;
      this.place(w);
      any = true;
      soft ||= w.behind === 'soft';
      if (w.root.matches(BESIDE)) beside = true;
      else alone ||= !card && !w.root.matches(SHOWS_DISPLAY);
    }
    this.page.classList.toggle('rim-alone', alone);
    this.page.classList.toggle('rim-beside', beside && !alone);
    this.page.classList.toggle('rim-soft', soft && this.soften);
    this.page.classList.toggle('rim-dark', soft && !this.soften);
    if (any || this.front) this.settle();
  }

  /** A window has been shut: it keeps its picture while it is one of the last, and the one it pushes out gives its own back. */
  private keep(w: Framed): void {
    this.kept.push(w);
    if (this.kept.length <= KEPT) return;
    const out = this.kept.shift()!;
    out.glass.width = out.light.width = 0;
    out.key = '';
  }

  /** A window's picture and its light put exactly where the window is, and drawn again where it is another size. */
  private place(w: Framed): void {
    const box = w.panel.getBoundingClientRect();
    const from = (w.glass.offsetParent ?? this.ui).getBoundingClientRect();
    const wide = Math.round(box.width);
    const high = Math.round(box.height);
    if (wide < 60 || high < 40) return;
    w.glass.style.left = `${box.left - from.left - OVER}px`;
    w.glass.style.top = `${box.top - from.top - OVER}px`;
    w.light.style.left = `${box.left - from.left - STRIP.out}px`;
    w.light.style.top = `${box.top - from.top}px`;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const key = `${this.themeNow()}|${this.landDrawn}|${w.behind}|${wide}|${high}|${sharp}`;
    if (w.key !== key) {
      w.key = key;
      w.glass.style.zIndex = getComputedStyle(w.panel).zIndex;
      w.glass.width = Math.ceil((wide + 2 * OVER) * sharp);
      w.glass.height = Math.ceil((high + 2 * OVER) * sharp);
      w.glass.style.width = `${wide + 2 * OVER}px`;
      w.glass.style.height = `${high + 2 * OVER}px`;
      w.light.width = (STRIP.out + STRIP.in) * sharp;
      w.light.height = high * sharp;
      w.light.style.width = `${STRIP.out + STRIP.in}px`;
      w.light.style.height = `${high}px`;
      this.drawGlass(pen(w.glass), wide, high, sharp, w.behind);
    }
    if (w.height !== high) {
      if (this.front === w && w.height) this.lit.at *= high / w.height;
      w.height = high;
      if (this.front === w) {
        this.lit.to = this.aim() ?? onRim(this.lit.to, high);
        this.lit.at = onRim(this.lit.at, high);
      }
    }
    if (this.front === w) this.drawLight();
  }

  /** Each heading written once more under itself (`windows.css` draws it from `data-echo`). */
  private echo(root: HTMLElement): void {
    for (const h of root.querySelectorAll<HTMLElement>(ECHOED)) {
      const words = (h.textContent ?? '').trim();
      if (h.dataset.echo !== words) h.dataset.echo = words;
    }
  }

  // ---- the glass -----------------------------------------------------------------------------------------------------------

  private themeNow(): string {
    if (!this.inks) {
      const style = getComputedStyle(this.page);
      const probe = pen(sheet(1, 1));
      const read = (name: string): Rgb => {
        probe.fillStyle = '#000000';
        probe.fillStyle = style.getPropertyValue(name).trim();
        const s = String(probe.fillStyle);
        if (s[0] === '#') return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as unknown as Rgb;
        return (s.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number) as unknown as Rgb;
      };
      this.inks = { accent: read('--accent'), ink: read('--ink'), dark: read('--void') };
      this.theme = Object.values(this.inks).join('/');
    }
    return this.theme;
  }

  /** Dark glass clearing a little at its head and foot, the ground far down in it, and one line either side turning in at its ends. */
  private drawGlass(g: CanvasRenderingContext2D, w: number, h: number, s: number, behind: Behind): void {
    const { accent, ink, dark } = this.inks!;
    const rim = rimOf(h);
    const left = OVER;
    const right = OVER + w;
    const wide = w + 2 * OVER;
    const tall = h + 2 * OVER;
    const N = 48;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, wide, tall);
    g.save();
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const y = (h * i) / N;
      if (i) g.lineTo(right + rim.out(y), OVER + y);
      else g.moveTo(right + rim.out(y), OVER + y);
    }
    for (let i = N; i >= 0; i--) {
      const y = (h * i) / N;
      g.lineTo(left - rim.out(y), OVER + y);
    }
    g.closePath();
    g.clip();
    g.fillStyle = wash(dark, behind !== 'soft' ? GLASS.clear : w < 640 && h < 560 ? GLASS.small : GLASS.soft);
    g.fillRect(0, 0, wide, tall);
    const glow = (from: number, to: number, stops: readonly (readonly [number, number])[]): void => {
      const across = g.createLinearGradient(from, 0, to, 0);
      for (const [at, a] of stops) across.addColorStop(at, wash(accent, a));
      g.fillStyle = across;
      g.fillRect(0, 0, wide, tall);
    };
    glow(left - rim.sag, left + w * 0.46, [[0, 0.17], [0.12, 0.08], [0.5, 0.028], [1, 0]]);
    glow(right + rim.sag, left + w * 0.74, [[0, 0.1], [0.3, 0.03], [1, 0]]);
    // The ground along the foot, as much of its picture as this window is wide.
    const land = this.land!;
    const scale = Math.max(0.55, Math.min(1.25, w / SHEET.w));
    const deep = Math.min(h * 0.62, SHEET.h * scale);
    const cut = Math.min(SHEET.w, (w + 2 * rim.sag) / scale);
    const k = land.width / SHEET.w;
    g.drawImage(land, ((SHEET.w - cut) / 2) * k, (SHEET.h - deep / scale) * k, cut * k, (deep / scale) * k, left - rim.sag, OVER + h - deep, w + 2 * rim.sag, deep);
    const clear = g.createLinearGradient(0, OVER, 0, OVER + h);
    // (Over a world left sharp it clears in less than half the way: the heading and the tabs stand in that part of it.)
    const end = Math.min(0.16, (behind === 'soft' ? 34 : 14) / h);
    clear.addColorStop(0, 'rgba(0, 0, 0, 0.12)');
    clear.addColorStop(end, 'rgba(0, 0, 0, 1)');
    clear.addColorStop(1 - end, 'rgba(0, 0, 0, 1)');
    clear.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = clear;
    g.fillRect(0, 0, wide, tall);
    g.restore();
    // The line: the left one the brighter, a hair of light just inside each, and a short run in along the head and the foot.
    for (const side of [-1, 1]) {
      const m = side < 0 ? 1 : 0.7;
      const x = (y: number, out = 0): number => (side < 0 ? left - rim.out(y) - out : right + rim.out(y) + out);
      const line = (out: number, from: number, to: number): void => {
        g.beginPath();
        for (let i = from; i <= to; i++) {
          const y = (h * i) / N;
          if (i > from) g.lineTo(x(y, out), OVER + y);
          else g.moveTo(x(y, out), OVER + y);
        }
        g.stroke();
      };
      const down = g.createLinearGradient(0, OVER, 0, OVER + h);
      for (const [at, a] of [[0, 0.2], [0.14, 0.5], [0.86, 0.5], [1, 0.2]]) down.addColorStop(at, wash(accent, a * m));
      g.strokeStyle = down;
      g.lineWidth = 1;
      line(0, 0, N);
      g.strokeStyle = wash(ink, side < 0 ? 0.16 : 0.09);
      g.lineWidth = 1 / s;
      line(-1.4, 2, N - 2);
      for (const y of [0, h]) {
        const run = Math.min(h > 300 ? 260 : 90, w * 0.3);
        const inward = g.createLinearGradient(x(y), 0, x(y) - side * run, 0);
        inward.addColorStop(0, wash(accent, 0.34 * m));
        inward.addColorStop(1, wash(accent, 0));
        g.fillStyle = inward;
        g.fillRect(Math.min(x(y), x(y) - side * run), OVER + y - 0.5, run, 1);
      }
    }
  }

  // ---- the ground under you ------------------------------------------------------------------------------------------------

  /**
   * The ground's picture, looked at as a window comes up: the one there is, unless you have gone some way or come to another
   * world since it was drawn. The made-up hills, which stand in where the real ground is not there to read (in a dungeon, or while
   * it is still being made), are kept the same way, and the ground is asked for again only after some seconds.
   */
  private landNow(): void {
    const here = this.ground?.where() ?? null;
    const was = this.landAt;
    const gone = here ? was.world !== here.world || Math.hypot(here.x - was.x, here.z - was.z) > GROUND_AGAIN : was.world !== '';
    const again = here !== null && !was.real && performance.now() - was.when > HILLS_AGAIN * 1000;
    if (this.land && !gone && !again) return;
    this.themeNow();
    this.landDrawn++;
    this.land = this.drawLand(Math.min(1.5, window.devicePixelRatio || 1), here);
  }

  /** Draw the ground now rather than at the first window: for a moment nobody would see it in, behind a loading screen. */
  warm(): void {
    if (this.on) this.landNow();
  }

  /** Whether the look is on and no window of it has been on the screen yet, nor behind one. */
  get unshown(): boolean {
    return this.on && !this.painted;
  }

  /**
   * Show these windows for a few frames where nobody sees them: behind a loading screen that is all but opaque (`LoadingScreen.thin`).
   * The browser makes the programs it paints with the first time it paints a thing, and the glass, its edge, a softened world and a
   * window's letters and pictures are many new ones at once. To the game the windows stay shut, `hidden` and all; they are only laid
   * out and painted.
   */
  async rehearse(roots: readonly HTMLElement[]): Promise<void> {
    if (!this.unshown) return;
    for (const r of roots) r.classList.add('rim-try');
    try {
      // Each frame asked for waits until the one before it has been painted. A tab that is not looked at paints none, so the clock ends it too.
      const until = performance.now() + REHEARSAL.most;
      for (let i = 0; i < REHEARSAL.frames && performance.now() < until; i++) {
        await new Promise<void>((next) => {
          const late = window.setTimeout(next, REHEARSAL.most);
          window.requestAnimationFrame(() => {
            window.clearTimeout(late);
            next();
          });
        });
      }
    } finally {
      for (const r of roots) r.classList.remove('rim-try');
    }
  }

  /**
   * The land ahead of you seen from above and behind, lit by its slopes and lined by its heights, every fifth line heavier and a
   * few of them numbered. It is read from what the world already holds and never makes any; where a fifth or more of it is not
   * there to read it is the made-up hills instead. Six thousand squares on a small canvas: a few milliseconds, at a window's
   * opening and only after you have gone some way.
   */
  private drawLand(s: number, here: { x: number; z: number; heading: number; world: string } | null): HTMLCanvasElement {
    const { accent } = this.inks!;
    const { w, h, across, deep } = SHEET;
    const { near, far, up, stretch } = VIEW;
    const turn = here?.heading ?? 1.8;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const focal = (h * 1.14 * near) / up;
    const cols = across + 1;
    const n = cols * (deep + 1);
    const high = new Float32Array(n);
    const depth = new Float32Array(deep + 1);
    let missing = 0;
    const readAll = (ground: (x: number, z: number) => number | null, x0: number, z0: number): void => {
      missing = 0;
      for (let j = 0; j <= deep; j++) {
        const z = (depth[j] = far * (near / far) ** (j / deep));
        const half = ((w * 0.56) / focal) * z;
        for (let i = 0; i <= across; i++) {
          const side = (i / across - 0.5) * 2 * half;
          // The game's own frame: a heading of nought looks along +z, and your right hand is then at -x.
          const v = ground(x0 - side * cos + z * sin, z0 + side * sin + z * cos);
          if (v === null) missing++;
          // What is not there stands level with its neighbour, which reads as flat and never as a cliff.
          high[j * cols + i] = v ?? (i ? high[j * cols + i - 1] : j ? high[(j - 1) * cols] : 0);
        }
      }
    };
    if (here) readAll((x, z) => this.ground!.height(x, z), here.x, here.z);
    const real = here !== null && missing <= n * 0.2;
    this.landAt = { x: here?.x ?? 0, z: here?.z ?? 0, world: here?.world ?? '', real, when: performance.now() };
    if (!real) readAll(madeGround, 640, 1480);
    let low = Infinity;
    let top = -Infinity;
    for (const v of high) {
      low = Math.min(low, v);
      top = Math.max(top, v);
    }
    const base = high[deep * cols + (across >> 1)];
    const gap = lineStep(top - low);
    const px = new Float32Array(n);
    const py = new Float32Array(n);
    for (let j = 0; j <= deep; j++) {
      const half = ((w * 0.56) / focal) * depth[j];
      for (let i = 0; i <= across; i++) {
        const q = j * cols + i;
        px[q] = w / 2 + (focal * (i / across - 0.5) * 2 * half) / depth[j];
        py[q] = -h * 0.16 + (focal * (up - (high[q] - base) * stretch)) / depth[j];
      }
    }

    const out = sheet(w * s, h * s);
    const g = pen(out);
    g.scale(s, s);
    // The light on its slopes goes down small and comes up blurred, so no square of it shows.
    const small = 0.25;
    const soft = sheet(w * small, h * small);
    const shade = pen(soft);
    shade.scale(small, small);
    // Gathered by how strong each is, in a few steps, and laid down a step at a time: thousands of squares in two dozen strokes
    // of the pen.
    const STEPS = 14;
    const slopes = Array.from({ length: STEPS }, () => new Path2D());
    const levels = Array.from({ length: STEPS }, () => new Path2D());
    const told: { x: number; y: number; a: number; high: number; strong: number }[] = [];
    for (let j = 0; j < deep; j++) {
      const t = j / deep;
      const cell = ((w * 1.12) / focal / across) * depth[j];
      for (let i = 0; i < across; i++) {
        const side = 1 - Math.abs(i / across - 0.5) * 1.5;
        if (side <= 0) continue;
        const a = j * cols + i;
        const q = [a, a + 1, a + cols + 1, a + cols];
        const slope = ((high[q[1]] - high[q[0]]) * stretch) / Math.max(3, cell);
        const fall = ((high[q[3]] - high[q[0]]) * stretch) / Math.max(3, depth[j] - depth[j + 1]);
        const lit = Math.max(0, Math.min(1, 0.42 - slope * 2.1 + fall * 1.1));
        const strong = 0.27 * Math.min(1, t * 2.6) * (1 - 0.35 * t) * side * (0.1 + 0.9 * lit);
        if (strong < 0.006) continue;
        const lay = slopes[Math.min(STEPS - 1, Math.floor((strong / 0.27) * STEPS))];
        lay.moveTo(px[q[0]], py[q[0]]);
        lay.lineTo(px[q[1]] + 0.6, py[q[1]]);
        lay.lineTo(px[q[2]] + 0.6, py[q[2]] + 0.6);
        lay.lineTo(px[q[3]], py[q[3]] + 0.6);
        lay.closePath();
        const least = Math.min(high[q[0]], high[q[1]], high[q[2]], high[q[3]]);
        const most = Math.max(high[q[0]], high[q[1]], high[q[2]], high[q[3]]);
        for (let m = Math.ceil(least / gap); m <= Math.floor(most / gap); m++) {
          const level = m * gap;
          const ends: number[] = [];
          for (let e = 0; e < 4; e++) {
            const p = q[e];
            const r = q[(e + 1) % 4];
            if (high[p] < level === high[r] < level) continue;
            const u = (level - high[p]) / (high[r] - high[p]);
            ends.push(px[p] + (px[r] - px[p]) * u, py[p] + (py[r] - py[p]) * u);
          }
          if (ends.length < 4) continue;
          const [x0, y0, x1, y1] = ends;
          const line = levels[Math.min(STEPS - 1, Math.floor(Math.min(1, t * 2.4) * side * (m % 5 ? 0.34 : 1) * STEPS))];
          line.moveTo(x0, y0);
          line.lineTo(x1, y1);
          const flat = Math.abs(y1 - y0) < Math.abs(x1 - x0) * 0.5;
          if (m % 5 === 0 && flat && t > 0.34 && t < 0.84 && side > 0.4 && told.length < 7 && told.every((o) => Math.hypot(o.x - x0, (o.y - y0) * 2) > 190)) {
            told.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, a: Math.atan2(y1 - y0, x1 - x0), high: level, strong: Math.min(1, side * 1.6) });
          }
        }
      }
    }
    for (let i = 0; i < STEPS; i++) {
      shade.fillStyle = wash(accent, ((i + 0.5) / STEPS) * 0.27 * 0.5);
      shade.fill(slopes[i]);
    }
    g.save();
    g.imageSmoothingQuality = 'high';
    g.filter = `blur(${5 * s}px)`;
    g.drawImage(soft, 0, 0, w, h);
    g.restore();
    g.lineWidth = 0.8;
    for (let i = 0; i < STEPS; i++) {
      g.strokeStyle = wash(accent, ((i + 0.5) / STEPS) * 0.4);
      g.stroke(levels[i]);
    }
    g.font = '500 8.5px "Chakra Petch", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const o of told) {
      g.save();
      g.translate(o.x, o.y);
      g.rotate(Math.abs(o.a) > Math.PI / 2 ? o.a + Math.PI : o.a);
      g.fillStyle = wash(accent, 0.62 * o.strong);
      g.fillText(String(Math.round(o.high)), 0, -5);
      g.restore();
    }
    // Gone by its head, and full at its foot.
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(0.5, 'rgba(0, 0, 0, 0.72)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0.9)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    return out;
  }

  // ---- the light: one number, how far down the edge it is, and the edge says where that is --------------------------------------

  private stop(): void {
    window.cancelAnimationFrame(this.raf);
    window.clearTimeout(this.wait);
    this.raf = 0;
    this.wait = 0;
    this.lit.speed = 0;
  }

  /** The window in front has it, and one just come up has it already lying where it should. */
  private settle(): void {
    let up: Framed | null = null;
    for (const w of this.windows.values()) if (w.shown && w.height > 150) up = w;
    for (const w of this.windows.values()) w.light.style.visibility = w === up ? '' : 'hidden';
    if (up === this.front) return;
    this.front = up;
    this.over = null;
    this.stop();
    if (!up) return;
    this.lit.at = this.lit.to = this.aim() ?? onRim(up.height * 0.64, up.height);
    this.drawLight();
  }

  /** Where it ought to be: level with the thing beside it that you are pointing at, else with what is picked, else where it is. */
  private aim(): number | null {
    const w = this.front;
    if (!w) return null;
    const box = w.panel.getBoundingClientRect();
    const level = (el: Element | undefined): number | null => {
      const b = el?.getBoundingClientRect();
      if (!b || b.height <= 0 || b.height >= box.height * 0.4) return null;
      const y = b.top + b.height / 2 - box.top;
      return y > 0 && y < w.height ? onRim(y, w.height) : null;
    };
    if (this.over?.isConnected && w.panel.contains(this.over)) {
      const y = level(this.over);
      if (y !== null) return y;
    }
    const picked = [...w.panel.querySelectorAll(PICKED)].filter((e) => e.getBoundingClientRect().height > 0);
    return level(picked.find((e) => e.getBoundingClientRect().left < box.left + box.width * 0.3) ?? picked[0]);
  }

  /** Send it there along the edge. It waits a moment first, so sweeping across a window does not drag it about. */
  private send(seconds: number): void {
    window.clearTimeout(this.wait);
    this.wait = window.setTimeout(() => {
      const y = this.aim();
      if (y === null || Math.abs(y - this.lit.to) < 7) return;
      this.lit.to = y;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.lit.at = y;
        this.drawLight();
      } else if (!this.raf) {
        this.last = performance.now();
        this.raf = window.requestAnimationFrame(this.step);
      }
    }, seconds * 1000);
  }

  private readonly step = (now: number): void => {
    const more = glide(this.lit, (now - this.last) / 1000);
    this.last = now;
    this.raf = more ? window.requestAnimationFrame(this.step) : 0;
    this.drawLight();
  };

  private readonly pointed = (e: PointerEvent): void => {
    const w = this.front;
    if (!w || e.buttons) return;
    const el = (e.target as Element).closest(POINTED);
    const box = w.panel.getBoundingClientRect();
    const beside = el && w.panel.contains(el) && el.getBoundingClientRect().left < box.left + Math.min(RIM_TUNE.reach, box.width * RIM_TUNE.reachShare) ? el : null;
    if (beside === this.over) return;
    this.over = beside;
    this.send(beside ? RIM_TUNE.dwell : RIM_TUNE.leave);
  };
  private readonly left = (): void => {
    this.over = null;
    this.send(RIM_TUNE.leave);
  };
  private readonly clicked = (): void => this.send(0.04);
  private readonly scrolled = (): void => this.send(0.06);
  private readonly focused = (e: FocusEvent): void => {
    const el = (e.target as Element).closest(POINTED);
    if (!el?.matches(':focus-visible')) return;
    this.over = el;
    this.send(0);
  };

  /**
   * The light and the part of its scale that it is passing. Both are traced along the edge point by point, so they have the
   * edge's own bend wherever they lie; the scale itself stands still, and the light only shows it.
   */
  private drawLight(): void {
    const w = this.front;
    if (!w || !w.light.width || !this.inks) return;
    const { accent, ink } = this.inks;
    const g = pen(w.light);
    const s = w.light.height / w.height;
    const rim = rimOf(w.height);
    const long = lightLength(w.height);
    const top = this.lit.at - long / 2;
    /** A point `inward` of the edge, square to it, `y` down. */
    const beside = (y: number, inward: number): [number, number] => {
      const a = rim.lean(y);
      return [STRIP.out - rim.out(y) + Math.cos(a) * inward, y - Math.sin(a) * inward];
    };
    const swell = (t: number): number => Math.sin(Math.PI * Math.max(0, Math.min(1, t)));
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, STRIP.out + STRIP.in, w.height);
    g.strokeStyle = wash(accent, 1);
    g.lineWidth = 0.8;
    const gap = RIM_TUNE.scaleStep;
    for (let m = Math.ceil((top - w.height / 2) / gap); ; m++) {
      const y = w.height / 2 + m * gap;
      if (y >= top + long) break;
      const fifth = m % 5 === 0;
      g.globalAlpha = swell((y - top) / long) ** 2 * (fifth ? 0.55 : 0.3);
      g.beginPath();
      g.moveTo(...beside(y, 4));
      g.lineTo(...beside(y, fifth ? 9 : 6.5));
      g.stroke();
    }
    g.globalAlpha = 1;
    const down = g.createLinearGradient(0, top, 0, top + long);
    down.addColorStop(0, wash(accent, 0));
    down.addColorStop(0.3, wash(accent, 0.6));
    down.addColorStop(0.5, wash(ink, 0.82));
    down.addColorStop(0.7, wash(accent, 0.6));
    down.addColorStop(1, wash(accent, 0));
    g.fillStyle = down;
    g.shadowColor = wash(accent, 0.55);
    g.shadowBlur = 5 * s;
    const N = 40;
    const half = RIM_TUNE.lightWide / 2;
    g.beginPath();
    for (let i = 0; i <= N; i++) g.lineTo(...beside(top + (long * i) / N, -half * swell(i / N) ** 0.7));
    for (let i = N; i >= 0; i--) g.lineTo(...beside(top + (long * i) / N, half * swell(i / N) ** 0.7));
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
  }
}
