// Whoever wears a picture of the game's one list (`src/world/sharedImages.ts`) gives it back as they go: the list holds its
// textures itself, so a wearer that forgets keeps them on the card for the page's life. Every wearer that is no pack is driven
// here through the game's own code and three's own loader, over GLBs written here: a dressed character and the rig round it, a
// single model, another player's figure, a fighter, the dresser's figure and a doll in a window, a ship's rooms, the garage's and
// the rack's models, a creature, the gallery's mannequins and the select screen's places.
//
// Held: all of them wear the one texture of a picture they share, a world's pack with them; a wearer that goes, goes alone; one
// that lands after its owner went, or whose load fails half way, leaves nothing; giving back twice counts once; a window goes on
// drawing a figure the world let go of; and with the last wearer gone the list is empty, but for the garage's and the rack's
// models, which stand loaded for the page's life.
//   node tools/swg/tests/wornPictures.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './airTrees.ts';
import { buildGlb } from '../sceneglb.mjs';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ---- The page: its files, its decoder and as much of a document as a label asks for ----------------------------------------

const SITE = 'http://worn-pictures.test/';
const SRC = join(REPO, 'src');
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
// The page's address, which the build writes into the game's text and the creatures' loader reads.
register(`data:text/javascript,${encodeURIComponent(`export async function load(url, context, next) {
  const m = await next(url, context);
  return url.endsWith('.ts') && typeof m.source === 'string' ? { ...m, source: m.source.replaceAll('import.meta.env.BASE_URL', ${JSON.stringify(JSON.stringify(SITE))}) } : m;
}`)}`);
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);

const site = new Map<string, Buffer | string>();
/** Files whose answer waits until this is called, by address. */
const gates = new Map<string, { wait: Promise<void>; open: () => void }>();
const holdUp = (file: string): (() => void) => {
  let open = (): void => {};
  gates.set(file, { wait: new Promise((r) => (open = r)), open: () => open() });
  return () => {
    gates.delete(file);
    open();
  };
};
const page = globalThis as Any;
page.self ??= globalThis;
page.ProgressEvent ??= class extends Event {
  constructor(type: string, init: Record<string, unknown> = {}) {
    super(type);
    Object.assign(this, init);
  }
};
const realFetch = globalThis.fetch;
const RealRequest = globalThis.Request;
page.Request = class extends RealRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === 'string' ? new URL(input, SITE).href : input, init);
  }
};
page.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, SITE).href;
  if (url.startsWith('blob:')) return realFetch(input, init);
  const file = url.slice(SITE.length);
  await gates.get(file)?.wait;
  const body = site.get(file);
  if (body === undefined) return new Response('missing', { status: 404, headers: { 'content-type': 'text/plain' } });
  return typeof body === 'string' ? new Response(body, { headers: { 'content-type': 'application/json' } }) : new Response(new Uint8Array(body), { headers: { 'content-type': 'model/gltf-binary' } });
};
/** Every decoded copy made, and whether it was closed. */
const decodedCopies: { width: number; height: number; open: boolean; close(): void }[] = [];
page.createImageBitmap = async () => {
  const b = { width: 256, height: 256, open: true, close: () => void (b.open = false) };
  decodedCopies.push(b);
  return b;
};
/** A canvas that takes every call: a label's text, a glow's circle. */
const brush: Any = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 40 }) : () => brush), set: () => true });
page.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => brush }) };

// ---- The files -------------------------------------------------------------------------------------------------------------

/** A picture's bytes, told apart by its number. */
const picture = (seed: number): Buffer => Buffer.from(Array.from({ length: 256 }, (_, i) => (i * 31 + seed * 97) & 255));
/** The plate every wearer here has a copy of. */
const PLATE = 1;

/**
 * A model of one skinned triangle on two joints, a primitive a picture, each wearing its own as its colour, with `clips` that turn
 * the first joint. `broken`: its triangle's places lie outside the file, so it will not load once its pictures were asked for.
 */
function model(pictures: number[], clips: string[] = [], broken = false): Buffer {
  const f32 = (...a: number[]): Buffer => Buffer.from(new Float32Array(a).buffer);
  const parts = [f32(0, 0, 0, 1, 0, 0, 0, 1, 0), f32(0, 0, 1, 0, 0, 1), Buffer.from(new Uint16Array([1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]).buffer), f32(1, 0, 0, 0, 0.5, 0.5, 0, 0, 1, 0, 0, 0), f32(0, 1), f32(0, 0, 0, 1, 0, 0, 0, 1), ...pictures.map(picture)];
  const bufferViews: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  let off = 0;
  for (const p of parts) {
    bufferViews.push({ buffer: 0, byteOffset: off, byteLength: p.length });
    off += p.length;
  }
  return buildGlb(
    {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: pictures.length ? [0, 1] : [1] }],
      nodes: [pictures.length ? { mesh: 0, skin: 0, name: 'body' } : { name: 'nothing' }, { name: 'root', children: [2] }, { name: 'spine', translation: [0, 1, 0] }],
      ...(pictures.length
        ? {
            meshes: [{ name: 'body', primitives: pictures.map((_, material) => ({ attributes: { POSITION: broken ? 9 : 0, TEXCOORD_0: 1, JOINTS_0: 2, WEIGHTS_0: 3 }, material })) }],
            skins: [{ joints: [1, 2] }],
            materials: pictures.map((n, index) => ({ name: `wears_${n}`, pbrMetallicRoughness: { baseColorTexture: { index } } })),
            textures: pictures.map((_, source) => ({ source })),
            images: pictures.map((n, i) => ({ bufferView: 6 + i, mimeType: 'image/png', name: `picture_${n}` })),
          }
        : {}),
      ...(clips.length ? { animations: clips.map((name) => ({ name, samplers: [{ input: 4, output: 5 }], channels: [{ sampler: 0, target: { node: 1, path: 'rotation' } }] })) } : {}),
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
        { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
        { bufferView: 2, componentType: 5123, count: 3, type: 'VEC4' },
        { bufferView: 3, componentType: 5126, count: 3, type: 'VEC4' },
        { bufferView: 4, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
        { bufferView: 5, componentType: 5126, count: 2, type: 'VEC4' },
      ],
      bufferViews,
      buffers: [{ byteLength: off }],
    },
    Buffer.concat(parts),
  );
}
const part = (name: string, body: boolean) => ({ name, file: `${name}.glb`, body, occlusionLayer: body ? 0 : 1, occludes: [], triangles: 1, morphs: [] });
/** A body folder: its parts, the clips of its rig file. */
const body = (id: string, parts: Record<string, { pictures: number[]; body?: boolean; broken?: boolean }>, clips: string[]): void => {
  const dir = `assets-private/characters/${id}/`;
  site.set(`${dir}parts.json`, JSON.stringify({ id, skeleton: 'made', rig: { file: 'rig.glb', joints: 2, clips: clips.length }, joints: 2, parts: Object.entries(parts).map(([n, p]) => part(n, p.body !== false)) }));
  site.set(`${dir}rig.glb`, model([], clips));
  for (const [n, p] of Object.entries(parts)) site.set(`${dir}${n}.glb`, model(p.pictures, [], p.broken));
};
const WALKS = ['idle', 'walk', 'run'];
// Two species whose bodies wear the plate and a skin of their own, and a vest one of them may put on; one that has no walk, one
// whose second part will not load.
body('made', { torso: { pictures: [PLATE, 2] }, vest: { pictures: [3, PLATE], body: false } }, WALKS);
body('other', { frame: { pictures: [PLATE, 4] } }, WALKS);
body('lame', { torso: { pictures: [PLATE, 5] } }, ['idle']);
body('torn', { torso: { pictures: [PLATE, 6] }, rest: { pictures: [PLATE, 7], broken: true } }, WALKS);
site.set('assets-private/player/manifest.json', JSON.stringify({ players: [{ id: 'single', file: 'player/single.glb' }] }));
site.set('assets-private/player/single.glb', model([PLATE, 8], WALKS));
site.set('assets-private/creatures/manifest.json', JSON.stringify({ creatures: [{ id: 'made_beast', file: 'creatures/beast.glb' }] }));
site.set('assets-private/creatures/beast.glb', model([PLATE, 9], ['idle']));
site.set('assets-private/gallery/rig.glb', model([PLATE, 10], ['wave']));
site.set('assets-private/ships/rooms.glb', model([PLATE, 11]));
site.set('assets-private/gallery/hull.glb', model([PLATE, 12]));
site.set('assets-private/weapons/blade.glb', model([PLATE, 13]));
site.set('assets-private/scenes/hall.json', JSON.stringify({ instances: ['a/wall', 'a/lamp', 'a/none'].map((m) => ({ m, p: [0, 0, 0], q: [1, 0, 0, 0] })) }));
site.set('assets-private/scenes/yard.json', JSON.stringify({ instances: [{ m: 'a/wall', p: [0, 0, 0], q: [1, 0, 0, 0] }] }));
site.set('assets-private/scenes/models/a/wall.glb', model([PLATE, 14]));
site.set('assets-private/scenes/models/a/lamp.glb', model([15]));
site.set('assets-private/world/manifest.json', JSON.stringify({ planet: 'world', categories: { props: [{ id: 'wall', file: 'wall.glb', bounds: { min: [0, 0, 0], max: [1, 1, 0] } }] } }));
site.set('assets-private/world/wall.glb', model([PLATE, 16]));

// ---- The game --------------------------------------------------------------------------------------------------------------

const THREE = (await import('three')) as typeof import('three');
const { sharedImages } = (await load('world/sharedImages.ts')) as { sharedImages: Any };
// Loaded behind the loaders above, so the list it reads is the game's here.
const { listEmpty } = await import('./listedPictures.ts');
const { AssetPack } = await load('world/assetPack.ts');
const { Character } = await load('player/character.ts');
const { loadPlayerRig } = await load('player/rig.ts');
const { RemotePlayers } = await load('net/remotePlayers.ts');
const { Npc } = await load('world/npcs.ts');
const { DresserUi } = await load('ui/dresserUi.ts');
const { CharacterPreview } = await load('ui/characterPreview.ts');
const { ShipInterior } = await load('vehicles/interior.ts');
const { Garage } = await load('vehicles/garage.ts');
const { WeaponCatalogue } = await load('player/weapons.ts');
const { CreatureManager, loadCreatureModel } = await load('world/creatures.ts');
const { Gallery } = await load('world/gallery.ts');
const { buildPlace, disposePlace } = await load('world/sceneWorld.ts');
const { Physics } = await load('core/physics.ts');
const physics = await Physics.create();

/** What a rig, a manager and a gallery say as they load is not this suite's; what goes wrong with one is kept. */
const said: string[] = [];
const spoken = { info: console.info, warn: console.warn, error: console.error };
console.info = () => {};
console.warn = (...x: unknown[]) => {
  // One triangle has no floor for a boarder to stand on, which the rooms say.
  if (!/no clear floor/.test(String(x[0]))) said.push(x.map((v) => (v instanceof Error ? `${v.message}\n${v.stack}` : String(v))).join(' '));
};
console.error = console.warn;

/** The textures a figure or a model wears as its colours, by picture. */
const wornBy = (root: Any): Map<string, Any> => {
  const out = new Map<string, Any>();
  root.traverse((o: Any) => {
    if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.map) out.set(m.map.name, m.map);
  });
  return out;
};
const plateOf = (root: Any): Any => wornBy(root).get(`picture_${PLATE}`);
const count = (): { worn: number; wearers: number } => ({ worn: sharedImages.pictures.worn, wearers: sharedImages.pictures.wearers });
const stands = (worn: number, wearers: number): boolean => sharedImages.pictures.worn === worn && sharedImages.pictures.wearers === wearers;
const now = (): string => `${sharedImages.pictures.worn} pictures, ${sharedImages.pictures.wearers} wearers`;
/** Nothing on the list, and every decoded copy closed. */
const empty = (): boolean => listEmpty() && decodedCopies.every((b) => !b.open);
const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
/** Until something that answers nobody has come to pass. */
const until = async (what: string, done: () => boolean): Promise<void> => {
  for (let i = 0; i < 2000; i++) {
    if (done()) return;
    await settled();
  }
  throw new Error(`never came to pass: ${what} (${now()}; ${said.join(' | ')})`);
};

try {
  // ---- 1. A dressed character ------------------------------------------------------------------------------------------------
  {
    const bare = { skipRig: true };
    const a = await Character.load(SITE, 'made', [], bare);
    ok(stands(2, 2) && a.group.children.length > 0, `a body's pictures are on the list (${now()})`);
    const b = await Character.load(SITE, 'made', [], bare);
    ok(stands(2, 4) && plateOf(a.group) === plateOf(b.group) && decodedCopies.length === 2, `a second of the same body wears the same ones, decoded once (${now()})`);
    await a.wear('vest');
    ok(stands(3, 6) && a.pictures.tally.worn === 3, `a piece put on brings its own and wears the plate the body wears, one figure counting it twice for its two files (${now()})`);
    a.remove('vest');
    ok(stands(3, 6), 'a piece taken off stays loaded, and its pictures with it');
    let gone = 0;
    wornBy(a.group).get('picture_3').addEventListener('dispose', () => gone++);
    plateOf(b.group).addEventListener('dispose', () => (gone += 100));
    a.letGo();
    ok(stands(2, 2) && gone === 1, `one leaves: what only they wore goes, the other keeps theirs (${now()})`);
    a.letGo();
    ok(stands(2, 2), 'let go a second time, nothing more is given back');
    const open = holdUp('assets-private/characters/made/vest.glb');
    const putting = b.wear('vest');
    b.letGo();
    open();
    await putting;
    ok(gone === 101 && empty(), `a piece that lands after its wearer left keeps nothing (${now()})`);
    const why = await Character.load(SITE, 'torn', [], bare).then(() => null, (e: unknown) => e);
    await settled();
    ok(!!why && empty(), `a body one part of which will not load leaves none of its others' pictures (${now()})`);
  }

  // ---- 2. The rig round it, and the single model -----------------------------------------------------------------------------
  {
    const rig = await loadPlayerRig(SITE, 'made');
    ok(rig.character !== null && stands(2, 2), `a player's rig is a character of parts (${now()})`);
    rig.letGo();
    ok(empty(), 'the rig let go, its character is');
    // A body with no walk is refused after it loaded, and the single model stands in its place.
    const one = await loadPlayerRig(SITE, 'lame');
    ok(one.character === null && [...wornBy(one.root).keys()].join() === `picture_${PLATE},picture_8` && stands(2, 2), `a body whose rig cannot walk is given back as the single model takes its place, on the list itself (${now()})`);
    one.letGo();
    one.letGo();
    ok(empty(), 'and that is given back as it goes');
  }

  // ---- 3. Another player's figure --------------------------------------------------------------------------------------------
  {
    const peers = new RemotePlayers(new THREE.Scene(), SITE, async () => null);
    peers.setWorld('naboo', undefined);
    const hello = (species: string) => ({ name: 'A', species, class: 'jedi', planet: 'naboo' });
    const rigOf = (id: number): Any => peers.remotes.get(id)?.rig ?? null;
    peers.add(1, hello('made'));
    peers.add(2, hello('made'));
    await until('two peers stand', () => rigOf(1)?.root.visible && rigOf(2)?.root.visible);
    ok(stands(2, 4) && plateOf(rigOf(1).root) === plateOf(rigOf(2).root), `two players of a species wear one set (${now()})`);
    peers.hello(1, hello('other'));
    await until('the first is of the other species', () => rigOf(1)?.character?.manifest.id === 'other' && rigOf(1).root.visible);
    ok(stands(3, 4) && peers.remotes.get(1).group.children.filter((o: Any) => !o.isSprite).length === 1, `one changes species: the old figure is given back, and the plate is still one (${now()})`);
    // There and back while both are loading: two of the first species land, and one stands.
    const [openOther, openMade] = [holdUp('assets-private/characters/other/frame.glb'), holdUp('assets-private/characters/made/torso.glb')];
    peers.hello(1, hello('made'));
    peers.hello(1, hello('other'));
    peers.hello(1, hello('made'));
    openMade();
    openOther();
    await until('they stand as the first species again', () => rigOf(1)?.root.visible === true && !gates.size && stands(2, 4));
    for (let i = 0; i < 20; i++) await settled();
    ok(stands(2, 4) && peers.remotes.get(1).group.children.filter((o: Any) => !o.isSprite).length === 1, `there and back in one breath: one figure stands, and the others are given back (${now()})`);
    const openLate = holdUp('assets-private/characters/made/torso.glb');
    peers.add(3, hello('made'));
    await settled();
    peers.remove(3);
    peers.remove(2);
    openLate();
    for (let i = 0; i < 20; i++) await settled();
    ok(stands(2, 2), `a player who left before their figure came leaves nothing, nor does one who had stood (${now()})`);
    peers.remove(1);
    ok(empty(), 'the last of them gone, nothing is worn');
  }

  // ---- 4. A fighter ----------------------------------------------------------------------------------------------------------
  {
    await Npc.prototype.dress.call({ species: 'made', dead: true }, SITE, {});
    ok(empty(), 'a fighter that fell before its figure came leaves nothing');
    const rig = await loadPlayerRig(SITE, 'made');
    const world = { removeRigidBody() {}, removeCharacterController() {}, removeCollider() {} };
    const fighter = { roomJob: {}, shared: 0, ragdoll: null, dead: true, memory: new Map(), physics: { world }, group: new THREE.Group(), rig, blade: null };
    const held = count().wearers;
    Npc.prototype.dispose.call(fighter, new THREE.Scene());
    ok(held === 2 && empty(), 'and one taken away gives its figure back');
  }

  // ---- 5. The dresser's figure, and a doll ----------------------------------------------------------------------------------
  /** A doll with no renderer of its own: what it copies and holds, without what it draws with. */
  const doll = (): Any => Object.assign(Object.create(CharacterPreview.prototype), { model: null, pictures: null, waiters: [], pairs: [], source: null, pivot: new THREE.Group(), framed: true, distance: 3, stop() {} });
  {
    const host = { baseUrl: SITE, redraw() {}, say() {}, catalogue: () => null };
    const dresser: Any = new DresserUi(host);
    await dresser.build('made', null);
    ok(dresser.figure?.manifest.id === 'made' && stands(2, 2), `the dresser's figure wears the list's pictures (${now()})`);
    const world = await Character.load(SITE, 'made', [], { skipRig: true });
    let gone = 0;
    for (const t of wornBy(world.group).values()) t.addEventListener('dispose', () => gone++);
    const shown = doll();
    dresser.doll = Object.assign(shown, { reframe() {}, setLight() {} });
    await dresser.build('other', null);
    ok(gone === 0 && stands(3, 6) && dresser.figure.manifest.id === 'other', `another figure dressed, the last is given back and the person in the world still has every picture (${now()})`);
    world.letGo();
    ok(gone === 1 && stands(2, 4), `who takes theirs as they go (${now()})`);
    // Two builds at once: the one overtaken is given back.
    await Promise.all([dresser.build('made', null), dresser.build('other', null)]);
    ok(dresser.figure.manifest.id === 'other' && stands(2, 4), `a build overtaken by another leaves nothing (${now()})`);
    dresser.figure.letGo();
    ok(stands(2, 2) && plateOf(shown.model) !== undefined && sharedImages.owns(plateOf(shown.model)), `its figure gone, the doll still holds what it draws (${now()})`);
    shown.release();
    ok(empty(), 'until it is let go');
    // The doll copies the same figure again after the world let go of it: held anew before the old hold is given back.
    const c = await Character.load(SITE, 'made', [], { skipRig: true });
    const pane = doll();
    pane.refresh(c);
    c.letGo();
    let lost = 0;
    for (const t of wornBy(pane.model).values()) t.addEventListener('dispose', () => lost++);
    pane.refresh(c);
    ok(lost === 0 && stands(2, 2), `a figure let go is drawn afresh in the window without its pictures going between (${now()})`);
    pane.release();
    pane.release();
    ok(lost === 2 && empty(), 'and they go with the window, however often that is let go');
  }

  // ---- 6. A ship's rooms -----------------------------------------------------------------------------------------------------
  const hostShip = (): Any => ({ group: new THREE.Group(), spec: { label: 'made' }, cockpit: null, eyeSource: '', occupied: false, setGlassClear() {} });
  {
    const rooms = `${SITE}assets-private/ships/rooms.glb`;
    const [mine, theirs] = [hostShip(), hostShip()];
    const a = await ShipInterior.load(mine, rooms, { cells: [] }, 9.8);
    const b = await ShipInterior.load(theirs, rooms, { cells: [] }, 9.8);
    ok(stands(2, 4) && plateOf(mine.group) === plateOf(theirs.group), `two ships' rooms wear one set (${now()})`);
    a.dispose();
    ok(stands(2, 2) && !plateOf(mine.group), `one taken down gives its own back (${now()})`);
    const why = await ShipInterior.load(hostShip(), rooms, { cells: [] }, 9.8, { prepare: async () => Promise.reject(new Error('the world left')) }).then(() => null, (e: unknown) => e);
    ok(!!why && stands(2, 2), `rooms nobody was handed are given back (${now()})`);
    b.dispose();
    ok(empty(), 'the other taken down, nothing is worn');
  }

  // ---- 7. A creature ---------------------------------------------------------------------------------------------------------
  {
    const one = await loadCreatureModel('made beast');
    ok(!!one && stands(2, 2), `a creature's model is on the list (${now()})`);
    one.pictures.give();
    const ground = { heightAt: () => 0 };
    const planet = { creatures: { name: 'made beast', color: 0x888888, size: 1, hp: 10 } };
    const stood = new CreatureManager(planet, ground, physics);
    stood.ensureModel();
    await until('the herd has its model', () => stood.model !== null);
    ok(stands(2, 2), `a world's herd holds it (${now()})`);
    stood.dispose();
    stood.dispose();
    ok(empty(), 'and gives it back with the world');
    const late = new CreatureManager(planet, ground, physics);
    const open = holdUp('assets-private/creatures/beast.glb');
    late.ensureModel();
    const asked = sharedImages.asked;
    late.dispose();
    open();
    await until('the late model has landed', () => sharedImages.asked === asked + 2);
    for (let i = 0; i < 20; i++) await settled();
    ok(empty(), 'one that lands after its world has gone leaves nothing');
  }

  // ---- 8. The gallery's mannequins --------------------------------------------------------------------------------------------
  {
    const make = (): Any => {
      const g: Any = new Gallery(new THREE.Scene(), `${SITE}assets-private/`, { x: 0, z: 0 }, () => 0);
      g.index = { sections: [], anims: { swg: { file: 'gallery/rig.glb', categories: [] } } };
      g.slots.push({ source: 'swg', clip: { name: 'wave' }, category: 'made', x: 0, z: 0, label: new THREE.Sprite(), live: null });
      return g;
    };
    const near = new THREE.Vector3();
    const g = make();
    g.update(0.1, near);
    await until('the mannequins have their model', () => typeof g.models.get('swg') === 'object');
    g.update(0.1, near);
    ok(g.live === 1 && stands(2, 2) && sharedImages.owns(plateOf(g.group)), `a mannequin wears the list's pictures (${now()})`);
    g.dispose();
    ok(empty(), 'given back as the gallery goes');
    const left = make();
    const open = holdUp('assets-private/gallery/rig.glb');
    left.update(0.1, near);
    left.dispose();
    open();
    await until('the late mannequin has landed', () => typeof left.models.get('swg') === 'object');
    ok(empty(), 'and one that lands after it has gone leaves nothing');
  }

  // ---- 9. The select screen's places ------------------------------------------------------------------------------------------
  {
    const deps = { adopt() {}, breath: async () => {} };
    const hall = await buildPlace('hall', deps);
    const yard = await buildPlace('yard', deps);
    ok(hall.missing.join() === 'a/none' && stands(3, 5) && plateOf(hall.group) === plateOf(yard.group), `two places wear one wall's pictures (${now()})`);
    const forgotten: Any[] = [];
    disposePlace(hall, (m: Any[]) => forgotten.push(...m));
    ok(forgotten.length === 3 && stands(2, 2), `one let go, the other keeps its own (${now()})`);
    disposePlace(yard, () => {});
    ok(empty(), 'and with both nothing is left');
  }

  // ---- 10. All of them at once, and the models that stand for the page's life --------------------------------------------------
  {
    const garage: Any = Reflect.construct(Garage, [`${SITE}assets-private/`]);
    garage.baseUrl = `${SITE}assets-private/`;
    const rack: Any = Reflect.construct(WeaponCatalogue, [{ weapons: [] }, `${SITE}assets-private/weapons/`]);
    const pack = await AssetPack.load('world', SITE);
    const wall = await pack.model('wall');
    const plate = wall.primitives[0].material.map;
    let gone = 0;
    plate.addEventListener('dispose', () => gone++);
    const rig = await loadPlayerRig(SITE, 'made');
    const single = await loadPlayerRig(SITE, 'lame');
    const beast = await loadCreatureModel('made beast');
    const ship = hostShip();
    const rooms = await ShipInterior.load(ship, `${SITE}assets-private/ships/rooms.glb`, { cells: [] }, 9.8);
    const yard = await buildPlace('yard', { adopt() {}, breath: async () => {} });
    const hull = await garage.model({ file: 'gallery/hull.glb' });
    const again = await garage.model({ file: 'gallery/hull.glb' });
    const blade = await rack.model({ file: 'blade.glb' });
    ok(plate.name === `picture_${PLATE}` && [rig.root, single.root, beast.gltf.scene, ship.group, yard.group, hull.scene, blade].every((r) => plateOf(r) === plate), "a world's wall, a player, a single model, a creature, a ship's rooms, a select screen's place, a hull and a weapon wear one texture of the plate they share");
    ok(hull === again && stands(1 + 8, 2 * 8), `each picture of their own beside it, once (${now()})`);
    // They go in turn, the world first; the plate stays for whoever is left.
    const left: string[] = [];
    pack.dispose();
    await settled();
    for (const go of [() => {}, () => rig.letGo(), () => single.letGo(), () => beast.pictures.give(), () => rooms.dispose(), () => disposePlace(yard, () => {})]) {
      go();
      left.push(`${count().worn}/${count().wearers}`);
    }
    ok(gone === 0 && left.join(' ') === '8/14 7/12 6/10 5/8 4/6 3/4', `they go one after another, each with its own, and the plate stays (${left.join(' ')})`);
    ok([hull.scene, blade].every((r) => sharedImages.owns(plateOf(r))), "what is left is the garage's hull and the rack's weapon, which stand loaded for the page's life");
    const hands = await rack.model({ file: 'blade.glb' });
    ok(plateOf(hands) === plate && stands(3, 4), 'a second of either is a copy that wears what the first does, and holds no more');
  }

  // ---- 11. What only the game does, as its text --------------------------------------------------------------------------------
  const main = readFileSync(join(SRC, 'main.ts'), 'utf8').replace(/\r\n/g, '\n');
  ok(/const old = this\.player\.rig;\n\s*this\.player\.detachRig\(\);\n\s*this\.player\.attachRig\(rig\);\n(?:\s*\/\/[^\n]*\n)*\s*old\?\.letGo\(\);/.test(main), "the player's own figure is let go once another species' stands in its place");
  ok(said.length === 0, `nothing went wrong on the way (${said.join(' | ') || 'nothing said'})`);
} finally {
  Object.assign(console, spoken);
}

console.log(`\nworn pictures: ${checks} checks passed`);
process.exit(0);
