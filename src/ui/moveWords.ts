// The movement tools' words: up to eight beside the lines (src/ui/moveLines.ts), and each graph's name and the two ends of its
// scale (src/ui/moveGraphs.ts). The overlay canvas draws no text, so they are page elements, made the first time a tool is
// turned on and kept.
//
// A word that follows a foot moves nearly every frame, so what it says and where it stands are picked out of tables of ready
// strings and written only when they change: no string is made in a frame. A graph's two numbers are made when its scale changes,
// which is seldom. Children of `#ui`, so the hide key takes them with the rest of the display.
//
// Every colour is one of the palette's eighteen names: `hudPage.test.ts` reads this file's stylesheet string and holds it to
// that rule.
import { GRAPHS, GRAPH_LEFT, GRAPH_TUNE, GRAPH_WORDS, SLOTS, type MoveGraphs } from './moveGraphs.ts';
import { LEFT_WORDS, WORDS, wordTables, type MoveLines } from './moveLines.ts';

const MOVE_WORDS_CSS = `
#move-words { position: absolute; inset: 0; pointer-events: none; font-size: 11px; line-height: 14px; color: var(--ink); white-space: nowrap; text-shadow: 0 0 2px var(--void), 0 0 3px var(--void), 0 1px 2px var(--void); }
#move-words[hidden], #move-words [hidden] { display: none; }
#move-words > * { position: absolute; }
#move-words .mw-line { margin: -7px 0 0 9px; }
#move-words .mw-before { margin-left: -9px; transform: translateX(-100%); }
#move-words .mw-end { color: var(--muted); }
#move-words .mw-left { color: var(--accent); }
#move-words .mw-right { color: var(--hot); }
`;

/** The widest screen a place is ready for, CSS pixels; a word past it stands at its end. */
const PLACES = 8192;

/** One graph's elements: its name with the two sides' colours, and its scale's top and bottom. */
interface GraphWords {
  title: HTMLElement;
  name: HTMLElement;
  sides: HTMLElement;
  top: HTMLElement;
  bottom: HTMLElement;
}

export class MoveWords {
  private readonly parent: HTMLElement;
  private root: HTMLElement | null = null;
  private tables: readonly (readonly string[])[] = [];
  private places: readonly string[] = [];
  private readonly lines: HTMLElement[] = [];
  private readonly graphs: GraphWords[] = [];
  private readonly said = new Int32Array(WORDS).fill(-1);
  private readonly x = new Int32Array(WORDS).fill(-1);
  private readonly y = new Int32Array(WORDS).fill(-1);
  private version = -1;
  private graphsShown = false;
  /** How many times the page was written to. */
  writes = 0;

  constructor(parent: HTMLElement) {
    this.parent = parent;
  }

  /** The elements and the tables, made when a tool is first turned on. */
  make(): void {
    if (this.root) return;
    const style = document.createElement('style');
    style.textContent = MOVE_WORDS_CSS;
    document.head.appendChild(style);
    this.tables = wordTables();
    this.places = Array.from({ length: PLACES }, (_, i) => `${i}px`);
    const root = (this.root = document.createElement('div'));
    root.id = 'move-words';
    const one = (cls: string, into: HTMLElement): HTMLElement => {
      const e = document.createElement('div');
      e.className = cls;
      into.appendChild(e);
      return e;
    };
    for (let i = 0; i < WORDS; i++) {
      // (A left foot's and a left hand's word stands before its point: seen from behind, two feet side by side would say one over the other.)
      this.lines.push(one(LEFT_WORDS.includes(i) ? 'mw-line mw-before' : 'mw-line', root));
      this.lines[i].hidden = true;
    }
    for (let i = 0; i < SLOTS; i++) {
      const title = one('mw-title', root);
      const name = document.createElement('span');
      const sides = document.createElement('span');
      for (const side of ['left', 'right']) {
        const e = document.createElement('span');
        e.className = `mw-${side}`;
        e.textContent = ` ${side}`;
        sides.appendChild(e);
      }
      title.appendChild(name);
      title.appendChild(sides);
      this.graphs.push({ title, name, sides, top: one('mw-end', root), bottom: one('mw-end', root) });
    }
    for (const g of this.graphs) this.showGraph(g, false);
    // (Over the overlay canvas, the first there, and under everything else of the display.)
    this.parent.insertBefore(root, this.parent.children[1] ?? null);
  }

  /** What the frame just drawn says. */
  show(lines: MoveLines, graphs: MoveGraphs): void {
    const root = this.root;
    if (!root) return;
    if (root.hidden) {
      root.hidden = false;
      this.writes++;
    }
    for (let i = 0; i < WORDS; i++) {
      const say = lines.wordAt[i];
      const e = this.lines[i];
      if (say !== this.said[i]) {
        this.writes++;
        if (say < 0) e.hidden = true;
        else {
          if (this.said[i] < 0) e.hidden = false;
          e.textContent = this.tables[i][say];
        }
        this.said[i] = say;
      }
      if (say < 0) continue;
      const x = Math.min(PLACES - 1, lines.wordX[i]);
      const y = Math.min(PLACES - 1, lines.wordY[i]);
      if (x !== this.x[i]) {
        this.writes++;
        this.x[i] = x;
        e.style.left = this.places[x];
      }
      if (y !== this.y[i]) {
        this.writes++;
        this.y[i] = y;
        e.style.top = this.places[y];
      }
    }
    if (graphs.on !== this.graphsShown || (graphs.on && graphs.version !== this.version)) this.showGraphs(graphs);
  }

  /** Nothing is drawn (a panel, the map, the display hidden): the words stand aside with it. */
  idle(): void {
    if (!this.root || this.root.hidden) return;
    this.root.hidden = true;
    this.writes++;
  }

  private showGraph(g: GraphWords, on: boolean): void {
    g.title.hidden = g.top.hidden = g.bottom.hidden = !on;
  }

  /** Every graph's words written again: a scale, a graph or a place has changed. */
  private showGraphs(G: MoveGraphs): void {
    this.graphsShown = G.on;
    this.version = G.version;
    this.writes++;
    for (let slot = 0; slot < SLOTS; slot++) {
      const g = this.graphs[slot];
      const kind = GRAPHS[G.slots[slot]];
      const on = G.on && G.slots[slot] !== 0;
      this.showGraph(g, on);
      if (!on) continue;
      const y = G.y[slot];
      g.name.textContent = `${kind.name}, ${kind.unit}`;
      g.sides.hidden = kind.lines.length < 2;
      g.title.style.left = `${GRAPH_LEFT}px`;
      g.title.style.top = `${y - GRAPH_WORDS + 1}px`;
      const some = G.top[slot] > G.bottom[slot];
      const places = Math.max(0, -Math.floor(Math.log10(G.step[slot] || 1) + 1e-9));
      g.top.textContent = some ? G.top[slot].toFixed(places) : '';
      g.bottom.textContent = some ? G.bottom[slot].toFixed(places) : '';
      g.top.style.left = g.bottom.style.left = `${GRAPH_LEFT + GRAPH_TUNE.width + 4}px`;
      g.top.style.top = `${y - 4}px`;
      g.bottom.style.top = `${y + GRAPH_TUNE.height - 10}px`;
    }
  }
}
