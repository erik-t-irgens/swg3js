// The garage: every ship, vehicle and animal to ride, in the groups of `GARAGE_SHELVES` (the ships by who
// flew them), with a button to stand one beside you, and a way to try a model as another kind. Under each
// skinned pod, the engines it is spawned on: its own, or any other skinned pod's (a pod put together from
// parts, src/vehicles/podHybrid.ts), kept in this browser.
import { TOOL_TABS, tabStrip, wireTabs } from './tabs';
import { answers, GroupState, chipsHtml, escapeHtml, groupHtml, sectionHtml, spawnRow, searchWords } from './catalogue';
import { GARAGE_PARTS, GARAGE_SHELVES, byShelfOrder, shelfOf } from '../vehicles/garageNames.ts';
import { OURS_NOTE } from './giveModel';
import type { Garage, VehicleDef } from '../vehicles/garage';
import type { VehicleKind } from '../vehicles/vehicle';
import { isHalf } from '../vehicles/podHybrid.ts';

/** Where this browser keeps the engines chosen for each skinned pod: a convenience of the viewer's, never the character's. */
const ENGINES_KEY = 'swg3js.podEngines';

/** The engines chosen for each skinned pod, by its garage id; empty where storage is refused or holds nothing sensible. */
function readEngines(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(ENGINES_KEY) ?? '{}') as unknown;
    const out: Record<string, string> = Object.create(null) as Record<string, string>;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'string' && v) out[k] = v;
    return out;
  } catch {
    return Object.create(null) as Record<string, string>;
  }
}

/** Keep the choices; a browser that refuses storage keeps them for the session only. */
function writeEngines(chosen: Record<string, string>): void {
  try {
    localStorage.setItem(ENGINES_KEY, JSON.stringify(chosen));
  } catch {
    // Storage refused (a private window, cleared site data): the choice holds until the page goes.
  }
}

/** The kinds a model may be tried as, by the words of the menu under its row. */
const AS_KINDS: { id: VehicleKind; label: string }[] = [
  { id: 'podracer', label: 'a podracer' },
  { id: 'speederbike', label: 'a speeder bike' },
  { id: 'ground', label: 'a walker' },
  { id: 'flyer', label: 'a flyer' },
  { id: 'ship', label: 'a ship' },
];

/** The quiet line under a row's name: what a ship is, that an animal is a wild one, whose a body of ours is. */
function rowNote(v: VehicleDef): string {
  return [v.class && v.class !== 'other' ? v.class : '', v.interior ? 'rooms inside' : '', v.wild ? 'wild' : '', v.ours ? 'ours' : '', v.inferred ? '' : 'kind guessed'].filter(Boolean).join(' · ');
}

export class VehiclesUi {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly count: HTMLElement;
  private garage: Garage | null = null;
  private readonly groups = new GroupState();
  private lastFind = '';
  /** The part of the garage shown (`GARAGE_PARTS`), or 'all'. */
  private part = 'all';
  /** The engines chosen for each skinned pod, by its garage id (absent: its own). */
  private readonly engines = readEngines();
  open = false;
  /** A click on another tab: the game swaps the panels. */
  onTab: (id: string) => void = () => {};
  /** "Keep in my datapad" on a row: the def, and the engines chosen for it; and whether one of it is kept already. */
  onKeep: (def: VehicleDef, engines?: string) => void = () => {};
  isKept: (def: VehicleDef, engines?: string) => boolean = () => false;
  /** A ship's edit button (or a painted speeder's paint button): the game opens its edit page (components, droid and paint; a speeder's paint alone). */
  onEdit: (def: VehicleDef) => void = () => {};

  /**
   * A close the player asked for -- the X button, or a click on the backdrop.
   *
   * It is not the same as `hide()`, which `App.closePanels()` calls on every panel at once and whose
   * callers decide the mouse for themselves. Only a close the player asked for hands the pointer
   * back, and nine panels had no way to say so: they called `hide()`, nothing cleared the input's
   * `captured`, and every key and the mouse stayed dead until some other panel's own key was pressed
   * twice. The panels that were already right do exactly this.
   */
  onClose: () => void = () => {};

  /** Close because the player asked, and give the mouse back. */
  private dismiss(): void {
    this.hide();
    this.onClose();
  }
  constructor(parent: HTMLElement, private readonly onSpawn: (def: VehicleDef, kind?: VehicleKind, engines?: string) => void, private readonly onClear: () => number) {
    this.root = document.createElement('div');
    this.root.id = 'garage';
    this.root.className = 'overlay hidden';
    this.root.innerHTML = `
      <div class="wardrobe-panel">
        <div class="wardrobe-header">
          ${tabStrip(TOOL_TABS, 'garage')}
          <span class="count"></span>
          <input class="find" placeholder="find a ship, vehicle or animal" spellcheck="false" />
          <button class="clear" title="take away everything stood from here">Remove all</button>
          <button class="close">Close</button>
          <div class="mob-chips"></div>
        </div>
        <div class="wardrobe-main"><div class="wardrobe-body weapons-body"></div></div>
      </div>`;
    parent.appendChild(this.root);
    this.body = this.root.querySelector('.weapons-body')!;
    this.count = this.root.querySelector('.count')!;
    this.root.querySelector('.close')!.addEventListener('click', () => this.dismiss());
    wireTabs(this.root, 'garage', (id) => this.onTab(id));
    this.root.querySelector('.clear')!.addEventListener('click', () => {
      const n = this.onClear();
      this.count.textContent = `${n} removed`;
    });
    this.root.querySelector('.find')!.addEventListener('input', () => this.render());
    this.root.querySelector('.mob-chips')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-chip]');
      if (!b) return;
      this.part = b.dataset.chip ?? 'all';
      this.groups.clear();
      this.render();
    });
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.dismiss();
    });
  }

  attach(garage: Garage): void {
    this.garage = garage;
    this.render();
  }

  render(): void {
    const g = this.garage;
    if (!g) {
      this.body.innerHTML = `<p class="hint">Loading the garage...</p>`;
      return;
    }
    if (!g.vehicles.length) {
      this.body.innerHTML = `<p class="hint">Nothing to spawn: build the gallery (<code>npm run swg -- gallery @SWG assets-private --retail-only --jka=@JKA</code>) for the vehicles and the creatures pack for the mounts.</p>`;
      return;
    }
    const find = (this.root.querySelector('.find') as HTMLInputElement).value.trim().toLowerCase();
    if (find !== this.lastFind) this.groups.clear();
    this.lastFind = find;
    this.root.querySelector('.mob-chips')!.innerHTML = chipsHtml([{ id: 'all', label: 'all' }, ...GARAGE_PARTS], this.part);
    // What the garage does not offer (`npc`) is stood from the NPC tab alone, and a second row of an id already listed could only stand the first.
    const offered = g.vehicles.filter((v, i) => !v.npc && g.vehicles.findIndex((o) => o.id === v.id) === i);
    const words = searchWords(find);
    const shelves = new Map<string, VehicleDef[]>();
    let shown = 0;
    for (const v of offered) {
      const at = shelfOf(v);
      const group = GARAGE_SHELVES.find((s) => s.id === at)?.label ?? '';
      if (!answers(words, `${v.id.replace(/_/g, ' ')} ${v.id} ${v.label}`, `${rowNote(v)} ${group} ${v.source === 'creature' && !v.wild ? 'mount' : ''}`)) continue;
      (shelves.get(at) ?? shelves.set(at, []).get(at)!).push(v);
    }
    const halves = g.halves();
    const html: string[] = [];
    let ships: boolean | null = null;
    for (const s of GARAGE_SHELVES) {
      const list = this.part !== 'all' && this.part !== s.part ? undefined : shelves.get(s.id);
      if (!list) continue;
      shown += list.length;
      if (ships !== (s.part === 'ships')) {
        ships = s.part === 'ships';
        html.push(ships ? sectionHtml('Ships', 'W builds speed, the mouse pitches and turns, A and D roll') : sectionHtml('On the ground and in the air'));
      }
      const items = list.sort(byShelfOrder).map((v) => this.rowHtml(v, halves));
      html.push(groupHtml(s.id, s.label, list.length, s.note, this.groups.isOpen(s.id, !!find || this.part !== 'all'), items.join('')));
    }
    if (!html.length) html.push(`<p class="hint">Nothing by that name ${this.part === 'all' ? 'in the garage' : `among the ${GARAGE_PARTS.find((p) => p.id === this.part)?.label ?? ''}: “all” looks everywhere`}.</p>`);
    this.body.innerHTML = html.join('');
    this.groups.wire(this.body);
    this.count.textContent = `${shown} of ${offered.length}`;
    for (const b of this.body.querySelectorAll<HTMLButtonElement>('button[data-id]')) {
      b.addEventListener('click', () => {
        const def = g.vehicles.find((v) => v.id === b.dataset.id);
        if (def) this.onSpawn(def, undefined, this.enginesFor(def.id) || undefined);
      });
    }
    for (const b of this.body.querySelectorAll<HTMLButtonElement>('button[data-keep]')) {
      b.addEventListener('click', () => {
        const def = g.vehicles.find((v) => v.id === b.dataset.keep);
        if (!def) return;
        this.onKeep(def, this.enginesFor(def.id) || undefined);
        this.keepWords(b, def);
      });
    }
    for (const sel of this.body.querySelectorAll<HTMLSelectElement>('select[data-engines]')) {
      sel.addEventListener('change', () => {
        const id = sel.dataset.engines ?? '';
        if (!id) return;
        if (sel.value) this.engines[id] = sel.value;
        else delete this.engines[id];
        writeEngines(this.engines);
      });
    }
    for (const b of this.body.querySelectorAll<HTMLButtonElement>('button[data-edit]')) {
      b.addEventListener('click', () => {
        const def = g.vehicles.find((v) => v.id === b.dataset.edit);
        if (def) this.onEdit(def);
      });
    }
    for (const sel of this.body.querySelectorAll<HTMLSelectElement>('select[data-id]')) {
      sel.addEventListener('change', () => {
        const def = g.vehicles.find((v) => v.id === sel.dataset.id);
        if (def && sel.value) this.onSpawn(def, sel.value as VehicleKind, this.enginesFor(def.id) || undefined);
        sel.value = '';
      });
    }
  }

  /** One row: spawn beside the name; its edit page, another kind to try it as and a pod's engines under it. */
  private rowHtml(v: VehicleDef, halves: readonly VehicleDef[]): string {
    const id = escapeHtml(v.id);
    const other = AS_KINDS.filter((o) => o.id !== v.kind).map((o) => `<option value="${o.id}">${escapeHtml(o.label)}</option>`).join('');
    // A ship the pack gave a fit has an edit page; one converted before shows the spawn button only. A
    // speeder whose shaders take colours has the same page with its paint alone.
    const edit = v.kind === 'ship' && v.fit ? `<button data-edit="${id}" title="its components, droid and paint">fit &amp; paint</button>` : v.fit?.paint ? `<button data-edit="${id}" title="its colours">paint</button>` : '';
    // A skinned pod's engines: its own, or any other skinned pod's, by the name the garage gives it.
    const mine = this.enginesFor(v.id);
    const kept = this.isKept(v, mine || undefined);
    const keep = `<button data-keep="${id}" title="keep one in your datapad"${kept ? ' disabled' : ''}>${kept ? 'Kept' : 'Keep'}</button>`;
    const engines = isHalf(v) && halves.length > 1 ? `<select data-engines="${id}" title="the engines it is spawned on"><option value="">its own engines</option>${halves.filter((o) => o.id !== v.id).map((o) => `<option value="${o.id}"${o.id === mine ? ' selected' : ''}>engines of ${escapeHtml(o.label)}</option>`).join('')}</select>` : '';
    return spawnRow({
      title: v.ours ? `${v.id}\n${OURS_NOTE}` : v.id,
      name: v.label,
      note: rowNote(v),
      main: `<button data-id="${id}" title="stand one beside you">Spawn</button>`,
      more: `${keep}${edit}<select data-id="${id}" title="stand it to handle as another kind"><option value="">as…</option>${other}</select>`,
      below: engines,
    });
  }

  private keepWords(b: HTMLButtonElement, def: VehicleDef): void {
    const kept = this.isKept(def, this.enginesFor(def.id) || undefined);
    b.textContent = kept ? 'Kept' : 'Keep';
    b.disabled = kept;
  }

  /** The engines chosen for a skinned pod in this browser ('' for its own), kept only while that pod is still a skinned pod of this garage. */
  enginesFor(id: string): string {
    const want = this.engines[id] ?? '';
    return want && this.garage?.halves().some((v) => v.id === want) ? want : '';
  }

  /** Every choice of engines kept in this browser, by pod, for the console. */
  enginesChosen(): Record<string, string> {
    return { ...this.engines };
  }

  show(): void {
    this.open = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  hide(): void {
    this.open = false;
    this.root.classList.add('hidden');
  }

  toggle(): boolean {
    if (this.open) this.hide();
    else this.show();
    return this.open;
  }
}
