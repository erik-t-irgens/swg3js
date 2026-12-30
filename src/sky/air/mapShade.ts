// What the sun's three shadow maps say of the air: how much of the sun gets to each of a volume's cells, to any one place, and to what stands
// round about it. The ground's light shafts ask it (`airTables.ts`), and the thin dust of a space zone (`spaceRays.ts`), each over numbers and
// pictures of its own: how many cells, how far the maps reach, how wide the grids of the shade round about are and where the one goes over into
// the other.
//
// Two halves. `SunMaps` is the frame's: the maps as they were last drawn, each with the matrix it was drawn by, and the grids put down on whole
// cells of the world. `mapShade` is the card's: the question itself, written once out of the shading language it is handed, so that a test can
// run the same lines over plain numbers.
import * as THREE from 'three';
import type { Storage3DTexture } from 'three/webgpu';
import { HeldNodes } from '../../core/gpu/swapTexture.ts';
import { HAZE_PASS } from './airApi.ts';
import { SHAFTS, SHAFT_EDGE, SHAFT_FROM_M, SHAFT_LOOKS, SHAFT_ROUND, SHAFT_SUN, SHAFT_WIDE, shaftsCounted } from './airShafts.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** No sun's maps. */
const NO_LIGHTS: never[] = [];

/** The layers and the cells of one half of one of the two grids of the shade round about. */
const ROUND_HALF = SHAFT_ROUND.across / 2;
const ROUND_CELLS = SHAFT_ROUND.across * SHAFT_ROUND.high * ROUND_HALF;
/** Where the shade round about reads its neighbours, in cells off its own middle: eight filtered reads, over which three cells each way weigh 3, 2 and 3. */
const ROUND_READS: readonly (readonly [number, number, number])[] = [-0.75, 0.75].flatMap((x) => [-0.75, 0.75].flatMap((y) => [-0.75, 0.75].map((z) => [x, y, z] as const)));

/** Whether cells over the sun's maps can stand at all: a pass to lay them on, a quality that has any, and Shadows on. Their own switch besides. */
export const cellsStand = (renderer: Any): boolean => HAZE_PASS.stands && shaftsCounted() && renderer.shadowMap.enabled === true;

/** The sun's three maps as a frame's computes read them, and the grids of the shade round about for that frame. Everything is written in place. */
export class SunMaps {
  /** Each map's sampling matrix, from a place off the camera. */
  readonly matrices = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  /** Where the two finer maps begin toward the sun, each as a depth in the widest: what stands before that they never drew. The third is its holder's. */
  readonly begins = new THREE.Vector3(1.5, 1.5, 0.5);
  /** The two grids of the shade round about (`SHAFT_ROUND`): each one's middle off the camera (metres) and its cell's edge. */
  readonly rounds: THREE.Vector4[];
  /** In y the first layer of the two grids that is worked this frame. */
  readonly paged: THREE.Vector2;
  /** Whether what the grids hold still stands: its holder says so of each frame it worked them. */
  holds = false;
  /** The whole cells of the world each grid stands at, metres; and which of their four halves is worked next. */
  private readonly roundAt = new Float64Array(6);
  private roundTurn = 0;
  /**
   * The sun's three maps' depths as the computes read them, and the nodes over each. Until a sun has drawn its own, three empty ones stand in
   * their place: so the computes are made behind the loading screen, whatever sun comes or goes after. Three of them, for one picture read in
   * three places is bound once, and a program made so would read the first map for all. Each belongs to a target of its own, as the sun's do: a
   * depth picture that belongs to none is taken for one of as many samples as the screen has, and a program made for that refuses the maps.
   */
  private readonly noMaps = [0, 1, 2].map(() => new THREE.RenderTarget(1, 1, { samples: 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) }).depthTexture!);
  readonly pictures: Any[] = [...this.noMaps];
  private readonly nodes = [new HeldNodes(), new HeldNodes(), new HeldNodes()];

  /** `edges` are the two grids' cells, metres; `paged` is written in its y alone. */
  constructor(edges: readonly number[], paged: THREE.Vector2) {
    this.rounds = edges.map((edge) => new THREE.Vector4(0.5, 0.5, 0.5, edge));
    this.paged = paged;
  }

  /** A node over the sun's map `i`, kept so that another sun's reaches it. */
  keep<N>(i: number, node: N): N {
    return this.nodes[i].keep(node);
  }

  /** The maps standing now handed to every node over them; answers whether the sun has drawn all three. */
  take(): boolean {
    const lights = (SHAFT_SUN.node?.lights ?? NO_LIGHTS) as { shadow: Any }[];
    let maps = lights.length === 3;
    for (let i = 0; i < 3 && maps; i++) maps = !!lights[i].shadow.map?.depthTexture;
    for (let i = 0; i < 3; i++) {
      const map = maps ? lights[i].shadow.map.depthTexture : this.noMaps[i];
      if (map === this.pictures[i]) continue;
      this.pictures[i] = map;
      this.nodes[i].setAll(map);
    }
    return maps;
  }

  /**
   * The numbers the question is asked over, into its holder's own: in `near`'s z and w where the maps end and the slices' law by it, once `take` has said they
   * are `drawn`; in `cell`'s z and w one cell's width and height a metre off; in `light`'s z the looks, in its w which way the maps' depth runs.
   */
  tell(drawn: boolean, near: THREE.Vector4, cell: THREE.Vector4, light: THREE.Vector4, projInv: THREE.Matrix4): void {
    if (drawn) {
      const node = SHAFT_SUN.node;
      near.z = node.maxFar;
      near.w = Math.log(near.z / SHAFT_FROM_M);
      light.w = node.camera?.reversedDepth === true ? 1 : -1;
    }
    const e = projInv.elements;
    cell.z = (2 * e[0]) / cell.x;
    cell.w = (2 * e[5]) / cell.y;
    light.z = SHAFTS.looks;
  }

  /**
   * The matrices, where the finer maps begin and the grids, for this camera, and as many threads for the grids' two computes as there are cells to work;
   * `told`'s w is which way the maps' depth runs (1 nearer is more). Only once `take` has said yes.
   */
  place(camera: THREE.Camera, told: THREE.Vector4, looks: { count: number }, round: { count: number }): void {
    const lights = SHAFT_SUN.node.lights as { shadow: Any }[];
    // Each matrix taken from the world's middle to the camera in doubles: a place off the camera is all the card is handed.
    const c = camera.matrixWorld.elements;
    for (let i = 0; i < 3; i++) {
      const m = this.matrices[i].copy(lights[i].shadow.matrix).elements;
      for (let k = 0; k < 4; k++) m[12 + k] += m[k] * c[12] + m[4 + k] * c[13] + m[8 + k] * c[14];
    }
    // All three look the same way, so where a finer one begins is one depth of the widest: how far that is before the camera by the finer
    // one's own scale, told in the widest's.
    const w = this.matrices[2].elements;
    for (let i = 0; i < 2; i++) {
      const m = this.matrices[i].elements;
      const scale = (w[2] * m[2] + w[6] * m[6] + w[10] * m[10]) / (m[2] * m[2] + m[6] * m[6] + m[10] * m[10]);
      const from = w[14] + ((told.w > 0 ? 1 : 0) - m[14]) * scale;
      if (i === 0) this.begins.x = from;
      else this.begins.y = from;
    }
    // The grids stand in the world, so what they hold is good for the next frames too, and a frame works one half of one of them in its turn: a
    // shade that moves is four frames late in them at the most. All of both where one has moved on by a cell, or where the frame before left
    // nothing in them.
    let whole = !this.holds;
    const was = this.roundAt;
    for (let i = 0; i < 2; i++) {
      const g = this.rounds[i];
      for (let k = 0; k < 3; k++) {
        const at = Math.round(c[12 + k] / g.w) * g.w;
        if (at !== was[i * 3 + k]) whole = true;
        was[i * 3 + k] = at;
      }
      g.x = was[i * 3] - c[12];
      g.y = was[i * 3 + 1] - c[13];
      g.z = was[i * 3 + 2] - c[14];
    }
    if (whole) this.roundTurn = 0;
    this.paged.y = this.roundTurn * ROUND_HALF;
    this.roundTurn = whole || this.roundTurn === 3 ? 0 : this.roundTurn + 1;
    const cells = whole ? ROUND_CELLS * 4 : ROUND_CELLS;
    if (looks.count !== cells) {
      looks.count = cells;
      round.count = cells;
    }
  }
}

/**
 * Where the fine grid of the shade round about goes over into the wide one (`over`, in shares of the fine one's half), told in one of two ways. `'grid'`: by
 * the place's own cell, for an eye that walks and grids that are small beside what they tell of. `'eye'`: by how far off the camera the place is, which
 * moves with the eye and not by whole cells, for a ship crosses a wide grid's cell in one frame; and past the wide grid, in shares of its own half
 * (`ends`), no shade is known.
 */
export type RoundJoins = { by: 'grid'; over: readonly [number, number] } | { by: 'eye'; over: readonly [number, number]; ends: readonly [number, number] };
export const GROUND_JOINS: RoundJoins = { by: 'grid', over: [0.65, 0.85] };

/** What the question is asked over: the nodes of its holder's own numbers and pictures. */
export interface ShadeOver {
  /** The sun's maps, finest first, each a node to `load` a texel of; each one's matrix from a place off the camera; where the finer two begin (`SunMaps.begins`). */
  maps: Any[];
  matrices: Any[];
  begins: Any;
  /** In z the looks a cell takes at the maps, in w which way their depth runs (1 nearer is more, -1 nearer is less). */
  light: Any;
  /** The cells' columns and rows, and one's width and height a metre off. */
  cell: Any;
  /** Metres to the maps' end. */
  end: Any;
  rounds: Any[];
  /** The first layer of the grids worked this frame. */
  first: Any;
  /** The camera's turn and its projection backwards, and what a way through a cell's middle is kept as in a program. */
  turn: Any;
  projInv: Any;
  way: string;
  /** Metres to the end of slice `i`. */
  sliceEnd: (i: Any) => Any;
  /** Near slices there are cells for as the programs are made (the count is written as they are laid). */
  slices: number;
  pictures: { shade: Storage3DTexture; looks: Storage3DTexture; round: Storage3DTexture };
  /** A node over the cells' shade, kept so that a picture made again reaches it. */
  keepShade: <N>(node: N) => N;
  joins: RoundJoins;
}

export function mapShade(over: ShadeOver, K: Any): {
  /** The unit way through the middle of column `x`, row `y`. */
  wayAt: (x: Any, y: Any) => Any;
  /** How much the maps' word counts `way` metres off. */
  mapsKeep: (way: Any) => Any;
  /** How much light is asked for where so much of the sun comes to what is round about. */
  asked: (about: Any) => Any;
  /** How much of the sun comes to what is round a place `o` metres off the camera. */
  sunAbout: (o: Any) => Any;
  shade: Any;
  looks: Any;
  round: Any;
} {
  const { Fn, If, Loop, abs, clamp, float, floor, fract, instanceIndex, int, ivec2, ivec3, max, mix, normalize, select, smoothstep, sqrt, storageTexture3D, texture3D, textureSize, uint, vec2, vec3, vec4 } = K;
  const { maps, matrices, begins, light, cell: size, end, rounds, first, turn, projInv, sliceEnd, pictures, joins } = over;
  const wayAt = (x: Any, y: Any): Any => {
    const vp = projInv.mul(vec4(float(x).add(0.5).mul(2).div(size.x).sub(1), float(y).add(0.5).mul(2).div(size.y).sub(1), 0.5, 1));
    return normalize(turn.mul(vec4(normalize(vp.xyz.div(vp.w)), 0)).xyz).toVar(over.way);
  };
  /** Looks laid evenly from 0 to 1 laid by a tent's rule, half its foot either way: most by the middle, none at the ends. */
  const tent = (v: Any): Any => {
    const e = v.mul(2).sub(1);
    return e.sign().mul(float(1).sub(sqrt(float(1).sub(abs(e))))).mul(0.5);
  };
  /**
   * Whether nothing stands between the sun and where the finer map `i` begins, 1 or 0, by the widest map's texel at `p`. A finer map
   * begins some way toward the sun from what it is for and draws nothing before that, so the crown of a tree far taller than those by you
   * is in the widest alone: asked by itself, the finer one says there is sun under it, and its edge stands in the air as a straight wall
   * of light. What the finer map drew itself is left to it, whose leaves and corners are the finer ones.
   */
  const nothingBefore = (i: number, p: Any): Any => {
    const c = vec2(p.x, float(1).sub(p.y));
    const texel = float(maps[2].load(ivec2(floor(c.mul(vec2(textureSize(maps[2], 0)))))));
    const held = c.x.greaterThan(0).and(c.x.lessThan(1)).and(c.y.greaterThan(0)).and(c.y.lessThan(1));
    return select(held.and(texel.sub(i === 0 ? begins.x : begins.y).mul(light.w).greaterThan(0)), float(0), float(1));
  };
  /**
   * Whether the maps let the sun through to `o`, metres off the camera: the finest one that holds the place is asked, by one texel, and the
   * widest for what stands before it (`nothingBefore`); past them all, yes, and `open` stays 1. The place is held against the depth the way
   * the maps' own runs.
   */
  const throughMaps = (o: Any): { said: Any; open: Any } => {
    const said = float(1).toVar('airNrSaid');
    const open = int(1).toVar('airNrOpen');
    for (let i = 0; i < 3; i++) {
      If(open.equal(1), () => {
        const q = matrices[i].mul(vec4(o, 1)).xyz.toVar(`airNrQ${i}`);
        const c = vec2(q.x, float(1).sub(q.y)).toVar(`airNrC${i}`);
        If(c.x.greaterThan(SHAFT_EDGE).and(c.x.lessThan(1 - SHAFT_EDGE)).and(c.y.greaterThan(SHAFT_EDGE)).and(c.y.lessThan(1 - SHAFT_EDGE)).and(q.z.greaterThan(0)).and(q.z.lessThan(1)), () => {
          const dots = vec2(textureSize(maps[i], 0));
          const texel = float(maps[i].load(ivec2(floor(c.mul(dots)))));
          said.assign(select(q.z.sub(texel).mul(light.w).greaterThanEqual(0), float(1), float(0)));
          if (i < 2) said.mulAssign(nothingBefore(i, matrices[2].mul(vec4(o, 1))));
          open.assign(0);
        });
      });
    }
    return { said, open };
  };
  /** Over the last quarter of the maps' reach their say goes out, and the land's alone is left. */
  const mapsKeep = (way: Any): Any => float(1).sub(smoothstep(end.mul(0.75), end, way));
  /** Only with shade about is there any light asked for, and all of it once half of what is round about lies in shade: more shade than that makes no shaft stronger. */
  const asked = (about: Any): Any => smoothstep(0, 1, clamp(float(1).sub(about).mul(2), 0, 1));
  // Each near cell: how much of the sun the maps let through to it, over its whole width, height and depth. The looks are laid the same in
  // every cell and in every frame, so there is no grain in the answer; a cell looks as far as its neighbours' middles, less often the
  // farther out, so the shade's edge is laid across them smoothly. The leaves are finer than a cell, so what it says moves a little as it
  // slides over them with a turn of the head, by the root of its looks: the more of them the calmer. So the way to the map is worked once a
  // cell, for the finest one that holds all of it and for the widest, and a look is three products and a texel in each. Each look goes on from
  // the last by the golden share's own kin for two ways at once (1 over 1.3247180 and over its square; for three ways, in `looks`, over
  // 1.2207441, its square and its cube), which lays them evenly however many there are.
  const shade = Fn(() => {
    const cols = uint(size.x);
    const layer = cols.mul(uint(size.y));
    const at = instanceIndex.mod(layer);
    const ix = at.mod(cols);
    const iy = at.div(cols);
    const iz = instanceIndex.div(layer);
    const d = wayAt(ix, iy);
    const right = turn.mul(vec4(1, 0, 0, 0)).xyz.toVar('airNrRight');
    const up = turn.mul(vec4(0, 1, 0, 0)).xyz.toVar('airNrUp');
    const to = sliceEnd(float(iz)).toVar('airNrTo');
    const from = select(iz.equal(uint(0)), float(0), sliceEnd(float(iz).sub(1))).toVar('airNrFrom');
    const mid = from.add(to).mul(0.5).toVar('airNrMid');
    const wide = vec2(size.z, size.w).mul(SHAFT_WIDE).toVar('airNrWide');
    const sum = float(0).toVar('airNrSum');
    const open = int(1).toVar('airNrOpen');
    // A place `way` metres off, `a` and `b` of the cell's width and height aside of its middle, stands at (along + aside a + high b) way + eye in a map.
    const inMap = (i: number): { along: Any; aside: Any; high: Any; eye: Any } => {
      const turned = (v: Any): Any => matrices[i].mul(vec4(v, 0)).xyz;
      return {
        along: turned(d).toVar(`airNrA${i}`),
        aside: turned(right).mul(wide.x).toVar(`airNrB${i}`),
        high: turned(up).mul(wide.y).toVar(`airNrC${i}`),
        eye: matrices[i].mul(vec4(0, 0, 0, 1)).xyz.toVar(`airNrE${i}`),
      };
    };
    const widest = inMap(2);
    for (let i = 0; i < 3; i++) {
      If(open.equal(1), () => {
        const { along, aside, high, eye } = i < 2 ? inMap(i) : widest;
        const q = along.mul(mid).add(eye).toVar(`airNrM${i}`);
        const reach = abs(along).mul(to.sub(from)).add(abs(aside).add(abs(high)).mul(to)).mul(0.5).toVar(`airNrR${i}`);
        const [least, most] = [SHAFT_EDGE, 1 - SHAFT_EDGE];
        const holds = (p: Any, r: Any): Any =>
          p.x.sub(r.x).greaterThan(least).and(p.x.add(r.x).lessThan(most)).and(p.y.sub(r.y).greaterThan(least)).and(p.y.add(r.y).lessThan(most)).and(p.z.sub(r.z).greaterThan(0)).and(p.z.add(r.z).lessThan(1));
        // The widest takes every cell the finer ones do not hold, and what of it lies past its own edge is in the sun.
        const ask = (): void => {
          const dots = vec2(textureSize(maps[i], 0)).toVar(`airNrSize${i}`);
          // Some looks a round, their texels asked for together, so that the card waits once for all of them; and every second look asks the widest
          // map for the next one too, since what stands before a finer map begins is far off and its edge many looks wide.
          Loop({ start: 0, end: int(light.z).div(SHAFT_LOOKS), type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
            const looks = Array.from({ length: SHAFT_LOOKS }, (_, n) => {
              const f = float(k.mul(SHAFT_LOOKS).add(n)).toVar();
              const a = tent(fract(f.mul(0.7548777).add(0.5))).toVar();
              const b = tent(fract(f.mul(0.5698403).add(0.5))).toVar();
              const way = mix(from, to, f.add(0.5).div(light.z)).toVar();
              return (m: typeof widest): Any => m.along.add(m.aside.mul(a)).add(m.high.mul(b)).mul(way).add(m.eye).toVar();
            });
            const places = looks.map((placed) => placed({ along, aside, high, eye }));
            const texels = places.map((p) => float(maps[i].load(ivec2(floor(vec2(p.x, float(1).sub(p.y)).mul(dots))))).toVar());
            const clear = i < 2 ? looks.filter((_, n) => n % 2 === 0).map((placed) => nothingBefore(i, placed(widest)).toVar()) : [];
            places.forEach((p, n) => {
              const said = select(p.z.sub(texels[n]).mul(light.w).greaterThanEqual(0), float(1), float(0));
              sum.addAssign(i < 2 ? said.mul(clear[n >> 1]) : select(holds(p, vec3(0)), said, float(1)));
            });
          });
          open.assign(0);
        };
        if (i < 2) If(holds(q, reach), ask);
        else ask();
      });
    }
    const keep = mapsKeep(mid);
    const cell = over.keepShade(storageTexture3D(pictures.shade, ivec3(int(ix), int(iy), int(iz)), vec4(mix(float(1), sum.div(light.z), keep), 0, 0, 1)));
    cell.toWriteOnly();
    cell.toStack();
  })().compute(SHAFTS.cols * SHAFTS.rows * over.slices, [64]);
  // How much shade stands round about a place, on two grids that stand in the world (`SHAFT_ROUND`), one over the other in one picture. What
  // each cell sees itself first: the share of its looks the maps let the sun through to, and the share of them the maps could speak for.
  const { across, high, looks: roundLooks } = SHAFT_ROUND;
  const roundCell = (): { ix: Any; iy: Any; iz: Any; own: Any; wide: Any } => {
    const layer = uint(across * high);
    const at = instanceIndex.mod(layer);
    const iz = instanceIndex.div(layer).add(uint(first));
    return { ix: at.mod(uint(across)), iy: at.div(uint(across)), iz, own: iz.mod(uint(across)), wide: iz.greaterThanEqual(uint(across)) };
  };
  const keepRound = (into: Storage3DTexture, c: { ix: Any; iy: Any; iz: Any }, v: Any): void => {
    const cell = storageTexture3D(into, ivec3(int(c.ix), int(c.iy), int(c.iz)), v);
    cell.toWriteOnly();
    cell.toStack();
  };
  const looks = Fn(() => {
    const c = roundCell();
    const g = select(c.wide, rounds[1], rounds[0]).toVar('airNrGrid');
    const corner = vec3(float(c.ix).sub(across / 2), float(c.iy).sub(high / 2), float(c.own).sub(across / 2)).mul(g.w).add(g.xyz).toVar('airNrCorner');
    const sum = float(0).toVar('airNrSum');
    const known = float(0).toVar('airNrKnown');
    Loop({ start: 0, end: roundLooks, type: 'int', condition: '<', name: 'k' }, ({ k }: Any) => {
      const f = float(k);
      const o = corner.add(vec3(fract(f.mul(0.8191725).add(0.5)), fract(f.mul(0.6710436).add(0.5)), fract(f.mul(0.5497005).add(0.5))).mul(g.w));
      const told = throughMaps(o);
      const spoke = float(1).sub(float(told.open)).toVar('airNrSpoke');
      sum.addAssign(told.said.mul(spoke));
      known.addAssign(spoke);
    });
    keepRound(pictures.looks, c, vec4(sum.div(roundLooks), known.div(roundLooks), 0, 1));
  })().compute(across * high * across * 2, [64]);
  // Then each cell's mean with its neighbours', in eight filtered reads: the three cells each way weigh all but alike. What no map could
  // speak for has no say in it; where nothing round about is known, no shade is: a fiftieth of a cell in the sun is added to both sides of the
  // share, which moves a known one by next to nothing and is all there is where none is.
  const round = Fn(() => {
    const c = roundCell();
    const base = select(c.wide, float(across), float(0)).toVar('airNrBase');
    const sum = vec2(0).toVar('airNrBoth');
    for (const [x, y, z] of ROUND_READS) {
      const at = vec3(
        clamp(float(c.ix).add(0.5 + x), 0.5, across - 0.5).div(across),
        clamp(float(c.iy).add(0.5 + y), 0.5, high - 0.5).div(high),
        clamp(float(c.own).add(0.5 + z), 0.5, across - 0.5).add(base).div(across * 2),
      );
      sum.addAssign(vec4(texture3D(pictures.looks, at).level(0)).xy.div(ROUND_READS.length));
    }
    keepRound(pictures.round, c, vec4(sum.x.add(0.02).div(sum.y.add(0.02)), 0, 0, 1));
  })().compute(across * high * across * 2, [64]);
  // The fine grid's word, and toward its edge the wide one's: the one goes over into the other (`RoundJoins`) short of its last cells, whose
  // neighbours are none.
  const sunAbout = (o: Any): Any => {
    const half = vec3(across / 2, high / 2, across / 2);
    const place = (i: number): Any => o.sub(rounds[i].xyz).div(rounds[i].w).toVar(`airNrPlace${i}`);
    const told = (p: Any, i: number): Any => {
      const q = p.add(half);
      return float(texture3D(pictures.round, vec3(clamp(q.x, 0.5, across - 0.5).div(across), clamp(q.y, 0.5, high - 0.5).div(high), clamp(q.z, 0.5, across - 0.5).add(i * across).div(across * 2))).level(0).x);
    };
    const p = place(0);
    const out = (joins.by === 'eye' ? abs(o).div(half.mul(rounds[0].w)) : abs(p).div(half)).toVar('airNrOut');
    const wide = smoothstep(joins.over[0], joins.over[1], max(out.x, max(out.y, out.z))).toVar('airNrWide');
    const o0 = told(p, 0).toVar('airNrAbout');
    If(wide.greaterThan(0), () => {
      o0.assign(mix(o0, told(place(1), 1), wide));
    });
    if (joins.by === 'eye') {
      const far = abs(o).div(half.mul(rounds[1].w)).toVar('airNrFar');
      o0.assign(mix(o0, float(1), smoothstep(joins.ends[0], joins.ends[1], max(far.x, max(far.y, far.z)))));
    }
    return o0;
  };
  return { wayAt, mapsKeep, asked, sunAbout, shade, looks, round };
}
