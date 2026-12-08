// The finished planets kept on the player's computer (the GPU port's planet wave, 7 December): the page's half of the store
// the dev server and the launcher keep in their git-ignored `bakes-private/` (`tools/launcher/bakeStore.mjs`, the server's half).
//
// A look drawn whole (`lookBody.ts`) bakes its pictures on the card from its recipe: on a cold shader cache its bake's programs
// (the kit) take 8 to 30 s to compile before the bake's 30 ms. Once baked, every layer of it (surface, relief, clouds, the extra
// channels: RGBA8 each, at the bake's own size, as `GeneratedSet.pixels` reads them back) is handed to the local server, which
// keeps it losslessly; at the next arrival the page reads it back behind the loading screen and lays it into the look's
// targets (`GeneratedSet.fill`), so a planet seen once skips its kit and its bake: the same picture to the byte, since the bytes
// are the bake's own. A body's own programs (its card's) still compile.
//
// **What it is filed under** (`planetIdentity`): the look's identity without its live dials (`GeneratedSet.keyOf`, which the
// viewer's own re-bakes are keyed on), whether its ring cities are left to its material, the generator's revision
// (`LOOK_GENERATOR_REVISION`, held to the generator's text by `planetStore.test.ts`), three's revision and this machine's card
// (a bake is the card's arithmetic: another card or another three may differ in a last bit), and the bake's width. A file's
// header carries the whole key and is compared on reading, so a name's hash can never hand over another look's bake.
//
// **Silent where it cannot help**: asked once a session and only where the page is served from this machine (no other server
// answers it), a store that does not answer, a read that fails and a write refused leave the game baking exactly as before.
// Nothing here runs in a frame: reads are made in `make`, behind a loading screen, and a write is handed to the browser there
// (its bytes go up off the page's thread). The browser's own IndexedDB (`bakeCache.ts`, "swg-bakes") is kept as it is: it holds
// the air's tables and the flat pictures (the put-off planets', the sky's discs', the map's globes), none of which this holds.

import { REVISION } from 'three/webgpu';
import { GeneratedSet, LOOK_GENERATOR_REVISION, SIZES, ringsSharp } from './generate.js';
import { makeLook } from './looks.js';
import { lookHash } from '../bodies/bakeCache.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The format of a kept bake (the server's `BAKE_FORMAT`): its mark, a header's length, the header, the layers. */
export const PLANET_STORE_FORMAT = 1;
/** Where the local server answers. */
export const PLANET_STORE_URL = '/__bakes/';
/** The layers a bake keeps, in the order a file holds them. */
export const PLANET_LAYERS = ['surface', 'relief', 'clouds', 'more'] as const;
export type PlanetLayerName = (typeof PLANET_LAYERS)[number];
export type PlanetLayers = Partial<Record<PlanetLayerName, Uint8Array | null>>;

/** What the store has done this session, for `__debug.bakes()` and the proofs. */
export const PLANET_STORE_STATS = {
  /** 'unasked' until the first ask, 'on' where a store answered, 'off' where none did (or the console turned it off). */
  state: 'unasked' as 'unasked' | 'asking' | 'on' | 'off',
  /** Bakes read and laid, asked for and not kept, refused on reading (a header not this look's, a shape not whole). */
  hits: 0,
  misses: 0,
  refused: 0,
  /** Bakes kept, and writes the server refused or that failed. */
  writes: 0,
  writeFails: 0,
  /** Bytes read back (as the browser handed them over) and written (before the server packs them), and their milliseconds. */
  readBytes: 0,
  writeBytes: 0,
  readMs: 0,
  writeMs: 0,
  /** Kits not asked for because their look is kept at every size the screen may bake it at (`planetKeptAt`). */
  kitsSkipped: 0,
};

/** The page's ways out (the node test hands its own). `local`: whether the page is served from this machine. */
export const PLANET_STORE_IO = {
  fetch: (url: string, init?: RequestInit): Promise<Response> => fetch(url, init),
  local: (): boolean => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname),
};

const NAMES = new Set<string>();
/** Each kept name's words for the console (its look and place, as this session met it). */
const LABELS = new Map<string, string>();
let asked: Promise<boolean> | null = null;
let gpuText = '';
let usable = true;

/**
 * This machine's card in words (its maker, family and model as WebGPU names them), part of every key; set once, as the runtime
 * is made (its renderer's device made already). Three 0.187's WebGPU backend keeps no adapter of its own, so the words are the
 * device's (`GPUDevice.adapterInfo`); the planet wave's first build read `backend.adapter.info`, which is never there, and filed
 * every bake under "unknown card". A renderer whose device names no card (an older browser) leaves it "unknown card".
 */
export function setPlanetStoreCard(renderer: Any): void {
  if (gpuText) return;
  const info = renderer?.backend?.device?.adapterInfo;
  const words = info ? [info.vendor, info.architecture, info.device, info.description].map((s) => String(s ?? '')) : [];
  gpuText = words.some((w) => w) ? words.join('|') : 'unknown card';
}

/** A bake size's width as a set takes it (`GeneratedSet`'s own: a size it does not bake at takes 2048). */
export function bakeWidthOf(size: number): number {
  return (SIZES.find(([x]) => x === size) ?? SIZES[1])[0];
}

/** A look's identity as the store files it, without its size (see the file's head). */
export function planetIdentity(gen: Any, withClouds: boolean): string {
  return JSON.stringify(['swg3js planet', PLANET_STORE_FORMAT, LOOK_GENERATOR_REVISION, REVISION, gpuText, ringsSharp(gen), GeneratedSet.keyOf({ ...gen, size: 0 }, withClouds)]);
}
/** The whole key a file's header carries: the identity and the width. */
export function planetKeyText(gen: Any, withClouds: boolean, width: number): string {
  return `${planetIdentity(gen, withClouds)}@${width}`;
}
/** A kept bake's name (the server's `BAKE_NAME`): the identity's hash and the width. */
export function planetName(gen: Any, withClouds: boolean, width: number): string {
  return `${lookHash(planetIdentity(gen, withClouds))}-${width}`;
}

/** A bake's bytes as a file holds them: the mark `SWPB`, its header's length, the header (padded to four bytes), its layers. */
export function encodePlanet(keyText: string, width: number, height: number, layers: PlanetLayers): Uint8Array[] {
  const names = PLANET_LAYERS.filter((k) => layers[k]);
  const text = new TextEncoder().encode(JSON.stringify({ format: PLANET_STORE_FORMAT, key: keyText, width, height, layers: names }));
  const head = new Uint8Array((text.length + 3) & ~3).fill(0x20);
  head.set(text);
  const pre = new Uint8Array(8);
  pre.set([0x53, 0x57, 0x50, 0x42]);
  new DataView(pre.buffer).setUint32(4, head.length, true);
  return [pre, head, ...names.map((k) => layers[k] as Uint8Array)];
}

/** A file's layers, each a view of its bytes, where its header is this key's at this size and every layer is whole; else null. */
export function decodePlanet(buf: Uint8Array, keyText: string, width: number, height: number): PlanetLayers | null {
  if (buf.length < 12 || buf[0] !== 0x53 || buf[1] !== 0x57 || buf[2] !== 0x50 || buf[3] !== 0x42) return null;
  const n = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(4, true);
  if (!(n > 0 && n <= 8192) || 8 + n > buf.length) return null;
  let head: Any;
  try {
    head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + n)));
  } catch {
    return null;
  }
  if (!head || head.format !== PLANET_STORE_FORMAT || head.key !== keyText || head.width !== width || head.height !== height || !Array.isArray(head.layers)) return null;
  const each = width * height * 4;
  if (buf.length !== 8 + n + head.layers.length * each) return null;
  const out: PlanetLayers = {};
  let at = 8 + n;
  for (const k of head.layers as string[]) {
    if (!(PLANET_LAYERS as readonly string[]).includes(k)) return null;
    out[k as PlanetLayerName] = buf.subarray(at, at + each);
    at += each;
  }
  return out;
}

/** Whether the store answers (asked once a session, where the page is served from this machine; never where it is not). */
export function askPlanetStore(): Promise<boolean> {
  if (asked) return asked;
  if (!usable || !PLANET_STORE_IO.local()) {
    PLANET_STORE_STATS.state = 'off';
    return (asked = Promise.resolve(false));
  }
  PLANET_STORE_STATS.state = 'asking';
  asked = (async () => {
    try {
      const r = await PLANET_STORE_IO.fetch(PLANET_STORE_URL, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as Any;
      if (j?.store !== 'swg3js-bakes' || j.format !== PLANET_STORE_FORMAT || !Array.isArray(j.entries)) throw new Error('not the store');
      for (const e of j.entries) if (typeof e?.name === 'string') NAMES.add(e.name);
      PLANET_STORE_STATS.state = usable ? 'on' : 'off';
      return usable;
    } catch {
      PLANET_STORE_STATS.state = 'off';
      return false;
    }
  })();
  return asked;
}

/** Whether the store answered (its first ask landed). */
export function planetStoreOn(): boolean {
  return PLANET_STORE_STATS.state === 'on';
}

/** Whether a look's bake at a width is kept (the store's list as read at its ask, and this session's writes). */
export function planetKept(gen: Any, withClouds: boolean, width: number): boolean {
  return planetStoreOn() && NAMES.has(planetName(gen, withClouds, width));
}

/**
 * Whether a look as its file or a preset gives it (made whole first, as `make` makes it: every dial present) is a sphere kept at
 * every one of `sizes` (bake sizes; each taken as the set takes it, `bakeWidthOf`): the sizes the screen will bake it at, one
 * where its body is planned (`LookBodies.warm`), every size its use may take where it is not yet (`lookSizesFor`: the screen's
 * start, the next zone's looks put by). Its kit is then left alone. (The planet wave's check) A look kept at one size is baked
 * fresh at another: a kept-at-any-size test here skipped the early ask of a ground sky's look (kept at 4096 or 1024 by its
 * need) at the orbit's 2048, and `make` asked its kit late, after the pack had loaded (the study's cause 2 again).
 */
export function planetKeptAt(look: Any, sizes: readonly number[]): boolean {
  if (!planetStoreOn() || !look?.generated || !sizes.length) return false;
  const made = makeLook(look) as Any;
  if (made?.kind !== 'sphere' || !made.generated) return false;
  const clouds = !!made.layers?.clouds?.on;
  for (const s of sizes) if (!planetKept(made.generated, clouds, bakeWidthOf(s))) return false;
  return true;
}

/** The console's words for a kept name. */
export function labelPlanet(gen: Any, withClouds: boolean, width: number, label: string): void {
  LABELS.set(planetName(gen, withClouds, width), label);
}

/**
 * A look's kept bake at a width, read behind a loading screen: its layers (views of the file's bytes), or null where it is not
 * kept, the read fails or the file is not this look's. Never throws.
 */
export async function readPlanet(gen: Any, withClouds: boolean, width: number, height: number): Promise<PlanetLayers | null> {
  if (!(await askPlanetStore())) return null;
  const name = planetName(gen, withClouds, width);
  if (!NAMES.has(name)) {
    PLANET_STORE_STATS.misses++;
    return null;
  }
  const t0 = performance.now();
  try {
    const r = await PLANET_STORE_IO.fetch(PLANET_STORE_URL + name, { cache: 'no-store' });
    if (!r.ok) {
      NAMES.delete(name);
      PLANET_STORE_STATS.misses++;
      return null;
    }
    const buf = new Uint8Array(await r.arrayBuffer());
    PLANET_STORE_STATS.readBytes += buf.length;
    const layers = decodePlanet(buf, planetKeyText(gen, withClouds, width), width, height);
    if (!layers) {
      PLANET_STORE_STATS.refused++;
      return null;
    }
    PLANET_STORE_STATS.hits++;
    return layers;
  } catch {
    PLANET_STORE_STATS.misses++;
    return null;
  } finally {
    PLANET_STORE_STATS.readMs += performance.now() - t0;
  }
}

/**
 * A fresh bake's layers handed to the store (behind a loading screen, never awaited by the game: the upload is the browser's).
 * Resolves true where it was kept; a store that is off, refuses or fails leaves nothing changed.
 */
export function writePlanet(gen: Any, withClouds: boolean, width: number, height: number, layers: PlanetLayers): Promise<boolean> {
  if (!planetStoreOn()) return Promise.resolve(false);
  const name = planetName(gen, withClouds, width);
  const parts = encodePlanet(planetKeyText(gen, withClouds, width), width, height, layers);
  const body = new Blob(parts as BlobPart[]);
  const t0 = performance.now();
  return PLANET_STORE_IO.fetch(PLANET_STORE_URL + name, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'x-swg3js-bakes': '1' }, body })
    .then((r) => {
      if (r.ok) {
        NAMES.add(name);
        PLANET_STORE_STATS.writes++;
        PLANET_STORE_STATS.writeBytes += body.size;
      } else PLANET_STORE_STATS.writeFails++;
      return r.ok;
    })
    .catch(() => {
      PLANET_STORE_STATS.writeFails++;
      return false;
    })
    .finally(() => {
      PLANET_STORE_STATS.writeMs += performance.now() - t0;
    });
}

/**
 * The console's helper (`__debug.bakes`): with nothing, the store's list (each kept bake's name, its look where this session
 * met it, its bytes on disk and when it was last used) and what it did; `{ clear: true }` every kept bake taken away;
 * `{ use: false }` the store left alone for the rest of the session (every planet baked, as with no server), `{ use: true }`
 * asked again.
 */
export async function planetStoreHook(o?: { clear?: boolean; use?: boolean }): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  if (o && typeof o.use === 'boolean') {
    usable = o.use;
    asked = null;
    out.use = usable;
  }
  if (o?.clear && (await askPlanetStore())) {
    try {
      const r = await PLANET_STORE_IO.fetch(PLANET_STORE_URL, { method: 'DELETE', headers: { 'x-swg3js-bakes': '1' } });
      out.cleared = r.ok ? ((await r.json()) as Any).gone : `refused (${r.status})`;
      if (r.ok) NAMES.clear();
    } catch (err) {
      out.cleared = `failed (${(err as Error).message})`;
    }
  }
  if (await askPlanetStore()) {
    try {
      const r = await PLANET_STORE_IO.fetch(PLANET_STORE_URL, { cache: 'no-store' });
      const j = (await r.json()) as Any;
      out.limitMb = Math.round(j.limit / 1048576);
      out.mb = Number((j.bytes / 1048576).toFixed(1));
      out.list = (j.entries as { name: string; bytes: number; used: number }[]).map((e) => ({ name: e.name, look: LABELS.get(e.name) ?? null, mb: Number((e.bytes / 1048576).toFixed(2)), used: new Date(e.used).toISOString() }));
    } catch (err) {
      out.list = `could not be read (${(err as Error).message})`;
    }
  }
  return { ...out, stats: { ...PLANET_STORE_STATS, readMs: Math.round(PLANET_STORE_STATS.readMs), writeMs: Math.round(PLANET_STORE_STATS.writeMs) } };
}
