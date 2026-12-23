// Row 24a, item 1 (the light bake's brief, 5 December): the device's limits asked of the adapter, never past what it offers.
//
// Three asks the device for WebGPU's default limits, which a stage of the cloud march had filled (16 of 16 sampled textures). The
// limits named here are asked up to what the adapter offers (a request past the adapter's own fails the device: three's
// `WebGPUBackend.js`, "The request will fail if the adapter cannot provide these limits"), and what the device was granted is kept
// here for whatever must fall back on a device held to the defaults (the light bake once read a seventeenth texture in the march and
// stood off on such a device; since wave C2 it fits them). Asked of an adapter requested as three requests its own (the same power preference and feature level),
// so the number is that adapter's.
//
// The clouds' consolidation, C1.1: samplers a stage too (the march held 14 of WebGPU's 16, the bake's program 15), and a debugging
// switch that asks nothing of the adapter (`?gpuLimits=default`, read once at start): the device then holds WebGPU's defaults while the
// game is told what would have been granted, so a program past the defaults truly fails on the card (the guard's real failure). Since
// wave C2 (its C2.4 took a picture and a sampler out of the march) no program of the clouds' passes the defaults (their counts:
// `MARCH_BINDINGS`, `bindingCensus.ts`), so the switch no longer stands them down. C2's fix still kept the bake from a device held to the default
// 16 textures; that hold was retired after C3 by the owner's word (8 December), so such a device draws the bake (`bakeFits`).

/** WebGPU's own defaults for the limits asked (what every device has without asking). */
export const GPU_LIMIT_DEFAULTS = { maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, maxSamplersPerShaderStage: 16 } as const;

/**
 * What the game asks for, at most: sampled textures a stage (asked past the default 16, which the light bake's march fills with none to
 * spare, `MARCH_BINDINGS`; every lit program that takes the clouds' shadow one more) and storage buffers a stage (the march reads three).
 * Samplers a stage are not asked (the game needs no more than WebGPU's 16), only kept from the device and counted against
 * (`keepGrantedLimits`). Not a look number: what the device may hold.
 */
export const GPU_LIMIT_WANT = { maxSampledTexturesPerShaderStage: 32, maxStorageBuffersPerShaderStage: 10 } as const;

/**
 * What the device was granted (WebGPU's defaults until the device is made; the device's own after). `asked`: limits were asked of the
 * adapter; `held`: C1.1's switch held the device to the defaults while these say what asking would have granted.
 */
export const GPU_LIMITS = { maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, maxSamplersPerShaderStage: 16, asked: false, held: false };

/**
 * The limits to ask of an adapter offering `offered` (its `limits`, or nothing): each the least of what the game wants and what the
 * adapter offers, never under WebGPU's default; a limit the adapter does not name is not asked (the default stands).
 */
export function limitsToAsk(offered: Record<string, unknown> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!offered) return out;
  for (const k of Object.keys(GPU_LIMIT_WANT) as (keyof typeof GPU_LIMIT_WANT)[]) {
    const v = Number(offered[k]);
    if (!Number.isFinite(v)) continue;
    const want = Math.min(GPU_LIMIT_WANT[k], Math.floor(v));
    if (want > GPU_LIMIT_DEFAULTS[k]) out[k] = want;
  }
  return out;
}

/** The device's granted limits kept (`GPU_LIMITS`), read from its own `limits`. */
export function keepGrantedLimits(device: { limits?: Record<string, unknown> } | null | undefined): void {
  const l = device?.limits;
  if (!l) return;
  const s = Number(l.maxSampledTexturesPerShaderStage);
  const b = Number(l.maxStorageBuffersPerShaderStage);
  const m = Number(l.maxSamplersPerShaderStage);
  if (Number.isFinite(s)) GPU_LIMITS.maxSampledTexturesPerShaderStage = s;
  if (Number.isFinite(b)) GPU_LIMITS.maxStorageBuffersPerShaderStage = b;
  if (Number.isFinite(m)) GPU_LIMITS.maxSamplersPerShaderStage = m;
}

/**
 * C1.1's debugging switch, read once at start from the page's address (`?gpuLimits=default`): ask the adapter nothing, so the device
 * holds WebGPU's defaults, and keep as granted what asking would have granted (`keepWouldBeLimits`), so the game builds what it would
 * build and a program past the defaults fails on the card. Absent, it costs one look at the address. Never in play.
 */
export function limitsHeldByAddress(search: string | null | undefined): boolean {
  return typeof search === 'string' && /[?&]gpuLimits=default(?:&|$)/.test(search);
}

/** Under the switch: the limits asking would have granted kept as the device's (the defaults where the adapter offers none past them). */
export function keepWouldBeLimits(offered: Record<string, unknown> | null | undefined): void {
  const ask = limitsToAsk(offered);
  GPU_LIMITS.maxSampledTexturesPerShaderStage = ask.maxSampledTexturesPerShaderStage ?? GPU_LIMIT_DEFAULTS.maxSampledTexturesPerShaderStage;
  GPU_LIMITS.maxStorageBuffersPerShaderStage = ask.maxStorageBuffersPerShaderStage ?? GPU_LIMIT_DEFAULTS.maxStorageBuffersPerShaderStage;
  GPU_LIMITS.maxSamplersPerShaderStage = GPU_LIMIT_DEFAULTS.maxSamplersPerShaderStage;
  GPU_LIMITS.held = true;
}
