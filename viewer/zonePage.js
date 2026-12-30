// A space zone's own part of the page (This body, while a zone is on show): the box over every page of the zone, which says how the
// zone is filled, and the page of a body of the zone's star system. Such a body follows the system in every number until one is
// moved here; a link beside each says which it is, and pressing a broken one ties it again. Nothing here moves the system or a
// ground's sky: "Change it in the system" is the way there.
//
// Everything of the page's is handed in (`c`), so this file knows no state of its own.

import { BELT_OWN, ORBIT_RANGE, ORBIT_START, OWN_RANGE, OWN_START } from '../src/sky/system/zoneWays.js';

const theSystem = (name) => (/system$/i.test(name) ? name : `${name} system`);

/**
 * The box at the top of a zone's pages. `c`: the page's `el` and `btn`; the `zone`'s name, whether it is the owner's `own` (none of
 * SWG's), its star `system` (its name) or '' where none is made; the `way` it is filled now, and whether that system `adds` a body
 * to those that hang here; the worlds it may hang `under` ([world, name]) and the one it is `over`; the `moment` the system stands
 * at, in words; whether that system is `applied`; how many numbers are `untied`; `sun` ({ swg, moved, sent }: a zone of SWG's, its
 * sun changed on the page, and sent to the game); the switch for SWG's own placements (`swgOwn`) and in true orbit where the zone
 * hangs (`where`), each made already, and the names of what of SWG's is put `away` there; and what each control does.
 */
export function zoneBox(c) {
  const { el, btn } = c;
  const box = el('div', { class: 'zonebox' });
  const name = c.system && theSystem(c.system);
  box.append(el('h4', { text: 'This zone\'s sky' }));
  const way = (id, words, title, off = false) => {
    const b = btn(words, title, () => c.setWay(id), '');
    b.setAttribute('aria-pressed', c.way === id ? 'true' : 'false');
    b.disabled = off;
    return b;
  };
  box.append(el('div', { class: 'ways', role: 'group', 'aria-label': 'How this zone is filled' },
    c.own ? way('swg', 'What you hung here', 'This zone is yours: the bodies you added to it and nothing else') : way('swg', 'As SWG has it', 'SWG\'s own bodies where SWG hangs them, and what you added'),
    way('system', 'With the system\'s bodies', c.system ? `${c.own ? 'Yours' : 'SWG\'s bodies'} stay; the rest of the ${name} hangs round them, as you built it` : `No star system is made for ${c.zone} yet: make one on the System tab`, !c.system),
    way('orbit', 'True orbit', c.system ? `Out in the ${name} itself: you hang over the world's play area as if you had just flown up from it, and its sun and moons go by as they really do` : `No star system is made for ${c.zone} yet: make one on the System tab`, !c.system)));
  if (c.system && !c.adds && c.way !== 'orbit') box.append(el('p', { class: 'note', text: `Every body of the ${name} hangs here already, so "With the system's bodies" adds none.` }));
  if (c.way === 'orbit') box.append(el('p', { class: 'note', text: `You hang over the play area of ${c.overName} and turn with it: the hour under the sky is that ground's hour. Everything in the sky is the ${name}'s, where it really is.${c.away.length ? ` Put away, for no star system of ours knows ${c.away.length > 1 ? 'them' : 'it'}: SWG's ${c.away.join(', ')}. A tick in the list at the left brings ${c.away.length > 1 ? 'each' : 'it'} back.` : ''}` }));
  if (c.way !== 'swg') {
    if (c.adds && c.way === 'system') box.append(el('p', { class: 'note', text: `${c.own ? 'Your bodies' : 'SWG\'s bodies'} and the sun stay where they are. The rest of the ${name} hangs round them, each at its true angle from the sun, and stands still.` }));
    if (c.under.length > 1) {
      const sel = el('select', { 'aria-label': 'The world the zone is seen from' });
      for (const [world, words] of c.under) sel.append(el('option', { value: world, text: words }));
      sel.value = c.over;
      sel.addEventListener('change', () => c.setOver(sel.value));
      box.append(el('div', { class: 'ctl', title: 'The ground world this zone hangs over: the system stands as it does from there' }, el('span', { text: 'Seen from' }), sel, el('span'), el('span')));
    }
    if (c.way === 'system') box.append(el('div', { class: 'row' }, el('span', { class: 'foot', text: `Placed for ${c.moment}. ` }), btn('As they stand now', 'Places the system\'s bodies for this moment; the game places them for the moment you arrive', c.now)));
    else box.append(c.where);
    if (!c.applied) box.append(el('p', { class: 'note warn' }, `The ${name} is not applied, so the game leaves its bodies out. `, btn('Apply it', `The ground skies of the ${name} follow it then too`, c.apply, 'small primary')));
  }
  if (c.swgOwn) box.append(c.swgOwn);
  if (c.sun.swg) {
    const off = !c.sun.moved && !c.sun.sent, orbit = c.way === 'orbit';
    const cb = el('input', { type: 'checkbox', disabled: off });
    cb.checked = c.sun.sent;
    cb.addEventListener('change', () => c.sendSun(cb.checked));
    const title = orbit
      ? off ? 'Pick The sun in the list at the left and change its colour or its brightness first' : 'Off, the game keeps this zone\'s sunlight as SWG has it, and what you changed of it stays on this page. On, Save to game sends it, for this zone alone'
      : off ? 'Pick The sun in the list at the left and move it first' : 'Off, the game keeps this zone\'s sun where SWG has it, and where you moved it stays on this page. On, Save to game sends it, for this zone alone';
    box.append(el('div', { class: 'ctl check words' }, el('label', { title }, cb, orbit ? ' Use this sun\'s colour and brightness in the game' : ' Use this sun in the game', off ? el('span', { class: 'foot', text: orbit ? '(SWG\'s)' : '(it is SWG\'s: not moved)' }) : null)));
    if (c.way === 'system' && c.sun.moved && !c.sun.sent) box.append(el('p', { class: 'note', text: 'You moved the sun and the game does not have it, so there the system\'s bodies hang round SWG\'s sun, elsewhere than here.' }));
  }
  const row = el('div', { class: 'row' });
  if (c.ground) row.append(btn(`${c.ground} from the ground`, 'The sky of the world under this zone', c.toGround));
  if (c.system) row.append(btn('Fly over the system', 'The whole system from outside, its orbits as lines', c.toSystem));
  if (c.way !== 'swg' && c.untied) row.append(btn('Tie all to the system', `${c.untied} number${c.untied > 1 ? 's are' : ' is'} this zone's own: each follows the system again. Which bodies hang here stays as you chose`, c.tieAll));
  box.append(row, c.every, c.spaceOf);
  return box;
}

/** The three buttons that fill every zone one way: `n` how many zones there are, `having` how many of them have a star system. */
export function everyWay({ el, btn, n, having, set }) {
  const some = having < n ? ` The ${n - having} with no star system of ours stay as they are.` : '';
  return [
    el('p', { class: 'note', text: `All ${n} space zones at once, in one step that Undo takes back. Each keeps the numbers you gave it for every way.` }),
    el('div', { class: 'ways' },
      btn('Set every zone to "As SWG has it"', 'SWG\'s own bodies where SWG hangs them, and what you added', () => set('swg'), ''),
      btn('Set every zone to "With the system\'s bodies"', `SWG's bodies stay, with the rest of each star system round them.${some}`, () => set('system'), ''),
      btn('Set every zone to "True orbit"', `Each zone out in its own star system, over its world's play area.${some}`, () => set('orbit'), '')),
  ];
}

/**
 * The switch for SWG's own placements in one sky (`name`, or the sky the page is on): whether it is `on`, the `names` of what it
 * takes there, and `why` it takes nothing, where it does not: it cannot be thrown then.
 */
export function swgTick({ el, name = '', on, names, why, set }) {
  const cb = el('input', { type: 'checkbox', disabled: !!why });
  cb.checked = on && !why;
  cb.addEventListener('change', () => set(cb.checked));
  return el('div', { class: 'ctl check words' }, el('label', { title: why ? `Not here: ${why}` : 'Out of this sky, and nothing else of it: the planet and the sun stay, and so do your own bodies. A step you can undo' },
    cb, name ? ` ${name}` : ' Put SWG\'s own placements away', el('span', { class: 'foot', text: `(${why || names.join(', ')})` })));
}

const log10 = (v) => Math.log(v) / Math.LN10;
const degrees = (v) => `${v >= 10 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(2) : v.toPrecision(2)}°`;
const signed = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`;
const times = (v) => `×${v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2)}`;
/**
 * The numbers of a system's body in a zone, in the page's order: the slider's range is all the number may be, and every step of a
 * size's or a distance's is so many `times`. A size stands at the system's while it is `tied`, and grows and shrinks with it.
 */
export const OWN_ROWS = [
  { field: 'across', label: 'Moved across', step: 0.1, words: (b) => signed(b.own.across || 0), title: 'How far to the right of where the system has it. It still moves with the system' },
  { field: 'up', label: 'Moved up', step: 0.1, words: (b) => signed(b.own.up || 0), title: 'How far over where the system has it' },
  { field: 'size', label: 'Size', times: true, tied: (b) => b.tied.size, words: (b) => degrees(b.row.size), title: 'How large it is across. Tied, as large as the system has it from here; set by you, it stays that size' },
  { field: 'distance', label: 'Distance', times: true, words: (b) => times(b.own.distance ?? 1), title: 'So many times as far as the system has it: behind what is nearer, and smaller while its size is tied. The zone\'s own bodies are always in front' },
  { field: 'tilt', label: 'Tilt', step: 0.5, words: (b) => signed(b.own.tilt || 0), title: 'Leans it over, on top of how its axis leans in the system' },
  { field: 'turn', label: 'Turn', step: 1, words: (b) => signed(b.own.turn || 0), title: 'Which side of it shows' },
  { field: 'spin', label: 'Spin', step: 0.1, words: (b) => (b.own.spin === undefined ? 'its day' : `${b.own.spin.toFixed(1)}°/s`), title: 'How fast it turns, in degrees a second. Tied, by its own day in the system' },
  { field: 'brightness', label: 'Brightness', step: 0.01, words: (b) => (b.own.brightness ?? 1).toFixed(2), title: 'This body\'s own light here' },
];
/** A belt's one number, by how many times: from inside its own dust a belt wants a hundred times and more to show at all. */
export const BELT_ROW = { field: 'brightness', label: 'Brightness', times: true, range: BELT_OWN, words: (b) => times(b.own.brightness ?? 1), title: 'So many times as bright as the system has it, in this zone alone' };
export const LIGHT_WORDS = { star: 'its own star', 'zone-sun': 'the zone\'s sun', fixed: 'a fixed angle you set', painted: 'painted in (the look\'s own)' };
/** Where a light held against a body starts, as every place's does (`places.js`): from its upper left and a little toward the eye. */
const LIGHT_START = { azimuth: 150, elevation: 25 };

/**
 * The rows of a body of the zone's star system. `c`: the page's `el`, `btn` and `resetButton`; `body()` the body as it hangs now
 * (`zoneBodies`' entry); `saved` its own numbers as last saved; `set(field, value)` (null ties it) and `again()`, which draws the
 * page once more; the `system`'s name; the look it has there (`tiedLook`) and `lookName(id)`; `lookSelect(value, onPick)` and
 * `lookButtons()`; `wayOf(dir)`, a way in the zone as yaw and pitch; `inSystem()` opens it in the system; whether the page is
 * `gameDrawn` now, and `showAsGame()`. The world itself, in true orbit (`j` -1), hangs where the zone's own height, place and lean
 * put it, so it has none of the rows that would move it apart from them.
 */
export function systemBodyRows(c) {
  const { el, btn } = c;
  const b = c.body();
  const name = theSystem(c.system);
  const out = [], says = [];
  const say = () => { const now = c.body(); for (const fn of says) fn(now); };
  /** The link of a number: whole while it follows the system, broken where it is this zone's own (press it to tie it again). */
  const link = (field) => {
    const n = el('button', { type: 'button' });
    n.addEventListener('click', () => { c.set(field, null); c.again(); });
    says.push((now) => {
      const own = now.own[field] !== undefined;
      n.className = own ? 'tie off' : 'tie';
      n.disabled = !own;
      n.title = own ? `This zone's own. Press to tie it to the ${name} again` : `Tied: it follows the ${name}`;
      n.setAttribute('aria-label', own ? 'Tie it to the system' : 'Tied to the system');
    });
    return n;
  };
  const back = (field) => {
    const was = c.saved[field] ?? null;
    const n = c.resetButton({ value: was === null ? 'tied to the system' : was, from: 'as saved' }, null, () => { c.set(field, was); c.again(); });
    says.push((now) => { n.disabled = JSON.stringify(now.own[field] ?? null) === JSON.stringify(was); });
    return n;
  };
  /** The same for one number of a held place or of a light held against it: as last saved, else where it starts. */
  const backOne = (field, k, start, from) => {
    const was = c.saved[field]?.[k] ?? start;
    const n = c.resetButton({ value: was, from: c.saved[field]?.[k] === undefined ? from : 'as saved' }, null, () => { c.set(field, { ...c.body().own[field], [k]: was }); c.again(); });
    says.push((now) => { n.disabled = Math.abs((now.own[field]?.[k] ?? was) - was) < 1e-3; });
    return n;
  };
  const row = (r) => {
    const [lo, hi] = r.range || OWN_RANGE[r.field];
    const input = el('input', r.times ? { type: 'range', min: log10(lo), max: log10(hi), step: 0.005 } : { type: 'range', min: lo, max: hi, step: r.step });
    const start = OWN_START[r.field];
    const stand = (v) => { input.value = r.times ? log10(Math.max(lo, v)) : v; };
    stand(b.own[r.field] ?? r.tied?.(b) ?? start ?? 0);
    const o = el('output');
    says.push((now) => { o.textContent = r.words(now); if (r.tied && now.own[r.field] === undefined) stand(r.tied(now)); });
    // (a slider by times stops on the system's own as it passes it, and says four figures of a number)
    input.addEventListener('input', () => { const v = r.times ? +(10 ** +input.value).toPrecision(4) : +input.value; c.set(r.field, r.times && start !== undefined && Math.abs(v - start) < 0.006 ? start : v); say(); });
    return el('div', { class: 'ctl pctl', title: r.title }, el('span', { text: r.label }), input, o, link(r.field), back(r.field));
  };
  const tick = (words, on, title, onSet) => {
    const cb = el('input', { type: 'checkbox' });
    cb.checked = on;
    cb.addEventListener('change', () => { onSet(cb.checked); c.again(); });
    return el('div', { class: 'ctl check' }, el('label', { title }, cb, ` ${words}`));
  };

  // (a belt is a band of the night the game draws, which the plain view has none of)
  if (b.belt && !c.gameDrawn) out.push(el('div', { class: 'row' }, el('span', { text: 'Only the game\'s drawing shows it. ' }), btn('Show it as the game draws it', 'Draws the sky as the game does, and turns to it', c.showAsGame)));
  const world = b.j < 0;
  if (!world) out.push(tick('Hangs in this zone', b.shown, `Off, it is out of this zone alone; the ${name} and its ground skies keep it`, (on) => c.set('shown', on === b.ground ? null : on)));
  out.push(el('div', { class: 'row' }, btn('Change it in the system', `Opens it in the ${name}: what is changed there every sky follows, and this zone in all that is tied`, c.inSystem)));

  out.push(el('h3', { text: 'Its look' }));
  const sel = c.lookSelect(b.own.look || '', (v) => { c.set('look', v || null); c.again(); });
  sel.options[0].textContent = `As in the system${c.tiedLook ? ` (${c.lookName(c.tiedLook)})` : ''}`;
  out.push(el('div', { class: 'ctl pctl tied-look' }, sel, link('look'), back('look')));
  out.push(c.lookButtons());

  out.push(el('h3', { text: 'In this zone' }));
  if (!b.belt) {
    out.push(el('p', { class: 'note', text: `Each number follows the ${name} until you move it here; the link beside it ties it again.${world ? ' How large it stands and where is under "Where you hang", above.' : ''}` }));
    const held = !world && b.own.hold;
    if (held) {
      for (const [k, label, lo, hi, title] of [['yaw', 'Direction: yaw', -180, 180, 'Round the zone: 0 ahead, 90 to the right'], ['pitch', 'Direction: pitch', -89, 89, 'Up or down from the zone\'s level']]) {
        const input = el('input', { type: 'range', min: lo, max: hi, step: 0.1 });
        input.value = held[k];
        const o = el('output');
        says.push((now) => { o.textContent = signed(now.own.hold[k]); });
        input.addEventListener('input', () => { c.set('hold', { ...c.body().own.hold, [k]: +input.value }); say(); });
        out.push(el('div', { class: 'ctl pctl', title }, el('span', { text: label }), input, o, k === 'yaw' ? link('hold') : el('span'), backOne('hold', k, Math.round(b.tied[k] * 10) / 10, 'where the system has it')));
      }
    } else if (!world) out.push(row(OWN_ROWS[0]), row(OWN_ROWS[1]));
    if (!world) out.push(tick('Hold it still here', !!held, 'It stays exactly here, wherever the system has it', (on) => {
      const now = c.body();
      if (on) c.set('hold', c.wayOf(now.row.dir));
      else {
        // (let go of, it stays where it is and moves with the system from there)
        const at = now.own.hold;
        c.set('hold', null);
        c.set('across', Math.round((((at.yaw - now.tied.yaw + 540) % 360 + 360) % 360 - 180) * 10) / 10);
        c.set('up', Math.round((at.pitch - now.tied.pitch) * 10) / 10);
      }
    }));
    for (const r of OWN_ROWS.slice(2)) if (!world || ['tilt', 'turn', 'brightness'].includes(r.field)) out.push(row(r));
    const light = b.own.light || {};
    const lsel = el('select', { 'aria-label': 'Light' });
    for (const [k, words] of Object.entries(LIGHT_WORDS)) lsel.append(el('option', { value: k, text: words }));
    lsel.value = light.source || 'star';
    lsel.addEventListener('change', () => { c.set('light', lsel.value === 'star' ? null : { ...LIGHT_START, ...light, source: lsel.value }); c.again(); });
    out.push(el('div', { class: 'ctl pctl', title: 'Where the light on it comes from. Tied, its own star, from where it really stands' }, el('span', { text: 'Light' }), lsel, el('span'), link('light'), back('light')));
    if (light.source === 'fixed') {
      for (const [k, label, lo, hi, title] of [['azimuth', 'Light: round it', -180, 180, 'Where round the body the light comes from: 0 from the right, 90 from above, 180 from the left'], ['elevation', 'Light: toward you', -89, 89, 'How far toward you: 90 lights its whole face, 0 half of it, -90 only its far side']]) {
        const input = el('input', { type: 'range', min: lo, max: hi, step: 1 });
        input.value = light[k] ?? 0;
        const o = el('output');
        says.push((now) => { o.textContent = `${Math.round(now.own.light?.[k] ?? 0)}°`; });
        input.addEventListener('input', () => { c.set('light', { ...c.body().own.light, [k]: +input.value }); say(); });
        out.push(el('div', { class: 'ctl pctl', title }, el('span', { text: label }), input, o, el('span'), backOne('light', k, LIGHT_START[k], 'its start')));
      }
    }
  } else out.push(row(BELT_ROW), el('p', { class: 'note', text: `Its band lies as it does in the ${name}; its width and its plane are changed there. From inside its dust it is faint: turn it up here, and the ground's sky stays as it is.` }));
  say();
  return out;
}

const km = (v) => `${(v >= 1000 ? Math.round(v / 10) * 10 : Math.round(v)).toLocaleString('en-US')} km`;
const wide = (v) => `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}°`;
const toward = (v, plus, minus) => (Math.abs(v) < 0.05 ? '0°' : `${Math.abs(v).toFixed(1)}° ${v > 0 ? plus : minus}`);
/** A latitude and a longitude in words. */
const spot = (at) => `${Math.abs(at.lat).toFixed(0)}° ${at.lat < 0 ? 'south' : 'north'}, ${Math.abs(at.lon).toFixed(0)}° ${at.lon < 0 ? 'west' : 'east'}`;
/** How a share of a day reads: whole hundredths, and tenths of one where it is small. */
const share = (v) => `${(100 * v).toFixed(v < 0.02 ? 1 : 0)}%`;
const hours = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const least = 0.0005;

/**
 * What the dark of a zone comes to (`dark`, a `zoneOrbit.ts`' `DarkShare` with its night worked out), in two parts, for they are two
 * things: the night behind the `world`, once in each of its days of `day` hours, or, where there is none over the latitude `lat`, what
 * would bring one (nearer the equator, or nearer the world where the zone hangs over it); and the long spells in which its moons, or
 * the giant it goes round, hide the sun.
 */
export function darkWords(dark, world, day, lat) {
  const night = dark.night < least
    ? `No night up here: ${world}'s shadow passes you by all year. A place nearer ${Math.abs(lat) > 12 ? 'the equator' : world} brings one.`
    : `Dark ${share(dark.night)} of the day behind ${world}: ${hours(dark.night * day)} of its ${+day.toFixed(1)} hours.`;
  if (!dark.done) return `${night} What else hides the sun is still being counted…`;
  // (the names without their notes, but for a giant of the world's own name)
  const plain = (n) => { const s = n.replace(/\s*\([^)]*\)/g, ''); return s.toLowerCase() === world.toLowerCase() ? n : s; };
  const [first, ...rest] = dark.who.map(plain);
  if (!first) return night;
  const who = rest.length > 1 ? `${first} and others hide` : rest.length ? `${first} and ${rest[0]} hide` : `${first} hides`;
  const often = dark.moons < least ? 'less than a thousandth' : share(dark.moons);
  return `${night} ${who} the sun as well: ${often} of the year, up to ${dark.longest < 2 ? hours(dark.longest) : `${Math.round(dark.longest)} hours`} at a time.`;
}

/**
 * Where a zone in true orbit hangs: its height, its place over the world, how the world stands in the view, and the dark. `c`: the
 * page's `el`, `btn` and `resetButton`; the `world`'s name; `now()` what the record says and what comes of it ({ o the numbers he
 * moved, height, wide, km, at { lat, lon }, stands { yaw, pitch } }); `saved` the record's numbers as last saved; `lowest`, `truly`
 * (the true height as the slider can stand) and `day` (hours); `lat` the play area's latitude; `swg` how SWG hangs the world there
 * ({ wide, yaw, pitch }, null where it does not), or the owner in a zone that is `his`; `heightOf(degrees)`, `turnTo(yaw, pitch)` the
 * lean and the facing that put the world there; `set(numbers)`, null for each number's start; `again()`, which draws the page once
 * more; and `toWorld()`, which turns the view to the world.
 */
export function orbitRows(c) {
  const { el, btn } = c, hung = c.his ? 'you hung it' : 'SWG has it';
  const says = [];
  const say = () => { const now = c.now(); for (const fn of says) fn(now); };
  const row = (r) => {
    const start = r.start ?? ORBIT_START[r.field];
    const input = el('input', { type: 'range', min: r.min, max: r.max, step: r.step, 'aria-label': r.label });
    const stand = (v) => { input.value = r.log ? log10(v) : v; };
    const o = el('output');
    const first = btn('Start', `Back to its start: ${r.words(start)}`, () => { c.set({ [r.field]: null }); c.again(); }, 'small swg');
    const was = c.saved[r.field] ?? null;
    const back = c.resetButton({ value: r.words(was ?? start), from: 'as saved' }, null, () => { c.set({ [r.field]: was }); c.again(); });
    stand(r.field === 'height' ? c.now().height : c.now().o[r.field] ?? start);
    says.push((now) => {
      const v = r.field === 'height' ? now.height : now.o[r.field] ?? start;
      o.textContent = r.words(v);
      const moved = now.o[r.field] !== undefined;
      first.disabled = !moved;
      first.classList.toggle('changed', moved);
      back.disabled = (now.o[r.field] ?? null) === was;
    });
    input.addEventListener('input', () => { const v = +input.value; c.set({ [r.field]: r.log ? +(10 ** v).toPrecision(4) : v }); say(); });
    return el('div', { class: 'ctl pctl', title: r.title }, el('span', { text: r.label }), input, o, first, back);
  };
  const line = (cls, words) => { const n = el('p', { class: cls }); says.push((now) => { const t = words(now); if (n.textContent !== t) n.textContent = t; }); return n; };
  const out = [];

  out.push(row({ field: 'height', label: 'Height', log: true, min: log10(c.lowest), max: log10(ORBIT_RANGE.height[1]), step: 0.002, start: c.truly, words: (v) => `${v.toFixed(v < 1 ? 2 : 1)} radii`,
    title: `How far over the ground, in ${c.world}'s own radii. The low end is as near as its picture can be drawn whole` }));
  out.push(line('foot', (now) => `${km(now.km)} up. ${c.world} is ${wide(now.wide)} wide.${now.height < 0.95 ? ' This near, its picture grows soft in the game: it is sharp from about 1 radius up, and here on the page at every height.' : ''}`));
  const heights = el('div', { class: 'row' }, btn('True height', `Where going round takes just ${c.world}'s own day of ${+c.day.toFixed(1)} hours: ${c.truly.toFixed(1)} radii`, () => { c.set({ height: null }); c.again(); }));
  if (c.swg) heights.append(btn(c.his ? 'As wide as you hung it' : 'As wide as SWG\'s', `${c.world} as wide as ${hung}, ${wide(c.swg.wide)}`, () => { c.set({ height: +c.heightOf(c.swg.wide).toPrecision(5) }); c.again(); }));
  out.push(heights);

  out.push(row({ field: 'east', label: 'East, west', min: ORBIT_RANGE.east[0], max: ORBIT_RANGE.east[1], step: 0.5, words: (v) => toward(v, 'east', 'west'), title: `Along ${c.world}, from over its play area. The bodies and the sun then stand as they do from there, at the same moment` }));
  out.push(row({ field: 'north', label: 'North, south', min: -90 - c.lat, max: 90 - c.lat, step: 0.5, words: (v) => toward(v, 'north', 'south'), title: 'Up to the poles. Nearer the equator the planet\'s shadow falls on you more often' }));
  out.push(line('foot', (now) => `Over ${spot(now.at)}${now.o.east === undefined && now.o.north === undefined ? ', where the play area is' : ''}. The hour stays the play area's.`));
  out.push(el('p', { class: 'dark', id: 'orbitDark', title: `Less than half of the sun's light, by the game's own shadows. ${c.world}'s: sixty days over the next five years taken together, for in some seasons it passes you by. The rest: the year ahead, from now` }));

  out.push(row({ field: 'lean', label: 'Lean', min: ORBIT_RANGE.lean[0], max: ORBIT_RANGE.lean[1], step: 0.5, words: signed, title: `Tips the whole sky, the sun and the stars with it: at 0 ${c.world} is straight below you, at 90 straight ahead` }));
  out.push(row({ field: 'facing', label: 'Facing', min: ORBIT_RANGE.facing[0], max: ORBIT_RANGE.facing[1], step: 0.5, words: signed, title: 'Turns the whole sky round you, the sun and the stars with it' }));
  out.push(line('foot', (now) => {
    const { yaw, pitch } = now.stands;
    if (Math.abs(pitch) > 89) return `${c.world} hangs straight ${pitch < 0 ? 'below' : 'above'} you.`;
    return `${c.world} hangs ${Math.abs(pitch) < 0.5 ? 'level with you' : `${Math.abs(pitch).toFixed(0)}° ${pitch < 0 ? 'under' : 'over'} the level`}, toward ${yaw.toFixed(0)}°.`;
  }));
  if (c.swg) out.push(el('div', { class: 'row' }, btn(`Put the planet where ${hung}`, `The lean and the facing that hang ${c.world} just where ${hung}; the sun and the moons turn with it`, () => { c.set(c.turnTo(c.swg.yaw, c.swg.pitch)); c.again(); c.toWorld(); })));

  out.push(row({ field: 'bright', start: c.bright, label: 'How bright', min: ORBIT_RANGE.bright[0], max: ORBIT_RANGE.bright[1], step: 0.01, words: (v) => `×${v.toFixed(2)}`, title: 'How much of the sun\'s light the planets and the moons are drawn by, all of them at once. Over the day side you see them lit from in front, and at 1 a bright one is near white in the game. The ships and the stations keep their light' }));
  out.push(row({ field: 'dark', label: 'How dark', min: ORBIT_RANGE.dark[0], max: ORBIT_RANGE.dark[1], step: 0.01, words: (v) => v.toFixed(2), title: 'How much of the light the shadow takes from the ships and the stations. At 1 nothing is left but the planet\'s own glow and the lamps' }));
  out.push(el('p', { class: 'foot', text: 'Both are judged in the game, on a ship: its picture is brighter than this page\'s, and this page has no ship to go dark.' }));
  const cb = el('input', { type: 'checkbox' });
  cb.checked = c.now().o.moons !== false;
  cb.addEventListener('change', () => { c.set({ moons: cb.checked ? null : false }); c.again(); });
  out.push(el('div', { class: 'ctl check' }, el('label', { title: `On, a moon that passes before the sun darkens you too, as it does on the ground, and so does a giant ${c.world} goes round. Off, ${c.world} alone does` }, cb, ' Moons can hide the sun')));
  say();
  return out;
}

/** The `+ Add a body` box of a zone: what there is to add (`groups`, `zoneChoices.js`' `addable`), and the button that hangs it where the camera looks. */
export function addMenu(c) {
  const { el, btn } = c;
  const sel = el('select', { 'aria-label': 'What to add' });
  for (const g of c.groups) {
    const og = el('optgroup', { label: g.title });
    for (const b of g.bodies) og.append(el('option', { value: b.value, disabled: b.here, text: b.here ? `${b.name} (in this sky)` : b.name }));
    sel.append(og);
  }
  const first = [...sel.options].find((o) => !o.disabled);
  if (first) sel.value = first.value;
  return [
    el('p', { class: 'foot', text: 'A body of a star system, or any look:' }), sel,
    el('div', { class: 'row' }, btn('Add it where I look', 'Hung in the middle of the view, in this zone alone; its page moves it', () => { if (sel.value) c.add(sel.value); }, 'small primary')),
  ];
}
