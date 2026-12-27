// The murk's map worked out away from the page (`murkMap.ts`' `softMurk`, or a trial's own way, `murkNaturalMap.ts`): behind the loading screen, and again when a slider that is worked into it moves.
import type { MurkAsk } from './murkMap.ts';
import { workMurk } from './murkNaturalMap.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<MurkAsk>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = (e: MessageEvent<MurkAsk>) => {
  const r = workMurk(e.data);
  scope.postMessage(r, [r.low.buffer, r.high.buffer]);
};
