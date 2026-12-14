// Map-maker II's day-one loader: modules as they stood at a commit (the pass's start, e6c2578) loaded out of git beside
// today's, so a test holds today's code to the old code itself rather than to a copy of today's with a change taken out.
// Each named file is written into a temporary folder from `git show <commit>:<file>` (line endings folded to LF), every
// relative import among the named files pointed at its old copy, every other relative import at today's file, and
// `three` at the very three this test runs on (a copy outside the repository cannot find the package by name). Answers the
// entry's module, or null where git cannot hand the old files over (a checkout with no history). Not a test itself.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PRE_PASS = 'e6c2578';
export const REPO = resolve(fileURLToPath(new URL('../../..', import.meta.url)));

/**
 * Each named file's text at a commit, LF, or null where git cannot give one. `SWG3JS_NO_OLD=1` answers null whatever git
 * holds: how a test's path for a checkout with no history (its recorded hashes alone) is run on purpose.
 */
export function oldTexts(files: readonly string[], commit = PRE_PASS): Map<string, string> | null {
  if (process.env.SWG3JS_NO_OLD === '1') return null;
  const texts = new Map<string, string>();
  try {
    for (const f of files) texts.set(f, execFileSync('git', ['show', `${commit}:${f}`], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n'));
  } catch {
    return null;
  }
  return texts;
}

/**
 * A dynamic import of a relative file (`await import('../../../src/core/input.ts')`, as the grapple harness takes its input)
 * pointed where a static one is: at the old copy where the file is named, else at today's file.
 */
function dynamicToday(text: string, from: string, files: readonly string[], where: (f: string) => string): string {
  return text.replace(/import\('(\.\.?\/[^']+)'\)/g, (_m, p: string) => {
    const target = resolve(from, p).replace(/\\/g, '/');
    const own = files.find((x) => resolve(REPO, x).replace(/\\/g, '/') === target || resolve(REPO, x).replace(/\\/g, '/') === `${target}.ts`);
    return `import('${own ? pathToFileURL(where(own)).href : pathToFileURL(resolve(from, /\.[a-z]+$/.test(p) ? p : `${p}.ts`)).href}')`;
  });
}

/**
 * The named files as they stood at `commit`, written side by side (under their own folders, so two files of one name
 * keep apart) and the entry's module imported. Every relative import of a named file to another named file goes to the old
 * copy; every other goes to today's file. The folder is taken away once the module is in.
 */
export async function loadOld<T = Record<string, unknown>>(files: readonly string[], entry: string, commit = PRE_PASS): Promise<T | null> {
  const texts = oldTexts(files, commit);
  if (!texts) return null;
  const dir = mkdtempSync(join(tmpdir(), 'mm2-old-'));
  const three = import.meta.resolve('three');
  const where = (f: string) => join(dir, f.replace(/\//g, '__'));
  try {
    for (const f of files) {
      const from = resolve(REPO, f, '..');
      const text = texts.get(f)!.replace(/from 'three'/g, `from '${three}'`).replace(/from '(\.\.?\/[^']+)'/g, (_m, p: string) => {
        const target = resolve(from, p).replace(/\\/g, '/');
        const own = files.find((x) => resolve(REPO, x).replace(/\\/g, '/') === target || resolve(REPO, x).replace(/\\/g, '/') === `${target}.ts`);
        return `from '${own ? pathToFileURL(where(own)).href : pathToFileURL(resolve(from, /\.[a-z]+$/.test(p) ? p : `${p}.ts`)).href}'`;
      });
      writeFileSync(where(f), dynamicToday(text, from, files, where));
    }
    return (await import(pathToFileURL(where(entry)).href)) as T;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** `loadOld` with several entries out of one load (so they share their old modules): each entry's module, in order. */
export async function loadOldMany(files: readonly string[], entries: readonly string[], commit = PRE_PASS): Promise<Record<string, unknown>[] | null> {
  const texts = oldTexts(files, commit);
  if (!texts) return null;
  return loadTexts(texts, entries);
}

/**
 * Movement wave 0, part 0b1, the jump mend: the one line of the move that adds the step's lift (`JkaMovement.moveLift`,
 * half the frame's gravity over the frame), the very text of `grappleBody.ts` and of the player's update, which
 * `grappleWiring.test.ts` holds in both by this constant.
 */
export const MEND_BLOCK = 'if (this.jka.moveLift !== 0) moveY += this.jka.moveLift;';
/** The harness's call of the movement's step, after which `unmendedTexts` reads the lift as nought. */
export const STEP_CALL = 'const ev = this.jka.step(dt, this.vel, this.pos, stepGrounded, c, this.force);';

/** The code before movement wave 0's part 0c (the frame-rate eases made exact): 0b2's commit. */
export const BEFORE_0C = '6546562';

/**
 * Movement wave 0, part 0c: the frame-rate eases made exact (`src/core/exactEase.ts`), each put back as 6546562 had it, a
 * share of the way a frame: c/60's exact form as `Math.min(1, dt * c)`, the chase's and the cockpit's 0.15, the aim's
 * `aimRate`, the hook's swing drag and tow damping and the swim's tow damping as their `Math.min(1, x * dt)`, the spacewalk's
 * halving as its one line, and the swing's chop end as the vector it made. `frameEase.test.ts` holds that each file the
 * part changed, with these put back, is 6546562's code, its comments, the one import and the kept vector's declaration aside.
 * A patch of the tests, kept while a comparison holds today's code to a commit before 6546562 (the unmended harness and its
 * callers, the day ones, `ropeHang`'s hang under a hull, `airDragOff`): retired with them (part 0e retires the 'before'
 * chain's day ones), or for each as it is moved to compare with 6546562 or later.
 */
const INEXACT: readonly (readonly [RegExp, string])[] = [
  [/-Math\.expm1\(Math\.log1p\(-(\d+) \/ 60\) \* \(dt \* 60\)\)/g, 'Math.min(1, dt * $1)'],
  [/-Math\.expm1\(Math\.log1p\(-0\.15\) \* \(dt \* 60\)\)/g, '0.15'],
  [/-Math\.expm1\(Math\.max\(SNAP_LOG, Math\.log1p\(-this\.aimRate\)\) \* \(dt \* 60\)\)/g, 'this.aimRate'],
  [/const keepLog = Math\.max\(SNAP_LOG, Math\.log1p\(-Math\.min\(1, ((?:T|s)\.(?:swingDrag|towDamp)) \* \(1 \/ 60\)\)\)\);\n\s*const (k|d) = -Math\.expm1\(keepLog \* \(dt \* 60\)\);/g, 'const $2 = Math.min(1, $1 * dt);'],
  [
    /if \(wanted > 1e-8 && got < wanted \* 0\.9\) \{\n\s*const inv = 1 \/ dt;\n\s*const keep = Math\.pow\(0\.5, dt \* 60\);\n\s*this\.vel\.x = mv\.x \* inv \* keep;\n\s*this\.vel\.y = mv\.y \* inv \* keep;\n\s*this\.vel\.z = mv\.z \* inv \* keep;\n\s*\}/g,
    'if (wanted > 1e-8 && got < wanted * 0.9) this.vel.set(mv.x, mv.y, mv.z).divideScalar(dt).multiplyScalar(0.5);',
  ],
  [/armDir\.lerp\(ARM_CHOP_END, eased\)/g, 'armDir.lerp(new THREE.Vector3(0.55, -0.45, 0.7), eased)'],
];
/** A text with part 0c's exact eases put back as 6546562 had them (`INEXACT`); LF in, LF out. */
export function inexact(text: string): string {
  let t = text;
  for (const [re, put] of INEXACT) t = t.replace(re, put);
  return t;
}
/** The files of part 0c's that the grapple harness runs: the harness itself, the hook and the swim. */
export const EXACT_HARNESS_FILES = ['tools/swg/tests/grappleBody.ts', 'src/player/grapple.ts', 'src/player/swimStep.ts'] as const;
/**
 * Today's harness, hook and swim with part 0c's exact eases put back (`inexact`), every other file today's: the code a
 * comparison with a commit before the part holds today's to, wherever the part's eases run off a sixtieth of a second (at a
 * sixtieth they are today's to the bit). `extra` adds texts of the caller's own beside them; one of the three files among
 * them is refused, since its text would be put in place of the caller's without a word.
 */
export function inexactTexts(extra: Map<string, string> = new Map()): Map<string, string> {
  const own = EXACT_HARNESS_FILES.filter((f) => extra.has(f));
  if (own.length) throw new Error(`inexactTexts: ${own.join(', ')} handed in, which it reads itself from today's file and puts the eases back in`);
  const texts = new Map(extra);
  for (const f of EXACT_HARNESS_FILES) texts.set(f, inexact(readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n')));
  return texts;
}
/** `inexactTexts` loaded: the harness module. */
export async function loadInexact<T = Record<string, unknown>>(extra: Map<string, string> = new Map()): Promise<T[]> {
  return (await loadTexts(inexactTexts(extra), ['tools/swg/tests/grappleBody.ts'])) as T[];
}

/**
 * Today's grapple harness with the jump mend taken out: the lift read as nought on the very line after the movement's step
 * writes it (`this.jka.moveLift = 0;`), so nothing downstream of the step ever sees one: the rope's constraint takes no
 * share of it off (`RopeConstraint.apply`'s cut, `beforeMoveOnHull`'s), the move is the velocity's alone, and the next
 * step's landing reads the end speed, as before. The swim and every other writer write nought already. And since part 0c,
 * with that part's exact eases put back too (`inexactTexts`: the harness, the hook and the swim), which move the hook's swing,
 * its tows and the lying crawl's turn off a sixtieth of a second. So this is the harness as it stood before the mend
 * (59f8acc) to the bit, a rope's hand over its pivot included, which `mendDigests.test.ts` holds frame for frame over the
 * climbing's families of runs and `ropeHang.test.ts` on the rope's own scenes. It is what a day one that holds today's
 * 'before' switches to an older commit's own harness compares that harness with: the mend is no switch's, and moves every
 * flight. `extra` adds texts of the caller's own beside it (a module of the caller's that imports the harness, to run on
 * this one).
 */
export function unmendedTexts(extra: Map<string, string> = new Map()): Map<string, string> {
  const f = 'tools/swg/tests/grappleBody.ts';
  const texts = inexactTexts(extra);
  const text = texts.get(f)!;
  const n = text.split(STEP_CALL).length - 1;
  if (n !== 1) throw new Error(`the harness's step call is found ${n} times, not once: nothing to take the mend out after`);
  texts.set(f, text.replace(STEP_CALL, `${STEP_CALL}\n      this.jka.moveLift = 0;`));
  return texts;
}

/**
 * Movement wave 0, part 0e: Stairs II's step-up mend off, which is what its switch's 'before' (`step.rule`, 33d3e67's
 * movement) did before the part took the switch out: `src/player/stepUp.ts`'s `reach`, `sync` and `after` each answering
 * at once, and the lying body's own sync (`BodyShape.syncLying`, which the switch reached too) doing nothing. Each change a
 * file, a text of today's and what it becomes. What a check that needs the step as it stood before the mend runs (a day one
 * held to an older commit, a control that shows a check is not blind, the mutation `playerStepUp.test.ts` shows the faults
 * by). A patch of the tests: retired with the comparisons it serves (the day ones of the slope pair and the climbing's
 * records, whose own 'before' switches wave 0 has not yet taken out), or for each as it is moved to compare with 77d82d8 or
 * later.
 */
export const STEP_UP_OFF: readonly (readonly [string, string, string])[] = [
  ['src/player/stepUp.ts', 'if (!a.ruled || a.supported) return;\n    // The capsule itself', 'return;\n    // The capsule itself'],
  ['src/player/stepUp.ts', 'if (!a.ruled) return;\n    const p = this.put;', 'return;\n    const p = this.put;'],
  ['src/player/stepUp.ts', '    this.stands = false;\n    const a = this.at;\n    if (!a.ruled) {', '    this.stands = false;\n    return false;\n    const a = this.at;\n    if (!a.ruled) {'],
  ['src/player/bodyShape.ts', '    if (this.kind !== LYING) return;\n    const p = this.at;', '    return;\n    const p = this.at;'],
];
/**
 * Today's files with the step-up's mend off (`STEP_UP_OFF`), LF, each change found once or it throws; `extra` adds texts of
 * the caller's own beside them (one of the files the mend is put off in is refused: its text would be put in place of the
 * caller's without a word).
 */
export function stepUpOffTexts(extra: Map<string, string> = new Map()): Map<string, string> {
  const texts = new Map(extra);
  const files = [...new Set(STEP_UP_OFF.map(([f]) => f))];
  const own = files.filter((f) => extra.has(f));
  if (own.length) throw new Error(`stepUpOffTexts: ${own.join(', ')} handed in, which it reads itself from today's file and puts the mend off in`);
  for (const f of files) texts.set(f, readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n'));
  for (const [f, from, to] of STEP_UP_OFF) {
    const text = texts.get(f)!;
    if (text.split(from).length !== 2) throw new Error(`the step-up's mend is not found once in ${f} to be put off: ${from}`);
    texts.set(f, text.replace(from, to));
  }
  return texts;
}
/**
 * Today's grapple harness on `stepUpOffTexts`, loaded: the harness module (or, with `entries`, each entry's), every other
 * file today's but those `extra` hands in. The one loader of the step-up's 'before' the suites share.
 */
export async function loadStepUpOff<T = Record<string, unknown>>(extra: Map<string, string> = new Map(), entries: readonly string[] = ['tools/swg/tests/grappleBody.ts']): Promise<T[]> {
  const texts = stepUpOffTexts(extra);
  for (const e of entries) if (!texts.has(e)) texts.set(e, readFileSync(join(REPO, e), 'utf8').replace(/\r\n/g, '\n'));
  return (await loadTexts(texts, entries)) as T[];
}

/** `unmendedTexts` loaded: the harness module (or, with `entries`, each entry's), today's in every other file. */
export async function loadUnmended<T = Record<string, unknown>>(extra: Map<string, string> = new Map(), entries: readonly string[] = ['tools/swg/tests/grappleBody.ts']): Promise<T[]> {
  return (await loadTexts(unmendedTexts(extra), entries)) as T[];
}

/**
 * `loadOldMany` over texts handed in (a module of today's with a change made in it: a test's mutation): the named files
 * written side by side, their imports among themselves pointed at the copies and every other at today's file.
 */
export async function loadTexts(texts: Map<string, string>, entries: readonly string[]): Promise<Record<string, unknown>[]> {
  const files = [...texts.keys()];
  const dir = mkdtempSync(join(tmpdir(), 'mm2-old-'));
  const three = import.meta.resolve('three');
  const where = (f: string) => join(dir, f.replace(/\//g, '__'));
  try {
    for (const f of files) {
      const from = resolve(REPO, f, '..');
      const text = texts.get(f)!.replace(/from 'three'/g, `from '${three}'`).replace(/from '(\.\.?\/[^']+)'/g, (_m, p: string) => {
        const target = resolve(from, p).replace(/\\/g, '/');
        const own = files.find((x) => resolve(REPO, x).replace(/\\/g, '/') === target || resolve(REPO, x).replace(/\\/g, '/') === `${target}.ts`);
        return `from '${own ? pathToFileURL(where(own)).href : pathToFileURL(resolve(from, /\.[a-z]+$/.test(p) ? p : `${p}.ts`)).href}'`;
      });
      writeFileSync(where(f), dynamicToday(text, from, files, where));
    }
    const out: Record<string, unknown>[] = [];
    for (const e of entries) out.push((await import(pathToFileURL(where(e)).href)) as Record<string, unknown>);
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
