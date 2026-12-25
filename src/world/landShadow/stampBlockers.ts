// A world's landmarks read and stamped for the land's shadow: each one's converted file asked for the few runs of numbers its lowest
// shape stands in (`blockerShapes.ts`), its heights stamped where it stands (`landBlockers.ts`), and the shape let go before the next.
// Pure; the game runs it in a worker of its own (`landBlockerWorker.ts`).
import { readLowShape, type ReadRange, type ShapeDef } from './blockerShapes.ts';
import { LandBlockers, type BlockerParts, type LandSheet } from './landBlockers.ts';

/** One model and where it stands: what its lowest shape is read by (`file` the whole address), a matrix and a foot a copy. */
export interface StandingModel extends ShapeDef {
  mats: Float32Array;
  feet: Float32Array;
}
export interface BlockerAsk {
  sheet: LandSheet;
  models: StandingModel[];
}
export interface BlockerAnswer {
  parts: BlockerParts;
  /** Models read, the files that could not be, the bytes asked for, and the milliseconds it all took. */
  read: number;
  failed: string[];
  bytes: number;
  ms: number;
}

/** Files read at once: they are small asks and wait on the disk, not on the work. */
const AT_ONCE = 4;

/** Every model of an ask read by `read` and stamped. One that cannot be read shades nothing and is named. */
export async function stampBlockers(ask: BlockerAsk, read: ReadRange): Promise<BlockerAnswer> {
  const t0 = performance.now();
  const failed: string[] = [];
  const all = new LandBlockers(ask.sheet);
  let done = 0;
  let bytes = 0;
  let next = 0;
  const counted: ReadRange = async (file, start, end) => {
    const got = await read(file, start, end);
    if (got) bytes += got.bytes.length;
    return got;
  };
  const one = async (): Promise<void> => {
    while (next < ask.models.length) {
      const m = ask.models[next++];
      const shape = await readLowShape(counted, m).catch(() => null);
      if (!shape) {
        failed.push(m.file);
        continue;
      }
      done++;
      for (let i = 0; i < m.feet.length; i++) all.add(shape, m.mats.subarray(i * 16, i * 16 + 16), m.feet[i]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, one));
  return { parts: all.parts(), read: done, failed, bytes, ms: performance.now() - t0 };
}
