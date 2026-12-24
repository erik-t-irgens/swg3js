// Web Worker: the high clouds' pictures fetched and unpacked off the main thread (`cirrusUnpack.ts`), the bytes handed over and never
// copied. Asked once and let go (`cirrusSheetGpu.ts`).

import { unpackHigh } from './cirrusUnpack.ts';

const ctx = self as unknown as { postMessage(message: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };

ctx.onmessage = (e: MessageEvent<{ url: string; blocks: boolean; waitMs: number }>) => {
  const { url, blocks, waitMs } = e.data;
  void (async () => {
    const t0 = performance.now();
    const res = await fetch(url, { signal: AbortSignal.timeout(waitMs) });
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    const file = new Uint8Array(await res.arrayBuffer());
    const t1 = performance.now();
    const levels = await unpackHigh(file, blocks);
    ctx.postMessage({ levels, fetchMs: t1 - t0, unpackMs: performance.now() - t1 }, levels.map((l) => l.buffer as ArrayBuffer));
  })().catch((err: unknown) => ctx.postMessage({ error: String(err) }));
};
