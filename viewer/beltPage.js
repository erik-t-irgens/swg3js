// A belt's own page (the page of the body picked in a ground sky, and the System tab's editor): the numbers the night sky's band is
// drawn by (`src/sky/night/beltBand.ts`) and no other of the belt's or its look's, in one place. Two are the belt's own, Brightness
// and Width; Thickness, Dust, Rocks and the two colours belong to the look it wears, and move every body that wears it; the orbit's
// three place it. What the band never reads (its period, its start, a size, a day, the look's rock sizes, gaps and edges) is left out.
//
// Everything of the page's is handed in (`c`), so this file knows no state of its own and the words are tested under node.

import { DIALS } from '../src/sky/system/system.js';
import { BELT_MOST, BELT_PLAIN, BELT_TUNE } from '../src/sky/system/beltSky.ts';
import { BELT_DIALS } from '../src/sky/look/partdials.js';
import { beltStand } from '../src/sky/look/skyList.ts';

/** Linear light as the page's colour box has it. */
const hex = (linear) => '#' + linear.map((c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
/** The look's dials the band reads, in the page's words: each with the Look tab's own range, and the number the band takes where the look gives none. */
export const LOOK_ROWS = [
  ['thickness', 'Thickness', 'How far the dust reaches above and below the belt\'s plane: a small one gives the band an edge'],
  ['dust', 'Dust', 'How much dust it holds: more is brighter, and more of the colour is the dust\'s'],
  ['count', 'Rocks', 'How many rocks it holds: more is brighter, and more of the colour is the rocks\''],
  ['dustColour', 'Dust colour', 'The dust\'s colour. Its brightness is not read: Brightness sets that'],
  ['colour', 'Rock colour', 'The rocks\' colour, mixed into the dust\'s by how many there are. Its brightness is not read'],
].map(([k, label, title]) => ({ ...BELT_DIALS.find((d) => d.k === k), label, title, unset: Array.isArray(BELT_PLAIN[k]) ? hex(BELT_PLAIN[k]) : BELT_PLAIN[k] }));

const fixed = (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(2));

/**
 * How the belt stands to the world on show, in words, by the two orbits (`beltStand`). Null where the world does not go round what
 * the belt goes round.
 */
export function beltStandWords(sys, b, M, name, thickness = BELT_PLAIN.thickness) {
  const by = new Map(sys.bodies.map((x) => [x.id, x]));
  let at = M.sys.bodies[M.worldI];
  for (let n = 0; at && at.parent !== b.parent && n < sys.bodies.length; n++) at = by.get(at.parent);
  if (!at || at.parent !== b.parent || !(at.radius > 0)) return null;
  const from = `${name}'s own orbit is ${fixed(at.radius)}, so at ${fixed(b.radius)}`;
  const stand = beltStand(at.radius, b.radius, b.width);
  if (stand === 'inside') {
    const veil = BELT_TUNE.thick * thickness * b.radius > Math.abs(at.radius - b.radius) ? ' Its dust lies all round you: a smaller Thickness gives it an edge.' : '';
    return `${from} you stand inside the belt. Farther out it becomes a clear band.${veil}`;
  }
  if (stand === 'within') return `${from} the belt goes all round you: a band across the whole night.`;
  return `${from} the belt lies on ${by.get(b.parent)?.name ?? 'its sun'}'s side of you: an arc near it, at dusk and at dawn.`;
}

/**
 * The page's rows for a belt, in order, as nodes for the page to hang. `c` is what the page hands in: its own helpers (`el`,
 * `sysDial`, `btn`, `sysResetValue`, `systemName`, `worldName`); the system `id`, `sys`, the belt `b`, the model `M` and the `world`
 * on show; `edit(fn, structure)` on the belt; `looks`, `lookDial(lookId, dial)` a row of the Look tab's own, `lookPick()` the choice
 * of a look and its arrow, `wearers(lookId)`, `ownCopy()`, `editLook(lookId)`; `drawnTick(words)`; `gameDrawn`, `showAsGame()`;
 * `applied`.
 */
export function beltPage(c) {
  const { el, id, sys, b } = c;
  const out = [];
  const note = (text) => out.push(el('p', { class: 'note', text }));
  const find = (s) => s.bodies.find((x) => x.id === b.id);
  const reset = (k) => c.sysResetValue(id, find, k);
  const set = (k, v) => c.edit((t) => { t[k] = v; }, false);

  // ---- what draws it
  if (!c.gameDrawn) out.push(el('div', { class: 'row' }, el('span', { text: 'Only the game\'s drawing shows it. ' }), c.btn('Show it as the game draws it', 'Draws the sky as the game does, at the hour the belt is seen best, and turns to it', c.showAsGame)));
  else if (!c.applied) note(`The game draws it once the ${c.systemName(sys)} is applied.`);
  const drawn = sys.bodies.filter((x) => x.kind === 'belt' && x.drawn !== false);
  if (b.drawn !== false && drawn.indexOf(find(sys)) >= BELT_MOST) note(`One night draws ${BELT_MOST} belts at most, and ${drawn.slice(0, BELT_MOST).map((x) => x.name).join(' and ')} come first.`);

  // ---- the band
  const dials = (b.look && c.looks[b.look]?.generated?.belt?.dials) || null;
  const lookDial = (k) => { if (dials) out.push(c.lookDial(b.look, LOOK_ROWS.find((d) => d.k === k))); };
  out.push(el('h3', { text: 'The band' }));
  out.push(c.sysDial({ label: 'Brightness', key: 'beltBrightness', value: b.brightness ?? DIALS.beltBrightness.start, onSet: (v) => set('brightness', v), reset: reset('brightness'), title: 'This belt\'s own light, so many times the faint glow every belt starts at' }));
  lookDial('thickness');
  const width = reset('width') ?? { value: DIALS.beltWidth.start, from: 'its start' };
  out.push(c.sysDial({
    label: 'Width', key: 'beltWidth', value: b.width ?? DIALS.beltWidth.start, reset: width, title: 'How far it reaches across its orbit, to each side, as a share of the orbit\'s size',
    // (at its start it is not written, so a system with none is saved as it was)
    onSet: (v) => c.edit((t) => { if (v === null || Math.abs(v - DIALS.beltWidth.start) < 1e-9) delete t.width; else t.width = v; }, false),
  }));
  for (const k of ['dust', 'count', 'dustColour', 'colour']) lookDial(k);
  if (!dials) note(b.look ? 'The look it wears is no belt\'s, so the band is plain grey dust. Choose a belt\'s look below.' : 'With no look chosen the band is plain grey dust. Choose a belt\'s look below.');

  const [choice, back] = c.lookPick();
  out.push(el('div', { class: 'ctl' }, el('span', { text: 'Look' }), choice, el('span'), back));
  if (dials) {
    const others = c.wearers(b.look);
    const row = el('div', { class: 'row' }, c.btn('Edit this look', 'Opens it in the Look tab', () => c.editLook(b.look)));
    if (others.length) row.append(c.btn('Give it its own copy', 'A copy of this look for this belt alone', c.ownCopy));
    out.push(row);
    note(`Thickness, Dust, Rocks and the two colours are the look's${others.length ? `: ${others.join(', ')} ${others.length > 1 ? 'wear' : 'wears'} it too and will change with it` : ''}. The Look tab's close-up shows rocks round a point, not what the ground shows.`);
  }
  out.push(c.drawnTick('Drawn in the sky'));

  // ---- its orbit
  out.push(el('h3', { text: 'Its orbit' }));
  const orbit = (k, label, title) => out.push(c.sysDial({ label, key: k, value: b[k], onSet: (v) => set(k, v), reset: reset(k), title, src: b.src?.[k] ?? '' }));
  orbit('radius', 'Orbit size', 'How far it lies from what it goes round');
  orbit('tilt', 'Orbit tilt', 'How far its plane leans');
  orbit('node', 'Tilt line', 'The line its plane leans about: nothing changes while the tilt is nought');
  const stand = beltStandWords(sys, b, c.M, c.worldName(c.world), dials?.thickness);
  if (stand) note(stand);
  return out;
}
