// The hologram display's lettering, bundled with the game: Chakra Petch for the words, News Cycle for a race's numbers, and
// five hands of Aurebesh for decoration. Where each came from and under what terms is in CREDITS.md and LICENSES/.
//
// They are asked for once, as the display is made. Until one is in, the words are drawn in the next face of their list and
// drawn again when it lands (`HoloWords.fresh`), so nothing ever waits on a font.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** The faces a word may be set in. Aurebesh is never used for anything a player has to read. */
export type HoloFace = 'plain' | 'strong' | 'crawl' | 'basic' | 'racer' | 'droid' | 'mando' | 'rim';

const PLAIN = '"Chakra Petch", Bahnschrift, "Segoe UI", system-ui, sans-serif';
const CRAWL = '"News Cycle", "News Gothic MT", "Franklin Gothic Medium", sans-serif';

/** Each face's family list and weight, and how wide its letters run beside the plain basic ones (Aurebesh alone). */
export const FACES: Readonly<Record<HoloFace, { family: string; weight: number; wide: number }>> = {
  plain: { family: PLAIN, weight: 500, wide: 1 },
  strong: { family: PLAIN, weight: 600, wide: 1 },
  crawl: { family: CRAWL, weight: 700, wide: 1 },
  basic: { family: '"Holo Basic"', weight: 400, wide: 0.62 },
  racer: { family: '"Holo Racer"', weight: 400, wide: 0.62 },
  droid: { family: '"Holo Droid"', weight: 400, wide: 0.68 },
  mando: { family: '"Holo Mando"', weight: 400, wide: 0.86 },
  rim: { family: '"Holo Rim"', weight: 400, wide: 0.88 },
};

/** Whether a face is one of the Aurebesh hands. */
export function isRune(face: HoloFace): boolean {
  return face !== 'plain' && face !== 'strong' && face !== 'crawl';
}

// Resolved against this module, so the builder rewrites each to wherever the file is served from.
const FILES: readonly (readonly [string, number, string])[] = [
  ['Chakra Petch', 500, new URL('./fonts/chakra-petch-500.woff2', import.meta.url).href],
  ['Chakra Petch', 600, new URL('./fonts/chakra-petch-600.woff2', import.meta.url).href],
  ['News Cycle', 700, new URL('./fonts/news-cycle-700.woff2', import.meta.url).href],
  ['Holo Basic', 400, new URL('./fonts/aurebesh-basic.woff2', import.meta.url).href],
  ['Holo Racer', 400, new URL('./fonts/aurebesh-racer.woff2', import.meta.url).href],
  ['Holo Droid', 400, new URL('./fonts/droidobesh.woff2', import.meta.url).href],
  ['Holo Mando', 400, new URL('./fonts/mando.woff2', import.meta.url).href],
  ['Holo Rim', 400, new URL('./fonts/outer-rim.woff2', import.meta.url).href],
];

let asked = false;

/** Ask for every face once. `landed` is called as each comes in; with no page it does nothing. */
export function loadHoloFonts(landed: () => void): void {
  if (asked || typeof document === 'undefined' || typeof FontFace !== 'function' || !document.fonts) return;
  asked = true;
  for (const [family, weight, url] of FILES) {
    const face = new FontFace(family, `url(${url}) format("woff2")`, { weight: String(weight) });
    document.fonts.add(face);
    // A face that does not come costs its look alone: the words stand in the next of their list.
    face.load().then(landed, () => undefined);
  }
}
