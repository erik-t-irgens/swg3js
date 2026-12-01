// The cloud bench's `--base-from` (tools/swg/bench/clouds/baseFrom.mjs): an earlier run lends its base only where nothing can
// differ (the same base commit, clock, size, captures, exposure rule and bench code), and a view only where its definition is
// the same word for word and every shot it stands has a base record the base did not fail; what is lent is the base alone,
// never the earlier run's tree, and its base time comes with it.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { baseFromMismatch, benchHashOf, shotNamesOf, takeBaseViews } from '../bench/clouds/baseFrom.mjs';

let n = 0;
function ok(c, m) {
  if (!c) throw new Error(`FAIL: ${m}`);
  n++;
  console.log(`ok   ${m}`);
}
const J = JSON.stringify;

// ---- 1. the run must match
const now = { sha: 'abc', clock: 1795988000, size: [1584, 805], captures: 5, exposure: 'auto', bench: 'h1' };
const run = { builds: [{ name: 'base', sha: 'abc' }, { name: 'tree', head: 'def' }], clock: 1795988000, size: [1584, 805], captures: 5, exposure: 'auto', bench: 'h1' };
ok(baseFromMismatch(run, now) === null, 'a run of the same base, clock, size, captures, exposure rule and bench code lends');
ok(/base commit/.test(baseFromMismatch({ ...run, builds: [{ name: 'base', sha: 'xyz' }] }, now)), 'another base commit does not');
ok(/clock/.test(baseFromMismatch({ ...run, clock: 1 }, now)), 'another clock does not');
ok(/size/.test(baseFromMismatch({ ...run, size: [800, 400] }, now)), 'another size does not');
ok(/captures/.test(baseFromMismatch({ ...run, captures: 3 }, now)), 'another number of captures does not');
ok(/exposure/.test(baseFromMismatch({ ...run, exposure: 'own' }, now)), 'another exposure rule does not');
ok(/bench code/.test(baseFromMismatch({ ...run, bench: 'h0' }, now)), 'a base shot by other bench code does not');
ok(/bench code/.test(baseFromMismatch({ ...run, bench: undefined }, now)), 'nor a run from before the bench recorded its code');
ok(/no base/.test(baseFromMismatch({ ...run, builds: [{ name: 'tree' }] }, now)), 'a run that stood no base lends nothing');

// ---- 2. the bench's hash follows its code
{
  const dir = mkdtempSync(path.join(tmpdir(), 'bench-hash-'));
  try {
    writeFileSync(path.join(dir, 'a.mjs'), 'one');
    writeFileSync(path.join(dir, 'views.json'), '{}');
    writeFileSync(path.join(dir, 'notes.txt'), 'x');
    const h0 = benchHashOf(dir);
    writeFileSync(path.join(dir, 'notes.txt'), 'y');
    ok(benchHashOf(dir) === h0, "what is not the bench's code leaves its hash");
    writeFileSync(path.join(dir, 'views.json'), '{"views":[{"id":"NEW"}]}');
    ok(benchHashOf(dir) === h0, 'so does a view added (each view is compared on its own, so the others keep their base)');
    writeFileSync(path.join(dir, 'a.mjs'), 'two');
    ok(benchHashOf(dir) !== h0, 'a change to its code moves it');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const real = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bench/clouds');
  ok(/^[0-9a-f]{40}$/.test(benchHashOf(real)) && benchHashOf(real) === benchHashOf(real), "the bench's own folder hashes, the same twice");
}

// ---- 3. the views lent
{
  const still = { id: 'V2', title: 'V2', world: 'tatooine', camera: { x: 1 } };
  const shots = { id: 'V1', title: 'V1', world: 'naboo', shots: [{ name: 'cover 0.5' }, { name: 'cover 0.75' }] };
  const strip = { id: 'S', title: 'S', kind: 'strip', frames: 3 };
  const pass = { id: 'P', title: 'P', kind: 'pass', exposure: 'shared' };
  const moved = { id: 'M', title: 'M', camera: { x: 2 } };
  const failed = { id: 'F', title: 'F' };
  const short = { id: 'H', title: 'H', kind: 'strip', frames: 4 };
  ok(J(shotNamesOf(strip)) === J(['frame 1', 'frame 2', 'frame 3']) && J(shotNamesOf(shots)) === J(['cover 0.5', 'cover 0.75']) && J(shotNamesOf(still)) === J(['main']), 'the shots a view stands, named as the bench names them');
  const rec = (t) => ({ file: `shots/base/${t}.png`, measures: { flicker: { p99: 9 } }, eye: { stops: 0.3, mean: 0.4 } });
  const prev = {
    run: { viewDefs: { V2: J(still), V1: J(shots), S: J(strip), P: J(pass), M: J({ ...moved, camera: { x: 1 } }), F: J(failed), H: J({ ...short, frames: 3 }) } },
    views: {
      V2: { shots: { main: { base: rec('V2'), tree: rec('V2t') } } },
      V1: { shots: { 'cover 0.5': { base: rec('a') }, 'cover 0.75': { base: rec('b') } } },
      S: { shots: { 'frame 1': { base: rec('s1') }, 'frame 2': { base: rec('s2') }, 'frame 3': { base: rec('s3') } } },
      P: { shots: { main: { base: rec('p') } } },
      M: { shots: { main: { base: rec('m') } } },
      F: { shots: {}, errors: { base: 'timed out' } },
      H: { shots: { 'frame 1': { base: rec('h1') }, 'frame 2': { base: rec('h2') }, 'frame 3': { base: rec('h3') } } },
    },
    speed: { views: { V2: { base: 8300, tree: 8100 } } },
  };
  const results = { views: {}, speed: { views: {} } };
  const lent = takeBaseViews(prev, [still, shots, strip, pass, moved, failed, short, { id: 'NEW', title: 'NEW' }], results);
  ok(J(lent) === J(['V2', 'V1', 'S', 'P']), 'lent: the still, the still of two shots, the strip and the pass; not a view whose definition moved, one the base failed, a strip with a frame more, nor one the earlier run never stood');
  ok(results.views.V2.shots.main.base.file === 'shots/base/V2.png' && results.views.V2.shots.main.tree === undefined, "the base's record alone, never the earlier run's tree");
  ok(results.views.V1.shots['cover 0.75'].base.file === 'shots/base/b.png' && Object.keys(results.views.S.shots).length === 3, 'every shot of a lent view');
  ok(results.views.P.shots.main.base.eye.stops === 0.3, "a pass's base eye comes with it, for the tree's shared exposure");
  ok(results.speed.views.V2.base === 8300 && results.speed.views.V2.tree === undefined, "the view's base time comes with it");
  ok(results.views.M === undefined && results.views.F === undefined && results.views.H === undefined, 'nothing is written for a view not lent');
  ok(J(results.views.V2.title) === J('V2') && results.views.S.kind === 'strip', "a lent view's heading is this run's own");
}

console.log(`benchBaseFrom: ${n} checks passed`);
