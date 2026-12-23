// The cloud suites' bases: every older commit a cloud suite loads its comparison from is in the history of the commit the tree stands
// on, so the suites pass on any machine that has the trunk and nothing else (the Mac's `bench:here` runs `test:par`; `cloudJump.test.ts`
// once read a commit that lived only on an experiment's branch, and now holds numbers recorded from it, `cloudJumpBase.ts`). Read from
// the code (not the comments) of every suite `test:clouds` runs and of every helper of the tests' folder it imports: each quoted word
// of 7 to 40 hex characters with a digit and a letter in it, however it is handed to git (`'<hash>'`, `'<hash>:path'`,
// `` `<hash>:${path}` ``). A word that names no commit is listed below with its reason. Asked of git with `merge-base --is-ancestor`
// and `rev-parse`, which only read.
//
// Run: node tools/swg/tests/cloudBases.test.ts
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { REPO } from './airTrees.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** Quoted hex words a cloud suite or helper holds that name no base it loads, each with the one file it may stand in. */
const NOT_BASES: ReadonlyMap<string, { file: string; why: string }> = new Map([
  ['80fadf32b021', { file: 'cloudThrough.test.ts', why: "a hash of a trace recorded from wave 1's lines" }],
  ['acfe01363776', { file: 'cloudSee.test.ts', why: "a hash of a trace recorded from the cabin wave's composite lines" }],
  ['7de19c00decb', { file: 'cloudSee.test.ts', why: "a hash of a trace recorded from wave 7's composite lines above water (small fixes 2, item 4)" }],
  ['cd798cbc3fd0', { file: 'cloudLitPhase.test.ts', why: "a hash of the see-through wave's phase functions in `cloudLight.ts`, recorded from them" }],
  ['2e15124e5002', { file: 'cloudGhost.test.ts', why: "a hash of a trace recorded from the moon wave's resolve lines" }],
  ['66e44d474c3c', { file: 'cloudFar.test.ts', why: "a hash of a trace recorded from the ghost wave's bake read and lit sample's lines" }],
  ['b3ade7916d95', { file: 'cloudFar.test.ts', why: "a hash of a trace recorded from wave 7's lit sample's lines (wave 7c's base)" }],
  ['da95220', { file: 'cloudJump.test.ts', why: 'the commit the recorded numbers name, checked against the record; never loaded' }],
  ['da95220677bf39d907bd72518179359592684cc4', { file: 'cloudJumpBase.ts', why: 'the commit the recorded numbers were taken from; never loaded' }],
]);

/** A file's code with its comments taken out (a `//` after a colon, a quote or a backslash is kept: a URL, a path, a pattern). */
const codeOf = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
/** Every quoted hex word of 7 to 40 characters in a file's code, a digit and a letter in it, ended by a quote or a colon. */
const hexWordsOf = (text: string): string[] => [...codeOf(text).matchAll(/['"`]([0-9a-f]{7,40})(?=[:'"`])/g)].map((m) => m[1]).filter((w) => /[a-f]/.test(w) && /[0-9]/.test(w));

// The reading itself, held to each way a base is written and to a comment.
{
  const seen = hexWordsOf([
    "const BASE = 'abc1234';",
    "execFileSync('git', ['show', 'abc1235:src/sky/clouds/cloudLight.ts']);",
    'execFileSync(\'git\', [\'show\', `abc1236:${RAIN_SRC}`]);',
    'const B = "abc1237";',
    "// 'abc1238' in a comment",
    "/* `abc1239:src` in a block */",
    "const url = 'https://example.org/abc123a'; // 'abc123b'",
    "const words = 'defaced';",
  ].join('\n'));
  ok(seen.join() === 'abc1234,abc1235,abc1236,abc1237', `the reading finds a base written as a constant, inside a \`git show <hash>:path\` and in a template, and none in a comment or a word of letters alone (${seen.join()})`);
}

const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
const suites = String(pkg.scripts['test:clouds'])
  .split('&&')
  .map((s) => s.trim().split(/\s+/).pop() ?? '')
  .filter((f) => f.endsWith('.ts') || f.endsWith('.mjs'));
ok(suites.length > 30 && suites.some((f) => basename(f) === 'cloudBases.test.ts'), `the cloud suites read from package.json's test:clouds (${suites.length}, this one among them)`);

// Each suite and the helpers of the tests' folder it imports (a helper holds a base for the suites that load through it).
const TESTS = join(REPO, 'tools', 'swg', 'tests');
const files = new Set<string>();
const walk = (file: string): void => {
  if (files.has(file) || basename(file) === 'cloudBases.test.ts') return;
  files.add(file);
  for (const m of readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*['"](\.\/[^'"]+)['"]/g)) {
    const next = resolve(dirname(file), m[1]);
    if (dirname(next) === TESTS && existsSync(next)) walk(next);
  }
};
for (const f of suites) walk(join(REPO, f));
const helpers = [...files].filter((f) => !suites.some((s) => join(REPO, s) === f)).map((f) => basename(f));
ok(helpers.includes('airTrees.ts') && helpers.includes('atBase.ts') && helpers.includes('oldModules.ts'), `the helpers the suites import are read with them (${helpers.sort().join(', ')})`);

const bases = new Map<string, string[]>();
const strays: string[] = [];
for (const f of files) {
  for (const w of hexWordsOf(readFileSync(f, 'utf8'))) {
    const not = NOT_BASES.get(w);
    if (not) {
      if (not.file !== basename(f)) strays.push(`${w} in ${basename(f)}`);
      continue;
    }
    if (!bases.has(w)) bases.set(w, []);
    if (!bases.get(w)!.includes(basename(f))) bases.get(w)!.push(basename(f));
  }
}
ok(strays.length === 0, `a word listed as no base stands only where its reason says${strays.length ? `; elsewhere: ${strays.join(', ')}` : ''}`);
ok(bases.size >= 20, `the suites' bases found, the helpers' and those handed to \`git show\` with them (${bases.size}: ${[...bases.keys()].map((h) => h.slice(0, 7)).join(', ')})`);

const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0' };
const head = spawnSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8', env });
if (head.status !== 0) throw new Error(`git cannot name HEAD here (${String(head.stderr).trim()}): the bases cannot be held to its history`);
const missing: string[] = [];
for (const [hash, where] of bases) {
  try {
    execFileSync('git', ['-C', REPO, 'merge-base', '--is-ancestor', hash, 'HEAD'], { stdio: 'ignore', env });
  } catch {
    missing.push(`${hash.slice(0, 12)} (${where.join(', ')})`);
  }
}
ok(missing.length === 0, `every cloud suite's base is in the history of HEAD (${String(head.stdout).trim().slice(0, 7)})${missing.length ? `; not: ${missing.join('; ')}` : ''}`);

console.log(`\ncloudBases: ${checks} checks passed`);
