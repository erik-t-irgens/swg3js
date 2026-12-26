// The engines' light: the fire in every nozzle, the soft plume behind it and the flare across one that is looked into, for every
// machine in sight, in three draws with a fixed number of places. Each frame the nearest machines' nozzles are written into one
// buffer all three read: where a nozzle is from the eye, its shape, its colours and how hard it burns. What they look like is
// `src/core/gpu/gpuEngines.ts`, the numbers `engineTune.ts`, the nozzles `nozzles.ts` and how hard they burn `engineThrust.ts`.
//
// They are drawn as the game's own glows are (`src/world/particles.ts`): in the air's haze and behind the clouds, in a room only
// through its door; the nozzle laid over the picture first, and the plume and the flare added to it (all three stand at one place, so they
// are drawn in the order they are made). They stand in the scene from the start, so every loading screen makes their programs,
// and a ship that appears, lights up or boosts builds nothing. A frame makes nothing here either: a machine's record is written
// once, and numbers go straight from fields into the buffer.
import * as THREE from 'three';
import { GPU } from '../core/gpuSwitch.ts';
import { plumeNoiseFrequency, type HeatPlumeSink } from '../world/heatSources.ts';
import { ACTOR_LAYER } from '../world/portalRender.ts';
import { shareRef } from '../world/stencilRef.ts';
import { ENGINE_CLOCK, ENGINE_LOOK, FAMILY_COLOURS, MOST_PLACES } from './engineTune.ts';
import type { EngineShow } from './engineThrust.ts';

/** Numbers a nozzle, nine fours: where and how bright, across and bow, up and ends, edge and heat, plume and length, core and seed, torn and band, the cone in its middle, the bell behind it. */
export const FLOATS = 36;
const NAMES = ['eAt', 'eSide', 'eUp', 'eEdge', 'ePlume', 'eCore', 'eMore', 'eSpike', 'eBell'];
/** The share of the places, at the end of the row, over which the last machines' lights fade once the row is full. */
const LAST = 0.12;

const eye = new THREE.Vector3();
const ahead = new THREE.Vector3();
const mid = new THREE.Vector3();
const world = new THREE.Matrix4();

/** Whether a node and everything above it is shown. */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export class EngineLook {
  readonly nozzles: THREE.Mesh;
  readonly plumes: THREE.Mesh;
  readonly flares: THREE.Mesh;
  /** The buffer every draw reads, and how many nozzles stand in it. */
  readonly data = new Float32Array(MOST_PLACES * FLOATS);
  count = 0;
  /** Beside each: how long its plume is with the slider's share left out, and how far its hot air has streamed, both metres. */
  private readonly air = new Float64Array(MOST_PLACES * 2);
  /** How many the machines in sight have between them, whatever there was room for. */
  wanted = 0;
  /** The player's own "Lens flare" setting: off, and no engine has one either. */
  lens = true;
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, FLOATS);
  private readonly range = { start: 0, count: 0 };
  /** The machines in sight, nearest first, and how far off each is. */
  private readonly near: (EngineShow | null)[] = [];
  private readonly far = new Float64Array(1024);

  constructor(scene: THREE.Scene) {
    this.nozzles = this.mesh('nozzles', nozzleShape(), THREE.DoubleSide);
    this.plumes = this.mesh('plumes', plumeShape(), THREE.BackSide);
    this.flares = this.mesh('flares', flareShape(), THREE.DoubleSide);
    scene.add(this.nozzles, this.plumes, this.flares);
  }

  private mesh(kind: 'nozzles' | 'plumes' | 'flares', shape: THREE.InstancedBufferGeometry, side: THREE.Side): THREE.Mesh {
    const name = `engine ${kind}`;
    NAMES.forEach((n, i) => shape.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    shape.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name,
      // Drawn by a graph of its own; the text only tells them apart.
      vertexShader: `void main() { gl_Position = vec4(2.0); } // ${name}`,
      transparent: true,
      depthWrite: false,
      side,
      blending: kind === 'nozzles' ? THREE.CustomBlending : THREE.AdditiveBlending,
      // The nozzle's light whole, and as much of what is behind it kept as it does not hide.
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    // In a room's pass only where its door shows it, as every glow of the game's.
    if (GPU.webgpu) {
      Object.assign(material, { stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilFuncMask: 0xff, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
      shareRef(material);
    }
    material.userData.gpuStandIn = () => GPU.rt!.standIns.engines(kind);
    material.userData.unlit = true;
    material.userData.dry = true;
    const mesh = new THREE.Mesh(shape, material);
    mesh.name = name;
    mesh.userData.noBox = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 12;
    mesh.layers.enable(ACTOR_LAYER);
    mesh.visible = false;
    return mesh;
  }

  /** The frame's engines, seen from `camera`: every machine of ours, then other players'. */
  update(dt: number, camera: THREE.Camera, ours: readonly { readonly engineShow: EngineShow | null }[], others: readonly EngineShow[] = NOBODY): void {
    ENGINE_CLOCK.at = (ENGINE_CLOCK.at + dt / ENGINE_CLOCK.every) % 1;
    eye.setFromMatrixPosition(camera.matrixWorld);
    ahead.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    let n = 0;
    for (let i = 0; i < ours.length; i++) {
      const show = ours[i].engineShow;
      if (show) n = this.place(show, n);
    }
    for (let i = 0; i < others.length; i++) n = this.place(others[i], n);
    let wanted = 0;
    for (let i = 0; i < n; i++) wanted += this.near[i]!.nozzles.length;
    this.wanted = wanted;
    this.count = 0;
    const places = Math.min(MOST_PLACES, Math.max(0, Math.round(ENGINE_LOOK.places)));
    for (let i = 0; i < n; i++) {
      if (this.count < places) this.write(this.near[i]!, i, places);
      this.near[i] = null;
    }
    const drawn = this.count > 0;
    this.nozzles.visible = drawn;
    this.plumes.visible = drawn && ENGINE_LOOK.plume > 0;
    this.flares.visible = drawn && this.lens && ENGINE_LOOK.flare > 0;
    if (!drawn) return;
    this.stand(this.nozzles);
    this.stand(this.plumes);
    this.stand(this.flares);
    this.range.count = this.count * FLOATS;
    if (this.buffer.updateRanges.length === 0) this.buffer.updateRanges.push(this.range);
    this.buffer.needsUpdate = true;
  }

  /** One of the draws put at the eye, with as many nozzles as the frame has. */
  private stand(mesh: THREE.Mesh): void {
    (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count;
    mesh.matrix.makeTranslation(eye);
    mesh.matrixWorld.copy(mesh.matrix);
  }

  /** A machine put where its distance has it in the row, if any of its engines can be seen; back comes how many stand in the row. */
  private place(show: EngineShow, n: number): number {
    if (!show.nozzles.length || n >= this.far.length || !shown(show.group)) return n;
    const T = show.thrust;
    if (T.level < 0.003 && T.hot < 0.02 && T.boost < 0.003) return n;
    mid.setFromMatrixPosition(show.group.matrixWorld).sub(eye);
    const far = Math.sqrt(mid.x * mid.x + mid.y * mid.y + mid.z * mid.z);
    // Behind the eye with all its length, or too far to be a light.
    if (far - show.long > ENGINE_LOOK.reach || mid.x * ahead.x + mid.y * ahead.y + mid.z * ahead.z < -2 * show.long - 5) return n;
    let i = n;
    for (; i > 0 && this.far[i - 1] > far; i--) {
      this.far[i] = this.far[i - 1];
      this.near[i] = this.near[i - 1];
    }
    this.far[i] = far;
    this.near[i] = show;
    return n + 1;
  }

  /** One machine's nozzles into the buffer. */
  private write(show: EngineShow, at: number, places: number): void {
    const T = ENGINE_LOOK;
    const F = T.families[show.family];
    const C = FAMILY_COLOURS[show.family];
    const thrust = show.thrust;
    const d = this.data;
    const clock = ENGINE_CLOCK.at * Math.PI * 2;
    const reach = Math.min(1, Math.max(0, (T.reach - this.far[at]) / (T.reach * 0.25)));
    // The fade over the last places comes in as they fill, so that no light steps when one more ship asks for a place.
    const last = places * LAST;
    const full = Math.min(1, Math.max(0, (this.wanted - places + last) / last));
    let carrier: THREE.Object3D | null = null;
    for (let i = 0; i < show.nozzles.length && this.count < places; i++) {
      const z = show.nozzles[i];
      const turn = z.booster || i >= thrust.lights.length ? 1 : thrust.lights[i];
      const share = turn * show.sides[z.side];
      let light = (z.booster ? thrust.boost : thrust.level * (1 + T.boostLight * thrust.boost)) * (1 + T.leapLight * thrust.surge) * share;
      const hot = (z.booster ? thrust.boost : thrust.hot) * turn;
      if (light < 0.003 && hot < 0.02) continue;
      // Two waves that never fall in step make the flicker, and an ill engine drops out now and then.
      const s = z.seed * 40;
      const waver = Math.sin(clock * 83 + s) * Math.sin(clock * 131 + s * 1.7);
      const gasp = Math.max(0, Math.sin(clock * 37 + s * 2.3) * Math.sin(clock * 59 + s));
      // And no two of a ship's burn quite alike: a little more here and less there, and which is which changes slowly.
      const own = Math.sin(clock * 2 + s) * 0.6 + Math.sin(clock * 3 + s * 2.9) * 0.4;
      const flicker = (1 + T.apart * own) * (1 + T.flicker * waver - thrust.ill * T.ill * gasp);
      light *= flicker;
      const room = full > 0 ? 1 - full * Math.max(0, 1 - (places - this.count) / last) : 1;
      // The nozzle's own place now: what carries it has moved since the last picture.
      const o = z.object;
      if (o.parent !== carrier) {
        carrier = o.parent;
        carrier?.updateWorldMatrix(true, false);
      }
      if (carrier) world.multiplyMatrices(carrier.matrixWorld, o.matrix);
      else world.copy(o.matrix);
      const e = world.elements;
      const long = 2 * z.b * (z.booster ? T.full * thrust.boost : thrust.long) * F.long * share;
      this.air[this.count * 2] = long;
      this.air[this.count * 2 + 1] = thrust.blown;
      const k = this.count++ * FLOATS;
      d[k] = e[12] - eye.x;
      d[k + 1] = e[13] - eye.y;
      d[k + 2] = e[14] - eye.z;
      d[k + 3] = light;
      d[k + 4] = e[0] * z.a;
      d[k + 5] = e[1] * z.a;
      d[k + 6] = e[2] * z.a;
      d[k + 7] = z.bow;
      d[k + 8] = e[4] * z.b;
      d[k + 9] = e[5] * z.b;
      d[k + 10] = e[6] * z.b;
      d[k + 11] = z.ends;
      d[k + 12] = C.edge[0];
      d[k + 13] = C.edge[1];
      d[k + 14] = C.edge[2];
      d[k + 15] = hot;
      d[k + 16] = C.plume[0] + (C.pushed[0] - C.plume[0]) * thrust.boost;
      d[k + 17] = C.plume[1] + (C.pushed[1] - C.plume[1]) * thrust.boost;
      d[k + 18] = C.plume[2] + (C.pushed[2] - C.plume[2]) * thrust.boost;
      d[k + 19] = long * T.plume * (0.5 + 0.5 * flicker);
      d[k + 20] = C.core[0];
      d[k + 21] = C.core[1];
      d[k + 22] = C.core[2];
      d[k + 23] = z.seed;
      d[k + 24] = F.tear;
      d[k + 25] = z.band ? 1 : 0;
      d[k + 26] = reach * room;
      d[k + 27] = 0;
      // The cone: its radius at the light, how that shrinks a metre behind it, the first as a share of the nozzle's, and how far out its end is.
      d[k + 28] = z.spike[0];
      d[k + 29] = z.spike[1] > 0 ? z.spike[0] / z.spike[1] : 0;
      d[k + 30] = z.spike[0] / z.b;
      d[k + 31] = z.spike[2];
      // The bell: how deep, in half heights of its mouth (never quite flat: its wall has to lean somewhere), and how wide the burning plate at
      // its end is against the mouth. Where a cone stands in it the metal itself is the inside, and the light the ring at the mouth.
      const open = z.spike[0] === 0;
      d[k + 32] = open ? Math.max(0.05, 2 * F.bell) : 0.05;
      d[k + 33] = open ? F.plate : 1;
      d[k + 34] = open && !z.band ? F.face : 0;
      d[k + 35] = 0;
    }
  }

  /**
   * The hot air behind every engine lit in this frame, told to the heat haze nearest first: the very rows drawn above, so the shimmer
   * leaves where the light does, along it and as wide, and goes with it. It reaches past the plume, and stays where the plume's own
   * slider takes that away.
   */
  shimmer(sink: HeatPlumeSink): void {
    const T = ENGINE_LOOK;
    if (!(T.shimmer > 0)) return;
    const d = this.data;
    const p = sink.next;
    for (let i = 0; i < this.count; i++) {
      const k = i * FLOATS;
      const a = Math.sqrt(d[k + 4] * d[k + 4] + d[k + 5] * d[k + 5] + d[k + 6] * d[k + 6]);
      const b = Math.sqrt(d[k + 8] * d[k + 8] + d[k + 9] * d[k + 9] + d[k + 10] * d[k + 10]);
      p.x = eye.x + d[k];
      p.y = eye.y + d[k + 1];
      p.z = eye.z + d[k + 2];
      p.dx = d[k + 5] * d[k + 10] - d[k + 6] * d[k + 9];
      p.dy = d[k + 6] * d[k + 8] - d[k + 4] * d[k + 10];
      p.dz = d[k + 4] * d[k + 9] - d[k + 5] * d[k + 8];
      p.sx = d[k + 4] / a;
      p.sy = d[k + 5] / a;
      p.sz = d[k + 6] / a;
      p.wide = a > b ? a - b : 0;
      p.r0 = b;
      p.r1 = b * T.shimmerWide;
      p.length = this.air[i * 2] * T.shimmerLong;
      // Torn fire stirs the air the most.
      p.heat = d[k + 3] * (1 + 0.3 * d[k + 24]) * T.shimmer;
      p.phase = this.air[i * 2 + 1] * plumeNoiseFrequency(p.r1) + d[k + 23];
      if (!sink.put()) return;
    }
  }
}
const NOBODY: readonly EngineShow[] = [];

/** The nozzle: a strip from end to end, cut fine enough to follow a band round a hull. */
function nozzleShape(): THREE.InstancedBufferGeometry {
  const cuts = 24;
  const p: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= cuts; i++) p.push((i / cuts) * 2 - 1, -1, 0, (i / cuts) * 2 - 1, 1, 0);
  for (let i = 0; i < cuts; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}

/** How far to either side of a flare's middle line its level streak is drawn, in half heights of its glow: past that a hundred thousandth of it is left. */
export const STREAK = 0.12;
/**
 * The flare, lying flat to the picture: eight-sided round its glow, with an arm to each side no higher than its streak, so the wide empty corners over and under
 * the streak cost no pixel. The third number is 1 for the arms' ends, which reach as far as the streak runs.
 */
function flareShape(): THREE.InstancedBufferGeometry {
  const c = Math.SQRT2 - 1;
  const g = new THREE.InstancedBufferGeometry();
  // Round the glow, from the right arm's lower corner; then the arms' ends, right and left.
  g.setAttribute('position', new THREE.Float32BufferAttribute([1, -STREAK, 0, 1, STREAK, 0, 1, c, 0, c, 1, 0, -c, 1, 0, -1, c, 0, -1, STREAK, 0, -1, -STREAK, 0, -1, -c, 0, -c, -1, 0, c, -1, 0, 1, -c, 0, 1, -STREAK, 1, 1, STREAK, 1, -1, STREAK, 1, -1, -STREAK, 1], 3));
  const index = [0, 12, 13, 0, 13, 1, 6, 14, 15, 6, 15, 7];
  for (let i = 1; i < 11; i++) index.push(0, i, i + 1);
  g.setIndex(index);
  return g;
}

/** The plume: the box its light is looked for in, from the nozzle (z 0) to its tail (z 1). */
function plumeShape(): THREE.InstancedBufferGeometry {
  const box = new THREE.BoxGeometry(2, 2, 1).translate(0, 0, 0.5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', box.getAttribute('position'));
  g.setIndex(box.getIndex());
  return g;
}
