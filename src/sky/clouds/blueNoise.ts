// The clouds' blue-noise mask (pass 3, W2a "no fur"): a 64 by 64 tile of ranks by void and cluster (Ulichney's 1993 method), the
// fraction each trace pixel's ray is jittered by (`cloudMarch.ts`' one held jitter a pixel, no phase: the lean march's, `lean/1b`, and
// the 2016 version 2b's far steps past its even part, restored from it).
// Blue noise puts neighbouring pixels' fractions far apart, so the history over a few frames averages the jitter's grain away
// sooner than the white hash's. After the open-source browser flight game the voxel study read (its src/world/clouds/
// blueNoise.js generates the same kind of mask at start-up for its rays' starts), MIT licensed:
// "Copyright (c) 2026 Pranshul Chandhok".
// Pure, no three: made once when the march is built, and the node tests read it as it stands.

/** The mask's side, texels (a power of two, so a trace pixel's place modulo it is cheap). Not a look: the tile's size. */
export const BLUE_SIZE = 64;

/**
 * The mask: `size`² ranks over [0, 1), each texel's place in the void-and-cluster order over its count, on a torus (the tile
 * repeats seamlessly). `seed` fixes the first scatter, `sigma` the Gaussian's width in texels that measures how clustered a
 * texel's neighbourhood is. A few tens of milliseconds at 64; once a session.
 */
export function blueNoiseRanks(size = BLUE_SIZE, seed = 1999, sigma = 1.5): Float32Array {
  const n = size * size;
  const reach = Math.min(Math.ceil(sigma * 4), (size >> 1) - 1);
  const side = 2 * reach + 1;
  const kernel = new Float32Array(side * side);
  for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) kernel[(y + reach) * side + x + reach] = Math.exp(-(x * x + y * y) / (2 * sigma * sigma));
  const energy = new Float32Array(n);
  const on = new Uint8Array(n);
  // Each set texel spreads its kernel over its neighbours (wrapping), so a texel's energy is how crowded it stands.
  const spread = (i: number, sign: number): void => {
    const px = i % size;
    const py = (i - px) / size;
    for (let y = -reach; y <= reach; y++) {
      const row = ((py + y + size) % size) * size;
      const k = (y + reach) * side + reach;
      for (let x = -reach; x <= reach; x++) energy[row + ((px + x + size) % size)] += sign * kernel[k + x];
    }
  };
  // The most crowded set texel (a cluster) or the emptiest unset one (a void).
  const cluster = (): number => {
    let best = -1;
    let e = -Infinity;
    for (let i = 0; i < n; i++) if (on[i] === 1 && energy[i] > e) { e = energy[i]; best = i; }
    return best;
  };
  const voidAt = (): number => {
    let best = -1;
    let e = Infinity;
    for (let i = 0; i < n; i++) if (on[i] === 0 && energy[i] < e) { e = energy[i]; best = i; }
    return best;
  };
  // A small random scatter (a tenth set), relaxed by moving the tightest cluster into the largest void until it stays put.
  let a = seed >>> 0;
  const rand = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const first = Math.max(4, Math.floor(n * 0.1));
  for (let set = 0; set < first; ) {
    const i = Math.floor(rand() * n);
    if (on[i] === 0) {
      on[i] = 1;
      spread(i, 1);
      set++;
    }
  }
  for (let guard = 0; guard < n * 4; guard++) {
    const c = cluster();
    on[c] = 0;
    spread(c, -1);
    const v = voidAt();
    on[v] = 1;
    spread(v, 1);
    if (v === c) break;
  }
  const rank = new Float32Array(n);
  const keptOn = on.slice();
  const keptEnergy = energy.slice();
  // The relaxed scatter's own order: its tightest clusters taken out first, ranked down from its count.
  for (let r = first - 1; r >= 0; r--) {
    const c = cluster();
    on[c] = 0;
    spread(c, -1);
    rank[c] = r;
  }
  // Then from the scatter again, the largest voids filled one by one, ranked up to the whole.
  on.set(keptOn);
  energy.set(keptEnergy);
  for (let r = first; r < n; r++) {
    const v = voidAt();
    on[v] = 1;
    spread(v, 1);
    rank[v] = r;
  }
  for (let i = 0; i < n; i++) rank[i] /= n;
  return rank;
}
