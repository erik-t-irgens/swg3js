// The movement pass, wave 1 (Q28, answer A): the inspector's page in the debug menu (`__debug.inspect`, its list mode), drawn by
// the game and never in a frame: the three draw channels' switches, slow motion and the frame step, the graphs (their picks,
// their window and one canvas drawn off the ring a few times a second while the page is shown). Every button sets the very
// switches `__debug.inspect` sets (src/ui/inspect.ts), so the page and the console never mean two things.
//
// Every colour is one of the palette's eighteen names: `hudPage.test.ts` reads this file's stylesheet string and holds it to
// that rule, and the canvases stroke with the palette's own live strings (`colourOf`).

import { COL, colourOf } from '../core/palette.ts';
import type { DebugListSource } from './debugMenu.ts';
import { GRAPHS, GRAPH_LINES, GRAPH_RING, GRAPH_SOURCES, INSPECT, SLOW_LEAST, inspectAny, setSlowMotion } from './inspect.ts';

const INSPECT_CSS = `
.insp-sec { border-bottom: 1px solid var(--rule); padding: 4px 0 6px; margin-bottom: 4px; }
.insp-sec > b { display: block; color: var(--accent); font: 600 12px/1.4 ui-monospace, Menlo, Consolas, monospace; margin-bottom: 3px; }
.insp-row { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; margin: 2px 0; }
.insp-row label { color: var(--muted); font-size: 11px; display: inline-flex; gap: 4px; align-items: center; }
.insp-row select { font-size: 11px; }
.insp-note { color: var(--muted); font-size: 11px; margin: 2px 0; }
.insp-val { color: var(--ink); font: 11px/1.4 ui-monospace, Menlo, Consolas, monospace; }
.dbg-panel button.insp-on { color: var(--void); background: var(--accent); border-color: var(--accent); }
.insp-canvas { display: block; width: 100%; height: 150px; background: var(--panel); border: 1px solid var(--edge); margin: 3px 0; }
.insp-key { display: flex; flex-wrap: wrap; gap: 2px 10px; font: 11px/1.4 ui-monospace, Menlo, Consolas, monospace; }
`;

/** The graphs' lines' colours, as palette indices. */
const LINE_COLS = [COL.accent, COL.hot, COL.good, COL.bad];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** A switch's button: its word, lit while on. */
function toggle(word: string, get: () => boolean, set: (on: boolean) => void): HTMLButtonElement {
  const b = el('button', '', word);
  const show = () => b.classList.toggle('insp-on', get());
  b.onclick = () => {
    set(!get());
    inspectAny();
    show();
  };
  show();
  return b;
}

export class InspectPanel implements DebugListSource {
  readonly label = 'Inspect';
  /** The page's timer (the graphs), running only while its canvas is on the page. */
  private timer = 0;

  constructor() {
    if (typeof document !== 'undefined' && !document.getElementById('inspect-style')) {
      const style = document.createElement('style');
      style.id = 'inspect-style';
      style.textContent = INSPECT_CSS;
      document.head.appendChild(style);
    }
  }

  draw(into: HTMLElement, say: (text: string, tone: '' | 'ok' | 'bad' | 'warn') => void): void {
    into.textContent = '';
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;

    // ---- the draw channels ----
    const ch = el('div', 'insp-sec');
    ch.appendChild(el('b', '', 'Draw'));
    const chRow = el('div', 'insp-row');
    chRow.append(
      toggle('Feet', () => INSPECT.feet, (on) => (INSPECT.feet = on)),
      toggle('Climbing', () => INSPECT.climb, (on) => (INSPECT.climb = on)),
      toggle('Camera', () => INSPECT.camera, (on) => (INSPECT.camera = on)),
    );
    ch.appendChild(chRow);
    ch.appendChild(el('div', 'insp-note', 'Feet: rays (blue cast, grey read back, orange the hips), the ground met (green), ankle targets (green planted, amber part way, white swinging), held feet (yellow). Climbing: the lip and its normal (orange), the hands’ line (blue), grips (green, amber easing), the feet’s wall (grey), holds (yellow held, amber reaching). Camera: its block test (blue clear, red stopped, a mark where) and the point it follows (white).'));
    into.appendChild(ch);

    // ---- time: slow motion and the frame step ----
    const tm = el('div', 'insp-sec');
    tm.appendChild(el('b', '', 'Time'));
    const tRow = el('div', 'insp-row');
    const slow = el('input');
    slow.type = 'range';
    slow.min = String(SLOW_LEAST);
    slow.max = '1';
    slow.step = '0.05';
    slow.value = String(INSPECT.scale);
    const slowVal = el('span', 'insp-val', `${INSPECT.scale.toFixed(2)}x`);
    slow.oninput = () => {
      setSlowMotion(Number(slow.value));
      slowVal.textContent = `${INSPECT.scale.toFixed(2)}x`;
    };
    const slowLab = el('label', '', 'Slow motion');
    slowLab.append(slow, slowVal);
    const whole = el('button', '', '1x');
    whole.onclick = () => {
      setSlowMotion(1);
      slow.value = '1';
      slowVal.textContent = '1.00x';
    };
    const pause = el('button', '', INSPECT.paused ? 'Resume' : 'Pause');
    pause.classList.toggle('insp-on', INSPECT.paused);
    pause.onclick = () => {
      INSPECT.paused = !INSPECT.paused;
      INSPECT.steps = 0;
      pause.textContent = INSPECT.paused ? 'Resume' : 'Pause';
      pause.classList.toggle('insp-on', INSPECT.paused);
      say(INSPECT.paused ? 'paused: Step runs one frame' : 'running', '');
    };
    const step = el('button', '', 'Step');
    step.title = 'Pause and run one frame';
    step.onclick = () => {
      if (!INSPECT.paused) {
        INSPECT.paused = true;
        pause.textContent = 'Resume';
        pause.classList.add('insp-on');
      }
      INSPECT.steps++;
    };
    tRow.append(slowLab, whole, pause, step);
    tm.appendChild(tRow);
    tm.appendChild(el('div', 'insp-note', 'Slow motion steps the simulation by that share of each real frame; no feel dial moves. Paused, the picture holds and each Step runs one frame (at the slow motion’s share).'));
    into.appendChild(tm);

    // ---- graphs ----
    const gr = el('div', 'insp-sec');
    gr.appendChild(el('b', '', 'Graphs'));
    const gRow = el('div', 'insp-row');
    gRow.appendChild(toggle('Record graphs', () => INSPECT.graphs, (on) => (INSPECT.graphs = on)));
    const win = el('select');
    for (const s of [1, 2, 5, 10, 15]) {
      const o = el('option', '', `${s} s`);
      o.value = String(s);
      if (s === INSPECT.window) o.selected = true;
      win.appendChild(o);
    }
    win.onchange = () => (INSPECT.window = Number(win.value));
    const winLab = el('label', '', 'Last');
    winLab.appendChild(win);
    const clear = el('button', '', 'Clear');
    clear.onclick = () => GRAPHS.clear();
    gRow.append(winLab, clear);
    gr.appendChild(gRow);
    const pRow = el('div', 'insp-row');
    for (let line = 0; line < GRAPH_LINES; line++) {
      const sel = el('select');
      sel.style.borderColor = colourOf(LINE_COLS[line]);
      const none = el('option', '', '(none)');
      none.value = '-1';
      sel.appendChild(none);
      GRAPH_SOURCES.forEach((s, i) => {
        const o = el('option', '', s.unit ? `${s.label} (${s.unit})` : s.label);
        o.value = String(i);
        if (GRAPHS.picks[line] === i) o.selected = true;
        sel.appendChild(o);
      });
      if (GRAPHS.picks[line] < 0) none.selected = true;
      sel.onchange = () => GRAPHS.pick(line, Number(sel.value));
      pRow.appendChild(sel);
    }
    gr.appendChild(pRow);
    const gc = el('canvas', 'insp-canvas');
    gc.width = 420;
    gc.height = 150;
    gr.appendChild(gc);
    const gKey = el('div', 'insp-key');
    gr.appendChild(gKey);
    into.appendChild(gr);

    // ---- the page's timer: the graphs, while the page is shown ----
    let seenWritten = -1;
    const tick = () => {
      if (!gc.isConnected) {
        clearInterval(this.timer);
        this.timer = 0;
        return;
      }
      if (GRAPHS.written !== seenWritten) {
        seenWritten = GRAPHS.written;
        this.drawGraphs(gc, gKey);
      }
    };
    tick();
    this.timer = setInterval(tick, 100) as unknown as number;
  }

  /** The graphs' canvas from the ring: the last `INSPECT.window` seconds, each line on its own range (its source's, widened to what it shows). */
  private drawGraphs(c: HTMLCanvasElement, key: HTMLElement): void {
    const g = c.getContext('2d');
    if (!g) return;
    const W = c.width;
    const H = c.height;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = colourOf(COL.rule);
    g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.moveTo(0, (H * k) / 4 + 0.5);
      g.lineTo(W, (H * k) / 4 + 0.5);
      g.stroke();
    }
    key.textContent = '';
    const R = GRAPHS;
    const n = R.count;
    if (n < 2) {
      key.appendChild(el('span', 'insp-note', INSPECT.graphs ? 'waiting for frames' : 'switch Record graphs on'));
      return;
    }
    const last = (R.head - 1 + GRAPH_RING) % GRAPH_RING;
    const tEnd = R.t[last];
    const span = INSPECT.window;
    for (let line = 0; line < GRAPH_LINES; line++) {
      const s = R.picks[line];
      if (s < 0) continue;
      const src = GRAPH_SOURCES[s];
      let lo = src.lo;
      let hi = src.hi;
      let now = Number.NaN;
      let most = Number.NEGATIVE_INFINITY;
      for (let k = 0; k < n; k++) {
        const i = (last - k + GRAPH_RING) % GRAPH_RING;
        if (tEnd - R.t[i] > span) break;
        const v = R.v[line][i];
        if (!(v === v)) continue;
        if (now !== now) now = v;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        if (v > most) most = v;
      }
      g.strokeStyle = colourOf(LINE_COLS[line]);
      g.beginPath();
      let started = false;
      for (let k = 0; k < n; k++) {
        const i = (last - k + GRAPH_RING) % GRAPH_RING;
        const age = tEnd - R.t[i];
        if (age > span) break;
        const v = R.v[line][i];
        if (!(v === v)) {
          started = false;
          continue;
        }
        const x = W - (age / span) * W;
        const y = H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4);
        if (started) g.lineTo(x, y);
        else g.moveTo(x, y);
        started = true;
      }
      g.stroke();
      const k = el('span', '', `${src.label} ${now === now ? now.toFixed(3) : '-'}${src.unit ? ' ' + src.unit : ''} (most ${most > Number.NEGATIVE_INFINITY ? most.toFixed(3) : '-'}, ${lo.toFixed(2)} to ${hi.toFixed(2)})`);
      k.style.color = colourOf(LINE_COLS[line]);
      key.appendChild(k);
    }
  }
}
