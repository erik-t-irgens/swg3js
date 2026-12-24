// A world's guest packs (the gallery's houses, a world's copy of the props pack) are let go through one hand,
// `World.releaseGuest`, which takes their materials out of the portal renderer's set and the cascades' map before
// it disposes the pack: both hold what they are given strongly, and a dispose alone left a pack's worth of
// materials in the set walked a dozen times a frame with every world visited.
//
// `world.ts` and `main.ts` do not load under node, and every hand-over here is one only the game makes, so each
// is pinned as text: the forgetting before the dispose, the houses' pack and the props pack both going through
// it, and nothing else disposing either.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
const world = read('src/world/world.ts');
const main = read('src/main.ts');
const catalogue = read('src/world/propCatalogue.ts');

/** The body of a method, from its signature to the first line that closes it at its own indent. */
function body(src: string, signature: string): string {
  const at = src.indexOf(signature);
  assert.ok(at >= 0, `found ${signature}`);
  const end = src.indexOf('\n  }\n', at);
  return src.slice(at, end);
}

{
  const release = body(world, '  releaseGuest(pack: AssetPack | null | undefined): void {');
  const forget = release.indexOf('this.forgetMaterials(pack.loadedMaterials())');
  const dispose = release.indexOf('pack.dispose()');
  ok(forget > 0 && dispose > forget, 'releaseGuest forgets every material the pack loaded, then disposes it');
  ok(/if \(!pack \|\| pack === this\.pack\) return;/.test(release), 'and never touches the world\'s own pack, which unload lets go itself');
}

{
  ok(world.includes('this.housePack?.then((p) => this.releaseGuest(p))'), 'the houses\' pack goes through it at the world\'s unload');
  ok(!/housePack\?\.then\(\(p\) => p\?\.dispose\(\)\)/.test(world), 'and is no longer disposed on its own');
}

{
  const release = body(catalogue, '  release(releaseGuest: (pack: AssetPack) => void): void {');
  ok(release.includes('if (this.assets) releaseGuest(this.assets);'), 'the props catalogue hands its world copy to the hand it is given');
  ok(!release.includes('.dispose()'), 'and disposes nothing itself');
  ok(main.includes('this.world.releaseProps = () => this.props.release((p) => this.world.releaseGuest(p));'), 'and the game hands it the world\'s releaseGuest');
  ok(main.split('this.props.release(').length === 2, 'in one place alone');
}

// One order for every world left, whichever way (a travel, a jump, the select screen, a captured place): `load` and `leave`
// both unload first, and the unload lets go of every pack that stood in the world before the next world's is asked for. The
// props catalogue's, which the game holds, went only once the next world's pack was in, and never on the way to the select
// screen, so its models stood beside the next world's.
{
  const load = body(world, '  load(planet: PlanetDef, packId = packIdOf(planet)): void {');
  ok(load.split('\n')[1].trim() === 'this.unload();', 'a world loaded lets the one before go first of all');
  ok(body(world, '  leave(): void {').includes('this.unload();'), 'and so does the way back to the select screen');
  const unload = body(world, '  private unload(): void {');
  const at = ['this.rowLooks.clear();', 'this.doors.unload();', 'this.pack?.dispose();', 'this.housePack?.then((p) => this.releaseGuest(p))', 'this.releaseGuest(g);', 'this.releaseGuest(this.furniturePack);', 'this.releaseImports();', 'this.releaseProps?.();', 'surfaces.sweep();'].map((s) => unload.indexOf(s));
  ok(at.every((n, i) => n > (i ? at[i - 1] : 0)), "the unload lets go of the rows' looks, the doors, the world's own pack and every guest, the props pack among them, and sweeps what no material joined last");
}

console.log(`\n${checks} checks passed`);
