// The WGSL three's own builder writes for one of the game's graphs, in node: three's WebGPU renderer with no canvas, no adapter and
// no device, told it is started and that the card can do whatever is asked, and its backend's own node builder run over the
// graph's mesh and material. What a program binds is read off that text, as the card is handed it. Not a test itself.
import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let renderer: Any = null;
function builderHost(): Any {
  if (renderer) return renderer;
  // Three's WebGPU build reads `self` as a page has it.
  (globalThis as Any).self ??= globalThis;
  const canvas = { style: {}, width: 64, height: 64, addEventListener() {}, removeEventListener() {}, getContext: () => null };
  renderer = new WebGPURenderer({ canvas: canvas as never, reversedDepthBuffer: true, antialias: false } as never);
  renderer._initialized = true;
  renderer._bindings = { getSharedBindGroup: (g: Any) => g };
  renderer.backend.renderer = renderer;
  renderer.backend.hasFeature = renderer.backend.hasCompatibility = () => true;
  renderer.backend.device = { limits: { maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 1 << 30 }, features: new Set() };
  return renderer;
}

/** The text of a compute's program. */
export function computeOf(node: Any): string {
  const r = builderHost();
  const b = r.backend.createNodeBuilder(null, r);
  b.compute = node;
  b.build();
  return b.computeShader as string;
}

/** The fragment stage of the program built over `mesh` (a chain graph's: no lights, no fog) as its slots stand now, drawn into `into`. */
export function fragmentOf(mesh: THREE.Mesh, into: THREE.RenderTarget | null = null): string {
  const r = builderHost();
  r.setRenderTarget(into);
  const material = mesh.material as Any;
  const b = r.backend.createNodeBuilder(mesh, r);
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.material = b.context.material = material;
  b.geometry = mesh.geometry;
  b.build();
  return b.fragmentShader as string;
}

/** One picture a program binds: its name in the text, its type, whether it has a sampler, and how often it is fetched and sampled. */
export interface BoundPicture {
  name: string;
  type: string;
  sampler: boolean;
  loads: number;
  samples: number;
}

export function picturesOf(wgsl: string): BoundPicture[] {
  const count = (re: RegExp): number => [...wgsl.matchAll(re)].length;
  return [...wgsl.matchAll(/\bvar (\w+)\s*:\s*(texture_\w+(?:<[^>]+>)?)\s*;/g)].map((m) => ({
    name: m[1],
    type: m[2],
    sampler: new RegExp(`\\bvar ${m[1]}_sampler\\b`).test(wgsl),
    loads: count(new RegExp(`\\btextureLoad\\( ${m[1]}\\b`, 'g')),
    samples: count(new RegExp(`\\btextureSample\\w*\\( ${m[1]}\\b`, 'g')),
  }));
}
