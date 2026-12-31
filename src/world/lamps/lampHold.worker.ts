// What holds the lamps of a house worked out away from the page (`lampHold.ts`): the world's side (`lampHolds.ts`) starts it as a house is lit for the first time and lets it go
// once all its lamps are answered.
import { answersOf, type HoldAsk } from './lampHold.ts';

const scope = self as unknown as { onmessage: ((e: MessageEvent<HoldAsk>) => void) | null; postMessage(m: unknown): void };

scope.onmessage = (e: MessageEvent<HoldAsk>) => {
  for (const a of answersOf(e.data)) scope.postMessage(a);
};
