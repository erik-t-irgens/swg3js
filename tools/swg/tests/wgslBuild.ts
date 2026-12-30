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
  // Three's bindings give the group written once a render out again to every program that has the same one, and find it by the number of the uniform behind each
  // thing in it (`Bindings.getSharedBindGroup`). A picture has none: a program with one in that group is never made in the game, and it throws here as there.
  renderer._bindings = {
    getSharedBindGroup: (group: Any) => {
      for (const b of group.bindings) if (!b.isNodeUniformsGroup) void b.nodeUniform.id;
      return group;
    },
  };
  renderer.backend.renderer = renderer;
  renderer.backend.hasFeature = renderer.backend.hasCompatibility = () => true;
  renderer.backend.device = { limits: { maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 1 << 30 }, features: new Set() };
  return renderer;
}

/** The renderer the text is built by, for what is made with it or put on it (the game's sun, its looks on three's node copies). */
export const textRenderer = builderHost;

/** What a mesh is drawn under: its scene, its camera, three's node of the lights that reach it, the node material its own classic one is built as (three's node copy of it, or the game's stand-in), and what it is drawn into. */
export interface DrawnUnder {
  scene?: THREE.Scene;
  camera?: THREE.Camera;
  lights?: Any;
  material?: Any;
  into?: THREE.RenderTarget | null;
}

/**
 * The fragment stage of the program built over `mesh` (with nothing said, a chain graph's: no lights, no fog) as its slots stand now.
 * As in the game, the builder names the mesh's own material whatever node material it is built as: a graph that asks the builder for
 * something of its node material finds nothing here either.
 */
export function fragmentOf(mesh: THREE.Mesh, under: DrawnUnder = {}): string {
  return built(mesh, under).fragmentShader as string;
}

/** That stage with the uniforms it reads, by their names in the text: each one's number, or its numbers, as they stand when `values` is asked. */
export function fragmentWithValues(mesh: THREE.Mesh, under: DrawnUnder = {}): { text: string; values(): Record<string, number | number[]> } {
  const b = built(mesh, under);
  const slots = b.uniforms.fragment as { name: string; value: Any }[];
  return { text: b.fragmentShader, values: () => Object.fromEntries(slots.filter((u) => typeof u.value === 'number' || u.value?.toArray).map((u) => [u.name, typeof u.value === 'number' ? u.value : u.value.toArray()])) };
}

/** Both stages of that program, every number or vector either reads by its name in the text as it stands when `values` is asked, and every picture by its. */
export function stagesOf(mesh: THREE.Mesh, under: DrawnUnder = {}): { vertex: string; fragment: string; values(): Record<string, number | number[]>; pictures: Map<string, THREE.Texture> } {
  const b = built(mesh, under);
  const slots = [...b.uniforms.vertex, ...b.uniforms.fragment] as { name: string; value: Any }[];
  return {
    vertex: b.vertexShader,
    fragment: b.fragmentShader,
    values: () => Object.fromEntries(slots.filter((u) => typeof u.value === 'number' || u.value?.toArray).map((u) => [u.name, typeof u.value === 'number' ? u.value : u.value.toArray()])),
    pictures: new Map(slots.filter((u) => u.value?.isTexture).map((u) => [u.name, u.value])),
  };
}

/** The groups of bindings that program is drawn with, as three's builder hands them to its bindings. */
export function groupsOf(mesh: THREE.Mesh, under: DrawnUnder = {}): Any[] {
  return built(mesh, under).getBindings();
}

function built(mesh: THREE.Mesh, under: DrawnUnder): Any {
  const r = builderHost();
  r.setRenderTarget(under.into ?? null);
  const b = r.backend.createNodeBuilder(mesh, r);
  b.scene = under.scene ?? new THREE.Scene();
  b.camera = under.camera ?? new THREE.PerspectiveCamera();
  b.material = b.context.material = mesh.material;
  b.geometry = mesh.geometry;
  if (under.lights) b.lightsNode = under.lights;
  const lib = r.library;
  const own = Object.getOwnPropertyDescriptor(lib, 'fromMaterial');
  if (under.material) lib.fromMaterial = () => under.material;
  try {
    b.build();
  } finally {
    if (own) Object.defineProperty(lib, 'fromMaterial', own);
    else if (under.material) delete lib.fromMaterial;
  }
  return b;
}

/** The text of a compute. */
export function computeOf(node: Any): string {
  const r = builderHost();
  const b = r.backend.createNodeBuilder(null, r);
  b.compute = node;
  b.build();
  return b.computeShader as string;
}

/**
 * Where a program's entry function asks for `what`: how often it stands in the text, how often on the road through the branches that
 * meets it most (an `if` and its `else` never both run), and for each the heads of the blocks it stands in, the outermost first.
 */
export function roadsOf(wgsl: string, what: RegExp): { all: number; most: number; under: string[][] } {
  const text = wgsl.slice(wgsl.search(/@(?:fragment|compute)\b/));
  const re = new RegExp(what.source, 'g');
  const under: string[][] = [];
  let i = text.indexOf('{') + 1;
  const block = (heads: string[]): number => {
    let most = 0;
    let said = '';
    // The most of the `if` this block's last `else` belongs to: a chain counts once, by its longest arm.
    let arm = 0;
    const count = (): void => {
      for (let n = [...said.matchAll(re)].length; n > 0; n--, most++) under.push(heads);
      said = '';
    };
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '}') break;
      if (c !== '{') {
        said += c;
        continue;
      }
      const head = said.slice(Math.max(said.lastIndexOf(';'), said.lastIndexOf('}')) + 1).replace(/\s+/g, ' ').trim();
      count();
      i++;
      const n = block([...heads, head]);
      const before = head.startsWith('else') ? arm : 0;
      most += Math.max(0, n - before);
      arm = Math.max(before, n);
    }
    count();
    return most;
  };
  const most = block([]);
  return { all: under.length, most, under };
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
