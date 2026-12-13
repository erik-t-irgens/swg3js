// Map-maker II's day-one loader: modules as they stood at a commit (the pass's start, e6c2578) loaded out of git beside
// today's, so a test holds today's code to the old code itself rather than to a copy of today's with a change taken out.
// Each named file is written into a temporary folder from `git show <commit>:<file>` (line endings folded to LF), every
// relative import among the named files pointed at its old copy, every other relative import at today's file, and
// `three` at the very three this test runs on (a copy outside the repository cannot find the package by name). Answers the
// entry's module, or null where git cannot hand the old files over (a checkout with no history). Not a test itself.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PRE_PASS = 'e6c2578';
export const REPO = resolve(fileURLToPath(new URL('../../..', import.meta.url)));

/**
 * The movement pass, wave 0b, the jump's mend (his Q19): in the air the body moves at the frame's average speed, the end speed
 * plus half of what its air took (`JkaMovement.lead`), where every harness before it moved at the end speed. A day-one check
 * that holds today's code to an earlier commit's is about everything else that commit's round changed, so the grapple harness
 * read out of git is handed the mend's own lines, the very expressions today's harness steps (`mendJump`), and the jump is the
 * one difference left out of every such check. `mendJump` false loads the harness as it stood: the mend's own test runs the
 * code before it beside today's that way. An old harness that runs with the old movement (which has no lead) is left as it was.
 */
export const OLD = { mendJump: true };

/**
 * The movement pass, wave 0e: the on-foot switches whose 'before' went (their reads folded to the shipped word), set on a
 * copy of today's tune at the words they shipped with, for an older commit's modules that still read them. Today's code
 * reads none of them. Returns the tune it was handed.
 */
export function goneWords<T>(tune: T): T {
  const t = tune as unknown as Record<string, unknown> & { ik: Record<string, unknown>; stairs: Record<string, unknown>; step: Record<string, unknown> };
  Object.assign(t, { crouchRule: 'classes', proneRule: 'classes', slopeRule: 'limit', slopeCrease: 'floor' });
  t.ik.rule = 'placed';
  t.stairs.rule = 'stairs';
  t.step.rule = 'mended';
  return tune;
}

/** The grapple harness's text at an earlier commit with the jump's mend in its frame (see `OLD`); today's own is left as it is. */
export function mendJump(text: string): string {
  if (text.includes('airLead') || text.includes('mendLead')) return text;
  const plunge = '    // Falling into deep water: the plunge slows quickly.';
  const moveZ = '    let moveZ = this.vel.z * dt;';
  if (text.split(plunge).length !== 2 || text.split(moveZ).length !== 2) throw new Error('mendJump: the old harness has no single place for the mend');
  return text
    .replace(plunge, `    const mendLead = this.swimming ? undefined : this.jka.lead;\n${plunge}`)
    .replace(moveZ, `${moveZ}\n    if (mendLead && !(this.hooks && g.attached)) {\n      if (mendLead.y !== 0) moveY = (this.vel.y + mendLead.y) * dt;\n      if (mendLead.x !== 0 || mendLead.z !== 0) {\n        moveX = (this.vel.x + mendLead.x) * dt;\n        moveZ = (this.vel.z + mendLead.z) * dt;\n      }\n    }`);
}

/**
 * Each named file's text at a commit, LF, or null where git cannot give one. `SWG3JS_NO_OLD=1` answers null whatever git
 * holds: how a test's path for a checkout with no history (its recorded hashes alone) is run on purpose. The grapple harness
 * comes with the jump's mend in it (`OLD`).
 */
export function oldTexts(files: readonly string[], commit = PRE_PASS): Map<string, string> | null {
  if (process.env.SWG3JS_NO_OLD === '1') return null;
  const texts = new Map<string, string>();
  try {
    for (const f of files) texts.set(f, execFileSync('git', ['show', `${commit}:${f}`], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n'));
  } catch {
    return null;
  }
  const harness = texts.get('tools/swg/tests/grappleBody.ts');
  if (harness !== undefined && OLD.mendJump) texts.set('tools/swg/tests/grappleBody.ts', mendJump(harness));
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
