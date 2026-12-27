// A trial's own panel, on this branch alone and never part of the game: one far storm looked at in the four ways it could be drawn, so they can be picked between by
// eye. It stands a storm ahead, changes how far storms are marched, the light they take, or puts the flat card in their place, by the console's own words
// (`__debug.clouds`), and says what is on the screen now. Buttons, and Alt with a digit (taken before the game sees the key), so it works while the mouse steers.
type Any = any;
type Way = 'today' | 'farther' | 'light' | 'card';

/** How far storms are marched in the two ways that draw them farther, metres. */
const FARTHER = 125000;
/** The low sun's height, degrees. */
const LOW_SUN = 7;

const WAYS: readonly { way: Way; key: string; name: string; says: string }[] = [
  { way: 'today', key: '1', name: 'Today', says: 'the game as it is: a storm thins out toward 80 km and is gone past it' },
  { way: 'farther', key: '2', name: 'Left: farther', says: 'drawn out to 125 km, with the same light as today' },
  { way: 'light', key: '3', name: 'Middle: farther, full light', says: 'drawn out to 125 km, with the full light. In this trial that changes the light on every cloud; built for good, only far storms would get it' },
  { way: 'card', key: '4', name: 'Right: flat card', says: 'past 80 km a flat picture of the storm stands in for it; between 64 and 80 km the one passes into the other' },
];
const PLACES: readonly { km: number; key: string }[] = [
  { km: 60, key: '5' },
  { km: 85, key: '6' },
  { km: 100, key: '7' },
];

const D = (): Any => (window as Any).__debug;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

let way: Way = 'today';
let alone = false;
let said = '';
let hourHold = 0;
let base: { reach: number; bake: number } | null = null;
let cloudsOf: Any = null;
let tuneOf: Any = null;
let standOf: Any = null;
let hidden: string[] = [];

async function parts(): Promise<void> {
  if (cloudsOf) return;
  tuneOf = await import('../sky/clouds/cloudTune.ts');
  standOf = await import('../sky/clouds/cloudStormTable.ts');
  cloudsOf = await import('../sky/clouds/cloudRun.ts');
}

/** What today's way is: read while it is on, so a move of Quality is followed. */
function noteBase(): void {
  if (way !== 'today' && base) return;
  base = { reach: tuneOf.CLOUD_TUNE.stormReach, bake: tuneOf.CLOUD_TUNE.lightBake };
}

async function setWay(w: Way): Promise<void> {
  await parts();
  noteBase();
  if (!base) return;
  way = w;
  const far = w === 'farther' || w === 'light';
  const r = D().clouds({ cards: w === 'card' ? { on: true, from: null } : false, tune: { march: { stormReach: far ? FARTHER : base.reach, lightBake: w === 'light' ? 0 : base.bake } } });
  said = Array.isArray(r?.said) ? r.said.join('. ') : '';
  paint();
}

async function putStorm(km: number | null): Promise<void> {
  await parts();
  const r = D().clouds({ storm: km === null ? null : { km, age: 0.4 } });
  const words: string[] = Array.isArray(r?.said) ? r.said : [];
  const no = words.find((s) => /no layer holding cumulonimbus/.test(s));
  said = no ? 'This world has no storm clouds of its own to stand one in. Try Kashyyyk, Naboo, Corellia or Dantooine' : '';
  paint();
}

/** The storm by itself: every other cloud layer off, or back on. */
async function setAlone(on: boolean): Promise<void> {
  await parts();
  const layers: Any[] = cloudsOf.CLOUD_RUN?.layers ?? [];
  if (on) {
    const deck = layers.find((l) => l.types.filter((t: string) => t !== 'none').every((t: string) => t === 'cumulonimbus')) ?? layers.find((l) => l.types.includes('cumulonimbus'));
    hidden = layers.filter((l) => l !== deck).map((l) => l.name);
    for (const name of hidden) D().clouds({ layer: { name, on: false } });
  } else {
    for (const name of hidden) D().clouds({ layer: { name, on: true } });
    hidden = [];
  }
  alone = on;
  paint();
}

const sunUp = async (t: number): Promise<number> => {
  D().time(((t % 1) + 1) % 1);
  await frame();
  await frame();
  return D().sky().sunUpDeg as number;
};
/** The sun held at the day's top, or low and going down; or let go. */
async function setHour(h: 'noon' | 'low' | null): Promise<void> {
  clearInterval(hourHold);
  hourHold = 0;
  if (h === null) return paint();
  said = 'finding the hour';
  paint();
  const n = 48;
  const up: number[] = [];
  for (let i = 0; i < n; i++) up.push(await sunUp(i / n));
  let t = up.indexOf(Math.max(...up)) / n;
  if (h === 'low') {
    const i = up.findIndex((u, k) => u >= LOW_SUN && up[(k + 1) % n] < LOW_SUN);
    if (i >= 0) {
      let a = i / n;
      let b = (i + 1) / n;
      for (let k = 0; k < 7; k++) {
        const m = (a + b) / 2;
        if ((await sunUp(m)) >= LOW_SUN) a = m;
        else b = m;
      }
      t = a;
    }
  }
  D().time(t);
  hourHold = window.setInterval(() => D().time(t), 250);
  said = '';
  paint();
}

function stormKm(): number | null {
  const S = standOf?.STORM_STAND;
  const r = cloudsOf?.CLOUD_RUN;
  if (!S || !r || S[0] !== standOf.STOOD_BY_HAND) return null;
  const cam = D().player?.()?.camera;
  if (!Array.isArray(cam)) return null;
  const x = S[2] + r.fullDrift[S[1] * 4] - cam[0];
  const z = S[3] + r.fullDrift[S[1] * 4 + 1] - cam[2];
  return Math.round(Math.sqrt(x * x + z * z) / 1000);
}

/** What stands on the screen, in words. */
function now(): string {
  const km = stormKm();
  const lines: string[] = [];
  lines.push(km === null ? 'No storm put down yet: look where you want it, then press a distance.' : `Your storm stands ${km} km away.`);
  if (way === 'card' && km !== null) {
    const c = D().clouds()?.storms?.cards as Any;
    if (!c || c.on !== true) lines.push('The card is being switched on.');
    else if (c.laid) lines.push(c.laid.nowKm < c.passesFromKm ? `You are nearer than ${Math.round(c.passesFromKm)} km: this is the real storm now.` : c.laid.nowKm < c.marchedToKm ? `Between ${Math.round(c.passesFromKm)} and ${Math.round(c.marchedToKm)} km: the storm is passing into its card.` : 'The card is up: what you see is the flat picture.');
    else if (c.making) lines.push(`Making the card: row ${c.making.rows}.`);
    else lines.push(km < Math.round(c.passesFromKm ?? 64) ? 'Nearer than the card is used: this is the real storm.' : 'Getting the card ready. The first time after a start this can take a minute and a half.');
  }
  if (said) lines.push(said);
  return lines.join(' ');
}

let box: HTMLElement | null = null;
let words: HTMLElement | null = null;
const marks: { el: HTMLButtonElement; on: () => boolean }[] = [];
function paint(): void {
  if (!box || !words) return;
  for (const m of marks) m.el.classList.toggle('on', m.on());
  const w = WAYS.find((x) => x.way === way);
  words.textContent = `${w?.name}: ${w?.says}. ${now()}`;
}
function row(title: string, buttons: readonly { name: string; key?: string; act: () => Promise<void>; on?: () => boolean }[]): void {
  const r = document.createElement('div');
  r.className = 'fst-row';
  const t = document.createElement('span');
  t.textContent = title;
  r.append(t);
  for (const b of buttons) {
    const el = document.createElement('button');
    el.textContent = b.key ? `${b.name}  (Alt+Shift+${b.key})` : b.name;
    el.addEventListener('click', () => {
      el.blur();
      void b.act();
    });
    if (b.on) marks.push({ el, on: b.on });
    r.append(el);
  }
  box?.append(r);
}

function build(): void {
  const css = document.createElement('style');
  css.textContent = `#far-storm-trial{position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:9000;max-width:min(1180px,96vw);padding:8px 12px;background:var(--panel);border:1px solid var(--edge);color:var(--ink);font:13px/1.45 system-ui,sans-serif;border-radius:4px;pointer-events:auto}
#far-storm-trial .fst-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:3px 0}#far-storm-trial .fst-row>span{min-width:150px;color:var(--muted)}
#far-storm-trial button{background:var(--plate);color:var(--ink);border:1px solid var(--rule);border-radius:3px;padding:3px 9px;font:inherit;cursor:pointer}#far-storm-trial button.on{border-color:var(--accent);color:var(--accent)}
#far-storm-trial p{margin:5px 0 0;color:var(--ink)}#far-storm-trial.away{display:none}`;
  document.head.append(css);
  box = document.createElement('div');
  box.id = 'far-storm-trial';
  // Beside the light shafts' panel: it starts folded, at the screen's foot, and its keys want Shift as well.
  box.className = 'away';
  document.body.append(box);
  row('1. A storm ahead of me', [...PLACES.map((p) => ({ name: `${p.km} km`, key: p.key, act: () => putStorm(p.km) })), { name: 'Take it away', act: () => putStorm(null) }]);
  row('2. How it is drawn', WAYS.map((w) => ({ name: w.name, key: w.key, act: () => setWay(w.way), on: () => way === w.way })));
  row('3. The sky', [
    { name: 'Noon', act: () => setHour('noon') },
    { name: 'Low sun', act: () => setHour('low') },
    { name: 'Let the day run', act: () => setHour(null) },
    { name: 'Hide the other clouds', key: '8', act: () => setAlone(!alone), on: () => alone },
    { name: 'Hide this panel', key: '9', act: async () => void box?.classList.toggle('away') },
  ]);
  words = document.createElement('p');
  box.append(words);
  paint();
  setInterval(paint, 500);
}

window.addEventListener(
  'keydown',
  (e) => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || !box) return;
    const k = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (!k) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const w = WAYS.find((x) => x.key === k);
    const p = PLACES.find((x) => x.key === k);
    if (w) void setWay(w.way);
    else if (p) void putStorm(p.km);
    else if (k === '8') void setAlone(!alone);
    else if (k === '9') box.classList.toggle('away');
  },
  true,
);

// The panel comes once somebody stands in a world whose clouds are drawn.
void (async () => {
  for (;;) {
    await wait(1000);
    try {
      const c = D()?.clouds?.();
      if (c && typeof c === 'object' && c.on && c.ready && D().player?.()?.camera) break;
    } catch {
      // (Not in a world yet.)
    }
  }
  await parts();
  noteBase();
  build();
})();
