// What the material tests share (normals.test.ts, specMask.test.ts): the client's archives mounted the way
// the converter mounts them with --retail-only, the converter's own surface readers and texture entries
// (tools/swg/surface.mjs, the very code `cli.mjs` runs), a model written by the converter's own GLB writer
// and read back, and the shaders the converted packs really use. Not a test itself.
//
// The archives come from SWG in the environment or in the .env beside package.json; the packs from the
// folder SWG3JS_PACKS names, else assets-private. A machine with neither is told so and checks nothing
// here, as every other test that reads the archives does.
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeDds } from '../dds.mjs';
import { effectAlpha, alphaModeFor } from '../eff.mjs';
import { buildGlb } from '../glb.mjs';
import { readGlb } from '../glbclips.mjs';
import { parseIff } from '../iff.mjs';
import { readPicture } from '../pictureRead.mjs';
import { encodePng } from '../png.mjs';
import { effectAlphaMode } from '../sht.mjs';
import { GLASS_WORDS, surfaceReaders, surfaceTexture } from '../surface.mjs';
import { loadEffect } from '../texrender.mjs';

export type Img = { width: number; height: number; rgba: Uint8Array };
export type Vfs = { has(p: string): boolean; read(p: string): Buffer; list(prefix: string): string[] };

/** The packs folder the tests read: SWG3JS_PACKS, else the checkout's assets-private. */
export const PACKS = process.env.SWG3JS_PACKS ?? fileURLToPath(new URL('../../../assets-private/', import.meta.url));

/** The folder holding the client's archives (SWG in the environment, else in the .env beside package.json), or null. */
export function swgDir(): string | null {
  let swg = process.env.SWG ?? '';
  const env = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (!swg && existsSync(env)) {
    for (const line of readFileSync(env, 'utf8').split(/\r?\n/)) {
      const m = /^\s*SWG\s*=\s*(.*?)\s*$/.exec(line);
      if (m) swg = m[1].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return swg && existsSync(swg) ? swg : null;
}

/**
 * The client's archives, retail only, or null where this machine has none. `finalNames: false` mounts them
 * without SOE's final names list, as every pack converted before the list was.
 */
export async function mountRetail({ finalNames }: { finalNames?: false } = {}): Promise<Vfs | null> {
  const swg = swgDir();
  if (!swg) return null;
  const { openVfs } = await import('../tre.mjs');
  const { isRetailByName } = await import('../manifest.mjs');
  return openVfs(swg, { filter: (f: string) => isRetailByName(f, statSync(join(swg, f)).size) !== null, log: () => {}, ...(finalNames === false ? { finalNames: false } : {}) }) as Vfs;
}

/** The late stamp a pack folder carries (`late` beside the format `packFormat` reads), or null for none. */
export function packLate(root: string, folder: string): { key?: string | null; state?: string } | null {
  for (const name of ['manifest.json', 'wardrobe.json', 'parts.json']) {
    const file = join(root, folder, name);
    if (!existsSync(file)) continue;
    try {
      return JSON.parse(readFileSync(file, 'utf8')).late ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

const packMounts = new Map<string, Vfs | null>();
/**
 * The archives as a pack folder was converted from them: with SOE's final names list where its stamp says the
 * list was in the mount, without it where the pack carries no stamp or one that did not apply (every pack
 * converted before the list), so a test holding a pack's pixels to the archives compares like with like on
 * either side of a conversion. Null, with why, for a pack of a late world this machine cannot mount (a list
 * other than this build's: status asks for it again).
 */
export async function mountForPack(root: string, folder: string, here?: Vfs | null): Promise<{ vfs: Vfs | null; why?: string }> {
  return mountForLate(packLate(root, folder), here);
}

/** The same for a stamp read from wherever the command that wrote it keeps it (`<world>/terrain/radial.json`'s `late`). */
export async function mountForLate(stamp: { key?: string | null; state?: string } | null | undefined, here?: Vfs | null): Promise<{ vfs: Vfs | null; why?: string }> {
  const { lateWorld } = await import('../finalnames.mjs');
  const theirs = lateWorld(stamp ?? null);
  if (!packMounts.has('default')) packMounts.set('default', here ?? (await mountRetail()));
  const def = packMounts.get('default') ?? null;
  if (!def) return { vfs: null, why: 'no SWG install on this machine' };
  const ours = lateWorld((def as Vfs & { late?: { key?: string; state?: string } }).late ?? null);
  if (theirs === ours) return { vfs: def };
  if (theirs === 'publish54') {
    if (!packMounts.has('publish54')) packMounts.set('publish54', await mountRetail({ finalNames: false }));
    return { vfs: packMounts.get('publish54') ?? null };
  }
  return { vfs: null, why: `converted from ${theirs}, which this machine mounts as ${ours}` };
}

/** The converter's own texture-entry dependencies over these archives, as `cli.mjs`'s `surfaceDeps` makes them. */
export function converterDeps(vfs: Vfs, log: (m: string) => void = () => {}) {
  const readers = surfaceReaders(vfs, { decodeDds, encodePng, loadEffect, log });
  const alphaCache = new Map<string, string>();
  const deps = {
    cache: new Map(),
    decodeDds,
    encodePng,
    alphaFromEffect: (effect: string | null, fallback: string) => {
      if (!effect) return fallback;
      if (!alphaCache.has(effect)) {
        let mode = fallback;
        try {
          if (vfs.has(effect)) mode = alphaModeFor(effectAlpha(parseIff(vfs.read(effect))), effect);
        } catch {
          /* the fallback stands, as in the converter */
        }
        alphaCache.set(effect, mode);
      }
      return alphaCache.get(effect)!;
    },
    surfaceFor: readers.surfaceFor,
    normalFor: readers.normalFor,
    // The converter's own words (cli.mjs builds `GLASS_NAMED` from them), never a copy kept here.
    glassNamed: new RegExp(GLASS_WORDS, 'i'),
    byName: effectAlphaMode,
    log,
  };
  return { deps, readers };
}

/** A shader's texture entry, exactly as the converter makes it (null for one it draws untextured). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function entryOf(vfs: Vfs, shader: string, deps: any): any {
  return surfaceTexture(vfs, shader, deps);
}

/** One triangle with both coordinate sets, the shape the GLB writer takes. */
const tri = (second: boolean) => ({
  positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
  normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
  uvs: Float32Array.of(0, 0, 1, 0, 0, 1),
  uvs2: second ? Float32Array.of(0, 0, 2, 0, 0, 2) : null,
  indices: Uint16Array.of(0, 1, 2),
});

/**
 * A model of one triangle under the shader, written by the converter's own GLB writer with the entry it
 * made, and read back: the material the file carries and a way to decode any texture of it, so a test
 * checks the pixels a pack would hold and not what the converter decided.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function writtenModel(shader: string, entry: any, { second = false } = {}) {
  const glb = buildGlb([{ name: 'm', groups: [{ shader, primitives: [tri(second)] }] }], { textures: new Map([[shader, entry]]) });
  const { json, bin } = readGlb(glb);
  return { json, material: json.materials.find((m: { name: string }) => m.name === shader), image: (index: number | undefined) => glbImage(json, bin, index) };
}

/** A picture a GLB holds, and whether it is packed for the graphics card (`pack-pictures`): near what it was made from then, and not the same. */
export type GlbImg = Img & { packed: boolean };

/**
 * How far a packed picture may be from what it was made from, as the root of the mean square over the whole of it: levels of 255
 * for a colour and for numbers, degrees for a normal. Over every picture of a whole conversion the farthest were 8.8, 2.6 and 4.2;
 * a wrong channel, another picture or one turned over is tens. One point alone says nothing here: a block of a hard edge has some far off.
 */
export const PACKED_OFF = { colour: 10, data: 4, normal: 6 };

/** How far two pictures of one size are apart, over all their channels: the farthest point, and the whole of them. Infinity for two sizes, or none. */
export function apart(a: Img | null | undefined, b: Img | null | undefined): { worst: number; whole: number } {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return { worst: Infinity, whole: Infinity };
  let worst = 0;
  let sum = 0;
  for (let i = 0; i < a.rgba.length; i++) {
    const d = Math.abs(a.rgba[i] - b.rgba[i]);
    if (d > worst) worst = d;
    sum += d * d;
  }
  return { worst, whole: Math.sqrt(sum / a.rgba.length) };
}

/** A texture of a GLB, read from the bytes it embeds, a PNG or a packed picture; null where there is none. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function glbImage(json: any, bin: Buffer, index: number | undefined): GlbImg | null {
  const t = index === undefined ? null : json.textures?.[index];
  const im = t ? json.images?.[t.source] : null;
  if (!im || im.bufferView === undefined) return null;
  const bv = json.bufferViews[im.bufferView];
  const read = readPicture(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength)) as Img | null;
  return read && { ...read, packed: !!im.extras?.swgPicture };
}

/** A GLB file's JSON chunk alone, no buffer read; null for anything that is not one. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function glbJsonOf(file: string): any {
  let fd: number | undefined;
  try {
    fd = openSync(file, 'r');
    const head = Buffer.alloc(20);
    if (readSync(fd, head, 0, 20, 0) < 20 || head.toString('latin1', 0, 4) !== 'glTF') return null;
    const body = Buffer.alloc(head.readUInt32LE(12));
    readSync(fd, body, 0, body.length, 20);
    return JSON.parse(body.toString('utf8'));
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** Every .glb under a folder, at most `limit`, in a stable order. */
export function glbsUnder(dir: string, limit = Infinity): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    if (out.length >= limit || !existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (out.length >= limit) return;
      if (e.isDirectory()) walk(join(d, e.name));
      else if (e.name.endsWith('.glb')) out.push(join(d, e.name));
    }
  };
  walk(dir);
  return out;
}

/** The folders of the packs the material tests read: a world, the rack, a wardrobe, a species. */
export const PACK_FOLDERS = ['tatooine', 'weapons', join('wardrobe', 'human_male'), join('characters', 'human_male')];

/** The shaders the packs under `root` draw with (their materials' names), or an empty set where there are none. */
export function usedShaders(root = PACKS): Set<string> {
  const out = new Set<string>();
  for (const f of PACK_FOLDERS) {
    for (const file of glbsUnder(join(root, f))) {
      for (const m of glbJsonOf(file)?.materials ?? []) if (typeof m?.name === 'string' && /\.sht$/i.test(m.name)) out.add(m.name.toLowerCase());
    }
  }
  return out;
}

/** The material format a pack folder was converted at (its manifest's or catalogue's stamp; 1 when it carries none). */
export function packFormat(root: string, folder: string): number | null {
  for (const name of ['manifest.json', 'wardrobe.json', 'parts.json']) {
    const file = join(root, folder, name);
    if (!existsSync(file)) continue;
    try {
      return JSON.parse(readFileSync(file, 'utf8')).materialFormat ?? 1;
    } catch {
      return null;
    }
  }
  return null;
}
