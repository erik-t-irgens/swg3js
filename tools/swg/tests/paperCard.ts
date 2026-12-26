// A graphics card on paper: three's own renderers run whole under node over a device, or a WebGL context, that writes down what
// it is asked to make and send, and does nothing else. The programs are the ones three writes, as text; the pipelines are made as
// many times as three asks for them; a picture sent up is noted with its format, its size and its bytes. What it cannot say is
// whether a real card takes them. No test of its own.
import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** One texture the device was asked for, and every size sent into it. */
export interface PaperTexture {
  label: string;
  format: string;
  width: number;
  height: number;
  levels: number;
  sent: { level: number; bytes: number; width: number; height: number }[];
  gone: boolean;
}

export interface PaperCard {
  renderer: WebGPURenderer;
  textures: PaperTexture[];
  /** The render pipelines made, each by the WGSL of its fragment program. */
  pipelines: { fragment: string; vertex: string }[];
}

/** Whatever is asked of it answers, with another of itself: what a made GPU object is to three. */
function quiet(name: string, own: Record<string, unknown> = {}): Any {
  const f = function (): void {};
  return new Proxy(f, {
    get: (_t, k) => {
      if (k in own) return own[k as string];
      if (k === 'then' || typeof k === 'symbol') return undefined;
      return (own[k] = quiet(`${name}.${k}`));
    },
    set: (_t, k, v) => {
      own[k as string] = v;
      return true;
    },
    apply: () => quiet(`${name}()`),
  });
}

/**
 * The renderer over a paper device that grants `features`. `width` and `height` are the canvas's. The renderer is ready to
 * draw: `renderer.render(scene, camera)` builds and "draws" at once.
 */
export async function paperCard(features: readonly string[], width = 64, height = 64): Promise<PaperCard> {
  const g = globalThis as Any;
  g.self ??= globalThis;
  g.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  g.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
  g.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  g.GPUMapMode ??= { READ: 1, WRITE: 2 };
  g.GPURenderBundleEncoder ??= class {};
  // Node has a navigator of its own, which takes a new property.
  g.navigator.gpu ??= { getPreferredCanvasFormat: () => 'bgra8unorm' };
  g.requestAnimationFrame ??= () => 0;
  g.cancelAnimationFrame ??= () => {};
  const textures: PaperTexture[] = [];
  const pipelines: PaperCard['pipelines'] = [];
  const sizeOf = (s: Any): [number, number] => (Array.isArray(s) ? [s[0], s[1] ?? 1] : [s.width, s.height ?? 1]);
  const texture = (d: Any): Any => {
    const [w, h] = sizeOf(d.size);
    const t: PaperTexture = { label: d.label ?? '', format: d.format, width: w, height: h, levels: d.mipLevelCount ?? 1, sent: [], gone: false };
    textures.push(t);
    return quiet('texture', { paper: t, label: t.label, width: w, height: h, format: d.format, mipLevelCount: t.levels, createView: () => quiet('view'), destroy: () => void (t.gone = true) });
  };
  const device = quiet('device', {
    lost: new Promise(() => {}),
    features: new Set(['core-features-and-limits', ...features]),
    limits: { maxComputeWorkgroupStorageSize: 32768, maxColorAttachments: 8, maxColorAttachmentBytesPerSample: 64, maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 1 << 27, maxTextureDimension2D: 16384, maxSampledTexturesPerShaderStage: 48, minUniformBufferOffsetAlignment: 256 },
    createTexture: texture,
    createShaderModule: (d: Any) => quiet('module', { code: d.code }),
    // Three hands the same description over again with other numbers in it, so what is wanted of one is read at once.
    createBuffer: ({ size }: Any) => quiet('buffer', { size, getMappedRange: () => new ArrayBuffer(size), unmap: () => {}, destroy: () => {} }),
    createRenderPipeline: (d: Any) => {
      pipelines.push({ fragment: d.fragment?.module.code ?? '', vertex: d.vertex.module.code });
      return quiet('pipeline', { getBindGroupLayout: () => quiet('layout') });
    },
    pushErrorScope: () => {},
    popErrorScope: () => Promise.resolve(null),
    queue: quiet('queue', {
      writeTexture: (to: Any, data: Any, _layout: Any, size: Any) => {
        const [w, h] = sizeOf(size);
        to.texture.paper.sent.push({ level: to.mipLevel ?? 0, bytes: data.byteLength, width: w, height: h });
      },
      copyExternalImageToTexture: (_from: Any, to: Any, size: Any) => {
        const [w, h] = sizeOf(size);
        to.texture.paper.sent.push({ level: to.mipLevel ?? 0, bytes: w * h * 4, width: w, height: h });
      },
      writeBuffer: () => {},
      submit: () => {},
      onSubmittedWorkDone: () => Promise.resolve(),
    }),
  });
  const context = quiet('context', { configure: () => {}, getCurrentTexture: () => texture({ size: [width, height], format: 'bgra8unorm', label: 'canvas' }) });
  const canvas = { width, height, style: {}, addEventListener: () => {}, removeEventListener: () => {}, getContext: () => context, setAttribute: () => {} };
  const renderer = new WebGPURenderer({ canvas, device, antialias: false } as Any);
  renderer.setSize(width, height, false);
  await renderer.init();
  return { renderer, textures, pipelines };
}

/** What a WebGL renderer was asked for: its textures' storage and what was sent into them, and each program's two texts. */
export interface PaperPane {
  renderer: THREE.WebGLRenderer;
  storage: { levels: number; format: string; width: number; height: number }[];
  sent: { level: number; format: string; width: number; height: number; bytes: number }[];
  shaders: string[];
}

/** Three's WebGL renderer, a window's own, over a paper context that has `extensions`. */
export function paperPane(extensions: readonly string[], width = 64, height = 64): PaperPane {
  const storage: PaperPane['storage'] = [];
  const sent: PaperPane['sent'] = [];
  const shaders: string[] = [];
  // Each constant is its own name's number, so what is asked for can be read back as its name.
  const numbers = new Map<string, number>();
  const names = new Map<number, string>();
  const numberOf = (name: string): number => {
    let n = numbers.get(name);
    if (n === undefined) {
      n = 1000 + numbers.size;
      numbers.set(name, n);
      names.set(n, name);
    }
    return n;
  };
  const nameOf = (n: number): string => names.get(n) ?? String(n);
  const said: Record<string, unknown> = { VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', SCISSOR_BOX: [0, 0, width, height], VIEWPORT: [0, 0, width, height], MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16, MAX_TEXTURE_SIZE: 16384, MAX_CUBE_MAP_TEXTURE_SIZE: 16384, MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 1024, MAX_VARYING_VECTORS: 30, MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_SAMPLES: 4 };
  const own: Record<string, unknown> = {
    getExtension: (name: string) => (extensions.includes(name) ? new Proxy({}, { get: (_t, k) => (typeof k === 'string' ? numberOf(k) : undefined) }) : null),
    getSupportedExtensions: () => [...extensions],
    getContextAttributes: () => ({ alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false }),
    getParameter: (n: number) => said[nameOf(n)] ?? 0,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getShaderParameter: () => true,
    getProgramParameter: (_p: unknown, n: number) => (/ACTIVE/.test(nameOf(n)) ? 0 : true),
    getProgramInfoLog: () => '',
    getShaderInfoLog: () => '',
    getError: () => 0,
    isContextLost: () => false,
    checkFramebufferStatus: () => numberOf('FRAMEBUFFER_COMPLETE'),
    shaderSource: (_s: unknown, text: string) => void shaders.push(text),
    texStorage2D: (_t: number, levels: number, format: number, w: number, h: number) => void storage.push({ levels, format: nameOf(format), width: w, height: h }),
    compressedTexSubImage2D: (_t: number, level: number, _x: number, _y: number, w: number, h: number, format: number, data: ArrayBufferView) => void sent.push({ level, format: nameOf(format), width: w, height: h, bytes: data.byteLength }),
    texSubImage2D: (...a: Any[]) => {
      const data = a[a.length - 1] as ArrayBufferView & { width?: number; height?: number };
      const [w, h] = a.length > 7 ? [a[4], a[5]] : [data.width!, data.height!];
      sent.push({ level: a[1], format: nameOf(a[a.length > 7 ? 6 : 4]), width: w, height: h, bytes: data.byteLength ?? w * h * 4 });
    },
  };
  const gl = new Proxy({} as Any, {
    get: (_t, k) => {
      if (typeof k !== 'string') return undefined;
      if (k in own) return own[k];
      if (/^[A-Z0-9_]+$/.test(k)) return numberOf(k);
      return (own[k] = /^create/.test(k) ? () => ({}) : /^getUniformLocation|^getAttribLocation/.test(k) ? () => null : () => undefined);
    },
  });
  const canvas = { width, height, style: {}, addEventListener: () => {}, removeEventListener: () => {}, setAttribute: () => {}, getContext: () => gl };
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl } as Any);
  return { renderer, storage, sent, shaders };
}