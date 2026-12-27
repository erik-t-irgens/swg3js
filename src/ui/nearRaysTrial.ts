// A trial's own panel, on this branch alone and never part of the game: the light shafts near by at the strengths they could have, so one of them can be picked by eye while
// moving about. A strength is told as how far one would see through air that sends as much light, the same on every world, and worked into the trial's own number from the air
// the world has now. Buttons, and Alt with a digit (taken before the game sees the key), so it works while the mouse steers.
import { NEAR_RAYS } from '../sky/air/nearRays.ts';

type Any = any;
type Way = { key: string; name: string; says: string; sight: number; lanes: number };

/** Off and real first, then stronger. `sight` in km; 0 is off, and -1 the world's own air as it is. */
const WAYS: readonly Way[] = [
  { key: '1', name: 'Off (today)', says: 'the game as it is', sight: 0, lanes: 0 },
  { key: '2', name: 'Real', says: 'what clear air really shows, which is next to nothing', sight: -1, lanes: 0 },
  { key: '3', name: 'Soft', says: 'like air one sees 5 km through', sight: 5, lanes: 0 },
  { key: '4', name: 'Clear shafts', says: 'like a misty morning when one sees 2 km', sight: 2, lanes: 0 },
  { key: '5', name: 'Strong', says: 'like air one sees 1 km through', sight: 1, lanes: 0 },
  { key: '6', name: 'Only the lanes', says: 'as strong as between the last two, but only between shades, so the ground stays clearer', sight: 4 / 3, lanes: 1 },
];

const D = (): Any => (window as Any).__debug;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

let way = WAYS[3];
let said = '';
let hourHold = 0;
let clear = false;
let airOf: Any = null;
let paramsOf: Any = null;

/** How far one sees through the air here and now, km. */
const sightNow = (): number => {
  const r = airOf?.AIR?.tables?.record;
  return r ? (paramsOf.visibilityOf(r) as number) : 0;
};
/** The trial's own number for the way chosen, in the air that stands now: read again twice a second, since weather and travel change it. */
function lay(): void {
  NEAR_RAYS.on = way.sight !== 0;
  const s = sightNow();
  NEAR_RAYS.strength = way.sight > 0 && s > 0 ? Math.max(1, s / way.sight) : 1;
  NEAR_RAYS.lanes = way.lanes;
}

const sunUp = async (t: number): Promise<number> => {
  D().time(((t % 1) + 1) % 1);
  await frame();
  await frame();
  return D().sky().sunUpDeg as number;
};
/** The morning sun held at a height, degrees, or let go. */
async function setSun(deg: number | null): Promise<void> {
  clearInterval(hourHold);
  hourHold = 0;
  if (deg === null) return paint();
  said = 'Finding the hour.';
  paint();
  const n = 48;
  const up: number[] = [];
  for (let i = 0; i < n; i++) up.push(await sunUp(i / n));
  let t = up.indexOf(Math.max(...up)) / n;
  const i = up.findIndex((u, k) => u < deg && up[(k + 1) % n] >= deg);
  if (i >= 0) {
    let a = i / n;
    let b = (i + 1) / n;
    for (let k = 0; k < 7; k++) {
      const m = (a + b) / 2;
      if ((await sunUp(m)) < deg) a = m;
      else b = m;
    }
    t = b;
  }
  D().time(t);
  hourHold = window.setInterval(() => D().time(t), 250);
  said = '';
  paint();
}
/** The wood of picture 267, by the game's own map; the button beside it goes to Endor first. */
async function toWood(): Promise<void> {
  D().teleportSwg(3900, 3900);
  await wait(2500);
  D().faceSun();
  paint();
}
function setClear(on: boolean): void {
  clear = on;
  D().weather(on ? { level: 0, snap: true } : null);
  paint();
}

let box: HTMLElement | null = null;
let words: HTMLElement | null = null;
const marks: { el: HTMLButtonElement; on: () => boolean }[] = [];
function paint(): void {
  if (!box || !words) return;
  lay();
  for (const m of marks) m.el.classList.toggle('on', m.on());
  const s = sightNow();
  const air = s <= 0 ? '' : ` One sees ${s >= 10 ? Math.round(s) : s.toFixed(1)} km here now${NEAR_RAYS.on && way.sight > 0 ? `, so this is ${NEAR_RAYS.strength.toFixed(NEAR_RAYS.strength < 10 ? 1 : 0)} times real` : ''}.`;
  const worry = NEAR_RAYS.on && NEAR_RAYS.strength > 40 ? ' That is far past what this trial can do well: patches of light in the open, and blue shafts on Kashyyyk, are faults it still has.' : '';
  words.textContent = `${way.name}: ${way.says}.${air}${worry} ${said}`;
}
function row(title: string, buttons: readonly { name: string; key?: string; act: () => void | Promise<void>; on?: () => boolean }[]): void {
  const r = document.createElement('div');
  r.className = 'nrt-row';
  const t = document.createElement('span');
  t.textContent = title;
  r.append(t);
  for (const b of buttons) {
    const el = document.createElement('button');
    el.textContent = b.key ? `${b.name}  (Alt+${b.key})` : b.name;
    el.addEventListener('click', () => {
      el.blur();
      void b.act();
    });
    if (b.on) marks.push({ el, on: b.on });
    r.append(el);
  }
  box?.append(r);
}
const pick = (w: Way): void => {
  way = w;
  paint();
};

function build(): void {
  const css = document.createElement('style');
  css.textContent = `#near-rays-trial{position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:9000;max-width:min(1180px,96vw);padding:8px 12px;background:var(--panel);border:1px solid var(--edge);color:var(--ink);font:13px/1.45 system-ui,sans-serif;border-radius:4px;pointer-events:auto}
#near-rays-trial .nrt-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:3px 0}#near-rays-trial .nrt-row>span{min-width:110px;color:var(--muted)}
#near-rays-trial button{background:var(--plate);color:var(--ink);border:1px solid var(--rule);border-radius:3px;padding:3px 9px;font:inherit;cursor:pointer}#near-rays-trial button.on{border-color:var(--accent);color:var(--accent)}
#near-rays-trial p{margin:5px 0 0;color:var(--ink)}#near-rays-trial.away{display:none}`;
  document.head.append(css);
  box = document.createElement('div');
  box.id = 'near-rays-trial';
  document.body.append(box);
  row('1. Light shafts', WAYS.map((w) => ({ name: w.name, key: w.key, act: () => pick(w), on: () => way === w })));
  row('2. The day', [
    { name: 'Low morning sun', act: () => setSun(12) },
    { name: 'Higher morning sun', act: () => setSun(28) },
    { name: 'Let the day run', act: () => setSun(null) },
    { name: 'Clear weather', key: '7', act: () => setClear(!clear), on: () => clear },
  ]);
  row('3. The place', [
    { name: '1st: travel to Endor', act: () => void D().travel('endor') },
    { name: '2nd: to the wood', key: '8', act: toWood },
    { name: 'Turn me to the sun', act: () => void D().faceSun() },
    { name: 'Hide this panel', key: '9', act: () => void box?.classList.toggle('away') },
  ]);
  words = document.createElement('p');
  box.append(words);
  paint();
  setInterval(paint, 500);
}

window.addEventListener(
  'keydown',
  (e) => {
    if (!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || !box) return;
    const k = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (!k) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const w = WAYS.find((x) => x.key === k);
    if (w) pick(w);
    else if (k === '7') setClear(!clear);
    else if (k === '8') void toWood();
    else box.classList.toggle('away');
  },
  true,
);

// The panel comes once somebody stands in a world whose air is drawn.
void (async () => {
  airOf = await import('../sky/air/airApi.ts');
  paramsOf = await import('../sky/air/airParams.ts');
  for (;;) {
    await wait(1000);
    try {
      if (D()?.player?.()?.camera && airOf.AIR?.tables?.record) break;
    } catch {
      // (Not in a world yet.)
    }
  }
  build();
})();
