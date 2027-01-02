// The datapad: what the player keeps, as a list; the one that is picked turning in the projector's light; what is known of it, and what
// can be done with it, the thing one came for as the biggest button. What every line says is made in `src/own/pad.ts`; this only lays
// it out and hands the presses on.
//
// It is a tab of the player's own menu and wears that menu's frame. Each region is written only when its words have changed, so a list
// that is asked again twice a second keeps its scroll, its focus and a press half made.
import { INVENTORY_TABS, tabStrip, wireTabs } from './tabs.ts';
import { escapeHtml } from './catalogue.ts';
import type { PadAct, PadDo, PadFacts, PadModel } from '../own/pad.ts';

/** How often the words are asked again while it is open, and while a repair runs (ms): a place in metres changes with every step. */
const ASK_EVERY = 500;
const WORK_EVERY = 120;
/** A house in a few strokes, where there is no model to turn: on the 24 box of our other marks. */
const HOUSE_MARK = 'M4 19V9l8-5 8 5v10 M8 19v-6h8v6';

export interface DatapadDeps {
  /** The window's words for the row that is picked. */
  model(pick: string): PadModel | null;
  /** A button pressed, on the row that is picked. */
  act(what: PadDo, key: string): void;
  /** A number pressed: the picked ride to that place of the ring, or off it where it sits there already. */
  ring(at: number, key: string): void;
  /** Draw the picked thing on the stage, turned so far; false while there is nothing to draw (yet). */
  light(canvas: HTMLCanvasElement, key: string, turn: number): boolean;
  /** No motion of its own, by the player's setting. */
  still(): boolean;
}

export class DatapadUi {
  readonly root: HTMLElement;
  open = false;
  onTab: (id: string) => void = () => {};
  /** A close the player asked for (the button, or a click beside the window): the game gives the mouse back. */
  onClose: () => void = () => {};
  /** The row that is picked, kept while the game runs. */
  pick = '';

  private readonly deps: DatapadDeps;
  private readonly parts: Record<'list' | 'title' | 'facts' | 'work' | 'foot' | 'count', HTMLElement>;
  private readonly canvas: HTMLCanvasElement;
  private readonly mark: HTMLElement;
  private readonly wrote = new Map<string, string>();
  private now: PadModel | null = null;
  /** The button that waits for its second press. */
  private sure: PadDo | '' = '';
  private turn = 0.7;
  private held = false;
  private raf = 0;
  private last = 0;
  private asked = 0;

  constructor(parent: HTMLElement, deps: DatapadDeps) {
    this.deps = deps;
    this.root = document.createElement('div');
    this.root.id = 'datapad';
    this.root.className = 'overlay hidden';
    this.root.innerHTML = `
      <div class="wardrobe-panel" tabindex="-1">
        <div class="wardrobe-header">
          ${tabStrip(INVENTORY_TABS, 'datapad')}
          <span class="count"></span>
          <button class="close">Close</button>
        </div>
        <div class="pad-main">
          <div class="pad-list"></div>
          <div class="pad-stage"><canvas class="pad-light"></canvas><div class="pad-mark" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HOUSE_MARK}"/></svg></div><div class="pad-title"></div></div>
          <div class="pad-side"><div class="pad-facts"></div><div class="pad-work"></div></div>
          <div class="pad-foot"></div>
        </div>
      </div>`;
    parent.appendChild(this.root);
    const q = (s: string): HTMLElement => this.root.querySelector<HTMLElement>(s)!;
    this.parts = { list: q('.pad-list'), title: q('.pad-title'), facts: q('.pad-facts'), work: q('.pad-work'), foot: q('.pad-foot'), count: q('.count') };
    this.canvas = this.root.querySelector<HTMLCanvasElement>('.pad-light')!;
    this.mark = q('.pad-mark');
    wireTabs(this.root, 'datapad', (id) => this.onTab(id));
    q('.close').addEventListener('click', () => this.dismiss());
    this.root.addEventListener('click', (e) => this.click(e));
    this.root.addEventListener('keydown', (e) => this.key(e));
    const stage = q('.pad-stage');
    stage.addEventListener('pointerdown', (e) => {
      this.held = true;
      stage.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (this.held) this.turn += e.movementX * 0.01;
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(end, () => (this.held = false));
  }

  private dismiss(): void {
    this.hide();
    this.onClose();
  }

  show(): void {
    this.open = true;
    this.sure = '';
    this.root.classList.remove('hidden');
    this.refresh();
    this.root.querySelector<HTMLElement>('.wardrobe-panel')!.focus({ preventScroll: true });
    this.last = 0;
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  hide(): void {
    this.open = false;
    this.root.classList.add('hidden');
    cancelAnimationFrame(this.raf);
  }

  private frame(t: number): void {
    if (!this.open) return;
    this.raf = requestAnimationFrame((n) => this.frame(n));
    const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0;
    this.last = t;
    if (!this.held && !this.deps.still()) this.turn += dt * 0.22;
    if (t - this.asked >= (this.now?.picked?.work ? WORK_EVERY : ASK_EVERY)) this.refresh();
    const key = this.now?.picked?.key ?? '';
    const drawn = key !== '' && this.deps.light(this.canvas, key, this.turn);
    this.canvas.hidden = !drawn;
    this.mark.hidden = drawn || !this.now?.picked || this.now.picked.whole !== null;
  }

  /** The words asked again, and written where they have changed. */
  refresh(): void {
    this.asked = performance.now();
    const m = this.deps.model(this.pick);
    this.now = m;
    if (!m) return;
    const was = this.pick;
    this.pick = m.picked?.key ?? '';
    if (was !== this.pick) this.sure = '';
    const esc = escapeHtml;
    this.write('list', m.groups.map((g) => `<h3>${esc(g.title)}</h3>${g.rows.map((r) => `<button class="pad-row${r.key === this.pick ? ' on' : ''}${r.tone ? ` ${r.tone}` : ''}" data-pick="${esc(r.key)}" title="${esc(r.name)}"${r.key === this.pick ? ' aria-current="true"' : ''}><b>${r.fresh ? '<i class="pad-new" title="new"></i>' : ''}${esc(r.name)}${r.fav ? '<i class="pad-star" title="starred">★</i>' : ''}</b><small>${esc(r.where)}</small></button>`).join('')}`).join(''));
    const p = m.picked;
    this.write('title', p ? `<h2>${esc(p.name)}</h2><p>${esc(p.line)}</p>` : '');
    this.write('facts', p ? this.factsHtml(p) : '');
    this.write('work', p?.work ? `<span class="pad-gauge"><i style="width:${Math.round(p.work.share * 100)}%"></i></span><small>${esc(p.work.words)}</small>` : '');
    this.write('foot', `${m.foot ? `<p>${esc(m.foot)}</p>` : ''}${m.ring ? `<div class="pad-ring">${m.ring.map((s, i) => `<button class="pad-seat${s?.here ? ' on' : ''}${s ? '' : ' empty'}" data-ring="${i}"${s ? ` title="${esc(s.name)}"` : ''}><em>${i + 1}</em>${s ? esc(s.name) : 'empty'}</button>`).join('')}</div>` : ''}`);
    const n = m.groups.reduce((a, g) => a + g.rows.filter((r) => !/^(beside|lend:)/.test(r.key)).length, 0);
    this.write('count', n ? `${n} kept` : '');
  }

  private factsHtml(p: PadFacts): string {
    const esc = escapeHtml;
    const whole = p.whole === null ? '' : `<div><dt>Condition</dt><dd class="pad-whole${p.whole < 0.34 ? ' bad' : ''}"><span class="pad-gauge"><i style="width:${Math.round(p.whole * 100)}%"></i></span>${Math.round(p.whole * 100)}%</dd></div>`;
    const button = (a: PadAct): string => {
      const asks = a.sure && this.sure === a.do;
      return `<button data-do="${a.do}" class="${a.main ? 'main' : ''}${asks ? ' sure' : ''}"${a.why ? ' disabled' : ''}>${esc(asks ? a.sure! : a.label)}</button>${a.why ? `<p class="pad-why">${esc(a.why)}</p>` : ''}`;
    };
    return `<dl>${whole}${p.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="pad-acts">${p.acts.map(button).join('')}</div>${p.note ? `<p class="pad-note">${esc(p.note)}</p>` : ''}`;
  }

  /** A region written where its words have changed; a button that had the keyboard has it again. */
  private write(name: keyof DatapadUi['parts'], html: string): void {
    if (this.wrote.get(name) === html) return;
    this.wrote.set(name, html);
    const el = this.parts[name];
    const had = document.activeElement as HTMLElement | null;
    const mine = had && el.contains(had) ? had : null;
    const back = mine ? (mine.dataset.pick !== undefined ? '[aria-current]' : mine.dataset.do ? `[data-do="${mine.dataset.do}"]` : mine.dataset.ring ? `[data-ring="${mine.dataset.ring}"]` : '') : '';
    el.innerHTML = html;
    if (mine) ((back && el.querySelector<HTMLElement>(back)) || this.root.querySelector<HTMLElement>('.wardrobe-panel'))?.focus({ preventScroll: true });
  }

  private click(e: MouseEvent): void {
    if (e.target === this.root) {
      this.dismiss();
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.pick !== undefined) this.choose(b.dataset.pick);
    else if (b.dataset.ring !== undefined) this.seat(Number(b.dataset.ring));
    else if (b.dataset.do) this.press(b.dataset.do as PadDo);
  }

  private choose(key: string): void {
    this.pick = key;
    this.sure = '';
    this.refresh();
  }

  private seat(at: number): void {
    if (!this.now?.ring || !this.pick) return;
    this.deps.ring(at, this.pick);
    this.refresh();
  }

  private press(what: PadDo): void {
    const a = this.now?.picked?.acts.find((o) => o.do === what);
    if (!a || a.why) return;
    if (a.sure && this.sure !== what) {
      this.sure = what;
      this.refresh();
      return;
    }
    this.sure = '';
    this.deps.act(what, this.pick);
    if (this.open) this.refresh();
  }

  /** Up and down go through the list, Enter does what the big button does, and 1 to 6 give the ride that place. */
  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const keys = this.now?.groups.flatMap((g) => g.rows.map((r) => r.key)) ?? [];
    const i = keys.indexOf(this.pick);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && keys.length) {
      e.preventDefault();
      this.choose(keys[Math.max(0, Math.min(keys.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]);
      this.parts.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) {
      const main = this.now?.picked?.acts.find((a) => a.main);
      if (main) this.press(main.do);
    } else if (/^Digit[1-6]$/.test(e.code)) this.seat(Number(e.code.slice(5)) - 1);
  }
}
