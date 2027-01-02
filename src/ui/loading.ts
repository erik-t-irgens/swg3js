// The loading screen: the planet's picture, grey and dim, filling in with colour from the left
// as the world streams in (the way Halo's did), with the planet's name, what is being waited
// for, and the percentage. The picture is the game's own loading screen for the planet when the
// converter's `loading` command has pulled it (assets-private/loading/<planet>.png, asked for only
// where that command's own index lists it); without one, a planet drawn from the planet's own sky
// colours over stars, on two canvases shown where the pictures stand, never encoded into an image
// (a readback of the whole canvas, 54 ms the first time).
import type { PlanetDef } from '../data/planets';
import { LOADING_TUNE, opaqueAt } from '../world/loadingTune.ts';
import { loadingPicture } from '../world/packFiles.ts';

/** The longest the screen waits for `lastWork`, ms: it takes about half a second the first time and next to nothing after. */
const LAST_WORK_MOST = 3000;

export class LoadingScreen {
  readonly root: HTMLElement;
  private readonly grey: HTMLImageElement;
  private readonly colour: HTMLImageElement;
  /** The stand-in picture, drawn twice (the grey one and the one filling in), shown in place of the two images. */
  private readonly greyStand: HTMLCanvasElement;
  private readonly colourStand: HTMLCanvasElement;
  /** Whichever of the two colour layers is shown now: the one the reveal's clip is written to. */
  private colourShown: HTMLElement;
  /** Bumped at each world's picture asked for, so an answer that comes after another world's is dropped. */
  private pictureAsk = 0;
  private readonly edge: HTMLElement;
  private readonly title: HTMLElement;
  private readonly what: HTMLElement;
  private readonly blurb: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly pct: HTMLElement;
  /** Where the reveal is asked to be, and where it is drawn; it never goes back, and it glides. */
  private target = 0;
  private shown = 0;
  private raf = 0;
  private visible = false;
  private planetId = '';
  /** When the screen was last shown, and whether it has begun going away: what `opaque` reads. */
  private shownAt = 0;
  private hiding = false;
  /**
   * The wall-clock moment the screen came up (Map-maker II's eighth wave): the loading line is drawn by it, so a line asked
   * again as the destination becomes known (a travel's place, then the spawn worked out once the world is in) is drawn from
   * the same moment and does not flicker between a place's lines.
   */
  lineMoment = 0;
  /**
   * Told of every change the screen makes, with the page's own time: what the last trip's record is kept
   * from (`LoadingLog`, `__debug.loading()`). Nothing by default.
   */
  onChange: ((kind: 'on' | 'what' | 'off', text: string, now: number) => void) | null = null;
  /**
   * Told true as the screen comes up and false the moment it begins to go (before the reveal's glide), which is when the
   * world counts as in play again: the people's loads at once follow it (`screenLoads`, pass 1, wave 8, cut 4).
   */
  onCover: ((covering: boolean) => void) | null = null;
  /**
   * Work for the last moment in which nothing behind the screen can be seen: the world is in, the picture stands filled, and the
   * screen goes once this is done, or has taken `LAST_WORK_MOST`. It is asked for by a journey's own end and never by `quick`. What
   * goes wrong in it is said in the console and keeps nobody waiting.
   */
  lastWork: (() => Promise<void>) | null = null;
  /**
   * The stall watch (`LOADING_TUNE.stallSayMs`): the words under the title as last asked, when they or the bar last moved, when
   * the console was last told of a wait, and the once-a-second timer that looks while the screen is up. A timer rather than
   * the reveal's frames, which a hidden or starved tab does not draw.
   */
  private whatNow = '';
  private movedAt = 0;
  private saidAt = 0;
  private watch = 0;

  /** The page's base address, for the planet's picture. (A field of its own, not a parameter property: node runs the stall's test.) */
  private readonly baseUrl: string;

  constructor(parent: HTMLElement, baseUrl: string) {
    this.baseUrl = baseUrl;
    this.root = document.createElement('div');
    this.root.id = 'loading';
    this.root.innerHTML = `
      <img class="grey" alt="" draggable="false" />
      <img class="colour" alt="" draggable="false" />
      <canvas class="grey" width="1600" height="900" hidden></canvas>
      <canvas class="colour" width="1600" height="900" hidden></canvas>
      <div class="edge"></div>
      <div class="vignette"></div>
      <div class="caption">
        <div class="title"></div>
        <div class="what"></div>
        <div class="blurb"></div>
        <div class="progress"><div class="bar"></div></div>
        <div class="pct">0%</div>
      </div>`;
    parent.appendChild(this.root);
    this.grey = this.root.querySelector<HTMLImageElement>('img.grey')!;
    this.colour = this.root.querySelector<HTMLImageElement>('img.colour')!;
    this.greyStand = this.root.querySelector<HTMLCanvasElement>('canvas.grey')!;
    this.colourStand = this.root.querySelector<HTMLCanvasElement>('canvas.colour')!;
    this.colourShown = this.colour;
    this.edge = this.root.querySelector<HTMLElement>('.edge')!;
    this.title = this.root.querySelector<HTMLElement>('.title')!;
    this.what = this.root.querySelector<HTMLElement>('.what')!;
    this.blurb = this.root.querySelector<HTMLElement>('.blurb')!;
    this.bar = this.root.querySelector<HTMLElement>('.bar')!;
    this.pct = this.root.querySelector<HTMLElement>('.pct')!;
    this.colour.addEventListener('error', () => this.fallback());
  }

  get open(): boolean {
    return this.visible;
  }

  /**
   * Whether the screen covers the whole picture now: shown, its half-second fade in over, and not yet going
   * away (`opaqueAt`). Nothing behind it can be seen, so the world need not be drawn every frame
   * (`LOADING_TUNE.drawEveryMs`).
   */
  get opaque(): boolean {
    return opaqueAt(this.visible, this.hiding, this.shownAt, performance.now());
  }

  /** Whether it has begun to go, or gone: the world it covered has been arrived in. */
  get leaving(): boolean {
    return this.hiding;
  }

  /**
   * All but opaque and no more, or opaque again (`#loading.thin`): what stands behind it is painted then, and still not seen. A
   * browser leaves out what lies under something wholly opaque.
   */
  thin(on: boolean): void {
    this.root.classList.toggle('thin', on);
  }

  /** Show the screen for a planet (or none: a starfield), with a title and what is being waited for. */
  show(planet: PlanetDef | null, title: string, what: string): void {
    // A screen already up and covering stays covering; one coming up fades in from here, and draws its loading line by this
    // moment however many times the line is asked again as the destination becomes known.
    if (!this.visible || this.hiding) {
      this.shownAt = performance.now();
      this.lineMoment = Date.now();
    }
    this.visible = true;
    this.hiding = false;
    this.onCover?.(true);
    this.target = 0;
    this.shown = 0;
    this.title.textContent = title.toUpperCase();
    this.what.textContent = what;
    this.whatNow = what;
    this.movedAt = performance.now();
    this.saidAt = 0;
    if (!this.watch) this.watch = window.setInterval(this.watchStall, 1000);
    this.onChange?.('on', title, performance.now());
    this.onChange?.('what', what, performance.now());
    this.blurb.textContent = planet?.description ?? '';
    const id = planet?.id ?? '';
    if (id !== this.planetId) {
      this.planetId = id;
      this.planet = planet;
      const ask = ++this.pictureAsk;
      if (planet) {
        // The picture only where the `loading` command's own index lists one (ten worlds of every one the game has),
        // the stand-in otherwise: every other world's screen asked for a picture that could only miss.
        void loadingPicture(planet, this.baseUrl).then((src) => {
          if (ask !== this.pictureAsk) return;
          if (src) this.showPicture(src);
          else this.fallback();
        });
      } else this.fallback();
    }
    this.draw();
    this.root.classList.add('on');
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  private planet: PlanetDef | null = null;

  /**
   * The line under the picture (Map-maker II's eighth wave: a place of ours's loading line, written once the destination's
   * file is read), in place of the planet's description `show` wrote. Written only when it differs.
   */
  setBlurb(text: string): void {
    if (this.blurb.textContent !== text) this.blurb.textContent = text;
  }

  /** The line under the picture as it stands, for the console. */
  get blurbShown(): string {
    return this.blurb.textContent ?? '';
  }

  /** Whether the screen is up for a planet (by its id): a line worked out for a trip since overtaken is not written. */
  showingPlanet(id: string): boolean {
    return this.visible && !this.hiding && this.planetId === id;
  }

  /** What the wait is on now, under the title. */
  setWhat(what: string): void {
    if (what !== this.whatNow) {
      this.whatNow = what;
      this.movedAt = performance.now();
      this.saidAt = 0;
    }
    this.what.textContent = this.lineNow(performance.now());
    this.onChange?.('what', what, performance.now());
  }

  /** Progress, 0 to 1. A lower value than before is ignored: the reveal never runs backwards. */
  setProgress(p: number): void {
    const was = this.target;
    this.target = Math.max(this.target, Math.min(1, Math.max(0, p)));
    if (this.target > was + 0.001) this.movedAt = performance.now();
  }

  /** How long the screen has stood still, ms: up and not going, with neither its words nor its bar moving; 0 otherwise. */
  stillMs(): number {
    return this.visible && !this.hiding ? performance.now() - this.movedAt : 0;
  }

  /** What the screen says it waits for, as last asked (with none of the stall watch's seconds). */
  get waitingFor(): string {
    return this.whatNow;
  }

  /** The words under the title: as asked, and past `stallSayMs` with nothing moving, how long it has waited on them. */
  private lineNow(now: number): string {
    const ms = now - this.movedAt;
    return ms >= LOADING_TUNE.stallSayMs ? `${this.whatNow}, waiting ${Math.round(ms / 1000)} s` : this.whatNow;
  }

  /**
   * Once a second while the screen is up: past `stallSayMs` with neither the words nor the bar moving, the line says how
   * long it has waited and on what, and the console says it at that interval, so a screen that stands still always names
   * what it waits for.
   */
  private watchStall = (): void => {
    if (!this.visible) {
      window.clearInterval(this.watch);
      this.watch = 0;
      return;
    }
    if (this.hiding) return;
    const now = performance.now();
    const ms = now - this.movedAt;
    if (ms < LOADING_TUNE.stallSayMs) return;
    this.what.textContent = this.lineNow(now);
    if (now - this.saidAt < LOADING_TUNE.stallSayMs) return;
    this.saidAt = now;
    const s = Math.round(ms / 1000);
    console.warn(`loading: ${Math.round(this.target * 100)}%, still waiting for ${this.whatNow} after ${s} s`);
  };

  /**
   * Fill to the end and fade away. `quick` goes at once, without the reveal's glide to the edge and its 180 ms:
   * a race start's short course curtain, which is a moment and not a journey.
   */
  async hide(opts: { quick?: boolean } = {}): Promise<void> {
    this.target = 1;
    this.hiding = true;
    this.onCover?.(false);
    if (!opts.quick) {
      // Let the reveal reach the edge before the screen goes, so the picture is seen whole for a moment.
      const t0 = performance.now();
      while (this.shown < 0.995 && performance.now() - t0 < 900) await new Promise((r) => setTimeout(r, 16));
      const work = this.lastWork?.().catch((err) => console.warn('loading: the last work behind the screen', err));
      await Promise.all([new Promise((r) => setTimeout(r, 180)), Promise.race([work, new Promise((r) => setTimeout(r, LAST_WORK_MOST))])]);
    } else {
      this.shown = 1;
      this.draw();
    }
    this.visible = false;
    this.root.classList.remove('on');
    this.onChange?.('off', '', performance.now());
  }

  private tick = (): void => {
    this.raf = 0;
    if (!this.visible) return;
    // A glide toward the target: quick when far, settling when near, and a slow creep while
    // nothing reports, so a long wait still looks alive.
    const gap = this.target - this.shown;
    this.shown += gap * 0.08 + (gap > 0 ? 0.0004 : 0);
    if (this.shown > this.target) this.shown = this.target;
    this.draw();
    this.raf = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    const p = this.shown;
    const right = (1 - p) * 100;
    this.colourShown.style.clipPath = `inset(0 ${right}% 0 0)`;
    this.edge.style.left = `${p * 100}%`;
    this.edge.style.opacity = p > 0.002 && p < 0.998 ? '1' : '0';
    this.bar.style.width = `${p * 100}%`;
    this.pct.textContent = `${Math.round(p * 100)}%`;
  }

  /** The game's own picture for the planet, in both layers, with the stand-in's canvases put away. */
  private showPicture(src: string): void {
    this.grey.src = src;
    this.colour.src = src;
    this.showLayers(false);
  }

  /** Which pair stands: the two images, or the two canvases of the stand-in. The reveal's clip follows the shown one. */
  private showLayers(standIn: boolean): void {
    this.grey.hidden = standIn;
    this.colour.hidden = standIn;
    this.greyStand.hidden = !standIn;
    this.colourStand.hidden = !standIn;
    this.colourShown = standIn ? this.colourStand : this.colour;
    this.draw();
  }

  /**
   * No picture for the planet: draw one from its sky, a world hanging in the dark, on the two canvases themselves (the
   * same picture twice, each drawn from the same seed), which stand where the images would. Encoding it into an image
   * for the two `<img>`s read the whole canvas back first, 54 ms the first time.
   */
  private fallback(): void {
    const greyCtx = this.greyStand.getContext('2d');
    const colourCtx = this.colourStand.getContext('2d');
    if (!greyCtx || !colourCtx) return;
    this.paintStandIn(greyCtx, this.greyStand.width, this.greyStand.height);
    this.paintStandIn(colourCtx, this.colourStand.width, this.colourStand.height);
    this.showLayers(true);
  }

  /** The picture this screen would show for a planet, for the character screen to stand somebody in front of. */
  async pictureOf(planet: PlanetDef | null): Promise<CanvasImageSource> {
    const src = planet ? await loadingPicture(planet, this.baseUrl) : null;
    if (src) {
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
        return img;
      } catch {
        // A picture that will not come is the stand-in, as it is on the screen itself.
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = this.greyStand.width;
    canvas.height = this.greyStand.height;
    this.paintStandIn(canvas.getContext('2d')!, canvas.width, canvas.height, planet);
    return canvas;
  }

  /** The stand-in picture of a planet, the one now shown where none is named, drawn into one canvas. */
  private paintStandIn(ctx: CanvasRenderingContext2D, w: number, h: number, planet = this.planet): void {
    const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = '#04070d';
    ctx.fillRect(0, 0, w, h);
    // Stars, seeded by the planet so the same sky comes back for it.
    let seed = (planet?.seed ?? 7) * 7919 + 13;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = rnd() * 1.4 + 0.2;
      ctx.globalAlpha = 0.35 + rnd() * 0.65;
      ctx.fillStyle = rnd() < 0.15 ? '#bcd3ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The planet: lit from the upper left in its own sky and ground colours, its far side dark.
    const sky = planet?.sky;
    const light = sky ? hex(sky.horizon) : '#c9d6e6';
    const mid = planet ? hex(planet.palette.mid) : '#6c8aa8';
    const deep = planet ? hex(planet.palette.slope) : '#2a3d55';
    const cx = w * 0.62;
    const cy = h * 0.58;
    const R = h * 0.42;
    const glow = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.12);
    glow.addColorStop(0, sky ? `${hex(sky.top)}88` : '#88aaff66');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.45, R * 0.1, cx, cy, R);
    body.addColorStop(0, light);
    body.addColorStop(0.45, mid);
    body.addColorStop(0.8, deep);
    body.addColorStop(1, '#05080c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    // A band or two of weather, the same colour lighter, for the eye to catch.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      const y = cy - R + (i + 0.7) * (R * 2) / 6 + (rnd() - 0.5) * 30;
      ctx.beginPath();
      ctx.ellipse(cx, y, R * (0.7 + rnd() * 0.35), 6 + rnd() * 16, (rnd() - 0.5) * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
