// Things drawn in play whose pipelines a draw built (CLAUDE.md: no frame waits on a shader program), each now prepared before it is
// shown as it is drawn: small fixes 2, items 1 and 2, and the ship rooms fix.
//  1. A ship's clear glass, the copy of each window pane a pilot or a crew sees through (`setGlassClear`). It was made after the
//     vehicle (`collectPanes`, after the spawn's preparation), so it reached the warm-up only through the material scan's queue,
//     and a pilot who boarded at once drew it first: two pipelines built by the draw a boarding (the world's pass and the rooms').
//     Now the garage makes the panes from the hull before the vehicle exists (`makePanes`), hands their stand-ins to the spawn's
//     own preparation, and gives them to the vehicle after (`adoptPanes`); the NPC hulls' own late preparation of them is gone.
//     Its order is read off the garage's own text.
//  2. The weather's compile (`Weather.compile`) listed its scene under whatever layers the camera came with: whatever the last
//     pass left on it, the rooms pass's and the actors' where a rooms pass came last (at or near a building), which the
//     weather's drawables (layer 0 alone) are not on, so a sweep then listed none of them and the first storm in play built its
//     batch's pipeline at its draw. Now it lists under layer 0 alone, as its pass draws (`draw`), and puts the camera's layers
//     back. Run here on the game's own class.
//  3. A ship's rooms were given their shadow flags once the ship stood (`ShipInterior`'s constructor), after its preparation, and
//     `receiveShadow` is in a WebGPU pipeline's key: every room mesh was prepared as one that takes no shadow and drawn as one that
//     does, so each boarding of a freshly spawned ship with rooms built two to eight pipelines by its draws. Now they have them
//     before anything is prepared (`shadeRooms`). Run here on the game's own garage and rooms, for the three ways rooms are made.
//  4. A machine takes the sun's shade, said on the loaded model before any copy of it is prepared (`Garage.model`): a hull and all
//     that hangs on it, its paint, its clear panes, a refit's new part, another player's picture, a pod put together from two. The
//     cockpit's frame takes none, and a mount and its saddle are as they were. Run here on the garage's own spawns.
// None of it shows that a draw then finds its pipeline made: that is the browser's (`__debug.gpu().warmUp.pipelinesMade`).
// The weather names some neighbours without an extension, so this suite registers the off-proof's loader over today's tree.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './airTrees.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const SRC = join(REPO, 'src');
/** A game file's text, its line ends as the repository keeps them (a CRLF checkout reads the same). */
const src = (p: string): string => readFileSync(join(SRC, p), 'utf8').replace(/\r\n/g, '\n');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
type Mod = Record<string, unknown>;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (p: string): Promise<Mod> => (await import(pathToFileURL(join(SRC, p)).href)) as Mod;
const THREE = (await import('three')) as typeof import('three');
const { plainFile } = await import('./listedPictures.ts');

// ---- 1. the ship's clear glass, prepared with the spawn -------------------------------------------------------------------
{
  const g = src('vehicles/garage.ts');
  const spawnAt = g.indexOf('private async finishSpawn(');
  const body = spawnAt >= 0 ? g.slice(spawnAt, g.indexOf('\n  }\n', g.indexOf('const v = new Vehicle(spec, model, physics, scene', spawnAt))) : '';
  const made = body.indexOf('panes = makePanes(model, def.id);');
  const prepared = body.indexOf('if (panes.length && opts.prepare) await opts.prepare(panes.map((p) => p.standIn));');
  const painted = body.indexOf('if (paint && fit?.painted) await paint.apply(fit.paint, opts.paintWait ?? 3000);');
  const alive = body.indexOf('if (opts.alive && !opts.alive()) throw new SpawnCancelled(def.id);');
  const vehicle = body.indexOf('const v = new Vehicle(spec, model, physics, scene');
  const adopted = body.indexOf('adoptPanes(v, panes);');
  ok(spawnAt >= 0 && made > 0 && prepared > made && vehicle > prepared && adopted > vehicle, 'the spawn makes the clear panes from the hull and hands their stand-ins to its own preparation before the vehicle exists, and gives them to the vehicle after');
  ok(painted > 0 && painted < made && prepared < alive, "the panes are copied from the glass as it stands after the paint (as they were), and the world's leaving is asked after their preparation");
  ok(!g.includes('collectPanes(') && /function makePanes\(model: THREE\.Object3D, id: string\): Pane\[\] \{[\s\S]*?model\.traverse\(/.test(g), 'the panes are found under the hull itself, the one place left that makes them');
  const catchAt = body.indexOf('} catch (err) {', prepared);
  ok(catchAt > prepared && /\} catch \(err\) \{\s*\/\/[^\n]*\n\s*if \(panes\.length\) \{\s*const clears = panes\.map\(\(p\) => p\.clear\);\s*opts\.forget\?\.\(clears\);\s*for \(const m of clears\) m\.dispose\(\);/.test(body.slice(catchAt - 2)), 'a spawn given up after the panes were made forgets and disposes their clear copies');
  ok(/function adoptPanes\(v: Vehicle, panes: readonly Pane\[\]\): void \{[\s\S]*?v\.ownedMaterials\.push\(p\.clear\);[\s\S]*?v\.panes\.push\(\{ mesh: p\.mesh, index: p\.index, solid: p\.solid, clear: p\.clear \}\);[\s\S]*?v\.group\.add\(p\.standIn\);/.test(g), "the vehicle owns each clear copy (disposed with it), swaps it in by its pane, and carries its stand-in as before");
  const mp = g.slice(g.indexOf('function makePanes('), g.indexOf('function adoptPanes('));
  ok(/const clear = mat\.clone\(\);\s*clear\.userData = \{ \.\.\.mat\.userData \};\s*clear\.transparent = true;\s*clear\.opacity = Math\.min\(mat\.transparent \? mat\.opacity : 1, CLEAR_PANE\);\s*clear\.depthWrite = false;/.test(mp) && /standIn\.visible = false;\s*standIn\.castShadow = false;\s*standIn\.layers\.enable\(ACTOR_LAYER\);/.test(mp), "the clear copy and its stand-in are made exactly as before: no look change");
  const npc = src('space/npcShips.ts');
  const w = src('world/world.ts');
  ok(!npc.includes('prepareExtras') && !npc.includes('paneStandIn') && !/prepareExtras: \(objects\) =>/.test(w) && !g.includes('paneStandIn'), "the NPC hulls' late preparation is gone with its cause: the spawn prepares their stand-ins with the hull, as a player's ship's (their glows and trails always were), and no mark is left for it to find them by");
  const spawnType = npc.slice(npc.indexOf('v = await this.deps.spawnHull('), npc.indexOf('const combat = this.deps.ships.adopt(v,'));
  ok(spawnType.length > 0 && !/await /.test(spawnType.slice('v = await this.deps.spawnHull('.length)), 'an NPC ship is adopted for combat with nothing awaited after its hull is spawned');
}

// ---- 2. the weather's compile, under layer 0 alone ------------------------------------------------------------------------
{
  const { Weather } = (await load('world/weather.ts')) as { Weather: Any };
  const { GPU } = (await load('core/gpuSwitch.ts')) as { GPU: Any };
  const scene = new THREE.Scene();
  // The weather's drawables as its particle sets make them: on layer 0 alone, hidden until they have quads.
  const batch = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  batch.visible = false;
  scene.add(batch);
  const twin = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  twin.visible = false;
  scene.add(twin);
  const weather = Object.create(Weather.prototype);
  Object.defineProperty(weather, 'scene', { value: scene });
  const camera = new THREE.PerspectiveCamera();
  // The camera as a rooms pass leaves it when it came last: the rooms' layer (1) and the actors' (31).
  const ROOMS_AND_ACTORS = (1 << 1) | (1 << 31);
  const calls: { how: string; mask: number; listed: number }[] = [];
  /** What three's own walk would take: each drawable the camera's layers see (`Object3D.layers.test`), the hidden ones made visible as the warm-up makes them. */
  const listedNow = (root: Any): number => {
    let n = 0;
    root.traverse((o: Any) => {
      if (o.isMesh && o.layers.test(camera.layers)) n++;
    });
    return n;
  };
  const renderer: Any = {
    compile(root: Any) {
      calls.push({ how: 'compile', mask: camera.layers.mask, listed: listedNow(root) });
    },
    compileAsync(root: Any) {
      calls.push({ how: 'compileAsync', mask: camera.layers.mask, listed: listedNow(root) });
      return Promise.resolve();
    },
  };
  const webgpu = GPU.webgpu;
  try {
    for (const [gpu, waitReady] of [[true, false], [false, false], [false, true]] as const) {
      GPU.webgpu = gpu;
      camera.layers.mask = ROOMS_AND_ACTORS;
      calls.length = 0;
      const p = weather.compile(renderer, camera, waitReady);
      if (p) await p;
      const c = calls[0];
      ok(calls.length === 1 && c.mask === 1 && c.listed === 2, `${gpu ? 'on WebGPU' : waitReady ? 'on WebGL, waited for' : 'on WebGL'}: the walk sees layer 0 alone, as the weather's pass draws, and takes both drawables (${JSON.stringify(calls)})`);
      ok(camera.layers.mask === ROOMS_AND_ACTORS, 'and the camera has its own layers back after');
    }
    // The cause, as the base handed it: the camera's layers as they stood took none of the weather's drawables.
    camera.layers.mask = ROOMS_AND_ACTORS;
    ok(listedNow(scene) === 0, "under the rooms' and the actors' layers three's walk takes none of the weather's drawables: what the base's sweep listed whenever a rooms pass came last");
    // A walk that throws still puts the layers back.
    GPU.webgpu = false;
    camera.layers.mask = ROOMS_AND_ACTORS;
    let threw = false;
    try {
      weather.compile({ compile() { throw new Error('a compile that failed'); } }, camera, false);
    } catch {
      threw = true;
    }
    ok(threw && camera.layers.mask === ROOMS_AND_ACTORS, 'a compile that throws leaves the camera its own layers');
    // An empty weather scene asks nothing.
    const empty = Object.create(Weather.prototype);
    Object.defineProperty(empty, 'scene', { value: new THREE.Scene() });
    calls.length = 0;
    ok(empty.compile(renderer, camera, false) === undefined && calls.length === 0, 'an empty weather scene compiles nothing, as before');
  } finally {
    GPU.webgpu = webgpu;
  }
  const w = src('world/weather.ts');
  ok(/draw\(renderer: THREE\.WebGLRenderer, camera: THREE\.PerspectiveCamera, portalView: boolean\): void \{[\s\S]*?camera\.layers\.set\(0\);\s*renderer\.render\(this\.scene, camera\);/.test(w), "the pass the compile matches still draws under layer 0 alone");
}

// ---- 3. a ship's rooms, shaded before the spawn's preparation -------------------------------------------------------------
// The game's own garage and rooms, run over a model built here in the converter's naming (its loader alone stood in for).
{
  const { Physics } = (await load('core/physics.ts')) as { Physics: Any };
  const { Garage } = (await load('vehicles/garage.ts')) as { Garage: Any };
  const { ShipInterior } = (await load('vehicles/interior.ts')) as { ShipInterior: Any };
  const { GLTFLoader } = (await import('three/examples/jsm/loaders/GLTFLoader.js')) as Any;
  const physics = await Physics.create();
  const quiet = <T>(run: () => T): T => {
    const was = { info: console.info, warn: console.warn };
    console.info = () => {};
    console.warn = () => {};
    const back = (): void => void Object.assign(console, was);
    let r: T;
    try {
      r = run();
    } catch (e) {
      back();
      throw e;
    }
    if (r instanceof Promise) return r.finally(back) as T;
    back();
    return r;
  };
  // The engines' glow is painted on a canvas, which node has none of: one that takes every call.
  const page = globalThis as Any;
  const hadDocument = page.document;
  page.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
  const box = (name: string, size: [number, number, number], at: [number, number, number], material: Any): Any => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    m.name = name;
    m.position.set(...at);
    return m;
  };
  const std = (o: Record<string, unknown> = {}, userData: Record<string, unknown> = {}): Any => Object.assign(new THREE.MeshStandardMaterial(o), { userData });
  /** A hull with two rooms (`cell:1:hall` and `cell:2:storage`), a glass wall and an invisible pane among them, each file parsed afresh as a loader's is. */
  const files: Record<string, () => Any> = {
    hull: () => {
      const s = new THREE.Group();
      const metal = std();
      const shell = box('cell:0:shell', [8, 3, 12], [0, 1.5, 0], metal);
      shell.userData.name = shell.name;
      s.add(shell);
      for (const [name, x] of [['cell:1:hall', -4], ['cell:2:storage', 4]] as const) {
        const room = new THREE.Group();
        room.name = name;
        room.userData.name = name;
        // The floor and the wall wear the shell's own material, which the garage copies for the rooms.
        room.add(box(`${name}:floor`, [6, 0.2, 8], [x, 0, 0], metal), box(`${name}:wall`, [0.2, 3, 8], [x + 3, 1.5, 0], std()));
        s.add(room);
      }
      s.children[1].add(box('glass wall', [6, 3, 0.1], [-4, 1.5, 4], std({ transparent: true, opacity: 0.4 }, { glass: true })), box('window opening', [6, 3, 0.1], [-4, 1.5, -4], std({}, { invisible: true })));
      return s;
    },
    chair: () => new THREE.Group().add(box('chair', [0.6, 1, 0.6], [0, 0.5, 0], std())),
    crate: () => new THREE.Group().add(box('crate', [1, 1, 1], [0, 0.5, 0], std())),
  };
  const loadAsync = async (url: string): Promise<Any> => plainFile(files[url.replace(/^.*\//, '')]());
  const garage: Any = Reflect.construct(Garage, ['']);
  garage.loader = { loadAsync };
  const cells = [1, 2].map((index) => ({ index, name: index === 1 ? 'hall' : 'storage', bounds: { min: [0, 0, 0], max: [1, 1, 1] } }));
  const { furniturePassable } = (await load('vehicles/shipAssembly.ts')) as { furniturePassable: (f: Any) => boolean };
  const piece = (file: string, template: string, x: number): Any => ({ file, template, cell: 1, place: [x, 0.1, 0], turn: [1, 0, 0, 0] });
  const chair = piece('chair', 'object/tangible/furniture/all/shared_frn_all_chair_s01.iff', -4);
  const crate = piece('crate', 'object/tangible/furniture/all/shared_frn_all_crate_s01.iff', -5);
  ok(furniturePassable(chair) && !furniturePassable(crate), 'the two pieces of furniture are a passable one and a solid one');
  const def: Any = { id: 'roomed', label: 'a roomed hull', kind: 'ship', inferred: false, source: 'ship', file: 'hull', cells, furniture: [chair, crate], cockpit: null, interior: null };

  /** What three keys a drawable by that the rooms once changed after the preparation, by mesh. */
  type Flags = Map<string, string>;
  const flagsOf = (m: Any): string => `${m.castShadow ? 'casts' : 'casts nothing'}, ${m.receiveShadow ? 'receives' : 'receives nothing'}, ${(Array.isArray(m.material) ? m.material : [m.material]).map((x: Any) => x.uuid).join('+')}`;
  const note = (into: Flags) => async (roots: Any[]): Promise<void> => {
    for (const r of roots) r.traverse((o: Any) => o.isMesh && into.set(o.uuid, flagsOf(o)));
  };
  /** Every room mesh a frame would draw once somebody is aboard, that was not prepared as it is drawn. */
  const strays = (root: Any, prepared: Flags): { drawn: number; stray: string[] } => {
    const stray: string[] = [];
    let drawn = 0;
    root.traverseVisible((o: Any) => {
      if (!o.isMesh || /shell/.test(o.name)) return;
      drawn++;
      if (prepared.get(o.uuid) !== flagsOf(o)) stray.push(`${o.name}: prepared ${prepared.get(o.uuid)?.split(', ').slice(0, 2).join(', ') ?? 'never'}, drawn ${flagsOf(o).split(', ').slice(0, 2).join(', ')}`);
    });
    return { drawn, stray };
  };
  const look = (root: Any): Record<string, string> => {
    const out: Record<string, string> = {};
    root.traverse((o: Any) => {
      if (o.isMesh && !/shell/.test(o.name)) out[o.name] = `${o.castShadow ? 'casts' : 'casts nothing'}, ${o.receiveShadow ? 'receives' : 'receives nothing'}`;
    });
    return out;
  };
  // As the rooms have always been drawn: every wall, the glass among them, casts and receives; an opening casts nothing; a seat keeps what the garage gave it (`shadeRooms` passes it by), which is now a machine's: it takes the shade too.
  const WANT: Record<string, string> = { 'cell:1:hall:floor': 'casts, receives', 'cell:1:hall:wall': 'casts, receives', 'cell:2:storage:floor': 'casts, receives', 'cell:2:storage:wall': 'casts, receives', 'glass wall': 'casts, receives', 'window opening': 'casts nothing, receives', crate: 'casts, receives', chair: 'casts, receives' };
  const sorted = (r: Record<string, string>): string => JSON.stringify(Object.entries(r).sort());

  // A ship of the player's own: the spawn, then its rooms, then somebody aboard.
  {
    const prepared: Flags = new Map();
    const v = await quiet(() => garage.spawn(def, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { prepare: note(prepared) }));
    const rooms = quiet(() => ShipInterior.fromHull(v, 9.8, { cells, portals: [] }));
    const hidden = strays(v.group, prepared);
    ok(rooms && hidden.drawn === 0, 'a spawned ship stands with its rooms hidden');
    rooms.reveal(true);
    const s = strays(v.group, prepared);
    ok(s.drawn === 7 && s.stray.length === 0, `every one of a ship's room meshes drawn at a boarding is drawn as the spawn prepared it (${s.drawn} drawn; ${s.stray.join('; ') || 'none otherwise'})`);
    ok(sorted(look(v.group)) === sorted(WANT), `and casts and receives as the rooms always have: no look change (${JSON.stringify(look(v.group))})`);
  }
  // Another player's: the picture prepared, its rooms copied off it and prepared, then made a place.
  {
    const prepared: Flags = new Map();
    const picture = await quiet(() => garage.visualParts(def, { prepare: note(prepared) }));
    const host: Any = { group: new THREE.Group(), spec: { label: 'theirs' }, cockpit: null, eyeSource: '', occupied: false, setGlassClear() {} };
    const copy = garage.visualRooms(picture.holder);
    host.group.add(copy);
    await note(prepared)([copy]);
    const rooms = quiet(() => ShipInterior.fromHull(host, 9.8, { cells, portals: [] }));
    copy.visible = true;
    rooms.reveal(true);
    const s = strays(host.group, prepared);
    ok(s.drawn === 7 && s.stray.length === 0, `and so are the rooms of a ship another player flies (${s.drawn} drawn; ${s.stray.join('; ') || 'none otherwise'})`);
    ok(sorted(look(host.group)) === sorted(WANT), 'casting and receiving alike');
  }
  // Rooms that are a model of their own, whose meshes need name no cell.
  {
    const prepared: Flags = new Map();
    const host: Any = { group: new THREE.Group(), spec: { label: 'its own model' }, cockpit: null, eyeSource: '', occupied: false, setGlassClear() {} };
    const was = GLTFLoader.prototype.loadAsync;
    files.rooms = () => new THREE.Group().add(box('floor', [6, 0.2, 8], [0, 0, 0], std()), box('wall', [0.2, 3, 8], [3, 1.5, 0], std()), box('opening', [6, 3, 0.1], [0, 1.5, 4], std({}, { invisible: true })));
    try {
      GLTFLoader.prototype.loadAsync = loadAsync;
      await quiet(() => ShipInterior.load(host, 'rooms', { cells: [] }, 9.8, { prepare: note(prepared) }));
    } finally {
      GLTFLoader.prototype.loadAsync = was;
    }
    const s = strays(host.group, prepared);
    ok(s.drawn === 2 && s.stray.length === 0, `and so are rooms loaded as a model of their own (${s.drawn} drawn; ${s.stray.join('; ') || 'none otherwise'})`);
    ok(sorted(look(host.group)) === sorted({ floor: 'casts, receives', wall: 'casts, receives', opening: 'casts nothing, receives' }), 'casting and receiving alike');
  }

  // ---- 4. a machine takes the sun's shade, said before anything of it is prepared ------------------------------------------
  {
    const point = (name: string, at: [number, number, number]): Any => {
      const o = new THREE.Object3D();
      o.name = `hp${name}`;
      o.userData.name = `hp:${name}`;
      o.position.set(...at);
      return o;
    };
    // A ship of boxes: three plates wearing the shader its paint colours, a glass canopy, a wing, one of two engines by its fit, a cockpit's frame.
    files.flyer = () => {
      const paint = Object.assign(std(), { name: 'plating' });
      return new THREE.Group().add(box('plate', [2, 1, 9], [0, 1, 0], paint), box('belly', [2, 0.3, 7], [0, 0.4, 0], paint), box('nose', [1, 0.6, 2], [0, 1, 5], paint), box('canopy', [0.8, 0.5, 1.5], [0, 1.7, 1], std({ transparent: true, opacity: 0.5 }, { glass: true })), point('engine1', [0, 1, -4.5]));
    };
    files.wing = () => new THREE.Group().add(box('wing', [5, 0.1, 2], [3, 1, -2], std()));
    for (const e of ['engine_a', 'engine_b']) files[e] = () => new THREE.Group().add(box(e, [0.8, 0.8, 2], [0, 0, 0], std()));
    files.frame = () => new THREE.Group().add(box('dashboard', [0.7, 0.1, 0.3], [0, 1.4, 1.6], std()), box('cushion', [0.6, 0.1, 0.6], [0, 0.8, 0.9], std()), point('camera', [0, 1.6, 0.9]));
    garage.components.push(...['a', 'b'].map((k) => ({ name: `eng_${k}`, type: 'engine', compat: 'eng', label: k, template: '' })));
    garage.components.forEach((c: Any, i: number) => garage.componentByName.set(c.name, i));
    const flyer: Any = {
      id: 'flyer', label: 'a ship of boxes', kind: 'ship', inferred: false, source: 'ship', file: 'flyer', interior: null, cockpit: { file: 'frame' }, thrusters: [],
      attachments: [{ kind: 'wing', file: 'wing', parent: null, hardpoint: null, turn: { angle: 20, time: 1 } }],
      fit: { chassis: 'boxes', droid: 'computer', slots: [{ slot: 'engine', compat: ['eng'], stock: 'eng_a', looks: ['a', 'b'].map((k, i) => ({ parts: [{ file: `engine_${k}`, hardpoint: 'engine1', template: '' }], components: [i] })) }], paint: { shaders: ['plating'], variables: [{ name: 'index_color_1', kind: 'palette', size: 8, default: 0 }] } },
    };
    /** What a drawing finds its pipeline by that a hull's flags and paint move: each material it wears, and whether it takes shade. */
    const keysOf = (m: Any): string[] => (Array.isArray(m.material) ? m.material : [m.material]).map((x: Any) => `${x.uuid} ${m.receiveShadow ? 'shaded' : 'lit'}`);
    const made = new Set<string>();
    const prepare = async (roots: Any[]): Promise<void> => {
      for (const r of roots) r.traverse((o: Any) => o.isMesh && keysOf(o).forEach((k) => made.add(k)));
    };
    const solid = (o: Any): boolean => !!o.isMesh && o.material.isMeshStandardMaterial === true;
    /** Each solid mesh under a root by its word (`shaded` or `lit`), and those not prepared as they stand now. */
    const read = (root: Any): { shaded: string[]; lit: string[]; unmade: string[] } => {
      const r = { shaded: [] as string[], lit: [] as string[], unmade: [] as string[] };
      root.traverse((o: Any) => {
        if (!solid(o)) return;
        (o.receiveShadow ? r.shaded : r.lit).push(o.name);
        if (!keysOf(o).every((k) => made.has(k))) r.unmade.push(o.name);
      });
      return r;
    };
    const painted = garage.resolve(flyer, { components: {}, paint: { index_color_1: 3 } });
    ok(painted.painted && painted.components.engine === 'eng_a', 'the fit is a painted one, on its stock engine');

    const v = await quiet(() => garage.spawn(flyer, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { fit: painted, prepare }));
    const own = read(v.group);
    ok(['plate', 'belly', 'nose', 'canopy', 'wing', 'engine_a'].every((n) => own.shaded.includes(n)), `a ship's hull, its glass, its wing and its engine all take the sun's shade (${own.shaded.join(', ')})`);
    ok(!!v.cockpitFrame && own.lit.join() === 'dashboard,cushion', `its cockpit's own frame takes none, and nothing else of the ship is without (${own.lit.join(', ')})`);
    ok(v.paint.custom && v.group.getObjectByName('plate').material !== (await garage.model(flyer)).scene.getObjectByName('plate').material && own.unmade.length === 0, `painted, it wears copies of its own, and every one was prepared taking the shade it is drawn with (${own.unmade.join(', ') || 'none otherwise'})`);
    v.setGlassClear(true);
    const boarded = read(v.group);
    ok(v.panes.length === 1 && v.group.getObjectByName('canopy').material === v.panes[0].clear && boarded.unmade.length === 0, `boarded, its canopy turns clear, prepared as it is drawn (${boarded.unmade.join(', ') || 'none otherwise'})`);
    v.setGlassClear(false);
    await quiet(() => garage.refit(v, garage.resolve(flyer, { components: { engine: 'eng_b' }, paint: { index_color_1: 5 } }), prepare));
    const refitted = read(v.group);
    ok(refitted.shaded.includes('engine_b') && !refitted.shaded.includes('engine_a') && refitted.unmade.length === 0, `refitted, its new engine takes the shade, prepared so before it was hung (${refitted.unmade.join(', ') || 'none otherwise'})`);

    const theirs = await quiet(() => garage.visualParts(flyer, { fit: painted, prepare }));
    const seen = read(theirs.holder);
    ok(seen.shaded.length === 6 && seen.lit.length === 0 && theirs.paint.custom && seen.unmade.length === 0, `another player's ship, painted, takes it whole, prepared so (${seen.shaded.join(', ')})`);

    // A pod put together from two: the engines' meshes are made again, on the cockpit's skeleton.
    const { madeUpPod } = (await import('./podFixtures.ts')) as Any;
    const { POD_COCKPIT_JOINT: C } = (await load('vehicles/podSeat.ts')) as Any;
    const tri = (joint: string, x: number, z: number): Any => ({ joints: [joint, joint, joint], corners: [[x, 1, z], [x + 1, 1, z], [x, 2, z + 0.5]] });
    const pods = ['pod_a', 'pod_b'].map((id) => ({ id, label: id, kind: 'podracer', inferred: false, source: 'gallery', skeletal: true, file: id }));
    for (const p of pods) files[p.id] = () => madeUpPod({ triangles: [tri(C, 0, -8), tri('lft_engine', 3, 2), tri('rght_engine', -3, 2)], points: [], materials: [std()] }).scene;
    garage.vehicles.push(...pods);
    const pod = await quiet(() => garage.visualParts(garage.hybrid('pod_a', 'pod_b', true), { prepare }));
    const both = read(pod.holder);
    ok(both.shaded.length === 2 && both.lit.length === 0 && both.unmade.length === 0, `a pod with another's engines takes it on both halves (${both.shaded.join(', ')})`);

    // A mount: its body and its saddle as they were, taking none here (the saddle is hung after, and the world shades and prepares it: `prepareActor`).
    files.beast = () => new THREE.Group().add(box('beast', [1, 1.5, 3], [0, 0.75, 0], std()));
    files.saddle = () => new THREE.Group().add(box('saddle', [0.5, 0.2, 0.6], [0, 0, 0], std()));
    const mount = await quiet(() => garage.spawn({ id: 'beast', label: 'a mount', kind: 'ground', inferred: true, source: 'creature', file: 'beast', bounds: { min: [-0.5, 0, -1.5], max: [0.5, 1.5, 1.5] }, saddle: { file: 'saddle', joint: null, player: null } }, physics, new THREE.Scene(), 0, 0, 0, 0, 'ground', undefined, { prepare }));
    const ridden = read(mount.group);
    ok(!!mount.saddle && ridden.shaded.length === 0 && ridden.lit.join() === 'beast,saddle' && !ridden.unmade.includes('beast'), `a mount and its saddle are made as they were, taking none (${ridden.lit.join(', ')})`);

    const { placeholderBike } = (await load('vehicles/speeder.ts')) as Any;
    const bike = read(placeholderBike().model);
    ok(bike.lit.length === 0 && bike.shaded.length === 8, 'and the stand-in bike takes it as a machine does');
  }
  page.document = hadDocument;
}

console.log(`\nwarmInPlay: ${checks} checks passed`);
