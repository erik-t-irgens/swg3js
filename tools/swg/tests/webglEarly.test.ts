// The early WebGL wave (23 December): what WebGPU never draws is not paid for there, and the Force lightning taken away stays away.
// The game's own functions are run, cut out of `world.ts` and `main.ts` whole by TypeScript's own parser, with every name they
// reach for watched: on WebGPU a gated one may reach for the switch and nothing else, on WebGL it goes on as it did.
//   1. the grass and the far tree cards: no picture read, no uniform written, and the editor's wait for a real-elevation world's
//      flora still ends (`df.grass`); the card field and the console say why there is none;
//   2. the Force lightning: nothing of it left, and Lightning and Drain, through the real kit, still cost Force, hurt, and (Drain)
//      heal, while no effect that belongs to a beam's two ends is placed;
//   3. the vehicles' dust neither thrown nor stood in the scene; 4. the water's depth window not filled; 5. no ripple or splash,
//      nor the splashes' points in the scene;
//   6. the room's old air not worked out, no room handed to the effects, and the console's word for it;
//   7. the eight Graphics rows that move only the grass and the far cards greyed on WebGPU, the five beside them left alone.
//
// Run: node tools/swg/tests/webglEarly.test.ts [--tree <folder holding src/ and README.md>] (another tree, to see it fail there)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { REPO } from './airTrees.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const arg = process.argv.indexOf('--tree');
const TREE = arg > 0 ? resolve(process.argv[arg + 1]) : REPO;
const SRC = join(TREE, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);
const read = (p: string): string => readFileSync(join(TREE, p), 'utf8').replace(/\r\n/g, '\n');

let passed = 0;
const failed: string[] = [];
const ok = (cond: unknown, what: string): void => {
  if (cond) passed++;
  else failed.push(what);
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
};
/** One check that may throw on a tree without the change: a throw is its failure, said, and the rest still run. */
const check = async (what: string, f: () => unknown): Promise<void> => {
  try {
    ok(await f(), what);
  } catch (err) {
    ok(false, `${what} (threw: ${String((err as Error).message).slice(0, 160)})`);
  }
};

// ---------------------------------------------------------------- the game's own code, cut out whole
const parse = (p: string): ts.SourceFile => ts.createSourceFile(p, read(p), ts.ScriptTarget.ES2022, true);
const WORLD = parse('src/world/world.ts');
const MAIN = parse('src/main.ts');
const find = (root: ts.Node, is: (n: ts.Node) => boolean): ts.Node[] => {
  const out: ts.Node[] = [];
  const walk = (n: ts.Node): void => {
    if (is(n)) out.push(n);
    ts.forEachChild(n, walk);
  };
  walk(root);
  return out;
};
const textOf = (n: ts.Node): string => n.getText(n.getSourceFile());
const js = (text: string): string => ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^export \{\};?\s*$/m, '');

/** The names a piece of code reaches for that it does not make itself, answered from `names`; whatever is missing is a stand-in that takes anything. */
const scopeOf = (names: Record<string, Any>, reached: string[]): Any =>
  new Proxy(names, {
    has: (_t, k) => typeof k === 'string' && !(k in globalThis),
    get: (t, k) => {
      if (typeof k !== 'string') return undefined;
      reached.push(k);
      return k in t ? t[k] : (t[k] = anything());
    },
  });
/** Something every use of is allowed and says nothing. */
const anything = (): Any => {
  const f: Any = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : f),
    apply: () => f,
    construct: () => f,
    set: () => true,
  });
  return f;
};
/** An object of the game's whose every field read, call or write is written down, answered from `fields` where it has it. */
const watched = (fields: Record<string, Any>, reached: string[]): Any =>
  new Proxy(fields, {
    get: (t, k) => {
      if (typeof k !== 'string') return undefined;
      reached.push(k);
      return k in t ? t[k] : anything();
    },
    set: (t, k, v) => {
      reached.push(String(k));
      t[k as string] = v;
      return true;
    },
  });

/** A method of a class of the game's, made runnable over a scope; its own text, transpiled, nothing added. */
const methodOf = (file: ts.SourceFile, name: string): ((scope: Any) => (this: Any, ...a: Any[]) => Any) => {
  const m = find(file, (n) => ts.isMethodDeclaration(n) && textOf(n.name) === name && !!n.body && ts.isClassDeclaration(n.parent))[0] as ts.MethodDeclaration | undefined;
  if (!m) throw new Error(`no method ${name}`);
  const isAsync = m.modifiers?.some((x) => x.kind === ts.SyntaxKind.AsyncKeyword);
  const code = js(`const made = ${isAsync ? 'async ' : ''}function (${m.parameters.map(textOf).join(', ')}) ${textOf(m.body!)};`);
  return new Function('scope', `with (scope) { ${code}\nreturn made; }`) as Any;
};
/** One statement or expression of the game's run over a scope with `self` for its `this`. */
const runNode = (n: ts.Node, scope: Any, self: Any, answers = false): Any => {
  const code = js(answers ? `const made = (${textOf(n)});` : textOf(n));
  return (new Function('scope', `with (scope) { ${code}\n${answers ? 'return made;' : ''} }`) as Any).call(self, scope);
};
/** The innermost whole statement holding a text, in a file. */
const statementWith = (file: ts.SourceFile, text: string): ts.Statement => {
  const hits = find(file, (n) => ts.isStatement(n) && !ts.isBlock(n) && textOf(n).includes(text)) as ts.Statement[];
  if (!hits.length) throw new Error(`no statement with ${text}`);
  // the outermost statement that is not a function's or a class's own body: an `if` that guards a call holds it
  let at = hits[hits.length - 1] as ts.Node;
  while (ts.isIfStatement(at.parent) || (ts.isBlock(at.parent) && ts.isIfStatement(at.parent.parent) && at.parent.statements.length === 1)) at = ts.isIfStatement(at.parent) ? at.parent : at.parent.parent;
  return at as ts.Statement;
};
const ON = { webgpu: true };
const OFF = { webgpu: false };

// ---------------------------------------------------------------- 1. the grass and the far tree cards
{
  const grass = (gpu: Any): { read: number; dropped: number } => {
    const said = { read: 0, dropped: 0 };
    const names = { GPU: gpu, GRASS_ON: true, FAR_CARDS_ON: true, World: { anisotropy: 1 }, loadRadialPack: async () => (said.read++, null) };
    const self = { loadToken: 1, dropGrass: () => said.dropped++ };
    void methodOf(WORLD, 'loadGrass')(scopeOf(names, [])).call(self, { bytes: () => null }, { template: { generator: { radialGroup: { childCount: 3 } } } });
    return said;
  };
  await check("a converted world's grass pictures are not read on WebGPU, and the last world's grass is still let go", () => grass(ON).read === 0 && grass(ON).dropped === 1);
  await check('on WebGL they are read as they were', () => grass(OFF).read === 1 && grass(OFF).dropped === 1);

  // The real-elevation world: the real `ensureDemFlora` calls the real `loadDemGrass`, and the editor's question is then asked.
  const dem = async (gpu: Any): Promise<{ read: number; ready: boolean }> => {
    const said = { read: 0 };
    const names = { GPU: gpu, GRASS_ON: true, FAR_CARDS_ON: true, World: { anisotropy: 1 }, loadRadialPack: async () => (said.read++, null), FLORA_WARM: { on: false }, appearancesNamed: () => [] };
    const scope = scopeOf(names, []);
    const lent = { template: { flora: {}, generator: { floraGroup: {}, radialGroup: { childCount: 2 } } } };
    const self: Any = { terrain: { swg: null, demLent: lent, demLentPack: 'lent' }, planet: { dem: { size: 1 } }, demLentAsset: { bytes: () => null }, loadToken: 1, groundPaint: null, flora: { standIns: () => [] }, demFlora: { source: {}, grass: false, loaded: new Set(), models: new Map(), chunks: 0 }, adoptMaterials() {} };
    for (const m of ['loadDemGrass', 'ensureDemFlora', 'demFloraReady']) self[m] = methodOf(WORLD, m)(scope);
    const why = await self.ensureDemFlora();
    return { read: said.read, ready: why === null && self.demFloraReady() === true };
  };
  await check("a real-elevation world's grass pictures are not read on WebGPU", async () => (await dem(ON)).read === 0);
  await check("and its flora still says it is ready, so the editor's curtain does not come up before every stroke", async () => (await dem(ON)).ready && (await dem(OFF)).ready && (await dem(OFF)).read === 1);

  const sync = (gpu: Any): string[] => {
    const reached: string[] = [];
    const self = watched({ csm: null, renderer: null, camera: null }, reached);
    methodOf(WORLD, 'syncGrassShadows')(scopeOf({ GPU: gpu }, reached)).call(self);
    return reached;
  };
  await check(`the grass's shadow numbers are not written on WebGPU (reached: ${sync(ON).join(', ')})`, () => sync(ON).join() === 'GPU');
  await check('on WebGL they are', () => sync(OFF).includes('GRASS_UNIFORMS') && sync(OFF).includes('csm'));

  const field = async (gpu: Any): Promise<{ said: string; note: string; asked: number }> => {
    let asked = 0;
    const names = { GPU: gpu, CARD_FIELD_TUNE: { on: true }, packJson: async () => (asked++, null), readCardsHeader: () => ({ refused: 'x' }) };
    const self: Any = { dropCardField() {}, horizonField: { header: {} }, horizonSession: {}, grassWorld: gpu.webgpu ? null : {}, horizonDrawn: true, terrain: { swg: {} }, packId: 'aland', cardFieldNote: '' };
    const said = await methodOf(WORLD, 'loadCardField')(scopeOf(names, [])).call(self);
    return { said, note: self.cardFieldNote, asked };
  };
  await check('the far tree cards to the horizon say they are not on WebGPU, never that the world plants none, and fetch nothing', async () => {
    const f = await field(ON);
    return /not on WebGPU yet/.test(f.said) && f.note === f.said && f.asked === 0;
  });
  await check('on WebGL they are fetched as they were', async () => (await field(OFF)).asked === 1);

  const line = find(MAIN, (n) => ts.isPropertyAssignment(n) && textOf(n.name) === 'world' && textOf(n.initializer).includes('this world plants no radial flora'))[0] as ts.PropertyAssignment;
  await check('the console says the grass is not on WebGPU, and says what it said on WebGL', () => {
    const at = (gpu: Any): string => String(runNode(line.initializer, scopeOf({ GPU: gpu, setup: null, GRASS_ON: true }, []), {}, true));
    return /not on WebGPU yet/.test(at(ON)) && /plants no radial flora/.test(at(OFF));
  });
  const cards = find(MAIN, (n) => ts.isPropertyAssignment(n) && textOf(n.name) === 'farCards' && ts.isArrowFunction(n.initializer) && textOf(n).includes('FAR_CARD_TUNE'))[0] as ts.PropertyAssignment;
  await check('and so do its far tree cards', () => {
    const at = (gpu: Any): Any => runNode(cards.initializer, scopeOf({ GPU: gpu, setFarCardTune: () => false, FAR_CARD_TUNE: {}, FAR_CARDS_ON: true, GRASS_STUDY: {}, GRASS_STATS: { farBuilds: 0, farPlace: {} } }, []), { setSettingFromConsole: () => [], settings: {}, world: { farCards: null, grassWorld: null, planet: { id: 'aland' } }, cam: { camera: {} } }, true)();
    return /not on WebGPU yet/.test(at(ON).world) && !('world' in at(OFF));
  });
}

// ---------------------------------------------------------------- 2. the Force lightning, taken away
{
  await check('its file is gone', () => !existsSync(join(SRC, 'combat', 'forceLightning.ts')));
  const files = (readdirSync(SRC, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.(ts|js|mjs)$/.test(f));
  const naming = files.filter((f) => /[fF]orceLightning|ForceBeam/.test(readFileSync(join(SRC, f), 'utf8')));
  ok(naming.length === 0 && files.length > 100, `nothing under src/ names it (${naming.join(', ') || `${files.length} files read`})`);
  await check('nor does the README', () => !/forceLightning/.test(read('README.md')));

  // Lightning and Drain through the kit the game makes, on the block the converter writes for them: Lightning's two parts are
  // its beam's own two ends; the drain has a beam and two parts of its own, on what it drains.
  const THREE = await import('three');
  const { JediKit } = await load('combat/jedi.ts');
  const { adoptPowerPack, powerEffect } = await load('combat/forcePowers.ts');
  const { SLOT_ACTIONS } = await load('combat/forcePowers.ts');
  const START = 'particles/fx_lightning_start.json';
  const END = 'particles/fx_lightning_end.json';
  const RAY = ['particles/fx_drain_start.json', 'particles/fx_drain_end.json'];
  const manifest = {
    powers: {
      version: 1,
      beams: { force_lightning: { start: START, end: END }, pt_drain_force: { start: RAY[0], end: RAY[1] } },
      powers: [
        { power: 'lightning', source: 'game', beam: 'force_lightning', parts: [{ role: 'cast', at: 'hand', file: START }, { role: 'land', at: 'target', file: END }] },
        { power: 'drain', source: 'game', beam: 'pt_drain_force', parts: [{ role: 'hold', at: 'target', file: 'particles/weaken.json' }, { role: 'land', at: 'target', file: 'particles/weaken_hit.json' }] },
      ],
    },
  };
  adoptPowerPack(manifest);
  ok(powerEffect('lightning')?.viaBeam === 2, "both of Lightning's parts are its beam's own ends");
  /** A second of a held power, thirty frames of it, with one body standing ahead or none. */
  const hold = (id: string, ahead: boolean): Any => {
    const said = { hurt: 0, by: new Set<string>(), healed: 0, knocks: 0, placed: [] as string[], standing: 0, lights: 0 };
    const kit = new JediKit(new THREE.Scene());
    kit.setLoadout([id, null, null, null, null, null]);
    const me: Any = { pos: new THREE.Vector3(), halfHeight: 0.9, dead: false };
    const body: Any = { pos: new THREE.Vector3(0, 0, -6), halfHeight: 0.9, dead: false, grounded: true, radiusToward: () => 0.4, damage: (n: number, _f: Any, _p: Any, who: Any) => { said.hurt += n; said.by.add(who === me ? 'the player' : 'nobody'); }, knock: () => said.knocks++ };
    const player: Any = { pos: me.pos, worldPos: me.pos.clone(), saberBlades: [], blocks: 0, swing: 0, saberOn: false, bladeActive: false, bladeCount: 0, orbiting: false, mounted: null, aboard: null, hp: 50, maxHp: 100, grounded: true, thrown: { inFlight: false }, saber: { attackId: 0, kicking: null }, stats: { meleePush: 1 }, heal: (n: number) => { said.healed += n; } };
    const world: Any = { planet: { gravity: 9.8 }, simTime: 0, playerTarget: me, targets: () => (ahead ? [me, body] : [me]), vehicles: [], renderer: null, weaponFx: { place: (f: string) => { said.placed.push(f); said.standing++; return {}; }, move() {}, remove: () => said.standing--, prepare: async () => true } };
    const ctx: Any = { dt: 1 / 30, input: { pressedAction: () => false, held: (a: string) => a === SLOT_ACTIONS[0] }, player, world, cam: { forward: (v: Any) => v.set(0, 0, -1) }, physics: {}, effects: { ring() {}, flash: () => said.lights++ }, weapons: { manifest } };
    const full = kit.resource.value;
    for (let i = 0; i < 30; i++) {
      world.simTime += ctx.dt;
      kit.update(ctx);
    }
    const spent = full - kit.resource.value;
    const active = kit.slotActive(0);
    ctx.input.held = () => false;
    kit.update(ctx);
    return { ...said, by: [...said.by], spent, active, after: kit.slotActive(0) };
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
  const l = hold('lightning', true);
  // 18 a second spent, 9 a second coming back
  ok(near(l.spent, 18 - 9) && near(l.hurt, 30) && l.by.join() === 'the player' && l.healed === 0 && l.active && !l.after, `Lightning held a second costs its Force and hurts as it did, in the player's name (spent ${l.spent.toFixed(2)}, hurt ${l.hurt.toFixed(2)})`);
  ok(l.placed.length === 0 && l.lights === 0, `and places no effect and lights nothing: its two ends wait for a beam (${l.placed.join(', ') || 'none'})`);
  const d = hold('drain', true);
  ok(near(d.spent, 10 - 9) && near(d.hurt, 20) && near(d.healed, 12) && d.by.join() === 'the player' && d.knocks === 0 && d.active, `Drain held a second costs its Force, hurts and heals as it did (spent ${d.spent.toFixed(2)}, hurt ${d.hurt.toFixed(2)}, healed ${d.healed.toFixed(2)})`);
  const own = [...new Set(d.placed)].sort().join();
  ok(own === 'particles/weaken.json,particles/weaken_hit.json' && !d.placed.some((f: string) => RAY.includes(f)) && d.placed.filter((f: string) => f.endsWith('weaken.json')).length === 1, `Drain keeps its own effect on what it drains, held once, and none of its beam's ends (${own})`);
  const n = hold('lightning', false);
  ok(near(n.spent, 9) && n.hurt === 0 && n.placed.length === 0, 'with nobody ahead Lightning still costs, and hurts and places nothing');
}

// ---------------------------------------------------------------- 3. the vehicles' dust
{
  const dust = (gpu: Any): string[] => {
    const reached: string[] = [];
    methodOf(WORLD, 'emitDust')(scopeOf({ GPU: gpu }, reached)).call(watched({ dustDue: 0, dust: { update() {}, spawn() {} }, vehicles: [], air: null }, reached), 0.1);
    return reached;
  };
  await check(`no dust is thrown on WebGPU (reached: ${dust(ON).join(', ')})`, () => dust(ON).join() === 'GPU');
  await check('on WebGL it is stepped as it was', () => dust(OFF).includes('dust') && dust(OFF).includes('vehicles'));

  const make = find(WORLD, (n) => ts.isConstructorDeclaration(n) && textOf(n).includes('this.splashes.points'))[0] as ts.ConstructorDeclaration;
  const adds = [...make.body!.statements].filter((s) => /scene\.add\(/.test(textOf(s)) && /\.points\b/.test(textOf(s)));
  const inScene = (gpu: Any): string[] => {
    const got: string[] = [];
    for (const s of adds) runNode(s, scopeOf({ GPU: gpu, scene: { add: (...o: Any[]) => got.push(...o.filter((x) => typeof x === 'string')) } }, []), { dust: { points: 'dust' }, splashes: { points: 'splashes' }, sun: {}, fill: {} });
    return got.sort();
  };
  await check("neither the dust's points nor the splashes' are in the scene on WebGPU, and both are on WebGL", () => inScene(ON).join() === '' && inScene(OFF).join() === 'dust,splashes');
}

// ---------------------------------------------------------------- 4. and 5. the water's depth window, the ripples and splashes
{
  const window = (gpu: Any): number => {
    let calls = 0;
    runNode(statementWith(WORLD, 'updateWaterDepth(playerPos.x'), scopeOf({ GPU: gpu, playerPos: { x: 1, z: 2 }, updateWaterDepth: () => calls++ }, []), { waterMaterials: [{}], depthHeightAt: () => 0 });
    return calls;
  };
  await check("the water's depth window is not filled on WebGPU, and is on WebGL", () => window(ON) === 0 && window(OFF) === 1);
  const ripples = (gpu: Any): string[] => {
    const reached: string[] = [];
    methodOf(WORLD, 'emitRipples')(scopeOf({ GPU: gpu }, reached)).call(watched({ splashes: { update() {} }, waterMaterials: [] }, reached), 0.1, { x: 0, y: 0, z: 0 });
    return reached;
  };
  await check(`nobody near the water is asked for it on WebGPU (reached: ${ripples(ON).join(', ')})`, () => ripples(ON).join() === 'GPU');
  await check('on WebGL the splashes are stepped as they were', () => ripples(OFF).includes('splashes') && ripples(OFF).includes('waterMaterials'));
}

// ---------------------------------------------------------------- 6. the room's old air
{
  const air = (gpu: Any): { updates: number; room: Any } => {
    let updates = 0;
    // As `RoomAir` has it: no frame until its update has run in a room (its getter, held as text below).
    const self: Any = { roomAir: { frame: null, update: () => (updates++, (self.roomAir.frame = 'a frame')) } };
    const f: Any = { room: 'last frame' };
    runNode(statementWith(MAIN, 'this.roomAir.update(ra)'), scopeOf({ GPU: gpu, ra: {} }, []), self);
    runNode(statementWith(MAIN, 'f.room = '), scopeOf({ GPU: gpu, f }, []), self);
    return { updates, room: f.room };
  };
  await check("the room's old air is not worked out on WebGPU, and the effects are handed no room", () => air(ON).updates === 0 && air(ON).room === null);
  await check('on WebGL it is, and they are', () => air(OFF).updates === 1 && air(OFF).room === 'a frame');
  const ROOM = parse('src/world/roomAir.ts');
  await check('and the real one has no frame before its update has run: only that shows one', () => {
    const shows = find(ROOM, (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && textOf(n.left) === 'this.visible').map((n) => {
      let at: ts.Node = n;
      while (!ts.isClassElement(at)) at = at.parent;
      return textOf((at as ts.MethodDeclaration).name);
    });
    const getter = find(ROOM, (n) => ts.isGetAccessorDeclaration(n) && textOf(n.name) === 'frame')[0] as ts.GetAccessorDeclaration;
    return shows.join() === 'update' && /return this\.visible \? this\.data : null;/.test(textOf(getter)) && /private visible = false;/.test(read('src/world/roomAir.ts'));
  });
  const hook = find(MAIN, (n) => ts.isPropertyAssignment(n) && textOf(n.name) === 'roomAir' && ts.isArrowFunction(n.initializer))[0] as ts.PropertyAssignment;
  await check('the console says it is not on WebGPU, and neither lists nor moves anything there', () => {
    const at = (gpu: Any): { said: Any; asked: number } => {
      let asked = 0;
      const air = { describe: () => (asked++, { inside: null }), debug: () => (asked++, { inside: null }) };
      const f = runNode(hook.initializer, scopeOf({ GPU: gpu }, []), { roomAir: air, postfx: null }, true);
      f();
      return { said: f({ showPrisms: true }), asked };
    };
    return /not on WebGPU/.test(at(ON).said.webgpu) && at(ON).asked === 0 && 'inside' in at(OFF).said && !('webgpu' in at(OFF).said) && at(OFF).asked === 2;
  });
}

// ---------------------------------------------------------------- 7. the Graphics rows that move nothing
{
  const FS = await load('world/floraSettings.ts');
  const { FLORA } = await load('ui/floraPage.ts');
  const gpu = (webgpu: boolean): Any => ({ webgpu, rt: { chain: { knobPorted: () => true, knobWhy: () => null }, look: () => ({ rings: true }) } });
  const say = (webgpu: boolean, key: string): Any => {
    const names = { GPU: gpu(webgpu), GRASS_ROWS: FS.GRASS_ROWS, isFxSettingKey: () => false, SKY_AT_LOAD: { ours: true }, VOL_TUNE: { on: false } };
    return methodOf(MAIN, 'volKnobState')(scopeOf(names, [])).call({ settings: { farRings: false }, inWorld: false, world: { air: null }, cam: { camera: { reversedDepth: true } }, postfx: null }, key);
  };
  const rows = FLORA.knobs.map((k: Any) => k.key as string);
  const greyed = (webgpu: boolean): string => rows.filter((k: string) => !!say(webgpu, k)?.off).join(' ');
  await check(`on WebGPU the grass's and the far tree cards' rows are greyed and no other plant's (${greyed(true)})`, () => greyed(true) === 'grass grassReach grassDensity farCards farCardReach farCardsHorizon grassShadows grassTakesShadows farCardShadows');
  await check('each says "not on WebGPU yet", as the row beside them already did', () => rows.map((k: string) => say(true, k)?.off).filter(Boolean).every((w: string) => w === 'not on WebGPU yet'));
  await check('on WebGL none is', () => greyed(false) === '');
}

console.log(`${passed} passed, ${failed.length} failed`);
for (const f of failed) console.log(`  failed: ${f}`);
process.exit(failed.length ? 1 : 0);
