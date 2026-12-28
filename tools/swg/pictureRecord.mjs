// What a pack says of its packed pictures: `packed-pictures.json`, beside its manifest, which stays as it is to the byte.
// (`pictures.json` is another list, the sky's own, in the `sky` folder.)
//
//   { "format": 1, "files": { "<model>.glb": { "was": 81234, "now": 40210, "left": 0, "pictures": [[0, "9f3a...", "colour", "51c0..."], ...] } } }
//
// `was` and `now` are the file's size before and after, `left` how many of its pictures were left as they were, and `pictures`
// each packed one's place in the file, the name of the picture it was made from, its use and its own name: where a later file, of
// this pack or another, finds it already written. A file whose size on disk is not `now` is one the record says nothing of
// (converted again, or packed by a run that was stopped before it wrote this down): the file itself says which, in its own `extras`.
//
// The game reads none of this. It is for the step that packs, for `status`, and for the stamps made of a model's size.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, win32 } from 'node:path';
const { basename } = win32;

/** What packed pictures are written at. Raised when the writing changes; a pack at another is converted again before it is packed again. */
export const PICTURE_FORMAT = 1;
export const PICTURES_FILE = 'packed-pictures.json';
/** Where the archives' own pictures are listed by their points, beside the packs, once for an install: written before the first model is packed, so where it lies the step has been over the folder. */
export const CLIENT_PICTURES_FILE = 'client-pictures.json';

/**
 * A GLB file's JSON and size, read without the rest of the file, and the bytes of one of its views where `view` picks it from
 * the JSON (null where it picks none). Throws on a file that is not one, or is cut short.
 */
export function readGlbHead(path, view = null) {
  const fd = openSync(path, 'r');
  const read = (length, at) => {
    const b = Buffer.alloc(length);
    if (readSync(fd, b, 0, length, at) !== length) throw new Error('a GLB cut short');
    return b;
  };
  try {
    const head = read(20, 0);
    if (head.toString('latin1', 0, 4) !== 'glTF' || head.toString('latin1', 16, 20) !== 'JSON') throw new Error('not a GLB');
    const length = head.readUInt32LE(12);
    const json = JSON.parse(read(length, 20).toString('utf8'));
    const v = json.bufferViews?.[view?.(json)];
    return { json, size: fstatSync(fd).size, bytes: v ? read(v.byteLength, 28 + length + (v.byteOffset ?? 0)) : null };
  } finally {
    closeSync(fd);
  }
}

const readJson = (file) => {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

/** A pack's record, or an empty one where there is none, it is of another format, or it was cut short. */
export function readPictures(packDir) {
  const r = readJson(join(packDir, PICTURES_FILE));
  return r?.format === PICTURE_FORMAT && r.files && typeof r.files === 'object' ? r : { format: PICTURE_FORMAT, files: {} };
}

/** Whether what went wrong with a file is that another program has it open, as Windows says it. */
export const isHeld = (err) => err?.code === 'EPERM' || err?.code === 'EBUSY' || err?.code === 'EACCES';

/**
 * A file written whole beside its name (`part`) put in the place of it. Windows refuses while another program has the old one open,
 * which a virus scanner or an indexer does for a moment to anything just written, so it is tried for two seconds and refused then.
 * A part that is gone was taken by another run of the step over the same folder, which clears away what a stopped one left; that is
 * said in words, and whichever of the two goes on comes to the same files.
 */
export function putInPlace(part, path, { tries = 40, wait = 50, rename = renameSync } = {}) {
  for (let i = 1; ; i++) {
    try {
      rename(part, path);
      return;
    } catch (err) {
      if (err?.code === 'ENOENT') throw new Error(`another run is at work on this folder and took ${basename(part)} away: let it end, then run this again`, { cause: err });
      if (!isHeld(err) || i >= tries) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
    }
  }
}

/** A pack's record written whole, beside itself and put in its place. */
export function writePictures(packDir, record, put = putInPlace) {
  const path = join(packDir, PICTURES_FILE);
  const files = Object.fromEntries(Object.entries(record.files).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(`${path}.part`, JSON.stringify({ format: PICTURE_FORMAT, files }));
  put(`${path}.part`, path);
}

const glb = (f) => typeof f === 'string' && /\.glb$/i.test(f);

/** The packs' records, each read once. */
const recordsUnder = (root) => {
  const read = new Map();
  return (pack) => {
    if (!read.has(pack)) read.set(pack, readPictures(join(root, pack)));
    return read.get(pack);
  };
};

/**
 * `(name) => bytes`, how big the file `<pack>/<file>` was as its converter wrote it, null where there is none: for every stamp made
 * of a file's size (the made levels', the outlines', the mobiles' units). Packing changes a model's size and nothing of the model,
 * so it must not look like one that was changed. The pack's record says it; for a model the record does not know the model's own
 * note does, since a run stopped by force has packed a few it had not written down, and a record may have been deleted. In a folder
 * the step has never been over (no list of the client's pictures at its top) no model is opened for it.
 */
export function convertedSizes(root) {
  const recordOf = recordsUnder(root);
  const begun = existsSync(join(root, CLIENT_PICTURES_FILE));
  return (name) => {
    const size = statSync(join(root, name), { throwIfNoEntry: false })?.size;
    if (size === undefined) return null;
    const cut = name.indexOf('/');
    if (cut < 0 || !glb(name)) return size;
    const line = recordOf(name.slice(0, cut)).files[name.slice(cut + 1)];
    if (line?.now === size) return line.was;
    if (!begun) return size;
    try {
      return readGlbHead(join(root, name)).json.extras?.swgPictures?.was ?? size;
    } catch {
      return size;
    }
  };
}

/** Every file under a pack's folder, by its path within it, in the order of their names. */
export function filesUnder(dir, under = '', out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.isDirectory()) filesUnder(join(dir, e.name), `${under}${e.name}/`, out);
    else if (e.isFile()) out.push(`${under}${e.name}`);
  }
  return out;
}

/**
 * Every model file of the converted content, as `[pack folder, file]`: what lies in the folders of `root`, each of which is a pack
 * (a world, a space zone, the furniture, the people, the ships and the rest). By what lies there and not by a list of names, so a pack
 * a later step adds is in it. `other(name)` is told of every file that is no model.
 */
export function folderModels(root, other = () => {}) {
  const out = [];
  for (const e of readdirSync(root, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (!e.isDirectory()) continue;
    for (const f of filesUnder(join(root, e.name))) {
      if (glb(f)) out.push([e.name, f]);
      else other(`${e.name}/${f}`);
    }
  }
  return out;
}

/**
 * Every model file one world wears, as `[pack folder, file]`: its own pack's, by what lies in the folder, and the furniture and
 * the doors its two lists name, which lie in packs every world shares.
 */
export function worldModels(root, world) {
  const own = join(root, world);
  const out = filesUnder(own).filter(glb).map((f) => [world, f]);
  const shared = (pack, files) => {
    for (const f of [...new Set(files)].filter(glb).sort()) if (existsSync(join(root, pack, f))) out.push([pack, f]);
  };
  shared('props', (readJson(join(own, 'interiors.json'))?.defs ?? []).map((d) => d.file));
  const byId = new Map(Object.values(readJson(join(root, 'doors', 'manifest.json'))?.categories ?? {}).flat().map((d) => [d?.id, d?.file]));
  shared('doors', Object.values(readJson(join(own, 'doors.json'))?.styles ?? {}).flatMap((s) => [s.door, s.door2, s.frame]).map((id) => byId.get(id)));
  return out;
}

/**
 * How the converted content's pictures stand, for `status`: `{ files, packed, left, packs }`, by the records alone and each file's
 * size: its models, those of them the step has seen to, how many pictures in those stayed as they were, and each pack that has
 * models still to do, with how many, the most first.
 */
export function picturesStatus(root) {
  const recordOf = recordsUnder(root);
  const packs = new Map();
  const list = folderModels(root);
  let packed = 0;
  let left = 0;
  for (const [pack, file] of list) {
    const line = recordOf(pack).files[file];
    if (line && line.now === statSync(join(root, pack, file), { throwIfNoEntry: false })?.size) {
      packed++;
      left += line.left;
    } else packs.set(pack, (packs.get(pack) ?? 0) + 1);
  }
  return { files: list.length, packed, left, packs: [...packs].sort((a, b) => b[1] - a[1]) };
}
