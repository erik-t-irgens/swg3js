// The passes the game has today, repaired and put in the order that makes each of them mean
// something: the picture is cleaned of pixels that are not numbers, the camera's movement smears
// it, the bright parts spill over, the tone curve and the colour space are applied once, the edges
// are smoothed, and a debug view can replace the lot with one of the shared products.
//
// The motion blur reads the frame's own depth. That only works because the scene has a target of its
// own that nothing in the chain writes into: a pass that writes into the very buffer whose depth it
// samples has its draw thrown away by the browser.
import * as THREE from 'three';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { HeldBloomPass } from './bloomHold.ts';
import type { FxPassId, FxProductId, FxSettings } from '../fxRegistry.ts';
import type { FxFrameContext } from './context';
import { NO_PRODUCTS, ShaderFxPass, ThreePassAdapter, type FxDebugTexture, type FxWarmItem } from './pass';
import { FX_FULLSCREEN_VERTEX, FX_LINEARIZE } from './glsl';

/**
 * A pixel that is not a number (a material that divided by zero: a degenerate tangent, a zero
 * roughness against a reflection) is black on the screen, and the bloom's blur spreads it into a
 * black box the size of its coarsest level. Such pixels are made black and opaque before anything
 * else sees them, and the brightest are held to a ceiling.
 */
const SANITIZE = {
  uniforms: { tScene: { value: null as THREE.Texture | null } },
  vertexShader: FX_FULLSCREEN_VERTEX,
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tScene, vUv);
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 256.0), 1.0);
    }
  `,
};

export class SanitizePass extends ShaderFxPass {
  readonly id: FxPassId = 'sanitize';

  constructor() {
    // The only pass that reads the scene target's colour, so it takes no input from the chain.
    super(SANITIZE, null);
  }

  prepare(ctx: FxFrameContext): void {
    this.material.uniforms.tScene.value = ctx.sceneColor;
  }
}

export class BloomPass extends ThreePassAdapter {
  readonly id: FxPassId = 'bloom';
  private readonly bloom: UnrealBloomPass;

  constructor(width: number, height: number, strength: number) {
    // The full size goes in: the pass halves whatever it is given, so passing half meant the
    // bright target started at a quarter and the glow grew wider after every resize.
    // Three's pass with three 0.185's blur held in it (`bloomHold.ts`): 0.187 reads the blur's taps in pairs, which
    // moved the glow's shape on the four levels that read a level twice their size.
    const inner = new HeldBloomPass(new THREE.Vector2(width, height), strength, 0.5, 0.85);
    super(inner);
    this.bloom = inner;
  }

  /** The blurred levels, coarsest last; the lens flare reuses them rather than blurring again. */
  get mips(): THREE.Texture[] {
    return this.bloom.renderTargetsVertical.map((t) => t.texture);
  }

  enabled(ctx: FxFrameContext): boolean {
    return ctx.settings.bloomStrength > 0;
  }

  reason(ctx: FxFrameContext): string | null {
    return ctx.settings.bloomStrength > 0 ? null : 'bloom strength is zero';
  }

  prepare(ctx: FxFrameContext): void {
    this.bloom.strength = ctx.settings.bloomStrength;
  }

  materials(): FxWarmItem[] {
    // The pass never draws to the canvas, so its plain copy material is never used.
    const items: FxWarmItem[] = [{ material: this.bloom.materialHighPassFilter }, { material: this.bloom.compositeMaterial }, { material: this.bloom.blendMaterial }];
    for (const m of this.bloom.separableBlurMaterials) items.push({ material: m });
    return items;
  }
}

export class OutputFxPass extends ThreePassAdapter {
  readonly id: FxPassId = 'output';
  private readonly output: OutputPass;

  constructor() {
    const inner = new OutputPass();
    super(inner);
    this.output = inner;
  }

  materials(): FxWarmItem[] {
    return [{ material: this.output.material, where: 'both' }];
  }

  /**
   * three's output pass works out the tone curve and the colour space it was asked for on its first
   * draw, so compiling it before then builds a program with neither, which nothing ever draws with.
   * One throw-away draw first, into a buffer it is not reading, settles them.
   */
  settleDefines(renderer: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget, from: THREE.WebGLRenderTarget): void {
    const previous = renderer.getRenderTarget();
    this.output.renderToScreen = false;
    this.output.render(renderer, into, from, 0, false);
    renderer.setRenderTarget(previous);
  }
}

export class FxaaPass extends ShaderFxPass {
  readonly id: FxPassId = 'fxaa';

  constructor() {
    super(FXAAShader);
  }

  setSize(width: number, height: number, _settings: FxSettings): void {
    (this.material.uniforms.resolution.value as THREE.Vector2).set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }
}

const DEBUG_VIEW = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tScene: { value: null as THREE.Texture | null },
    tShown: { value: null as THREE.Texture | null },
    uMode: { value: 0 },
    uChannel: { value: 0 },
    uScale: { value: 1 },
    uNearFar: { value: new THREE.Vector2(0.05, 9000) },
  },
  vertexShader: FX_FULLSCREEN_VERTEX,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tScene;
    uniform sampler2D tShown;
    uniform int uMode;
    uniform int uChannel;
    uniform float uScale;
    uniform vec2 uNearFar;
    varying vec2 vUv;
    ${FX_LINEARIZE}
    float greyDistance(float z) {
      return log(1.0 + max(0.0, z)) / log(1.0 + uNearFar.y);
    }
    void main() {
      vec4 s = texture2D(tShown, vUv);
      vec3 c;
      if (uMode == 0) {
        vec3 raw = texture2D(tScene, vUv).rgb;
        c = raw / (raw + vec3(1.0));
      } else if (uMode == 1) {
        c = vec3(greyDistance(s.r));
      } else if (uMode == 2) {
        c = s.rgb * uScale;
      } else if (uMode == 3) {
        float v = uChannel == 0 ? s.r : uChannel == 1 ? s.g : uChannel == 2 ? s.b : s.a;
        c = vec3(v * uScale);
      } else if (uMode == 4) {
        c = mix(texture2D(tDiffuse, vUv).rgb, s.rgb, clamp(s.a, 0.0, 1.0));
      } else if (uMode == 5) {
        c = s.b > 0.5 ? vec3(0.5 + s.r * uScale, 0.5 + s.g * uScale, s.a) : vec3(0.0);
      } else if (uMode == 7) {
        // The water mask: its octahedral normal as colour wherever water shows, over the picture.
        vec3 raw = texture2D(tScene, vUv).rgb;
        vec3 under = raw / (raw + vec3(1.0));
        c = s.a > 0.0 ? mix(under, vec3(s.rg * 0.5 + 0.5, 0.0), 0.8) : under;
      } else if (uMode == 10) {
        // The glows' own depth (1/z of the nearest): 5 m reads 0.86, 25 m 0.33, no glow black.
        c = vec3(1.0 - exp(-10.0 * s.r));
      } else if (uMode == 8) {
        // The heat: intensity in red (2 is full), the intensity-weighted noise decoded into green and blue.
        c = s.r > 0.001 ? vec3(min(s.r, 2.0) / 2.0, s.g / max(s.r, 1e-4), s.b / max(s.r, 1e-4)) : vec3(0.0);
      } else if (uMode == 9) {
        // A radius field in pixels (rg): hue by direction, brightness by length over 32 px, grey under half a pixel;
        // a (a mover) lightens, unless the scale is 0, which marks a field with no alpha (an RG target reads 1 there).
        float l = length(s.rg);
        vec3 hue = clamp(abs(fract(atan(s.g, s.r) / 6.2831853 + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
        c = l < 0.5 ? vec3(0.25) : hue * clamp(l / 32.0, 0.15, 1.0);
        c = mix(c, vec3(1.0), 0.2 * step(0.5, s.a) * step(1e-6, uScale));
      } else {
        c = vec3(greyDistance(fxViewZ(s.x, uNearFar.x, uNearFar.y)));
      }
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

/** How each product is best read, and how much to multiply it by to see it. */
const PRODUCT_VIEW: Record<FxProductId, { mode: number; channel: number; scale: number }> = {
  linearDepthHalf: { mode: 1, channel: 0, scale: 1 },
  normalsHalf: { mode: 2, channel: 0, scale: 1 },
  heat: { mode: 8, channel: 0, scale: 1 },
  debugMask: { mode: 3, channel: 0, scale: 1 },
  waterMask: { mode: 7, channel: 0, scale: 1 },
  dofGlow: { mode: 10, channel: 0, scale: 1 },
  velocity: { mode: 5, channel: 0, scale: 20 },
};
const CHANNEL_INDEX: Record<string, number> = { r: 0, g: 1, b: 2, a: 3 };

/**
 * Replace the picture with one of the shared products, or with a pass's own working texture, for
 * inspection: `__debug.fxView('normalsHalf')`, `fxView('depth')`, `fxView('scene')`. Never on in
 * play; only the console override turns it on.
 */
export class DebugViewPass extends ShaderFxPass {
  readonly id: FxPassId = 'debugView';
  /** A product id, 'depth', 'scene', or '<pass>.<texture>'. */
  show: string | null = null;
  /** A pass's own texture, looked up once a frame by the runner. */
  external: FxDebugTexture | null = null;
  private readonly one: FxProductId[] = ['linearDepthHalf'];

  constructor() {
    super(DEBUG_VIEW);
  }

  enabled(_ctx: FxFrameContext): boolean {
    return this.show !== null;
  }

  reason(_ctx: FxFrameContext): string | null {
    return this.show === null ? 'nothing asked for' : null;
  }

  needs(ctx: FxFrameContext): readonly FxProductId[] {
    const show = this.show;
    if (show && show in ctx.products) {
      this.one[0] = show as FxProductId;
      return this.one;
    }
    return NO_PRODUCTS;
  }

  prepare(ctx: FxFrameContext): void {
    const u = this.material.uniforms;
    (u.uNearFar.value as THREE.Vector2).set(ctx.near, ctx.far);
    u.tScene.value = ctx.sceneColor;
    const show = this.show;
    if (show === 'scene') {
      u.uMode.value = 0;
      u.tShown.value = ctx.sceneColor;
      return;
    }
    if (show === 'depth') {
      u.uMode.value = 6;
      u.tShown.value = ctx.depth;
      return;
    }
    if (show && show in ctx.products) {
      const look = PRODUCT_VIEW[show as FxProductId];
      u.uMode.value = look.mode;
      u.uChannel.value = look.channel;
      u.uScale.value = look.scale;
      u.tShown.value = ctx.products[show as FxProductId];
      return;
    }
    const ext = this.external;
    if (!ext || !ext.texture) {
      // Nothing to show under that name: the raw picture, so the view never goes blank.
      u.uMode.value = 0;
      u.tShown.value = ctx.sceneColor;
      return;
    }
    u.uMode.value = ext.channels === 'motion' ? 9 : ext.channels === 'rgb' ? 2 : 3;
    u.uChannel.value = CHANNEL_INDEX[ext.channels] ?? 0;
    u.uScale.value = ext.scale ?? 1;
    u.tShown.value = ext.texture;
  }
}

export { MotionBlurPass } from './motionBlur';
