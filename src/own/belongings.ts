// The record of what the character in play keeps (`record.ts`), held for the session and written back: every change is a word laid on it
// here, so the day a server keeps these things it is handed the very same words (`onWord`), and until then this browser's copy is the
// only one.
//
// A change that matters is written within half a second; how worn a thing is goes with the next one (`note` in `ownPlay.ts` says when).
//
// Pure: the storage and the clock are handed in. Rule for this folder (node runs it with type stripping): every value import with
// its `.ts`, no parameter properties.

import { applyOwn, findThing, freeSeat, newRecord, onWheel, type OwnKind, type OwnRecord, type OwnState, type OwnThing, type OwnWord } from './record.ts';
import { heldBy, houseWords, housesKept, layOn, olderWords, type OlderAsks, type StandingHouse } from './older.ts';
import { loadOwn, ownersOf, saveOwn, type OwnKeep } from './ownStore.ts';

/** Seconds a change waits before it is written, so a handful of them are one write. */
const WRITE_AFTER = 0.5;

export class Belongings {
  rec: OwnRecord | null = null;
  /** Every word that was laid on, for whoever keeps these things besides this browser. */
  onWord: (word: OwnWord) => void = () => {};
  /** Said once when the browser would not keep the record: its store is full or refused. */
  onFull: () => void = () => {};
  /** The text set aside as the record was read, by its number; 0 for none. */
  aside = 0;
  /** Counts the changes, so a window knows when to draw itself again. */
  changes = 0;

  private readonly keep: OwnKeep;
  private readonly mint: (kind: string, id: string) => string;
  private dirty = false;
  private wait = 0.5;
  private told = false;

  constructor(keep: OwnKeep, mint: (kind: string, id: string) => string) {
    this.keep = keep;
    this.mint = mint;
  }

  /** The character now in play, whose record is read; null as it leaves. What was not written yet is written first. */
  use(char: string | null): void {
    this.flush();
    this.rec = null;
    this.told = false;
    this.aside = 0;
    this.changes++;
    if (!char) return;
    const got = loadOwn(this.keep, char);
    this.aside = got.set;
    this.rec = got.rec ?? newRecord(char);
  }

  /** What an older character had, brought in once: its fits and paints and every house this browser keeps. Answers how many things came. */
  older(ships: unknown, ask: Omit<OlderAsks, 'held' | 'mint'>): number {
    const rec = this.rec;
    if (!rec || rec.older === 1) return 0;
    const before = rec.things.length;
    layOn(rec, olderWords(rec, ships, housesKept(this.keep), { ...ask, mint: this.mint, held: this.heldElsewhere() }));
    this.moved();
    this.flush();
    return rec.things.length - before;
  }

  /** The deeds held to the houses standing now (`houseWords`). Writes nothing when they agree. */
  houses(houses: readonly StandingHouse[], gone: (house: string, world: string) => boolean, ask: Omit<OlderAsks, 'held' | 'mint' | 'kindOf' | 'enginesOf'>): void {
    const rec = this.rec;
    if (!rec) return;
    for (const w of houseWords(rec, houses, gone, { ...ask, mint: this.mint, held: this.heldElsewhere() })) this.word(w);
  }

  /** The houses whose deeds the other characters of this browser hold. */
  private heldElsewhere(): Set<string> {
    const held = new Set<string>();
    for (const char of ownersOf(this.keep)) if (char !== this.rec?.char) for (const h of heldBy(loadOwn(this.keep, char).rec)) held.add(h);
    return held;
  }

  /** One change laid on the record. Null when it was done, or why not. */
  word(w: OwnWord): string | null {
    if (!this.rec) return 'nobody is in play';
    const why = applyOwn(this.rec, w);
    if (why !== null) return why;
    this.moved();
    this.onWord(w);
    return null;
  }

  /**
   * A thing kept: its name, or why not. A ride takes the first free place on the ring, so a held key has it at once; what the player
   * keeps himself is not marked as new.
   */
  add(kind: OwnKind, id: string, got: number, state?: OwnState): { thing: string } | { why: string } {
    const rec = this.rec;
    if (!rec) return { why: 'nobody is in play' };
    const thing = this.mint(kind, id);
    const seat = kind === 'ride' ? freeSeat(rec) : null;
    const why = this.word({ do: 'add', thing: { thing, kind, id, got }, state: { ...(state ?? {}), ...(seat !== null ? { wheel: seat } : {}) } });
    return why === null ? { thing } : { why };
  }

  thing(name: string): OwnThing | null {
    return this.rec ? findThing(this.rec, name) : null;
  }

  state(name: string): OwnState | undefined {
    return this.rec?.state[name];
  }

  /** Who sits at a place of the ring. */
  seat(at: number): OwnThing | null {
    return this.rec ? onWheel(this.rec, at) : null;
  }

  private moved(): void {
    this.changes++;
    this.dirty = true;
    this.wait = WRITE_AFTER;
  }

  /** The clock of a write that waits: seconds of real time. */
  step(dt: number): void {
    if (!this.dirty) return;
    this.wait -= dt;
    if (this.wait <= 0) this.flush();
  }

  /** Written now, if anything waits. */
  flush(): void {
    if (!this.dirty || !this.rec) return;
    this.dirty = false;
    if (saveOwn(this.keep, this.rec) || this.told) return;
    this.told = true;
    this.onFull();
  }
}
