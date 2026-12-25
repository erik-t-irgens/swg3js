// The pure half of every look's layers in the game (the GPU port's pass 2, wave 5, maker L: `lookBody.ts` draws them): the
// dials, each body's picture's size, its card's reach, and the air's form by the tier. Node runs it with type stripping for the
// tests: no three, nothing that touches the page at load.

import { TIER_NAMES, tierStart } from '../../ui/qualityTiers.ts';
import { LOOK_BAKE_TUNE } from '../look/lookPictures.ts';

/**
 * The dials (feel is the owner's; each start's reason beside it). `__debug.lookBodies({ tune })` moves them live.
 *   - **everyFrames: 1.** A look that moves of itself (its clouds' own motion, storms, gas, a ring's spin) is drawn into its
 *     picture again every this many frames: at 1 its lightning flickers and its clouds creep at the frame rate as the viewer's
 *     do; 2 halves what it costs for a cloud motion no one can tell apart at 30 a second.
 *   - **stillMoves: 0.0005.** A look that does not move of itself is drawn again only when its light, seen in its card's own
 *     frame, has moved by more than this (a unit vector's change: about 0.03 degrees, under a pixel of a terminator across a
 *     moon a few degrees wide), or its size by 1%: so a still moon costs nothing on most frames.
 *   - **samples: 4.** Its picture's edge smoothing (multisampled, resolved): the limb and a ring's edge as smooth as the
 *     viewer's own stage draws them (its canvas antialiased); 1 to draw it plain.
 *   - **skyMost: 1024, spaceMost: 2048.** The largest picture a body takes, a side, in a ground sky and in space. A sky body
 *     a few degrees across covers far under 512 pixels at 1440 lines, but since the sky round sizes bodies by their distance
 *     and the owner sets some very large (Jestefad 87.5 degrees, Kef Bir 39 at its nearest), the old 512 drew those
 *     stretched and pixelated (his word of 25 November); 1024 halves that stretch for a fourfold picture only on the bodies
 *     that need it (2048, the range's top, takes the rest, at about 32 MB a body and its redraw's cost). A planet filling the
 *     screen from orbit needs the screen's own height (2048 holds 1440p); half floats, 8 MB and 32 MB with their depth and
 *     samples resolved. Each body takes the power of two over its reach's pixels at the screen's height, at least `least`.
 *   - **bakeScreenH: 1440.** A sky body's bake by need (`lookSizeFor`): the bake whose visible half holds as many texels
 *     across as the body's disc takes pixels on a screen this many lines tall, between the sky's least (`LOOK_BAKE_TUNE.skySize`)
 *     and the look's own size (his bake setting). A fixed height rather than the canvas's, so the bake asked early behind a
 *     screen and the one waited on and built are the same size; 1440 lines is a large desktop's.
 *   - **least: 64.** The smallest picture (a moon of a pixel or two still drawn whole).
 *   - **extraReach: 3500.** Where an extra body's card hangs (scene units from the eye): where SWG's own cards hang (the sky's
 *     reach, its dome beyond), so the land in front takes its pixels by depth as it takes a moon's.
 *   - **lowShare, mediumShare.** The share of the use's most a body's picture may take on the Low and the Medium tier: the design's
 *     rule that bodies give way first (a sixteenth of the pixels at 2048 took 0.5 ms off the card at Low). At least `least` either way.
 *   - **lowEvery, mediumEvery.** Every how many frames a moving look is drawn again on those two tiers: its clouds creep and its
 *     lightning flickers at that share of the frame rate. These four are the console's own copies of the quality's one table
 *     (`qualityTiers.ts`, its `looks.` rows), where they start; High's and Ultra's are read from the table as they are asked, since
 *     `everyFrames` and the two mosts already move those.
 *   - **kitWaitMs: 60000** (the owner's word of 23 November, pass 2 wave 6's late addition 3: "one loading screen for
 *     everything, unless it is very, very long"; the fixer of wave 5 had it at 2000). The most a loading screen waits, in all,
 *     for the bake kits of the looks the arrival shows (a generated look's surface, relief and clouds, compiled once a session
 *     and kept by the browser's shader cache) and for their bakes: every look the arrival shows is baked and its pipelines
 *     compiled behind this one screen, an applied system's extra body's preset included (its kit asked as the bodies are
 *     planned), and only a kit still out after a minute leaves its body in SWG's picture on this screen, to wear its look from
 *     the next. On a cold shader cache a kit took 5 to 30 s here at first, and 9 to 72 s in the planet wave's cold visits to
 *     Mustafar's orbit (its molten world's the slowest, which a minute still puts off on such a card); a minute is a cap for
 *     the extreme alone, never a wait a player meets on a warm cache. 0 waits for nothing (only kits already landed, wave 5's
 *     put-off). The map's opened
 *     systems are not shown by the arrival: their kits are still asked once the screen is gone (`kitsAfterScreen`).
 *   - **kitsAfterScreen: 2** (the fixer of wave 5). How many of those kits are asked as each screen goes: they compile in play,
 *     off the frame, never by a draw, and land for the next screen; two keeps the card's compile threads from a minute's queue
 *     the next screen would wait behind, and the rest follow at the screens after.
 *   - **holdGraceMs: 5000** (the planet wave). How long past the screen's deadline (`kitWaitMs` from its start) the loading
 *     screen still holds while its looks are being made (`World.looksHeld`): every wait in them is bounded by the deadline, so
 *     this covers only their own work once the last wait ends (a planet's bake and read-backs, some tens of milliseconds at
 *     2048 each, its first draws), with room for a slow card; a look still not made by then is the next screen's.
 *   - **retryMs: 250** (the planet wave). How long a body whose bake or first picture came back blank waits before it is baked
 *     or drawn again within the deadline: a pipeline counted landed whose first draw the card had not yet taken (four tries a
 *     second, each some tens of milliseconds of read-backs behind the screen).
 * The bake a body's look is made at is wave 4b's (LOOK_BAKE_TUNE's skySize and spaceSize, its own size at most). The tier's
 * sizes and cadence are taken when a world's bodies are made, behind its loading screen, as the air's form is.
 */
export const LOOK_BODY_TUNE = {
  everyFrames: 1,
  stillMoves: 0.0005,
  samples: 4,
  skyMost: 1024,
  spaceMost: 2048,
  least: 64,
  extraReach: 3500,
  lowShare: tierStart('looks.share', 'low'),
  mediumShare: tierStart('looks.share', 'medium'),
  lowEvery: tierStart('looks.every', 'low'),
  mediumEvery: tierStart('looks.every', 'medium'),
  kitWaitMs: 60000,
  kitsAfterScreen: 2,
  bakeScreenH: 1440,
  holdGraceMs: 5000,
  retryMs: 250,
};

/**
 * (The planet wave, 7 December: the owner's "they all load fully when loading in") One deadline for a loading screen's looks,
 * `LOOK_BODY_TUNE.kitWaitMs` from the screen's start (`World.loadPack`, every route's: a screen's and a jump's), shared by every
 * wait on a look the arrival shows: each body's kit, bake and programs (`LookBodies.make`, its kits waited on side by side), and
 * the flat pictures of a body put off (`LookBaker.bake(..., shown)`). Before it each of those kept a minute of its own (a put-off
 * planet's flat picture took a fresh one), and a 25 s rule of its own cut the first short. Nothing on one screen waits past it.
 */
export const LOOK_SCREEN = { open: false, until: 0 };

/** A screen's looks begin (its deadline `kitWaitMs` from `now`), whatever was open. */
export function beginLookScreen(now: number): void {
  LOOK_SCREEN.open = true;
  LOOK_SCREEN.until = now + LOOK_BODY_TUNE.kitWaitMs;
}

/**
 * (The planet wave) A promise waited on for at most `ms`: its value where it settles first, else `late` once the timer runs (a
 * timer of at least nought, so one settled already, or settling on its own microtasks, still answers with its value though the
 * time is spent). A rejection is handed on: a caller that takes one as an answer maps it first. The one timer race every wait on
 * a look shares (a kit's landing, a kept bake's read, a body's programs and their landings); behind a screen alone, since its
 * promise and timer are made here.
 */
export function byDeadline<T, L>(p: Promise<T>, ms: number, late: L): Promise<T | L> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    p,
    new Promise<L>((r) => {
      timer = setTimeout(() => r(late), ms > 0 ? ms : 0);
    }),
  ]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

/**
 * (The planet wave) Why each place `LookBodies.make` put off on its screen was put off, for the world's console line
 * (`putOffWords`): its kit not landed, its bake still blank, or its programs and first picture not in, each by the deadline.
 */
const PUT_OFF_WHY = new Map<string, string>();

/** A place put off by `make`, and why (the latest word for a place stands). */
export function notePutOff(place: string, why: string): void {
  PUT_OFF_WHY.set(place, why);
}

/** The places put off, each with its reason where `make` gave one: the world's console line's. */
export function putOffWords(places: readonly string[]): string {
  return places.map((p) => (PUT_OFF_WHY.has(p) ? `${p} (${PUT_OFF_WHY.get(p)})` : p)).join(', ');
}

/** The screen's looks are over (its loading screen gone): the next wait opens a deadline of its own. */
export function endLookScreen(): void {
  LOOK_SCREEN.open = false;
}

/** The milliseconds left of the screen's deadline at `now` (none below nought); a wait with no screen open opens one. */
export function lookScreenLeft(now: number): number {
  if (!LOOK_SCREEN.open) beginLookScreen(now);
  const left = LOOK_SCREEN.until - now;
  return left > 0 ? left : 0;
}

/**
 * Whether a loading screen holds for its looks at `now` (`World.looksHeld`, which `settle` waits on past its own bound): while
 * they are being made (`making`), within the screen's deadline and `holdGraceMs` after it; never with no screen open.
 */
export function lookScreenHolds(now: number, making: boolean): boolean {
  return making && LOOK_SCREEN.open && now < LOOK_SCREEN.until + LOOK_BODY_TUNE.holdGraceMs;
}

/** Each dial's range (the console holds a move to it). */
export const LOOK_BODY_RANGE: Record<keyof typeof LOOK_BODY_TUNE, readonly [number, number]> = {
  everyFrames: [1, 8],
  stillMoves: [0, 0.1],
  samples: [1, 4],
  skyMost: [64, 2048],
  spaceMost: [256, 4096],
  least: [16, 512],
  extraReach: [500, 20000],
  lowShare: [0.0625, 1],
  mediumShare: [0.0625, 1],
  lowEvery: [1, 8],
  mediumEvery: [1, 8],
  kitWaitMs: [0, 300000],
  kitsAfterScreen: [0, 16],
  bakeScreenH: [480, 4320],
  holdGraceMs: [0, 60000],
  retryMs: [16, 5000],
};

/**
 * The tier the look bodies read (0 Low to 3 Ultra) from what `tierIndexOf` answers: a custom set of settings (−1) takes
 * High's, as the bodies' air does (`bodyTier.ts`' `tierRule`). Read as Low before (30 November), a player who had moved any
 * one setting got every look body at a quarter of its picture (256 in a ground sky) with painted air: the owner's pixelated
 * Kef Bir and Endor's giant on his Mac.
 */
export function lookTierOf(tier: number): number {
  return tier >= 0 && tier <= 3 ? Math.floor(tier) : 2;
}

/** The most a body's picture may take at a tier (0 Low to 3 Ultra): the use's most times the tier's share (`lowShare`, `mediumShare`). */
export function tierMost(where: 'sky' | 'space', tier: number): number {
  const most = where === 'space' ? LOOK_BODY_TUNE.spaceMost : LOOK_BODY_TUNE.skyMost;
  const t = lookTierOf(tier);
  const share = t === 0 ? LOOK_BODY_TUNE.lowShare : t === 1 ? LOOK_BODY_TUNE.mediumShare : tierStart('looks.share', TIER_NAMES[t]);
  return most * share;
}

/** Every how many frames a moving look is drawn at a tier (0 Low to 3 Ultra): never more often than `everyFrames`. */
export function everyFor(tier: number): number {
  const t = lookTierOf(tier);
  const own = t === 0 ? LOOK_BODY_TUNE.lowEvery : t === 1 ? LOOK_BODY_TUNE.mediumEvery : tierStart('looks.every', TIER_NAMES[t]);
  const all = LOOK_BODY_TUNE.everyFrames >= 1 ? LOOK_BODY_TUNE.everyFrames : 1;
  return own > all ? own : all;
}

/** Moves to the dials, each held to its range; answers the dials as they stand. */
export function tuneLookBodies(o: Partial<Record<keyof typeof LOOK_BODY_TUNE, number>> | null | undefined): typeof LOOK_BODY_TUNE {
  if (o && typeof o === 'object') {
    for (const k of Object.keys(LOOK_BODY_TUNE) as (keyof typeof LOOK_BODY_TUNE)[]) {
      const v = o[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      const [lo, hi] = LOOK_BODY_RANGE[k];
      LOOK_BODY_TUNE[k] = v < lo ? lo : v > hi ? hi : v;
    }
    LOOK_BODY_TUNE.samples = LOOK_BODY_TUNE.samples >= 2 ? 4 : 1;
  }
  return LOOK_BODY_TUNE;
}

/**
 * The tangent of the half angle a body's card spans: its reach (`reach` its own radii: rings, halo, air, gas) seen from where
 * a sphere of radius 1 stands `halfRad` across in half, its bounding sphere's angle, held under 80 degrees (a reach round the
 * eye has no card that holds it).
 */
export function lookExtentTan(halfRad: number, reach: number): number {
  const s = Math.sin(halfRad > 0 ? halfRad : 0) * (reach > 1 ? reach * 1.05 : 1.05);
  const most = Math.sin((80 * Math.PI) / 180);
  const a = Math.asin(s < most ? s : most);
  return Math.tan(a);
}

/**
 * A body's picture's side: the power of two over the pixels its card's reach may take at the screen's height
 * (`screenShare` the share of the screen's height, `screenH` its pixels), held between `least` and the use's most.
 */
export function lookBodyPictureSize(screenShare: number, screenH: number, where: 'sky' | 'space', tier = 3): number {
  const most = tierMost(where, tier);
  const px = (screenShare > 0 ? screenShare : 0) * (screenH > 0 ? screenH : 1080);
  let size = LOOK_BODY_TUNE.least;
  while (size < px && size * 2 <= most) size *= 2;
  return size;
}

/**
 * The bake's size for a look at a use (its own at most, a size the bake makes: 1024, 2048 or 4096). In a ground sky, by need
 * (the owner's pixelated planets, 25 November): `needPx` the pixels across the body's disc at its largest (`skyBakeNeedPx`),
 * the bake doubled from the sky's least until its visible half (half its width) holds that many texels, never past the
 * look's own size; with no need said, the sky's least as before.
 */
export function lookSizeFor(where: 'sky' | 'space', look: { generated?: Record<string, unknown> | null } | null | undefined, needPx = 0): number {
  const own = Number(look?.generated?.size) || 2048;
  let want = where === 'space' ? LOOK_BAKE_TUNE.spaceSize : LOOK_BAKE_TUNE.skySize;
  if (where === 'sky' && needPx > 0) while (want < 2 * needPx && want < 4096) want *= 2;
  const s = own < want ? own : want;
  return s >= 4096 ? 4096 : s >= 2048 ? 2048 : 1024;
}

/**
 * (The planet wave) Every bake size a look's use may take where its body is not yet planned (a screen's start, the next zone's
 * looks put by): a space planet's one (`lookSizeFor`'s), a ground sky's every size from the sky's least to the most its need
 * may ask (its need is its card's, known only once the sky is made). A planet kept on this computer at one size is baked fresh
 * at another, its kit needed for it then.
 */
export function lookSizesFor(where: 'sky' | 'space', look: { generated?: Record<string, unknown> | null } | null | undefined): number[] {
  const least = lookSizeFor(where, look);
  if (where === 'space') return [least];
  const most = lookSizeFor('sky', look, Number.POSITIVE_INFINITY);
  const out: number[] = [];
  for (let s = least; s <= most; s *= 2) out.push(s);
  return out;
}

/** The pixels across a sky body's disc at its largest (`halfRad`, its plan's) on a screen `bakeScreenH` tall: its bake's need. */
export function skyBakeNeedPx(halfRad: number, fovDeg: number): number {
  return screenShareOf(halfRad, 1, fovDeg) * LOOK_BODY_TUNE.bakeScreenH;
}

/**
 * The air's form for the looks built at a screen, by the tier (`tierIndexOf`: 0 Low to 3 Ultra; `qualityTiers.ts`' `looks.air`
 * and `looks.airSteps`): 'painted' draws every body with its painted rim or halo and no march, 'own' each look's own form
 * (Scattered where the owner set it, else Painted, as the viewer draws it), the march's steps one of the viewer's qualities.
 */
export function lookAirChoiceFor(tier: number): { all: 'own' | 'painted'; quality: 'low' | 'medium' | 'high' } {
  const t = TIER_NAMES[lookTierOf(tier)];
  return { all: tierStart('looks.air', t), quality: tierStart('looks.airSteps', t) };
}

/**
 * The share of the screen's height a body's reach takes at a field of view (`fovDeg`, vertical): `halfRad` its disc's half
 * angle, `reach` its own radii. For a body's picture's size at the screen.
 */
export function screenShareOf(halfRad: number, reach: number, fovDeg: number): number {
  const t = lookExtentTan(halfRad, reach);
  const f = Math.tan(((fovDeg > 1 ? fovDeg : 1) * Math.PI) / 360);
  return t / f;
}
