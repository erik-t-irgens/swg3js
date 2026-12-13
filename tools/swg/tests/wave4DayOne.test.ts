// Wave 4 of the animations, day one: the pack's fitted clips for the human male (or the tests' own skeleton) are e2b9776's
// own to the bit, that commit's pack read out of git (a recorded digest where git cannot answer): every clip the pack fitted
// at e2b9776, track by track, value by value; the ledge clips are new and their own. (The body's day one, the harness under
// `climb.ledges` 'before' held to e2b9776's, went in the movement pass's wave 0e with the 'before' records and the step-up's
// 'before' it needed.)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEDGE_IDS } from '../../../src/anim/ledgeClips.ts';
import { STAIR_IDS, moreClips } from '../../../src/anim/locoTable.ts';
import { MixamoPack } from '../../../src/anim/mixamoPack.ts';
import { loadOldMany } from './oldModules.ts';
import { glbSkeleton, repoRoot, speciesBodies, targetSkeleton } from './animFixtures.ts';



let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

const PRE_WAVE = 'e2b9776';
/** The digest of the pack's day-one trace under e2b9776's own modules (what a checkout with no history is held to). */
const PACK_TRACE = 'a92777031e8f7876';

// ---- the pack's fitted clips --------------------------------------------------------------------------------------------------
{
  const root = repoRoot(import.meta.url);
  const body = speciesBodies(root).find((b) => b.id === 'human_male');
  const target = body ? glbSkeleton(body.body) : targetSkeleton();
  const packDir = join(root, 'public', 'anims', 'mixamo');
  const io = (also: readonly string[]) => ({
    enabled: () => true,
    index: async () => readFileSync(join(packDir, 'index.json'), 'utf8'),
    clip: async (file: string) => {
      const b = readFileSync(join(packDir, file));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    },
    breath: async () => {},
    also,
    now: () => performance.now(),
  });
  const info = console.info;
  const warn = console.warn;
  console.info = () => {};
  console.warn = () => {};
  type Clip = { name: string; tracks: { name: string; times: ArrayLike<number>; values: ArrayLike<number> }[] };
  const ledge = (c: Clip) => LEDGE_IDS.some((id) => c.name === `mx_${id}`);
  const flat = (clips: Clip[]) => clips.filter((c) => !ledge(c)).map((c) => `${c.name}|${c.tracks.map((t) => `${t.name}:${Array.from(t.times).map(String).join(',')}:${Array.from(t.values).map((v) => (Object.is(v, -0) ? '-0' : String(v))).join(',')}`).join(';')}`).sort();
  const now = (await new MixamoPack(io([...moreClips(), ...STAIR_IDS, ...LEDGE_IDS])).clipsFor(target as never, 'day one')) as unknown as Clip[];
  const ledges = now.filter(ledge);
  const mine = flat(now);
  const digest = createHash('sha1').update(mine.join('\n')).digest('hex').slice(0, 16);
  ok(ledges.length === LEDGE_IDS.length, `the pack fits the ${LEDGE_IDS.length} ledge clips the game names beside the rest`);
  const old = await loadOldMany(['src/anim/mixamoPack.ts', 'src/anim/fit.ts', 'src/anim/locoTable.ts'], ['src/anim/mixamoPack.ts', 'src/anim/locoTable.ts'], PRE_WAVE);
  if (old) {
    const [om, ol] = old as [{ MixamoPack: typeof MixamoPack }, { moreClips: () => string[]; STAIR_IDS: readonly string[] }];
    const then = flat((await new om.MixamoPack(io([...ol.moreClips(), ...ol.STAIR_IDS])).clipsFor(target as never, 'day one')) as unknown as Clip[]);
    const at = mine.findIndex((r, i) => r !== then[i]);
    ok(mine.length === then.length && at < 0, `day one: every other clip the pack fits (${mine.length}) is ${PRE_WAVE}'s own, track by track and value by value${at >= 0 ? `: ${mine[at].slice(0, 80)} differs` : ''}`);
    note(`the pack's trace digest is ${digest} (PACK_TRACE)`);
  } else note(`git cannot hand over ${PRE_WAVE}'s pack here: its clips are held to the digest recorded from it`);
  console.info = info;
  console.warn = warn;
  ok(digest === PACK_TRACE, `and its digest is the one recorded from ${PRE_WAVE}'s own pack (${digest})`);
}

console.log(`wave4DayOne: ${checks} checks passed`);
