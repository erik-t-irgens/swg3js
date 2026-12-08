// The finished planets kept on the player's computer (the GPU port's planet wave, 7 December): every layer of a look's bake as
// this machine's card made it, kept in a git-ignored folder (`bakes-private/` beside the checkout under the dev server, in the
// launcher's own data folder under the launcher) and handed back to the game behind a loading screen, so a planet seen once is
// laid from its file at its next arrival rather than baked, its bake's programs never compiled for it
// (`src/sky/look/planetStore.ts` is the page's half and says what a file holds).
//
// Served at `/__bakes/` by the dev server (`vite.config.ts`' `planetBakes`) and the launcher (`main.mjs`), both through
// `handleBakes` here, and by nothing else: a built game on any other server finds no store and bakes as it always did. Its
// rules: a file's name is the store's own (sixteen hex digits of the look's hash and the bake's width), nothing else is read
// or written; a bake is taken only in the shape the page writes it (a header and whole layers at one of the bake's sizes), so
// the folder's size is bounded by the shape; every ask must come from this machine (its address, its host's name and, for a
// write, the game's own page by its origin and the store's header); a file is written beside itself under a dot name and
// renamed over (a reader never meets half a file); and the folder is held under `BAKE_STORE_TUNE.limitMb`, the files least
// recently read or written going first. Dependency-free, as the launcher's modules are. Never packed: the pack refuses the
// folder by name (`pack.mjs`' `refusal`, `distFiles`) and the build never copies it.

import { mkdir, readdir, readFile, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { gzip } from 'node:zlib';

/**
 * The store's numbers:
 *   - **limitMb: 2048.** The folder's most, in MiB, the files least recently used taken away past it. A start, with its
 *     reason: a space planet's four layers at 2048 by 1024 are 32 MiB before compression, so the owner's whole file of looks
 *     at the two sizes the game bakes (counted in the planet wave's report) fits several times over, while it stays small
 *     beside the converted content the same machine holds (tens of GiB). `SWG3JS_BAKES_MB` sets it for one server.
 *   - **level: 6.** Zlib's level for a file on disk: the layers are pictures of noise and pack to about half; the level is
 *     zlib's own default, the write is the server's own and off the page.
 */
export const BAKE_STORE_TUNE = { limitMb: 2048, level: 6 };
/** The folder's name, beside the checkout or in the launcher's data folder. */
export const BAKES_DIR_NAME = 'bakes-private';
/** The format of a kept bake, the page's `PLANET_STORE_FORMAT`; a file in another is refused. */
export const BAKE_FORMAT = 1;
/** A kept bake's name: its look's hash (sixteen hex digits) and the bake's width. */
export const BAKE_NAME = /^[0-9a-f]{16}-(1024|2048|4096)$/;
/** The bake's sizes (`generate.js`' `SIZES`), the only shapes a layer may have. */
export const BAKE_SIZES = [[1024, 512], [2048, 1024], [4096, 2048]];
/** The layers a bake may keep, each at most once. */
export const BAKE_LAYERS = ['surface', 'relief', 'clouds', 'more'];
/** A header's most bytes. */
export const BAKE_HEADER_MAX = 8192;
/** A bake's most bytes: the largest size's four layers and the largest header. */
export const BAKE_BODY_MAX = 8 + BAKE_HEADER_MAX + 4 * 4096 * 2048 * 4;
/** The header a write must carry (a page elsewhere cannot send it without asking first, and is never answered). */
export const BAKES_HEADER = 'x-swg3js-bakes';
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;

/**
 * Why an ask is refused, or null: from another machine, under a host name that is not this machine's (a page elsewhere that
 * pointed a name of its own here), from another page by its origin or the browser's own word for where it came from, a write
 * or a taking away without the store's header, or a method the store has no use for.
 */
export function refuseBakeAsk({ method, remoteAddress, host, origin, fetchSite, header }) {
  const m = String(method ?? '').toUpperCase();
  if (m !== 'GET' && m !== 'HEAD' && m !== 'PUT' && m !== 'DELETE') return { status: 405, why: 'the store takes GET, PUT and DELETE' };
  if (!remoteAddress || !LOOPBACK.has(remoteAddress)) return { status: 403, why: 'the store answers this machine alone' };
  if (!host || !LOCAL_HOST.test(host)) return { status: 403, why: "the store answers this machine's own names alone" };
  if (origin && origin !== `http://${host}`) return { status: 403, why: "the store answers the game's own page alone" };
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return { status: 403, why: "the store answers the game's own page alone" };
  if (m === 'PUT' || m === 'DELETE') {
    if (origin !== `http://${host}`) return { status: 403, why: "a write comes from the game's own page alone" };
    if (header !== '1') return { status: 403, why: "a write is the game's own" };
  }
  return null;
}

/**
 * Why a bake's bytes are not a bake the page writes, or null: its mark and format, a header of at most `BAKE_HEADER_MAX` bytes
 * that reads as the page writes it (its key, a width and height of one of the bake's sizes, its layers named once each), and
 * exactly its layers' bytes after it.
 */
export function bakeShapeProblem(buf) {
  if (!buf || buf.length < 12) return 'too short';
  if (buf[0] !== 0x53 || buf[1] !== 0x57 || buf[2] !== 0x50 || buf[3] !== 0x42) return 'not a kept bake (its mark)';
  const n = buf.readUInt32LE(4);
  if (!(n > 0 && n <= BAKE_HEADER_MAX && n % 4 === 0) || 8 + n > buf.length) return 'its header is not of a kept bake';
  let head;
  try {
    head = JSON.parse(buf.subarray(8, 8 + n).toString('utf8'));
  } catch {
    return 'its header does not read';
  }
  if (!head || head.format !== BAKE_FORMAT) return `its format is not ${BAKE_FORMAT}`;
  if (typeof head.key !== 'string' || !head.key.length || head.key.length > 4096) return 'its key is missing';
  if (!BAKE_SIZES.some(([w, h]) => w === head.width && h === head.height)) return 'its size is not a bake size';
  const layers = head.layers;
  if (!Array.isArray(layers) || !layers.length || layers.some((l) => !BAKE_LAYERS.includes(l)) || new Set(layers).size !== layers.length) return 'its layers are not named as a bake names them';
  if (buf.length !== 8 + n + layers.length * head.width * head.height * 4) return 'its layers are not whole';
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const busy = (err) => err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES');
const fileOf = (dir, name) => join(dir, `${name}.bake`);

/** The kept bakes, least recently used first: each one's name, bytes on disk and when it was last read or written. */
export async function listBakes(dir) {
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out = [];
  for (const f of names) {
    const m = /^(.+)\.bake$/.exec(f);
    if (!m || !BAKE_NAME.test(m[1])) continue;
    try {
      const s = await stat(join(dir, f));
      out.push({ name: m[1], bytes: s.size, used: Math.round(s.mtimeMs) });
    } catch {
      /* taken away meanwhile */
    }
  }
  return out.sort((a, b) => a.used - b.used || (a.name < b.name ? -1 : 1));
}

/** The folder held under `limitBytes`: the least recently used taken away first, never `keep` (the one just written). */
export async function pruneBakes(dir, limitBytes, keep = null) {
  const list = await listBakes(dir);
  let total = list.reduce((s, e) => s + e.bytes, 0);
  const gone = [];
  for (const e of list) {
    if (total <= limitBytes) break;
    if (e.name === keep) continue;
    try {
      await unlink(fileOf(dir, e.name));
      total -= e.bytes;
      gone.push(e.name);
    } catch {
      /* held: left for the next write */
    }
  }
  return { gone, bytes: total };
}

/** The body up to `most` bytes; past that refused rather than read on. */
function readBody(req, most) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let over = false;
    req.on('data', (c) => {
      if (over) return;
      size += c.length;
      if (size > most) {
        over = true;
        reject(Object.assign(new Error('too long'), { tooLong: true }));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!over) resolve(Buffer.concat(chunks, size));
    });
    req.on('error', reject);
  });
}

function answer(res, status, body) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

const gzipped = (buf, level) => new Promise((res, rej) => gzip(buf, { level }, (err, out) => (err ? rej(err) : res(out))));

/** A file written whole: into a dot-named copy beside it, renamed over it (tried while Windows says it is held), the copy gone after. */
async function writeWhole(file, dir, bytes) {
  const temp = join(dir, `.${basename(file)}.${process.pid}.${Date.now()}.tmp`);
  await mkdir(dir, { recursive: true });
  try {
    await writeFile(temp, bytes);
    for (let i = 0; ; i++) {
      try {
        await rename(temp, file);
        return;
      } catch (err) {
        if (!busy(err) || i >= 4) throw err;
        await sleep(100);
      }
    }
  } finally {
    try {
      await unlink(temp);
    } catch {
      /* renamed, or left for the next clearing */
    }
  }
}

let queue = Promise.resolve();

/**
 * One ask of the store, answered in its turn (a write, a read and a clearing never cross). `sub` is the path below `/__bakes`
 * (`/` the store itself, `/<name>` one bake); `dir` the folder; `limitBytes` the folder's most (by default
 * `BAKE_STORE_TUNE.limitMb`, or `SWG3JS_BAKES_MB`). Answers: GET `/` the list (`{ store, format, limit, bytes, entries }`); GET
 * `/<name>` the bake as kept (gzip, said as the body's encoding, so the browser hands the page its bytes), its use noted; PUT
 * `/<name>` a bake kept; DELETE `/` every bake taken away, DELETE `/<name>` one.
 */
export function handleBakes(req, res, opts) {
  const run = queue.then(() => serve(req, res, opts));
  queue = run.catch(() => {});
  return run;
}

function limitOf(opts) {
  if (Number.isFinite(opts.limitBytes)) return opts.limitBytes;
  const env = Number(process.env.SWG3JS_BAKES_MB);
  return Math.round((env > 0 ? env : BAKE_STORE_TUNE.limitMb) * 1048576);
}

async function serve(req, res, opts) {
  const { dir } = opts;
  const h = req.headers ?? {};
  const refused = refuseBakeAsk({ method: req.method, remoteAddress: req.socket?.remoteAddress ?? null, host: h.host ?? null, origin: h.origin ?? null, fetchSite: h['sec-fetch-site'] ?? null, header: h[BAKES_HEADER] ?? null });
  if (refused) {
    req.resume?.();
    return answer(res, refused.status, { ok: false, why: refused.why });
  }
  const sub = String(opts.sub ?? '/').split('?')[0];
  const method = String(req.method).toUpperCase();
  const limit = limitOf(opts);
  if (sub === '/' || sub === '') {
    req.resume?.();
    if (method === 'DELETE') {
      const list = await listBakes(dir);
      let gone = 0;
      for (const e of list) {
        try {
          await unlink(fileOf(dir, e.name));
          gone++;
        } catch {
          /* held */
        }
      }
      return answer(res, 200, { ok: true, gone });
    }
    if (method !== 'GET' && method !== 'HEAD') return answer(res, 405, { ok: false, why: 'the store itself is read or cleared' });
    const entries = await listBakes(dir);
    return answer(res, 200, { store: 'swg3js-bakes', format: BAKE_FORMAT, limit, bytes: entries.reduce((s, e) => s + e.bytes, 0), entries });
  }
  const name = sub.slice(1);
  if (!BAKE_NAME.test(name)) {
    req.resume?.();
    return answer(res, 404, { ok: false, why: 'not a name of the store' });
  }
  const file = fileOf(dir, name);
  if (method === 'GET' || method === 'HEAD') {
    let data;
    try {
      data = await readFile(file);
    } catch {
      return answer(res, 404, { ok: false, why: 'not kept' });
    }
    const now = new Date();
    try {
      await utimes(file, now, now);
    } catch {
      /* its use not noted: no fault */
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', String(data.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(method === 'HEAD' ? undefined : data);
    return undefined;
  }
  if (method === 'DELETE') {
    req.resume?.();
    try {
      await unlink(file);
    } catch {
      /* not there */
    }
    return answer(res, 200, { ok: true });
  }
  // PUT: a bake whole, in the shape the page writes, kept
  const length = h['content-length'] !== undefined ? Number(h['content-length']) : null;
  if (length !== null && !(length >= 0 && length <= BAKE_BODY_MAX)) {
    req.resume?.();
    return answer(res, 413, { ok: false, why: `a bake is ${BAKE_BODY_MAX} bytes at most` });
  }
  let body;
  try {
    body = await readBody(req, BAKE_BODY_MAX);
  } catch (err) {
    req.resume?.();
    return answer(res, err?.tooLong ? 413 : 400, { ok: false, why: err?.tooLong ? `a bake is ${BAKE_BODY_MAX} bytes at most` : 'the bake could not be read' });
  }
  const problem = bakeShapeProblem(body);
  if (problem) return answer(res, 400, { ok: false, why: `not kept: ${problem}` });
  const packed = await gzipped(body, BAKE_STORE_TUNE.level);
  if (packed.length > limit) return answer(res, 507, { ok: false, why: 'larger than the store' });
  try {
    await writeWhole(file, dir, packed);
  } catch (err) {
    return answer(res, 500, { ok: false, why: `not kept (${err?.code ?? err?.message ?? err})` });
  }
  const pruned = await pruneBakes(dir, limit, name);
  return answer(res, 200, { ok: true, bytes: packed.length, raw: body.length, gone: pruned.gone, total: pruned.bytes });
}
