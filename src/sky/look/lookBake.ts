// His looks baked on the game's card (the GPU port's pass 2, wave 4b, maker A; the design's 2.10, "load time", and 3, way 1):
// a generated look's pictures made by the viewer's own bake (`generate.js`'s `GeneratedSet`, the one `build.js` bakes every
// generated look with) on the game's renderer, behind a loading screen, read back (the viewer's `generatedPixels`) and kept
// by the look's hash in the browser's storage (`bakeCache.ts`), so only a first arrival bakes, within the screen's budget; a
// look not baked shows SWG's picture until the next loading screen. Its pictures serve the sky's bodies (`skyLooks.ts`'s disc
// pictures), the space planets and the galaxy map's globes (maker C: `GpuLooks` in `src/core/gpuSwitch.ts`, the API note).
//
// **The kits compile ahead** (the design's "recipe kits compile on the boot screen"): the shaders of a look's bake are large
// (a recipe's whole surface, its relief and its clouds), and on a cold shader cache this card took some 30 s to make one
// kit's five pipelines behind a loading screen, where a bake with its kit made takes 30 ms. So the screen's start asks for
// the kits of every look its zone's places wear (`warm`, never awaited there) while the world loads, and a bake waits for its
// kit until the screen's one deadline (`lookScreenLeft`, a look the arrival shows) or the bake cache's budget (the map's globes):
// a kit not landed by then leaves its look in SWG's picture on this screen, its pipelines landing in their own time (asked
// behind the screen, never by a draw) for the next.
//
// The WebGPU side's: reached through the runtime (`GPU.rt.looks`), never loaded on the WebGL path (`gpuOff.test.ts`). Nothing
// here runs in a frame: every call is made behind a loading screen, or answers from the memo (`baked`).

import * as THREE from 'three/webgpu';
import { GeneratedSet, kitKey, kitMaterials } from './generate.js';
import { bakeCache } from '../bodies/skyBody.ts';
import { BAKE_TUNE } from '../bodies/bakeCache.ts';
import { LOOK_BAKE_TUNE, lookBakeSize, lookHasClouds, lookPicturesKey, type LookPictures } from './lookPictures.ts';
import { LOOK_BODY_TUNE, byDeadline, lookScreenLeft, lookSizesFor } from '../bodies/lookBodyMath.ts';
import { landingOf } from '../../core/gpu/patchWarm.ts';
import { PLANET_STORE_STATS, planetKeptAt } from './planetStore.ts';
import { warmVolumeBake } from './volume.js';
import type { BodyLook } from './bodiesFile.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the bakes have done this session, for `__debug.sky({ looks: true })` and the proofs. */
export const LOOK_BAKE_STATS = {
  /** Bakes made on the card, pictures read from the browser's storage, from the session's memo, and put off for the budget. */
  baked: 0,
  stored: 0,
  memo: 0,
  fallback: 0,
  /** Kits asked for ahead (their pipelines), and the looks put off because their kit had not landed within the budget. */
  kitsAsked: 0,
  kitWaits: 0,
  /** How long each kit took to land from its ask, milliseconds (the first 32). */
  kitLandedMs: [] as number[],
  /** The milliseconds a bake waited on its kit, the bakes' passes and read-backs, in all. */
  warmMs: 0,
  bakeMs: 0,
  /** A read-back that came back empty (a pass not drawn): not kept, its look in SWG's picture. */
  empty: 0,
  /** Pictures let go from the memo once their reader had them, the storage holding them (`release`). */
  released: 0,
  /** The last bake's words. */
  last: '' as string,
};

/** The pictures had this session, by key (one record a look a size: every reader shares it). */
const HAD = new Map<string, LookPictures>();

/**
 * Each kit's ask, by its key (`kitKeyOf`: the kit's own identity and whether its clouds' pass is asked, never the look's size or
 * dials, so the screen's start, the waits and the bakes ask one and the same). (The planet wave, 7 December) It is landed only
 * when its passes' pipelines have: the game's warm-up answers a call at its 30 s timer whatever stands, and a second ask finds
 * a pipeline still compiling in three's cache and answers at once (the study's correction A), so neither is a landing. The
 * kit's own signal is each pass material's landing (`patchWarm.ts`' `landingOf`, the pipelines' own promise held past the
 * timer), waited on by the screen's one deadline (`lookScreenLeft`) and nothing else: a kit landing at 26 s of the minute is
 * kept, where a 25 s rule here put it off before; one counted lost by the timer and landing after is kept too.
 */
interface KitAsk {
  /** Answers once every pass's pipelines have landed (never by a timer). */
  landed: Promise<void>;
  done: boolean;
  /** Milliseconds from its ask to its landing (-1 until it lands). */
  ms: number;
  /** The page's clock at its ask (`performance.now()`): the console's, to tell a kit asked at a screen's start from one asked late. */
  at: number;
}
const KITS = new Map<string, KitAsk>();

/** The generated numbers a bake is made from, at a size. */
const genOf = (look: BodyLook, size: number): Any => ({ ...(look.generated as Record<string, unknown>), size });

/** The most a use's flat pictures take (a ground sky's or a space zone's), as the zone's looks were asked at before `where`. */
const mostOf = (where: 'sky' | 'space'): number => (where === 'space' ? LOOK_BAKE_TUNE.spaceSize : LOOK_BAKE_TUNE.skySize);

/**
 * A look's kit's key: the kit's identity (`generate.js`' `kitKey`: its recipe's version, blend and features) and whether its
 * clouds' pass is asked. Two looks of one recipe and features share a kit whatever their seed, dials or size, as the bake does.
 */
export function kitKeyOf(look: BodyLook): string {
  return `${kitKey(look.generated as Record<string, unknown>)}|${lookHasClouds(look) ? 'clouds' : 'bare'}`;
}

/**
 * A kit's pipelines asked for, once a key: its passes asked against a set of their own (let go as soon as the warm-up has
 * answered: the targets' format, not their size or the set, is what the pipelines are made for, so a bake's own set draws with
 * them), then its landing waited on through each pass material's own promise.
 */
function askKit(renderer: Any, key: string, gen: Any, size: number, clouds: boolean): KitAsk {
  const had = KITS.get(key);
  if (had) return had;
  const set = new GeneratedSet(size);
  LOOK_BAKE_STATS.kitsAsked++;
  const t0 = performance.now();
  const ask: KitAsk = { landed: Promise.resolve(), done: false, ms: -1, at: t0 };
  ask.landed = set
    .warm(renderer, gen, { withClouds: clouds })
    .catch(() => {})
    .then(() => {
      // the set the passes were asked against is no one's once the warm-up has answered (the study's two orphan sets a look)
      set.dispose();
      return Promise.all(kitMaterials(gen, clouds).map((m) => landingOf(m)));
    })
    .then(() => {
      ask.done = true;
      ask.ms = performance.now() - t0;
      if (LOOK_BAKE_STATS.kitLandedMs.length < 32) LOOK_BAKE_STATS.kitLandedMs.push(Math.round(ask.ms));
    });
  KITS.set(key, ask);
  return ask;
}

/** Whether a kit has landed within `waitMs` (its ask made where none was): the one wait every caller here shares. */
async function landedWithin(kit: KitAsk, waitMs: number): Promise<boolean> {
  if (kit.done) return true;
  if (!(waitMs > 0)) return false;
  const tw = performance.now();
  await byDeadline(kit.landed, waitMs, undefined);
  LOOK_BAKE_STATS.warmMs += performance.now() - tw;
  return kit.done;
}

/**
 * (The fixer of pass 2, wave 5) The kits put off behind a loading screen, by key, asked once it is gone (`askKitsLater`): on a
 * cold shader cache a kit's five large pipelines took 8 to 30 s here, and asked under a screen they held its own pipelines back
 * (an applied system's extra bodies and the map's opened systems asked theirs behind every screen, and Yavin 4's first one
 * waited 25 s on the people's shaders queued behind them). Asked in play they land off the frame, never by a draw, for the
 * next screen.
 */
const LATER = new Map<string, { gen: Any; size: number; clouds: boolean }>();

function askLaterFor(key: string, gen: Any, size: number, clouds: boolean): void {
  if (!KITS.has(key) && !LATER.has(key)) LATER.set(key, { gen, size, clouds });
}

/** The kits put off behind the screen just gone asked now, at most `LOOK_BODY_TUNE.kitsAfterScreen` of them. Answers how many. */
export function askKitsLater(renderer: Any): number {
  let n = 0;
  for (const [key, k] of LATER) {
    if (n >= LOOK_BODY_TUNE.kitsAfterScreen) break;
    LATER.delete(key);
    if (KITS.has(key)) continue;
    askKit(renderer, key, k.gen, k.size, k.clouds);
    n++;
  }
  return n;
}

/**
 * (The fixer of pass 2, wave 5) Whether a generated look's kit has landed, waiting for it at most `waitMs`: asked through the
 * same memo the screen's own warm and bakes ask (`askKit`), so a kit asked at the screen's start is the one waited on, and one
 * not landed in time keeps landing on its own (asked behind the screen, never by a draw) for the next screen. A look that is
 * not generated has no kit: true.
 *
 * (The fixer of pass 2, wave 6: the owner's "one loading screen for everything") a kit the screen's start did not ask for (an
 * applied system's extra body's preset) is a look the arrival shows all the same: it is asked here and waited on like the
 * rest, where wave 5 put it off to the screen after. Only `waitMs` 0 (the dial at nought) keeps wave 5's put-off.
 */
export async function kitWithin(renderer: Any, look: BodyLook, size: number, waitMs: number): Promise<boolean> {
  if (!look?.generated) return true;
  const clouds = lookHasClouds(look);
  const key = kitKeyOf(look);
  // with no wait at all, a kit the screen's start did not ask for is asked once the screen is gone (`askKitsLater`)
  if (!KITS.has(key) && !(waitMs > 0)) {
    askLaterFor(key, genOf(look, size), size, clouds);
    return false;
  }
  const kit = askKit(renderer, key, genOf(look, size), size, clouds);
  const landed = await landedWithin(kit, waitMs);
  if (!landed) LOOK_BAKE_STATS.kitWaits++;
  return landed;
}

/**
 * (The sky round's fixer) A generated look's kit asked for now, never awaited, through the same memo `kitWithin` waits on (so the
 * wait that follows finds it under way or landed): true where this asked it, false where it was asked already or the look is
 * not generated. `size` the size its planned body bakes it at. Behind a loading screen alone.
 */
export function warmKit(renderer: Any, look: BodyLook, size: number): boolean {
  if (!look?.generated) return false;
  // (the planet wave) a look kept on this computer at the size its body bakes it at is laid from its file, its kit never needed
  // for it (`planetStore.ts`); one kept at another size is baked fresh, and its kit asked here as any other's
  if (planetKeptAt(look, [size])) {
    PLANET_STORE_STATS.kitsSkipped++;
    return false;
  }
  const key = kitKeyOf(look);
  if (KITS.has(key)) return false;
  askKit(renderer, key, genOf(look, size), size, lookHasClouds(look));
  return true;
}

/**
 * Whether the program that bakes a look's gas has landed, waiting for it at most `waitMs` (true at once for a look with no gas, and
 * once it has landed): asked ahead as a kit is, by its own material's landing, so a comet's or a nebula's bake builds nothing in its
 * draw. One not landed by then puts its body off, as a kit does: a bake drawn without its program leaves a blank gas.
 */
export async function gasWithin(renderer: Any, look: BodyLook, waitMs: number): Promise<boolean> {
  if (!(look?.generated as Any)?.volume || gasLanded) return true;
  if (!(waitMs > 0)) return false;
  await byDeadline(warmVolumeBake(renderer).then((m) => landingOf(m)).then(() => { gasLanded = true; }), waitMs, undefined);
  return gasLanded;
}
let gasLanded = false;

/**
 * Whether a read-back holds a drawn picture. (The planet wave) A pass whose pipeline has not landed is not drawn, and its target
 * is left as the pass's clear left it: every texel the same, whatever the renderer's clear colour (black and opaque on this
 * renderer, so "some texel not nought" read every undrawn target as drawn). Every layer a bake draws varies across its picture
 * (the surface's colours, the relief's normals turning round the sphere, the clouds' cover), so one texel of 997 unlike the
 * first is a drawn picture.
 */
export function bakeDrew(px: Uint8Array | null): boolean {
  if (!px || px.length < 8) return false;
  const step = Math.max(4, (Math.floor(px.length / 4 / 997) | 0) * 4);
  const r = px[0];
  const g = px[1];
  const b = px[2];
  const a = px[3];
  for (let i = step; i < px.length; i += step) if (px[i] !== r || px[i + 1] !== g || px[i + 2] !== b || px[i + 3] !== a) return true;
  return false;
}

/**
 * A bake on the card: its kit waited on for at most `waitMs` (else null: put off), then its passes drawn on a set of its own and
 * read back, the set let go. Null too where a read-back came back empty.
 */
async function bakeOnCard(renderer: Any, key: string, look: BodyLook, size: number, clouds: boolean, waitMs: number): Promise<Uint8Array[] | null> {
  const gen = genOf(look, size);
  const tw = performance.now();
  const kit = askKit(renderer, key, gen, size, clouds);
  const landed = await landedWithin(kit, waitMs);
  const waited = performance.now() - tw;
  if (!landed) {
    LOOK_BAKE_STATS.kitWaits++;
    LOOK_BAKE_STATS.last = `${String(gen.recipe)} ${size}: its kit's pipelines not landed within ${waitMs.toFixed(0)} ms; SWG's picture until the next screen`;
    return null;
  }
  // a set of its own (the kit's pipelines are made for the targets' format, which every size shares), let go after the read-back
  const set = new GeneratedSet(size);
  try {
    const tb = performance.now();
    await set.bake(renderer, gen, { withClouds: clouds });
    const surface = (await set.pixels(renderer, 'surface')) as Uint8Array | null;
    const cloudPx = clouds ? ((await set.pixels(renderer, 'clouds')) as Uint8Array | null) : null;
    const ms = performance.now() - tb;
    LOOK_BAKE_STATS.bakeMs += ms;
    LOOK_BAKE_STATS.last = `${String(gen.recipe)} ${size}${clouds ? ' with clouds' : ''}: waited ${waited.toFixed(1)} ms on its kit, the bake and read-back ${ms.toFixed(1)} ms`;
    if (!surface || surface.length !== size * (size / 2) * 4) return null;
    if (!bakeDrew(surface) || (clouds && !bakeDrew(cloudPx))) {
      LOOK_BAKE_STATS.empty++;
      return null;
    }
    const parts = [new Uint8Array(surface.buffer.slice(surface.byteOffset, surface.byteOffset + surface.byteLength))];
    if (clouds) {
      if (!cloudPx || cloudPx.length !== surface.length) return null;
      parts.push(new Uint8Array(cloudPx.buffer.slice(cloudPx.byteOffset, cloudPx.byteOffset + cloudPx.byteLength)));
    }
    return parts;
  } finally {
    set.dispose();
  }
}

/**
 * The game's looks' bakes on one renderer (the runtime makes one a session). `warm` and `bake` are for a loading screen
 * alone; `baked` answers from the memo and may be asked anywhere.
 */
export class LookBaker {
  private readonly renderer: Any;
  constructor(renderer: THREE.WebGPURenderer | Any) {
    this.renderer = renderer;
  }

  /**
   * A look's kit asked for ahead, at a loading screen's start (never awaited), under the very key the waits and the bakes ask
   * it by (`kitKeyOf`), so they find it under way. (The planet wave) Asked though the browser's storage holds the look's flat
   * pictures: a planet drawn whole bakes on the card and needs its kit all the same, and skipping it there asked the kit late,
   * at the wait, its clock starting then (the study's cause 2). `where` the zone's: a ground sky's or a space zone's.
   */
  warm(look: BodyLook, where: 'sky' | 'space'): void {
    if (!look?.generated) return;
    // (the planet wave) a look kept on this computer at every size its use may bake it at is laid from its file, its kit never
    // needed for it (`planetStore.ts`); a body not yet planned may take any of them (a ground sky's by its card's need)
    if (planetKeptAt(look, lookSizesFor(where, look))) {
      PLANET_STORE_STATS.kitsSkipped++;
      return;
    }
    const key = kitKeyOf(look);
    if (KITS.has(key)) return;
    const size = lookBakeSize(look, mostOf(where));
    askKit(this.renderer, key, genOf(look, size), size, lookHasClouds(look));
  }

  /**
   * A look's pictures at a size (at most `most` wide: `LOOK_BAKE_TUNE.skySize` or `.spaceSize`, never over the look's own),
   * from this session's memo, the browser's storage, or baked now where the screen's budget has room (its kit waited on for
   * what the budget has left); null where it is put off to the next screen (its reader draws SWG's picture), or the look
   * cannot be baked. Behind a loading screen alone. `shown` (the fixer of pass 2, wave 6): a look the arrival shows (a sky
   * card's disc picture, a space planet's), whose kit is waited on for what is left of the screen's one deadline
   * (`lookScreenLeft`, the planet wave: before it each such bake took a minute of its own, a put-off planet's flat picture a fresh
   * one) rather than the bake cache's `BAKE_TUNE.budgetMs`, so the screen waits until it is baked (the owner's "one loading screen
   * for everything"); the map's globes leave it false.
   */
  async bake(id: string, look: BodyLook, most: number, mayAsk = true, shown = false): Promise<LookPictures | null> {
    if (!look?.generated) return null;
    const size = lookBakeSize(look, most);
    const clouds = lookHasClouds(look);
    const key = lookPicturesKey(look, size, clouds);
    const kitKey = kitKeyOf(look);
    const had = HAD.get(key);
    if (had) {
      LOOK_BAKE_STATS.memo++;
      return had.id === id ? had : { ...had, id };
    }
    const cache = bakeCache();
    // (the fixer of pass 2, wave 5) `mayAsk` false: a look whose kit this session has not asked for is put off and its kit asked
    // once the screen is gone (`askKitsLater`; the map's opened systems' bakes); the browser's storage still answers. A shown
    // look's bake is never refused by the bake cache's budget: its kit's wait is the screen's deadline alone (a kit landed by then
    // bakes in some tens of milliseconds)
    const got = await cache.takeBytes(
      key,
      () => {
        const waitMs = shown ? lookScreenLeft(performance.now()) : BAKE_TUNE.budgetMs - cache.stats.screenMs;
        if (mayAsk || KITS.has(kitKey)) return bakeOnCard(this.renderer, kitKey, look, size, clouds, waitMs);
        askLaterFor(kitKey, genOf(look, size), size, clouds);
        return Promise.resolve(null);
      },
      shown ? Infinity : BAKE_TUNE.budgetMs,
    );
    if (!got.parts) {
      LOOK_BAKE_STATS.fallback++;
      return null;
    }
    if (got.how === 'baked') LOOK_BAKE_STATS.baked++;
    else if (got.how === 'stored') LOOK_BAKE_STATS.stored++;
    else LOOK_BAKE_STATS.memo++;
    const pics: LookPictures = { id, key, width: size, height: size / 2, surface: got.parts[0], clouds: clouds ? (got.parts[1] ?? null) : null, how: got.how === 'fallback' ? 'baked' : got.how };
    HAD.set(key, pics);
    return pics;
  }

  /** A look's pictures where this session has them (never a bake, never the storage): for a reader in play or a later screen. */
  baked(look: BodyLook, most: number): LookPictures | null {
    if (!look?.generated) return null;
    const size = lookBakeSize(look, most);
    return HAD.get(lookPicturesKey(look, size, lookHasClouds(look))) ?? null;
  }

  /**
   * A look's pictures at a size let go from the session's memo once the reader has made what it draws from them (the sky's disc
   * picture, a space planet's texture, the map's halved globe), where the browser's storage holds them: the next screen reads
   * them back, so only a first arrival bakes still (the fixer of pass 2, wave 4b; the memo kept every bake at every size, 16 MB
   * a space planet). Kept where the storage refused them. Behind a loading screen alone.
   */
  release(look: BodyLook, most: number): void {
    if (!look?.generated) return;
    const key = lookPicturesKey(look, lookBakeSize(look, most), lookHasClouds(look));
    if (bakeCache().dropBytes(key)) {
      HAD.delete(key);
      LOOK_BAKE_STATS.released++;
    }
  }

  /** The session's pictures let go (the console's: the next screen reads the storage, or bakes again). */
  forget(): void {
    HAD.clear();
    bakeCache().forgetMemo();
  }

  /** The kits put off behind the screen just gone asked now (`askKitsLater`): the world calls it as each screen goes. */
  askLater(): number {
    return askKitsLater(this.renderer);
  }

  /**
   * (The planet wave) A look's kit put by to be asked as the next screen goes (`askKitsLater`, `kitsAfterScreen` at a time): the
   * looks of the zone a trip from here most likely reaches next (a ground world's space, a zone's worlds below), so their kits
   * land in play off the frame, under no screen, before that trip's screen waits on them. True where it was put by; a look kept
   * on this computer at every size that zone may bake it at (`warm`'s rule) is not.
   */
  later(look: BodyLook, where: 'sky' | 'space'): boolean {
    if (!look?.generated) return false;
    if (planetKeptAt(look, lookSizesFor(where, look))) return false;
    const key = kitKeyOf(look);
    if (KITS.has(key) || LATER.has(key)) return false;
    const size = lookBakeSize(look, mostOf(where));
    askLaterFor(key, genOf(look, size), size, lookHasClouds(look));
    return true;
  }

  /** What the bakes have done, and each kit asked (its key, whether it has landed, how long it took, and when it was asked). */
  report(): Record<string, unknown> {
    const kitList: { kit: string; landed: boolean; ms: number; at: number }[] = [];
    for (const [k, v] of KITS) kitList.push({ kit: k, landed: v.done, ms: Math.round(v.ms), at: Math.round(v.at) });
    return { ...LOOK_BAKE_STATS, had: HAD.size, kits: KITS.size, kitList, later: LATER.size, cache: { ...bakeCache().stats } };
  }
}
