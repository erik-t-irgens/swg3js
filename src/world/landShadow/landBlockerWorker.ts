// The worker a world's landmarks are read and stamped in for the land's shadow (`stampBlockers.ts`), one ask and one answer: the world's
// side (`landShadow.ts`) starts it at an arrival, and again where something big is put down or taken up, and lets it go once answered.
import type { ReadRange } from './blockerShapes.ts';
import { stampBlockers, type BlockerAsk } from './stampBlockers.ts';

const ctx = self as unknown as { postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };

/** A part of a file off the server; a server that answers with the whole of it is taken as it comes. */
const fetchRange: ReadRange = async (file, start, end) => {
  const res = await fetch(file, { headers: { Range: `bytes=${start}-${end - 1}` } });
  if (!res.ok) return null;
  return { bytes: new Uint8Array(await res.arrayBuffer()), start: res.status === 206 ? start : 0 };
};

ctx.onmessage = (e: MessageEvent<BlockerAsk>) => {
  void stampBlockers(e.data, fetchRange).then(
    (a) => {
      const p = a.parts;
      ctx.postMessage(a, [p.tops.buffer, p.from.buffer, p.at.buffer, p.height.buffer, p.air.buffer] as Transferable[]);
    },
    // Thrown again outside the promise, where the world's side hears it (`onerror`) and stops waiting.
    (err) =>
      setTimeout(() => {
        throw err;
      }),
  );
};
