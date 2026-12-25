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
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, win32 } from 'node:path';
const { basename } = win32;

/** What packed pictures are written at. Raised when the writing changes; a pack at another is converted again before it is packed again. */
export const PICTURE_FORMAT = 1;
export const PICTURES_FILE = 'packed-pictures.json';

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

const held = (err) => err?.code === 'EPERM' || err?.code === 'EBUSY' || err?.code === 'EACCES';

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
      if (!held(err) || i >= tries) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait);
    }
  }
}

/** A pack's record written whole, beside itself and put in its place. */
export function writePictures(packDir, record) {
  const path = join(packDir, PICTURES_FILE);
  const files = Object.fromEntries(Object.entries(record.files).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(`${path}.part`, JSON.stringify({ format: PICTURE_FORMAT, files }));
  putInPlace(`${path}.part`, path);
}

/**
 * A model's size before its pictures were packed, for a stamp made of sizes (`madeLodsKey`): packing changes no model, so it
 * must not look like one that did.
 */
export function sizeBefore(record, file, size) {
  const r = record.files[file];
  return r && r.now === size ? r.was : size;
}

const glb = (f) => typeof f === 'string' && /\.glb$/i.test(f);

/**
 * Every model file a world wears, as `[pack folder, file]`: its own pack's, by what lies in the folder, and the furniture and
 * the doors its two lists name, which lie in packs every world shares.
 */
export function worldModels(root, world) {
  const own = join(root, world);
  const out = [];
  const walk = (dir, under) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name), `${under}${e.name}/`);
      else if (e.isFile() && glb(e.name)) out.push([world, `${under}${e.name}`]);
    }
  };
  walk(own, '');
  const shared = (pack, files) => {
    for (const f of [...new Set(files)].filter(glb).sort()) if (existsSync(join(root, pack, f))) out.push([pack, f]);
  };
  shared('props', (readJson(join(own, 'interiors.json'))?.defs ?? []).map((d) => d.file));
  const byId = new Map(Object.values(readJson(join(root, 'doors', 'manifest.json'))?.categories ?? {}).flat().map((d) => [d?.id, d?.file]));
  shared('doors', Object.values(readJson(join(own, 'doors.json'))?.styles ?? {}).flatMap((s) => [s.door, s.door2, s.frame]).map((id) => byId.get(id)));
  return out;
}

/**
 * How a world's pictures stand, for `status`: `{ files, packed, left, begun }`, by the records alone and each file's size: its
 * models, those of them that are packed, and how many pictures in those stayed as they were. `begun` is whether its own pack's
 * record names any file, packed still or converted again since: a world nobody has packed is whole as it is, and is not asked about.
 */
export function picturesStatus(root, world) {
  const own = readPictures(join(root, world));
  const begun = Object.keys(own.files).length > 0;
  if (!begun) return { files: 0, packed: 0, left: 0, begun };
  const records = new Map([[world, own]]);
  let packed = 0;
  let left = 0;
  const list = worldModels(root, world);
  for (const [pack, file] of list) {
    if (!records.has(pack)) records.set(pack, readPictures(join(root, pack)));
    const line = records.get(pack).files[file];
    if (line?.now !== statSync(join(root, pack, file)).size) continue;
    packed++;
    left += line.left;
  }
  return { files: list.length, packed, left, begun };
}
