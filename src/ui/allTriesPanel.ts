// A trial's own panel, on this branch alone and never part of the game: everything that waits for a pick by eye, on one small panel at the left
// under the map, clear of the message line at the top and the debug menu at the right. The light shafts near by, how smoothly the rays are read,
// the light the haze sends, and how far storms are drawn. Each button moves a number the frame reads, so nothing is built by one. Alt with a digit
// (taken before the game sees the key) works for what is switched while looking, with the mouse steering.
import { NEAR_RAYS } from '../sky/air/nearRays.ts';
import { HAZE_READ, HAZE_WAYS } from '../sky/air/hazeRead.ts';
import { THIN_RAYS, raysAsked } from '../sky/air/thinRays.ts';
import { LONG_RAYS } from '../sky/air/longRays.ts';
import { HAZE_LIGHT } from '../sky/air/hazePhase.ts';
import { KOSCHMIEDER } from '../sky/air/airParams.ts';
import { MURK } from '../sky/air/murkApi.ts';
import { murkAt, murkShare } from '../sky/air/murkNodes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Button = { name: string; key?: string; start?: boolean; act: () => void | Promise<void>; on?: () => boolean };
type StormWay = 'today' | 'farther' | 'light' | 'card';

const D = (): Any => (window as Any).__debug;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

/** What a helper has to say, until the next one. */
let said = '';

// ---------------------------------------------------------------- the light shafts near by

/** `sight` in km: how far one would see through air that sends as much light; 0 the air as it is, -1 no shafts. */
const SHAFTS: readonly { key: string; name: string; sight: number; says: string }[] = [
  { key: '1', name: 'Off', sight: -1, says: 'no shafts near by, the game as it is.' },
  { key: '2', name: 'Real', sight: 0, says: 'what the air here really shows, often next to nothing.' },
  { key: '3', name: 'Soft', sight: 5, says: 'as in air one sees 5 km through.' },
  { key: '4', name: 'Clear shafts', sight: 2, says: 'as on a misty morning when one sees 2 km.' },
  { key: '5', name: 'Strong', sight: 1, says: 'as in air one sees 1 km through.' },
];
const shaftsNow = (): (typeof SHAFTS)[number] | undefined => SHAFTS.find((s) => (NEAR_RAYS.on ? s.sight === NEAR_RAYS.sightKm : s.sight < 0));
const here = { extra: 0.5, surface: 0.5 };
/**
 * What the strength comes to where one stands, in words. The haze of the place counts as the rule counts it (`putOn` in `airTables.ts`): air
 * already as thick as was asked for gets nothing put on, and its shafts are then its own.
 */
function strengthWords(sight: number): string {
  let on = NEAR_RAYS.strength - 1;
  const cam = D().player?.()?.camera;
  if (on > 0 && MURK.on && !MURK.underWater && Array.isArray(cam)) {
    murkAt(MURK, cam[0], cam[2], here);
    const clearAir = KOSCHMIEDER / (sight * NEAR_RAYS.strength);
    on -= (here.extra * murkShare(cam[1] - here.surface, MURK.heightM)) / clearAir;
  }
  return on > 0.05 ? ` Here the lit gaps send ${(1 + on).toFixed(on < 9 ? 1 : 0)} times the light of the clear air.` : ' The haze of this place is that thick already, so nothing is put on: the shafts here are its own.';
}
function setShafts(sight: number): void {
  NEAR_RAYS.on = sight >= 0;
  if (sight >= 0) NEAR_RAYS.sightKm = sight;
  paint();
}

// ---------------------------------------------------------------- how the rays are read

const READS: readonly { key: string; name: string; way: number; says: string }[] = [
  { key: '6', name: 'Off', way: HAZE_WAYS.plain, says: 'the rays with their steps, near by laid half as fine as in the build with the shafts alone, so a little coarser than there.' },
  { key: '7', name: 'Smooth', way: HAZE_WAYS.smooth, says: 'the same rays with the steps gone.' },
];
function setRead(way: number): void {
  HAZE_READ.way = way;
  paint();
}

// ---------------------------------------------------------------- the thin rays

function setThin(on: boolean): void {
  THIN_RAYS.on = on;
  paint();
}
function setLong(on: boolean): void {
  LONG_RAYS.on = on;
  paint();
}
/** The two numbers of the thin rays that are the owner's, each a slider with a step back and a way to its start. */
const THIN_DIALS: readonly { key: 'strength' | 'soft'; name: string; min: number; max: number; step: number; start: number }[] = [
  { key: 'strength', name: 'Strength', min: 0, max: 2, step: 0.05, start: THIN_RAYS.strength },
  { key: 'soft', name: 'Softness', min: 1, max: 4, step: 0.25, start: THIN_RAYS.soft },
];

// ---------------------------------------------------------------- far storms

/** How far storms are marched in the two ways that draw them farther, metres. */
const FARTHER = 125000;
const STORMS: readonly { way: StormWay; name: string; says: string }[] = [
  { way: 'today', name: 'Today', says: 'a storm thins out toward 80 km and is gone past it.' },
  { way: 'farther', name: 'Left', says: 'drawn out to 125 km, with today\'s light.' },
  { way: 'light', name: 'Middle', says: 'drawn out to 125 km with the full light (here on every cloud; built for good, on far storms alone).' },
  { way: 'card', name: 'Right', says: 'past 80 km a flat picture of the storm stands in for it.' },
];
let storm: StormWay = 'today';
const own: { reach: number | null; bake: number } = { reach: null, bake: 1 };
let cloudsOf: Any = null;
let tuneOf: Any = null;
let standOf: Any = null;
let alone = false;
let hidden: string[] = [];

async function parts(): Promise<void> {
  if (cloudsOf) return;
  tuneOf = await import('../sky/clouds/cloudTune.ts');
  standOf = await import('../sky/clouds/cloudStormTable.ts');
  cloudsOf = await import('../sky/clouds/cloudRun.ts');
}

async function setStorm(w: StormWay): Promise<void> {
  await parts();
  const { CLOUD_TUNE, CLOUD_STARTS } = tuneOf;
  const farther = (x: StormWay): boolean => x === 'farther' || x === 'light';
  // What stands without these buttons, read while they leave it alone: the reach is the quality's own unless somebody set it by hand.
  if (!farther(storm)) own.reach = CLOUD_STARTS.holds('stormReach') ? CLOUD_TUNE.stormReach : null;
  if (storm !== 'light') own.bake = CLOUD_TUNE.lightBake;
  storm = w;
  const reach = farther(w) ? FARTHER : own.reach;
  const r = D().clouds({ cards: w === 'card' ? { on: true, from: null } : false, tune: { march: { ...(reach === null ? {} : { stormReach: reach }), lightBake: w === 'light' ? 0 : own.bake } } });
  // A number set by hand stands whatever Quality says. Let go of it, so a move of Quality is followed again.
  if (reach === null) CLOUD_STARTS.free('stormReach');
  said = Array.isArray(r?.said) ? r.said.join('. ') : '';
  paint();
}

async function putStorm(km: number | null): Promise<void> {
  await parts();
  const r = D().clouds({ storm: km === null ? null : { km, age: 0.4 } });
  const words: string[] = Array.isArray(r?.said) ? r.said : [];
  said = words.some((s) => /no layer holding cumulonimbus/.test(s)) ? 'This world has no storm clouds of its own. Try Naboo, Corellia or Dantooine.' : '';
  paint();
}

/** The storm by itself: every other cloud layer off, or back on. */
async function setAlone(on: boolean): Promise<void> {
  await parts();
  const layers: Any[] = cloudsOf.CLOUD_RUN?.layers ?? [];
  if (on) {
    const deck = layers.find((l) => l.types.filter((t: string) => t !== 'none').every((t: string) => t === 'cumulonimbus')) ?? layers.find((l) => l.types.includes('cumulonimbus'));
    hidden = layers.filter((l) => l !== deck).map((l) => l.name);
  }
  for (const name of hidden) D().clouds({ layer: { name, on: !on } });
  if (!on) hidden = [];
  alone = on;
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

/** What stands on the screen of a storm put down by hand, in words. */
function stormWords(): string {
  const km = stormKm();
  if (km === null) return '';
  const out = [`Your storm stands ${km} km away.`];
  if (storm === 'card') {
    const c = D().clouds()?.storms?.cards as Any;
    if (!c || c.on !== true) out.push('The card is being switched on.');
    else if (c.laid) out.push(c.laid.nowKm < c.passesFromKm ? `Nearer than ${Math.round(c.passesFromKm)} km: this is the real storm.` : c.laid.nowKm < c.marchedToKm ? 'The storm is passing into its card.' : 'The card is up: this is the flat picture.');
    else if (c.making) out.push(`Making the card: row ${c.making.rows}.`);
    else out.push(km < Math.round(c.passesFromKm ?? 64) ? 'Nearer than the card is used: this is the real storm.' : 'Getting the card ready, up to a minute and a half the first time.');
  }
  return out.join(' ');
}

// ---------------------------------------------------------------- hours and places

let hourHold = 0;
/** The last press's own number. A search runs over some two seconds of frames and moves the clock as it goes, so one that is no longer the last stops. */
let sunAsked = 0;
/** The hour it was before the search under way, null while none is. */
let hourBefore: number | null = null;
let clear = false;
const FINDING = 'Finding the hour.';
/** The first sun's height at a time of the day, degrees; null once another button has been pressed. */
const sunUp = async (t: number, mine: number): Promise<number | null> => {
  D().time(((t % 1) + 1) % 1);
  await frame();
  await frame();
  return mine === sunAsked ? (D().sky().sunUpDeg as number) : null;
};
/** The first sun held at a height, degrees, on its way up or down; at the day's top (90); or let go. */
async function setSun(deg: number | null, rising = true): Promise<void> {
  const mine = ++sunAsked;
  clearInterval(hourHold);
  hourHold = 0;
  if (deg === null) {
    if (hourBefore !== null) D().time(hourBefore);
    hourBefore = null;
    if (said === FINDING) said = '';
    return paint();
  }
  hourBefore ??= D().time().time as number;
  said = FINDING;
  paint();
  const n = 48;
  const up: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = await sunUp(i / n, mine);
    if (u === null) return;
    up.push(u);
  }
  let t = up.indexOf(Math.max(...up)) / n;
  const i = up.findIndex((u, k) => (rising ? u < deg && up[(k + 1) % n] >= deg : u >= deg && up[(k + 1) % n] < deg));
  if (i >= 0) {
    let a = i / n;
    let b = (i + 1) / n;
    for (let k = 0; k < 7; k++) {
      const m = (a + b) / 2;
      const u = await sunUp(m, mine);
      if (u === null) return;
      if (u < deg === rising) a = m;
      else b = m;
    }
    t = rising ? b : a;
  }
  D().time(t);
  hourHold = window.setInterval(() => D().time(t), 250);
  hourBefore = null;
  if (said === FINDING) said = '';
  paint();
}
/** The wood the shafts were shown in, by Endor's own map. */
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

// ---------------------------------------------------------------- the panel

let box: HTMLElement | null = null;
let words: HTMLElement | null = null;
const marks: { el: HTMLButtonElement; on: () => boolean }[] = [];

function paint(): void {
  if (!box || !words) return;
  for (const m of marks) m.el.classList.toggle('on', m.on());
  const s = shaftsNow();
  const lines: string[] = [];
  if (s) lines.push(`Shafts, ${s.name}: ${s.says}${NEAR_RAYS.on && NEAR_RAYS.sun > 0 && s.sight > 0 ? strengthWords(s.sight) : ''}`);
  if (NEAR_RAYS.on && NEAR_RAYS.sun === 0) lines.push('No shafts can stand just now: the sun is down, or Shadows are off in the settings.');
  const r = READS.find((x) => x.way === HAZE_READ.way);
  if (r) lines.push(`Smooth rays, ${r.name}: ${r.says}`);
  // (Where nothing lays them on the picture their own words would tell of rays nobody sees.)
  const drawn = raysAsked();
  if ((THIN_RAYS.on || LONG_RAYS.on) && !drawn) lines.push('The thin and the long rays are not drawn just now: Effects or "God rays" is off in the game\'s own settings, under Graphics.');
  if (THIN_RAYS.on && drawn) lines.push(NEAR_RAYS.on ? 'Thin rays, On: thin light and dark lines between the leaves, laid over the soft shafts.' : 'Thin rays, On: they are laid over the light shafts near by, so they show only while those are not Off.');
  if (LONG_RAYS.on && drawn) lines.push(NEAR_RAYS.on ? 'Long rays, On: from 320 m on, hills and towers throw their shade into the haze with cleaner edges, and no glow stands on the dark side of a hill. Best with a low sun behind bare hills.' : 'Long rays, On: they begin where the light shafts near by end, so they show only while those are not Off.');
  if (HAZE_LIGHT.measured > 0) lines.push('Haze as measured: more light to the side and a small bright ring round the sun.');
  if (storm !== 'today') lines.push(`Far storms, ${STORMS.find((x) => x.way === storm)?.name}: ${STORMS.find((x) => x.way === storm)?.says}`);
  const w = stormWords();
  if (w) lines.push(w);
  if (said) lines.push(said);
  const text = lines.join('\n');
  if (words.textContent !== text) words.textContent = text;
}

function row(into: HTMLElement, title: string, buttons: readonly Button[]): void {
  const t = document.createElement('div');
  t.className = 'atp-name';
  t.textContent = title;
  const r = document.createElement('div');
  r.className = 'atp-row';
  for (const b of buttons) {
    const el = document.createElement('button');
    el.textContent = b.name;
    if (b.start) el.classList.add('start');
    if (b.key) {
      const k = document.createElement('small');
      k.textContent = b.key;
      el.append(k);
    }
    el.addEventListener('click', () => {
      el.blur();
      void b.act();
    });
    if (b.on) marks.push({ el, on: b.on });
    r.append(el);
  }
  into.append(t, r);
}

/** A slider with its number, a step back to where it stood before the last move, and its start. */
function dial(into: HTMLElement, d: (typeof THIN_DIALS)[number]): void {
  const r = document.createElement('div');
  r.className = 'atp-row atp-dial';
  const name = document.createElement('span');
  name.textContent = d.name;
  const s = document.createElement('input');
  s.type = 'range';
  s.min = String(d.min);
  s.max = String(d.max);
  s.step = String(d.step);
  const num = document.createElement('span');
  const undo = document.createElement('button');
  undo.textContent = 'Undo';
  const reset = document.createElement('button');
  reset.textContent = 'Reset';
  const past: number[] = [];
  let held: number | null = null;
  const show = (): void => {
    s.value = String(THIN_RAYS[d.key]);
    num.textContent = THIN_RAYS[d.key].toFixed(2);
  };
  const set = (v: number): void => {
    THIN_RAYS[d.key] = v;
    show();
  };
  s.addEventListener('input', () => {
    held ??= THIN_RAYS[d.key];
    set(Number(s.value));
  });
  s.addEventListener('change', () => {
    if (held !== null && held !== THIN_RAYS[d.key]) past.push(held);
    held = null;
    s.blur();
  });
  undo.addEventListener('click', () => {
    undo.blur();
    const v = past.pop();
    if (v !== undefined) set(v);
  });
  reset.addEventListener('click', () => {
    reset.blur();
    if (THIN_RAYS[d.key] !== d.start) past.push(THIN_RAYS[d.key]);
    set(d.start);
  });
  show();
  r.append(name, s, num, undo, reset);
  into.append(r);
}

function build(): void {
  const css = document.createElement('style');
  css.textContent = `#all-tries{position:fixed;left:14px;top:270px;z-index:40;width:318px;max-height:calc(100vh - 360px);overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--panel-border) transparent;box-sizing:border-box;padding:8px 10px;background:var(--panel);border:1px solid var(--panel-border);border-radius:6px;color:var(--text);font-size:11px;line-height:1.4;pointer-events:auto}
#all-tries.away{display:none}#all-tries .atp-name{margin:6px 0 2px;color:var(--muted)}#all-tries .atp-name:first-child{margin-top:0}
#all-tries .atp-row{display:flex;flex-wrap:wrap;gap:4px}
#all-tries button{padding:2px 7px;font:inherit;color:var(--text);background:color-mix(in srgb,var(--pool) 20%,transparent);border:1px solid var(--panel-border);border-radius:4px;cursor:pointer}
#all-tries button:hover,#all-tries button.on{border-color:var(--accent)}#all-tries button.on{color:var(--accent)}#all-tries button.start{font-weight:700}#all-tries button small{margin-left:5px;color:var(--muted);font-weight:400}
#all-tries .atp-dial{align-items:center;margin-top:4px}#all-tries .atp-dial span{width:52px}#all-tries .atp-dial span+input+span{width:30px;text-align:right}#all-tries .atp-dial input{flex:1;min-width:60px;accent-color:var(--accent)}
#all-tries p{margin:6px 0 0;white-space:pre-line}#all-tries .atp-hint{color:var(--muted)}#all-tries summary{margin-top:6px;color:var(--muted);cursor:pointer}`;
  document.head.append(css);
  box = document.createElement('div');
  box.id = 'all-tries';
  document.body.append(box);
  row(box, 'Light shafts near by', SHAFTS.map((s) => ({ name: s.name, key: s.key, start: s.sight === 5, act: () => setShafts(s.sight), on: () => shaftsNow() === s })));
  row(box, 'Smooth rays', READS.map((r) => ({ name: r.name, key: r.key, start: r.way === HAZE_WAYS.smooth, act: () => setRead(r.way), on: () => HAZE_READ.way === r.way })));
  row(box, 'Thin rays', [
    { name: 'Off', start: true, act: () => setThin(false), on: () => !THIN_RAYS.on },
    { name: 'On', key: '8', act: () => setThin(true), on: () => THIN_RAYS.on },
  ]);
  for (const d of THIN_DIALS) dial(box, d);
  row(box, 'Long rays', [
    { name: 'Off', start: true, act: () => setLong(false), on: () => !LONG_RAYS.on },
    { name: 'On', act: () => setLong(true), on: () => LONG_RAYS.on },
  ]);
  const light = (v: number) => (): void => {
    HAZE_LIGHT.measured = v;
    paint();
  };
  row(box, 'Light in the haze', [
    { name: 'As today', start: true, act: light(0), on: () => HAZE_LIGHT.measured === 0 },
    { name: 'As measured', key: '0', act: light(1), on: () => HAZE_LIGHT.measured === 1 },
  ]);
  row(box, 'Far storms', STORMS.map((s) => ({ name: s.name, start: s.way === 'today', act: () => setStorm(s.way), on: () => storm === s.way })));
  words = document.createElement('p');
  box.append(words);
  const more = document.createElement('details');
  const head = document.createElement('summary');
  head.textContent = 'Get there: storms, hours, places';
  more.append(head);
  row(more, 'A storm ahead of me, km', [...[60, 85, 100].map((km) => ({ name: `${km}`, act: () => putStorm(km) })), { name: 'Take it away', act: () => putStorm(null) }, { name: 'Hide the other clouds', act: () => setAlone(!alone), on: () => alone }]);
  row(more, 'The sun', [
    { name: 'Low morning', act: () => setSun(12) },
    { name: 'Higher morning', act: () => setSun(28) },
    { name: 'Noon', act: () => setSun(90) },
    { name: 'Low evening', act: () => setSun(7, false) },
    { name: 'Let the day run', act: () => setSun(null) },
  ]);
  row(more, 'The place', [
    { name: '1st: travel to Endor', act: () => void D().travel('endor') },
    { name: '2nd: to the wood', act: toWood },
    { name: 'Turn me to the sun', act: () => void D().faceSun() },
    { name: 'Clear weather', act: () => setClear(!clear), on: () => clear },
  ]);
  box.append(more);
  const hint = document.createElement('p');
  hint.className = 'atp-hint';
  hint.textContent = 'Keys: Alt with the digit on a button; Alt+8 puts the thin rays on and off; Alt+0 changes the light in the haze to and fro; Alt+9 folds this panel away and brings it back. Bold is how the game starts. "Area haze" and "Rays in the haze" are in the debug menu (`), under sky.';
  box.append(hint);
  paint();
  setInterval(() => {
    if (box && !box.classList.contains('away')) paint();
  }, 500);
}

window.addEventListener(
  'keydown',
  (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !box) return;
    const k = /^Digit(\d)$/.exec(e.code)?.[1];
    if (!k) return;
    const s = SHAFTS.find((x) => x.key === k);
    const r = READS.find((x) => x.key === k);
    if (!s && !r && k !== '8' && k !== '9' && k !== '0') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (s) setShafts(s.sight);
    else if (r) setRead(r.way);
    else if (k === '8') setThin(!THIN_RAYS.on);
    else if (k === '9') {
      box.classList.toggle('away');
      paint();
    } else {
      HAZE_LIGHT.measured = HAZE_LIGHT.measured > 0 ? 0 : 1;
      paint();
    }
  },
  true,
);

// The panel comes once somebody stands in a world whose air and clouds are drawn.
void (async () => {
  const air = await import('../sky/air/airApi.ts');
  for (;;) {
    await wait(1000);
    try {
      if (D()?.player?.()?.camera && (air.AIR as Any)?.tables?.record && D().clouds?.()?.ready) break;
    } catch {
      // (Not in a world yet.)
    }
  }
  await parts();
  build();
})();
