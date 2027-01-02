// The truth the server keeps between runs: the players it knows, their characters, the things they
// own (a row per item, whose shape is the ledger's: see ledger.mjs), the buildings they have put
// down (a row per house, whose shape is homes.mjs's), the props they have put down (a row per prop,
// whose shape is propsKept.mjs's), the travel tickets each character holds (tickets.mjs), each character's story book (whose shape is
// `src/story/book.ts`'s, through stories.mjs), each character's progress record (whose shape is
// `src/progress/record.ts`'s, through progress.mjs) and the switches it was started with. One file you can
// read, plus a log of the changes since it was last written.
//
// How it is written, and why: the snapshot goes to `world.json.tmp`, is flushed to the disk and
// only then renamed over `world.json`, so a machine that loses power mid-write still has the last
// good file. Every change is a line of JSON in `world.log` with a sequence number, appended and
// flushed as it happens, so nothing between snapshots is lost either; on start the snapshot is read
// and any line newer than it is replayed. The log is truncated only after a new snapshot has been
// flushed and renamed.
//
// On Windows a rename over a file another program is holding open throws EPERM or EBUSY, so the
// rename is tried a few times and then left until the next scheduled write -- which is safe, because
// the log still holds everything. If you have `world.json` open in an editor the server simply writes
// later. It never tries again sooner than that: a snapshot that cannot go in place is usually held
// open for as long as an editor is, and a quick retry is a full write and an fsync of the whole world
// every time, which is a disk thrashed and a log filled for nothing.
//
// Not a database: what is kept here is a few hundred kilobytes you can read with any editor. The one part
// that can grow past that is the words of the story's journals (`storyTexts`, stories.mjs), kept once for
// everybody by their hash: past `textsApart` bytes they are written to `story-texts.json` beside the world,
// the same way and first, and `world.json` names that file rather than carrying them. They only ever grow, so
// a texts file newer than its world is never wrong, only fuller.
// Dependency-free, node's own modules only.

import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { applyItems } from './ledger.mjs';
import { applyHomes } from './homes.mjs';
import { applyProps } from './propsKept.mjs';
import { applyPurse } from './purse.mjs';
import { applyTickets } from './tickets.mjs';
import { applyStory, readStories } from './stories.mjs';
import { applyProgressRec, readProgress } from './progress.mjs';
import { applyWorldStates } from './worldState.mjs';

/** The shape of the file. A file written by a newer server is left alone and not played into. */
export const STORE_VERSION = 1;

/**
 * How often a snapshot is written when anything has changed, and how many times a rename that was
 * refused for an instant is tried before it is left until the next write. Both are ours, invented
 * for this pass and kept together; the server carries them in its own `TUNING` so that
 * `--set store.saveEvery=10000` moves one for a run.
 */
export const STORE_TUNING = { saveEvery: 30000, renameTries: 3, textsApart: 4 * 1024 * 1024 };

/** The file the journal's words are written to once they pass `textsApart`. */
export const TEXTS_FILE = 'story-texts.json';

/**
 * A table keyed by something a browser chose (a player id, a character id). It has no prototype, so
 * a key like `__proto__` is a key and not a way into `Object.prototype`. The wire refuses those names
 * as well; this is the other half of the same belt.
 */
function table(from = null) {
  const out = Object.create(null);
  if (from && typeof from === 'object') for (const key of Object.keys(from)) out[key] = from[key];
  return out;
}

/**
 * An empty world: every slot that exists, each filled by the file that owns its shape. `stories` is each
 * character's story book, `storyArchive` the books a browser's copy replaced, kept whole, and `storyTexts` the
 * words of the journals by their hash (stories.mjs); `progress` each character's progress record,
 * `progressArchive` the records a browser's copy replaced and `progressOwed` the quest bonuses owed to a character
 * whose progress had not settled yet (progress.mjs); `worldStates` the admin's word on each world state (worldState.mjs).
 */
export function emptyWorld(epoch = Date.now()) {
  return { v: STORE_VERSION, seq: 0, epoch, players: table(), characters: table(), items: table(), houses: table(), props: table(), purses: table(), tickets: table(), stories: table(), storyArchive: table(), storyTexts: table(), progress: table(), progressArchive: table(), progressOwed: table(), worldStates: table(), settings: {} };
}

/**
 * Apply one change to the world in memory. The same function runs when a change is made and when
 * the log is replayed on start, so a replayed world and a live one can never drift apart.
 * Returns true when the record was understood.
 */
export function applyChange(data, rec) {
  if (!rec || typeof rec !== 'object' || typeof rec.t !== 'string') return false;
  switch (rec.t) {
    case 'player': {
      if (typeof rec.id !== 'string' || !rec.id) return false;
      const was = data.players[rec.id] ?? {};
      data.players[rec.id] = { ...was, ...rec.player, id: rec.id };
      return true;
    }
    case 'character': {
      if (typeof rec.id !== 'string' || !rec.id) return false;
      const was = data.characters[rec.id] ?? {};
      data.characters[rec.id] = { ...was, ...rec.character, id: rec.id };
      return true;
    }
    case 'characterGone': {
      if (typeof rec.id !== 'string' || !rec.id) return false;
      delete data.characters[rec.id];
      return true;
    }
    case 'settings': {
      data.settings = { ...data.settings, ...rec.settings };
      return true;
    }
    case 'world': {
      // The moment this world first ran. It is written once, on the very first start, and read back
      // every time after, so the server can say how old the world is and anything later that wants
      // to count from the world's birth has one moment to count from. The time of day is not worked
      // out from it: that is the wall clock everyone already shares (see clock.mjs).
      if (Number.isFinite(rec.epoch)) data.epoch = rec.epoch;
      return true;
    }
    default:
      // What a character owns is the ledger's shape rather than this file's, a building it has put
      // down is `homes.mjs`'s and a prop `propsKept.mjs`'s, so a record about any of them goes there to be applied: one place
      // decides what each row looks like on disk, and the same function runs when the thing happens
      // and when the log is replayed on start. Anything neither of them knows is a record from a
      // newer server: kept in the log, not understood here, and not an error.
      return applyItems(data, rec) || applyHomes(data, rec) || applyProps(data, rec) || applyPurse(data, rec) || applyTickets(data, rec) || applyStory(data, rec) || applyProgressRec(data, rec) || applyWorldStates(data, rec);
  }
}

export class Store {
  /**
   * @param {{ dir: string, epoch?: number, now?: () => number, saveEvery?: number,
   *           renameTries?: number, rename?: (from: string, to: string) => void,
   *           log?: (line: string) => void }} options
   */
  constructor({ dir, epoch = Date.now(), now = () => Date.now(), saveEvery = STORE_TUNING.saveEvery, renameTries = STORE_TUNING.renameTries, rename = renameSync, log = () => {}, textsApart = STORE_TUNING.textsApart } = {}) {
    this.dir = dir;
    this.file = join(dir, 'world.json');
    this.temp = join(dir, 'world.json.tmp');
    this.logFile = join(dir, 'world.log');
    this.textsFile = join(dir, TEXTS_FILE);
    this.textsTemp = join(dir, `${TEXTS_FILE}.tmp`);
    this.textsApart = textsApart;
    this.now = now;
    this.saveEvery = saveEvery;
    this.renameTries = renameTries;
    this.rename = rename;
    this.say = log;
    this.dirty = false;
    /**
     * The journals' words, in characters, kept as they are added rather than counted again at every save; and
     * whether any came since the words' own file was last written, which is the only time it is written again --
     * a waypoint moved must not rewrite tens of megabytes of words nobody touched.
     */
    this.textBytes = 0;
    this.textsDirty = true;
    /** Lazy changes are in the log that the disk has not been asked to keep yet (`change`). */
    this.unflushed = false;
    this.flushes = 0;
    this.timer = null;
    this.fd = -1;
    this.data = emptyWorld(epoch);
    this.load(epoch);
  }

  /** Read the snapshot and replay anything newer in the log. */
  load(epoch) {
    mkdirSync(this.dir, { recursive: true });
    // A half-written temp file is never read: it is the thing the rename was going to replace.
    for (const temp of [this.temp, this.textsTemp]) {
      if (!existsSync(temp)) continue;
      try {
        unlinkSync(temp);
        this.say('a half-written snapshot was left behind and has been thrown away');
      } catch {
        /* it can stay */
      }
    }
    let loaded = null;
    // Whether the words came whole out of a file of their own, which then needs no writing until a word is added.
    let wordsOnDisk = false;
    if (existsSync(this.file)) {
      try {
        const parsed = JSON.parse(readFileSync(this.file, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.v === STORE_VERSION) loaded = parsed;
        else this.say(`world.json is version ${parsed?.v} and this server speaks ${STORE_VERSION}: starting empty and leaving it alone`);
      } catch (err) {
        this.say(`world.json could not be read (${err instanceof Error ? err.message : String(err)}): starting empty and leaving it alone`);
      }
    }
    if (loaded) {
      // The tables are rebuilt rather than taken as they are: `JSON.parse` hands back plain objects,
      // and the keys in them came from a browser (see `table`).
      // The journal's words, when the world names a file of their own, are read from it; a file that will not
      // read leaves them empty, and the entries that name them show as not kept rather than stopping the world.
      let texts = loaded.storyTexts;
      if (loaded.storyTextsFile === TEXTS_FILE) {
        try {
          texts = existsSync(this.textsFile) ? JSON.parse(readFileSync(this.textsFile, 'utf8')) : {};
          wordsOnDisk = existsSync(this.textsFile);
        } catch (err) {
          this.say(`${TEXTS_FILE} could not be read (${err instanceof Error ? err.message : String(err)}): the journals' words start empty`);
          texts = {};
        }
      }
      this.data = { ...emptyWorld(loaded.epoch ?? epoch), ...loaded, players: table(loaded.players), characters: table(loaded.characters), items: table(loaded.items), houses: table(loaded.houses), props: table(loaded.props), purses: table(loaded.purses), tickets: table(loaded.tickets), stories: table(loaded.stories), storyArchive: table(loaded.storyArchive), storyTexts: table(texts), progress: table(loaded.progress), progressArchive: table(loaded.progressArchive), progressOwed: table(loaded.progressOwed), worldStates: table(loaded.worldStates) };
      delete this.data.storyTextsFile;
      // A story book's own tables are keyed by a browser too, a level further down: they are rebuilt
      // before the log is played back onto them, so a replayed change meets the book a live one did. A
      // progress record's the same way.
      readStories(this.data);
      readProgress(this.data);
      this.say(`world.json read: ${Object.keys(this.data.players).length} players, ${Object.keys(this.data.characters).length} characters, up to change ${this.data.seq}`);
    }
    let knownEpoch = !!loaded && Number.isFinite(loaded.epoch);
    let replayed = 0;
    if (existsSync(this.logFile)) {
      const text = readFileSync(this.logFile, 'utf8');
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        let rec;
        try {
          rec = JSON.parse(line);
        } catch {
          // The last line of a log a power cut caught mid-write: skipped, and nothing after it.
          this.say('the last line of world.log was half written and has been skipped');
          break;
        }
        const q = Number(rec?.q);
        if (!Number.isFinite(q) || q <= this.data.seq) continue;
        if (applyChange(this.data, rec)) replayed++;
        if (rec.t === 'world' && Number.isFinite(rec.epoch)) knownEpoch = true;
        if (rec.t === 'storyText') wordsOnDisk = false;
        this.data.seq = q;
      }
      if (replayed) this.say(`world.log replayed: ${replayed} changes since the snapshot, now at change ${this.data.seq}`);
    }
    const texts = this.data.storyTexts ?? {};
    for (const h of Object.keys(texts)) this.textBytes += typeof texts[h] === 'string' ? texts[h].length : 0;
    this.textsDirty = !wordsOnDisk;
    this.fd = openSync(this.logFile, 'a');
    // A world that has never said when it began says so now, so every start after this one knows how
    // old the world is rather than calling it new.
    if (!knownEpoch) this.change({ t: 'world', epoch: this.data.epoch });
    if (this.saveEvery > 0) {
      this.timer = setInterval(() => this.saveNow(), this.saveEvery);
      if (typeof this.timer.unref === 'function') this.timer.unref();
    }
  }

  /**
   * Make a change: stamp it with the next sequence number, apply it, and put it in the log at once.
   * Changes here are rare (a player registering, a character's record, a switch), so the flush per
   * change costs nothing on the path anything is sent on.
   *
   * `lazy` is for the one kind of change that comes in a stream: a job's counter moving (a kill, an observe
   * step's watch opening). It is applied and written to the log in its place like any other, so the order of
   * the log is never wrong, but the disk is not asked to flush it: the next change that is not lazy flushes
   * it with itself, and so does `flush`, which the story calls every few seconds and when a character goes.
   * What a power cut can cost is a counter a few seconds back, never a reward or a step done, and a fight is
   * not an fsync a kill.
   */
  change(rec, { lazy = false } = {}) {
    const stamped = { ...rec, q: ++this.data.seq, at: this.now() };
    // A journal's words, new to the world: counted, and the words' own file is due to be written again.
    const word = rec?.t === 'storyText' && typeof rec.h === 'string' && !Object.hasOwn(this.data.storyTexts ?? {}, rec.h);
    applyChange(this.data, stamped);
    if (word && Object.hasOwn(this.data.storyTexts ?? {}, rec.h)) {
      this.textBytes += this.data.storyTexts[rec.h].length;
      this.textsDirty = true;
    }
    this.dirty = true;
    try {
      writeSync(this.fd, `${JSON.stringify(stamped)}\n`);
      if (lazy) this.unflushed = true;
      else {
        fsyncSync(this.fd);
        this.unflushed = false;
      }
    } catch (err) {
      this.say(`world.log could not be written (${err instanceof Error ? err.message : String(err)})`);
    }
    return stamped;
  }

  /** Flush whatever lazy changes the log holds that the disk has not been asked to keep yet. True when there were some. */
  flush() {
    if (!this.unflushed || this.fd < 0) return false;
    try {
      fsyncSync(this.fd);
      this.unflushed = false;
      this.flushes = (this.flushes ?? 0) + 1;
      return true;
    } catch (err) {
      this.say(`world.log could not be flushed (${err instanceof Error ? err.message : String(err)})`);
      return false;
    }
  }

  /**
   * Write the snapshot if anything has changed: a temp file, flushed, then renamed over the old one,
   * then the log truncated. Returns `{ written, tries, error }`. The file is written once and only
   * the rename is tried again, because a rename is a syscall and the write is the whole world; and
   * when the last try fails nothing is scheduled -- the next ordinary write is the next attempt, so
   * a world.json somebody is holding open can never turn into a loop of writes and fsyncs.
   */
  saveNow() {
    if (!this.dirty) return { written: false, tries: 0, error: null };
    // The journals' words, once they pass `textsApart`, go to a file of their own and go first: the world that
    // names that file must never be in place before the words it no longer carries. That file is written only
    // when a word has been added since it last was; otherwise the one in place already holds every word.
    const texts = this.data.storyTexts ?? {};
    const apart = this.textBytes > this.textsApart;
    if (apart && (this.textsDirty || !existsSync(this.textsFile))) {
      let words;
      try {
        words = JSON.stringify(texts);
      } catch (err) {
        this.say(`the journals' words could not be turned into a file: ${err instanceof Error ? err.message : String(err)}`);
        return { written: false, tries: 0, error: err };
      }
      try {
        const fd = openSync(this.textsTemp, 'w');
        writeSync(fd, words);
        fsyncSync(fd);
        closeSync(fd);
      } catch (err) {
        this.say(`${TEXTS_FILE} could not be written (${err instanceof Error ? err.message : String(err)}); the log still has everything`);
        return { written: false, tries: 0, error: err };
      }
      let placed = false;
      let error = null;
      for (let tries = 1; tries <= this.renameTries && !placed; tries++) {
        try {
          this.rename(this.textsTemp, this.textsFile);
          placed = true;
        } catch (err) {
          error = err;
        }
      }
      if (!placed) {
        this.say(`${TEXTS_FILE} could not be put in place (${error instanceof Error ? error.message : String(error)}); the log still has everything`);
        return { written: false, tries: this.renameTries, error };
      }
      this.textsDirty = false;
    }
    let text;
    try {
      text = JSON.stringify(apart ? { ...this.data, storyTexts: undefined, storyTextsFile: TEXTS_FILE } : this.data, null, 1);
    } catch (err) {
      this.say(`the world could not be turned into a file: ${err instanceof Error ? err.message : String(err)}`);
      return { written: false, tries: 0, error: err };
    }
    try {
      const fd = openSync(this.temp, 'w');
      writeSync(fd, text);
      fsyncSync(fd);
      closeSync(fd);
    } catch (err) {
      this.say(`the snapshot could not be written (${err instanceof Error ? err.message : String(err)}); the log still has everything`);
      return { written: false, tries: 0, error: err };
    }
    let error = null;
    for (let tries = 1; tries <= this.renameTries; tries++) {
      try {
        this.rename(this.temp, this.file);
        this.dirty = false;
        this.truncateLog();
        return { written: true, tries, error: null };
      } catch (err) {
        error = err;
      }
    }
    const when = this.saveEvery > 0 ? `in ${Math.round(this.saveEvery / 1000)} s` : 'the next time the world is written';
    this.say(`the snapshot could not be put in place after ${this.renameTries} tries (${error instanceof Error ? error.message : String(error)}); the log still has everything, and the next try is ${when}`);
    return { written: false, tries: this.renameTries, error };
  }

  /**
   * Empty the log, which is only ever done once a snapshot newer than it is in place. Windows will
   * not let a file opened for appending be cut short (`EPERM: ftruncate`), so the handle is closed,
   * the file written empty and the handle opened again -- which is safe here because nothing may be
   * written between the snapshot being renamed into place and this.
   */
  truncateLog() {
    try {
      if (this.fd >= 0) closeSync(this.fd);
      writeFileSync(this.logFile, '');
      this.fd = openSync(this.logFile, 'a');
    } catch (err) {
      this.say(`world.log could not be emptied (${err instanceof Error ? err.message : String(err)})`);
      if (this.fd < 0) {
        try {
          this.fd = openSync(this.logFile, 'a');
        } catch {
          this.say('and world.log could not be opened again: changes from here are only in memory until the next snapshot');
        }
      }
    }
  }

  /** A line for the log and the status page. */
  describe() {
    return `${Object.keys(this.data.players).length} players, ${Object.keys(this.data.characters).length} characters, change ${this.data.seq}${this.dirty ? ' (unsaved)' : ''}`;
  }

  /** Write everything out and close the log: what a clean shutdown does. */
  close() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.flush();
    this.saveNow();
    if (this.fd >= 0) {
      try {
        closeSync(this.fd);
      } catch {
        /* going anyway */
      }
      this.fd = -1;
    }
  }
}

/** Start a store in a folder, making it if it is not there. */
export function openStore(options) {
  if (!options?.dir) throw new Error('a store needs a folder');
  if (!existsSync(options.dir)) mkdirSync(options.dir, { recursive: true });
  return new Store(options);
}

/** Only used by the tests: write a snapshot by hand. */
export function writeSnapshot(dir, data) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'world.json'), JSON.stringify(data, null, 1));
}
