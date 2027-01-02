// What stands beside the map's picture: the search box and what it finds at the left, the card of whatever is picked at the
// right, and along the foot where you are being guided. What they say is `mapRules.ts`'; this file writes it on the page and
// hears the keys and the clicks. Nothing here takes anybody anywhere: a press is handed on (`onAct`), and a click on a row or
// on a card's line opens the card of that thing.
//
// The window looks at all of it again a few times a second while it is open, since people walk about under an open map. A
// look that finds the same things writes only the distances that changed, and never takes away a button somebody may just be
// pressing.
//
// Every colour is the palette's by name. Rule for this file (node runs it with type stripping): every value import with its
// `.ts`, and nothing of the page touched before the class is made.

import { MINE, cardOf, findThings, type Card, type CardAct, type CardAsk, type CardRow, type Found, type MapThing, type MapYou } from './mapRules.ts';

export interface SideDeps {
  /** Everything on the map, as it stands now. */
  things(): readonly MapThing[];
  you(): MapYou;
  /** What a card needs to know besides: what you are guided to, what lay under the same click, and what cannot be done now. */
  ask(t: MapThing): Omit<CardAsk, 'you' | 'all' | 'gone'>;
  /** Something picked from the search or from a card's own lines, and whether the picture is to be brought to it; or the card shut (null). */
  onPick(t: MapThing | null, look: boolean): void;
  onAct(act: CardAct, t: MapThing): void;
  /** What to say when a search finds nothing. */
  nothing(text: string): string;
}

const MAP_SIDE_CSS = `
/* The column at the left takes no clicks where it is empty: the map under it is dragged and pressed. */
.map-left { position: absolute; left: 10px; top: 10px; width: clamp(190px, 30%, 250px); max-height: calc(100% - 20px); display: flex; flex-direction: column; align-items: flex-start; gap: 6px; pointer-events: none; }
.map-find { width: 100%; min-height: 0; display: flex; flex-direction: column; pointer-events: auto; }
.map-find-box { flex: none; box-sizing: border-box; width: 100%; padding: 6px 9px; font: inherit; font-size: 12px; color: var(--text); background: color-mix(in srgb, var(--void) 86%, transparent); border: 1px solid var(--panel-border); border-radius: 6px; }
.map-find-box:focus { outline: none; border-color: var(--accent); }
.map-find-box::-webkit-search-cancel-button { filter: grayscale(1); }
.map-found { min-height: 0; margin-top: 4px; overflow-y: auto; padding: 4px; background: color-mix(in srgb, var(--void) 86%, transparent); border: 1px solid var(--panel-border); border-radius: 6px; }
.map-found[hidden] { display: none; }
.map-found p { margin: 0; padding: 4px 6px; font-size: 11px; line-height: 1.4; color: var(--muted); }
/* While something is typed its answers have the column to themselves. */
.map-left.finding .map-layers { display: none; }
.map-row { display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; padding: 5px 6px; font: inherit; font-size: 12px; text-align: left; color: var(--text); background: none; border: 0; border-radius: 4px; cursor: pointer; }
.map-row:hover, .map-row.on { background: color-mix(in srgb, var(--pool) 35%, transparent); }
.map-row i { flex: none; width: 7px; height: 7px; background: currentColor; border-radius: 1px; transform: rotate(45deg); }
.map-row span { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.map-row em { flex: none; font-style: normal; font-size: 11px; color: var(--muted); }
.map-card { position: absolute; right: 10px; top: 10px; box-sizing: border-box; width: clamp(200px, 32%, 260px); max-height: calc(100% - 20px); overflow-y: auto; padding: 10px 12px; font-size: 12px; line-height: 1.45; color: var(--text); background: color-mix(in srgb, var(--void) 88%, transparent); border: 1px solid var(--panel-border); border-radius: 6px; }
.map-card[hidden] { display: none; }
.map-card h4 { margin: 0 24px 2px 0; font-size: 15px; line-height: 1.25; color: var(--accent); overflow-wrap: anywhere; }
.map-card .shut { position: absolute; right: 6px; top: 6px; width: 24px; height: 24px; padding: 0; font: inherit; font-size: 15px; line-height: 1; color: var(--muted); background: none; border: 0; cursor: pointer; }
.map-card .shut:hover { color: var(--text); }
.map-card p { margin: 0 0 6px; }
.map-card p[hidden], .map-card .yours[hidden] { display: none; }
.map-card .where { color: var(--text); }
.map-card .what, .map-card .about, .map-card .services, .map-card .facts, .map-card .note { color: var(--muted); }
.map-card .facts, .map-card .note { font-size: 11px; }
.map-card .yours { margin: 0 0 6px -6px; }
.map-card .yours p { margin: 0 0 0 6px; }
.map-card .acts { display: flex; flex-direction: column; gap: 4px; margin: 8px 0 6px; }
.map-card .acts button { padding: 6px 10px; font: inherit; font-size: 12px; text-align: left; color: var(--text); background: color-mix(in srgb, var(--pool) 35%, transparent); border: 1px solid var(--accent); border-radius: 4px; cursor: pointer; }
.map-card .acts button:hover:not(:disabled) { background: color-mix(in srgb, var(--pool) 60%, transparent); }
.map-card .acts button:disabled { opacity: 0.45; cursor: default; }
.map-card .acts button.stop { color: var(--component); border-color: var(--component); }
.map-guide { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; max-width: calc(100% - 20px); box-sizing: border-box; padding: 5px 6px 5px 12px; font-size: 12px; color: var(--text); background: color-mix(in srgb, var(--void) 88%, transparent); border: 1px solid var(--component); border-radius: 6px; }
.map-guide[hidden] { display: none; }
.map-guide span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.map-guide button { flex: none; padding: 3px 9px; font: inherit; font-size: 11px; color: var(--component); background: none; border: 1px solid var(--component); border-radius: 4px; cursor: pointer; }
`;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', words = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (words) e.textContent = words;
  return e;
}

/** Words written only where they differ, and the line gone while it has none. */
function write(e: HTMLElement, words: string): void {
  if (e.textContent !== words) e.textContent = words;
  if (e.hidden !== !words) e.hidden = !words;
}

/** A row of the search or of a card: a mark in its colour, a name, and what stands at its end. */
function rowOf(name: string, colour: string, far: string): HTMLButtonElement {
  const b = make('button', 'map-row');
  b.type = 'button';
  const mark = make('i');
  mark.style.color = `var(--${colour})`;
  b.appendChild(mark);
  b.appendChild(make('span', '', name));
  b.appendChild(make('em', '', far));
  return b;
}

export class MapSide {
  /** The column the search stands in, which the window puts its layers' boxes under. */
  readonly left: HTMLElement;
  readonly box: HTMLInputElement;
  readonly card: HTMLElement;
  readonly strip: HTMLElement;
  private readonly list: HTMLElement;
  private readonly deps: SideDeps;
  private found: Found[] = [];
  private rows: HTMLButtonElement[] = [];
  /** The answer Enter takes: the first, until the arrows say otherwise. */
  private at = 0;
  private foundKey = '';
  /** What the card is of, as it stood when it was last looked at; null for no card. */
  private shown: MapThing | null = null;
  /** It was yours and is not there any more. */
  private gone = false;
  private cardKey = '';
  private readonly lines: Record<'name' | 'where' | 'what' | 'about' | 'services' | 'facts' | 'note', HTMLElement>;
  private readonly yours: HTMLElement;
  private readonly also: HTMLElement;
  private readonly acts: HTMLElement;
  private readonly guideWords: HTMLElement;
  /** Told by the strip's button. */
  onStop: () => void = () => {};

  constructor(parent: HTMLElement, deps: SideDeps) {
    this.deps = deps;
    if (!document.getElementById('map-side-style')) {
      const style = document.createElement('style');
      style.id = 'map-side-style';
      style.textContent = MAP_SIDE_CSS;
      document.head.appendChild(style);
    }
    this.left = make('div', 'map-left');
    const find = make('div', 'map-find');
    this.box = make('input', 'map-find-box');
    this.box.type = 'search';
    this.box.placeholder = 'Find a place, a service, a friend  ( / )';
    this.box.title = 'Press / to type here';
    this.box.spellcheck = false;
    this.box.autocomplete = 'off';
    this.list = make('div', 'map-found');
    this.list.hidden = true;
    find.appendChild(this.box);
    find.appendChild(this.list);
    this.left.appendChild(find);
    this.card = make('div', 'map-card');
    this.card.hidden = true;
    const shut = make('button', 'shut', '×');
    shut.type = 'button';
    shut.title = 'Close this card';
    shut.addEventListener('click', () => this.deps.onPick(null, false));
    this.lines = { name: make('h4'), where: make('p', 'where'), what: make('p', 'what'), about: make('p', 'about'), services: make('p', 'services'), facts: make('p', 'facts'), note: make('p', 'note') };
    this.yours = make('div', 'yours');
    this.also = make('div', 'yours also');
    this.acts = make('div', 'acts');
    for (const e of [this.lines.name, shut, this.lines.where, this.lines.what, this.lines.about, this.lines.services, this.yours, this.also, this.acts, this.lines.note, this.lines.facts]) this.card.appendChild(e);
    this.strip = make('div', 'map-guide');
    this.strip.hidden = true;
    this.guideWords = make('span');
    const stop = make('button', '', 'Stop guiding me');
    stop.type = 'button';
    stop.addEventListener('click', () => this.onStop());
    this.strip.appendChild(this.guideWords);
    this.strip.appendChild(stop);
    parent.appendChild(this.left);
    parent.appendChild(this.card);
    parent.appendChild(this.strip);
    this.box.addEventListener('input', () => this.search(true));
    this.box.addEventListener('keydown', (e) => this.key(e));
  }

  /** What the card is of, or null. */
  get picked(): MapThing | null {
    return this.shown;
  }

  /** What the search stands at, for the console and the test. */
  get answers(): readonly Found[] {
    return this.found;
  }

  /** The window opened afresh: nothing typed, no card. */
  reset(): void {
    this.box.value = '';
    this.search(true);
    this.show(null);
  }

  /** Into the box, with what stands in it marked so the next letter begins anew. */
  focusBox(): void {
    this.box.focus();
    this.box.select();
  }

  /** The card of a thing, or none. */
  show(t: MapThing | null): void {
    this.shown = t;
    this.gone = false;
    if (!t) {
      if (!this.card.hidden) this.card.hidden = true;
      this.cardKey = '';
      return;
    }
    this.drawCard();
  }

  /** Where you are guided, in words, or '' for nowhere. */
  guide(words: string): void {
    write(this.guideWords, words);
    if (this.strip.hidden !== !words) this.strip.hidden = !words;
  }

  /** Looked at again, a few times a second while the map is open. */
  refresh(): void {
    if (this.found.length || this.foundKey) this.search(false);
    const t = this.shown;
    if (!t) return;
    // The thing as it stands now: somebody has walked on, or what was yours is gone, which its card then says.
    this.gone = MINE.includes(t.kind);
    for (const o of this.deps.things()) {
      if (o.key !== t.key) continue;
      this.shown = o;
      this.gone = false;
      break;
    }
    this.drawCard();
  }

  // ---- the search ----

  private search(typed: boolean): void {
    const text = this.box.value;
    const some = text.trim().length > 0;
    this.found = some ? findThings(text, this.deps.things(), this.deps.you()) : [];
    if (typed) this.at = 0;
    if (this.at >= this.found.length) this.at = 0;
    const nothing = some && !this.found.length ? this.deps.nothing(text) : '';
    const key = some ? `${nothing}|${this.found.map((f) => `${f.thing.key}~${f.thing.name}`).join('|')}` : '';
    if (key !== this.foundKey) {
      this.foundKey = key;
      this.list.textContent = '';
      this.rows = this.found.map((f) => {
        const b = rowOf(f.thing.name, f.thing.colour, f.far);
        // Two of one name, a town and a waypoint set at it, are told apart by what they are.
        if (f.thing.what) b.title = f.thing.what;
        b.addEventListener('click', () => this.take(f.thing.key));
        this.list.appendChild(b);
        return b;
      });
      if (nothing) this.list.appendChild(make('p', '', nothing));
      if (this.list.hidden !== !some) this.list.hidden = !some;
      this.left.classList.toggle('finding', some);
    } else {
      // The same answers in the same order: only how far they are can have changed.
      this.found.forEach((f, i) => {
        const far = this.rows[i]?.lastElementChild;
        if (far && far.textContent !== f.far) far.textContent = f.far;
      });
    }
    this.rows.forEach((b, i) => b.classList.toggle('on', i === this.at));
  }

  private take(key: string): void {
    const f = this.found.find((x) => x.thing.key === key);
    if (!f) return;
    // Out of the box, so the map's own keys are the map's again.
    this.box.blur();
    this.deps.onPick(f.thing, true);
  }

  private key(e: KeyboardEvent): void {
    if (e.code === 'Escape') {
      // With something typed Escape clears it and is the box's alone; with nothing it goes on and shuts the map.
      if (!this.box.value) return;
      this.box.value = '';
      this.search(true);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      const f = this.found[this.at];
      if (f) this.take(f.thing.key);
    } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      if (!this.found.length) return;
      this.at = (this.at + (e.code === 'ArrowDown' ? 1 : this.found.length - 1)) % this.found.length;
      this.rows.forEach((b, i) => b.classList.toggle('on', i === this.at));
      this.rows[this.at]?.scrollIntoView?.({ block: 'nearest' });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---- the card ----

  /** Lines of a card that open the card of another thing. */
  private write(into: HTMLElement, lines: readonly CardRow[], look: boolean, head = '', foot = ''): void {
    into.textContent = '';
    if (head) into.appendChild(make('p', 'what', head));
    for (const l of lines) {
      const b = rowOf(l.name, l.colour, look ? '' : l.what);
      b.addEventListener('click', () => {
        const o = this.deps.things().find((x) => x.key === l.key);
        if (o) this.deps.onPick(o, look);
      });
      into.appendChild(b);
    }
    if (foot) into.appendChild(make('p', 'what', foot));
    into.hidden = !lines.length;
  }

  private drawCard(): void {
    const t = this.shown!;
    const c: Card = cardOf(t, { ...this.deps.ask(t), you: this.deps.you(), all: this.deps.things(), gone: this.gone });
    const L = this.lines;
    write(L.name, c.name);
    write(L.where, c.where);
    write(L.what, c.what);
    write(L.about, c.about);
    write(L.services, c.services);
    write(L.note, c.note);
    write(L.facts, c.facts);
    // The lines and the buttons are made again only when there are others: a button must not go from under a finger.
    const key = JSON.stringify([c.key, c.yours, c.more, c.also, c.buttons]);
    if (key !== this.cardKey) {
      const other = !this.cardKey || JSON.parse(this.cardKey)[0] !== c.key;
      this.cardKey = key;
      this.write(this.yours, c.yours, true, '', c.more ? `and ${c.more} more` : '');
      // The very spot that was clicked: the picture stays where it is, and two of one name are told apart by what they are.
      this.write(this.also, c.also, false, 'Also here');
      this.acts.textContent = '';
      for (const a of c.buttons) {
        const b = make('button', a.act, a.words);
        b.type = 'button';
        b.disabled = !!a.why;
        if (a.why) b.title = a.why;
        b.addEventListener('click', () => {
          if (this.shown) this.deps.onAct(a.act, this.shown);
          this.refresh();
        });
        this.acts.appendChild(b);
      }
      if (other) this.card.scrollTop = 0;
    }
    if (this.card.hidden) this.card.hidden = false;
  }
}
