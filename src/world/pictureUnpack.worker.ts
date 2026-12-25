// Web Worker: packed pictures made ready off the main thread (`packedPictures.ts` asks, `pictureUnpack.ts` does it), one after
// another in the order asked.
// Message in:  { id, bytes, leaveOut, points }
// Message out: { id, ready }  (its sizes' buffers transferred)  |  { id, error }
import { unpackPicture } from './pictureUnpack.ts';

const ctx = self as unknown as { postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };

ctx.onmessage = (e: MessageEvent<{ id: number; bytes: ArrayBuffer; leaveOut: number; points: boolean }>) => {
  const { id, bytes, leaveOut, points } = e.data;
  unpackPicture(new Uint8Array(bytes), leaveOut, points).then(
    (ready) => ctx.postMessage({ id, ready }, ready.sizes.map((s) => s.data.buffer)),
    (err) => ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) }),
  );
};
