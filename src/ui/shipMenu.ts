// The ship menu: what a pilot or a passenger can do with the ship they are in that no key does.
// Aboard a multi-crew ship E only takes and leaves the controls, so the way out of its rooms is here,
// the way into space and back is chosen here, and the passengers' way off the ship in space; the pilot's jump to
// hyperspace starts here (the System Map) and is cancelled here during its countdown; a station's
// dock is asked for and left here, and where there is one, the ultra cruise is switched on here.
//
// The menu itself knows nothing about any of them: every row is a label, a reason it cannot be
// pressed and a line of its own from `ShipStatus`, and one call back on `ShipSource`.

import { closeWords } from './closeWords.ts';

/** Where the player stands with the ship, read afresh every half second while the menu is open. */
export interface ShipStatus {
  ship: string;
  role: 'pilot' | 'passenger';
  inSpace: boolean;
  flying: boolean;
  /** Metres over the ground, on a planet. */
  altitude: number | null;
  /** The height over the ground from which space is reached. */
  gateHeight: number;
  /** The orbit over this planet, when it has one. */
  spaceName: string | null;
  /** The planet under this orbit, in space. */
  planetName: string | null;
  /**
   * Where a station lands a ship on the planet below, in space: the emulator's own list, named by the world's places and
   * nearest its arrival first. Empty with none (no planet below, a pack from before the list): the ship lands at the
   * world's own arrival.
   */
  landings?: readonly string[];
  /**
   * (Row 23d's fix) The world each row of `landings` lands on, by name: in a zone that is the space of a world it hangs no body
   * of (Talus in Corellia's zone, Rori in Naboo's), the list carries that world's places too, and Land names the chosen row's.
   */
  landingWorlds?: readonly string[];
  /** The system's own name, in space ("Kessel System", "Deep Space"): what the status line says where there is no planet below. */
  zoneName?: string | null;
  /**
   * The hyperspace row: why a jump cannot be picked now (null when the System Map may be opened), the
   * countdown's words while one counts down (the row then cancels it), and whether a jump is running.
   */
  jump?: { canJump: string | null; counting: string | null; busy: boolean };
  /**
   * The docking row: what the button says now (Dock at a named station, Launch, Break off), why it
   * cannot be pressed, and a line about what is happening. Absent while nothing can dock at all.
   */
  dock?: DockRow;
  /**
   * The boarding row: stepping across into the rooms of a ship clamped to this one, whoever flies it.
   * Absent whenever there is no such ship, and the row is then not shown at all rather than shown
   * dead -- which is every ship in a game played alone, so nothing about the menu changes there.
   */
  board?: DockRow;
  /**
   * The row that goes aboard the hull or the station the ship is docked at, into its dungeon (the Star
   * Destroyer's, the Avatar Platform's: `src/world/instances.ts`). Absent, and the row not shown, while
   * the ship is docked at nothing that has one, which is nearly always.
   */
  aboard?: DockRow;
  /** The ultra cruise row, filled by whatever owns the cruise; absent where there is none. */
  cruise?: DockRow;
  /** The way out of a ship with rooms, which the use key never is. Absent, and the row not shown, in a seat, which is left by that key. */
  leave?: DockRow;
  /** Aboard a ship another player flies: the way out is the only row that is this player's to press, so it is the only one shown. */
  guest?: boolean;
  /** km/h. */
  speed: number;
}

/** A row that names itself: what the button says, why it is dead, and a line under it. */
export interface DockRow {
  label: string;
  why: string | null;
  note: string | null;
}

/**
 * The ultra cruise, as the ship menu asks for it. Whatever owns the cruise sets one of these on the
 * game; without one the row says the cruise is not built.
 */
export interface ShipCruise {
  /** What the row says now: its label, and why it cannot be pressed. */
  available(): DockRow;
  /** The row was pressed: start the cruise, or let go of it. */
  toggle(): void;
}

export interface ShipSource {
  status(): ShipStatus | null;
  goToSpace(): void;
  /** Land on the planet below: at the landing place of that index in `ShipStatus.landings`, or the world's own arrival. */
  land(at?: number): void;
  eject(): void;
  /** The hyperspace row: opens the System Map, or cancels a countdown. */
  hyperspace?(): void;
  /** The docking row: ask for a dock, leave one, or break off a lane, whichever the row offers. */
  dock?(): void;
  /** The boarding row: step across into the rooms of the ship clamped to this one. */
  board?(): void;
  /** The row that goes aboard what the ship is docked at. */
  aboard?(): void;
  /** The cruise row. */
  cruise?(): void;
  /** The way out of the rooms. */
  leave?(): void;
}

type Row = 'leave' | 'space' | 'land' | 'eject' | 'hyperspace' | 'dock' | 'board' | 'aboard' | 'cruise';
/** The rows a guest aboard another player's ship is not shown. */
const CREW_ROWS: readonly Row[] = ['space', 'land', 'eject', 'hyperspace', 'dock', 'cruise'];

export class ShipMenu {
  readonly root: HTMLElement;
  onClose: () => void = () => {};
  private timer: number | null = null;
  private readonly title: HTMLElement;
  private readonly status: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly rows: Record<Row, { button: HTMLButtonElement; why: HTMLElement }>;
  /** Where to land, when the planet below has landing places; the names it holds now, so it is written only when they change. */
  private readonly landing: HTMLSelectElement;
  private landingNames = '';

  constructor(parent: HTMLElement, private readonly source: ShipSource, private readonly keyLabel: () => string) {
    this.root = document.createElement('div');
    this.root.id = 'ship';
    this.root.className = 'overlay hidden';
    this.root.innerHTML = `
      <div class="ship-panel">
        <div class="ship-header">
          <h2>Ship</h2>
          <span class="ship-title"></span>
          <button class="close">Close</button>
        </div>
        <div class="ship-body">
          <p class="ship-status"></p>
          <div class="ship-action hidden"><button data-do="leave">Leave the ship</button><span class="why"></span></div>
          <div class="ship-action"><button data-do="space">Go to space</button><span class="why"></span></div>
          <div class="ship-action"><button data-do="land">Land</button><select class="ship-landing hidden" aria-label="Where to land"></select><span class="why"></span></div>
          <div class="ship-action"><button data-do="eject">Eject</button><span class="why"></span></div>
          <div class="ship-action"><button data-do="hyperspace">Hyperspace…</button><span class="why"></span></div>
          <div class="ship-action"><button data-do="dock">Dock</button><span class="why"></span></div>
          <div class="ship-action hidden"><button data-do="board">Cross</button><span class="why"></span></div>
          <div class="ship-action hidden"><button data-do="aboard">Go aboard</button><span class="why"></span></div>
          <div class="ship-action"><button data-do="cruise">Cruise</button><span class="why"></span></div>
          <p class="menu-hint">The ship holds still while this is open. Everyone aboard goes with the ship into space and back, standing where they stood. Hyperspace jumps to a point, a station or a planet's launch point, in this system or another. Docking flies the ship in along the station's own lane and puts it right, free; touching the controls breaks it off.</p>
        </div>
      </div>`;
    parent.appendChild(this.root);
    this.title = this.root.querySelector('.ship-title')!;
    this.status = this.root.querySelector('.ship-status')!;
    this.hint = this.root.querySelector('.menu-hint')!;
    const row = (key: Row) => {
      const button = this.root.querySelector<HTMLButtonElement>(`button[data-do="${key}"]`)!;
      return { button, why: button.parentElement!.querySelector<HTMLElement>('.why')! };
    };
    this.rows = { leave: row('leave'), space: row('space'), land: row('land'), eject: row('eject'), hyperspace: row('hyperspace'), dock: row('dock'), board: row('board'), aboard: row('aboard'), cruise: row('cruise') };
    this.rows.space.button.addEventListener('click', () => this.source.goToSpace());
    this.landing = this.root.querySelector<HTMLSelectElement>('.ship-landing')!;
    this.rows.land.button.addEventListener('click', () => this.source.land(this.landingNames ? Number(this.landing.value) : undefined));
    // (Row 23d's fix) a row of another world picked: the Land button names that world at once.
    this.landing.addEventListener('change', () => {
      if (this.open) this.update();
    });
    this.rows.eject.button.addEventListener('click', () => this.source.eject());
    // A press cancels a countdown, which changes the row at once rather than at the next half-second read.
    this.rows.hyperspace.button.addEventListener('click', () => {
      this.source.hyperspace?.();
      if (this.open) this.update();
    });
    // Docking, boarding and the cruise change what their own row says the moment they are pressed, as the jump does.
    for (const key of ['dock', 'board', 'aboard', 'cruise', 'leave'] as const) {
      this.rows[key].button.addEventListener('click', () => {
        this.source[key]?.();
        if (this.open) this.update();
      });
    }
    this.root.querySelector('.close')!.addEventListener('click', () => this.onClose());
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    this.root.classList.remove('hidden');
    closeWords(this.root.querySelector<HTMLElement>('.close')!, this.keyLabel());
    this.update();
    if (this.timer === null) this.timer = window.setInterval(() => this.update(), 500);
  }

  hide(): void {
    this.root.classList.add('hidden');
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * The landing places offered beside the Land button, nearest the world's arrival first: written only when the list
   * changes, so a choice made stays chosen while the menu reads itself again every half second; hidden with none.
   */
  private showLandings(names: readonly string[]): void {
    const key = names.join('\u0000');
    if (key === this.landingNames) return;
    this.landingNames = key;
    this.landing.replaceChildren(...names.map((n, i) => Object.assign(document.createElement('option'), { value: String(i), textContent: n })));
    this.landing.classList.toggle('hidden', !names.length);
  }

  /** The buttons that can be pressed now, and why the others cannot. */
  private update(): void {
    const s = this.source.status();
    const set = (key: Row, label: string, why: string | null) => {
      const r = this.rows[key];
      r.button.textContent = label;
      r.button.disabled = why !== null;
      r.why.textContent = why ?? '';
    };
    // The rows that come and go: with nothing clamped to this ship there is nothing to cross into, and a dead
    // row saying so on every ship in a game played alone would be noise.
    const showBoard = (row: DockRow | null, key: 'board' | 'aboard' | 'leave' = 'board') => {
      this.rows[key].button.parentElement!.classList.toggle('hidden', !row);
      if (!row) return;
      set(key, row.label, row.why);
      if (row.why === null && row.note) this.rows[key].why.textContent = row.note;
    };
    showBoard(s?.leave ?? null, 'leave');
    for (const key of CREW_ROWS) this.rows[key].button.parentElement!.classList.toggle('hidden', !!s?.guest);
    this.hint.classList.toggle('hidden', !!s?.guest);
    if (!s) {
      showBoard(null);
      showBoard(null, 'aboard');
      this.title.textContent = '';
      this.status.textContent = 'Not in a ship.';
      set('space', 'Go to space', 'not in a ship');
      set('land', 'Land', 'not in a ship');
      this.showLandings([]);
      set('eject', 'Eject', 'not in a ship');
      set('hyperspace', 'Hyperspace…', 'not in a ship');
      set('dock', 'Dock', 'not in a ship');
      set('cruise', 'Cruise', 'not in a ship');
      return;
    }
    if (s.guest) {
      showBoard(null);
      showBoard(null, 'aboard');
      this.showLandings([]);
      this.title.textContent = `${s.ship} · aboard as a guest`;
      this.status.textContent = 'Another player flies this ship.';
      return;
    }
    this.title.textContent = `${s.ship} · ${s.role === 'pilot' ? 'at the controls' : 'aboard as a passenger'}`;
    // A system with no planet below (Kessel, Ord Mantell, Deep Space) is named for itself.
    this.status.textContent = s.inSpace
      ? `${s.planetName ? `In orbit over ${s.planetName}` : `In ${s.zoneName ?? 'space'}`} · ${s.speed} km/h`
      : `${s.flying ? 'Flying' : 'Hovering'} ${s.altitude !== null ? `${Math.round(s.altitude)} m over the ground` : ''} · ${s.speed} km/h${s.spaceName ? ` · space is reached above ${s.gateHeight} m` : ''}`;
    const pilotOnly = s.role === 'pilot' ? null : "the pilot's call";
    set(
      'space',
      s.spaceName ? `Go to space: ${s.spaceName}` : 'Go to space',
      s.inSpace ? 'already in space' : !s.spaceName ? 'this world has no orbit to go to' : (pilotOnly ?? (s.altitude !== null && s.altitude >= s.gateHeight && s.flying ? null : `climb above ${s.gateHeight} m over the ground first`)),
    );
    this.showLandings(s.inSpace ? (s.landings ?? []) : []);
    // (Row 23d's fix) the world of the row picked, where the list carries more than one world's places.
    const landOn = (this.landingNames ? s.landingWorlds?.[Number(this.landing.value)] : undefined) ?? s.planetName;
    set('land', landOn ? `Land on ${landOn}` : 'Land', !s.inSpace ? 'only from space; on a planet the ship lands where it is flown' : (pilotOnly ?? (s.planetName ? null : 'no planet below')));
    set(
      'eject',
      s.planetName ? (s.role === 'pilot' ? `Eject to ${s.planetName}, leaving the ship` : `Eject to ${s.planetName}`) : 'Eject',
      !s.inSpace ? 'only in space: on a planet, leave the ship' : s.planetName ? null : 'no planet below',
    );
    // The jump: the System Map to pick where, "Cancel the jump" while it counts down, nothing while it runs.
    const jump = s.jump ?? { canJump: s.inSpace ? (pilotOnly ?? 'not available in this build') : 'only in space', counting: null, busy: false };
    if (jump.busy) set('hyperspace', 'jumping', 'the jump is under way');
    else if (jump.counting !== null) {
      set('hyperspace', 'Cancel the jump', null);
      this.rows.hyperspace.why.textContent = jump.counting;
    } else set('hyperspace', 'Hyperspace…', jump.canJump);
    // The dock and the cruise say what they can do themselves; a row nobody filled says it is not built.
    const dock = s.dock ?? { label: 'Dock', why: 'not built in this world', note: null };
    set('dock', dock.label, dock.why);
    if (dock.why === null && dock.note) this.rows.dock.why.textContent = dock.note;
    showBoard(s.board ?? null);
    // The other row that comes and goes: only while the ship rests at a dock with a dungeon behind it.
    showBoard(s.aboard ?? null, 'aboard');
    const cruise = s.cruise ?? { label: 'Cruise', why: 'not built yet: a sandbox system to fly across at speed', note: null };
    set('cruise', cruise.label, cruise.why);
    if (cruise.why === null && cruise.note) this.rows.cruise.why.textContent = cruise.note;
  }
}
