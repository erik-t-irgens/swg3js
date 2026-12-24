// Model files as three's loader hands them over, their pictures put on the game's one list by the list's own code
// (`src/world/sharedImages.ts`): what the suites that stand models without a GLB share. No test of its own.
import * as THREE from 'three';
import type { GLTF, GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sharedImages } from '../../../src/world/sharedImages.ts';

/** A decoded copy: its size, and nothing once closed, as the browser's own. */
export class Decoded {
  width: number;
  height: number;
  open = true;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  close(): void {
    this.open = false;
    this.width = 0;
    this.height = 0;
  }
}

/** One picture a file embeds: `seed` is its content, so the same seed in two files is the same picture. */
export interface Embedded {
  seed: number;
  w: number;
  h: number;
}

export type ModelFile = Pick<GLTF, 'scene' | 'scenes' | 'animations' | 'parser'>;

/**
 * A file embedding `pictures`, its textures (one a picture, in their order) got from the list as its plugin gets them and put on
 * the model by `build`. Not landed: that is its wearer's, the code under test.
 */
export async function fileOf(pictures: readonly Embedded[], build: (textures: THREE.Texture[]) => THREE.Object3D): Promise<ModelFile> {
  const decode = async (_index: number, source: number): Promise<THREE.Texture> => new THREE.Texture(new Decoded(pictures[source].w, pictures[source].h) as unknown as HTMLImageElement);
  const json = { textures: pictures.map((_, i) => ({ source: i })), images: pictures.map((p, i) => ({ bufferView: i, mimeType: 'image/png', name: `picture_${p.seed}` })), samplers: [] };
  const parser = {
    json,
    associations: new Map(),
    textureLoader: null,
    sourceCache: {},
    parse: () => {},
    getDependency: async (_kind: string, i: number) => new Uint8Array([pictures[i].seed & 255, pictures[i].seed >> 8, 7]).buffer,
    loadTextureImage: decode,
    loadImageSource: (source: number) => decode(source, source),
  } as unknown as GLTFParser;
  const textures: THREE.Texture[] = [];
  for (let i = 0; i < pictures.length; i++) textures.push((await sharedImages.texture(parser, i, json.textures[i], json.images[i]))!);
  const built = build(textures);
  const scene = built instanceof THREE.Group ? built : new THREE.Group().add(built);
  return { scene, scenes: [scene], animations: [], parser };
}

/** A file that embeds no picture. */
export function plainFile(scene: THREE.Group, animations: THREE.AnimationClip[] = []): ModelFile {
  return { scene, scenes: [scene], animations, parser: {} as GLTFParser };
}

/** Whether the game's list holds nothing at all: no texture, no wearer, no picture, nothing it is found by. */
export function listEmpty(): boolean {
  const p = sharedImages.pictures;
  const { byContent, bySource, byKey } = sharedImages as unknown as Record<'byContent' | 'bySource' | 'byKey', Map<unknown, unknown>>;
  return p.worn === 0 && p.wearers === 0 && p.openMB === 0 && byContent.size === 0 && bySource.size === 0 && byKey.size === 0;
}
