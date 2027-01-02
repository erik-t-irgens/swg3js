// The horizon pass's first wave's day one and its hand-overs (DESIGN.md §2.0 item 3, §3): with the switch at 'tiles' the
// game is PRE_PASS's (4c2ba23): the far tiles' builder, the terrain sampler and the far grids' reader are that commit's
// files to the byte, the generator the same but for its revision number, the switch starts at 'tiles' and nothing is
// fetched there; and every hand-over only the game makes (`world.ts`, `main.ts`, which node cannot load) pinned as text.
//
// Run: node tools/swg/tests/horizonWiring.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ConsoleReach, REACH_RANGE, tuneHorizon } from '../../../src/world/horizon/horizonDials.ts';
import { HORIZON_STARTS, HORIZON_TUNE } from '../../../src/world/horizon/horizonMath.ts';
import { packHolds } from '../../../src/world/packFiles.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const PRE_PASS = '4c2ba23';
const repo = fileURLToPath(new URL('../../../', import.meta.url));
const fold = (s: string) => s.replace(/\r\n/g, '\n');
const now = (p: string) => fold(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const old = (p: string): string | null => {
  try {
    return fold(execFileSync('git', ['show', `${PRE_PASS}:${p}`], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1048576 }));
  } catch {
    return null;
  }
};

ok(HORIZON_TUNE.ground === 'tiles', "the switch starts at 'tiles': nothing of the wave reaches a player");
const pre = old('src/world/terrain.ts');
if (!pre) console.log(`note git cannot show ${PRE_PASS} here: the day-one file checks are left out`);
else {
  // Wave 3b added two methods to trn.ts (a cached block's own poles read, a generated block laid as one entering the cache:
  // the rings' shape window's) and the steep faces' and relief's mirrors to groundMath.ts: each taken back out by its own
  // text, the rest PRE_PASS's to the byte.
  const cut = (s: string, from: string, to: string) => {
    const a = s.indexOf(from);
    const b = s.indexOf(to, a);
    return a < 0 || b < 0 ? s : s.slice(0, a) + s.slice(b + to.length);
  };
  // The heights read through a kept record, for whoever asks hundreds of times a frame (`nearInto`, `cachedInto`, `waterInto`, `heightInto`):
  // each beside the plain one it answers as, and taken back out by its own text.
  const byRecord = cut(now('src/world/terrain.ts'), '  /**\n   * `nearHeightIfCached` through a kept record', '    this.swg.waterInto(q);\n    return true;\n  }\n\n');
  ok(byRecord !== now('src/world/terrain.ts') && byRecord === pre, `src/world/terrain.ts is ${PRE_PASS}'s to the byte but for the heights read through a record (the far tiles and the far grids as they were)`);
  ok(now('src/world/groundTiles.ts') === old('src/world/groundTiles.ts'), `src/world/groundTiles.ts is ${PRE_PASS}'s to the byte`);
  const put = (s: string, pairs: readonly (readonly [string, string])[]) => pairs.reduce((t, [a, b]) => (t.split(a).length === 2 ? t.replace(a, () => b) : t), s);
  const trnPlain = put(cut(now('src/swg/terrain/trn.ts'), '  /**\n   * The same through a kept record, for whoever asks hundreds of times a frame', '    q.y = FAN.out;\n  }\n\n'), [
    // (And the block found by its number, which made words of two numbers for every height read across a block's edge.)
    ["    // (By its number: a key in words was words made for every height read across a block's edge, or where no block is.)\n    const n = TerrainSampler.blockNumber(blockX, blockZ);\n    const b = n >= 0 ? this.byNumber.get(n) : this.blocks.get(`${blockX},${blockZ}`);\n", '    const b = this.blocks.get(`${blockX},${blockZ}`);\n'],
    ['  FAN.n = n;\n  FAN.tiles = tilesPerChunk;\n  FAN.wide = tileWidth;\n  FAN.lx = lx;\n  FAN.lz = lz;\n  sampleFansOf(h, FAN);\n  return FAN.out;\n}\n/** What `sampleFansOf` is asked: poles a side, tiles a side, a tile\'s width, the place in the block; and its answer. */\nconst FAN = { n: 0, tiles: 0, wide: 0.5, lx: 0.5, lz: 0.5, out: 0.5 };\nfunction sampleFansOf(h: Float32Array, q: typeof FAN): void {\n  const n = q.n, tilesPerChunk = q.tiles, tileWidth = q.wide, lx = q.lx, lz = q.lz;\n', ''],
    ['    q.out = hc + (hu - hc) * du + (hv - hu) * dv;\n    return;\n', '    return hc + (hu - hc) * du + (hv - hu) * dv;\n'],
    ['  q.out = hc + (hv - hc) * dv + (hu - hv) * du;\n', '  return hc + (hv - hc) * dv + (hu - hv) * du;\n'],
  ]);
  // Its review added the cache by block number (the window's probe builds no key): the field and every line that keeps it, by their own text.
  const trnNow = cut(cut(trnPlain, "\n  /**\n   * A cached block's own poles' heights as laid", '    this.layOne(heights.slice(), heights, x0, z0);\n  }\n'), '  /**\n   * The same cached blocks by block number', 'private readonly byNumber = new Map<number, PoleBlock>();\n');
  ok(trnNow.split('\n').filter((l) => !l.includes('this.byNumber.')).join('\n') === old('src/swg/terrain/trn.ts'), `src/swg/terrain/trn.ts is ${PRE_PASS}'s to the byte but for wave 3b's two methods and its review's cache by number`);
  ok(cut(now('src/world/groundMath.ts'), "\n\n/**\n * The steep faces' side pictures", '  out[1] = ov;\n  return out;\n}') === old('src/world/groundMath.ts'), `src/world/groundMath.ts is ${PRE_PASS}'s to the byte but for wave 3b's mirrors`);
  // The second wave's two additions to swgTerrain.ts (the bake's hook in heightIfCached, null with no field, and the live
  // generator's grid for the overlays) and wave 3b's worker getter taken back out by their own text: the rest PRE_PASS's to the byte.
  // The near ground's line for the worker (`nearLine.ts`): the record, and every line that asks it with the words over it.
  const swgLine = [
    ["  /** The near ground's blocks, a few of them with the worker", '    stands: (bx, bz) => this.sampler.hasBlock(bx, bz),\n  });\n'],
    ["import { NearLine } from './nearLine.ts';", '\n'],
    ['    // And those as far off still in line for the worker', 'blockRadius);\n'],
    ["    // The near ground's own blocks (`prepareArea`) go through their line", '/ bw));\n'],
    ['        this.nearLine.back(msg.id);', '\n'],
    ['      // A grid it could not make gives up its place', 'this.nearLine.back(msg.id);\n'],
    ['    this.nearLine.clear();', '\n'],
    ['  /** `waterAt` through a kept record', '    q.y = h;\n  }\n\n'],
    ["import { KeptGround } from '../core/keptRecords.ts';", '\n'],
    ['  /** `farSampleAt` through a kept record', '    q.y = c.y;\n  }\n\n'],
    ['/** `pointInPolygon` at a record\'s place', '  return inside;\n}\n\n'],
    ['  /** The same through a kept record: the height at its', '    q.y = c.y;\n  }\n\n'],
  ].reduce((s, [from, to]) => cut(s, from, to), now('src/world/swgTerrain.ts'));
  ok(!swgLine.includes('nearLine') && now('src/world/nearLine.ts').includes('export class NearLine'), "the near ground's line is a record of its own, and nothing else in the terrain names it");
  const swgNow = cut(swgLine, '  /** Whether the terrain worker is there and ready', '    return !!this.worker && this.workerReady;\n  }\n\n');
  const hookAt = swgNow.indexOf("    // The far ground's bake, laid, while the rings stand");
  const hookEnd = swgNow.indexOf('      if (b === b) return b;\n    }\n', hookAt) + '      if (b === b) return b;\n    }\n'.length;
  const genAt = swgNow.indexOf("  /** The far ground's bake `heightIfCached` reads past the blocks");
  const genEnd = swgNow.indexOf('    return new Promise((resolve) => this.request(`horizon:${this.nextId}`, startX, startZ, n, step, resolve));\n  }\n\n', genAt) + '    return new Promise((resolve) => this.request(`horizon:${this.nextId}`, startX, startZ, n, step, resolve));\n  }\n\n'.length;
  // The area underfoot is read off the map of areas (`murkMap.ts`), so the read of it from a cached block, which nothing else asked, is gone.
  const swgOld = old('src/world/swgTerrain.ts')!;
  const swgOldLeft = cut(swgOld, '  /** The same from a cached block only: null when the block covering the point is not generated yet. */\n  environmentIfCached(', '    return this.sampler.environmentAt(x, z, season);\n  }\n\n');
  ok(swgOldLeft !== swgOld && !swgNow.includes('environmentIfCached'), 'the read of an area from a cached block alone is gone');
  ok(hookAt > 0 && genAt > hookAt && swgNow.slice(0, hookAt) + swgNow.slice(hookEnd, genAt) + swgNow.slice(genEnd) === swgOldLeft, `src/world/swgTerrain.ts is ${PRE_PASS}'s to the byte but for the bake's hook (null with no field), generatePoles, the near ground's line and that read`);
  const gen = now('src/swg/terrain/generator.ts');
  const start = gen.indexOf('\n/**\n * The generator\'s revision');
  const end = gen.indexOf('export const GENERATOR_REVISION = 1;\n') + 'export const GENERATOR_REVISION = 1;\n'.length;
  ok(start > 0 && gen.slice(0, start) + gen.slice(end) === old('src/swg/terrain/generator.ts'), `the generator is ${PRE_PASS}'s but for GENERATOR_REVISION and its comment`);
}

// What a world fetches: the bake only where the command could write it.
ok(packHolds('tatooine', 'terrain/horizon.json') && packHolds('naboo', 'terrain/horizon.bin'), 'a ground world may hold a bake');
ok(!packHolds('dungeon1', 'terrain/horizon.json'), "the world of copies is never asked for one (its ground is the client's empty punch-out)");
ok(!packHolds('space_tatooine', 'terrain/horizon.json'), 'nor a space zone');

// The hand-overs in world.ts.
const w = now('src/world/world.ts');
const pin = (text: string, needle: string, what: string) => ok(text.includes(needle), what);
pin(w, "await this.loadGroundTextures(pack);\n          if (token !== this.loadToken) return null;\n          // The far ground's bake (the horizon pass), only with its switch off `'tiles'`: with it at `'tiles'` nothing is\n          // fetched and no ring stands, today's far tiles alone. Begun after the tile arrays, which its albedo reads, and\n          // decoded in its worker while the grass and the sky load here; joined after them (`joinWaitMs` is what it adds).\n          const horizon = HORIZON_TUNE.ground !== 'tiles' ? this.loadHorizon(this.packId, spawn).catch(", "world.ts: the bake begun after the tile arrays, and only off 'tiles'");
pin(w, "await this.loadSky(pack, spawn);\n          if (token !== this.loadToken) return null;\n          if (horizon) {\n            const tj = performance.now();\n            await horizon;\n            if (this.horizonField) this.horizonField.joinWaitMs = performance.now() - tj;\n            if (token !== this.loadToken) return null;\n            // The far tree cards to the horizon (the fifth wave, §1b Q11), once both the bake and the radial flora stand,\n            // with the Graphics page's switch on: behind this screen, so its sweep builds the field's program.\n            if (CARD_FIELD_TUNE.on && this.horizonDrawn) {\n              await this.loadCardField();\n              if (token !== this.loadToken) return null;\n            }\n          }", "world.ts: and joined after the grass and the sky, before the arrival goes on (the decode overlaps them); the far tree cards' field made there (W5)");
pin(w, 'if (this.swgSky) copyDome(s.uniforms, this.swgSky.domeUniforms);', "world.ts: the dome's uniforms copied through the field's own function (its numbers into one vector's fields)");
pin(w, "field.rules.fogDensity = fog && (fog as THREE.FogExp2).isFogExp2 ? fog.density : 0;\n    field.update(s, camera, camera.position, this.viewRadius, pcx, pcz, this.horizonHole, camera.reversedDepth);", "world.ts: the fog's density into the field's kept record, never across the frame's call");
pin(w, 'if (f) f.timing = true;', 'world.ts: the selection timed only once the console asks');
pin(w, "if (HORIZON_TUNE.ground === 'rings' && this.horizonDrawn) {\n      this.streamRingCards(center, budget);\n      return;\n    }", "world.ts: at 'rings' with the bake drawn, streamFar builds no far tile, only the far grids and cards within farGridRadius (W2)");
// W2's hand-overs.
// W2's review: the terrain itself handed over, its stores read at each lay, never a copy taken before the bake's fetch.
// Wave 3b put the shape window's side between the stores and the load: the atlas is made at the load with its block.
pin(w, "const stores = swg;\n    // The rings' shape window (wave 3b): the live generator's own 2 m heights round the eye, on a world of 2 m poles, in a\n    // block of the heights atlas; made from the near ground's cache and the terrain worker in play.\n    // Wave h6a: at the side the Graphics page's Terrain shape window chose (1,024 today, or 2,048).\n    if (SHAPE_WANTED && swg.sampler.poleStep === 2) field.shapeSide = SHAPE_CHOICE.side;\n    const ok = await field.load(", "world.ts: the near ground's own stores (the terrain itself, read at each lay) laid over the bake as it loads, before anything is uploaded, the shape window's side set first (wave h6a: the side the Graphics page chose)");
pin(w, '    field.useShape(shapeSourceOf(swg));\n    if (session.patch.parent !== this.chunkRoot)', "world.ts: the shape window's source is the near ground's own terrain (its cache, its worker, its lay), handed over once the bake stands");
ok(!/\{ heights: swg\.heights, course: swg\.course \}/.test(w), "world.ts: no copy of the stores is taken anywhere (a file landing while the bake loads, or before a lay made again, is laid)");
pin(w, 'if (!f.relayLate(swg)) return;', 'world.ts: a late file laid from the terrain itself');
pin(w, 'void f.regenerate(paintRegenAsks(paint), (x, z, n, step) => swg.generatePoles(x, z, n, step), swg);', 'world.ts: a paint file landed late asks what an arrival asks (paintRegenAsks), its heights from the terrain itself');
pin(w, 'const done = field.regenerate(asks, (x, z, n, step) => swg.generatePoles(x, z, n, step), stores);\n    // A dropped building\'s or Life Day\'s heights moved under far cards that may already stand: stood again once laid.\n    if (asks.some((a) => a.heights)) void done.then(() => this.horizonField === field && this.farCards?.restand());\n    await Promise.race([done, new Promise<void>((r) => setTimeout(r, HORIZON_TUNE.regenWaitMs))]);', 'world.ts: what only the generator lays made again behind the screen, bounded by regenWaitMs, the far cards stood again once heights moved');
pin(w, "if (paint && !paint.empty) asks.push(...paintRegenAsks(paint));", 'world.ts: every painted 512 m tile made again');
pin(w, 'if (!dropped.has(li)) continue;', "world.ts: a building layer the removal file drops made again by its extent");
pin(w, 'if (TERRAIN_GROUND_TUNE.lifeDay && !h.source.lifeDay) for (const e of seasonalExtents(swg.template.generator))', "world.ts: Life Day's layers made again in season");
pin(w, "if (rect.x0 <= rect.x1) this.heightsChanged(rect.x0, rect.z0, rect.x1, rect.z1, true, Number.NaN, Number.NaN, !late);\n    if (late) this.horizonLate();", 'world.ts: a heights file landed late laid over the bake whole (and not its rectangle as well, W4\'s review round)');
pin(w, "this.landCourses(tracks ?? [], Number.NaN, Number.NaN, false);\n      // A course file later than the bound reaches the far ground's bake too (W2), laid whole.\n      this.horizonLate();", 'world.ts: a course file later than the bound laid over the bake whole');
pin(w, "if (this.flora) this.flora.onCourse = this.courseRule();\n    // And the far ground's bake, laid again whole with it (W2).\n    this.horizonLate();", 'world.ts: a course store taken late laid over the bake whole');
pin(w, "this.applyPaintWeights(true);\n      // The far ground's bake: every painted tile made again from the live generator (W2), landing in play.\n      this.horizonPaintLate();", 'world.ts: a paint file landed late makes the painted tiles again');
pin(w, 'if (this.terrain?.swg) this.terrain.swg.horizon = ready ? this.horizonField : null;', 'world.ts: heightIfCached reads the bake past the blocks only while it is drawn');
pin(w, "if (f && HORIZON_TUNE.ground === 'rings' && this.horizonDrawn) samples.surfaceAt = ringCardSurface(f, this.ringHole, gx0, gz0, () => this.viewRadius);", "world.ts: a far card stands on the ring's own surface at 'rings', round the hole as it stands when placed (ringCardSurface)");
pin(w, "const holeMoved = ringHoleMoved(this.ringHole, pcx, pcz, this.viewRadius, HORIZON_TUNE);\n    const shapeMoved = this.horizonField?.shapeMoved() === true;\n    if ((holeMoved || shapeMoved) && this.ringCardTiles.size) this.farCards?.restand();\n    this.streamPcx = pcx;\n    this.streamPcz = pcz;\n    if (pcx === this.lastCx && pcz === this.lastCz && budget !== Infinity) return;", "world.ts: the stream stands the ring cards again whenever the hole moves or the shape under them does (wave 3b's review: the window come whole, the Terrain shape detail), both asked every call, before its early return (beside farProbe's pair, never between it)");
pin(w, 'const detailSaid = tuneGroundDetail({ tri: o.tri, relief: o.relief });', "world.ts: __debug.ground's up-close knobs keep what tuneGroundDetail would not take (wave 3b's review)");
pin(w, '        said: detailSaid,\n      },\n    };', 'world.ts: and hand it back in the answer');
pin(w, "if (this.ringCardTiles.has(`${tx},${tz}`)) {\n        this.paintLandWork.far++;\n        this.farCardsAgain(tx, tz);\n        return;\n      }\n      const t = this.farTiles.get(`${tx},${tz}`);", "world.ts: a paint landing's far grid kept for the rings' cards makes its cards again (no far tile at 'rings')");
// The first unload runs before the first world has a terrain (a smoke found the plain `this.terrain.swg` there).
pin(w, 'if (this.terrain?.swg) this.terrain.swg.horizon = null;\n    this.releaseRingCards();', 'world.ts: the bake let go takes its hook and its far grids with it, a terrain or none');
pin(w, 'private releaseRingCards(): void {\n    if (!this.terrain) return;', 'world.ts: and lets its far grids go only where there is a terrain');
pin(w, "if (this.horizonDrawn) mesh.visible = HORIZON_TUNE.ground === 'both' && HORIZON_TUNE.drawn === 'tiles';", "world.ts: at 'both' a far tile is built and hidden while the rings are drawn");
pin(w, 'this.horizonHole.set(cx, cz, loaded);', 'world.ts: noteChunk writes the hole');
pin(w, "this.dropHorizon();\n    this.horizonHole.clear();", "world.ts: the unload lets the bake go and empties the hole");
pin(w, "if (!field || !s || !this.horizonDrawn || this.planet.space || !s.patch.visible) {\n      // Every reader of the reach holds today's numbers, by `Object.is` (the fifth wave's day one).\n      this.horizonFollowBase();\n      return;\n    }", "world.ts: the frame selects nothing off the rings, and every reader of the reach holds today's (W5)");
pin(w, "this.horizonFollow.follow(field.rules);\n    this.applyHorizonFollow();", "world.ts: a drawn frame steps the follow record off the field's own rules and hands it to the sky, the flare and the far sea (W5)");
pin(w, "if (session.patch.parent !== this.chunkRoot) this.chunkRoot.add(session.patch, session.skirt);", "world.ts: the rings hang under the chunks' root (layer 0, the world pass)");
// The hand-overs in main.ts.
const m = now('src/main.ts');
pin(m, "this.world.updateWeatherView(dt);\n      // The far ground's rings for this frame's camera, chosen again only as it leaves the kept choice: nothing at the switch's 'tiles'.\n      this.world.updateHorizon(this.cam.camera);", "main.ts: the rings selected once a frame after the camera is placed");
{
  // The kept choice reads the turn out of the camera's matrices (`RingChoice.holds`), which `lookAt` leaves a turn behind: the
  // ear's step, straight after the frame's last camera move and before the rings, brings them up to date.
  const placed = m.indexOf('\n      this.updateCamera(');
  const ear = m.indexOf('\n      this.stepAudio(dt);\n');
  const rings = m.indexOf('\n      this.world.updateHorizon(this.cam.camera);\n');
  ok(placed > 0 && ear > placed && rings > ear && m.includes('private stepAudio(dt: number): void {\n    const cam = this.cam.camera;\n    cam.updateMatrixWorld();'), "main.ts: the camera's matrices are this frame's when the rings are asked whether their pieces still hold");
}
pin(m, "this.airSimulate = simulate;\n      // The far plane follows the reach the rings answered above (W5), through the jump's tunnel's own writer, before the\n      // cascades are decided below (the air's step reads no far plane).\n      this.followHorizonFar();", "main.ts: the far plane follows the rings' reach in the same frame, before the cascades (W5)");
pin(m, "this.world.updateHorizon(cam);\n    this.followHorizonFar();", "main.ts: the place shoot's frame follows the reach too (W5)");
pin(m, "registerPerfSwitch('horizon', {", "main.ts: the frame report's A/B switch");
pin(m, "// The far ground's far plane and sky put back (the horizon pass): each world's rings follow again from their first frame.\n    this.horizonFarBack();\n    this.hyperspace.abort('travel');", "main.ts: a travel puts today's far plane and sky back (W5)");
// Before the pair `engineFx.test` reads by adjacency (the effects' clear straight before the world's leave), never between it.
pin(m, "this.horizonFarBack();\n    // A raced hull's smoke and fire stand in the session's ship effects, which outlive every world: taken away with it.\n    this.engineFx.clear();\n    this.world.leave();", "main.ts: the select screen puts today's far plane and sky back (W5)");
pin(m, "if (this.jumpFarKept !== null) {\n      this.jumpFarKept = far;\n      return;\n    }", "main.ts: the far plane is written through the jump's tunnel");
pin(m, 'private followHorizonFar(): void {\n    this.writeCameraFar(this.world.horizonFollow.far);\n  }', "main.ts: the far plane follows the world's rules through the one writer that knows the tunnel (W5)");
pin(m, "if (typeof o?.reach === 'number' && o.reach > 0) said.push(...tuneHorizon({ reach: o.reach }));", "main.ts: the console's reach goes through tuneHorizon, the slider's own path");
// W2's: the Graphics page's switch and distance, and the curtain both ways.
pin(m, "HORIZON_TUNE.ground = S.farRings ? 'rings' : 'tiles';\n    // And the far tree cards to the horizon (the fifth wave, §1b Q11): made at an arrival where the rings stand.\n    CARD_FIELD_TUNE.on = S.farCardsHorizon;\n    this.applyReach();", "main.ts: the page's switches read before any world, so the first arrival loads the bake (and its far tree cards) when they are on");
pin(m, "case 'farRings':\n        // The far ground's switch (the horizon pass): the rings stood or the tiles made again behind a short curtain.\n        void this.setHorizonGround(S.farRings ? 'rings' : 'tiles')", "main.ts: the page's switch moved in play goes through setHorizonGround");
pin(m, "if (had && this.inWorld && !this.traveling) await this.groundCurtain('the far tiles', () => this.world.standFarGround(this.player.worldPos));", 'main.ts: back to the tiles, their builds a curtain\'s work');
pin(m, "await this.groundCurtain(\"the world's bake\", async () => {\n      await this.world.loadHorizon(this.world.packId, this.player.worldPos);\n      this.world.standFarGround(this.player.worldPos);\n      // The far tree cards to the horizon with them, inside the same curtain (the fifth wave): its program built by its sweep.\n      if (CARD_FIELD_TUNE.on && this.world.horizonDrawn) await this.world.loadCardField();\n    });", "main.ts: to the rings, the bake's load, the rings' far grids and cards, and the far tree cards' field a curtain's work");
// The third wave packed the ring program to 15 samplers (`horizonShaders.test.ts` counts them): the switch says nothing of Direct3D 11.
ok(!now('src/ui/menu.ts').includes('Direct3D 11 (Chrome'), "menu.ts: the rings' switch no longer says it is not ready on Direct3D 11");
// W3's: the Graphics page's Ground detail distance, read before any world (the first bake's window is made at its size) and moved live.
// Wave 3b put the Terrain shape detail between it and the spawner's cap, read before any world as it is.
pin(m, "HORIZON_TUNE.detailReach = S.groundDetailDistance * 1000;\n    // How far the rings keep the near ground's 2 m shape (wave 3b): a range the selection reads a frame, held where the\n    // window in force holds it (h6a's review: a detail saved under 2,048 and read under 1,024), in memory.\n    S.terrainShapeDetail = heldShapeDetailKm(S.terrainShapeDetail, SHAPE_CHOICE.side);\n    HORIZON_TUNE.shapeReach = S.terrainShapeDetail * 1000;\n    // The spawner's cap", "main.ts: the Ground detail distance and the Terrain shape detail read before any world (the detail held to the window in force)");
pin(m, "case 'terrainShapeDetail':\n        // A range the selection and the ring's morph read a frame (wave 3b): nothing is built, the shape window is the world's.\n        HORIZON_TUNE.shapeReach = heldShapeDetailKm(S.terrainShapeDetail, SHAPE_CHOICE.side) * 1000;", "main.ts: the Terrain shape detail moved in play is the rings' range at once (held to the window in force)");
pin(m, "case 'groundDetailDistance':\n        // A number the rings read a frame: the composition window is made again at its new size in the decode worker and\n        // swapped in when it lands (a texture's size, never a program).\n        HORIZON_TUNE.detailReach = S.groundDetailDistance * 1000;", "main.ts: the Ground detail distance moved in play is the rings' distance at once");
pin(w, "    const t = GROUND_DRAW_TUNE;\n    // The knobs the far ground's tables read, before this call moves any (a view, the shine or the clouds compose nothing again).\n    const tablesWere = tableKnobs();", "world.ts: groundDraw reads the tables' knobs before it moves any");
pin(w, "    if (tableKnobs() !== tablesWere) this.horizonField?.retune();\n    if (!textures || !this.terrain.swg) return null;", "world.ts: a ground knob's move composes the far ground's albedo and window again, only when a knob the tables read moved (the review round)");
ok(!/\n\s*this\.horizonField\?\.retune\(\);/.test(w), 'world.ts: no retune asked unconditionally');
pin(w, 'if (sw.moved || childrenMoved || weightsMoved) this.horizonField?.retune();', "world.ts: so does the world row's switches moving");
pin(m, "this.consoleReach.follow(this.reachHold.horizon);\n    HORIZON_STARTS.lay();", "main.ts: the console's hold reaches the rings through `ConsoleReach`; the Terrain distance or the quality's own is laid wherever nothing holds it");
// The console's hold over the land's reach, by the class the game follows it with.
{
  const start = HORIZON_STARTS.start('reach') as number;
  const console_ = new ConsoleReach();
  console_.follow(5000);
  ok(HORIZON_TUNE.reach === 5000 && HORIZON_STARTS.holds('reach'), "reach({ horizon }) holds the land's reach");
  console_.follow(null);
  ok(HORIZON_TUNE.reach === start && !HORIZON_STARTS.holds('reach'), "let go, with nothing under it, the reach is the quality's again");
  tuneHorizon({ reach: 9500 });
  console_.follow(12_000);
  console_.follow(13_000);
  ok(HORIZON_TUNE.reach === 13_000, 'the console may ask again while it holds');
  console_.follow(null);
  ok(HORIZON_TUNE.reach === 9500 && HORIZON_STARTS.holds('reach'), "a reach held by hand before the console's stands again, and is held still");
  console_.follow(99_000);
  ok(HORIZON_TUNE.reach === REACH_RANGE[1], "an ask past the range comes to the range's end");
  console_.follow(null);
  ok(HORIZON_TUNE.reach === 9500, 'and is let go all the same');
  console_.follow(12_000);
  tuneHorizon({ reach: 7000 });
  console_.follow(null);
  ok(HORIZON_TUNE.reach === 7000, 'a reach moved by hand while the console held it is left where it is');
  console_.follow(12_000);
  HORIZON_STARTS.free('reach');
  console_.follow(null);
  ok(HORIZON_TUNE.reach === start && !HORIZON_STARTS.holds('reach'), 'and one put back by hand meanwhile stays back');
}
pin(m, "    standAtQuality(tierNearest(S, screenScale()), S);\n", 'main.ts: the quality is taken before any world is asked for');
pin(m, "if (key === 'farRadius' && this.settings.farRings) return { off:", "main.ts: the far tiles' radius greys while the rings stand in their place");

console.log(`\nhorizonWiring: ${checks} checks passed`);
