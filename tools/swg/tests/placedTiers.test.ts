// Step 6 of the frame-time wave: placed objects filed by their own model's size rather than the snapshot's
// radius (src/world/placedTiers.ts), the portal materials' one shared stencil reference
// (src/world/stencilRef.ts), and the material scan walking only what was added (src/world/sceneAdds.ts).
//
// The tier counts are taken over the owner's converted Tatooine, Naboo and Corellia (their `layout.json` and
// `manifest.json`), through the very functions the streamer files and ranges with, on the streamer's own grid
// (the snapshot mirrored in x and centred on the layout's centre); the old rule's numbers are held to the LOD
// research's own table on the research's own grid: Tatooine's 16,207 of 16,228 in the first tier, and 3,257
// placed objects within range of Mos Eisley. A world whose pack is not converted is skipped, and each check
// that needs one says so. Nothing read from the packs is written.
//
// Run with --allow-natives-syntax (as `test:perf` does) to check that the stencil accessor leaves every
// material in V8's fast mode; without it that one check is skipped and says so.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { boxDistance, gameX, gameZ, hostRadiusOf, hostReach, modelSize, modelTier, PLACED_TIERS, PLACED_TUNE, REGION, regionCentre, regionIndex, regionRange, snapshotTier, tierFor, tierOfSize } from '../../../src/world/placedTiers.ts';
import { isShared, legacyCount, PORTAL_REF, setPortalRef, setSharedRef, shareRef, unshareRef } from '../../../src/world/stencilRef.ts';
import { MaterialScan, SCAN_TUNE, SceneAdds, under, type ScanHost } from '../../../src/world/sceneAdds.ts';
import { HOST_FLAG, furnitureHosts, type HostDef } from '../../../src/world/furnitureHost.ts';
import { interiorBuildRangeMax, INTERIOR_LEAD, PORTAL_CULL, PORTAL_RANGE } from '../../../src/world/portalVis.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ---------------------------------------------------------------- the scan's frame, in a process of its own: what it makes
// The world's own four methods (`scanMaterials`, `adoptMaterials`, `adoptOne`, `adoptMaterial`), cut out of `world.ts` whole, over a scene of
// every kind of material the wraps know, with the wraps themselves. What only a material's first sight reaches is a stand-in.
if (process.argv.includes('--alloc')) {
  const v8 = await import('node:v8');
  const { PerformanceObserver } = await import('node:perf_hooks');
  const ts = (await import('typescript')).default;
  const { wetWrap, WET_WRAP } = await import('../../../src/world/wetness.ts');
  const { detailWrap, applyDetail } = await import('../../../src/world/detailMap.ts');
  const { specWrap } = await import('../../../src/world/specular.ts');
  const { cardWrap, isCard } = await import('../../../src/world/cardRule.ts');
  const { CARD_LIGHT_TUNE, cardReceives } = await import('../../../src/world/cardLight.ts');
  const { hangSwayDepth, swayWrap } = await import('../../../src/world/floraSway.ts');
  const { isPersonMaterial, normalisePerson, takesNormalScale } = await import('../../../src/world/personKeys.ts');
  const text = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const file = ts.createSourceFile('world.ts', text, ts.ScriptTarget.ES2022, true);
  const taken: string[] = [];
  const take = (n: import('typescript').Node): void => {
    if (ts.isMethodDeclaration(n) && ['scanMaterials', 'adoptOne', 'adoptMaterial', 'adoptMaterials'].includes(n.name.getText(file))) taken.push(n.getText(file));
    ts.forEachChild(n, take);
  };
  take(file);
  assert.equal(taken.length, 4, 'the four methods of the world are where they were');
  const code = ts.transpileModule(`class Cut { ${taken.join('\n')} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replace(/^export \{\};?\s*$/m, '');
  const none = (): void => {};
  const names: Record<string, unknown> = {
    THREE, GPU: { webgpu: false }, WET_WRAP, wetWrap, detailWrap, specWrap, cardWrap, isCard, CARD_LIGHT_TUNE, cardReceives, hangSwayDepth, swayWrap, isPersonMaterial, normalisePerson, takesNormalScale,
    normalYOf: () => 1, surfaces: { adopt: none }, joinModelReflections: none, markSeePerson: none, cardOfTree: () => true, perf: { count: none }, CNT: { scanRoots: 0, scanWhole: 1, scanMissed: 2 },
  };
  const Cut = new Function(...Object.keys(names), `${code}\nreturn Cut;`)(...Object.values(names)) as new () => Any;
  const adds = new SceneAdds();
  const scene = new THREE.Scene();
  const world = new Cut();
  const mats = new Set<THREE.Material>();
  const joined = new WeakSet<THREE.Material>();
  Object.assign(world, {
    csm: { setupMaterial: (m: THREE.Material) => (m.onBeforeCompile = none) },
    portals: { registerMaterial: (m: THREE.Material) => void mats.add(m) },
    compiledMaterials: new WeakSet(),
    csmMaterials: joined,
    normalScale: new THREE.Vector2(1, 1),
    scan: new MaterialScan(adds),
  });
  let queued = 0;
  world.scanHost = { scene, adopt: (r: THREE.Object3D) => world.adoptMaterials(r), adoptOne: (o: THREE.Object3D) => world.adoptOne(o), compile: (fresh: THREE.Object3D[]) => void (queued += fresh.length), behindScreen: false } satisfies ScanHost;
  const geo = new THREE.BoxGeometry();
  const kinds: ((i: number) => THREE.Object3D)[] = [
    () => new THREE.Mesh(geo, new THREE.MeshStandardMaterial()),
    () => {
      const m = new THREE.MeshStandardMaterial();
      m.userData.swgSpec = { mode: 'phong', color: [1, 1, 1], power: 20, mask: 'unmasked' };
      return new THREE.Mesh(geo, m);
    },
    () => {
      const m = new THREE.MeshStandardMaterial();
      m.userData.swgSpec = { mode: 'none', color: [0, 0, 0], power: 0, mask: 'unmasked' };
      m.userData.swgCardBlend = false;
      m.userData.swgSway = 'test:nobody';
      return new THREE.Mesh(geo, m);
    },
    () => {
      const m = new THREE.MeshStandardMaterial();
      applyDetail(m, new THREE.Texture());
      return new THREE.Mesh(geo, m);
    },
    () => new THREE.Mesh(geo, [new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial()]),
    () => new THREE.Sprite(new THREE.SpriteMaterial()),
    () => new THREE.Group(),
  ];
  let at: THREE.Object3D = scene;
  for (let i = 0; i < 4200; i++) {
    const o = kinds[i % kinds.length](i);
    if (i % 60 === 0) scene.add((at = new THREE.Group()));
    at.add(o);
    if (i % 9 === 0) at = o;
  }
  // The clock's numbers made beforehand, and handed on as the game's own frame hands its one: a list that holds objects too, so
  // reading one out of it makes nothing.
  const clock: Any[] = [{}];
  for (let i = 1; i <= 6000; i++) clock.push(i * 16.683);
  let k = 0;
  let past = 0;
  const frame = (): void => {
    if (++k > 6000) {
      k = 1;
      past++;
      world.scan.roundAt -= 6000 * 16.683;
      world.scan.slicedAt -= 6000 * 16.683;
      world.scan.ranAt -= 6000 * 16.683;
    }
    world.scanMaterials(clock[k]);
  };
  const gc = (globalThis as Any).gc as (o?: unknown) => void;
  let collections = 0;
  new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const turn = () => new Promise((r) => setImmediate(r));
  let best = Number.POSITIVE_INFINITY;
  for (let w = 0; w < 6; w++) {
    for (let i = 0; i < 3000; i++) frame();
    gc({ type: 'minor' });
    await turn();
    await turn();
    const c0 = collections;
    const b = young();
    for (let i = 0; i < 3000; i++) frame();
    const a = young();
    await turn();
    await turn();
    if (collections === c0) best = Math.min(best, (a - b) / 3000);
  }
  console.log(JSON.stringify({ bytes: best, rounds: world.scan.stats.whole, queued, materials: mats.size, past }));
  process.exit(0);
}

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const ROOT = fileURLToPath(new URL('../../../assets-private/', import.meta.url));

interface Obj {
  model: string;
  x: number;
  y: number;
  z: number;
  q: number[];
  radius: number;
  contained?: boolean;
}
interface Def extends HostDef {
  id: string;
  file?: string;
  particle?: unknown;
  bounds: { min: number[]; max: number[] };
}

{
  // The arithmetic.
  ok(modelSize({ min: [1, 2, 3], max: [-1, -2, -3] }) === 3 && modelSize({ min: [-1, -2, -3], max: [1, 2, 3] }) === 3, "a model's size is half its box's largest span, whichever way round its corners are");
  ok(modelSize({ min: [0, 0, 0], max: [1, 30, 1] }) === 15, 'over all three axes: a 30 m obelisk a metre across is 15 m, not half a metre');
  ok(Number.isNaN(modelSize(null)) && Number.isNaN(modelSize({ min: [0, 0], max: [1, 1] })) && Number.isNaN(modelSize({ min: [0, 0, Number.NaN], max: [1, 1, 1] })), 'no box, a short one or a broken one is no size');
  ok(tierOfSize(12) === 0 && tierOfSize(11.99) === 1 && tierOfSize(3) === 1 && tierOfSize(2.99) === 2 && tierOfSize(0) === 2 && tierOfSize(Number.NaN) === 2, "the tiers' floors are 12 m and 3 m");
  ok(snapshotTier(32) === 0 && snapshotTier(4) === 1, 'the old rule reads the snapshot radius as a size: 32 m is the first tier');
  ok(modelTier(32, { min: [0, 0, 0], max: [1, 1, 1] }) === 2 && modelTier(32, null) === 0 && modelTier(1, { min: [0, 0, 0], max: [40, 40, 40] }, true) === 2, 'the new rule takes the box, and keeps the snapshot for a model with none and for a particle effect');
  ok(tierFor('snapshot', 32, { min: [0, 0, 0], max: [1, 1, 1] }) === 0 && tierFor('model', 32, { min: [0, 0, 0], max: [1, 1, 1] }) === 2, 'each rule files by its own measure');
  ok(PLACED_TUNE.tierRule === 'model' && PLACED_TUNE.warm === true && PLACED_TUNE.warmWaitMs === 3000, 'the model rule is the one in force, with the old rule\'s models warmed behind a loading screen, the screen holding up to 3 s for them now its sweep no longer costs 15 to 28 s');
  ok(regionIndex(255.9) === 0 && regionIndex(256) === 1 && regionIndex(-0.1) === -1 && regionCentre(-1) === -128 && REGION === 256, 'regions are 256 m squares, counted from the origin');
  ok(boxDistance(0, 0, 128, 128) === 0 && boxDistance(-100, 128, 128, 128) === 100 && Math.abs(boxDistance(-30, -40, 128, 128) - 50) < 1e-9, "a point's distance is to the region's box, nought inside it");
  ok(gameX(10, 110) === 100 && gameZ(10, 110) === -100, 'the snapshot is mirrored in x and centred, as the streamer reads it');
  ok(hostRadiusOf({ min: [10, 0, 4], max: [-10, 5, -4] }) === 10 && hostRadiusOf(null) === 0, "a building's reach from its middle is its larger half-extent on the ground, whichever way round its corners are");
  ok(hostReach(128, 128, 20, 128, 128) === 20 && hostReach(-50, 128, 20, 128, 128) === 70, 'and a region reaches as far past the rooms\' range as the building reaches past the region\'s box');
  ok(regionRange(320, -1, 360, 'model') === 320 && regionRange(320, 30, 360, 'model') === 390 && regionRange(512, 30, 360, 'model') === 512 && regionRange(320, 30, 360, 'snapshot') === 320, "a tier holding furniture loads at least as far as its rooms can be built from, only under the model rule and only when that is farther");
  ok(interiorBuildRangeMax() === Math.max(PORTAL_RANGE, PORTAL_CULL.rangeBase, PORTAL_CULL.rangeMax) + INTERIOR_LEAD && interiorBuildRangeMax() === 360, "the farthest a building's rooms are built from is the widest door range plus the lead: 360 m");
  ok(interiorBuildRangeMax({ ...PORTAL_CULL, doorRange: false }) === PORTAL_RANGE + INTERIOR_LEAD, 'and 160 m with the door range the old fixed one');
}

/** The old streamer's own filing, as it was written before step 6: the first tier whose floor the radius reaches, else the last. */
const oldTier = (radius: number): number => {
  const t = PLACED_TIERS.findIndex((x) => radius >= x.minRadius);
  return t < 0 ? PLACED_TIERS.length - 1 : t;
};

/** A world read as the streamer reads it, on its own grid, with each thing in a room's host (`furnitureHosts`, the streamer's own call). */
interface Placed {
  model: string;
  x: number;
  z: number;
  radius: number;
  contained: boolean;
  sizeTier: number;
  snapTier: number;
  host: number;
  drawn: boolean;
}
interface Table {
  regions: Map<string, { cx: number; cz: number; objects: number[][]; indoor: number[] }>;
}

function readWorld(planet: string): { objs: Placed[]; defs: Map<string, Def>; center: { x: number; z: number } } | null {
  const dir = join(ROOT, planet);
  if (!existsSync(join(dir, 'layout.json')) || !existsSync(join(dir, 'manifest.json'))) return null;
  const layout = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { center: { x: number; z: number }; objects: Obj[] };
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { categories: Record<string, Def[]> };
  const defs = new Map<string, Def>();
  for (const list of Object.values(manifest.categories)) for (const d of list) if (d?.id) defs.set(d.id, d);
  const c = layout.center;
  // The world as it stands by default: SOE's earlier objects and the holidays' dressing (a state of their own each,
  // `tools/swg/stateObjects.mjs`) are appended after every other object, so the list up to the first of them is the
  // world's own, every index in it unmoved; the research's figures are of that world.
  const firstAdded = layout.objects.findIndex((o) => /^(soe|halloween|lifeday|loveday|empireday)=/.test(String((o as { state?: string }).state ?? '')));
  if (firstAdded >= 0) layout.objects = layout.objects.slice(0, firstAdded);
  const hostIn = layout.objects.map((o) => ({ model: o.model, x: gameX(o.x, c.x), y: o.y, z: gameZ(o.z, c.z), q: { x: o.q[1], y: -o.q[2], z: -o.q[3], w: o.q[0] }, contained: !!o.contained }));
  const hosted = furnitureHosts(hostIn, (id) => defs.get(id));
  const drawn = new Map<string, boolean>();
  const objs = layout.objects.map((o, i): Placed => {
    const d = defs.get(o.model);
    let dr = drawn.get(o.model);
    if (dr === undefined) {
      dr = !!d && !d.particle && !!d.file && existsSync(join(dir, d.file));
      drawn.set(o.model, dr);
    }
    const doorway = (hosted.flags[i] & HOST_FLAG.doorway) !== 0;
    return { model: o.model, x: hostIn[i].x, z: hostIn[i].z, radius: o.radius, contained: !!o.contained, sizeTier: modelTier(o.radius, d?.bounds, !!d?.particle), snapTier: snapshotTier(o.radius), host: o.contained && !doorway ? hosted.host[i] : -1, drawn: dr };
  });
  return { objs, defs, center: c };
}

/** The streamer's regions under a rule: every object in its region's tier, and each tier's furniture reach (`LayoutStreamer.noteIndoor`). */
function file(objs: Placed[], defs: Map<string, Def>, rule: 'model' | 'snapshot'): Table {
  const regions: Table['regions'] = new Map();
  const regionOf = (x: number, z: number) => {
    const rx = regionIndex(x);
    const rz = regionIndex(z);
    const k = `${rx},${rz}`;
    let r = regions.get(k);
    if (!r) regions.set(k, (r = { cx: regionCentre(rx), cz: regionCentre(rz), objects: PLACED_TIERS.map(() => []), indoor: PLACED_TIERS.map(() => -1) }));
    return r;
  };
  objs.forEach((p, i) => regionOf(p.x, p.z).objects[rule === 'snapshot' ? p.snapTier : p.sizeTier].push(i));
  for (const p of objs) {
    if (p.host < 0) continue;
    const h = objs[p.host];
    const r = regionOf(p.x, p.z);
    const t = rule === 'snapshot' ? p.snapTier : p.sizeTier;
    r.indoor[t] = Math.max(r.indoor[t], hostReach(h.x, h.z, hostRadiusOf(defs.get(h.model)?.bounds), r.cx, r.cz));
  }
  return { regions };
}

/** What `update` would hold in range of a point: region tiers, and the drawn objects in them. */
function inRange(t: Table, objs: Placed[], px: number, pz: number, reach: number, rule: 'model' | 'snapshot', floor = true): { tiers: number; objects: number } {
  let tiers = 0;
  let objects = 0;
  const room = interiorBuildRangeMax();
  for (const r of t.regions.values()) {
    const d = boxDistance(px, pz, r.cx, r.cz);
    for (let k = 0; k < PLACED_TIERS.length; k++) {
      if (!r.objects[k].length) continue;
      if (d > regionRange(PLACED_TIERS[k].range * reach, floor ? r.indoor[k] : -1, room, rule)) continue;
      tiers++;
      for (const i of r.objects[k]) if (objs[i].drawn) objects++;
    }
  }
  return { tiers, objects };
}

/**
 * Tatooine's figures: the LOD research's own on the snapshot it measured, or, for a world converted with SOE's final
 * names list in the mount (its manifest's own `late` stamp says so), the same counts measured on SOE complete's pilot
 * conversion, whose late buildout moves the layout.
 */
function figuresOf(planet: string): { late: boolean; first: number; all: number; oldRule: number; research: number } {
  let state: string | undefined;
  try {
    state = JSON.parse(readFileSync(join(ROOT, planet, 'manifest.json'), 'utf8')).late?.state;
  } catch {
    state = undefined;
  }
  const late = state === 'applied' || state === 'final';
  return late ? { late, first: 16192, all: 16213, oldRule: 3252, research: 2393 } : { late, first: 16207, all: 16228, oldRule: 3257, research: 2398 };
}

for (const planet of ['tatooine', 'naboo', 'corellia']) {
  const w = readWorld(planet);
  if (!w) {
    console.log(`skip  ${planet}: no converted layout`);
    continue;
  }
  const { objs, defs } = w;
  const n = objs.length;
  const bySnapshot = [0, 0, 0];
  const byModel = [0, 0, 0];
  for (const o of objs) {
    bySnapshot[o.snapTier]++;
    byModel[o.sizeTier]++;
  }
  console.log(`      ${planet}: ${n} objects; by the snapshot ${bySnapshot.join(' / ')}, by the model ${byModel.join(' / ')}`);
  ok(objs.every((o) => o.snapTier === oldTier(o.radius)), `${planet}: filed by the snapshot's radius, every one of ${n} objects is in the very tier the streamer before step 6 filed it in`);
  ok(bySnapshot[0] / n > 0.998, `${planet}: the old rule puts ${bySnapshot[0]} of ${n} in the first tier (more than 99.8%)`);
  ok(byModel[0] / n < 0.1 && byModel[2] > byModel[1] && byModel[1] > byModel[0], `${planet}: by the model's own size ${byModel[0]} load from 1.7 km, ${byModel[1]} from 750 m and ${byModel[2]} from 320 m`);
  const fig = figuresOf(planet);
  if (planet === 'tatooine') ok(bySnapshot[0] === fig.first && n === fig.all, `Tatooine: the old rule's ${bySnapshot[0]} of ${n} in the first tier, ${fig.late ? "the pilot's measure with SOE's final names list" : "the LOD research's own figure"} (${fig.first} of ${fig.all})`);

  // The floor under a tier holding furniture: whenever a building's rooms can be built -- the player within the
  // widest room range of its edge -- everything filed under it is in range. Checked on every hosted object of
  // the world, from sixteen points round each host at exactly that distance, at the menu's least reach, the
  // default and the most; and counted without the floor, which is the fault the floor is for.
  if (planet === 'tatooine' || planet === 'naboo') {
    const room = interiorBuildRangeMax();
    const model = file(objs, defs, 'model');
    for (const reach of [0.4, 1.0, 1.6]) {
      let hosted = 0;
      let missWith = 0;
      let missWithout = 0;
      const buildingsWithout = new Set<number>();
      for (const p of objs) {
        if (p.host < 0) continue;
        hosted++;
        const h = objs[p.host];
        const r = model.regions.get(`${regionIndex(p.x)},${regionIndex(p.z)}`)!;
        const own = PLACED_TIERS[p.sizeTier].range * reach;
        const withFloor = regionRange(own, r.indoor[p.sizeTier], room, 'model');
        const ring = room + hostRadiusOf(defs.get(h.model)?.bounds);
        let worst = 0;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          worst = Math.max(worst, boxDistance(h.x + Math.cos(a) * ring, h.z + Math.sin(a) * ring, r.cx, r.cz));
        }
        if (worst > withFloor + 1e-6) missWith++;
        if (worst > own) {
          missWithout++;
          buildingsWithout.add(p.host);
        }
      }
      console.log(`      ${planet} at reach ${reach}: of ${hosted} things in rooms, ${missWithout} (in ${buildingsWithout.size} buildings) would be out of range while their rooms can be built without the floor, ${missWith} with it`);
      ok(missWith === 0, `${planet} at reach ${reach}: with the floor, none of the ${hosted} things standing in rooms is out of range while its building's rooms can be built`);
      if (reach < 1.6) ok(missWithout > 0, `${planet} at reach ${reach}: and without it ${missWithout} would be -- the room drawn empty the floor is for`);
    }
  }

  if (planet !== 'tatooine') continue;
  // Mos Eisley, from the town's own mark in the pack's places (the snapshot's frame, as the layout is).
  const dir = join(ROOT, planet);
  const pois = existsSync(join(dir, 'pois.json')) ? (JSON.parse(readFileSync(join(dir, 'pois.json'), 'utf8')).pois as { name: string; x: number; z: number }[]) : [];
  const town = pois.find((p) => p.name === 'Mos Eisley');
  if (!town) {
    console.log('skip  Mos Eisley: no places file');
    continue;
  }
  // The research's own count, on its own grid (the snapshot's frame, unmirrored), so its table can be held to.
  const layout = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { objects: Obj[] };
  let oldRule = 0;
  let research = 0;
  // The world's own objects alone, as `readWorld` reads them (the added states' come after them).
  for (let i = 0; i < objs.length; i++) {
    const o = layout.objects[i];
    if (!objs[i].drawn) continue;
    const dReg = boxDistance(town.x, town.z, regionCentre(regionIndex(o.x)), regionCentre(regionIndex(o.z)));
    if (dReg <= PLACED_TIERS[oldTier(o.radius)].range) oldRule++;
    const b = (defs.get(o.model) as Def).bounds;
    const half = Math.max(Math.abs(b.max[0] - b.min[0]), Math.abs(b.max[2] - b.min[2])) / 2;
    if (dReg <= (o.contained ? 160 : PLACED_TIERS[tierOfSize(half)].range)) research++;
  }
  ok(oldRule === fig.oldRule, `Mos Eisley, on the research's own grid: the old rule has ${oldRule} placed objects in range, ${fig.late ? "the pilot's measure with SOE's final names list" : "the LOD research's own figure"} (${fig.oldRule})`);
  ok(research === fig.research, `and the research's model rule (ground-plane half-width, indoors within 160 m) its ${research} (${fig.research})`);
  // The streamer's own grid: the town's mark mirrored and centred, every region filed as the streamer files it.
  const tx = gameX(town.x, w.center.x);
  const tz = gameZ(town.z, w.center.z);
  const oldT = file(objs, defs, 'snapshot');
  const modelT = file(objs, defs, 'model');
  for (const reach of [1.6, 1.0]) {
    const a = inRange(oldT, objs, tx, tz, reach, 'snapshot');
    const b = inRange(modelT, objs, tx, tz, reach, 'model');
    const bare = inRange(modelT, objs, tx, tz, reach, 'model', false);
    console.log(`      Mos Eisley at reach ${reach}, the streamer's grid: the old rule ${a.tiers} region tiers (${a.objects} objects), the model rule ${b.tiers} (${b.objects}), ${bare.tiers} (${bare.objects}) without the furniture floor`);
    ok(b.objects < a.objects && b.objects >= bare.objects && b.tiers >= bare.tiers, `Mos Eisley at reach ${reach}: the model rule holds ${a.objects - b.objects} fewer objects in range than the old one (${b.objects} against ${a.objects}), the furniture floor keeping ${b.objects - bare.objects} of them`);
    if (reach === 1.6) ok(a.tiers === 47, 'at the owner\'s reach the old streamer held 47 region tiers round Mos Eisley, as counted against the code before step 6: the old rule is filed exactly as it was, not as a proxy');
  }
}

{
  // One shared stencil reference, through an accessor on three's Material prototype.
  ok(PORTAL_REF.installed && Object.getOwnPropertyDescriptor(THREE.Material.prototype, 'stencilRef')?.get !== undefined, 'the accessor is on `Material.prototype` once this module is loaded');
  PORTAL_REF.value = 1;
  const set = new Set<THREE.Material>();
  const a = new THREE.MeshStandardMaterial();
  const b = new THREE.MeshBasicMaterial();
  ok(a.stencilRef === 0 && !Object.prototype.hasOwnProperty.call(a, 'stencilRef'), 'a new material reads the constructor\'s own 0 through the accessor, and has no field of that name of its own');
  for (const m of [a, b]) {
    m.stencilRef = 7;
    shareRef(m);
    set.add(m);
  }
  ok(isShared(a) && a.stencilRef === 1 && b.stencilRef === 1, "a registered material's reference is the shared one");
  setPortalRef(2, set);
  ok(a.stencilRef === 2 && b.stencilRef === 2, 'moving the shared value moves every registered material with no walk');
  const clone = a.clone();
  ok(!isShared(clone) && clone.stencilRef === 2, 'a clone gets the value of that moment as a plain value of its own');
  setPortalRef(1, set);
  ok(clone.stencilRef === 2 && a.stencilRef === 1, 'and does not follow the shared value after');
  const before = PORTAL_REF.foreignWrites;
  a.stencilRef = 5;
  a.stencilRef = 1;
  ok(a.stencilRef === 1 && PORTAL_REF.foreignWrites === before + 1, 'a write from elsewhere is not taken, and is counted (a write of the value in force is no write)');
  const c = new THREE.MeshBasicMaterial();
  c.copy(a);
  ok(c.stencilRef === 1 && !isShared(c), '`Material.copy` from a registered material writes a plain value');
  ok(new THREE.MeshBasicMaterial({ stencilRef: 3 }).stencilRef === 3, 'a material made with a reference in its parameters takes it through the accessor');
  unshareRef(a);
  setPortalRef(2, set);
  ok(!isShared(a) && a.stencilRef === 1 && b.stencilRef === 2, 'a material let go holds the value in force as its own, and no longer follows');
  a.stencilRef = 9;
  ok(a.stencilRef === 9, 'and takes writes again');
  shareRef(a);
  setSharedRef(false, set);
  ok(!isShared(a) && !isShared(b) && a.stencilRef === 2 && b.stencilRef === 2, 'switched off, every material holds the value in force');
  setPortalRef(1, set);
  ok(a.stencilRef === 1 && b.stencilRef === 1, 'and the old way walks the set writing each');
  setSharedRef(true, set);
  setPortalRef(2, set);
  ok(isShared(a) && isShared(b) && a.stencilRef === 2, 'switched back on, every material follows again');
  // A material made before the accessor existed carries a field of its own that shadows it: it cannot follow, so it is walked.
  const old = new THREE.MeshBasicMaterial();
  Object.defineProperty(old, 'stencilRef', { configurable: true, enumerable: true, writable: true, value: 0 });
  const legacyBefore = legacyCount();
  shareRef(old);
  set.add(old);
  setPortalRef(1, set);
  ok(old.stencilRef === 1 && legacyCount() === legacyBefore + 1 && !isShared(old), 'a material with a field of its own is registered as a legacy one and written each time the reference moves');
  unshareRef(old);
  set.delete(old);
  ok(legacyCount() === legacyBefore, 'and let go of like any other');
  // Fast mode: the reason the accessor is on the prototype. Only with --allow-natives-syntax.
  let hasFast: ((o: object) => boolean) | null = null;
  try {
    hasFast = new Function('o', 'return %HasFastProperties(o)') as (o: object) => boolean;
  } catch {
    hasFast = null;
  }
  if (!hasFast) console.log('skip  V8 fast mode: run with --allow-natives-syntax to check it');
  else {
    const fresh = [new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial(), new THREE.MeshLambertMaterial(), new THREE.ShaderMaterial()];
    const reg = new Set<THREE.Material>(fresh);
    for (const m of fresh) shareRef(m);
    setPortalRef(2, reg);
    setSharedRef(false, reg);
    setPortalRef(1, reg);
    setSharedRef(true, reg);
    for (const m of fresh) unshareRef(m);
    ok(fresh.every((m) => hasFast!(m)) && [a, b, clone, c].every((m) => hasFast!(m)), 'every material stays in V8\'s fast mode through registering, both ways of moving the reference, the switch and being let go (an accessor defined on the material itself turned it into a dictionary for good)');
    // What the first cut did: three's constructor had made `stencilRef` a plain field of the material's own, and
    // registering redefined that field as an accessor on the material. Played out here on a material given the
    // plain field three would have made without the prototype's accessor.
    const redefined = new THREE.MeshStandardMaterial();
    Object.defineProperty(redefined, 'stencilRef', { configurable: true, enumerable: true, writable: true, value: 0 });
    const fastWithField = hasFast(redefined);
    Object.defineProperty(redefined, 'stencilRef', { configurable: true, enumerable: true, get: () => 1, set: () => {} });
    ok(fastWithField && !hasFast(redefined), 'which is so: a material whose own plain field is redefined as an accessor becomes a dictionary');
  }
  PORTAL_REF.value = 1;
  // The renderer's reads cost nothing to allocate: a million reads through the getter.
  let sum = 0;
  for (let i = 0; i < 1e6; i++) sum += b.stencilRef;
  ok(sum === 1e6, 'a million reads through the getter');
}

{
  // What was added, queued for the scan.
  const scene = new THREE.Scene();
  const ground = new THREE.Group();
  scene.add(ground);
  const adds = new SceneAdds();
  adds.watch(scene);
  adds.watch(ground);
  adds.watch(scene);
  const tier = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const chunk = new THREE.Group();
  const gone = new THREE.Mesh();
  const deep = new THREE.Mesh();
  scene.add(tier);
  ground.add(chunk);
  scene.add(gone);
  scene.remove(gone);
  tier.add(deep);
  scene.add(tier);
  ok(adds.pending === 4 && adds.watching === 2, 'an add to the scene or the ground root is queued (the same container watched twice hears it once); one deeper is not');
  const seen: THREE.Object3D[] = [];
  const walked = adds.drain(scene, (o) => seen.push(o));
  ok(walked === 2 && seen[0] === tier && seen[1] === chunk, 'the drain walks each root still in the scene, once');
  ok(adds.stats.gone === 1 && adds.stats.repeats === 1 && adds.pending === 0, 'one that left again is skipped, one added twice is walked once, and the queue is empty after');
  ok(under(deep, scene) && !under(gone, scene) && under(scene, scene), '`under` climbs the parents');
  adds.unwatch(ground);
  ground.add(new THREE.Group());
  ok(adds.pending === 0 && adds.watching === 1, 'a container unwatched is not heard');
  scene.add(new THREE.Group());
  adds.clear();
  ok(adds.pending === 0 && adds.drain(scene, () => assert.fail('nothing to walk')) === 0, 'a cleared queue walks nothing');
  ok(SCAN_TUNE.queued && SCAN_TUNE.backstopMs >= 8 * SCAN_TUNE.everyMs, 'the scan walks what was added, and its safety walk goes round the whole scene once in eight scans or more');
}

{
  // The scan itself (`MaterialScan`), run a frame at a time over a real scene the size of a town, with an adopt that does what
  // the world's does to the one thing that matters here: says which drawables' materials it has not seen before.
  const scene = new THREE.Scene();
  const adds = new SceneAdds();
  adds.watch(scene);
  const known = new Set<THREE.Material>();
  const compiled: THREE.Object3D[] = [];
  /** What the safety walk has looked at since this was last emptied, and how often. */
  const looked = new Map<THREE.Object3D, number>();
  let looks = 0;
  let screen = false;
  const isNew = (o: THREE.Object3D): boolean => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (!(o as THREE.Mesh).isMesh || !m || known.has(m)) return false;
    known.add(m);
    return true;
  };
  const host: ScanHost = {
    scene,
    adopt: (root) => {
      const fresh: THREE.Object3D[] = [];
      root.traverse((o) => {
        if (isNew(o)) fresh.push(o);
      });
      return fresh;
    },
    adoptOne: (o) => {
      looks++;
      looked.set(o, (looked.get(o) ?? 0) + 1);
      return isNew(o);
    },
    compile: (fresh) => compiled.push(...fresh),
    get behindScreen() {
      return screen;
    },
  };
  const boxGeometry = new THREE.BoxGeometry();
  const mesh = (): THREE.Mesh => new THREE.Mesh(boxGeometry, new THREE.MeshBasicMaterial());
  const plain = new THREE.MeshBasicMaterial();
  /** A street: a hundred things under one group, one of them five deep. */
  const street = (): THREE.Group => {
    const g = new THREE.Group();
    for (let i = 0; i < 94; i++) g.add(new THREE.Mesh(boxGeometry, plain));
    let at: THREE.Object3D = g;
    for (let i = 0; i < 5; i++) at.add((at = new THREE.Group()));
    return g;
  };
  const town = new THREE.Group();
  for (let i = 0; i < 60; i++) town.add(street());
  scene.add(town);
  const everything = (): THREE.Object3D[] => {
    const out: THREE.Object3D[] = [];
    scene.traverse((o) => out.push(o));
    return out;
  };
  const scan = new MaterialScan(adds);
  const tune = { queued: true, everyMs: 250, backstopMs: 2000 };
  let at = 0;
  let most = 0;
  const frame = (step = 1000 / 60, t = tune): void => {
    at += step;
    const before = looks;
    scan.run(at, host, t);
    most = Math.max(most, looks - before);
  };
  const frames = (ms: number, step = 1000 / 60, t = tune): { roots: number; whole: number; missed: number } => {
    const sum = { roots: 0, whole: 0, missed: 0 };
    for (const end = at + ms - 0.01; at < end; ) {
      frame(step, t);
      sum.roots += scan.last.roots;
      if (scan.last.whole) sum.whole++;
      sum.missed += scan.last.missed;
    }
    return sum;
  };
  const onceEach = (): boolean => everything().every((o) => looked.get(o) === 1) && looked.size === everything().length;
  const size = everything().length;
  frame();
  ok(scan.last.roots === 1 && !scan.last.whole && looks < 60, `the first frame walks what was added, and looks at ${looks} of the scene's ${size} objects besides`);
  while (!scan.last.whole && at < 10000) frame();
  ok(onceEach() && at < 2500, `the first round, the scene's size not known yet, takes ${(at / 1000).toFixed(1)} s and looks at everything once`);
  looked.clear();
  most = 0;
  const rounds = frames(20000);
  ok((rounds.whole === 10 || rounds.whole === 9) && [...looked.values()].every((n) => n >= 9 && n <= 11) && looked.size === size, `twenty seconds are ${rounds.whole} rounds, each looking at everything once`);
  ok(most <= Math.ceil((size * 1000) / 60 / 2000) + 1, `and no frame of a sixtieth looks at more than its share (${most} at the most, of ${size})`);
  most = 0;
  frames(4000, 1000);
  ok(most <= Math.ceil(size / 8), `nor a frame that comes a second late at more than an eighth of the scene (${most})`);
  // Frames slow all the time: the round takes its two seconds all the same.
  for (const fps of [30, 15, 8, 5]) {
    while (!scan.last.whole) frame(1000 / fps);
    const slow = frames(20000, 1000 / fps);
    ok(slow.whole >= 9 && slow.whole <= 10, `at ${fps} frames a second twenty seconds are ${slow.whole} rounds as well`);
  }

  // What the ordinary scan hears of, as it was.
  const container = new THREE.Group();
  scene.add(container);
  const tierMesh = mesh();
  scene.add(tierMesh);
  const heard = frames(300);
  ok(heard.roots === 2 && heard.missed === 0 && compiled.includes(tierMesh) && known.has(tierMesh.material as THREE.Material), 'a mesh added to the scene is walked from the queue at the next scan, adopted and queued to compile, and is no miss');

  // Hung deeper, under containers already standing that nobody watches: the queue does not hear of it, wherever it hangs and
  // however far round the walk is.
  const deepest = (g: THREE.Object3D): THREE.Object3D => (g.children.length ? deepest(g.children[g.children.length - 1]) : g);
  const places = [container, town, town.children[0], town.children[59], deepest(town.children[30])];
  let longest = 0;
  let found = 0;
  for (const place of places) {
    for (const into of [0, 400, 900, 1700]) {
      frames(2000 + into);
      const o = mesh();
      place.add(o);
      const from = at;
      let roots = 0;
      while (!known.has(o.material as THREE.Material) && at - from < 6000) {
        frame();
        roots += scan.last.roots;
      }
      longest = Math.max(longest, at - from);
      if (roots === 0 && scan.last.missed === 1 && compiled[compiled.length - 1] === o) found++;
    }
  }
  ok(found === 20 && scan.stats.missed === 20 && scan.stats.missedInPlay === 20, 'the safety walk finds a mesh hung where nobody watches, adopts and compiles it, and counts it missed in play, once');
  ok(longest <= 2100, `within one round of its arrival, wherever it hangs and however far round the walk was (${Math.round(longest)} ms at the longest)`);
  container.add(mesh());
  frames(2100);
  ok(/Mesh under Group under Scene/.test(scan.stats.lastMissed[scan.stats.lastMissed.length - 1]), `and names where it hung: "${scan.stats.lastMissed[scan.stats.lastMissed.length - 1]}"`);

  // A branch taken out of the scene while the walk is in the middle of it.
  const leaving = town.children[20] as THREE.Group;
  const inside: THREE.Object3D[] = [];
  leaving.traverse((o) => inside.push(o));
  while (!scan.last.whole) frame();
  looked.clear();
  while (inside.filter((o) => looked.has(o)).length < 20) frame();
  const before = inside.filter((o) => looked.has(o)).length;
  ok(before < inside.length, `(${before} of a branch's ${inside.length} objects are looked at when it goes)`);
  const held = scan as unknown as { ahead: (THREE.Object3D | null)[]; n: number };
  ok(held.ahead.some((o) => o !== null && inside.includes(o)), '(and the rest of it waits)');
  town.remove(leaving);
  leaving.add(mesh());
  while (!scan.last.whole) frame();
  ok(inside.filter((o) => looked.has(o)).length === before && !known.has((leaving.children[leaving.children.length - 1] as THREE.Mesh).material as THREE.Material), 'a branch taken out in the middle of a round is looked at no further, and nothing hung on it is adopted');
  ok(everything().every((o) => looked.get(o) === 1), 'everything still standing is looked at once all the same');
  ok(held.n === 0 && held.ahead.every((o) => o === null), 'and nothing is held once the round is done');
  town.add(leaving);
  ok(frames(4200).missed === 1 && inside.every((o) => looked.has(o)), 'put back, it is found with what was hung on it meanwhile');

  // A world let go in the middle of a round: nothing of it kept, and the walk goes on over what stands next.
  while (held.n < 20) frame();
  scan.clear();
  ok(held.n === 0 && held.ahead.every((o) => o === null), 'a world let go in the middle of a round leaves nothing held');
  looked.clear();
  while (!scan.last.whole) frame();
  ok(onceEach(), 'and the next round looks at everything once');
  // An arrival: a scene of almost nothing gone round for a while, then a world's worth of things at once behind the screen, its
  // size told (`sized`, from `World.setupShadowMaterials`). Not told, the first round goes at the empty scene's pace.
  const cut = /\n  private setupShadowMaterials\(\): void (\{\n[\s\S]*?\n  \})\n/.exec(readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n'));
  assert.ok(cut, 'the method an arrival hands its materials over by is where it was');
  const tell = new Function('return function () ' + cut[1])() as (this: Any) => void;
  const arrives = (told: boolean): number => {
    const bare = new THREE.Scene();
    bare.add(new THREE.Group());
    const own = new MaterialScan(new SceneAdds());
    const its: ScanHost = { ...host, scene: bare, behindScreen: false };
    let t = 0;
    const step = (): void => own.run((t += 1000 / 30), its, tune);
    while (own.stats.whole < 3) step();
    for (let i = 0; i < 60; i++) bare.children[0].add(street());
    // By the world's own method, cut out whole: it walks what stands in the scene and hands the count on.
    if (told) tell.call({ scene: bare, scan: own, adoptMaterials: () => [] });
    const from = t;
    const rounds = own.stats.whole;
    while (own.stats.whole === rounds) step();
    return t - from;
  };
  const [told, untold] = [arrives(true), arrives(false)];
  ok(told <= 4100 && untold > told + 300, `a world just arrived is gone round in its two seconds, after the wait for the round's turn (${Math.round(told)} ms told its size, ${Math.round(untold)} not)`);

  // Behind a loading screen, and hidden while it is dressed (a fighter's rig): found, but nothing could have drawn it.
  let [missed, inPlay] = [scan.stats.missed, scan.stats.missedInPlay];
  container.add(mesh());
  screen = true;
  frames(2100);
  ok(scan.stats.missed === missed + 1 && scan.stats.missedInPlay === inPlay && /behind a screen/.test(scan.stats.lastMissed[scan.stats.lastMissed.length - 1]), 'one found behind a loading screen is counted missed but not in play, since nothing drew it');
  screen = false;
  const rig = new THREE.Group();
  rig.visible = false;
  container.add(rig);
  rig.add(mesh());
  frames(2100);
  ok(scan.stats.missed === missed + 2 && scan.stats.missedInPlay === inPlay && /\(hidden\)/.test(scan.stats.lastMissed[scan.stats.lastMissed.length - 1]), 'one found under a group still hidden is counted missed but not in play: nothing drew it before its own path adopts it');
  // Watched, the same container's adds are heard, and are no miss whichever comes to them first.
  adds.watch(container);
  [missed, inPlay] = [scan.stats.missed, scan.stats.missedInPlay];
  let either = 0;
  for (let i = 0; i < 40; i++) {
    const o = mesh();
    container.add(o);
    const roots = frames(270).roots;
    if (roots === 1 && known.has(o.material as THREE.Material)) either++;
  }
  ok(either === 40 && scan.stats.missed === missed, 'watched, a container\'s adds are walked from the queue, and are no miss');
  {
    const small = new THREE.Scene();
    const own = new SceneAdds();
    own.watch(small);
    const quick = new MaterialScan(own);
    const soon = { queued: true, everyMs: 250, backstopMs: 20 };
    const its: ScanHost = { ...host, scene: small, behindScreen: false };
    quick.run(0, its, soon);
    const o = new THREE.Group();
    const m = mesh();
    o.add(m);
    small.add(o);
    quick.run(30, its, soon);
    ok(known.has(m.material as THREE.Material) && compiled[compiled.length - 1] === m && own.pending === 1 && quick.stats.missed === 0, 'one the walk comes to before the scan that would have is adopted there and then, and is no miss: the queue had heard of it');
    quick.run(260, its, soon);
    ok(quick.last.roots === 1 && own.pending === 0 && quick.stats.missed === 0, 'and the scan has nothing left to do for it');
    looks = 0;
    for (let t = 300; t < 10300; t += 10) quick.run(t, its, tune);
    ok(looks === 5 * 3 && quick.last.missed === 0, `a scene of three objects is gone round once in two seconds too, and not on every frame (${looks} looks in ten seconds)`);
  }
  // A root added and removed again before the scan is skipped, and never adopted.
  const brief = mesh();
  scene.add(brief);
  scene.remove(brief);
  frames(2100);
  ok(!known.has(brief.material as THREE.Material), 'a mesh taken away again before the scan is not adopted, so nothing it had joins a set it has left');
  // The old way, which the frame report's `scanNew` switch still puts beside the new: the whole scene every scan, nothing
  // counted missed, and no slice between.
  const old = { queued: false, everyMs: 250, backstopMs: 2000 };
  while (held.n < 20) frame();
  const deep4 = mesh();
  town.add(deep4);
  scene.add(mesh());
  missed = scan.stats.missed;
  looks = 0;
  const wholes = frames(1000, 1000 / 60, old);
  ok(wholes.whole >= 3 && wholes.whole <= 4 && known.has(deep4.material as THREE.Material) && scan.stats.missed === missed && adds.pending === 0 && looks === 0 && held.n === 0, 'switched off it walks the whole scene at every scan, finds what is new, counts nothing missed, keeps no queue and holds nothing');

  // And a frame of it makes nothing, through the world's own four methods and the materials' own wraps (the child above).
  for (let i = 0; i < 3; i++) {
    const child = spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--alloc'], { encoding: 'utf8' });
    const said = child.stdout.trim().split('\n').pop() ?? '';
    assert.ok(said.startsWith('{'), `the child answered: ${said} ${child.stderr.slice(-600)}`);
    const a = JSON.parse(said) as { bytes: number; rounds: number; materials: number };
    ok(a.bytes < 4 && a.rounds > 100 && a.materials > 4000, `a frame of the scan makes nothing, over ${a.materials} materials adopted already (${a.bytes.toFixed(1)} B a frame, which is the heap reading's own; ${a.rounds} rounds)`);
  }
}

{
  // The wiring, read as text.
  const src = (p: string): string => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const ls = src('world/layoutStream.ts');
  const pr = src('world/portalRender.ts');
  const world = src('world/world.ts');
  const main = src('main.ts');
  const creatures = src('world/creatures.ts');
  ok(/const sizeTier = modelTier\(o\.radius, def\?\.bounds, !!def\?\.particle\);\s*const snapTier = snapshotTier\(o\.radius\);[\s\S]{0,300}tier: this\.filing === 'snapshot' \? snapTier : sizeTier/.test(ls), "the layout's objects are filed by the rule the world was read under, each rule's answer kept");
  ok(/const sizeTier = modelTier\(p\.radius, def\?\.bounds, !!def\?\.particle\);\s*const snapTier = snapshotTier\(p\.radius\);[\s\S]{0,400}tier: this\.filing === 'snapshot' \? snapTier : sizeTier/.test(ls), 'and a thing placed in play the same way');
  ok(/private filingRule: 'model' \| 'snapshot' = PLACED_TUNE\.tierRule;/.test(ls), 'the rule is read when the world is read');
  // Six over a region's tiers -- the update's load and drop, the console's report, what a hyperspace arrival
  // waits for (`loadedAround`), a loading screen's `progress` and `settled`, and a race course's models
  // (`modelsAlong`) -- and one over an object's own tier, which is what a perched body's question asks
  // (`builtAt`'s `wanted`).
  ok(/private rangeOf\(region: Region, t: number, room: number\): number \{\s*return regionRange\(this\.ranges\[t\], region\.indoor\[t\], room, this\.filing\);/.test(ls) && (ls.match(/this\.rangeOf\(region, t, room\)/g) ?? []).length === 6 && (ls.match(/this\.rangeOf\(region, o\.tier, this\.floorRoom\)/g) ?? []).length === 1, "every range test goes through `rangeOf`, which is `regionRange` over the tier's own range, its furniture reach and the rooms' range");
  ok(/private roomRange\(\): number \{\s*return interiorBuildRangeMax\(\);/.test(ls), "the rooms' range is `interiorBuildRangeMax`, read live");
  ok(/const reach = hostReach\(host\.x, host\.z, hostRadiusOf\(hostDef\?\.bounds\), region\.cx, region\.cz\);\s*if \(reach > region\.indoor\[p\.tier\]\) region\.indoor\[p\.tier\] = reach;/.test(ls) && /this\.noteIndoor\(p, defs\.get\(p\.host\.model\)\);/.test(ls) && /if \(placed\.host\) this\.noteIndoor\(placed, this\.defOf\(placed\.host\.model\)\);/.test(ls), "a thing in a building's rooms raises its tier's furniture reach, from the layout and when placed in play");
  // (The world editor's Fold now files again under the rule in force, `force`: map-maker wave 3.)
  ok(/refile\(rule: 'model' \| 'snapshot'(, force = false)?\): boolean \{[\s\S]{0,800}this\.unloadTier\(region, t\);[\s\S]{0,600}p\.tier = rule === 'snapshot' \? p\.snapTier : p\.sizeTier;/.test(ls), 'filing again drops every tier and files every object by the other rule');
  // (And a build still loading under it is let go by its count, so it stands nothing once its models are in: the same wave.)
  ok(/if \(s === 'loading'\) \{\s*region\.tiers\[t\] = null;\s*region\.builds\[t\]\+\+;\s*\} else if \(s\) this\.unloadTier\(region, t\);/.test(ls), 'and a build still loading is let go by its count');
  ok(/if \(!this\.world\.refilePlaced\(rule\)\) return[\s\S]{0,200}await this\.settle\(\);\s*cell = this\.world\.enterCellAt\(to, room\);/.test(main) && /this\.loadingScreen\.show\([\s\S]{0,200}'filing the world again'\);/.test(main), 'and only behind a loading screen, the player put back in their room after');
  ok(/private setRef\(ref: number\): void \{\s*setPortalRef\(ref, this\.materials\);\s*\}/.test(pr), "the renderer's reference is one call");
  ok(/m\.stencilFunc = THREE\.EqualStencilFunc;\s*shareRef\(m\);/.test(pr) && /if \(this\.materials\.delete\(m\)\) unshareRef\(m\);/.test(pr), 'a material registered takes the shared reference, and one forgotten gives it back');
  ok(/^\/\/[^\n]*\n\/\/[^\n]*\n\/\/[^\n]*\nimport '\.\/world\/stencilRef\.ts';\nimport \* as THREE from 'three';/.test(main), "the game loads the stencil accessor before anything else, so no material is made before it");
  ok(/this\.sceneAdds\.watch\(scene\);\s*this\.sceneAdds\.watch\(this\.chunkRoot\);/.test(world), 'the world queues what is added to the scene and to the ground root');
  ok(/this\.sceneAdds\.watch\(this\.creatures\.group\);\s*this\.creatures\.onModel = \(root\) => this\.noteAdded\(root\);/.test(world) && /this\.sceneAdds\.watch\(this\.turrets\.group\);/.test(world) && /this\.sceneAdds\.watch\(this\.mobiles\.group\);/.test(world), "and to the creatures', turrets' and mobiles' groups, with the creatures' late model queued");
  ok(/this\.sceneAdds\.unwatch\(this\.creatures\.group\);/.test(world) && /this\.sceneAdds\.unwatch\(this\.mobiles\.group\);/.test(world) && /this\.sceneAdds\.unwatch\(this\.turrets\.group\);/.test(world), 'and stops listening to them when they go with their world');
  ok(/for \(const c of this\.creatures\) c\.setModel\(m\);\s*this\.onModel\?\.\(this\.group\);/.test(creatures), 'the creatures say when their model is hung');
  ok(/async compileReady\(objects: THREE\.Object3D\[\](, label\?: string)?(, opts\?: \{ roomsLater\?: RoomJob \})?\): Promise<void> \{[\s\S]{0,1200}for \(const o of objects\) this\.adoptMaterials\(o\);\s*const meshes: THREE\.Object3D\[\] = \[\];/.test(world), 'every compile path adopts before it builds a program: a fighter dressed at run time among them');
  ok(/this\.ghost\.hold\(shown\);\s*this\.hangGhost\(\);/.test(main) && /this\.ghost\.hold\(model\);\s*this\.hangGhost\(\);/.test(main) && /this\.world\.watchAdds\(this\.ghost\.group\);[\s\S]{0,40}\}\s*this\.world\.adoptNow\(this\.ghost\.group\);/.test(main), "the placement ghost's see-through copies are adopted the moment it takes a model, and its group is listened to");
  ok(/\n    perf\.begin\(SEC\.scan\);\s*this\.scanMaterials\(now\);\s*perf\.end\(SEC\.scan\);\s*perf\.begin\(SEC\.compiles\);\s*this\.drainCompiles\(\);\s*perf\.end\(SEC\.compiles\);\s*\}/.test(world) && /this\.scan\.run\(now, this\.scanHost\);/.test(world), "the scan is `MaterialScan`, run every frame and timed in the frame report's `scan` section");
  ok(/adopt: \(root: THREE\.Object3D\) => world\.adoptMaterials\(root\),\s*adoptOne: \(o: THREE\.Object3D\) => world\.adoptOne\(o\),/.test(world) && /this\.sceneAdds\.clear\(\);\s*this\.scan\.clear\(\);/.test(world), "its safety walk adopts through the very method the whole-scene one does, and a world let go is let go of by it");
  ok(/if \(this\.pack\) this\.forgetMaterials\(this\.pack\.loadedMaterials\(\)\);[\s\S]{0,60}this\.pack\?\.dispose\(\);/.test(world), "a world let go takes its placed objects' materials out of the portal set and the cascades before its pack disposes them");
  ok(/const placed = this\.behindScreen && !inPlay \? this\.placedStandIns\(\) : \[\];/.test(world) && /this\.world\.warmPlaced\(this\.player\.worldPos\);/.test(main) && /this\.warmPlaced\(spawn\);/.test(world), "the old rule's models round an arrival are loaded behind the screen and their programs built from stand-ins in the screen's own sweep");
  ok(/if \(PLACED_TUNE\.warmWaitMs > 0\) \{[\s\S]{0,120}await this\.world\.placedWarmSettled\(PLACED_TUNE\.warmWaitMs\);\s*\}\s*const tCompile = performance\.now\(\);/.test(main) && /if \(!indoor && this\.compiledMaterials\.has\(prim\.material\)\) continue;/.test(world), 'the screen waits for them only as long as the knob says, before its sweep, and an indoor piece is always warmed for the rooms\' pass');
  for (const k of ['placedTiers', 'sharedStencilRef', 'scanNew']) ok(new RegExp(`registerPerfSwitch\\('${k}'`).test(main), `the frame report's switch \`${k}\``);
}

console.log(`\n${checks} checks passed`);
