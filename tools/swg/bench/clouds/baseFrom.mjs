// `--base-from <run folder>`: the base's stills, strips and passes taken from an earlier run of the same base, so a wave's runs
// shoot only the tree (the owner's ask of 1 December: reuse the pictures already taken of the build before rather than shoot
// them again every run). Only what cannot differ is reused: the earlier run must have stood the same base commit, clock, size,
// captures, exposure rule and bench code, and a view is lent only where its definition is the same, word for word, and every
// one of its shots has a base record the base did not fail. Costs are never lent: a timing is fair only beside the tree's in
// the same run, so with `--time` the base is still booted, to be timed alone.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const J = JSON.stringify;

/**
 * The bench's own code as one hash (every .mjs and .js beside this file): a base shot by other code is not lent. Its views are
 * not in it: each view is compared word for word on its own (`takeBaseViews`) and the clock beside them is the run's, so a
 * wave that adds views keeps every unchanged view's base.
 */
export function benchHashOf(dir) {
  const h = createHash('sha1');
  for (const f of readdirSync(dir).filter((n) => /\.(mjs|js)$/.test(n)).sort()) {
    h.update(f);
    h.update(readFileSync(path.join(dir, f)));
  }
  return h.digest('hex');
}

/**
 * Why an earlier run's `results.run` cannot lend its base to this run, in words, or null when it can. `now` is this run's
 * { sha, clock, size, captures, exposure, bench }.
 */
export function baseFromMismatch(prevRun, now) {
  const pb = prevRun?.builds?.find((b) => b.name === 'base');
  if (!pb) return 'that run stood no base';
  const pairs = [
    ['base commit', pb.sha, now.sha],
    ['clock', prevRun.clock, now.clock],
    ['size', prevRun.size, now.size],
    ['captures', prevRun.captures, now.captures],
    ['exposure rule', prevRun.exposure, now.exposure],
    ['bench code', prevRun.bench, now.bench],
  ];
  for (const [k, a, b] of pairs) if (J(a) !== J(b)) return `that run's ${k} was ${J(a ?? null)}, this run's is ${J(b ?? null)}`;
  return null;
}

/** The names of a view's shots, as the bench stands them (a strip's frames, a still's or a pass's shots, else one 'main'). */
export function shotNamesOf(v) {
  return (v.kind ?? 'still') === 'strip'
    ? Array.from({ length: v.frames ?? 6 }, (_, k) => `frame ${k + 1}`)
    : (v.shots ?? [{ name: 'main' }]).map((s) => s.name);
}

/**
 * The views (of this run's `views`) whose base records the earlier run's results `prev` can lend, written into `results` as
 * this run's own (`results.views[id].shots[name].base`, and the view's base time). Returns the ids lent.
 */
export function takeBaseViews(prev, views, results) {
  const lent = [];
  for (const v of views) {
    const pv = prev.views?.[v.id];
    if (!pv || pv.errors?.base) continue;
    if (prev.run?.viewDefs?.[v.id] !== J(v)) continue;
    const names = shotNamesOf(v);
    if (names.some((n) => !pv.shots?.[n]?.base)) continue;
    const out = results.views[v.id] ??= { title: v.title, kind: v.kind ?? 'still', world: v.world, photo: v.photo ?? null, refs: v.refs ?? v.id, note: v.note ?? null, judges: v.judges ?? null, shots: {} };
    for (const n of names) (out.shots[n] ??= {}).base = pv.shots[n].base;
    const ms = prev.speed?.views?.[v.id]?.base;
    if (typeof ms === 'number') (((results.speed ??= {}).views ??= {})[v.id] ??= {}).base = ms;
    lent.push(v.id);
  }
  return lent;
}
