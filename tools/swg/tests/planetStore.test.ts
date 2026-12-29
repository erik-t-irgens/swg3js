// The finished planets kept on the player's computer (the GPU port's planet wave, its second item): the page's half
// (`src/sky/look/planetStore.ts`) against the server's (`tools/launcher/bakeStore.mjs`, which the dev server and the launcher
// both answer with), run as they stand. Run: node tools/swg/tests/planetStore.test.ts   (`--print` says the generator's hash)
//   1. the generator's revision held to its text, as the horizon's is (`generatorRevision.test.ts`): a bake kept on disk is
//      filed under `LOOK_GENERATOR_REVISION`, so a change to what a bake makes must move it;
//   2. what a bake is filed under: its look without its live dials, its size, the revision, three's and the card's;
//   3. a file's bytes read back as written, and refused where they are not this look's or not whole;
//   4. the server takes only its own names, a bake's own shape and asks from this machine and the game's own page;
//   5. a real server and the page's half: kept, listed, read back to the byte, the least recently used let go past the limit,
//      nothing half-written left; and silent where there is no store or it fails.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

const G: Any = await import('../../../src/sky/look/generate.js');
const LK: Any = await import('../../../src/sky/look/looks.js');
const PS = await import('../../../src/sky/look/planetStore.ts');
const BS: Any = await import('../../launcher/bakeStore.mjs');

// ---------------------------------------------------------------- 1. the generator's revision
/**
 * What was recorded for the revision in force: a hash of the text of the bake's generator and every module it imports by a
 * relative name (line endings folded). A moved text fails until its hash is recorded (the bake unchanged: say so in the
 * comment) or `LOOK_GENERATOR_REVISION` moves too (the bake changed: every kept bake is refused and made again).
 */
// (the planet wave's fixes, 7 December: the bake unchanged, its text moved by the warm's passes taken from `kitMaterials`, its
// `again` and its answer gone and `kitKey` exported in `kitIdOf`'s place; none of it is a bake's; 29 December: the bake unchanged,
// `quadVertexNode` exported for a gas's own bake)
const RECORDED = { revision: 1, text: '479ec6f890762038' };
const look = join(ROOT, 'src', 'sky', 'look');
const seen = new Set<string>();
const visit = (file: string): void => {
  if (seen.has(file) || !existsSync(file)) return;
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s+['"](\.[^'"]+)['"]/g)) visit(resolve(dirname(file), m[1]));
};
visit(join(look, 'generate.js'));
const h = createHash('sha1');
for (const f of [...seen].sort()) h.update(`${f.slice(look.length).replace(/\\/g, '/')}\n${readFileSync(f, 'utf8').replace(/\r\n/g, '\n')}`);
const text = h.digest('hex').slice(0, 16);
if (process.argv.includes('--print')) console.log(JSON.stringify({ revision: G.LOOK_GENERATOR_REVISION, text, modules: [...seen].map((f) => f.slice(look.length)) }));
ok(RECORDED.revision === G.LOOK_GENERATOR_REVISION, `LOOK_GENERATOR_REVISION is ${G.LOOK_GENERATOR_REVISION}, the revision recorded here (move both together)`);
ok(
  text === RECORDED.text,
  `the bake's generator (${seen.size} modules) is the text recorded for revision ${G.LOOK_GENERATOR_REVISION}${text === RECORDED.text ? '' : `: it moved (now ${text}). If every bake it makes is the same, record the new hash; if not, move LOOK_GENERATOR_REVISION too, so every planet kept on a player's computer is refused and baked again`}`,
);

// ---------------------------------------------------------------- 2. what a bake is filed under
// (the check of the planet wave) three 0.187's WebGPU backend keeps no adapter: the card's words are its device's
// (`GPUDevice.adapterInfo`), and a stand-in shaped as three's backend is, with an adapter beside the device that is not three's
PS.setPlanetStoreCard({ backend: { adapter: { info: { description: 'not three 0.187s' } }, device: { adapterInfo: { vendor: 'test vendor', architecture: 'arch', device: 'dev', description: 'a test card' } } } });
const three = readFileSync(join(ROOT, 'node_modules', 'three', 'src', 'renderers', 'webgpu', 'WebGPUBackend.js'), 'utf8');
ok(!/this\.adapter\s*=/.test(three) && /this\.device = device;/.test(three), "three's WebGPU backend keeps its device and no adapter of its own (so the card is read from the device)");
const made = (preset: string): Any => LK.makeLook(G.presetLook(preset));
const living = made('w3-naboo');
const gen = { ...living.generated, size: 2048 };
const clouds = !!living.layers.clouds.on;
const name = PS.planetName(gen, clouds, 2048);
ok(BS.BAKE_NAME.test(name), `a kept bake's name is one the server takes (${name})`);
const id = PS.planetIdentity(gen, clouds);
ok(id.includes('test vendor|arch|dev|a test card') && !id.includes('not three') && !id.includes('unknown card') && id.includes(String(G.LOOK_GENERATOR_REVISION)) && id.includes('"swg3js planet"'), "the identity carries the card (its device's words), the generator's revision and three's");
const dials = G.dialsOf(gen.recipe, gen.version || 1) as { k: string; live?: boolean; type?: string }[];
const live = dials.find((d) => d.live && d.type !== 'color' && typeof gen.dials[d.k] === 'number');
const still = dials.find((d) => !d.live && d.type !== 'color' && d.type !== 'select' && typeof gen.dials[d.k] === 'number');
ok(!!live && !!still, `the recipe has a live dial (${live?.k}) and a baked one (${still?.k}) to try`);
const withDial = (k: string, v: number): Any => ({ ...gen, dials: { ...gen.dials, [k]: v } });
ok(PS.planetName(withDial(live!.k, gen.dials[live!.k] + 0.123), clouds, 2048) === name, 'a live dial moved files the bake under the same name (the live dials are drawn, never baked)');
ok(PS.planetName(withDial(still!.k, gen.dials[still!.k] + 0.123), clouds, 2048) !== name, 'a baked dial moved files it under another');
ok(PS.planetName({ ...gen, seed: gen.seed + 1 }, clouds, 2048) !== name, 'and so does another seed');
ok(PS.planetName({ ...gen, size: 1024 }, clouds, 1024).split('-')[0] === name.split('-')[0] && PS.planetName(gen, clouds, 1024) !== name, 'another size is the same look at another name (its width)');
ok(PS.planetName(gen, !clouds, 2048) !== name, 'a look with its clouds and without are two bakes');
const ringed = Object.entries(G.PRESETS as Record<string, Any>).map(([k]) => made(k)).find((l: Any) => l.generated && G.ringsSharp(l.generated));
if (ringed) {
  const rg = ringed.generated;
  ok(PS.planetName({ ...rg, dials: { ...rg.dials, ringSharp: 0 } }, false, 2048) !== PS.planetName(rg, false, 2048), 'ring cities left to the material and baked in are two bakes');
} else console.log('note no preset has sharp ring cities: that part of the identity is not tried');
ok(PS.bakeWidthOf(1024) === 1024 && PS.bakeWidthOf(4096) === 4096 && PS.bakeWidthOf(777) === 2048, 'a size the bake does not take is the set\'s own fallback, 2048');

// ---------------------------------------------------------------- 3. a file's bytes
const W = 1024;
const H = 512;
const layer = (salt: number): Uint8Array => {
  const a = new Uint8Array(W * H * 4);
  for (let i = 0; i < a.length; i++) a[i] = (i * 31 + salt * 17 + (i >> 11)) & 255;
  return a;
};
const g1 = { ...gen, size: W };
const key1 = PS.planetKeyText(g1, true, W);
const layers = { surface: layer(1), relief: layer(2), clouds: layer(3), more: layer(4) };
const bytes = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const file = bytes(PS.encodePlanet(key1, W, H, layers));
const back = PS.decodePlanet(file, key1, W, H)!;
ok(!!back && (['surface', 'relief', 'clouds', 'more'] as const).every((k) => Buffer.from(back[k]!).equals(Buffer.from(layers[k]))), 'every layer reads back as written, to the byte');
ok(PS.decodePlanet(file, PS.planetKeyText({ ...g1, seed: g1.seed + 1 }, true, W), W, H) === null, "a file whose header is another look's is refused (a hash's collision hands nothing over)");
ok(PS.decodePlanet(file, key1, 2048, 1024) === null && PS.decodePlanet(file.subarray(0, file.length - 1), key1, W, H) === null, 'and one of another size, or not whole');
const bad = file.slice();
bad[0] = 0;
ok(PS.decodePlanet(bad, key1, W, H) === null, 'and one without its mark');
const two = bytes(PS.encodePlanet(key1, W, H, { surface: layers.surface, relief: layers.relief }));
const twoBack = PS.decodePlanet(two, key1, W, H)!;
ok(!!twoBack && !twoBack.clouds && !twoBack.more && two.length < 2 * W * H * 4 + 1024, 'a look without clouds or extra channels keeps its two layers alone');

// ---------------------------------------------------------------- 4. the server's rules
ok(BS.bakeShapeProblem(Buffer.from(file)) === null && BS.bakeShapeProblem(Buffer.from(two)) === null, "the page's files are the server's shape");
ok(BS.bakeShapeProblem(Buffer.from(file.subarray(0, file.length - 4))) && BS.bakeShapeProblem(Buffer.from(bad)) && BS.bakeShapeProblem(Buffer.concat([Buffer.from(file), Buffer.alloc(4)])), 'and a bake cut short, without its mark or with bytes past its layers is refused');
const odd = bytes(PS.encodePlanet(key1, 1000, 500, { surface: new Uint8Array(1000 * 500 * 4) }));
ok(BS.bakeShapeProblem(Buffer.from(odd)), 'and so is one of a size the bake never makes');
const page = { method: 'PUT', remoteAddress: '127.0.0.1', host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173', fetchSite: 'same-origin', header: '1' };
ok(BS.refuseBakeAsk(page) === null && BS.refuseBakeAsk({ ...page, method: 'GET', origin: null, header: null }) === null && BS.refuseBakeAsk({ ...page, host: 'localhost:47031', origin: 'http://localhost:47031' }) === null, "the game's own page on this machine is answered");
ok(BS.refuseBakeAsk({ ...page, remoteAddress: '192.168.1.20' })?.status === 403, 'an ask from another machine is refused');
ok(BS.refuseBakeAsk({ ...page, host: 'evil.example:5173', origin: 'http://evil.example:5173' })?.status === 403, "one under a name that is not this machine's (a name pointed here)");
ok(BS.refuseBakeAsk({ ...page, origin: 'http://evil.example' })?.status === 403 && BS.refuseBakeAsk({ ...page, method: 'GET', origin: null, fetchSite: 'cross-site' })?.status === 403, 'one from another page, by its origin or the browser\'s word');
ok(BS.refuseBakeAsk({ ...page, header: null })?.status === 403 && BS.refuseBakeAsk({ ...page, origin: null })?.status === 403 && BS.refuseBakeAsk({ ...page, method: 'DELETE', header: null })?.status === 403, "a write or a clearing without the store's header or the page's origin");
ok(BS.refuseBakeAsk({ ...page, method: 'POST' })?.status === 405, 'and a method the store has no use for');

// ---------------------------------------------------------------- 5. a real server and the page's half
const dir = mkdtempSync(join(tmpdir(), 'swg-bakes-'));
let limit = 1 << 30;
const server = createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://x');
  if (!u.pathname.startsWith('/__bakes')) {
    res.statusCode = 404;
    res.end();
    return;
  }
  void BS.handleBakes(req, res, { dir, sub: u.pathname.slice('/__bakes'.length) || '/', limitBytes: limit });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as Any).port as number;
let asks = 0;
PS.PLANET_STORE_IO.local = () => true;
PS.PLANET_STORE_IO.fetch = (url: string, init?: RequestInit) => {
  asks++;
  const hd = { ...((init?.headers as Record<string, string>) ?? {}) };
  // a browser sends its page's origin with every write
  if (init?.method && init.method !== 'GET') hd.origin = `http://127.0.0.1:${port}`;
  return fetch(`http://127.0.0.1:${port}${url}`, { ...init, headers: hd });
};
ok((await PS.askPlanetStore()) === true && PS.planetStoreOn(), 'the page finds the store');
ok(!PS.planetKept(g1, true, W), 'nothing kept at first');
ok((await PS.writePlanet(g1, true, W, H, layers)) === true && PS.PLANET_STORE_STATS.writes === 1, 'a bake is kept');
const files = () => readdirSync(dir);
ok(files().length === 1 && files()[0] === `${PS.planetName(g1, true, W)}.bake`, `as one file under its name, nothing half-written beside it (${files().join(', ')})`);
ok(PS.planetKept(g1, true, W) && !PS.planetKept(g1, true, 2048), 'the page knows it is kept, at its size');
// (the look whose bake was kept just now: written with its clouds)
const lookG1 = { ...living, layers: { ...living.layers, clouds: { ...living.layers.clouds, on: true } }, generated: g1 };
ok(PS.planetKeptAt(lookG1, [W]) && !PS.planetKeptAt(lookG1, [W, 2048]) && !PS.planetKeptAt(lookG1, [2048]) && !PS.planetKeptAt(lookG1, []), "and a look's kit is left alone only where it is kept at every size the screen may bake it at (kept at one, it is baked fresh at another)");
const disk = statSync(join(dir, files()[0])).size;
ok(disk < file.length, `the file is packed losslessly (${file.length} bytes as written, ${disk} on disk)`);
const read = await PS.readPlanet(g1, true, W, H);
ok(!!read && (['surface', 'relief', 'clouds', 'more'] as const).every((k) => Buffer.from(read[k]!).equals(Buffer.from(layers[k]))), 'and read back to the byte');
ok((await PS.readPlanet({ ...g1, seed: g1.seed + 7 }, true, W, H)) === null, 'a look not kept reads nothing, and asks nothing of the server');
// a file under the right name holding another look's bake (a stand-in for a hash's collision): refused on reading
const other = bytes(PS.encodePlanet(PS.planetKeyText({ ...g1, seed: 99 }, true, W), W, H, layers));
const put = await fetch(`http://127.0.0.1:${port}/__bakes/${PS.planetName(g1, true, W)}`, { method: 'PUT', headers: { origin: `http://127.0.0.1:${port}`, 'x-swg3js-bakes': '1' }, body: other });
const refusedBefore = PS.PLANET_STORE_STATS.refused;
ok(put.ok && (await PS.readPlanet(g1, true, W, H)) === null && PS.PLANET_STORE_STATS.refused === refusedBefore + 1, "a file under the look's name that is another look's is refused");
await PS.writePlanet(g1, true, W, H, layers);
// the limit: the least recently read or written goes first, never the one just written
const g2 = { ...g1, seed: g1.seed + 2 };
const g3 = { ...g1, seed: g1.seed + 3 };
await PS.writePlanet(g2, true, W, H, { surface: layer(5), relief: layer(6), clouds: layer(7), more: layer(8) });
const one = statSync(join(dir, `${PS.planetName(g1, true, W)}.bake`)).size;
await new Promise((r) => setTimeout(r, 30));
await PS.readPlanet(g1, true, W, H);
await new Promise((r) => setTimeout(r, 30));
limit = Math.floor(one * 2.5);
await PS.writePlanet(g3, true, W, H, { surface: layer(9), relief: layer(10), clouds: layer(11), more: layer(12) });
const left = new Set(files());
ok(left.has(`${PS.planetName(g1, true, W)}.bake`) && left.has(`${PS.planetName(g3, true, W)}.bake`) && !left.has(`${PS.planetName(g2, true, W)}.bake`), `past the limit the least recently used goes (the one read last and the one just written stay: ${[...left].join(', ')})`);
ok(![...left].some((f) => f.includes('.tmp')), 'and no copy is left half-written');
limit = 1 << 30;
const hook = (await PS.planetStoreHook()) as Any;
ok(Array.isArray(hook.list) && hook.list.length === 2 && hook.limitMb === 1024 && typeof hook.stats.writes === 'number', `the console lists what is kept (${hook.list.length}, ${hook.mb} MB of ${hook.limitMb})`);
const cleared = (await PS.planetStoreHook({ clear: true })) as Any;
ok(cleared.cleared === 2 && files().length === 0 && !PS.planetKept(g1, true, W), 'and clears it');

// silent where there is no store, or it fails
const warns: unknown[] = [];
const warnOwn = console.warn;
const errOwn = console.error;
console.warn = (...a: unknown[]) => warns.push(a);
console.error = (...a: unknown[]) => warns.push(a);
PS.PLANET_STORE_IO.fetch = async () => new Response('not found', { status: 404 });
await PS.planetStoreHook({ use: true });
ok((await PS.askPlanetStore()) === false && PS.PLANET_STORE_STATS.state === 'off', 'a server that does not keep planets is found so once');
ok((await PS.readPlanet(g1, true, W, H)) === null && (await PS.writePlanet(g1, true, W, H, layers)) === false, 'and the game reads and writes nothing');
PS.PLANET_STORE_IO.fetch = async () => {
  throw new TypeError('failed to fetch');
};
await PS.planetStoreHook({ use: true });
ok((await PS.askPlanetStore()) === false, 'a store that cannot be reached is off');
PS.PLANET_STORE_IO.local = () => false;
const asksBefore = asks;
await PS.planetStoreHook({ use: true });
ok((await PS.askPlanetStore()) === false && asks === asksBefore, 'and a page not served from this machine never asks');
console.warn = warnOwn;
console.error = errOwn;
ok(warns.length === 0, 'all of it silent');

server.close();
rmSync(dir, { recursive: true, force: true });
console.log(`\nplanetStore: ${checks} checks passed`);
