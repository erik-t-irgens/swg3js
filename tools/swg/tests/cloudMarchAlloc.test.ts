// The clouds' march makes nothing a frame (the GPU port's pass 3, wave 1, maker V): `cloudMarchAllocOwn.ts` (the pass's
// frame as the chain runs it, the feed's drift moving, the world's storm fade and the sheets' word; with the switch off,
// the pass's `enabled` alone; with the give-way's ladder moving; and with the three savings on) run in twelve processes, two waves of six, each the least of three clean windows of 60,000
// frames, every process asserted under 0.05 bytes a frame with no collection in its window (`testing.md`). Run one copy at a
// time: it is its own dozen.
//
// Run: node tools/swg/tests/cloudMarchAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./cloudMarchAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  offMade: number;
  offScavenges: number;
  onMade: number;
  onScavenges: number;
  lowMade: number;
  lowScavenges: number;
  /**
   * The give-way's ladder moving, and over its windows: the frames the picture's size moved on, the rungs' moves (`moves` a window's), the
   * targets made again, and the changes that began the history again.
   */
  rungMade: number;
  rungScavenges: number;
  rungs: { sized: number; lowered: number; raised: number; panics: number; made: number; begun: number; moves: number };
  /** The three savings on (`cloudSaving.ts`), and over its windows the frames left without clouds, those of the high clouds alone, and those slow enough. */
  savedMade: number;
  savedScavenges: number;
  left: { shut: number; bare: number; slow: number };
  lowReads: number;
  drew: boolean;
  /** Pass 3, wave 2 (maker T): what the fill-in did over the windows (`CLOUD_REUSE_STATS`). */
  reuse: { resolved: number; motionDrawn: number; cuts: number };
  /** The frames drawn. */
  drawn: number;
}
const run = (...word: string[]) =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file, ...word], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      const line = out.trim().split('\n').pop() ?? '';
      if (code !== 0) {
        const lines = err.trim().split('\n');
        reject(new Error(`the allocation child exited ${code}: ${lines.find((l) => /Error/.test(l))?.trim() ?? lines.pop() ?? line}`));
        return;
      }
      try {
        resolve(JSON.parse(line));
      } catch {
        reject(new Error(`the allocation child printed nothing that reads: ${line || '(nothing)'}`));
      }
    });
  });
const all: Answer[] = [];
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
const word = (made: number, sc: number, frames: number): string => (sc ? `no clean window (${sc} collections in the cleanest)` : `${Math.max(0, made)} bytes over ${frames} frames (${(Math.max(0, made) / frames).toFixed(3)} a frame)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  ok(a.drew, `process ${i + 1} of 12: the stand-in pass came to draw (its build answered, its noise baked a slab a frame)`);
  ok(a.offScavenges === 0 && Math.max(0, a.offMade) / a.frames < 0.05, `process ${i + 1} of 12: with the switch off the pass's frame makes ${word(a.offMade, a.offScavenges, a.frames)}`);
  ok(a.onScavenges === 0 && Math.max(0, a.onMade) / a.frames < 0.05, `process ${i + 1} of 12: drawing, the march's frame (today's model and the profile's in turn, the shape proof's switch), the feed's drift, the fade and the sheets' word make ${word(a.onMade, a.onScavenges, a.frames)}`);
  // Step 6 (the clouds cost less): Low's row, the trace, the steps, the reach and the light reads moved.
  ok(a.lowReads === 3 && a.lowScavenges === 0 && Math.max(0, a.lowMade) / a.frames < 0.05, `process ${i + 1} of 12: at Low's march, its pair with three light reads swapped in (${a.lowReads}), (a smaller trace, fewer steps, a shorter reach, its three light reads' programs followed) the frame makes ${word(a.lowMade, a.lowScavenges, a.frames)}`);
  // The give-way's rungs: the picture's size moving under load. (Nothing a frame, as ever, and a number or two allowed each move of
  // a rung, 32 bytes: the controller's lines for a lowering run too seldom to be compiled, and uncompiled lines make the fractions they
  // work with. The window moves a rung some ten times as often as a load at its worst does in play.)
  const g = a.rungs;
  ok(a.rungScavenges === 0 && Math.max(0, a.rungMade) < 0.05 * a.frames + 32 * g.moves && g.moves < 1000 && g.sized > 100 && g.lowered > 100 && g.raised > 100 && g.panics > 10 && g.made === 0 && g.begun === 0, `process ${i + 1} of 12: with the give-way's ladder walked by its own load (down ${g.lowered} times, up ${g.raised}, ${g.panics} jumps to its end; the picture's size moved on ${g.sized} frames, no target made and no history begun again by one) the frame makes ${word(a.rungMade, a.rungScavenges, a.frames)}, with ${g.moves} moves of a rung among them`);
  ok(a.savedScavenges === 0 && Math.max(0, a.savedMade) / a.frames < 0.05 && a.left.shut > 1000 && a.left.bare > 1000 && a.left.slow > 1000, `process ${i + 1} of 12: with the savings on (${a.left.shut} frames with no clouds in a shut room, ${a.left.bare} of the high clouds alone, ${a.left.slow} slow enough for the plain motion) the frame makes ${word(a.savedMade, a.savedScavenges, a.frames)}`);
  // Pass 3, wave 2 (maker T): the windows walked the fill-in, a ship's camera in the band and out, and the motion the smoothing reads.
  // (The frames in the band resolve the fill-in as on foot.)
  ok(a.reuse.resolved > 0 && a.reuse.motionDrawn > 0 && !('flightFrames' in a.reuse), `process ${i + 1} of 12: the frames measured resolved the fill-in (${a.reuse.resolved}), in the band and out, and laid the clouds' motion (${a.reuse.motionDrawn})`);
  // (Flights and ground draw the one march, with the jump where its lane is on.)
  ok(a.drawn > 0, `process ${i + 1} of 12: the flights and the ground drew the one program (${a.drawn} frames drawn)`);
}
// The ladder's window sees what only a rung below the top makes: a list made there a frame, planted in the pass, the other windows as clean as ever.
for (const [i, a] of (await Promise.all([run('leak'), run('leak')])).entries()) ok((a.rungScavenges > 0 || a.rungMade / a.frames > 1) && a.lowScavenges === 0 && Math.max(0, a.lowMade) / a.frames < 0.05, `(planted, process ${i + 1} of 2: a list made below the ladder's top alone: ${word(a.rungMade, a.rungScavenges, a.frames)} there, ${word(a.lowMade, a.lowScavenges, a.frames)} before it)`);
console.log(`\ncloudMarchAlloc: ${checks} checks passed`);
