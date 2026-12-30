// The sun's rays in the thin dust of a space zone (`src/space/spaceDust.ts` says where it hangs and how thick it is where the eye is): what the
// ground's light shafts are to a wood (`airShafts.ts`), with nothing of the ground's air.
//
// From half a metre to where the sun's shadow maps end the view is laid in the shafts' own near cells, each of which asks the maps how much of
// the sun gets to it (`mapShade.ts`), and what those cells are too coarse for is worked along lines round the sun (`thinFan.ts`). There is no sky, no
// height, no cloud and no land in it, and so no far cells: past the maps nothing throws a shade one could see. Light is only ever put on, and
// only where shade stands about or inside a nebula, so black stays black round a ship by itself and no star goes out.
//
// The programs are made and built once, behind the loading screen a zone is first come to by, whether the rays are on or not, since a jump from
// one zone to another has no screen. No switch, no quality and no dust builds another. While no dust is about nothing is sent to the card, and the haze pass
// draws the graph it draws without any of this (`airHaze.ts`).
//
// Everything a frame writes goes into vectors the uniforms hold, and nothing is made.
import * as THREE from 'three';
import { Storage3DTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { COMPUTE_MARKS, markComputes } from '../../core/gpu/bindingCensus.ts';
import { HeldNodes, rebindTextures } from '../../core/gpu/swapTexture.ts';
import { DUST_HAZE, SPACE_RAYS, SpaceDust } from '../../space/spaceDust.ts';
import type { GpuSpaceRays, SpaceRaysReport } from '../../core/gpuSwitch.ts';
import { halfPicture } from './airPictures.ts';
import { SHAFTS, SHAFT_FROM_M, SHAFT_ROUND, SHAFT_SUN, hazePhase, lawNodes, nearSliceAt, nearSliceEnd } from './airShafts.ts';
import { smoothRead } from './hazeRead.ts';
import { SunMaps, cellsStand, mapShade, type RoundJoins } from './mapShade.ts';
import { FAN } from './thinRays.ts';
import { ThinFan, fanCompute, sentWriter, thinReader } from './thinFan.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, clamp, float, instanceIndex, int, ivec3, max, min, mix, renderGroup, storageTexture3D, texture3D, texture3DLoad, textureLoad, uint, uniform, vec3, vec4 } = TSL as Any;

const LAW = lawNodes(TSL);

/**
 * The two grids of the shade round about, each a cell's edge in metres: three times the ground's, for what stands about here is a station, a hull or a rock of
 * a hundred metres and not a trunk. The fine one tells of some 36 m round a place and the wide one of 120.
 */
export const SPACE_ROUND = [24, 80] as const;
/** The one goes over into the other by how far off the eye a place is, which no whole cell crossed moves: a fighter crosses a wide one in half a second. */
export const SPACE_JOINS: RoundJoins = { by: 'eye', over: [0.55, 0.75], ends: [0.6, 0.82] };

/** What the light is stored times in the half floats, as the haze's own by day (`AIR_STORE`), and the most they are handed. */
const STORE = 1024;
const STORE_MOST = 65000;

export class SpaceRays implements GpuSpaceRays {
  /** The zone's dust, stepped here: the world lays each zone's and says how long each frame was. */
  readonly dust = new SpaceDust();
  /**
   * Near slices, what a distance is taken times to lie one slice nearer (`lit`), where the maps end (metres) and the logarithm of that over the
   * first slice's end (`SunMaps.tell`).
   */
  readonly near = new THREE.Vector4(0, 0.5, 700.5, 7.5);
  /** Columns and rows, and one cell's width and height a metre off. */
  private readonly cell = new THREE.Vector4(1.5, 1.5, 0.5, 0.5);
  /** (unused, how much of the sun's shade is asked for, the looks a cell takes at the maps, which way their depth runs.) */
  private readonly light = new THREE.Vector4(0.5, 0.5, 16.5, 0.5);
  /** The way to the sun, and the share of the light that stands with no shade about. */
  private readonly sun = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** The light a kilometre of the dust sends on, its colour and the sun's in it, before how much of that goes this way; and how far forward it throws it. */
  private readonly send = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  /** In y the first layer of the grids worked this frame. */
  private readonly paged = new THREE.Vector2(0.5, 0.5);
  private readonly store = new THREE.Vector2(STORE, 0.5);
  private readonly turn = new THREE.Matrix4();
  private readonly projInv = new THREE.Matrix4();
  private readonly zero = new THREE.Vector3(0, 0, 0);
  private readonly one = new THREE.Vector3(1, 1, 1);
  readonly maps = new SunMaps(SPACE_ROUND, this.paged);
  readonly thin = new ThinFan(this.store, 'space');
  /** The light gathered as far as each slice's end, and how much of the sun the maps let to each cell: a texel each while none stand. */
  volume = halfPicture(new Storage3DTexture(1, 1, 1), 'space-rays');
  private shade = halfPicture(new Storage3DTexture(1, 1, 1), 'space-rays-shade');
  private readonly volumeNodes = new HeldNodes();
  private readonly shadeNodes = new HeldNodes();
  private readonly looks = halfPicture(new Storage3DTexture(SHAFT_ROUND.across, SHAFT_ROUND.high, SHAFT_ROUND.across * 2), 'space-rays-looks');
  private readonly round = halfPicture(new Storage3DTexture(SHAFT_ROUND.across, SHAFT_ROUND.high, SHAFT_ROUND.across * 2), 'space-rays-round');
  readonly shadeNode: Any;
  readonly looksNode: Any;
  readonly roundNode: Any;
  readonly sumNode: Any;
  readonly thinNode: Any;
  /** What a frame sends, without the thin rays and with them (kept lists: three keeps its records of a dispatch by the list). */
  private readonly cellNodes: Any[];
  private readonly allNodes: Any[];
  private readonly renderer: Any;
  /** Whether the last frame worked them: only then does the haze pass lay them on. */
  worked = false;
  private readonly readThin: (way: Any, dist: Any, tag: string) => Any;
  private readonly readCells: (at: Any, dist: Any) => Any;
  private readonly before: (dist: Any) => Any;
  private built: Promise<void> | null = null;

  constructor(renderer: Any) {
    this.renderer = renderer;
    const live = (v: unknown): Any => uniform(v).setGroup(renderGroup);
    const near = live(this.near);
    const cell = live(this.cell);
    const light = live(this.light);
    const sun = live(this.sun);
    const send = live(this.send);
    const turn = live(this.turn);
    const projInv = live(this.projInv);
    const storeK = live(this.store).x;
    const matrices = this.maps.matrices.map((m) => live(m));
    const begins = live(this.maps.begins);
    const maps = matrices.map((_, i) => this.maps.keep(i, textureLoad(this.maps.pictures[i])));
    const sliceEnd = (i: Any): Any => nearSliceEnd(LAW, i, near.x, near.w);
    const q = mapShade({ maps, matrices, begins, light, cell, end: near.z, rounds: this.maps.rounds.map((g) => live(g)), first: live(this.paged).y, turn, projInv, way: 'dustWay', sliceEnd, slices: SHAFTS.slices, pictures: { shade: this.shade, looks: this.looks, round: this.round }, keepShade: (n) => this.shadeNodes.keep(n), joins: SPACE_JOINS }, TSL);
    /**
     * Each column summed from the eye outward. What a slice sends is the dust's light by the angle to the sun (`hazePhase`, most of it straight on), as much of
     * it as shade stands about or as a nebula shows by itself, and of that what the maps let the sun through to.
     */
    const sum = Fn(() => {
      const cols = uint(cell.x);
      const ix = instanceIndex.mod(cols);
      const iy = instanceIndex.div(cols);
      const d = q.wayAt(ix, iy);
      const phase = hazePhase(LAW, d.dot(sun.xyz).toVar('dustCos'), send.w);
      const all = send.rgb.mul(storeK).mul(phase).mul(light.y).toVar('dustAll');
      const L = vec3(0).toVar('dustL');
      const from = float(0).toVar('dustFrom');
      const sent = sentWriter(this.thin, { x: ix, y: iy }, near.x);
      Loop({ start: 0, end: int(near.x), type: 'int', condition: '<' }, ({ i }: Any) => {
        const to = sliceEnd(float(i)).toVar('dustTo');
        const mid = from.add(to).mul(0.5).toVar('dustMid');
        const dt = to.sub(from).div(1000).toVar('dustDt');
        const n = float(this.shadeNodes.keep(texture3DLoad(this.shade, ivec3(int(ix), int(iy), i))).x).toVar('dustN');
        const keep = q.mapsKeep(mid).toVar('dustKeep');
        // With the maps' word goes the light: past where they tell of shade there is none to tell a ray by.
        const about = mix(float(1), q.sunAbout(d.mul(mid)), keep).toVar('dustAbout');
        const here = all.mul(max(q.asked(about), sun.w.mul(keep))).toVar('dustHere');
        L.addAssign(here.mul(dt).mul(n));
        If(sent.on, () => {
          sent.keep(i, here, n, dt);
        });
        from.assign(to);
        const into = this.volumeNodes.keep(storageTexture3D(this.volume, ivec3(int(ix), int(iy), i), vec4(min(L, STORE_MOST), 1)));
        into.toWriteOnly();
        into.toStack();
      });
    })().compute(SHAFTS.cols * SHAFTS.rows, [64]);
    const smoothly = (at: Any): ((one: (at: Any) => Any) => Any) => smoothRead(at, cell.xy, TSL);
    const thin = fanCompute(this.thin, { maps, matrices, deeper: light.w, begins, turn, tan: cell.xy.mul(cell.zw).mul(0.5), slices: near.x, end: near.z, keep: q.mapsKeep, smoothly });
    this.shadeNode = q.shade;
    this.looksNode = q.looks;
    this.roundNode = q.round;
    this.sumNode = sum;
    this.thinNode = thin;
    this.cellNodes = [q.shade, q.looks, q.round, sum];
    this.allNodes = [...this.cellNodes, thin];
    markComputes(this.allNodes, COMPUTE_MARKS.haze);
    this.readThin = thinReader(this.thin);
    this.readCells = (at, dist) => {
      // By the law the slices are laid by, and between two of their ends by the logarithm of the distance; nearer than the first, as much of it as lies before.
      const w = nearSliceAt(LAW, dist, near.x, near.w).add(0.5).div(near.x).toVar();
      return vec4(smoothly(at)((p) => this.volumeNodes.keep(texture3D(this.volume, vec3(p, w))).level(0))).rgb.mul(clamp(dist.div(SHAFT_FROM_M), 0, 1)).div(storeK);
    };
    this.before = (dist) => dist.mul(near.y);
  }

  /**
   * The light the dust puts on, in the scene's units, `dist` metres along the unit way `way`, whose place on the screen is `at` (0 to 1, its rows from below). For
   * the haze pass alone, in its graph for space.
   *
   * Told by the slices that end before that place, and so one slice nearer than it lies. A slice is up to a quarter as thick as it is far off and holds one
   * light for all of it: read at the place itself, a wall all in shade wore part of the light that stands behind it, as if the sun shone through. What is
   * left out is what the dust sends on over the last slice before a thing. The sky lies past every slice and has all of it.
   */
  lit(at: Any, way: Any, dist: Any): Any {
    const to = this.before(dist).toVar('dustBefore');
    return max(this.readCells(at, to).add(vec3(this.readThin(way, to, 'Dust'))), vec3(0));
  }

  /** Every program built, behind a loading screen: once a session. */
  stand(): Promise<void> {
    this.built ??= Promise.resolve(this.renderer.compileComputeAsync?.(this.allNodes)).then(
      () => undefined,
      (err: unknown) => console.warn('space: the rays\' programs were not built ahead', err),
    );
    return this.built;
  }

  /** Whether the page, the quality and the shadows let them stand at all. */
  get wanted(): boolean {
    return SPACE_RAYS.on && SPACE_RAYS.strength > 0 && cellsStand(this.renderer);
  }

  /** A frame in a space zone. The pictures are laid as a zone is come to and as the quality or the switch moves, never as dust comes near. */
  frame(camera: THREE.PerspectiveCamera): void {
    this.worked = false;
    const dust = this.dust;
    const any = dust.step(camera.matrixWorld.elements);
    const slices = this.wanted ? SHAFTS.slices : 0;
    if (this.near.x !== slices || (slices > 0 && (this.cell.x !== SHAFTS.cols || this.cell.y !== SHAFTS.rows || this.thin.ways !== SHAFTS.thin))) this.lay(slices);
    const sun = SHAFT_SUN.light;
    const node = SHAFT_SUN.node;
    // (In a jump's closed tunnel the camera draws no farther than the tunnel, and nothing of the zone: no dust of it either.)
    if (slices === 0 || !any || sun === null || !this.maps.take() || camera.far < node.maxFar) {
      this.maps.holds = false;
      return;
    }
    // The light the ships are lit by, whatever dims it (`zoneLight.ts`: in a planet's shadow it goes, and the rays with it).
    const glow = sun.visible ? (DUST_HAZE * SPACE_RAYS.strength * sun.intensity) : 0;
    const S = this.send;
    const now = dust.now;
    const r = now[6] * glow * sun.color.r;
    const g = now[7] * glow * sun.color.g;
    const blue = now[8] * glow * sun.color.b;
    // As much of the colour left out as `pale` says, and none inside a nebula, the brightness kept.
    const pale = SPACE_RAYS.pale * (1 - now[9]);
    const grey = (0.2126 * r + 0.7152 * g + 0.0722 * blue) * pale;
    S.x = r * (1 - pale) + grey;
    S.y = g * (1 - pale) + grey;
    S.z = blue * (1 - pale) + grey;
    S.w = SPACE_RAYS.forward;
    if (!(S.x > 0 || S.y > 0 || S.z > 0)) {
      this.maps.holds = false;
      return;
    }
    this.turn.compose(this.zero, camera.quaternion, this.one);
    this.projInv.copy(camera.projectionMatrixInverse);
    const N = this.near;
    const L = this.light;
    this.maps.tell(true, N, this.cell, L, this.projInv);
    N.y = Math.exp(-N.w / (N.x - 1));
    L.y = node.lights[0].shadow.intensity;
    const a = sun.position;
    const b = sun.target.position;
    const x = a.x - b.x;
    const y = a.y - b.y;
    const z = a.z - b.z;
    const far = Math.sqrt(x * x + y * y + z * z);
    const D = this.sun;
    D.x = x / far;
    D.y = y / far;
    D.z = z / far;
    D.w = SPACE_RAYS.open * now[9];
    this.maps.place(camera, L, this.looksNode, this.roundNode);
    const thin = this.thin.ways > 0;
    if (thin) this.thin.tell(node.lights, N);
    else this.thin.rest();
    this.renderer.compute(thin ? this.allNodes : this.cellNodes);
    this.maps.holds = true;
    this.worked = true;
  }

  /** The zone goes and its dust with it: nothing of them is laid on until the next one's. */
  rest(): void {
    this.dust.lay(null);
    this.maps.holds = false;
    this.worked = false;
  }

  /** The zone is left for a world: what the pictures take of the card is given back. The next zone's first frame, behind its screen, lays them again. */
  letGo(): void {
    this.rest();
    if (this.near.x > 0) this.lay(0);
  }

  /** The pictures laid for `slices` near slices at the quality's columns and rows, or for none: every node over the old ones handed the new, and only then the old let go. */
  private lay(slices: number): void {
    const old = [this.volume, this.shade, this.thin.picture, this.thin.sent];
    const on = slices > 0;
    const cols = on ? SHAFTS.cols : 1;
    const rows = on ? SHAFTS.rows : 1;
    this.near.x = slices;
    this.cell.x = on ? cols : 1.5;
    this.cell.y = on ? rows : 1.5;
    this.volume = halfPicture(new Storage3DTexture(cols, rows, on ? slices : 1), 'space-rays');
    this.shade = halfPicture(new Storage3DTexture(cols, rows, on ? slices : 1), 'space-rays-shade');
    this.volumeNodes.setAll(this.volume);
    this.shadeNodes.setAll(this.shade);
    this.thin.rest();
    const now = [this.volume, this.shade, ...this.thin.lay(on ? SHAFTS.thin : 0, cols, rows, on ? slices : 1)];
    const rebound = rebindTextures(this.renderer, old, () => now);
    // With three's records out of reach the old ones are kept rather than destroyed under a draw (`airTables.ts`).
    if (rebound !== null) for (const t of old) t.dispose();
    this.maps.holds = false;
    this.shadeNode.count = cols * rows * (on ? slices : 1);
    this.sumNode.count = cols * rows;
  }

  /** What the pictures take of the card's memory, MB. */
  get mb(): number {
    let sum = this.thin.mb;
    for (const t of [this.volume, this.shade, this.looks, this.round]) {
      const { width, height, depth } = t.image as { width: number; height: number; depth: number };
      sum += (width * height * depth * 8) / 1048576;
    }
    return sum;
  }

  report(): SpaceRaysReport {
    const n = (v: number): number => Number(v.toFixed(5));
    return {
      worked: this.worked,
      wanted: this.wanted,
      cells: this.near.x > 0 ? [this.cell.x, this.cell.y, this.near.x] : null,
      thinWays: this.thin.ways,
      lines: this.thin.ways > 0 ? FAN.lines : 0,
      mapsEnd: n(this.near.z),
      sends: this.worked ? [n(this.send.x), n(this.send.y), n(this.send.z)] : [0, 0, 0],
      open: this.worked ? n(this.sun.w) : 0,
      mb: Number(this.mb.toFixed(1)),
    };
  }
}

/** The session's one, made at the first zone come to. */
let ONE: SpaceRays | null = null;
export function spaceRaysOf(renderer: Any): SpaceRays {
  return (ONE ??= new SpaceRays(renderer));
}

/** The one made, if any: what the haze pass builds its graph for space over, and asks whether there is anything to lay. */
export const spaceRaysNow = (): SpaceRays | null => ONE;
