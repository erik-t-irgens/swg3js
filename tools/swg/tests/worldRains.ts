// The level rain falls from on each world it falls on, and at every level past it: what the converted rows say (`cloudHeroBorn.test.ts` holds it against them where this
// machine has them), for the tests that need a world's rains without its files.
const RAINS_FROM: Readonly<Record<string, number>> = { naboo: 2, corellia: 2, talus: 1, dantooine: 1, endor: 2, yavin4: 2, dathomir: 1, rori: 2, kashyyyk: 2, taanab: 2 };

/** Whether it rains on a world at each level. */
export const rainsOn = (id: string): boolean[] => [0, 1, 2, 3, 4].map((level) => level >= (RAINS_FROM[id] ?? 9));
/** The same as the clouds' run is told it (`weather.ts`' `worldRain`): how hard, one where it rains at all. */
export const rainOn = (id: string): number[] => rainsOn(id).map((rains) => (rains ? 1 : 0));
