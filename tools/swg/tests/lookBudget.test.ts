// The model memory budget over looks that share their pieces, on the asset cache itself
// (src/world/mobiles/assets.ts): what it holds in all, what is referenced, what a trim gives back, what
// standing a look again costs, what putting several bodies down together gives back, and what the next
// look of a body is estimated at. Every figure the model budget (`MOBILE_CACHE.budget`) is read by counts a shared piece once,
// and a picture of the game's one list (src/world/sharedImages.ts) once for every look and plain model that wears it; each by the
// bytes the card holds of it, packed or not.
//
// The cache is driven for real, from `acquireModel` through `buildLook` and `shareLook`. Only the parts
// character underneath and the loader of plain models are stand-ins, since they load GLB files and decode
// their pictures: the character hands back a body and a shirt out of the same two part files for every
// look, their pictures landed on the list as the real one lands them, and a picture no part file carried,
// which stays the look's own. The stand-in is served in place of `character.ts` by a resolve hook, as
// moods.test.ts does.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import * as THREE from 'three';
import { fileOf, listEmpty } from './listedPictures.ts';

const charStub = 'export class Character { static load(...a) { return globalThis.__characterLoad(...a); } }';
const hook = `export async function resolve(s, c, next) {
  if (s.endsWith('/player/character.ts') || s.endsWith('/player/character')) {
    return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(charStub)}), shortCircuit: true };
  }
  return next(s, c);
}`;
register('data:text/javascript,' + encodeURIComponent(hook));

const { MobileAssets } = await import('../../../src/world/mobiles/assets.ts');
const { LOOK_SHARE, geometryBytes } = await import('../../../src/world/mobiles/lookShare.ts');
const { WornPictures, sharedImages, textureBytes } = await import('../../../src/world/sharedImages.ts');
const { packedPictures } = await import('../../../src/world/packedPictures.ts');
type LookSources = import('../../../src/world/mobiles/lookShare.ts').LookSources;
type ModelAsset = import('../../../src/world/mobiles/assets.ts').ModelAsset;
type MobileEntry = import('../../../src/world/mobiles/types.ts').MobileEntry;
type MobileCatalogue = import('../../../src/world/mobiles/catalogue.ts').MobileCatalogue;

let passed = 0;
/** Two byte counts that are the same sum taken in another order. */
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-3;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}

// ------------------------------------------------------------------ the stand-in body
function tex(w: number, h: number): THREE.Texture {
  const t = new THREE.Texture();
  t.image = { width: w, height: h };
  return t;
}
function quad(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 30), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
/** Everything every look has made of its own, whether the share kept it or dropped it: what a disposal is checked against. */
const made = { textures: [] as THREE.Texture[], geometries: [] as THREE.BufferGeometry[] };
/** The pictures the two part files embed. */
const BODY_FILE = [{ seed: 1, w: 128, h: 128 }, { seed: 2, w: 128, h: 128 }];
const SHIRT_FILE = [{ seed: 3, w: 64, h: 64 }];
/** Built the way the parts character leaves a look: meshes from two files, their pictures landed, and one picture of the look's own. */
(globalThis as unknown as { __characterLoad: unknown }).__characterLoad = async (_base: string, _id: string, _wear: string[] | undefined, opts: { dir: string; share?: unknown }) => {
  const pictures = new WornPictures();
  let body!: THREE.Mesh;
  let shirt!: THREE.Mesh;
  await pictures.land(await fileOf(BODY_FILE, ([map, normalMap]) => (body = new THREE.Mesh(quad(), new THREE.MeshStandardMaterial({ name: 'shader/body.sht', map, normalMap })))), true);
  // The shirt's alpha picture is no part file's: it stays the look's own.
  await pictures.land(await fileOf(SHIRT_FILE, ([map]) => (shirt = new THREE.Mesh(quad(), new THREE.MeshStandardMaterial({ name: 'shader/shirt.sht', map, alphaMap: tex(128, 128) })))), true);
  const root = new THREE.Group();
  root.add(body, shirt);
  const b = body.material as THREE.MeshStandardMaterial;
  const s = shirt.material as THREE.MeshStandardMaterial;
  made.textures.push(b.map!, b.normalMap!, s.map!, s.alphaMap!);
  made.geometries.push(body.geometry, shirt.geometry);
  const meshes = new Map<THREE.Mesh, { file: string; index: number }>([
    [body, { file: 'body.glb', index: 0 }],
    [shirt, { file: 'shirt.glb', index: 0 }],
  ]);
  const sources: LookSources = { root, skeleton: opts.dir, meshSource: (m) => (opts.share ? (meshes.get(m) ?? null) : null) };
  const setMorph = (name: string): void => {
    if (name === 'bad') throw new Error('no such shape');
  };
  return { group: root, customizer: null, setMorph, async wearItemFrom() { return true; }, lookSources: () => sources, letGo: () => pictures.give() };
};
const cat = { modelFile: () => null, appearanceOf: () => null, packOf: () => null } as unknown as MobileCatalogue;
const entry = (id: string, species = 'human_male'): MobileEntry => ({ id, name: id, kind: 'dressed', species, outfit: [] }) as unknown as MobileEntry;
const assets = MobileAssets.for('test://lookBudget/');
const acquire = (e: MobileEntry): Promise<ModelAsset> => assets.acquireModel(MobileAssets.modelKey(e, cat)!, { hologram: false, look: { entry: e, cat } });

// ------------------------------------------------------------------ two looks out, sharing
const shared = textureBytes(tex(128, 128)) * 2 + textureBytes(tex(64, 64)) + geometryBytes(quad()) * 2;
const own = textureBytes(tex(128, 128));
const A = await acquire(entry('a'));
ok(A.refs === 1 && same(A.bytes, own), `a look's own bytes are only what is its alone: the picture no part file carried (${A.bytes})`);
ok(same(assets.shared.bytes(), shared) && same(assets.referencedBytes(), own + shared), 'its part textures and geometry are counted by the share, and referenced while it is out');
const B = await acquire(entry('b'));
const s = assets.stats();
ok(same(B.bytes, own) && same(assets.shared.bytes(), shared), 'a second look of the same body adds only its own picture: the share counts the body once');
ok(B.meshes[0].geometry === A.meshes[0].geometry && B.meshes[0].geometry !== made.geometries[2] && (B.materials[0] as THREE.MeshStandardMaterial).map === (A.materials[0] as THREE.MeshStandardMaterial).map, 'it wears the first look\'s body geometry and textures, not the copies it was built with');
// (The console's figures are whole bytes.)
ok(s.bytes === Math.round(2 * own + shared) && s.referenced === Math.round(2 * own + shared), `in all and referenced, each shared piece once (${s.referenced} of ${Math.round(2 * own + shared)})`);
ok(s.shared.looks.out === 2 && s.models.find((m) => m.key === A.key)!.shared === Math.round(shared), 'both looks are out, each wearing the whole of the shared pieces');

// ------------------------------------------------------------------ the next look's estimate
const folder = 'characters/human_male/';
const measured = s.shared.uniqueShare[folder];
const whole = own + shared;
ok(Math.abs(measured - own / whole) < 0.01, `the second look, built while the first was out, measures what standing it added: its own picture of the whole (${measured} against ${(own / whole).toFixed(2)})`);
{
  const next = entry('c');
  LOOK_SHARE.on = false;
  const alone = assets.estimate(next, cat).model;
  LOOK_SHARE.on = true;
  const sharing = assets.estimate(next, cat).model;
  ok(Math.abs(sharing / alone - own / whole) < 1e-9, 'and the next look of that body is estimated at that share of a whole one while its body is out');
  ok(same(assets.wouldCost(next, cat), sharing), 'which is what standing it is taken to cost');
}

// ------------------------------------------------------------------ what putting bodies down gives back
{
  const tally = assets.freeTally;
  tally.reset();
  const alone = tally.add(A, null);
  ok(same(alone, own), 'putting the first look\'s body down alone gives back its own picture and nothing the second still wears');
  const both = tally.add(B, null);
  ok(same(both, 2 * own + shared), `putting both down gives back the body they share as well (${both}), which neither gives back alone`);
  // A look worn by two bodies: the model goes with the second of them.
  const A2 = await acquire(entry('a'));
  ok(A2 === A && A.refs === 2, 'a second body of the first look holds the same asset');
  tally.reset();
  ok(tally.add(A, null) === 0 && same(tally.add(A, null), own), 'and one of its bodies gives back nothing, both its own picture');
  assets.release(A);
}

// ------------------------------------------------------------------ one look put down, then both, then a trim
{
  assets.release(A);
  ok(A.refs === 0 && same(assets.referencedBytes(), own + shared), 'the first look put down: the share is still referenced, for the second');
  ok(same(assets.wouldCost(entry('a'), cat), own), 'and standing it again from the cache costs only its own picture');
  const counted = (o: THREE.EventDispatcher<{ dispose: object }>) => {
    const c = { n: 0 };
    o.addEventListener('dispose', () => c.n++);
    return c;
  };
  // The first look's textures (its body's two and its shirt's, all shared, then its own picture) and its
  // two geometries, both shared.
  const aGone = made.textures.slice(0, 4).map(counted);
  const aGeo = made.geometries.slice(0, 2).map(counted);
  const t1 = assets.trim(assets.stats().bytes - own);
  ok(t1.disposed === 1 && same(t1.bytes, own) && same(assets.shared.bytes(), shared), `a trim that takes the first look gives back its own picture and leaves every shared piece to the second (${t1.bytes})`);
  ok(aGone[3].n === 1 && aGone[0].n === 0 && aGone[1].n === 0 && aGone[2].n === 0, 'its own picture is disposed, and the shared textures it wore are not');
  ok(aGeo.every((c) => c.n === 0), 'nor the shared geometry it wore, which the second still draws');
  assets.release(B);
  ok(assets.referencedBytes() === 0 && same(assets.wouldCost(entry('b'), cat), own + shared), 'the second put down: nothing is referenced, and standing it again would cost it all');
  const t2 = assets.trim(0);
  ok(t2.disposed === 1 && same(t2.bytes, own + shared) && assets.stats().bytes === 0 && assets.shared.bytes() === 0, `a trim to nothing takes the last look and every shared piece with it (${t2.bytes})`);
  ok(aGone.every((c) => c.n === 1) && aGeo.every((c) => c.n === 1), 'every piece the first look brought is disposed once, the shared ones with the last look to wear them');
  ok(listEmpty(), 'and nothing of either is left on the list of pictures');
}

// ------------------------------------------------------------------ a picture counted once, whatever wears it
for (const on of [true, false]) {
  LOOK_SHARE.on = on;
  const how = on ? 'sharing' : 'with the sharing of pieces off';
  // Two plain models: both wear the looks' body picture, and one another beside it.
  const files: Record<string, { pictures: typeof BODY_FILE }> = { 'creatures/one.glb': { pictures: [BODY_FILE[0]] }, 'creatures/two.glb': { pictures: [BODY_FILE[0], { seed: 9, w: 64, h: 64 }] } };
  (assets as unknown as { loader: unknown }).loader = {
    loadAsync: async (url: string) => {
      const file = files[url.replace('test://lookBudget/assets-private/', '')];
      if (!file) throw new Error('missing');
      return fileOf(file.pictures, ([map, normalMap]) => new THREE.Mesh(quad(), new THREE.MeshStandardMaterial({ map, normalMap: normalMap ?? null })));
    },
  };
  const big = textureBytes(tex(128, 128));
  const small = textureBytes(tex(64, 64));
  const geo = geometryBytes(quad());
  const one = await assets.acquireModel('creatures/one.glb', { hologram: false });
  ok(same(one.bytes, geo) && same(assets.shared.bytes(), big) && same(assets.referencedBytes(), geo + big), `${how}: a plain model's own bytes are its geometry's, and its picture is counted beside it`);
  const two = await assets.acquireModel('creatures/two.glb', { hologram: false });
  ok(same(assets.referencedBytes(), 2 * geo + big + small), `${how}: a second model wearing the same picture adds only its own`);
  const look = await acquire(entry(`p${on}`));
  // The look's own: its alpha picture, and its two geometries where it is built alone.
  const looksOwn = own + (on ? 0 : 2 * geo);
  ok(same(look.bytes, looksOwn) && look.textures.length === 1, `${how}: a look's own bytes hold none of the pictures its parts brought`);
  const lookShares = on ? 2 * geo : 0;
  const all = 2 * geo + looksOwn + lookShares + 2 * big + 2 * small;
  ok(same(assets.referencedBytes(), all) && assets.stats().bytes === Math.round(all), `${how}: a look standing beside them counts the picture all three wear once (${assets.stats().bytes})`);
  const pics = sharedImages.pictures;
  ok(pics.worn === 4 && pics.wearers === 6 && assets.shared.stats().kinds.texture.n === 4 && assets.shared.stats().kinds.texture.worn === 6, `${how}: and the list and the budget say the same of them`);
  ok(assets.shared.stats().looks.out === (on ? 1 : 0), `${how}: the models are not counted among the looks that share their pieces`);
  const tally = assets.freeTally;
  tally.reset();
  ok(same(tally.add(one, null), geo) && same(tally.add(two, null), 2 * geo + small), `${how}: both models put down give back their own and not the picture the look still wears`);
  ok(same(tally.add(look, null), all), `${how}: and with the look, everything`);
  const body = (look.materials[0] as THREE.MeshStandardMaterial).map!;
  let gone = 0;
  body.addEventListener('dispose', () => gone++);
  ok((one.materials[0] as THREE.MeshStandardMaterial).map === body, `${how}: the models and the look wear one texture`);
  assets.release(one);
  assets.release(two);
  ok(same(assets.wouldCost({ id: 'x', kind: 'creature' } as unknown as MobileEntry, { ...cat, modelFile: () => 'creatures/one.glb' } as unknown as MobileCatalogue), geo), `${how}: standing the first again costs its geometry, its picture being out on the look`);
  const freed = assets.trim(assets.stats().bytes - 1);
  ok(freed.disposed === 1 && same(freed.bytes, geo) && gone === 0, `${how}: a model trimmed gives back its geometry, and its picture stays for who still wears it`);
  assets.release(look);
  const rest = assets.trim(0);
  ok(rest.disposed === 2 && gone === 1 && assets.stats().bytes === 0 && listEmpty(), `${how}: the last wearer trimmed, the picture goes, once, and nothing is left on the list`);
}
LOOK_SHARE.on = true;

// ------------------------------------------------------------------ in the bytes the card holds, packed or not
{
  const sized = (t: THREE.Texture, sizes: number[]): THREE.Texture => {
    t.mipmaps = sizes.map((side) => ({ data: new Uint8Array(1), width: side, height: side })) as never;
    return t;
  };
  const points = (side: number, format: THREE.PixelFormat, type: THREE.TextureDataType = THREE.UnsignedByteType): THREE.Texture => new THREE.DataTexture(null, side, side, format, type);
  const blocks = (format: THREE.CompressedPixelFormat): THREE.Texture => sized(new THREE.CompressedTexture([], 16, 16, format), [16, 8, 4, 2, 1]);
  ok(textureBytes(points(16, THREE.RGBAFormat)) === 1024 * 1.34 && textureBytes(points(16, THREE.RGFormat)) === 512 * 1.34 && textureBytes(points(16, THREE.RedFormat)) === 256 * 1.34 && textureBytes(points(16, THREE.RGBAFormat, THREE.HalfFloatType)) === 2048 * 1.34 && textureBytes(points(1, THREE.RGFormat, THREE.HalfFloatType)) === 4 * 1.34, 'a texture is weighed by its channels and what each takes, its smaller sizes a third more');
  ok(textureBytes(sized(points(16, THREE.RGFormat), [16, 8, 4, 2, 1])) === 2 * 341 && textureBytes(sized(points(16, THREE.RGBAFormat), [16, 8, 4, 2, 1])) === 4 * 341, 'one that brought its smaller sizes by each of them');
  ok(textureBytes(blocks(THREE.RED_GREEN_RGTC2_Format)) === 16 * 23 && textureBytes(blocks(THREE.RGBA_BPTC_Format)) === 16 * 23 && textureBytes(blocks(THREE.RGBA_S3TC_DXT1_Format)) === 8 * 23, "and a packed one by its blocks, a quarter or an eighth of an unpacked one's");

  // What a model not yet read is taken to weigh: by its bytes on disk, and by whether the last one read was packed.
  const plain = { id: 'beast', kind: 'creature' } as unknown as MobileEntry;
  const book = { ...cat, appearanceOf: () => ({ bytes: 3e6, variants: { a: { file: 'a.glb' }, b: { file: 'b.glb', same: true } } }) } as unknown as MobileCatalogue;
  const guess = (): number => assets.estimate(plain, book).model;
  let packed = false;
  let n = 0;
  (assets as unknown as { loader: unknown }).loader = {
    loadAsync: async () => {
      const f = await fileOf([{ seed: 40 + n, w: 64, h: 64 }], ([map]) => new THREE.Mesh(quad(), new THREE.MeshStandardMaterial({ map })));
      if (packed) (f.parser.json as { extras?: unknown }).extras = { swgPictures: { format: 1, was: 9 } };
      return f;
    },
  };
  const stand = async (isPacked: boolean): Promise<number> => {
    packed = isPacked;
    assets.release(await assets.acquireModel(`creatures/n${n++}.glb`, { hologram: false }));
    return guess();
  };
  ok(guess() === 1.5e6 * 3.5, 'with none of the packed read, a model is taken to weigh what its pictures would as points');
  ok((await stand(false)) === 1.5e6 * 3.5, 'and still after one nobody packed');
  const stranger = (): number => assets.estimate(entry('other', 'wookiee_male'), cat).model;
  const bare = stranger();
  ok((await stand(true)) === 1.5e6, 'after a packed one, what its blocks come to');
  ok(bare === 2.0e6 * 3.5 && stranger() === bare * 0.6, 'and a dressed look of a species not measured yet at six tenths of its guess, what is recoloured in play being points still');
  packedPictures.blocks = false;
  ok((await stand(true)) === 1.5e6 * 3.5, 'on a card without the blocks, which gets the same pictures as points, that again');
  packedPictures.blocks = true;
  ok((await stand(true)) === 1.5e6 && (await stand(false)) === 1.5e6 * 3.5, 'and by the last one read, whichever way it goes');
  assets.trim(0);

  // A dressed look's guess comes down with what its species' looks weigh, to a seventh of it at the least.
  ok(Math.abs(assets.estimate(entry('light'), cat).model - 2.0e6 * 3.5 * 0.15) < 1e-3 && assets.estimate(entry('other', 'wookiee_male'), cat).model === 2.0e6 * 3.5, "a species whose looks came out light is guessed light, and one not measured by the guess alone");
  ok(listEmpty(), 'and nothing is left on the list');
}

// ------------------------------------------------------------------ what fails leaves nothing
{
  const warn = console.warn;
  console.warn = () => {};
  const bad = { ...entry('bad'), morphs: { bad: 1 } } as unknown as MobileEntry;
  const why = await acquire(bad).then(() => null, (e: unknown) => e);
  console.warn = warn;
  ok(!!why && listEmpty() && assets.shared.bytes() === 0 && assets.stats().bytes === 0 && assets.shared.stats().looks.building === 0, 'a look that will not dress leaves none of the pictures its parts brought, and is being built no more');
  const last = await acquire(entry('last'));
  ok(last.refs === 1 && !listEmpty(), 'and one built after it stands');
  assets.dispose();
  ok(listEmpty() && assets.shared.bytes() === 0, 'the whole cache put away, somebody still holding a look, the list is empty');
}

console.log(`\n${passed} checks passed`);
