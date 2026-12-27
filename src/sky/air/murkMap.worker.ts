// The murk's map worked out away from the page (`murkMap.ts`' `softMurk`): behind the loading screen, and again when a slider worked into it moves.
import { softMurk, type MurkAsk } from './murkMap.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<MurkAsk>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = (e: MessageEvent<MurkAsk>) => {
  const r = softMurk(e.data);
  scope.postMessage(r, [r.low.buffer, r.high.buffer]);
};
