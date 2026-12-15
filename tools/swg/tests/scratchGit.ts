// A git repository of a suite's own: `fileState.test.ts`, `packFiles.test.ts` and `ngeSpawns.test.ts` each make one in a temporary
// folder with `git init`, `add` and `commit`. git reads the variables that name a repository (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE,
// GIT_COMMON_DIR, GIT_OBJECT_DIRECTORY and the rest of git's own list) before it looks where it is run, so a suite started with any of
// them in its environment (a runner handing GIT_DIR to every suite, 14 December) turned its `init` and `commit` into commits and a
// branch in the real repository. Their own git calls are handed an environment without them (`ownGitEnv`), and each takes them out of
// its own environment first (`dropRepoVars`), so the game's own git glue it asks about its scratch repository, and any node it starts,
// read that repository and no other. Not a test of its own.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * The variables that tell git which repository to act on, wherever it is run: git's own list (`git rev-parse --local-env-vars`, the
 * list git clears for a submodule's commands), held to git's answer by `checkOwnGit`.
 */
export const GIT_REPO_VARS = [
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_OBJECT_DIRECTORY', 'GIT_DIR',
  'GIT_WORK_TREE', 'GIT_IMPLICIT_WORK_TREE', 'GIT_GRAFT_FILE', 'GIT_INDEX_FILE', 'GIT_NO_REPLACE_OBJECTS', 'GIT_REPLACE_REF_BASE',
  'GIT_PREFIX', 'GIT_SHALLOW_FILE', 'GIT_COMMON_DIR',
] as const;

/** A copy of `env` without them: the environment a suite's own git call is handed. */
export function ownGitEnv(env: Record<string, string | undefined> = process.env): Record<string, string | undefined> {
  const e = { ...env };
  for (const k of GIT_REPO_VARS) delete e[k];
  return e;
}

/** Them taken out of `env` itself (this process's own, by default): whatever it runs after inherits none of them. */
export function dropRepoVars(env: Record<string, string | undefined> = process.env): void {
  for (const k of GIT_REPO_VARS) delete env[k];
}

/**
 * The one check the three suites make of themselves (`suiteUrl` the suite's own `import.meta.url`): `ownGitEnv` hands git none of the
 * list, this process holds none of it (after `dropRepoVars`), the list is git's own where git answers, and every git call the suite
 * makes itself carries `env: ownGitEnv()`.
 */
export function checkOwnGit(ok: (cond: boolean, what: string) => void, suiteUrl: string): void {
  const planted = Object.fromEntries([...GIT_REPO_VARS.map((k) => [k, 'x']), ['PATH', 'p']]) as Record<string, string>;
  const handed = ownGitEnv(planted);
  const own = readFileSync(fileURLToPath(suiteUrl), 'utf8');
  const calls = (own.match(/spawnSync\('git'/g) ?? []).length;
  const carried = (own.match(/, env: ownGitEnv\(\) \}\)/g) ?? []).length;
  ok(GIT_REPO_VARS.every((k) => !(k in handed) && !(k in process.env)) && handed.PATH === 'p' && calls > 0 && calls === carried, `git is handed none of the ${GIT_REPO_VARS.length} variables that name a repository: not in this suite's own ${calls} git calls, nor in its own environment`);
  const asked = spawnSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8', env: ownGitEnv() });
  if (asked.status !== 0) console.log("note git did not answer its list of a repository's variables here: the list is not held to git's own");
  else {
    const gits = String(asked.stdout).split(/\r?\n/).filter(Boolean).sort().join();
    ok(gits === [...GIT_REPO_VARS].sort().join(), `and the list is git's own (\`git rev-parse --local-env-vars\`: ${gits.split(',').length} names)`);
  }
}
