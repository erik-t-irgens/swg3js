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

/**
 * Today's grapple harness with the jump mend taken out: the lift read as nought on the very line after the movement's step
 * writes it (`this.jka.moveLift = 0;`), so nothing downstream of the step ever sees one: the rope's constraint takes no
 * share of it off (`RopeConstraint.apply`'s cut, `beforeMoveOnHull`'s), the move is the velocity's alone, and the next
 * step's landing reads the end speed, as before. The swim and every other writer write nought already. So this is the
 * harness as it stood before the mend (59f8acc) to the bit, a rope's hand over its pivot included, which
 * `mendDigests.test.ts` holds frame for frame over the climbing's families of runs and `ropeHang.test.ts` on the rope's own
 * scenes. It is what a day one that holds today's 'before' switches to an older commit's own harness compares that harness
 * with: the mend is no switch's, and moves every flight. `extra` adds texts of the caller's own beside it (a module of the
 * caller's that imports the harness, to run on this one).
 */
export function unmendedTexts(extra: Map<string, string> = new Map()): Map<string, string> {
  const f = 'tools/swg/tests/grappleBody.ts';
  const text = readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n');
  const n = text.split(STEP_CALL).length - 1;
  if (n !== 1) throw new Error(`the harness's step call is found ${n} times, not once: nothing to take the mend out after`);
  const texts = new Map(extra);
  texts.set(f, text.replace(STEP_CALL, `${STEP_CALL}\n      this.jka.moveLift = 0;`));
  return texts;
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
