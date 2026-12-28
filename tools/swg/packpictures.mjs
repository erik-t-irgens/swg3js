// The last step of a conversion: the pictures every model wears, made ready for the graphics card
// (`npm run swg -- pack-pictures <swg-dir> <out-dir>`; `--world=<world>` for one world's models alone).
//
// A model carries its pictures as PNGs, which the browser unpacks to four bytes a point before the card can have them. This step
// writes each one as blocks the card reads as they lie (`packedPicture.mjs`): one byte a point or half of one, with every smaller
// size made here instead of in play. **It changes nothing else.** Each GLB keeps its pictures' numbers, names and order, its
// materials, its meshes and every byte of them, and so do the manifest and every other file of the pack; what changes in a file is
// the bytes of its pictures, their `mimeType`, and two notes in `extras`:
//
//   the file      extras.swgPictures = { format, was }         `was` its size before
//   an image      extras.swgPicture  = { name, use, from }     `name` what the game knows the picture by, the same for the same
//                                                              bytes in whichever file; `use` colour, data or normal; `from` the
//                                                              PNG it was made from
//
// A picture is told what it is by the slots its materials wear it on, never by its name. One worn both as a colour and as numbers
// in one file, one the card's blocks do not take, and one no material wears stay PNGs, and the game reads both kinds. A model with
// no pictures at all is not written.
//
// **What is never packed is what somebody reads point for point**, and none of that lies in a model: what is recoloured, dyed or
// painted is worked out from pictures kept beside the models, and laid over the model's own. `STAYS` names every such kind with
// its reader, and the command counts them. The step opens models and nothing else.
//
// **Stopped and gone on with.** Each file is written beside itself and renamed over its name, so there is never a half-written
// one, and each says itself whether it is packed: a run that was stopped is run again and takes up what is left, to the same bytes
// a run left alone would have come to, since a picture's bytes hang on nothing but the picture.
//
// **A picture is written once**, whoever wears it: the packs' records say which file holds it (`pictureRecord.mjs`), and a later
// file takes it from there, the pack it lies in being its only copy.
//
// Once packed, the PNGs are gone from the pack: a pack at an older format is converted again before it is packed again.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, constants, setPriority } from 'node:os';
import { dirname, join, win32 } from 'node:path';
import { Worker } from 'node:worker_threads';
import { clientMarks } from './clientPictures.mjs';
import { lateStampOf } from './finalnames.mjs';
import { readGlb, writeGlb } from './madelods.mjs';
import { sourceStampOf } from './mobiles.mjs';
import { pictureName } from './packedPicture.mjs';
import { CLIENT_PICTURES_FILE, PICTURE_FORMAT, folderModels, isHeld, putInPlace, readGlbHead, readPictures, worldModels, writePictures } from './pictureRecord.mjs';
import { relayout } from './sceneglb.mjs';
const { basename } = win32;

const PART = '.pictures-part';
/** How often, in milliseconds, the records are written while the step runs: what a stopped run would else read again file by file. */
const RECORD_EVERY = 5000;
/** A model this large, in bytes, is packed by itself after the others: it is held four times over while it is written, and a body with every clip in it is 300 MB. */
const LARGE = 64 * 1048576;
/** One model another program has open is passed over. So many of them one after another are the folder's doing (read only, or in use as a whole), and each has cost its pictures' work and a wait: the step stops there and says so. */
const HELD_IN_A_ROW = 10;

/**
 * The pictures that stay as they are, each kind with where it lies under the converted content and who reads it: the game for its
 * points, or the browser as a page's picture. All of them are files of their own, beside the models. A picture of no kind here is
 * said by the command, so that nothing new is left out by nobody's choice.
 */
export const STAYS = [
  { kind: 'what people, clothes, ships and speeders are recoloured and painted from', at: /(^|\/)customize\//, reader: 'the recolouring and the paint, point by point (src/player/recipeWorker.ts, src/vehicles/shipPaint.ts)' },
  { kind: "the ground's pictures, masks and colour ramps", at: /(^|\/)terrain\//, reader: 'the ground, which lays them together point by point (src/world/terrainTextures.ts)' },
  { kind: "the skies', stars' and nebulae's", at: /(^|\/)(sky|space|nebula)\//, reader: 'the sky, which reads its colours off them (src/sky/air/airFit.ts, src/world/sky.ts, src/space/nebulae.ts)' },
  { kind: "the water's and the lava's", at: /(^|\/)water\//, reader: 'the water, as the six sides of what it mirrors (src/world/waterBodies.ts, src/world/lava.ts)' },
  { kind: 'the particles', at: /(^|\/)(particles|force)\//, reader: 'the particles, each loaded alone (src/world/particles.ts)' },
  { kind: "the clouds' volumes", at: /(^|\/)clouds\//, reader: 'the clouds, point by point (src/world/cloudLook.ts)' },
  { kind: 'maps, icons and loading pictures', at: /(^|\/)(icons|loading|space_ui)\/|\/map(_[^/]+)?\.png$/, reader: 'the browser, on a page (src/ui/mapImages.ts, src/ui/loading.ts)' },
];
const PICTURE = /\.(png|jpe?g|webp|rgba)$/i;

/** What whoever packs a folder is told before anything is written: the README says the same. */
export const OLDER_GAMES = 'a copy of this game from before 25 December 2026 cannot read a packed folder: its models stand bare and grey there. The PNGs are gone from the models once they are packed, so the way back is a copy of the folder kept from before, or converting again';

/** The name of the picture a packed one is made from. */
const sourceName = (png) => createHash('sha1').update(png).digest('hex').slice(0, 24);

/** The slots of a glTF material and what each is read as. */
const SLOTS = { baseColorTexture: 'colour', emissiveTexture: 'colour', metallicRoughnessTexture: 'data', occlusionTexture: 'data', normalTexture: 'normal' };

/**
 * What each image of a file is worn as: by the slots of its materials, the converter's own beside them among these
 * (`extras.swg`: the detail map, the pictures laid over the surface, the flip-book's frames, the alpha read as grey). Null for an image worn as two unlike
 * things, or on a slot nothing here knows, or by nothing.
 */
export function imageUses(json) {
  const uses = new Array((json.images ?? []).length).fill(undefined);
  const wear = (texture, use) => {
    const i = json.textures?.[texture]?.source;
    if (i === undefined) return;
    uses[i] = uses[i] === undefined || uses[i] === use ? use : null;
  };
  const slots = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (!v || typeof v !== 'object' || k === 'extras') continue;
      if (/Texture$/.test(k) && typeof v.index === 'number') wear(v.index, SLOTS[k] ?? null);
      else slots(v);
    }
  };
  for (const m of json.materials ?? []) {
    slots(m);
    const s = m.extras?.swg;
    if (!s) continue;
    if (s.detail !== undefined) wear(s.detail, 'colour');
    if (s.alphaMap !== undefined) wear(s.alphaMap, 'data');
    for (const list of [s.anim?.map, s.anim?.emissive]) for (const t of list ?? []) wear(t, 'colour');
    // The pictures laid over the surface are colours, their alpha with them; the mask one is mixed in by is numbers.
    const l = s.layers;
    for (const t of [l?.over?.map, l?.decal?.map, l?.dirt?.map]) if (t !== undefined) wear(t, 'colour');
    if (l?.over?.mask !== undefined) wear(l.over.mask, 'data');
  }
  return uses.map((u) => u ?? null);
}

const viewBytes = (json, bin, i) => {
  const v = json.bufferViews[i];
  return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
};

/**
 * A model with some of its pictures packed: `packed` by image number, `{ bytes, name, use, from }`. Every other view keeps its
 * bytes and only its place moves.
 */
export function wearPacked(json, bin, packed, was) {
  const views = new Map();
  const images = json.images.map((im, i) => {
    const p = packed.get(i);
    if (!p) return im;
    views.set(im.bufferView, p.bytes);
    return { ...im, mimeType: 'image/ktx2', extras: { ...(im.extras ?? {}), swgPicture: { name: p.name, use: p.use, from: p.from } } };
  });
  const laid = relayout({ ...json, images }, bin, views);
  // The buffer ends on a whole four bytes, as the converter writes it.
  const blob = Buffer.concat([laid.bin, Buffer.alloc((4 - (laid.bin.length % 4)) % 4)]);
  const buffers = [{ ...laid.json.buffers[0], byteLength: blob.length }];
  // The levels made after the snapshot stand behind the file's own bytes and say where those end (`madelods.mjs`).
  const scenes = laid.json.scenes?.map((s) => {
    const made = s.extras?.swgMadeLods;
    if (!made?.before) return s;
    const last = laid.json.bufferViews[made.before.bufferViews - 1];
    const byteLength = last ? (last.byteOffset + last.byteLength + 3) & ~3 : 0;
    return { ...s, extras: { ...s.extras, swgMadeLods: { ...made, before: { ...made.before, byteLength } } } };
  });
  return writeGlb({ ...laid.json, buffers, ...(scenes ? { scenes } : {}), extras: { ...(json.extras ?? {}), swgPictures: { format: PICTURE_FORMAT, was } } }, blob);
}

/** One packed picture read out of the model it lies in, or null where it is not there any more. */
function pictureIn(path, image, name) {
  if (!existsSync(path)) return null;
  const { bytes } = readGlbHead(path, (json) => (json.images?.[image]?.extras?.swgPicture?.name === name ? json.images[image].bufferView : undefined));
  return bytes && pictureName(bytes) === name ? bytes : null;
}

/** What a packed file's own notes come to as a line of the record; null for one that is not packed. One with no pictures has nothing to pack. */
function lineOf(json, size) {
  const note = json.extras?.swgPictures;
  if (!json.images?.length) return { was: size, now: size, left: 0, pictures: [] };
  if (!note) return null;
  if (note.format !== PICTURE_FORMAT) throw new Error(`packed at format ${note.format}, whose PNGs are gone: its pack is converted again first`);
  const pictures = [];
  let left = 0;
  (json.images ?? []).forEach((im, i) => {
    const p = im.extras?.swgPicture;
    if (p) pictures.push([i, p.from, p.use, p.name]);
    else left++;
  });
  return { was: note.was, now: size, left, pictures };
}

/**
 * The threads: `make(png, use)` answers what `pictureWorker.mjs` made of a picture, once one of them is free, and refuses with why
 * where it failed. `files(mark, nth)` reads the client's own files for them.
 */
class Threads {
  constructor(count, files) {
    this.waiting = [];
    this.free = [];
    this.all = Array.from({ length: count }, () => {
      const w = new Worker(new URL('./pictureWorker.mjs', import.meta.url));
      w.on('message', (m) => {
        if (m.mark) {
          let file = null;
          let unread = null;
          try {
            file = files(m.mark, m.nth);
          } catch (err) {
            unread = `a file of the client's would not be read: ${err.message}`;
          }
          w.postMessage({ file: file && new Uint8Array(file), unread });
          return;
        }
        const job = w.job;
        w.job = null;
        this.free.push(w);
        this.feed();
        if (m.done.failed) job.reject(new Error(`a picture of it would not pack: ${m.done.failed}`));
        else job.resolve(m.done);
      });
      w.on('error', (err) => {
        this.broken = err;
        for (const j of [w.job, ...this.waiting]) j?.reject(err);
        this.waiting = [];
      });
      this.free.push(w);
      return w;
    });
  }

  make(png, use) {
    if (this.broken) return Promise.reject(this.broken);
    return new Promise((resolve, reject) => {
      this.waiting.push({ png, use, resolve, reject });
      this.feed();
    });
  }

  feed() {
    while (this.free.length && this.waiting.length) {
      const w = this.free.pop();
      w.job = this.waiting.shift();
      const png = new Uint8Array(w.job.png);
      w.postMessage({ png, use: w.job.use }, [png.buffer]);
    }
  }

  end() {
    return Promise.all(this.all.map((w) => w.terminate()));
  }
}

/** The mount a list of the client's pictures is good for: its archives by name and size, and whether the names list was put over them. */
const mountKey = (vfs) => sourceStampOf({ archives: vfs.archives.map((a) => [basename(a.path), statSync(a.path).size]), late: lateStampOf(vfs, 'pack-pictures') }).key;

/** Half the cores the machine has, eight at the most: the rest are the player's. */
export const coresToUse = (asked) => Math.max(1, Math.min(asked ? Math.floor(asked) : Math.min(8, Math.floor(availableParallelism() / 2)), Math.max(1, availableParallelism() - 1)));

/**
 * Pack the pictures of every model under `root`, in place, or of the models these `worlds` wear; whatever is packed already is kept.
 * `vfs` holds the archives the client's own blocks come from. `after(written)` is called as each file lands, and `put(part, path)`
 * lands it. A model of `large` bytes and more is packed by itself, after the others. Answers the counts the command prints: among
 * them `why`, the models refused, and `left`, the pictures inside models that stay as they were, each by its reason as `{ n, on }`,
 * `on` the models' names; and `unwritten`, the packs whose record would not be written.
 */
export async function packPictures(root, worlds, vfs, { cores, log = () => {}, after = () => {}, large = LARGE, put = putInPlace } = {}) {
  setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL);
  const t0 = Date.now();
  const cpu0 = process.cpuUsage();
  const c = { files: 0, already: 0, packed: 0, refused: 0, made: 0, passed: 0, again: 0, inward: [], left: {}, stays: STAYS.map(() => 0), unnamed: [], was: 0, now: 0, card: 0, plain: 0, kinds: {}, why: {}, unwritten: [], ms: 0 };
  const book = (list, why, on) => {
    const l = (list[why] ??= { n: 0, on: [] });
    l.n++;
    if (!l.on.includes(on)) l.on.push(on);
  };
  /** A model that stays as it is this time, and why: it is not noted, so the next run takes it up again and `status` counts it. */
  const refuse = (err, on) => {
    c.refused++;
    book(c.why, isHeld(err) ? 'another program has it open (the dev server?): stop that and run this again' : err.message, on);
  };
  /** A picture inside a model that stays a PNG, and why. */
  const leave = (why, on) => book(c.left, why, on);
  const beside = (name) => {
    if (!PICTURE.test(name)) return;
    const i = STAYS.findIndex((s) => s.at.test(name));
    if (i < 0) c.unnamed.push(name);
    else c.stays[i]++;
  };
  const list = new Map((worlds ? worlds.flatMap((w) => worldModels(root, w)) : folderModels(root, beside)).map(([pack, file]) => [`${pack}/${file}`, [pack, file]]));

  // What every pack here says it holds: the pictures already written, by what they were made from.
  const records = new Map();
  /** By `<from> <use>`: where a picture lies, or, while a file that wears it is not on disk yet, the picture itself. */
  const known = new Map();
  const learn = (pack, file, line) => {
    for (const [i, from, use, name] of line.pictures) {
      const k = `${from} ${use}`;
      if (!known.get(k)?.path) known.set(k, { path: join(root, pack, file), image: i, name });
    }
  };
  for (const pack of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    const r = readPictures(join(root, pack));
    for (const [file, line] of Object.entries(r.files)) {
      const path = join(root, pack, file);
      if (existsSync(path) && statSync(path).size === line.now) learn(pack, file, line);
      else delete r.files[file];
    }
    records.set(pack, r);
  }

  const todo = [];
  const changed = new Set();
  const note = (pack, file, line) => {
    records.get(pack).files[file] = line;
    changed.add(pack);
    learn(pack, file, line);
  };
  let written = Date.now();
  // A record another program has open waits for the next writing, and at the end for the next run: each model says itself that it is
  // packed.
  const keep = (all) => {
    if (!all && Date.now() - written < RECORD_EVERY) return;
    for (const pack of [...changed]) {
      try {
        writePictures(join(root, pack), records.get(pack), put);
        changed.delete(pack);
      } catch (err) {
        if (!isHeld(err)) throw err;
      }
    }
    written = Date.now();
  };
  const cleaned = new Set();
  for (const [pack, file] of list.values()) {
    c.files++;
    const path = join(root, pack, file);
    const folder = dirname(path);
    if (!cleaned.has(folder)) {
      cleaned.add(folder);
      for (const f of readdirSync(folder)) if (f.endsWith(PART)) unlinkSync(join(folder, f));
    }
    let line = records.get(pack).files[file];
    let size = 0;
    if (!line) {
      try {
        const h = readGlbHead(path);
        size = h.size;
        line = lineOf(h.json, h.size);
        if (line) note(pack, file, line);
      } catch (err) {
        refuse(err, `${pack}/${file}`);
        continue;
      }
    }
    if (line) {
      c.already++;
      c.was += line.was;
      c.now += line.now;
    } else todo.push({ pack, file, path, size });
  }
  keep(true);
  log(`${c.files} models, ${c.already} done already, ${todo.length} to do`);

  if (todo.length) {
    log(OLDER_GAMES);
    const marks = clientMarks(vfs, { keep: join(root, CLIENT_PICTURES_FILE), key: mountKey(vfs), log });
    const count = coresToUse(cores);
    const threads = new Threads(count, (mark, nth) => {
      const name = marks[mark]?.[nth];
      return name ? vfs.read(name) : null;
    });
    /** One picture of the file `on`, made or found, `{ bytes, name }`, or null where it stays as it is. */
    const pictureOf = async (png, use, on) => {
      const from = sourceName(png);
      const k = `${from} ${use}`;
      const had = known.get(k);
      if (had?.path) {
        const bytes = pictureIn(had.path, had.image, had.name);
        if (bytes) {
          c.again++;
          return { bytes, name: had.name, use, from };
        }
      } else if (had) {
        const p = await had.made;
        if (p) c.again++;
        return p && { ...p, use, from };
      }
      const made = threads.make(png, use).then((r) => {
        if (r.left) {
          leave(r.left, on);
          return null;
        }
        c.made++;
        if (r.passed) c.passed++;
        if (r.inward) c.inward.push({ on, points: r.inward, of: r.points });
        c.card += r.card;
        c.plain += r.points * 4;
        const kind = `${use}, ${r.passed ? `the client's own ${r.kind}` : r.kind}`;
        const n = (c.kinds[kind] ??= { pictures: 0, points: 0, bytes: 0, png: 0 });
        n.pictures++;
        n.points += r.points;
        n.bytes += r.bytes.length;
        n.png += png.length;
        return { bytes: Buffer.from(r.bytes.buffer, r.bytes.byteOffset, r.bytes.byteLength), name: r.name };
      });
      known.set(k, { made });
      const p = await made;
      return p && { ...p, use, from };
    };
    let heldInARow = 0;
    const packFile = async ({ pack, file, path }) => {
      const on = `${pack}/${file}`;
      let buf;
      let glb;
      try {
        buf = readFileSync(path);
        glb = readGlb(buf);
      } catch (err) {
        refuse(err, on);
        return;
      }
      const { json, bin } = glb;
      const packed = new Map();
      const uses = imageUses(json);
      const ended = await Promise.allSettled(
        (json.images ?? []).map(async (im, i) => {
          // One packed already, in a model the scenes' step made out of packed ones: its blocks are kept.
          if (im.bufferView === undefined || im.extras?.swgPicture) return;
          if (!uses[i]) {
            leave('worn as two unlike things, or by nothing', on);
            return;
          }
          const p = await pictureOf(viewBytes(json, bin, im.bufferView), uses[i], on);
          if (p) packed.set(i, p);
        }),
      );
      // A picture that only failed now (a file of the client's another program held, memory) leaves its whole model as it is: a
      // model written without it would say it is packed, and the picture would never be tried again.
      const failed = ended.find((e) => e.status === 'rejected');
      if (failed) {
        if (threads.broken) throw threads.broken;
        refuse(failed.reason, on);
        return;
      }
      const out = wearPacked(json, bin, packed, buf.length);
      const tmp = `${path}${PART}`;
      writeFileSync(tmp, out);
      try {
        put(tmp, path);
      } catch (err) {
        // Only a model another program has open is passed over; a full disk, or another run at work here, ends the step.
        if (!isHeld(err) || ++heldInARow >= HELD_IN_A_ROW) throw err;
        refuse(err, on);
        try {
          unlinkSync(tmp);
        } catch (gone) {
          // The part itself is what is open: the next run takes it away.
          if (!isHeld(gone)) throw gone;
        }
        return;
      }
      heldInARow = 0;
      c.packed++;
      c.was += buf.length;
      c.now += out.length;
      const pictures = json.images.flatMap((im, i) => {
        const p = packed.get(i) ?? im.extras?.swgPicture;
        return p ? [[i, p.from, p.use, p.name]] : [];
      });
      note(pack, file, { was: buf.length, now: out.length, left: json.images.length - pictures.length, pictures });
      keep(false);
      after(c.packed);
      if (c.packed % 100 === 0) log(`  ${c.packed} of ${todo.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    };
    try {
      // A few files more than there are threads: each waits on several pictures, and holds its bytes the while.
      const rest = todo.filter((m) => m.size < large);
      let next = 0;
      const line = async () => {
        while (next < rest.length) await packFile(rest[next++]);
      };
      await Promise.all(Array.from({ length: count + 2 }, line));
      for (const m of todo) if (m.size >= large) await packFile(m);
    } finally {
      await threads.end();
      keep(true);
    }
    c.cores = count;
  }
  c.unwritten = [...changed];
  c.ms = Date.now() - t0;
  const cpu = process.cpuUsage(cpu0);
  c.cpuMs = (cpu.user + cpu.system) / 1000;
  return c;
}

