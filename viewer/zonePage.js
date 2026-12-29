// A space zone's own part of the page (This body, while a zone is on show): the box over every page of the zone, which says how the
// zone is filled, and the page of a body of the zone's star system. Such a body follows the system in every number until one is
// moved here; a link beside each says which it is, and pressing a broken one ties it again. Nothing here moves the system or a
// ground's sky: "Change it in the system" is the way there.
//
// Everything of the page's is handed in (`c`), so this file knows no state of its own.

import { BELT_OWN, OWN_RANGE, OWN_START } from '../src/sky/system/zoneWays.js';

const theSystem = (name) => (/system$/i.test(name) ? name : `${name} system`);

/**
 * The box at the top of a zone's pages. `c`: the page's `el` and `btn`; the `zone`'s name, whether it is the owner's `own` (none of
 * SWG's), its star `system` (its name) or '' where none is made; the `way` it is filled now, and whether that system `adds` a body
 * to those that hang here; the worlds it may hang `under` ([world, name]) and the one it is `over`; the `moment` the system stands
 * at, in words; whether that system is `applied`; how many numbers are `untied`; `sun` ({ swg, moved, sent }: a zone of SWG's, its
 * sun moved on the page, and sent to the game); and what each control does.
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
    way('orbit', 'True orbit (comes next)', 'The zone as it would be out in the system itself. Not made yet', true)));
  if (c.system && !c.adds) box.append(el('p', { class: 'note', text: `Every body of the ${name} hangs here already, so "With the system's bodies" adds none.` }));
  if (c.way === 'system') {
    if (c.adds) box.append(el('p', { class: 'note', text: `${c.own ? 'Your bodies' : 'SWG\'s bodies'} and the sun stay where they are. The rest of the ${name} hangs round them, each at its true angle from the sun, and stands still.` }));
    if (c.under.length > 1) {
      const sel = el('select', { 'aria-label': 'The world the zone is seen from' });
      for (const [world, words] of c.under) sel.append(el('option', { value: world, text: words }));
      sel.value = c.over;
      sel.addEventListener('change', () => c.setOver(sel.value));
      box.append(el('div', { class: 'ctl', title: 'The ground world this zone hangs over: the system stands as it does from there' }, el('span', { text: 'Seen from' }), sel, el('span'), el('span')));
    }
    box.append(el('div', { class: 'row' }, el('span', { class: 'foot', text: `Placed for ${c.moment}. ` }), btn('As they stand now', 'Places the system\'s bodies for this moment; the game places them for the moment you arrive', c.now)));
    if (!c.applied) box.append(el('p', { class: 'note warn' }, `The ${name} is not applied, so the game leaves its bodies out. `, btn('Apply it', `The ground skies of the ${name} follow it then too`, c.apply, 'small primary')));
  }
  if (c.sun.swg) {
    const off = !c.sun.moved && !c.sun.sent;
    const cb = el('input', { type: 'checkbox', disabled: off });
    cb.checked = c.sun.sent;
    cb.addEventListener('change', () => c.sendSun(cb.checked));
    box.append(el('div', { class: 'ctl check' }, el('label', { title: off ? 'Pick The sun in the list at the left and move it first' : 'Off, the game keeps this zone\'s sun where SWG has it, and where you moved it stays on this page. On, Save to game sends it, for this zone alone' }, cb, ' Use this sun in the game', off ? el('span', { class: 'foot', text: '(it is SWG\'s: not moved)' }) : null)));
    if (c.way === 'system' && c.sun.moved && !c.sun.sent) box.append(el('p', { class: 'note', text: 'You moved the sun and the game does not have it, so there the system\'s bodies hang round SWG\'s sun, elsewhere than here.' }));
  }
  const row = el('div', { class: 'row' });
  if (c.ground) row.append(btn(`${c.ground} from the ground`, 'The sky of the world under this zone', c.toGround));
  if (c.system) row.append(btn('Fly over the system', 'The whole system from outside, its orbits as lines', c.toSystem));
  if (c.way === 'system' && c.untied) row.append(btn('Tie all to the system', `${c.untied} number${c.untied > 1 ? 's are' : ' is'} this zone's own: each follows the system again. Which bodies hang here stays as you chose`, c.tieAll));
  box.append(row, c.spaceOf);
  return box;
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
 * `gameDrawn` now, and `showAsGame()`.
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
  out.push(tick('Hangs in this zone', b.shown, `Off, it is out of this zone alone; the ${name} and its ground skies keep it`, (on) => c.set('shown', on === b.ground ? null : on)));
  out.push(el('div', { class: 'row' }, btn('Change it in the system', `Opens it in the ${name}: what is changed there every sky follows, and this zone in all that is tied`, c.inSystem)));

  out.push(el('h3', { text: 'Its look' }));
  const sel = c.lookSelect(b.own.look || '', (v) => { c.set('look', v || null); c.again(); });
  sel.options[0].textContent = `As in the system${c.tiedLook ? ` (${c.lookName(c.tiedLook)})` : ''}`;
  out.push(el('div', { class: 'ctl pctl tied-look' }, sel, link('look'), back('look')));
  out.push(c.lookButtons());

  out.push(el('h3', { text: 'In this zone' }));
  if (!b.belt) {
    out.push(el('p', { class: 'note', text: `Each number follows the ${name} until you move it here; the link beside it ties it again.` }));
    const held = b.own.hold;
    if (held) {
      for (const [k, label, lo, hi, title] of [['yaw', 'Direction: yaw', -180, 180, 'Round the zone: 0 ahead, 90 to the right'], ['pitch', 'Direction: pitch', -89, 89, 'Up or down from the zone\'s level']]) {
        const input = el('input', { type: 'range', min: lo, max: hi, step: 0.1 });
        input.value = held[k];
        const o = el('output');
        says.push((now) => { o.textContent = signed(now.own.hold[k]); });
        input.addEventListener('input', () => { c.set('hold', { ...c.body().own.hold, [k]: +input.value }); say(); });
        out.push(el('div', { class: 'ctl pctl', title }, el('span', { text: label }), input, o, k === 'yaw' ? link('hold') : el('span'), backOne('hold', k, Math.round(b.tied[k] * 10) / 10, 'where the system has it')));
      }
    } else out.push(row(OWN_ROWS[0]), row(OWN_ROWS[1]));
    out.push(tick('Hold it still here', !!held, 'It stays exactly here, wherever the system has it when you arrive', (on) => {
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
    for (const r of OWN_ROWS.slice(2)) out.push(row(r));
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
