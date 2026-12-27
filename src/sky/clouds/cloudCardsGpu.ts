// The far storms' cards on WebGPU (`cloudCards.ts` holds their sums and their frame): the picture they are drawn into, the ray a texel of it marches (the
// march's own program made with these nodes in its lens's place: `cloudMarch.ts`' `MarchVariant.card`), their laying on the frame's rays, and what a march's
// program reads of that. In this order each frame, before the march:
//
//   1. **Making.** A piece of the card being made (`cardPieceInto`), into a place of the picture no card laid reads. Two pictures of half floats, the march's
//      own two: the light as stored and what gets through; the cloud's mean distance from the eye it was made from, kilometres, and the exposure it was stored by.
//   2. **Laying** (`cardLayCompute`), a compute over the march's rays: where a ray meets a card's cloud, by two reads of it (its distance where the ray meets
//      the storm's middle, then its light where the ray meets that distance: so it keeps its shape as the eye moves off the place it was made from), its cards near
//      to far by the rule, into sixteen bytes a ray (`CARD_RECORD`).
//   3. The march reads its ray's record before its first step (`cardRayNodes`), tests it against the scene's own distance there, shares the storms' steps out
//      with it as it goes, and lays it down as one last step (`cardStepNodes`, `cardLastNodes`).
//
// Read by nothing while the cards are off: no march's program is built with them.
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import * as WEBGPU from 'three/webgpu';
import { markCloudComputes } from '../../core/gpu/bindingCensus.ts';
import { storedOf, type ChainGraph } from '../../core/gpu/gpuChain.ts';
import { PRE_FIXED } from '../exposure/preExpose.ts';
import { CARD_ASK, CARD_LAY, CARD_MAKE, CARD_MAKING, CARD_MOST, CARD_NOW, CARD_PIECE, CARD_QUALITY, CARD_RIM, CARD_SIZE, CARD_WALKS, CARDS, K_X, K_Y, cardAnglesOf, cardClearOf, cardFrameOf, cardOnto, cardPieceDrawn, cardPieceInto, cardSeenOf, cardShareOf, cardThroughOf, cardWayOf, cardsDrop, type CardOps, type CardSums } from './cloudCards.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, atan, clamp, cos, dot, exp, exp2, float, fract, globalId, int, ivec2, max, min, mix, packHalf2x16, pow, property, renderGroup, select, sin, smoothstep, sqrt, storage, texture, uniform, uniformArray, unpackHalf2x16, uvec4, vec2, vec3, vec4 } = TSL as Any;

/** The cards' operations over nodes. */
export const CARD_NODE: CardOps<Any> = {
  k: (v) => float(v),
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => a.div(b),
  min: (a, b) => min(a, b),
  max: (a, b) => max(a, b),
  pow: (a, b) => pow(a, b),
  clamp01: (a) => clamp(a, 0, 1),
  smoothstep: (e0, e1, x) => smoothstep(e0, e1, x),
  mix: (a, b, t) => mix(a, b, t),
  exp: (a) => exp(a),
  sqrt: (a) => sqrt(a),
  sin: (a) => sin(a),
  cos: (a) => cos(a),
  atan2: (y, x) => atan(y, x),
  gt: (a, b) => select(a.greaterThan(b), float(1), float(0)),
  pick: (c, a, b) => select(c.greaterThan(0.5), b, a),
};

const four = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4(0.5, 0.5, 0.5, 0.5));
/** The frame's numbers (`cardsInto` writes them): `now` for every march, `make` for the program that makes a card, `lay` for the laying. */
export const CARD_U = { now: four(1)[0], make: four(CARD_MAKE), lay: four(CARD_MOST * CARD_LAY) };
const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);

/**
 * The rays a record is kept for: as many as the clouds' ray budget starts at (`CLOUD_TUNE.rayBudget`), so every display to 5K in full (a 4K one marches
 * 518,400 a frame), 17.6 MB while the cards are on. A budget raised past it by hand lays no card (`GpuCloudPass.cardsStep`).
 */
export const CARD_RAYS = 1_100_000;
let record: Any = null;
/**
 * A ray's record, sixteen bytes (four words, each two half floats): the cards' light, times their cover, as this frame stores it (red and green; blue), their
 * cover; their mean distance and the nearest one's, kilometres; their drift, metres a second. A storage buffer, for a march binds all the pictures a card can
 * hold, and made when the cards are first on.
 */
export const CARD_RECORD = (): Any => (record ??= new WEBGPU.StorageBufferAttribute(new Uint32Array(CARD_RAYS * 4), 4));

// ------------------------------------------------------------------------------------------------ making

/** What the march's program is handed to march a card's texel in place of a lens's pixel. */
export interface CardMakeNodes {
  /** The storm's layer: the one layer the ray is walked through and lit in. */
  only: Any;
  /** The picture's size, texels. */
  size: Any;
  /** The eye it is made from, metres from the camera now. */
  eye: Any;
  /** How far its storm's core stands: what an empty texel holds for a distance, so a read half on it is no nearer cloud. */
  far: Any;
  /** What a tile of four by four in the picture is moved by to be counted from the card's own first (under a number of tiles that any mask of a power of two repeats over). */
  tile: Any;
  /** Where the walk under way stands in the far steps, a share of one (`cardMeanOf` moves it on from walk to walk). */
  phase: Any;
  /** The way of the texel `tq`'s ray. */
  way: (tq: Any) => Any;
  /** The ray's stretch (from, to) between its storm's foot and top and within the level circle round it; none (to under nought) on the rim. */
  stretch: (tq: Any, dir: Any, dy: Any, camY: Any) => Any;
}
export function cardMakeNodes(): CardMakeNodes {
  const K = CARD_U.make.map(g);
  const at = (tq: Any): Any => tq.sub(K[3].xy);
  const eye = K[1].xyz;
  return {
    only: int(K[1].w.add(0.5)),
    size: vec2(K[4].w, K[5].z),
    eye,
    far: K[2].w,
    tile: ivec2(float(1024).sub(K[3].xy.sub(CARD_RIM).div(4))),
    phase: property('float', 'swgCardPhase'),
    way: (tq) => {
      const q = at(tq);
      const B = cardFrameOf(CARD_NODE, K[0].x, K[0].y, K[0].z, K[0].w);
      const d = cardWayOf(CARD_NODE, B, K[2].x.add(q.x.mul(K[2].z)), K[2].y.sub(q.y.mul(K[2].z)));
      return vec3(d[0], d[1], d[2]);
    },
    stretch: (tq, dir, dy, camY) => {
      const q = at(tq);
      const eyeY = camY.add(eye.y);
      const ta = K[5].x.sub(eyeY).div(dy);
      const tb = K[5].y.sub(eyeY).div(dy);
      // (Its circle: the two roots of the level distance from its middle, over the level part of the way.)
      const c = K[4].xy.sub(eye.xz);
      const a = max(dot(dir.xz, dir.xz), 1e-9);
      const b = dot(dir.xz, c);
      const D = b.mul(b).sub(a.mul(dot(c, c).sub(K[4].z.mul(K[4].z)))).toVar('swgCardDisc');
      const s = sqrt(max(D, 0));
      const t0 = max(max(min(ta, tb), b.sub(s).div(a)), 0).toVar('swgCardT0');
      const t1 = min(max(ta, tb), b.add(s).div(a)).toVar('swgCardT1');
      const held = q.x.greaterThan(-0.5).and(q.y.greaterThan(-0.5)).and(q.x.lessThan(K[3].z.sub(0.5))).and(q.y.lessThan(K[3].w.sub(0.5)));
      const ok = held.and(D.greaterThan(0)).and(t1.greaterThan(t0));
      return vec2(select(ok, t0, float(1e9)), select(ok, t1, float(-1)));
    },
  };
}

/**
 * A card's texel: the march's ray (`ray`, whose two answers `of` makes) walked `CARD_WALKS` times, its far steps' phase moved on by an even part of a step
 * each time, and the walks' mean: what the settled march's history is of its own frames (one phase kept for good stands in the picture as grit). The light and
 * what gets through are plain means; the distance is weighed by what each walk hid of the sky, an empty texel's its storm's.
 */
export function cardMeanOf(card: CardMakeNodes, ray: () => Any, of: (light: Any, dist: Any) => Any): Any {
  return Fn(() => {
    const light = vec4(0).toVar('swgCardLight');
    const far = vec2(0).toVar('swgCardFar');
    const by = float(0).toVar('swgCardBy');
    Loop({ start: int(0), end: int(CARD_WALKS), type: 'int', condition: '<', name: 'cw' }, ({ cw }: Any) => {
      card.phase.assign(float(cw).div(CARD_WALKS));
      const one = ray().toConst();
      const l = vec4(one.get('light')).toVar('swgCardOne');
      const d = vec4(one.get('dist')).toVar('swgCardOneD');
      light.addAssign(l);
      const w = float(1).sub(l.w).add(1e-6).toVar('swgCardOneW');
      far.addAssign(vec2(d.x.mul(w), w));
      by.assign(d.y);
    });
    return of(light.div(CARD_WALKS), vec4(far.x.div(far.y), by, 0, 0));
  })();
}

// ------------------------------------------------------------------------------------------------ laying

/**
 * The laying: for each ray of the march (`QS.xy` of them, `wayOf` a ray's own way by its texel, the march's), its cards near to far into its record. A
 * card is read twice: its distance where the ray meets the sphere about the making eye that its storm's core stands on, then its light where the ray meets
 * the sphere of that distance.
 */
export function cardLayCompute(picture: THREE.RenderTarget, QS: Any, wayOf: (tq: Any) => Any): Any {
  const now = g(CARD_U.now);
  const lay = uniformArray(CARD_U.lay, 'vec4').setGroup(renderGroup);
  const light = texture(picture.textures[0]);
  const dist = texture(picture.textures[1]);
  const out = storage(CARD_RECORD(), 'uvec4', CARD_RAYS);
  const o = CARD_NODE;
  return Fn(() => {
    const tq = vec2(float(globalId.x), float(globalId.y)).toVar('swgCardTq');
    If(tq.x.lessThan(QS.x).and(tq.y.lessThan(QS.y)), () => {
      const dir = vec3(wayOf(tq)).toVar('swgCardDir');
      const stored = storedOf().toVar('swgCardStored');
      const C = vec3(0).toVar('swgCardC');
      const V = vec2(0).toVar('swgCardV');
      const W = float(0).toVar('swgCardW');
      const D = float(0).toVar('swgCardD');
      const P = float(1).toVar('swgCardP');
      const dn = float(1e9).toVar('swgCardDn');
      Loop({ start: int(0), end: int(now.w.add(0.5)), type: 'int', condition: '<', name: 'ck' }, ({ ck }: Any) => {
        const k = (i: number): Any => vec4(lay.element(ck.mul(CARD_LAY).add(i)));
        const k0 = k(0).toVar('swgCardK0');
        const k1 = k(1).toVar('swgCardK1');
        const k2 = k(2).toVar('swgCardK2');
        const k3 = k(3).toVar('swgCardK3');
        const E = k1.xyz;
        // Where the ray leaves the sphere of radius `r` about the making eye: nought or less where it never meets it.
        const b = dot(E, dir).toVar('swgCardB');
        const ee = dot(E, E).toVar('swgCardEe');
        const meets = (r: Any): Any => sqrt(max(b.mul(b).sub(ee.sub(r.mul(r))), 0)).sub(b);
        const B = cardFrameOf(o, k0.x, k0.y, k0.z, k0.w);
        const placeOf = (t: Any): Any => {
          const v = E.add(dir.mul(t));
          const [a, e] = cardAnglesOf(o, B, v.x, v.y, v.z);
          return vec2(a.sub(k2.x).mul(k2.z), k2.y.sub(e).mul(k2.z));
        };
        // (A place off the card is on its rim, past which another card may stand.)
        const read = (pic: Any, q: Any): Any => vec4(pic.sample(k3.xy.add(0.5).add(clamp(q, vec2(0.5 - CARD_RIM), k3.zw.add(CARD_RIM - 1.5))).div(vec2(pic.size(int(0))))).level(0));
        const q0 = placeOf(meets(k2.w)).toVar('swgCardQ0');
        // (Within a few texels of it: the second read stands no farther off the first than the storm is deep for the way the eye has moved.)
        const near = q0.x.greaterThan(-64).and(q0.y.greaterThan(-64)).and(q0.x.lessThan(k3.z.add(64))).and(q0.y.lessThan(k3.w.add(64)));
        If(near, () => {
          const m = read(dist, q0).toVar('swgCardM');
          const t = float(meets(m.x.mul(1000))).toVar('swgCardT');
          const h = read(light, placeOf(t)).toVar('swgCardH');
          const cover = clamp(float(1).sub(h.w), 0, 1).toVar('swgCardA');
          If(cover.greaterThan(0).and(t.greaterThan(0)), () => {
            // (Its light by this frame's exposure: the one it was stored by taken out.)
            const l = h.xyz.mul(stored.div(exp2(m.y))).toVar('swgCardL');
            const s = float(cardShareOf(o, t, now.x, now.y)).toVar('swgCardS');
            const S: CardSums<Any> = cardOnto(o, { C: C, W, D, P, dn }, l, cover, t, s);
            const w = S.W.sub(W).toVar('swgCardDW');
            const c1 = vec3(S.C).toVar('swgCardC1');
            const d1 = float(S.D).toVar('swgCardD1');
            const n1 = float(S.dn).toVar('swgCardN1');
            const p1 = float(S.P).toVar('swgCardP1');
            C.assign(c1);
            W.addAssign(w);
            D.assign(d1);
            dn.assign(n1);
            P.assign(p1);
            V.addAssign(k(4).xy.mul(w));
          });
        });
      });
      const c = min(C, vec3(PRE_FIXED.cap));
      const by = float(1).div(max(W, 1e-9));
      const rec = uvec4(packHalf2x16(c.xy), packHalf2x16(vec2(c.z, W)), packHalf2x16(vec2(D.mul(by).mul(0.001), min(dn.mul(0.001), 1000))), packHalf2x16(V.mul(by)));
      out.element(int(tq.y.mul(QS.x).add(tq.x))).assign(rec);
    });
  })().computeKernel([8, 8, 1]);
}

// ------------------------------------------------------------------------------------------------ what a march reads

/** The part of the density's fourth number that is the storms' share of a step: its layer's number is the whole part, so the share stands a little under one. */
export const CARD_PART = 0.998;
/** The density's fourth number with the share in it: `layer` the layer that gave the most, `share` the storm deck's part of the extinction. */
export const cardPartIn = (layer: Any, share: Any): Any => layer.add(clamp(share, 0, 1).mul(CARD_PART));

/** A march's ray with the cards: where a storm passes to its card, whether a card is laid this frame, the ray's record, and what its steps have hidden so far. */
export interface CardRayNodes {
  now: Any;
  laid: Any;
  C: Any;
  W: Any;
  D: Any;
  V: Any;
  dn: Any;
  /** What the march's steps hid (as seen), and what gets through to the nearest card. */
  G: Any;
  Tn: Any;
}
/** The ray's record read before its first step: `at` its texel, `far` how far the scene stands there (a card past it is hidden). */
export function cardRayNodes(QS: Any, at: Any, far: Any): CardRayNodes {
  const now = g(CARD_U.now);
  const rec = storage(CARD_RECORD(), 'uvec4', CARD_RAYS).toReadOnly().setGroup(renderGroup);
  const laid = now.z.greaterThan(0.75);
  const ray: CardRayNodes = {
    now,
    laid,
    C: vec3(0).toVar('swgCardC'),
    W: float(0).toVar('swgCardW'),
    D: float(0).toVar('swgCardD'),
    V: vec2(0).toVar('swgCardV'),
    dn: float(1e9).toVar('swgCardDn'),
    G: float(0).toVar('swgCardG'),
    Tn: float(1).toVar('swgCardTn'),
  };
  If(laid, () => {
    const r = uvec4(rec.element(int(at.y.mul(QS.x).add(at.x)))).toVar('swgCardR');
    const lw = vec2(unpackHalf2x16(r.y)).toVar('swgCardLw');
    const dd = vec2(unpackHalf2x16(r.z)).mul(1000).toVar('swgCardDd');
    If(lw.y.greaterThan(0).and(dd.y.lessThan(far)), () => {
      ray.C.assign(vec3(vec2(unpackHalf2x16(r.x)), lw.x));
      ray.W.assign(lw.y);
      ray.D.assign(dd.x);
      ray.dn.assign(dd.y);
      ray.V.assign(vec2(unpackHalf2x16(r.w)));
    });
  });
  return ray;
}
/** What is seen of the march's step at `tm` (`part` the density's fourth number): one where no card is laid, today's sums. */
export function cardStepNodes(ray: CardRayNodes, tm: Any, part: Any): { q: Any; seen: Any } {
  const q = clamp(fract(part).mul(1 / CARD_PART), 0, 1).toVar('swgCardQ');
  const s = cardShareOf(CARD_NODE, tm, ray.now.x, ray.now.y);
  return { q, seen: select(ray.laid, cardSeenOf(CARD_NODE, q, s), float(1)).toVar('swgCardSeen') };
}
/** The step's part of what hides the card: `hid` what is seen of it, times what reached it; its optical depth. */
export function cardStepSums(ray: CardRayNodes, tm: Any, q: Any, hid: Any, depth: Any): void {
  ray.G.addAssign(hid);
  ray.Tn.mulAssign(cardClearOf(CARD_NODE, tm, ray.dn, ray.now.x, q, depth));
}
/** What gets through the ray, its cards laid: `T`, the march's own, where none is this frame. */
export function cardLastNodes(ray: CardRayNodes, T: Any): Any {
  return select(ray.laid, cardThroughOf(CARD_NODE, ray.G, ray.Tn, ray.W), T);
}

// ------------------------------------------------------------------------------------------------ the frame

/** The cards on the card: the picture, the program that makes one, the laying, and each frame's share of both. Made when the cards are first on, let go of when they are off. */
export class CloudCardsGpu {
  readonly picture: THREE.RenderTarget;
  readonly program: ChainGraph;
  readonly lay: Any;
  landed = false;
  private readonly dispatch: [number, number, number] = [1, 1, 1];
  /** `program` the march's own, made for a card; `QS` the march's picture's size, `wayOf` its rays' ways. */
  constructor(program: () => ChainGraph, QS: Any, wayOf: (tq: Any) => Any) {
    this.picture = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, samples: 0, count: 2 });
    this.picture.textures.forEach((x, i) => {
      x.name = `fx.gpu.clouds.cards.${i}`;
      x.minFilter = THREE.LinearFilter;
      x.magFilter = THREE.LinearFilter;
      x.generateMipmaps = false;
    });
    this.program = program();
    this.lay = cardLayCompute(this.picture, QS, wayOf);
    markCloudComputes([this.lay], 'cards');
  }
  /** The picture at the quality's size: a change of it lets every card go, and they are made again. Allocates nothing where it stands. */
  sizeTo(tier: keyof typeof CARD_QUALITY): void {
    const q = CARD_QUALITY[tier];
    if (this.picture.width === q.width && this.picture.height === q.height && CARD_SIZE.sharp === q.sharp) return;
    this.picture.setSize(q.width, q.height);
    CARD_SIZE.width = q.width;
    CARD_SIZE.height = q.height;
    CARD_SIZE.sharp = q.sharp;
    CARD_SIZE.texels = q.texels;
    cardsDrop();
  }
  /** The frame's piece of the card being made, each texel drawn once (nothing where none is). */
  make(r: Any, camera: THREE.Camera): void {
    cardPieceInto();
    if (CARD_PIECE[3] < 1) return;
    const o = CARD_MAKING;
    const into = this.picture;
    const auto = r.autoClear;
    into.scissorTest = true;
    // (The clear and the scissor put back whatever the render throws: the march's bands' rule.)
    try {
      into.scissor.set(CARDS[o + K_X] - CARD_RIM + CARD_PIECE[0], CARDS[o + K_Y] - CARD_RIM + CARD_PIECE[1], CARD_PIECE[2], CARD_PIECE[3]);
      r.autoClear = false;
      r.setRenderTarget(into);
      r.render(this.program.mesh, camera);
    } finally {
      r.autoClear = auto;
      into.scissorTest = false;
    }
    cardPieceDrawn();
  }
  /** The cards laid on this frame's rays, `w` by `h` of them (nothing where no card is). */
  layOn(r: Any, w: number, h: number): void {
    if (!(CARD_NOW[0] > 0.5)) return;
    this.dispatch[0] = (w + 7) >> 3;
    this.dispatch[1] = (h + 7) >> 3;
    r.compute(this.lay, this.dispatch);
  }
  dispose(): void {
    CARD_ASK.can = false;
    CARD_ASK.lay = false;
    cardsDrop();
    this.program.material.dispose();
    this.lay.dispose?.();
    this.picture.dispose();
  }
}
