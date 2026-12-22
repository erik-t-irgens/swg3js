// The Top-outs page of the movement panel (the debug menu's `moveTools`): the climbs up from a hang the record holds
// (src/player/topOutRecord.ts), the newest chosen, each with how long ago it was, and the two buttons that save the chosen one
// as a tab-separated text file to his Downloads with his word in its head: It jittered, It was smooth. Drawn when the page is
// shown and when a climb is kept; nothing here runs in a frame, and while the page is up a clock of its own keeps "how long
// ago" true once a second.
//
// Every colour is one of the palette's eighteen names: `hudPage.test.ts` reads this file's stylesheet string and holds it to
// that rule.
import type { TopOut, TopOutRecorder } from '../player/topOutRecord.ts';
import type { DebugListSource } from './debugMenu.ts';

const TOP_OUT_LIST_CSS = `
.tol-note { color: var(--muted); font-size: 11px; margin: 4px 0; }
.tol-row { display: block; width: 100%; text-align: left; margin: 2px 0; }
.tol-row.on { border-color: var(--accent); color: var(--accent); }
.tol-row .tol-ago { color: var(--muted); margin-left: 8px; }
.tol-row .tol-cut { color: var(--warn); margin-left: 8px; }
.tol-acts { display: flex; gap: 6px; margin: 6px 0; }
`;

export interface TopOutListDeps {
  record: TopOutRecorder;
  /** The page's clock now, ms: the one the climbs were stamped with. */
  now(): number;
  /** The date now, for a file's name and head. */
  date(): Date;
  /** Turn the record on. */
  turnOn(): void;
  /** Hand a file over (`saveText`). */
  save(name: string, text: string): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** How long ago, in words. */
export function agoWords(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${s % 60} s ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`;
}

const two = (n: number) => String(n).padStart(2, '0');

/** A moment as a file's name has it: `20261222-140322`. */
export function fileStamp(d: Date): string {
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}

/** A text file handed to the browser to keep in Downloads. */
export function saveText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // (Let go of once the browser has had the time to take it.)
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export class TopOutList implements DebugListSource {
  readonly label = 'Top-outs';
  private readonly deps: TopOutListDeps;
  /** The number of the climb chosen, 0 for the newest there is. */
  private chosen = 0;

  constructor(deps: TopOutListDeps) {
    this.deps = deps;
    if (!document.getElementById('top-out-list-style')) {
      const style = document.createElement('style');
      style.id = 'top-out-list-style';
      style.textContent = TOP_OUT_LIST_CSS;
      document.head.appendChild(style);
    }
  }

  /** A climb has just been kept: the newest is the one chosen again. */
  kept(): void {
    this.chosen = 0;
  }

  /** The climb the buttons save. */
  picked(): TopOut | null {
    const list = this.deps.record.list();
    return list.find((r) => r.number === this.chosen) ?? list[0] ?? null;
  }

  /** The chosen climb saved with his word; what came of it, in words. */
  saveAs(word: 'jittered' | 'smooth'): { ok: boolean; words: string } {
    const r = this.picked();
    if (!r) return { ok: false, words: 'no climb is kept yet' };
    const when = new Date(this.deps.date().getTime() - Math.max(0, this.deps.now() - r.at));
    r.head = [['climbed at', fileStamp(when)], ...r.head.filter((h) => h[0] !== 'climbed at')];
    const name = `topout-${word}-${fileStamp(when)}.tsv`;
    this.deps.save(name, this.deps.record.text(r, word));
    return { ok: true, words: `saved to your Downloads: ${name} (${r.rows} frames${r.cut ? ', cut short' : ''})` };
  }

  draw(into: HTMLElement, say: (text: string, tone: '' | 'ok' | 'bad' | 'warn') => void, redraw: () => void): void {
    const rec = this.deps.record;
    const list = rec.list();
    if (!rec.on) {
      const on = el('button', '', 'Record top-outs');
      on.type = 'button';
      on.addEventListener('click', () => {
        this.deps.turnOn();
        say('recording: climb up from a hang, then come back here', 'ok');
        redraw();
      });
      into.append(el('div', 'tol-note', 'The record is off.'), on);
    }
    if (!list.length) {
      into.append(el('div', 'tol-note', rec.recording ? 'A climb is being recorded.' : 'No climb is kept yet. With the record on, climb up from a hang: each one is kept by itself, the last three.'));
      return;
    }
    const picked = this.picked();
    const agos: { e: HTMLElement; at: number }[] = [];
    for (const r of list) {
      const b = el('button', `tol-row${r === picked ? ' on' : ''}`, `Climb ${r.number}, ${rec.seconds(r).toFixed(1)} s, ${r.rows} frames${r.word ? `, saved: ${r.word}` : ''}`);
      b.type = 'button';
      const ago = el('span', 'tol-ago', agoWords(this.deps.now() - r.at));
      agos.push({ e: ago, at: r.at });
      b.append(ago);
      if (r.cut) b.append(el('span', 'tol-cut', 'cut short'));
      b.title = r.ended;
      b.addEventListener('click', () => {
        this.chosen = r.number;
        redraw();
      });
      into.append(b);
    }
    const acts = el('div', 'tol-acts');
    for (const [words, word] of [['It jittered', 'jittered'], ['It was smooth', 'smooth']] as const) {
      const b = el('button', '', words);
      b.type = 'button';
      b.title = 'save the chosen climb to your Downloads, with this said in its head';
      b.addEventListener('click', () => {
        const done = this.saveAs(word);
        redraw();
        say(done.words, done.ok ? 'ok' : 'warn');
      });
      acts.append(b);
    }
    into.append(acts, el('div', 'tol-note', 'Saves the climb chosen above. Both kinds are of use: a smooth one is what a jittering one is laid beside.'));
    this.keepAgo(agos);
  }

  private clock = 0;
  /** "How long ago" kept true once a second while the page is up, and let go of as soon as it is not. */
  private keepAgo(agos: { e: HTMLElement; at: number }[]): void {
    window.clearInterval(this.clock);
    this.clock = window.setInterval(() => {
      if (!agos.length || !agos[0].e.isConnected || agos[0].e.offsetParent === null) {
        window.clearInterval(this.clock);
        return;
      }
      for (const a of agos) a.e.textContent = agoWords(this.deps.now() - a.at);
    }, 1000);
  }
}
