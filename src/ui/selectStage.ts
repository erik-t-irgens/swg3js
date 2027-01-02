// What a character stands in front of and on while you choose one, in the glass look: the picture of the world they are on, the
// very one the loading screen brings up when you press Play, dimmed until the words over it read easily; and under their feet
// the round map's own plate lying down, its two strokes thinning away as health and stamina do round the map. While somebody is
// being brought in, one stroke runs round it.
//
// It is one canvas behind the page, drawn again when somebody else is chosen, when the page changes size and when the colours
// do. The running stroke has a small one of its own over the plate and is all that is drawn in frames, only while it runs. Both
// and the pictures are given back as the page goes.

export interface Standing {
  /** Which world, for the picture and for saying nothing twice; '' for an empty slot. */
  world: string;
  /** The words under their feet: the world's name, and where on it. */
  name: string;
  at: string;
}

const TAU = Math.PI * 2;
/** How far the plate lies down; how wide its strokes are at their thick end, in pixels, and how far out their light goes. */
const LIE = 0.225;
const STROKE = { wide: 9, glow: 7 };

interface Inks {
  accent: string;
  ink: string;
  dark: string;
}
const wash = (c: string, a: number): string => `color-mix(in srgb, ${c} ${(a * 100).toFixed(1)}%, transparent)`;

export class SelectStage {
  /** The picture of a world by its id, from the loading screen; null where there is none. */
  picture: (world: string) => Promise<CanvasImageSource | null> = async () => null;
  private readonly back = document.createElement('canvas');
  private readonly run = document.createElement('canvas');
  private readonly under = document.createElement('div');
  private readonly page: HTMLElement;
  private readonly figure: HTMLElement;
  private readonly pictures = new Map<string, CanvasImageSource | null>();
  private now: Standing = { world: '', name: '', at: '' };
  private busy = false;
  private raf = 0;
  private from = 0;
  /** Where the plate was last drawn on the page, its half across, in which colours and how sharp: what the running stroke goes by. */
  private plateAt = { x: 0, y: 0, r: 0, s: 1, inks: { accent: '', ink: '', dark: '' } as Inks };

  constructor(page: HTMLElement, figure: HTMLElement) {
    this.page = page;
    this.figure = figure;
    this.back.className = 'cs-back';
    this.run.className = 'cs-run';
    for (const c of [this.back, this.run]) {
      c.width = c.height = 0;
      c.setAttribute('aria-hidden', 'true');
    }
    page.prepend(this.back, this.run);
    this.under.className = 'cs-under';
    this.under.innerHTML = '<b></b><span></span>';
    figure.after(this.under);
    new ResizeObserver(() => this.draw()).observe(figure);
  }

  /** Who stands there, or nobody, and whether they are still being brought in. */
  show(who: Standing | null, busy: boolean): void {
    const now = who ?? { world: '', name: '', at: '' };
    const same = now.world === this.now.world && now.name === this.now.name && now.at === this.now.at;
    if (same && busy === this.busy && this.back.width) return;
    this.now = now;
    if (busy && !this.busy) this.from = performance.now();
    this.busy = busy;
    const [name, at] = [...this.under.children] as HTMLElement[];
    name.textContent = now.name;
    name.dataset.echo = now.name;
    at.textContent = now.at;
    this.draw();
  }

  /** The page has gone: its canvases and its pictures, a screen's worth each, are given back. */
  release(): void {
    window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.busy = false;
    this.back.width = this.run.width = 0;
    this.pictures.clear();
  }

  /** The picture of whoever is chosen's world, asked for once. */
  private ask(world: string): void {
    if (this.pictures.has(world)) return;
    this.pictures.set(world, null);
    void this.picture(world)
      .catch(() => null)
      .then((p) => {
        // Given back meanwhile: it is asked for again when the page is.
        if (!this.pictures.has(world)) return;
        this.pictures.set(world, p);
        if (this.now.world === world) this.draw();
      });
  }

  /** All of it, once; while somebody is on the way the stroke then runs by itself. It does nothing off the screen or in the plain look. */
  draw(): void {
    window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.run.width = 0;
    const w = this.page.clientWidth;
    const h = this.page.clientHeight;
    if (!w || !h || !document.documentElement.classList.contains('rim')) return;
    this.ask(this.now.world);
    const s = Math.min(2, window.devicePixelRatio || 1);
    if (this.back.width !== Math.round(w * s) || this.back.height !== Math.round(h * s)) {
      this.back.width = Math.round(w * s);
      this.back.height = Math.round(h * s);
    }
    const g = this.back.getContext('2d')!;
    const style = getComputedStyle(document.documentElement);
    const ink = (name: string) => style.getPropertyValue(name).trim();
    const inks: Inks = { accent: ink('--accent'), ink: ink('--ink'), dark: ink('--void') };
    const dark = inks.dark;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.fillStyle = dark;
    g.fillRect(0, 0, w, h);
    const p = this.pictures.get(this.now.world) as (CanvasImageSource & { width: number; height: number }) | null | undefined;
    if (p) {
      const k = Math.max(w / p.width, h / p.height);
      g.drawImage(p, (w - p.width * k) / 2, (h - p.height * k) / 2, p.width * k, p.height * k);
    }
    // Dark at the sides and along the foot, where the words are.
    const across = g.createLinearGradient(0, 0, w, 0);
    for (const [at, a] of [[0, 0.94], [0.3, 0.5], [0.5, 0.34], [0.7, 0.56], [1, 0.92]]) across.addColorStop(at, wash(dark, a));
    g.fillStyle = across;
    g.fillRect(0, 0, w, h);
    const down = g.createLinearGradient(0, 0, 0, h);
    for (const [at, a] of [[0, 0.5], [0.25, 0], [0.7, 0.1], [1, 0.9]]) down.addColorStop(at, wash(dark, a));
    g.fillStyle = down;
    g.fillRect(0, 0, w, h);

    const on = this.page.getBoundingClientRect();
    const box = this.figure.getBoundingClientRect();
    const x = box.left - on.left + box.width / 2;
    const y = box.bottom - on.top - box.height * 0.052;
    const r = Math.max(1, Math.min(box.width * 0.4, box.height * 0.42));
    this.plateAt = { x, y, r, s, inks };
    const runs = this.busy && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.plate(g, x, y, r, inks);
    if (!this.busy) {
      this.stroke(g, x, y, r, Math.PI * 0.55, Math.PI * 1.16, STROKE.wide, inks.ink, inks.accent);
      this.stroke(g, x, y, r, Math.PI * 1.84, Math.PI * 1.28, 6, inks.accent, inks.accent);
    } else if (!runs) this.stroke(g, x, y, r, 0, 1.5, STROKE.wide, inks.ink, inks.accent);
    if (runs) this.turn();
  }

  /** The one stroke that runs round the plate while somebody is brought in, on a canvas no larger than the plate. */
  private readonly turn = (): void => {
    const { x, y, r, s, inks } = this.plateAt;
    const half = Math.ceil(r * 1.03 + STROKE.wide + 2 * STROKE.glow);
    const high = Math.ceil((r * 1.03 + STROKE.wide) * LIE + 2 * STROKE.glow);
    const c = this.run;
    if (!c.width) {
      c.width = Math.round(2 * half * s);
      c.height = Math.round(2 * high * s);
      c.style.left = `${x - half}px`;
      c.style.top = `${y - high}px`;
      c.style.width = `${2 * half}px`;
      c.style.height = `${2 * high}px`;
    }
    const g = c.getContext('2d')!;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, 2 * half, 2 * high);
    const a = ((performance.now() - this.from) / 1000) * 3.2;
    this.stroke(g, half, high, r, a, a + 1.5, STROKE.wide, inks.ink, inks.accent);
    this.raf = window.requestAnimationFrame(this.turn);
  };

  /** The plate they stand on, `r` across its half and lying down. */
  private plate(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: Inks): void {
    const light = this.now.world ? 1 : 0.5;
    const at = (a: number, k: number): [number, number] => [x + Math.sin(a) * r * k, y - Math.cos(a) * r * k * LIE];
    g.save();
    g.save();
    g.translate(x, y);
    g.scale(1, LIE);
    const pool = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.02);
    pool.addColorStop(0, wash(c.accent, 0.3 * light));
    pool.addColorStop(0.45, wash(c.accent, 0.13 * light));
    pool.addColorStop(0.97, wash(c.dark, 0.5));
    pool.addColorStop(1, wash(c.dark, 0));
    g.fillStyle = pool;
    g.beginPath();
    g.arc(0, 0, r * 1.02, 0, TAU);
    g.fill();
    g.restore();
    g.lineWidth = 1;
    for (const [k, a] of [[0.985, 0.62], [0.66, 0.16], [0.34, 0.16]]) {
      g.strokeStyle = wash(c.accent, a);
      g.beginPath();
      g.ellipse(x, y, r * k, r * k * LIE, 0, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const sixth = i % 6 === 0;
      g.strokeStyle = wash(c.accent, sixth ? 0.7 : 0.34);
      g.beginPath();
      g.moveTo(...at(a, sixth ? 0.9 : 0.945));
      g.lineTo(...at(a, 0.985));
      g.stroke();
    }
    g.restore();
  }

  /** A stroke along the plate's edge that thins away from one end of its length to the other. */
  private stroke(g: CanvasRenderingContext2D, x: number, y: number, r: number, from: number, to: number, wide: number, colour: string, glow: string): void {
    const n = 46;
    const to2 = (i: number, k: number): void => {
      const a = from + ((to - from) * i) / n;
      g.lineTo(x + Math.sin(a) * r * k, y - Math.cos(a) * r * k * LIE);
    };
    g.save();
    g.shadowColor = glow;
    g.shadowBlur = STROKE.glow;
    g.fillStyle = colour;
    g.beginPath();
    for (let i = 0; i <= n; i++) to2(i, 1.03 + (wide / r) * (i / n) ** 0.75);
    for (let i = n; i >= 0; i--) to2(i, 1.03);
    g.fill();
    g.restore();
  }
}
