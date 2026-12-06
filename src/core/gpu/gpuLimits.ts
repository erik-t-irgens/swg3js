// Row 24a, item 1 (the light bake's brief, 5 December): the device's limits asked of the adapter, never past what it offers.
//
// Three asks the device for WebGPU's default limits, which a stage of the cloud march had filled (16 of 16 sampled textures). The
// limits named here are asked up to what the adapter offers (a request past the adapter's own fails the device: three's
// `WebGPUBackend.js`, "The request will fail if the adapter cannot provide these limits"), and what the device was granted is kept
// here for whatever must fall back on a device held to the defaults (the light bake reads a seventeenth texture in the march and
// stands off below it). Asked of an adapter requested as three requests its own (the same power preference and feature level), so
// the number is that adapter's.

/** WebGPU's own defaults for the limits asked (what every device has without asking). */
export const GPU_LIMIT_DEFAULTS = { maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8 } as const;

/**
 * What the game asks for, at most: sampled textures a stage (the march needs 17 with the light bake; every lit program that takes the
 * clouds' shadow one more) and storage buffers a stage (the march reads three). Not a look number: what the device may hold.
 */
export const GPU_LIMIT_WANT = { maxSampledTexturesPerShaderStage: 32, maxStorageBuffersPerShaderStage: 10 } as const;

/** What the device was granted (WebGPU's defaults until the device is made; the device's own after). */
export const GPU_LIMITS = { maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8, asked: false };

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
  if (Number.isFinite(s)) GPU_LIMITS.maxSampledTexturesPerShaderStage = s;
  if (Number.isFinite(b)) GPU_LIMITS.maxStorageBuffersPerShaderStage = b;
}
