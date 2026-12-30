// Textures made again in play with no draw left binding an old one (`src/core/gpu/swapTexture.ts`), run over three's own binding
// classes with the card alone a stand-in:
//
//   1. another texture in the old one's place, as the haze volume at another size (`airTables.ts`' `swapVolumes`): every group that
//      held the old one, a sampled read's or a compute's store, draws with the new one, though three never refreshes it
//   2. the same after a page resize has emptied a group's other binding: nothing throws, that group is left for three to make
//   3. several textures made again where they stand, as the sun's three shadow maps (its own half is `gpuShadowResize.test.ts`)
//   4. the haze's swap held as text (its card half is only a browser's), and every method of three's the swap stands on held to
//      its text in the installed three by a recorded hash, so an upgrade that moves one fails here, naming it
//
// Run: node tools/swg/tests/swapTexture.test.ts   (print the hashes as they stand: add --print)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Storage3DTexture from 'three/src/renderers/common/Storage3DTexture.js';
import { NodeSampledTexture3D } from 'three/src/renderers/common/nodes/NodeSampledTexture.js';
import NodeSampler from 'three/src/renderers/common/nodes/NodeSampler.js';
import BindGroup from 'three/src/renderers/common/BindGroup.js';
import Bindings from 'three/src/renderers/common/Bindings.js';
import Textures from 'three/src/renderers/common/Textures.js';
import WebGPUBindingUtils from 'three/src/renderers/webgpu/utils/WebGPUBindingUtils.js';
import { HELD_SWEEP_EVERY, HeldNodes, rebindTextures } from '../../../src/core/gpu/swapTexture.ts';
import { withFault } from './atBase.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Rebind = typeof rebindTextures;
const SWAP = 'src/core/gpu/swapTexture.ts';

// The held nodes' sweep needs the collector: this file runs itself with `--expose-gc` and `--held` (below), prints one line and
// stops there.
if (process.argv.includes('--held')) {
  const gc = (globalThis as Any).gc as (() => void) | undefined;
  if (typeof gc !== 'function') throw new Error('--held runs with node --expose-gc');
  const collect = async (): Promise<void> => {
    for (let k = 0; k < 4; k++) {
      await new Promise((r) => setTimeout(r, 0));
      gc();
    }
  };
  const held = new HeldNodes();
  const alive: Any[] = [];
  // Nodes `from` to `to` taken, every `every`th kept alive (by its program, here `alive`; 0, none), the rest let go. A function
  // of its own, so no node is left reachable from this module's suspended frame.
  const take = (from: number, to: number, every: number): void => {
    for (let i = from; i < to; i++) {
      const n = { value: 'old', i };
      held.keep(n);
      if (every > 0 && i % every === 0) alive.push(n);
    }
  };
  const watch = (): WeakRef<object> => {
    const n = { value: 'old', i: -1 };
    held.keep(n);
    return new WeakRef(n);
  };
  // A thousand nodes taken in one build (sweeps at the 256th, 512th and 768th find every one alive), a tenth kept alive, the
  // rest let go; one of those watched by a ref of the test's own.
  take(0, 999, 10);
  const watched = watch();
  const taken = held.size;
  await collect();
  const gone = watched.deref() === undefined;
  const beforeSweep = held.size;
  // Up to the next sweep, the 1024th node taken: the refs of the 900 nodes gone are dropped there.
  take(1000, 1024, 1);
  const afterSweep = held.size;
  // A session's builds: forty more of five hundred nodes each, every one let go, the collector between them.
  let most = 0;
  for (let round = 0; round < 40; round++) {
    take(0, 500, 0);
    most = Math.max(most, held.size);
    await collect();
  }
  const handed = held.setAll('new');
  const after = held.size;
  console.log(`HELD ${JSON.stringify({ taken, gone, beforeSweep, afterSweep, most, handed, after, alive: alive.length, allNew: alive.every((n) => n.value === 'new') })}`);
  process.exit(0);
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
};

// ---------------------------------------------------------------- the swap, over three's own bindings
{
  const old = new Storage3DTexture(32, 32, 32);
  const vol = new Storage3DTexture(64, 36, 32);
  const other = new Storage3DTexture(8, 8, 8);
  // A node over the volume as `hazeAt` and the compute make one: three's binding reads its `value`.
  const fogNode = { value: old };
  const storeNode = { value: old };
  const otherNode = { value: other };
  const fogTex = new NodeSampledTexture3D('fogVolume', fogNode as Any, null as Any);
  const fogSmp = new NodeSampler('fogVolume_sampler', fogNode as Any, null as Any);
  const store = new NodeSampledTexture3D('store', storeNode as Any, null as Any, 'writeOnly');
  (store as Any).store = true;
  const otherTex = new NodeSampledTexture3D('other', otherNode as Any, null as Any);
  const sea = new BindGroup('object', [fogTex, fogSmp, otherTex], 1);
  const compute = new BindGroup('compute', [store], 0);
  const elsewhere = new BindGroup('object', [otherTex], 1);
  // Three's records as its `Textures` keeps them: a texture's data, made at its first update, listing the bind groups that hold it.
  const data = new Map<Any, Any>();
  const made: Any[] = [];
  const textures = {
    has: (t: Any) => data.has(t),
    get: (t: Any) => {
      let d = data.get(t);
      if (!d) data.set(t, (d = {}));
      return d;
    },
    updateTexture: (t: Any) => {
      const d = textures.get(t);
      if (d.initialized !== true) {
        d.initialized = true;
        d.generation = t.version;
        d.bindGroups = new Set();
        made.push(t);
      }
      return d.generation;
    },
    updateSampler: (b: Any) => `${b.texture.minFilter}-${b.texture.magFilter}-${b.texture.wrapR}`,
  };
  const remade: Any[] = [];
  const renderer = { _textures: textures, backend: { updateBindings: (g: Any, _b: Any, key: string, version: number) => remade.push({ g, key, version }) } };
  // The bindings as three left them at the last full refresh over the old volume.
  for (const b of [fogTex, store, otherTex]) {
    b.update();
    b.generation = textures.updateTexture(b.texture);
  }
  fogSmp.update();
  textures.get(old).bindGroups.add(sea);
  textures.get(old).bindGroups.add(compute);
  // A group three lists under the old volume though nothing of it holds it now (it is skipped).
  textures.get(old).bindGroups.add(elsewhere);
  textures.get(other).bindGroups.add(sea);
  // `swapVolumes`' order: the nodes handed the new volume first.
  fogNode.value = vol;
  storeNode.value = vol;
  const said = rebindTextures(renderer, [old], () => [vol]);
  ok(said !== null && said.groups === 2 && said.bindings === 3, `the two groups holding the old volume made again, three bindings moved (${JSON.stringify(said)})`);
  ok(fogTex.texture === vol && fogSmp.texture === vol && store.texture === vol, 'every binding that held the old volume holds the new one');
  ok(otherTex.texture === other, 'a binding of another texture is left as it was');
  ok(made.includes(vol) && fogTex.generation === textures.get(vol).generation && store.generation === textures.get(vol).generation, "the new volume made on the card, and each texture binding takes its generation (as three's update would set it)");
  ok(fogSmp.samplerKey === textures.updateSampler(fogSmp), "the sampler binding's key worked by three's backend for the new volume");
  ok(fogTex.version === vol.version && fogSmp.version === vol.version && store.version === vol.version, "each moved binding's version is the new volume's");
  ok(textures.get(vol).bindGroups.has(sea) && textures.get(vol).bindGroups.has(compute) && !textures.get(vol).bindGroups.has(elsewhere), "the remade groups listed under the new volume (so its own dispose finds them), the skipped one not");
  ok(remade.length === 2 && remade.every((r) => r.key === '' && r.version === 0) && remade.some((r) => r.g === sea) && remade.some((r) => r.g === compute), "each group's GPU group made again by the backend's own maker, uncached (no group made over the old volume reused)");
  // Three's own update rule after the swap: a refreshed holder's binding asks nothing more, one made but never updated rebinds itself.
  ok(fogTex.update() === false && store.update() === false && fogSmp.update() === false, "three's own update on a moved binding answers nothing to do (a render object three refreshes keeps the group made here)");
  const unseenNode = { value: old };
  const unseen = new NodeSampledTexture3D('unseen', unseenNode as Any, null as Any);
  unseen.update();
  unseenNode.value = vol;
  ok(unseen.update() === true && unseen.texture === vol, "a binding of a group three never listed (made, never updated) finds its node's new volume at its first update: three's own rule");
  ok(data.has(old), 'the old volume is not let go here: the caller disposes it after');
  // Where three's records are out of reach no group is touched, though the new texture is still made; and one three never made moves nothing.
  let called = 0;
  const make = (): Any[] => (called++, [vol]);
  const groupsBefore = remade.length;
  ok(rebindTextures({ backend: renderer.backend }, [old], make) === null && rebindTextures({ _textures: textures }, [old], make) === null && rebindTextures(null, [old], make) === null, 'a renderer without the records or the maker answers null');
  ok(called === 3 && remade.length === groupsBefore, 'and the new texture is made all the same, once a call, with no group touched');
  const never = new Storage3DTexture(4, 4, 4);
  const none = rebindTextures(renderer, [never], () => [vol]);
  ok(none !== null && none.groups === 0 && none.bindings === 0, 'a texture three holds no record of moves nothing');
}

// ---------------------------------------------------------------- after a resize: a group with a binding emptied
// Over three's own bind group maker and its own update of a group, the card alone a stand-in: a resize empties the bindings of the
// page-sized pictures it lets go of, and a graph built ahead and not drawn since (the haze's half-size pass) stands so when a
// haze dial makes the volume again. Three's maker throws on it part way through the one description it fills for every group.
{
  const page = (w: number): Any => new Storage3DTexture(w, 32, 1);
  /** The world as a haze dial finds it after a resize, the swap run by `rebind`: what each group is made of after, and what three made next. */
  const swapAfterResize = (rebind: Rebind, times = 1): { threw: boolean; said: Any; sea: Any[]; half: Any[]; halfTex: Any; vol: Any; later: Any[]; mended: Any[]; newPage: Any } => {
    const old = new Storage3DTexture(32, 32, 32);
    let vol: Any = old;
    const oldPage = page(1920);
    const newPage = page(2560);
    const still = page(64);
    const card = new WeakMap<object, Any>();
    const cardOf = (o: object): Any => card.get(o) ?? card.set(o, {}).get(o);
    const device = { createBindGroup: (d: Any) => ({ entries: d.entries.map((e: Any) => e.resource) }) };
    const make = new WebGPUBindingUtils({ device, get: cardOf } as Any);
    const backend = {
      get: cardOf,
      updateBindings: (g: Any) => {
        cardOf(g).group = make.createBindGroup(g, {} as Any);
      },
    };
    const data = new Map<Any, Any>();
    const textures = {
      has: (t: Any) => data.has(t),
      get: (t: Any) => data.get(t) ?? data.set(t, {}).get(t),
      updateTexture: (t: Any) => {
        const d = textures.get(t);
        if (d.initialized !== true) {
          Object.assign(d, { initialized: true, generation: t.version, bindGroups: new Set() });
          cardOf(t).texture = { width: t.image.width, height: t.image.height, depthOrArrayLayers: t.image.depth, mipLevelCount: 1, createView: () => t };
        }
        return d.generation;
      },
      updateSampler: (b: Any) => {
        cardOf(b).sampler = `sampler of ${b.texture.image.width}`;
        return 'the one key';
      },
    };
    const three = new Bindings(backend as Any, { updateGroup: () => true } as Any, textures as Any, null as Any, {} as Any, null as Any) as Any;
    const bind = (name: string, node: Any): Any[] => [new NodeSampledTexture3D(name, node, null as Any), new NodeSampler(`${name}_sampler`, node, null as Any)];
    const seaVol = { value: old };
    const halfVol = { value: old };
    const halfPage = { value: oldPage };
    const laterPage = { value: still };
    const sea = new BindGroup('object', bind('fogVolume', seaVol), 1);
    const half = new BindGroup('object', [...bind('fogVolume', halfVol), ...bind('depth', halfPage)], 1);
    const later = new BindGroup('object', bind('picture', laterPage), 1);
    // Each built and updated once, as the warm-up and the draws leave them.
    for (const g of [sea, half, later]) three._update(g, [g]);
    // The resize: three's own rule for the bindings of a texture let go (`Textures._destroyTexture`).
    for (const b of half.bindings as Any[]) if (b.texture === oldPage) (b.reset(), b.release());
    // The haze's size, in `swapVolumes`' order, moved `times` times before anything is drawn.
    let threw = false;
    let said: Any = null;
    for (let k = 1; k <= times; k++) {
      const was = vol;
      vol = new Storage3DTexture(32 + 32 * k, 36, 32);
      seaVol.value = vol;
      halfVol.value = vol;
      try {
        said = rebind({ _textures: textures, backend }, [was], () => [vol]);
      } catch {
        threw = true;
      }
    }
    // The sea's draw, which three refreshes only in part, binds its group as it stands now; the next group made anywhere.
    const seaNow = cardOf(sea).group.entries;
    three.backend.updateBindings(later);
    const laterNow = cardOf(later).group.entries;
    // The graph's next draw: a new page-sized picture stands, and three updates the group in full.
    halfPage.value = newPage;
    const halfTex = (half.bindings as Any[])[0].texture;
    const halfWas = cardOf(half).group.entries;
    try {
      three._update(half, [half]);
    } catch {
      threw = true;
    }
    return { threw, said, sea: seaNow, half: halfWas, halfTex, vol, later: laterNow, mended: cardOf(half).group.entries, newPage };
  };
  const r = swapAfterResize(rebindTextures);
  ok(!r.threw && r.said !== null && r.said.groups === 1 && r.said.left === 1 && r.said.bindings === 4, `after a resize the swap does not throw: the whole group made again, the one with an emptied binding left (${JSON.stringify(r.said)})`);
  ok(r.sea.length === 2 && r.sea[0] === r.vol, 'the group three refreshes only in part binds the new volume at its very next draw');
  ok(r.halfTex === r.vol, 'the group left has the new volume in its binding, so the old one can be let go');
  ok(r.mended.length === 4 && r.mended[0] === r.vol && r.mended[2] === r.newPage, "and three makes it whole at its next draw, over the new volume and the page's new picture");
  ok(r.later.length === 2, 'and a group made after the swap is made of its own bindings alone');
  // The group left is listed under the new volume like the rest, so the dial's next move finds it still.
  const twice = swapAfterResize(rebindTextures, 2);
  ok(!twice.threw && twice.said.left === 1 && twice.halfTex === twice.vol && twice.mended[0] === twice.vol, 'a dial moved twice before the group is drawn hands it the last volume, never the one between');
  const { rebindTextures: unlisted } = await withFault<{ rebindTextures: Rebind }>(SWAP, 'textures.get(made[k]).bindGroups.add(group);', 'if (!group.bindings.some((o: Any) => o.isSampler === true && o.texture === null)) textures.get(made[k]).bindGroups.add(group);');
  const missed = swapAfterResize(unlisted, 2);
  ok(missed.said.left === 0 && missed.halfTex !== missed.vol, "the check catches the group left out of the new volume's list: the second move passes it by");
  const { rebindTextures: bad } = await withFault<{ rebindTextures: Rebind }>(SWAP, 'b.isSampler === true && b.texture === null)) {', 'b.isSampler === true && b.texture === null) && false) {');
  const f = swapAfterResize(bad);
  ok(f.threw && f.later.length > 2, `the check catches the group made again with its binding empty: three throws, and the next group is made of ${f.later.length} entries where it has two`);
}

// ---------------------------------------------------------------- made again where they stand, several at once
// The sun's three shadow maps at another size: the same textures, each let go and made again. Three's own records, bindings and
// bind group maker, the card alone a stand-in, so what three empties and forgets is three's own doing.
{
  const remakeInPlace = (rebind: Rebind): Any => {
    const card = new WeakMap<object, Any>();
    const cardOf = (o: object): Any => card.get(o) ?? card.set(o, {}).get(o);
    const dead = new Set<Any>();
    const madeOf = new Map<Any, number>();
    const maker = new WebGPUBindingUtils({ device: { createBindGroup: (d: Any) => ({ entries: d.entries.map((e: Any) => e.resource) }) }, get: cardOf } as Any);
    const backend: Any = {
      get: cardOf,
      createTexture: (t: Any) => {
        const picture = { of: t, width: t.image.width };
        cardOf(t).texture = { width: t.image.width, height: t.image.height, depthOrArrayLayers: t.image.depth, mipLevelCount: 1, createView: () => picture, picture };
      },
      destroyTexture: (t: Any) => (dead.add(cardOf(t).texture.picture), card.delete(t)),
      updateSampler: (b: Any) => ((cardOf(b).sampler = 'a sampler'), 'the one key'),
      destroySampler: (b: Any) => card.delete(b),
      updateBindings: (g: Any) => {
        madeOf.set(g, (madeOf.get(g) ?? 0) + 1);
        cardOf(g).group = maker.createBindGroup(g, {} as Any);
      },
    };
    const textures: Any = new Textures({} as Any, backend, { createTexture() {}, destroyTexture() {}, updateTexture() {}, memory: {} } as Any);
    const three: Any = new Bindings(backend, { updateGroup: () => true } as Any, textures, null as Any, {} as Any, null as Any);
    const maps: Any[] = [0, 1, 2].map(() => new Storage3DTexture(2048, 2048, 1));
    const page: Any = new Storage3DTexture(1920, 1080, 1);
    const nextPage = new Storage3DTexture(2560, 1440, 1);
    const pageNode = { value: page };
    const bind = (name: string, node: Any): Any[] => [new NodeSampledTexture3D(name, node, null as Any), new NodeSampler(`${name}_sampler`, node, null as Any)];
    const lit = new BindGroup('object', maps.flatMap((m, i) => bind(`map${i}`, { value: m })), 1);
    const one = new BindGroup('object', bind('map1', { value: maps[1] }), 1);
    const half = new BindGroup('object', [...bind('map2', { value: maps[2] }), ...bind('depth', pageNode)], 1);
    const groups = [lit, one, half];
    for (const g of groups) three._update(g, [g]);
    page.dispose();
    madeOf.clear();
    let makes = 0;
    const move = (w: number): Any =>
      rebind({ _textures: textures, backend }, maps, () => {
        makes++;
        for (const m of maps) {
          m.image.width = m.image.height = w;
          m.dispose();
        }
        return maps;
      });
    const holdsDead = (g: Any): boolean => cardOf(g).group.entries.some((e: Any) => dead.has(e));
    const said = move(4096);
    const once = { makes, lit: madeOf.get(lit) ?? 0, one: madeOf.get(one) ?? 0, half: madeOf.get(half) ?? 0, litDead: holdsDead(lit), oneDead: holdsDead(one), widths: cardOf(lit).group.entries.filter((e: Any) => e.of).map((e: Any) => e.width) };
    const listed = maps.map((m) => (textures.has(m) ? textures.get(m).bindGroups?.size : 0));
    const again = move(2048);
    const back = { litDead: holdsDead(lit), oneDead: holdsDead(one), halfTex: (half.bindings as Any[])[0].texture };
    // Three's next full update of a group made here finds nothing to do; the one left it makes whole.
    madeOf.clear();
    three._update(lit, [lit]);
    const asked = madeOf.get(lit) ?? 0;
    pageNode.value = nextPage;
    three._update(half, [half]);
    return { said, again, once, listed, back, asked, halfDead: holdsDead(half), halfWidths: cardOf(half).group.entries.filter((e: Any) => e.of).map((e: Any) => e.width), maps };
  };
  const r = remakeInPlace(rebindTextures);
  ok(r.said?.groups === 2 && r.said.left === 1 && r.said.bindings === 10 && r.once.makes === 1, `three textures made again where they stand, in one go: every group that held one found, though three had emptied their bindings (${JSON.stringify(r.said)})`);
  ok(!r.once.litDead && !r.once.oneDead && r.once.widths.join() === '4096,4096,4096', 'no group binds a picture let go, and the one over all three binds the three new ones');
  ok(r.once.lit === 1 && r.once.one === 1 && r.once.half === 0, 'each group is made again once, however many of the textures it holds; the one a page resize emptied is left for three');
  ok(r.listed.join() === '1,2,2' && r.again?.groups === 2 && r.again.left === 1 && !r.back.litDead && !r.back.oneDead && r.back.halfTex === r.maps[2], 'and each is listed under the new textures, so a second move, back again, finds them all with nothing drawn between');
  ok(r.asked === 0, "three's own next full update of a group made here has nothing to make");
  ok(!r.halfDead && r.halfWidths.join() === '2048,2560', "and makes the group left whole over the new map and the page's new picture");
  // The maps made again first, with nothing noted of who held them.
  const { rebindTextures: late } = await withFault<{ rebindTextures: Rebind }>(SWAP, '  if (reached) {\n', '  if (reached) {\n    make();\n');
  const l = remakeInPlace(late);
  ok(l.said.groups === 0 && l.once.litDead && l.once.oneDead, 'the check catches the holders looked for after the old textures are gone: none is found, and both groups go on binding pictures let go');
}

// ---------------------------------------------------------------- the haze's swap, as text (its GPU path is a browser's)
{
  const src = readFileSync(join(ROOT, 'src', 'sky', 'air', 'airTables.ts'), 'utf8').replace(/\r\n?/g, '\n');
  const from = src.indexOf('  private sizeHaze(tier: HazeTier, near: number, thin: number, long: number, suns: number): void {');
  const apply = src.slice(from, src.indexOf('\n  }\n', from));
  ok(from > 0 && apply.includes('this.swapVolumes(thin, long, suns);') && !apply.includes('setSize'), "another quality, and the light shafts' switch, make the volumes again through `swapVolumes`, never three's `setSize`");
  const swap = src.slice(src.indexOf('  private swapVolumes('), src.indexOf('  async warm('));
  const at = (s: string): number => swap.indexOf(s);
  ok(at('const { volume: vol, cells, flat, shade } = newHaze(w, h, d, this.uHaze.x, this.uHaze.y, this.uHaze.z, this.uNear.x, this.uPages.x);') > 0 && at('const old = [this.volume, this.cells, this.flat, this.shade, this.thin.picture, this.thin.sent, this.long.picture];') > 0 &&at('this.volumeNodes.setAll(vol);') > at('newHaze(') && at('this.cellNodes.setAll(cells);') > at('newHaze(') && at('this.flatNodes.setAll(flat);') > at('newHaze(') && at('this.shadeNodes.setAll(shade);') > at('newHaze(') && at('const now = [vol, cells, flat, shade, ...this.thin.lay(thin, w, h, this.uNear.x), this.long.lay(long, this.uNear.y, suns)];') > at('this.shadeNodes.setAll(shade);') && at('rebindTextures(this.renderer, old, () => now)') > at('const now = [') &&at('bundles.relight()') > at('rebindTextures(') && at('v.dispose()') > at('bundles.relight()'), "the swap: the haze volume, its cells, the flat picture of its shade, the shafts' picture of the maps' and the rays' three made new, every kept node handed its own, the groups made again, the bundles recorded again, and only then the old ones let go");
  ok(src.includes('private readonly volumeNodes = new HeldNodes();') && /keepVolumeNode<N>\(node: N\): N \{\n {4}return this\.volumeNodes\.keep\(node\);\n {2}\}/.test(src) && src.includes('private readonly cellNodes = new HeldNodes();') && /keepCellNode<N>\(node: N\): N \{\n {4}return this\.cellNodes\.keep\(node\);\n {2}\}/.test(src) && !/new WeakRef\(/.test(src), "both volumes' nodes are held by `HeldNodes` (its refs of nodes gone swept as nodes are added), never by a set of its own");
  ok(/if \(rebound !== null\) for \(const v of old\) v\.dispose\(\);/.test(swap), "the old volumes are kept where three's records were out of reach");
  // Every node made over a volume that is ever made again is kept: the haze's reader, the sums' store and the probe's inside
  // `keepVolumeNode(`, the cells' store and the sums' reads of them inside `keepCellNode(`, the shafts' shade inside `keepShadeNode(`. The
  // two grids of the shade round about have one size for good, and are the only volumes a node stands over bare.
  // The question at the sun's maps is asked in a file of its own (`mapShade.ts`), whose shade's node is kept by whoever holds the picture.
  const asks = readFileSync(join(ROOT, 'src', 'sky', 'air', 'mapShade.ts'), 'utf8').replace(/\r\n?/g, '\n');
  const both = src + asks;
  const reads = [...both.matchAll(/(\w+)\((?:storageTexture3D|texture3D|texture3DLoad)\(([\w.]+),/g)].map((m) => `${m[1]} ${m[2]}`).filter((s) => s.startsWith('keep')).sort();
  const all = [...both.matchAll(/\b(?:storageTexture3D|texture3D|texture3DLoad)\(([\w.]+),/g)].map((m) => m[1]);
  const bare = all.filter((s) => s === 'into' || s === 'pictures.looks' || s === 'pictures.round');
  ok(all.length === 14 && bare.length === 3 && reads.length === all.length - bare.length && reads.join() === 'keepCellNode U.cells,keepCellNode U.cells,keepCellNode U.cells,keepCellNode t.cellsNow,keepCellNode t.cellsNow,keepShade pictures.shade,keepShadeNode shaftPictures.shade,keepVolumeNode U.volume,keepVolumeNode t.volumeNow,keepVolumeNode t.volumeNow,keepVolumeNode this.volume', `every node over a volume is kept with that volume's own (${reads.join(', ')})`);
  ok(src.includes('keepShade: (n) => t.keepShadeNode(n)') && !/this\.(?:looks|round) = /.test(src) && (asks.match(/keepRound\(pictures\.(?:looks|round), /g) ?? []).length === 2, 'but the two pictures of the shade round about, which nothing makes again');
  // The thin rays' two pictures and the long ones' are made again with the volumes, their nodes kept by the fans themselves.
  for (const [file, want] of [['thinFan.ts', 'sentNodes sent,sentNodes sent,nodes picture,nodes picture'], ['longFan.ts', 'nodes picture,nodes picture']] as const) {
    const fan = readFileSync(join(ROOT, 'src', 'sky', 'air', file), 'utf8');
    const over = [...fan.matchAll(/fan\.(\w+)\.keep\((?:storageTexture3D|storageTexture|texture3D|texture)\(fan\.(\w+),/g)].map((m) => `${m[1]} ${m[2]}`);
    const bareFan = [...fan.matchAll(/\b(?:storageTexture3D|storageTexture|texture3D|texture)\(/g)].length;
    ok(over.join() === want && bareFan === over.length && over.every((o) => fan.includes(`this.${o.split(' ')[0]}.setAll(this.${o.split(' ')[1]});`)), `every node over a picture of ${file}'s is kept with that picture's own (${over.join(', ')})`);
  }
  // The rays of a space zone's thin dust stand over pictures of their own, made again as a zone is come to and left; its two grids are made once.
  const dust = readFileSync(join(ROOT, 'src', 'sky', 'air', 'spaceRays.ts'), 'utf8').replace(/\r\n?/g, '\n');
  const overDust = (code: string): { kept: string[]; all: number } => ({
    kept: [...code.matchAll(/this\.(\w+)\.keep\((?:storageTexture3D|texture3D|texture3DLoad)\(this\.(\w+),/g)].map((m) => `${m[1]} ${m[2]}`),
    all: [...code.matchAll(/\b(?:storageTexture3D|storageTexture|texture3D|texture3DLoad|texture)\(/g)].length,
  });
  const mine = overDust(dust);
  const relaid = dust.slice(dust.indexOf('  private lay(slices: number): void {'));
  const when = (s: string): number => relaid.indexOf(s);
  ok(mine.kept.join() === 'shadeNodes shade,volumeNodes volume,volumeNodes volume' && mine.all === 3 && dust.includes('keepShade: (n) => this.shadeNodes.keep(n)') && dust.includes('this.maps.keep(i, textureLoad(this.maps.pictures[i]))') && (dust.match(/\btextureLoad\(/g) ?? []).length === 1 && !/this\.(?:looks|round) = /.test(dust), `every node over a picture of the rays in space is kept with that picture's own (${mine.kept.join(', ')})`);
  ok(when('this.volumeNodes.setAll(this.volume);') > 0 && when('this.shadeNodes.setAll(this.shade);') > 0 && when('rebindTextures(this.renderer, old, () => now)') > when('const now = [this.volume, this.shade, ...this.thin.lay(') && when('const now = [') > when('this.shadeNodes.setAll(') && when('if (rebound !== null) for (const t of old) t.dispose();') > when('rebindTextures('), 'and laid anew each is handed the new one, then the groups are made again, and only then the old ones let go');
  const loose = dust.replace('this.shadeNodes.keep(texture3DLoad(this.shade, ivec3(int(ix), int(iy), i)))', 'texture3DLoad(this.shade, ivec3(int(ix), int(iy), i))');
  ok(loose !== dust && overDust(loose).kept.length === 2 && overDust(loose).all === 3, 'the check catches one that nobody keeps');
  // And it is the node made over the picture that is kept, never what a call on it answers: `depth` and `level` each answer another node that only
  // points at the first, the keeper holds what it is handed weakly, and a node let go hands no new picture on.
  const chained = (code: string): string[] => {
    const out: string[] = [];
    for (const m of code.matchAll(/\bkeep\w*\((?=(?:storageTexture3D|storageTexture|texture3D|texture)\()/g)) {
      let i = code.indexOf('(', m.index + m[0].length);
      let open = 0;
      do {
        open += code[i] === '(' ? 1 : code[i] === ')' ? -1 : 0;
        i++;
      } while (open > 0);
      if (code[i] !== ')') out.push(code.slice(m.index, i + 12));
    }
    return out;
  };
  const kept = ['thinFan.ts', 'longFan.ts', 'airTables.ts', 'mapShade.ts', 'spaceRays.ts'].map((f) => readFileSync(join(ROOT, 'src', 'sky', 'air', f), 'utf8'));
  ok(kept.every((code) => chained(code).length === 0) && chained(kept[0].replace('texture(fan.sent, q)).depth(k)', 'texture(fan.sent, q).depth(k))')).length === 1, `what is kept is the node over the picture itself (${kept.flatMap(chained).join(' | ') || 'none of them another'}), and the check catches one kept past its page`);
  // The sun's maps are the world's to make and let go: the shafts read them through nodes of their own, handed over as a map changes.
  ok(src.includes('t.sunMaps.keep(i, textureLoad(shaftPictures.maps[i]))') && (both.match(/\btextureLoad\(/g) ?? []).length === 1 && asks.includes('this.nodes[i].setAll(map);'), "and the sun's three maps' nodes follow the maps that stand");
  ok(src.includes('texture3D(t.volumeNow,') && !src.includes('texture3D(U.volume'), 'a reader built after a swap is made over the volume standing then');
  // The flat picture of the shade likewise: the sum's store of it and the sky's readers, and no other.
  const flat = [...src.matchAll(/(\w+)\((?:storageTexture|texture)\(((?:U\.flat|t\.flatNow|this\.flat)\b)/g)].map((m) => `${m[1]} ${m[2]}`).sort();
  ok(flat.join() === 'keepFlatNode U.flat,keepFlatNode t.flatNow' && (src.match(/\bstorageTexture\(/g) ?? []).length === 1 && src.includes('private readonly flatNodes = new HeldNodes();'), `and every node over the flat picture of the shade with its own (${flat.join(', ')}), so a swap leaves none on a picture let go`);
  const sw = readFileSync(join(ROOT, 'src', 'core', 'gpuSwitch.ts'), 'utf8');
  const bu = readFileSync(join(ROOT, 'src', 'core', 'gpu', 'bundles.ts'), 'utf8');
  ok(/relight\(\): void;/.test(sw) && /\n {2}relight\(\): void \{/.test(bu), "the bundles' `relight` is the runtime's to call, and the tiers' bundles answer it");
}

// ---------------------------------------------------------------- the held nodes: none kept alive, the gone ones swept
// (The review's nit of 19 Dec: the refs of nodes gone were dropped only at a swap, so with the dials at their start the set
// grew by one ref for every program built with the scene's fog over a session.)
{
  const line = execFileSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--held'], { encoding: 'utf8' }).split(/\r?\n/).find((l) => l.startsWith('HELD '));
  ok(!!line, 'the held nodes run in a process with the collector');
  const h = JSON.parse(line!.slice(5));
  ok(h.taken === 1000 && h.beforeSweep === 1000, `nodes taken in one build are all held until a sweep (${h.taken}, ${h.beforeSweep})`);
  ok(h.gone === true, 'a node let go is collected: holding it never keeps it alive');
  ok(h.afterSweep === h.alive, `the sweep at the ${HELD_SWEEP_EVERY * 4}th node taken drops the refs of the 900 gone, keeping the ${h.alive} alive (${h.afterSweep})`);
  ok(h.most <= h.alive + 500 + HELD_SWEEP_EVERY, `over forty builds of 500 nodes let go the refs held stay under those alive, a build's and a sweep's span (${h.most}, against ${h.alive + 40 * 500} with no sweep)`);
  ok(h.handed === h.alive && h.after === h.alive && h.allNew === true, `a swap hands every node alive the new texture and keeps only their refs (${h.handed} handed, ${h.after} held)`);
}

// ---------------------------------------------------------------- three's methods the swap stands on, to their text
// (`gpuPatches.test.ts`' rule: a method is its class's line from `\t<name>(` to the class's next `\t}`, in the build the game loads.)
const RECORDED: Record<string, string> = {
  'three.core.js RenderTarget.setSize': '3a95441e232ac522',
  'three.webgpu.js Textures._destroyRenderTarget': '4e368e98cba894d1',
  'three.webgpu.js Textures._destroyTexture': '53ef1a8382fa00f5',
  'three.webgpu.js Textures.updateRenderTarget': '16f193ea69ded7e0',
  'three.webgpu.js Textures.updateTexture': '2b25781f5d12fdb3',
  'three.webgpu.js Textures.updateSampler': 'cf5da46db790430a',
  'three.webgpu.js Bindings._update': '8bca54d8bbdca6dc',
  'three.webgpu.js Sampler.update': '47b76871f1ec1ceb',
  'three.webgpu.js Sampler.reset': 'aca21e1a0bd62ec0',
  'three.webgpu.js Sampler.release': '0f5cd947813f5db6',
  'three.webgpu.js NodeSampledTexture.update': 'e870ec4580e99fd9',
  'three.webgpu.js WebGPUBackend.updateBindings': 'bd08d4c0e9f4f8d2',
  'three.webgpu.js WebGPUBindingUtils.createBindings': '608e5263b72e9d37',
  'three.webgpu.js WebGPUBindingUtils.createBindGroup': 'fb5eb9834f637634',
  'three.tsl.js NodeMaterialObserver.needsRefresh': '522d452d6589354f',
  'three.tsl.js NodeMaterialObserver.equals': '7b4b90afcd33a2fa',
  'three.tsl.js NodeMaterialObserver.getLightsData': '98b87e5e6f3d0ee0',
};
{
  const print = process.argv.includes('--print');
  const files = new Map<string, string[]>();
  const linesOf = (file: string): string[] => {
    let l = files.get(file);
    if (!l) files.set(file, (l = readFileSync(join(ROOT, 'node_modules', 'three', 'build', file), 'utf8').replace(/\r\n?/g, '\n').split('\n')));
    return l;
  };
  for (const k of Object.keys(RECORDED)) {
    const [file, name] = k.split(' ');
    const [cls, method] = name.split('.');
    const lines = linesOf(file);
    const start = lines.findIndex((l) => l.startsWith(`class ${cls} `) || l.startsWith(`class ${cls}{`));
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      if (/^(class |export |function |const |let |var )/.test(lines[i])) {
        end = i;
        break;
      }
    }
    const head = new RegExp(`^\\t(async )?${method}\\(`);
    const found: number[] = [];
    for (let i = Math.max(0, start); i < end; i++) if (head.test(lines[i])) found.push(i);
    ok(start >= 0 && found.length === 1, `${k}: one declaration in build/${file}`);
    let text = '';
    for (let i = found[0] + 1; i < end; i++) if (lines[i] === '\t}') {
      text = lines.slice(found[0], i + 1).join('\n');
      break;
    }
    const h = createHash('sha256').update(text).digest('hex').slice(0, 16);
    if (print) console.log(`  '${k}': '${h}',`);
    ok(RECORDED[k] === h || print, `${k} has moved since the swap was written (hash ${h}, recorded ${RECORDED[k]}): read swapTexture.ts against it again before recording the new hash`);
  }
}

console.log(`swapTexture: ${checks} checks passed`);
