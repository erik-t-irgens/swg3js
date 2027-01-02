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
//  4. Whatever is ridden takes the sun's shade, said on the loaded model before any copy of it is prepared (`Garage.model`): a hull
//     and all that hangs on it, its cockpit's own frame, its paint, its clear panes, a refit's new part, another player's picture, a
//     pod put together from two, a mount and its saddle. Run here on the garage's own spawns.
//  5. A cockpit's frame is hung without its outermost shell, the faces just under the hull's own skin that face its way, and with
//     everything else it has (`cockpitShell.ts`): the garage's own spawn, over boxes.
//  6. A hull with no glass, its window a part of its painted skin: that part gives way to a clear pane, in the picture and in the
//     shadow maps alike, while somebody flies, and comes back as it was; metal never does. The pane takes the ship's paint with
//     the skin, whenever it is put on or taken off.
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
  const made = body.indexOf('panes = makePanes(model, def.id, windows);');
  const prepared = body.indexOf('if (panes.length && opts.prepare) await opts.prepare(panes.map((p) => p.standIn));');
  const painted = body.indexOf('if (paint && fit?.painted) await paint.apply(fit.paint, opts.paintWait ?? 3000);');
  const alive = body.indexOf('if (opts.alive && !opts.alive()) throw new SpawnCancelled(def.id);');
  const vehicle = body.indexOf('const v = new Vehicle(spec, model, physics, scene');
  const adopted = body.indexOf('adoptPanes(v, panes);');
  ok(spawnAt >= 0 && made > 0 && prepared > made && vehicle > prepared && adopted > vehicle, 'the spawn makes the clear panes from the hull and hands their stand-ins to its own preparation before the vehicle exists, and gives them to the vehicle after');
  const noted = body.indexOf('for (const p of panes) if (p.painted) paint?.track(p.standIn);');
  ok(noted > made && prepared > noted && painted > prepared && painted < alive, "a window painted on the skin is noted by the ship's paint while it wears its stock, before it is prepared and before the paint goes on, and the world's leaving is asked after them all");
  ok(!g.includes('collectPanes(') && /function makePanes\(model: THREE\.Object3D, id: string, windows: ReadonlySet<THREE\.BufferGeometry> \| null\): Pane\[\] \{[\s\S]*?model\.traverse\(/.test(g), 'the panes are found under the hull itself, the one place left that makes them');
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
  // A hull authored back to front, which the garage turns half round (`HULLS_FACING_BACK`): a lift's stops and the rooms' lamps, given
  // in the model's own frame, are where the turned rooms are.
  for (const id of ['roomed', 'star_destroyer']) {
    const v = await quiet(() => garage.spawn({ ...def, id }, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { prepare: note(new Map()) }));
    const lit = cells.map((c, i) => ({ ...c, lights: [{ type: 2, position: [i ? 4 : -4, 2, 1], color: [1, 1, 1], attenuation: [1, 0, 0] }] }));
    const rooms = quiet(() => ShipInterior.fromHull(v, 9.8, { cells: lit, portals: [] }));
    const out = (at: [number, number, number]): number => rooms.cellAt(rooms.rideLift({ at: new THREE.Vector3(...at) }));
    ok(out([-4, 1, 0]) === 1 && out([4, 1, 0]) === 2, `${id}: a lift's stop is in the room its doorway opens into`);
    ok(rooms.lights.length === 2 && rooms.lights.every((l: Any) => rooms.cellAt(l.pos) === l.cell), `${id}: and each lamp in its own room`);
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
    // (The dashboard stands under the glass canopy, out of the plating; the hood is a box 3 cm inside the plating's own.)
    files.frame = () => new THREE.Group().add(box('dashboard', [0.7, 0.1, 0.3], [0, 1.65, 1.6], std()), box('cushion', [0.6, 0.1, 0.6], [0, 0.8, 0.9], std()), box('hood', [1.94, 0.94, 2], [0, 1, -2], std()), point('camera', [0, 1.6, 0.9]));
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
    const inside: Any[] = [];
    v.cockpitFrame?.traverse((o: Any) => o.isMesh && inside.push(o));
    ok(own.lit.length === 0 && inside.map((o) => o.name).join() === 'dashboard,cushion,hood' && inside.every((o) => o.castShadow && o.receiveShadow), `and so does its cockpit's own frame, which casts too, so nothing of the ship is without (${own.lit.join(', ') || 'none'} left lit)`);
    ok(v.paint.custom && v.group.getObjectByName('plate').material !== (await garage.model(flyer)).scene.getObjectByName('plate').material && own.unmade.length === 0, `painted, it wears copies of its own, and every one was prepared taking the shade it is drawn with (${own.unmade.join(', ') || 'none otherwise'})`);
    // ---- 5. the frame without its outermost shell ------------------------------------------------------------------------
    // The hood lies 3 cm in from the plating on four of its sides, open toward the nose and the tail. Of its twelve triangles the
    // six of its belly and its flanks go; its two ends stay, since no skin lies over them, and so does its top, however near the
    // skin, since the pilot looks down on it. What stays is drawn over the very points the loaded frame has.
    {
      const whole = (await garage.model({ file: 'frame' })).scene;
      const tris = (o: Any): number => o.geometry.getIndex().count / 3;
      const [dash, cushion, hood] = inside;
      const loaded = whole.getObjectByName('hood');
      ok(tris(loaded) === 12 && tris(hood) === 6 && hood.geometry.getAttribute('position') === loaded.geometry.getAttribute('position'), `the faces of the frame that lie just under the hull's skin and face its way are left out, by a second index over the same points (${tris(loaded)} triangles, ${tris(hood)} hung)`);
      const n = hood.geometry.getAttribute('normal');
      const kept = [...Array(18).keys()].map((i) => hood.geometry.getIndex().getX(i));
      ok(kept.every((i) => Math.abs(n.getZ(i)) === 1 || n.getY(i) === 1) && kept.some((i) => n.getY(i) === 1), 'and what is left of it is the two ends no skin lies over and the top the pilot looks down on');
      ok(dash.geometry === whole.getObjectByName('dashboard').geometry && cushion.geometry === whole.getObjectByName('cushion').geometry, "everything else of the frame is as it was loaded, whether the pilot sees it or not: under the glass is under no skin");
      // One face at a time, put to the rule itself: a wall of skin a metre to the pilot's side, facing away from them (`WALL`),
      // or a part of it, and a face of the frame that looks the same way.
      const { outermostShell, paintedWindows } = (await load('vehicles/cockpitShell.ts')) as Any;
      const EYE = [0, 1, 1];
      /** Two triangles at `x` that face away from the pilot, over the heights `y` and the lengths `z`. */
      const wall = (x: number, [y0, y1]: number[], [z0, z1]: number[]): number[] => [x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z0, x, y1, z1, x, y0, z1];
      const WALL = wall(1, [0, 2], [0, 2]);
      const says = (f: number[], skin = WALL): number => outermostShell(f, skin, EYE)[0];
      const flat = (x: number): number[] => [x, 0.2, 0.2, x, 1.8, 0.2, x, 1, 1.8];
      /** A long panel whose one end stands at `tip`, the rest of it `deep` within the skin. */
      const panel = (tip: number, deep = 0.3): number[] => [1 - deep, 0.2, 0.2, 1 - deep, 1.8, 0.2, tip, 1, 1.8];
      const backwards = (f: number[]): number[] => [3, 4, 5, 0, 1, 2, 6, 7, 8].map((k) => f[k]);
      ok(says(flat(0.97)) === 1 && says(flat(0.97), wall(1, [0, 1.2], [0, 2])) === 1 && says(flat(0.93)) === 0, 'a face 3 cm under the skin is of the shell, one that reaches past the edge of it too; a shelf 7 cm under it is seen through a window, and stays');
      ok(says(panel(1.03)) === 1 && says(panel(1.03, 0.5)) === 1 && says(panel(0.9)) === 0, 'a side panel under the hull for most of its length goes where one end of it comes out through the skin, however deep the rest lies; drawn wholly in, it stays');
      const strip = wall(1, [0.25, 0.55], [0, 2]);
      ok(says(flat(1.01), strip) === 1 && says(flat(0.99), strip) === 0, 'so does one that comes out of a strip of skin while its corners hang over the windows beside it');
      const patch = wall(1, [0.7, 1.3], [1.5, 2]);
      ok(says(panel(1.03), patch) === 0, 'a shelf that hangs free but for the one corner that touches a piece of skin stays');
      ok(says(backwards(panel(1.03))) === 0 && says(backwards(flat(0.97))) === 0, 'and whatever is turned to the pilot stays, under the skin or out through it');
      ok(says(flat(1.12)) === 1 && says(flat(1.2)) === 0, "what stands 12 cm out of the hull has come through it, as the shelf behind a V-wing's seat does; 20 cm out it is no part of that skin");
      // The skin over a face must face its way: turned 60 degrees from it, or looking back at it, it is another part of the ship.
      const small = (x: number): number[] => [x, 0.99, 0.9, x, 1.01, 0.9, x, 1, 1.1];
      const aslope = wall(1, [0.9, 1.1], [0, 2]).map((v, i, all) => (i % 3 ? v : 1 + (all[i + 1] - 1) * Math.tan(Math.PI / 3)));
      ok(says(small(0.97)) === 1 && says(small(1.03)) === 1 && says(small(0.97), aslope) === 0 && says(small(1.03), aslope) === 0, 'skin that leans 60 degrees from a face is no shell over it, whether the face lies under it or out of it');
      const inward = wall(1, [2, 0], [0, 2]);
      ok(says(flat(0.97), inward) === 0 && says(flat(1.03), inward) === 0, 'nor is skin that looks back at the pilot');

      // Which part of a hull with no glass is its window, put to that rule itself: a cockpit open above, its floor under the eye.
      const level = (y: number, r: number, up: boolean): number[] => {
        const f = [-r, y, 1 - r, -r, y, 1 + r, r, y, 1 + r, -r, y, 1 - r, r, y, 1 + r, r, y, 1 - r];
        return up ? f : [...backwards(f.slice(0, 9)), ...backwards(f.slice(9))];
      };
      const floor = level(0.3, 1, true);
      const roof = level(1.5, 0.5, true);
      const belly = level(0.1, 0.5, false);
      const windowsOf = (...parts: number[][]): string => paintedWindows(parts, floor, EYE).join();
      ok(windowsOf(roof, belly) === 'true,false', "a part of the hull whose every face the pilot's eye meets through the frame's openings is a window; the plate behind the cockpit's floor is metal");
      ok(windowsOf([...roof, ...belly]) === 'false' && windowsOf(level(1.5, 0.5, false)) === 'false' && windowsOf(roof, level(1.2, 0.8, true)) === 'false,true', 'one part that holds both is left as it is, and so are one that looks at the pilot and one behind another');
    }
    v.setGlassClear(true);
    const boarded = read(v.group);
    ok(v.panes.length === 1 && v.group.getObjectByName('canopy').material === v.panes[0].clear && boarded.unmade.length === 0, `boarded, its canopy turns clear, prepared as it is drawn (${boarded.unmade.join(', ') || 'none otherwise'})`);
    v.setGlassClear(false);
    await quiet(() => garage.refit(v, garage.resolve(flyer, { components: { engine: 'eng_b' }, paint: { index_color_1: 5 } }), prepare));
    const refitted = read(v.group);
    ok(refitted.shaded.includes('engine_b') && !refitted.shaded.includes('engine_a') && refitted.unmade.length === 0, `refitted, its new engine takes the shade, prepared so before it was hung (${refitted.unmade.join(', ') || 'none otherwise'})`);

    // ---- 6. a window painted on the hull ----------------------------------------------------------------------------------
    // The same ship with no glass: its canopy is a part of the skin with a shader of its own, which the pilot's paint colours
    // too, open below as such a part is.
    {
      files.shut = () => {
        const hull = files.flyer();
        const bubble = box('canopy', [0.8, 0.6, 1.5], [0, 1.7, 0.9], Object.assign(std(), { name: 'bubble' }));
        const ix = [...bubble.geometry.getIndex().array];
        bubble.geometry.setIndex([...ix.slice(0, 18), ...ix.slice(24)]);
        hull.getObjectByName('canopy').removeFromParent();
        return hull.add(bubble);
      };
      const shut: Any = { ...flyer, id: 'shut', file: 'shut', fit: { ...flyer.fit, paint: { ...flyer.fit.paint, shaders: ['plating', 'bubble'] } } };
      const fitted = (n: number): Any => garage.resolve(shut, { components: {}, paint: { index_color_1: n } });
      const w = await quiet(() => garage.spawn(shut, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { fit: fitted(3), prepare }));
      const skin = w.group.getObjectByName('canopy');
      const drawn = (): string => JSON.stringify([skin.visible, skin.castShadow, skin.material.uuid, w.paintedWindows.map((q: Any) => q.pane.visible)]);
      const empty = drawn();
      ok(w.paintedWindows.length === 1 && w.paintedWindows[0].skin === skin && w.panes.length === 0 && skin.visible && skin.castShadow && !w.paintedWindows[0].pane.visible, 'a hull with no glass has the one part of its skin that closes the cockpit for its window, and stands with it solid and casting while nobody flies');
      const pane = w.paintedWindows[0].pane;
      /** Whether the skin and its pane both wear copies the ship's paint draws its picture on, the pane's still clear. */
      const alike = (ship: Any): boolean => {
        const drawnOn = ship.paint.customizer?.materialsFor('bubble') ?? [];
        const q = ship.paintedWindows[0];
        return ship.paint.custom && q.pane.material !== q.skin.material && q.pane.material.transparent && !q.pane.material.depthWrite && drawnOn.includes(q.skin.material) && drawnOn.includes(q.pane.material);
      };
      ok(alike(w) && pane.parent === skin.parent && pane.position.equals(skin.position), "its pane stands where the skin is and wears a clear copy the ship's paint colours, as the skin does");
      w.setGlassClear(true);
      ok(!skin.visible && pane.visible && !pane.castShadow && pane.receiveShadow && read(w.group).unmade.length === 0, `flown, the pane is drawn in the skin's place and nothing there casts, all prepared as it is drawn (${read(w.group).unmade.join(', ') || 'none otherwise'})`);
      ok(['plate', 'belly', 'nose'].every((n) => w.group.getObjectByName(n).visible && w.group.getObjectByName(n).castShadow), 'its metal stays, and casts');
      // What one sees past the cockpit's edge: the metal from inside, dark, for whoever looks in and never for the pilot.
      const inside = w.linings as Any[];
      const metal = ['plate', 'belly', 'nose'].map((n) => w.group.getObjectByName(n));
      const lined = (): boolean[] => inside.map((q: Any) => q.visible);
      /** A part's own shape, whatever of it is left out while somebody flies (the next part). */
      const wholeOf = (m: Any): Any => w.cockpitCuts.find((c: Any) => c.mesh === m)?.whole ?? m.geometry;
      ok(inside.length > 0 && inside.every((q: Any) => metal.some((m) => q.geometry === wholeOf(m) && q.parent === m.parent && q.position.equals(m.position)) && q.geometry !== skin.geometry && q.material.side === THREE.BackSide && !q.castShadow && q.userData.noCollider && q.userData.shared), `the metal round it has its inside drawn, dark, casting nothing and nothing to walk into (${inside.length} parts)`);
      ok(lined().every(Boolean), 'flown and seen from outside, it shows');
      w.setFromSeat(true);
      ok(!lined().some(Boolean) && pane.visible, "from the pilot's own seat it does not: they look out over the hull as before");
      w.setFromSeat(false);
      ok(lined().every(Boolean) && read(w.group).unmade.length === 0, 'and shows again from outside, prepared as it is drawn');
      w.setGlassClear(false);
      ok(drawn() === empty && !lined().some(Boolean), 'left, it stands as it did');
      ok(v.linings.length === 0, 'a hull with glass of its own has no such inside made');
      // Called up in its stock colours and painted from the seat, and put back to stock from there.
      const plain = await quiet(() => garage.spawn(shut, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { fit: fitted(0), prepare }));
      const stock = plain.paintedWindows[0].pane.material;
      ok(!plain.paint.custom && plain.ownedMaterials.includes(stock) && stock.transparent, "in its stock colours its pane is a clear copy of the skin's own, the ship's to dispose");
      plain.setGlassClear(true);
      await quiet(() => garage.refit(plain, fitted(5), prepare));
      ok(alike(plain) && read(plain.group).unmade.length === 0, `painted from the seat, the pane takes the paint with the skin, prepared as it is drawn (${read(plain.group).unmade.join(', ') || 'none otherwise'})`);
      await quiet(() => garage.refit(plain, fitted(0), prepare));
      ok(!plain.paint.custom && plain.paintedWindows[0].pane.material === stock && read(plain.group).unmade.length === 0, `put back to stock, it wears its own again (${read(plain.group).unmade.join(', ') || 'none otherwise'})`);
    }

    // ---- 7. what of the hull stands in the cockpit ------------------------------------------------------------------------
    // The same ship with a shelf of its own across the pilot's lap, over the cushion of the cockpit, and a hull one looks through.
    {
      files.shelved = () => files.flyer().add(box('shelf', [0.5, 0.02, 0.4], [0, 1.52, 1.1], std()));
      const shelved: Any = { ...flyer, id: 'shelved', file: 'shelved' };
      const s = await quiet(() => garage.spawn(shelved, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { prepare }));
      const shelf = s.group.getObjectByName('shelf');
      const tris = (o: Any): number => (o.geometry.getIndex()?.count ?? o.geometry.getAttribute('position').count) / 3;
      const whole = tris(shelf);
      const at = shelf.geometry.getAttribute('position');
      ok(s.cockpitCuts.some((c: Any) => c.mesh === shelf) && whole === 12, 'a part of the hull with faces between the pilot and their cockpit is known for one');
      s.setGlassClear(true);
      ok(tris(shelf) < whole && shelf.geometry.getAttribute('position') === at && read(s.group).unmade.length === 0, `flown, those faces are not drawn: the same points under a shorter index (${whole} triangles, ${tris(shelf)} drawn)`);
      s.setGlassClear(false);
      ok(tris(shelf) === whole, 'left, the hull is whole');
      const { inCockpit } = (await load('vehicles/cockpitShell.ts')) as Any;
      const eye = [0, 1, 0];
      /** A level patch of `r` metres round the way ahead, `y` high, drawn from above or from below. */
      const patch = (y: number, r: number, up = true, z = 0.3): number[] => { const f = [-r, y, z - r, -r, y, z + r, r, y, z + r, -r, y, z - r, r, y, z + r, r, y, z - r]; return up ? f : [3, 4, 5, 0, 1, 2, 6, 7, 8, 12, 13, 14, 9, 10, 11, 15, 16, 17].map((k) => f[k]); };
      const marks = (t: number[], frame = patch(0.2, 1), shut = false): string => inCockpit([t], frame, eye, shut)[0].join('');
      ok(marks(patch(0.6, 0.2)) === '11' && marks(patch(0.6, 0.2, false)) === '00', 'a face over the floor of the cockpit that looks at the pilot is in it; one drawn from below alone is not seen, and stays');
      ok(marks(patch(0.28, 0.2)) === '00' && marks(patch(0.1, 0.2)) === '00', 'one just over the floor is skin the floor came out through, and one under it is hidden already');
      ok(marks(patch(0.6, 0.2), patch(0.2, 0.01, true, 3)) === '00' && marks(patch(-1.4, 0.2), patch(-2, 3)) === '00', 'with nothing of the cockpit behind it a face is the ship seen past the cockpit, and two metres off it is no part of it');
      const far = patch(0.2, 0.01, true, 3);
      ok(marks(patch(0.6, 0.2), far, true) === '11' && marks(patch(0.6, 0.2, false), far, true) === '00' && marks(patch(-1.4, 0.2), far, true) === '00', 'but of a hull shut round its pilot it is a ledge hanging in the sky, and goes; not one drawn from below, nor one past the canopy');
    }
    // A hull with no room for its cockpit: drawn to its own pilot's eye alone, and the hull to every other.
    {
      const { HULLS_LINED } = (await load('vehicles/cockpitSeat.ts')) as Any;
      files['droid_fighter.glb'] = files.flyer;
      files['a_havoc_nyms.glb'] = files.flyer;
      const d = await quiet(() => garage.spawn({ ...flyer, id: 'droid', file: 'droid_fighter.glb' }, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { prepare }));
      const shown = (o: Any): boolean => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const seen = (): string => { const got = new Set<string>(); d.group.traverse((o: Any) => { if (o.isMesh && shown(o)) got.add(o.userData.cockpit ? 'cockpit' : 'hull'); }); return [...got].sort().join(); };
      const fly = (on: boolean): void => { d.onUpdate(1 / 60, d, on ? {} : null); };
      fly(true);
      const outside = seen();
      d.setFromSeat(true);
      ok(d.cockpitFrame !== null && d.eyeSeat && d.eyeSource === 'hp:camera' && outside === 'hull' && seen() === 'cockpit' && read(d.group).unmade.length === 0, `the droid fighter's cockpit is there from its own seat, with the hull out of the way, and from nowhere else (${seen()}; ${outside}), all prepared as it is drawn`);
      fly(false);
      ok(seen() === 'hull', 'and left from the seat the droid stands there by itself again');
      const h = await quiet(() => garage.spawn({ ...flyer, id: 'havoc', file: 'a_havoc_nyms.glb' }, physics, new THREE.Scene(), 0, 0, 0, 0, 'ship', undefined, { prepare }));
      const dark = (): boolean[] => h.linings.map((q: Any) => q.visible);
      h.setGlassClear(true);
      ok(HULLS_LINED.has('a_havoc_nyms.glb') && h.panes.length === 1 && dark().length === 3 && dark().every(Boolean) && read(h.group).unmade.length === 0, 'a hull one looks right through has its metal dark inside behind its glass, for whoever looks in');
      h.setFromSeat(true);
      ok(!dark().some(Boolean), 'and never from the seat');
    }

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

    // A mount: its body and its saddle, yours and another player's (your own saddle is hung after, and the world prepares it: `prepareActor`).
    files.beast = () => new THREE.Group().add(box('beast', [1, 1.5, 3], [0, 0.75, 0], std()));
    files.saddle = () => new THREE.Group().add(box('saddle', [0.5, 0.2, 0.6], [0, 0, 0], std()));
    const beast: Any = { id: 'beast', label: 'a mount', kind: 'ground', inferred: true, source: 'creature', file: 'beast', bounds: { min: [-0.5, 0, -1.5], max: [0.5, 1.5, 1.5] }, saddle: { file: 'saddle', joint: null, player: null } };
    const mount = await quiet(() => garage.spawn(beast, physics, new THREE.Scene(), 0, 0, 0, 0, 'ground', undefined, { prepare }));
    const ridden = read(mount.group);
    ok(!!mount.saddle && ridden.lit.length === 0 && ridden.shaded.join() === 'beast,saddle' && !ridden.unmade.includes('beast'), `a mount's body takes it as its saddle does, prepared so (${ridden.lit.join(', ') || 'none'} left lit)`);
    const peers = await quiet(() => garage.visualParts(beast, { prepare }));
    const theirMount = read(peers.holder);
    ok(theirMount.lit.length === 0 && theirMount.shaded.join() === 'beast,saddle' && theirMount.unmade.length === 0, `and another player's, body and saddle both prepared so (${theirMount.lit.join(', ') || 'none'} left lit)`);

    const { placeholderBike } = (await load('vehicles/speeder.ts')) as Any;
    const bike = read(placeholderBike());
    ok(bike.lit.length === 0 && bike.shaded.length === 8, 'and the stand-in bike takes it as a machine does');
  }
}

console.log(`\nwarmInPlay: ${checks} checks passed`);
