// The clouds' pass drawn in node at any size the give-way asks for (`cloudSize.test.ts`): the game's own `GpuCloudPass`, its frame, its
// targets and its lanes, over a stand-in for the card that keeps every target's texels, draws into a target's viewport as WebGPU does
// (three's `WebGPUBackend`: rows from the top, a clear of the whole target whatever the viewport or the scissor), and runs the resolve,
// the motion and the composite's read from `cloudResolve.ts`' own lines (`resolveRun.ts`' `graphsOf`). Only the march is stood in for:
// each ray's place is the march's own lines', and what it meets is a cloud known everywhere, a smooth pattern on a sphere of `CLOUD_M`
// metres about the world's middle, so what any pixel should show at any size and from any camera is worked, not drawn. A post stands on
// the screen in front of it (a cockpit's frame, riding with the camera), so every size has a silhouette to keep.
//
// What a read finds outside the part of a target its picture was drawn into is counted (`Card.outside`) and is `POISON`, never what a
// cleared texel holds.
//
// Not a test itself. Plain type stripping.
import * as THREE from 'three';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_FEED, setCloudsOn } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_RU, historyUvInto } from '../../../src/sky/clouds/cloudResolve.ts';
import { sightAt } from '../../../src/sky/clouds/cloudSight.ts';
import { DYN_IN, DYN_STATE } from '../../../src/sky/clouds/cloudDyn.ts';
import { KITS, RESOLVE_TEXT, graphsOf, kept, tapsRunner, type Graphs, type Pic, type TapsOut, type Tex } from './resolveRun.ts';
import { graphSlice, standInMakers, type Nd } from './marchWalk.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** How far the cloud stands from the world's middle, metres. */
export const CLOUD_M = 6000;
/** What a texel outside a picture's part reads as. */
export const POISON = 777;
const KIT = KITS[0];

/** The cloud in the direction `(x, y, z)` from the world's middle (a unit vector): its light and what gets through. */
export function cloudAt(x: number, y: number, z: number): number[] {
  const a = Math.atan2(x, -z);
  const b = Math.asin(y);
  return [1 + 0.45 * Math.sin(4.3 * a + 0.5) * Math.cos(3.7 * b), 1.2 + 0.4 * Math.cos(3.9 * a - 2.9 * b), 0.9 + 0.35 * Math.sin(2.7 * a + 4.4 * b), 0.5 + 0.3 * Math.sin(3.3 * a - 3.8 * b + 0.8)];
}

/** One texture's texels as the card keeps them, and the part of them its picture was last drawn into. */
interface Kept extends Pic {
  partW: number;
  partH: number;
}

/** A march module, today's or one with a fault planted, driven by the pass's own frame over the stand-in card. */
export class Rig {
  readonly M: Any;
  readonly pass: Any;
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  readonly ctx: Any;
  readonly canvas: { clientWidth: number; clientHeight: number };
  /** Reads outside a picture's part since last asked, and by which draw. */
  outside = 0;
  outsideBy = '';
  /** How many times a target was made again (three disposes a target it resizes). */
  made = 0;
  /** The draws of the last frame, by name and by the target's part. */
  drew: string[] = [];
  /** Throws at the named draw while set. */
  failAt = '';
  /** Draws noted and nothing drawn (what the pass asks for, over many frames). */
  dry = false;
  /** Each marched ray's trace pixel over the frames since last cleared. */
  marched: number[][] = [];
  /** A ray's light moved by this, at a trace pixel and a frame (a march's own grain); none. */
  grain: ((x: number, y: number, frame: number) => number) | null = null;
  readonly r: Any;
  private readonly pics = new Map<THREE.Texture, Kept>();
  private readonly target: THREE.RenderTarget;
  private readonly depth: THREE.DepthTexture;
  private readonly input: Any;
  private readonly output: Any;
  private into: Any = null;
  private drawing = '';
  private readonly G: Graphs;
  private readonly placeOf: (u: number, v: number) => { tp: number[]; st: number[] };

  constructor(M: Any, w: number, h: number, resolveText = RESOLVE_TEXT) {
    this.M = M;
    this.canvas = { clientWidth: w, clientHeight: h };
    this.depth = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.target = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: this.depth, count: 3 });
    this.target.texture.name = 'fx.scene';
    markMotionTarget(this.target);
    markSeeTarget(this.target);
    this.input = { width: w, height: h, texture: new THREE.Texture() };
    this.output = { width: w, height: h, texture: new THREE.Texture() };
    this.home();
    this.G = graphsOf(resolveText, KIT, (t) => this.texOf(t));
    // The march's own lines from the screen's place to the ray's (`cloudMarch.ts`' `tq`, `tp` and `st`).
    const lines = graphSlice('const quarter = RU.x.greaterThan(0.5);', "const tp = select(quarter, tq.mul(4).add(QS.zw), tq);") + '\n' + graphSlice('const st = sightAt(tp, TR.xy)', ".toVar('swgCloudSt');");
    const E = standInMakers(true) as Record<string, (...a: unknown[]) => Nd>;
    const run = new Function('RU', 'QS', 'TR', 'uv', 'floor', 'select', 'sightAt', `${lines}\nreturn { tp, st };`) as (...a: unknown[]) => { tp: Nd; st: Nd };
    this.placeOf = (u, v) => {
      const o = run(kept(KIT, CLOUD_RU.ru), kept(KIT, CLOUD_RU.qs), kept(KIT, M.CLOUD_U.tr), () => KIT.nv([u, v]), E.floor, E.select, sightAt);
      return { tp: o.tp.n, st: o.st.n };
    };
    AIR.tables = { nodes: {}, ready: true } as Any;
    AIR.frame.on = true;
    M.CLOUD_FACE.face = { sample() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} };
    M.CLOUD_FACE.ready = () => true;
    this.r = {
      reversedDepthBuffer: true,
      autoClear: true,
      domElement: this.canvas,
      getRenderTarget: () => this.into,
      setRenderTarget: (t: Any) => {
        this.into = t;
      },
      render: (mesh: Any) => this.render(mesh.name),
      compileAsync: () => Promise.resolve(),
      compileComputeAsync: () => Promise.resolve(),
      compute() {},
      copyTextureToTexture() {},
    };
    this.pass = new M.GpuCloudPass(this.r, this.target);
    for (const t of [this.pass.quarter, this.pass.whole, ...this.pass.hist]) t.addEventListener('dispose', () => this.made++);
    this.ctx = { renderer: this.r, near: 0.05, far: 9000, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, dt: 1 / 60, cameraCut: false, tanHalfFov: new THREE.Vector2(1.1, 0.62), camera: this.camera };
    const layers = [newCloudLayer('cumulus')];
    const f = newStackFrame();
    f.level = 2;
    f.groundY = 0;
    const stack = new Float32Array(CLOUD_STACK_FLOATS);
    CLOUD_FEED.count = packStack(layers, f, stack);
    CLOUD_FEED.stack = stack;
    CLOUD_FEED.drift = new Float64Array(CLOUD_LAYER_MAX * 4);
    CLOUD_FEED.layers = layers;
    CLOUD_FEED.version = 1;
    CLOUD_FEED.seconds = 1000.5;
    // (The controller holds its rung: nothing is sampled while the frame says it is held, so a test names the rung itself, `rung`.)
    DYN_IN.held = true;
  }

  /** The camera where every picture starts from: on the ground, looking up into the cloud. */
  home(): void {
    this.camera.position.set(0, 40, 0);
    this.camera.lookAt(0, 700, -1000);
    this.camera.updateMatrixWorld(true);
  }

  /** The pass's build answered and its noise baked, frame by frame, until it draws. */
  async ready(): Promise<this> {
    setCloudsOn(true);
    this.dry = true;
    for (let i = 0; i < 400 && !this.pass.drewLast; i++) {
      this.frame();
      await new Promise((res) => setTimeout(res, 1));
    }
    this.dry = false;
    if (!this.pass.drewLast) throw new Error(`the pass never drew: ${this.pass.whyNot}`);
    this.settle();
    return this;
  }

  /** The picture at a rung, true and settled: the pass's frame there with nothing drawn, then the truth in its history. */
  stand(level: number): void {
    this.rung(level);
    this.dry = true;
    this.frame();
    this.dry = false;
    this.settle();
  }

  /** The ladder's rung the next frame stands on. */
  rung(level: number): void {
    DYN_STATE.level = level;
  }

  /** The window made another size (the canvas, the scene's target with it, and the chain's passes told as `PostFX.setSize` tells them). */
  resize(w: number, h: number): void {
    this.canvas.clientWidth = w;
    this.canvas.clientHeight = h;
    this.input.width = w;
    this.input.height = h;
    this.pass.setSize(w, h, {});
  }

  frame(): boolean {
    this.ctx.frame++;
    this.drew = [];
    this.camera.updateMatrixWorld(true);
    if (!this.pass.enabled(this.ctx)) return false;
    this.pass.prepare(this.ctx);
    return this.pass.render(this.ctx, this.input, this.output);
  }

  /** This frame's picture's size, and the pictures of the history last drawn. */
  get size(): [number, number] {
    return [this.pass.size[0], this.pass.size[1]];
  }
  get light(): Kept {
    return this.keptOf(this.pass.hist[this.pass.hLast].textures[0]);
  }
  get dist(): Kept {
    return this.keptOf(this.pass.hist[this.pass.hLast].textures[1]);
  }

  /** The post's edges on the screen, shares of its width, and its distance: a solid that rides with the camera, the screen's lower half. */
  solidAt(u: number, v: number): boolean {
    return u > 0.41 && u < 0.52 && v > 0.45;
  }
  static readonly POST_M = 1.5;

  /** The farthest of the four scene pixels round a place, as the march and the resolve take it: metres. */
  rayEnd(u: number, v: number): number {
    const W = this.input.width;
    const H = this.input.height;
    // (In the card's own floats and order, since a trace the scene's own size stands on the very step of this floor.)
    const f = Math.fround;
    const qx = Math.floor(f(f(f(u) * W) - 0.5));
    const qy = Math.floor(f(f(f(v) * H) - 0.5));
    let sky = false;
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) if (!this.solidAt((Math.min(Math.max(qx + i, 0), W - 1) + 0.5) / W, (Math.min(Math.max(qy + j, 0), H - 1) + 0.5) / H)) sky = true;
    const nx = (2 * u - 1) * this.ctx.tanHalfFov.x;
    const ny = (1 - 2 * v) * this.ctx.tanHalfFov.y;
    return sky ? this.M.CLOUD_U.t1.y : Rig.POST_M * Math.sqrt(1 + nx * nx + ny * ny);
  }

  /** What a ray through a place of the screen meets from the camera as it stands: [r, g, b, through, mean km, ray end km]. */
  truth(u: number, v: number): number[] {
    const end = this.rayEnd(u, v);
    if (end < this.M.CLOUD_U.t1.y) return [0, 0, 0, 1, end * 0.001, end * 0.001];
    const e = this.camera.matrixWorld.elements;
    const lx = (2 * u - 1) * this.ctx.tanHalfFov.x;
    const ly = (1 - 2 * v) * this.ctx.tanHalfFov.y;
    let dx = e[0] * lx + e[4] * ly - e[8];
    let dy = e[1] * lx + e[5] * ly - e[9];
    let dz = e[2] * lx + e[6] * ly - e[10];
    const n = Math.sqrt(dx * dx + dy * dy + dz * dz);
    dx /= n;
    dy /= n;
    dz /= n;
    const c = this.camera.position;
    const b = c.x * dx + c.y * dy + c.z * dz;
    const t = -b + Math.sqrt(b * b - (c.x * c.x + c.y * c.y + c.z * c.z) + CLOUD_M * CLOUD_M);
    return [...cloudAt((c.x + dx * t) / CLOUD_M, (c.y + dy * t) / CLOUD_M, (c.z + dz * t) / CLOUD_M), t * 0.001, end * 0.001];
  }

  /** The last history made the truth of the camera as it stands, at the size it was drawn at; poison round it. */
  settle(): void {
    const l = this.light;
    const d = this.dist;
    const at = this.pass.hist[this.pass.hLast].viewport;
    for (const k of [l, d]) {
      k.d.fill(POISON);
      k.partW = at.z;
      k.partH = at.w;
    }
    this.cuts.clear();
    for (let y = 0; y < l.partH; y++)
      for (let x = 0; x < l.partW; x++) {
        const t = this.truth((x + 0.5) / l.partW, (y + 0.5) / l.partH);
        this.put(l, x, y, t[0], t[1], t[2], t[3]);
        this.put(d, x, y, t[4], t[5], 0, 0);
      }
  }

  /** The composite's and the motion's read of this frame's trace at a place of the screen. */
  private taps: ((tl: Pic, td: Pic, st: [number, number], distM: number, match: number) => TapsOut) | null = null;
  private readonly cuts = new Map<THREE.Texture, Pic>();
  laidAt(u: number, v: number): TapsOut {
    this.taps ??= tapsRunner(RESOLVE_TEXT, KIT);
    // (The taps' runner takes its picture's own size for `ct.xy`, so it is handed the picture as large as that lane says, cut out of the
    // target once a draw: a lane larger than the part reads outside it.)
    const cut = (t: THREE.Texture): Pic => {
      let p = this.cuts.get(t);
      if (p) return p;
      const k = this.keptOf(t);
      const w = CLOUD_RU.ct.x;
      const h = CLOUD_RU.ct.y;
      p = { w, h, d: new Float64Array(w * h * 4) };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.d.set(this.read(k, x, y), (y * w + x) * 4);
      this.cuts.set(t, p);
      return p;
    };
    this.drawing = 'composite';
    return this.taps(cut(this.pass.traceIn.light.value), cut(this.pass.traceIn.dist.value), [u, v], this.rayEnd(u, v), this.M.CLOUD_U.t2.y);
  }

  /** The clouds' motion at a place of the screen. */
  motionAt(u: number, v: number): number[] {
    this.drawing = 'motion';
    return this.G.motion(this.nodes(), CLOUD_RU, { motion: this.target.textures[1], depth: this.depth, light: this.pass.traceIn.light, dist: this.pass.traceIn.dist, reversed: true })(u, v);
  }

  /** The texel of the trace the flare was handed, as a filtered read at a texture coordinate finds it (its edges clamped). */
  filtered(t: THREE.Texture, u: number, v: number): number {
    const k = this.keptOf(t);
    const x = u * k.w - 0.5;
    const y = v * k.h - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    let s = 0;
    this.drawing = 'flare';
    for (let j = 0; j <= 1; j++)
      for (let i = 0; i <= 1; i++) {
        const w = (i ? x - x0 : 1 - x + x0) * (j ? y - y0 : 1 - y + y0);
        // (A card weighs a filtered read in 256ths: the last bit of a single float past a texel's middle is no share of the next.)
        if (w > 1 / 512) s += w * this.read(k, Math.min(Math.max(x0 + i, 0), k.w - 1), Math.min(Math.max(y0 + j, 0), k.h - 1))[3];
      }
    return s;
  }

  dispose(): void {
    setCloudsOn(false);
    this.pass.dispose();
    DYN_IN.held = false;
    DYN_STATE.level = 0;
    CLOUD_FEED.stack = null;
  }

  // ---------------------------------------------------------------- the card
  private nodes(): Record<string, unknown> {
    const U = this.M.CLOUD_U;
    return { p0: kept(KIT, U.p0), p1: kept(KIT, U.p1), turn: kept(KIT, U.turn), tr: kept(KIT, U.tr), t1: kept(KIT, U.t1) };
  }
  private keptOf(t: THREE.Texture): Kept {
    const im = t.image as { width: number; height: number };
    let k = this.pics.get(t);
    if (!k || k.w !== im.width || k.h !== im.height) {
      k = { w: im.width, h: im.height, d: new Float64Array(im.width * im.height * 4), partW: im.width, partH: im.height };
      this.pics.set(t, k);
    }
    return k;
  }
  private read(k: Kept, x: number, y: number): number[] {
    if (!(x >= 0 && y >= 0 && x < k.partW && y < k.partH)) {
      this.outside++;
      if (this.outsideBy === '') this.outsideBy = `${this.drawing} at ${x}, ${y} of ${k.partW} by ${k.partH}`;
      return [POISON, POISON, POISON, POISON];
    }
    const o = (y * k.w + x) * 4;
    return [k.d[o], k.d[o + 1], k.d[o + 2], k.d[o + 3]];
  }
  private put(k: Kept, x: number, y: number, a: number, b: number, c: number, d: number): void {
    const o = (y * k.w + x) * 4;
    k.d[o] = Math.fround(a);
    k.d[o + 1] = Math.fround(b);
    k.d[o + 2] = Math.fround(c);
    k.d[o + 3] = Math.fround(d);
  }
  private texOf(ref: unknown): Tex {
    const t = ((ref as { value?: THREE.Texture | null }).value ?? ref) as THREE.Texture;
    const W = this.input.width;
    const H = this.input.height;
    if (t === (this.depth as THREE.Texture)) {
      const near = this.ctx.near;
      const far = this.ctx.far;
      const d = (near * far) / Rig.POST_M / (far - near) - near / (far - near);
      return { w: W, h: H, at: (x, y) => [this.solidAt((x + 0.5) / W, (y + 0.5) / H) ? d : 0, 0, 0, 0] };
    }
    if (t === this.target.textures[1]) {
      const out = [0, 0];
      const T = this.M.CLOUD_U.turn.elements;
      return {
        w: W,
        h: H,
        at: (x, y) => {
          const u = (x + 0.5) / W;
          const v = (y + 0.5) / H;
          // (The post rides with the camera and never moves on the screen; the sky moves by the camera's turn.)
          if (this.solidAt(u, v)) return [0, 0, 0, 0];
          const nx = 2 * u - 1;
          const ny = 1 - 2 * v;
          historyUvInto(out, nx, ny, T, [this.ctx.tanHalfFov.x, this.ctx.tanHalfFov.y], 1, 0, 0, 0, [0, 0, 0], CLOUD_RU.prevTurn.elements, [CLOUD_RU.pt.x, CLOUD_RU.pt.y]);
          return [nx - (2 * out[0] - 1), ny - (1 - 2 * out[1]), 0, 0];
        },
      };
    }
    const k = this.keptOf(t);
    return { w: k.w, h: k.h, at: (x, y) => this.read(k, x, y) };
  }
  private render(name: string): void {
    const t = this.into;
    if (t === this.output || !t?.isRenderTarget) {
      this.drew.push(name);
      return;
    }
    const vw = Math.floor(t.viewport.z);
    const vh = Math.floor(t.viewport.w);
    this.drew.push(`${name} ${vw} by ${vh}${t.scissorTest ? ` rows ${t.scissor.y} to ${t.scissor.y + t.scissor.w}` : ''}`);
    if (this.failAt !== '' && name.endsWith(this.failAt)) throw new Error('a draw that fails');
    if (this.dry) return;
    this.cuts.clear();
    const ks: Kept[] = t.textures.map((x: THREE.Texture) => this.keptOf(x));
    // (The clear is the attachment's load: the whole target, whatever the viewport or the scissor.)
    if (this.r.autoClear) for (const k of ks) k.d.fill(POISON);
    for (const k of ks) {
      k.partW = vw;
      k.partH = vh;
    }
    const y0 = t.scissorTest ? Math.max(0, t.scissor.y) : 0;
    const y1 = t.scissorTest ? Math.min(vh, t.scissor.y + t.scissor.w) : vh;
    const x1 = t.scissorTest ? Math.min(vw, t.scissor.x + t.scissor.z) : vw;
    if (name === 'fx.gpu.clouds.march') {
      for (let y = y0; y < y1; y++)
        for (let x = 0; x < x1; x++) {
          const { tp, st } = this.placeOf((x + 0.5) / vw, (y + 0.5) / vh);
          this.marched.push([tp[0], tp[1]]);
          const c = this.truth(st[0], st[1]);
          const g = this.grain !== null && c[3] !== 1 ? this.grain(tp[0], tp[1], this.ctx.frame) : 0;
          this.put(ks[0], x, y, c[0] + g, c[1] + g, c[2] + g, c[3]);
          // (Under the fill-in the second number is the reprojection point, with it off the ray's end.)
          this.put(ks[1], x, y, c[4], CLOUD_RU.ru.x > 0.5 ? c[4] : c[5], 0, 0);
        }
    } else if (name === 'fx.gpu.clouds.resolve' || name === 'fx.gpu.clouds.resolveLow') {
      this.drawing = 'resolve';
      const P = this.pass;
      const px = this.G.resolve(this.nodes(), CLOUD_RU, { quarter: P.marchIn, history: P.histIn, depth: this.depth, motion: this.target.textures[1], reversed: true }, name.endsWith('Low'));
      for (let y = 0; y < vh; y++)
        for (let x = 0; x < vw; x++) {
          const o = px((x + 0.5) / vw, (y + 0.5) / vh);
          this.put(ks[0], x, y, o.light[0], o.light[1], o.light[2], o.light[3]);
          this.put(ks[1], x, y, o.dist[0], o.dist[1], o.dist[2], o.dist[3]);
        }
    } else throw new Error(`the stand-in card draws no ${name}`);
  }
}
