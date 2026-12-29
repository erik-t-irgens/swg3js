// A made storm's field on the card (its pure part, what its points hold and when they are written, is `cloudHeroField.ts`; its compute is built by the march's module,
// `cloudMarch.ts`' `heroFieldCompute`, from the storm's own rule, and handed in here). This holds the picture and the frame's one dispatch.
//
// The picture is a one-byte storage texture written on compute (as the clouds' noise volumes are, `cloudRecipeGpu.ts`) and read smoothly, its sides held. It is made with
// the storm's programs and let go with them: a world whose weather may bring a big storm holds it from its loading screen on, storm or none, and a sky that cannot
// have one holds none. A dispatch writes whole rows of height, its size a kept array written in place, so a frame allocates nothing.
import * as THREE from 'three/webgpu';
import { Storage3DTexture } from 'three/webgpu';
import { markCloudComputes } from '../../core/gpu/bindingCensus.ts';
import { FIELD_FROM_AT, FIELD_MEGABYTES, FIELD_N, FieldClock } from './cloudHeroField.ts';
import { HERO_FIELD_U, vectorsInto } from './cloudHeroGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The points a workgroup writes: eight by eight of one row of height. */
export const FIELD_GROUP: readonly [number, number, number] = [8, 8, 1];

export class HeroField {
  readonly picture: Storage3DTexture;
  /** When it is written and how much of it (`FieldClock`), its seconds of the frame written by the caller (`clock.dt`). */
  readonly clock = new FieldClock();
  /** Whether its compute can be dispatched (one drawn before it lands throws in the frame). */
  landed = false;
  private readonly node: Any;
  private compiling: Promise<void> | null = null;
  private readonly size: [number, number, number] = [FIELD_N.along / FIELD_GROUP[0], FIELD_N.across / FIELD_GROUP[1], 1];

  /** `make` builds the compute that writes the picture it is handed. */
  constructor(make: (picture: Storage3DTexture) => Any) {
    const t = new Storage3DTexture(FIELD_N.along, FIELD_N.across, FIELD_N.up);
    t.name = 'fx.gpu.clouds.hero.field';
    t.type = THREE.UnsignedByteType;
    t.format = THREE.RGBAFormat;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    (t as Any).wrapR = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    this.picture = t;
    this.node = make(t);
    // (By a mark of its own: refused by the card, it sets the storm alone down and never the clouds.)
    markCloudComputes([this.node], 'field-hero');
  }

  /** Its compute made off the frame, once; answers its landing. */
  compile(renderer: Any): Promise<void> {
    this.compiling ??= Promise.resolve(renderer.compileComputeAsync([this.node])).then(() => {
      this.landed = true;
    });
    return this.compiling;
  }

  /** The frame's part of it, its compute landed: the clock's step, and what it asks for written. It may be read from the first frame it runs on, since that one writes it whole. Allocates nothing. */
  frame(renderer: Any): void {
    if (!this.landed) return;
    const c = this.clock;
    c.step();
    if (c.rows > 0) this.write(renderer, c.from, c.rows);
  }
  /** `rows` rows of height from `from` on, written from the clock's numbers. */
  write(renderer: Any, from: number, rows: number): void {
    const H = HERO_FIELD_U.h;
    vectorsInto(H, this.clock.numbers);
    H[FIELD_FROM_AT].z = from;
    this.size[2] = rows;
    renderer.compute(this.node, this.size);
  }

  /** The field in words (the console's). */
  report(): Record<string, unknown> {
    const c = this.clock;
    return { points: [FIELD_N.along, FIELD_N.across, FIELD_N.up], megabytes: Math.round(FIELD_MEGABYTES * 10) / 10, landed: this.landed, written: c.written, writtenWhole: c.wholes, rounds: c.rounds, rows: c.rows };
  }

  dispose(): void {
    this.landed = false;
    this.node.dispose?.();
    this.picture.dispose();
  }
}
