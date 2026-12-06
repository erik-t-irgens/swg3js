// The Galaxy tab of the map window: the galaxy drawn as a disc of stars with every system at its
// canon square (`galaxyView.ts`), the shuttle routes the converter read out of the client between
// them, and beside it a panel for the system picked — each of its worlds with its description, its
// cities and ports to jump to, its own ground map, a button to travel there, and, while you are at a
// ship's controls in space, a button to hyperspace into its orbit.
//
// The card list this tab used to be is still here, behind the List button, for reading and for the
// keyboard. Where a system hangs is ours, never the client's (the archives hold a picture of the
// galaxy but no positions on it); every place inside a world comes from that world's converted pack.

import * as THREE from 'three';
import { PLANETS, packIdOf, planetBelow, type PlanetDef } from '../data/planets';
import { editKeyOf, placesPackOf } from '../data/ourWorlds.ts';
import { destinationFor, drawnSystems, GALAXY_TUNE, loadGalaxyFile, noOrbitOf, planetTextureOf, systemOf, systemRoutes, worldsOf, zoneFor, type GalaxySystemDef } from '../data/galaxy';
import { loadSpacePack, type Destination, type HyperspaceCatalogue } from '../space/spaceData';
import { GALAXY_VIEW_TUNE, GalaxyView } from './galaxyView';
import { mapShareX, mapShareY, type MapFrame } from './spaceMapLayers.ts';
import { mapMeta } from './mapImages.ts';
import { poisCentreOf } from '../world/loadingTune.ts';
import { inState } from '../world/worldState.ts';
import { fetchPublic, packJson } from '../world/packFiles.ts';
import { editFilePath } from '../story/placementPath.ts';
import { readLocationsFile, type LocationRow, type LocationShape } from '../world/editFiles/locationsFile.ts';
import { landedLocations, mergeLocations, type GameNoBuild } from '../world/places.ts';
// Pass 2, wave 4b (maker C): the globes in his looks (the game on WebGPU alone).
import { GPU } from '../core/gpuSwitch.ts';
import { GLOBE_TUNE, MAP_LOOKS, globePictures, globePlaceOf, globePlanetIndex, globeRim } from './galaxyLooks.ts';
// Pass 2, wave 5 (maker M): a picked system opens into its sun, worlds and moons (the game on WebGPU alone).
import { lookRingsOf, systemBodyLook, systemBodyPictures, systemBodyRim } from './galaxyLooks.ts';
import { OpenedSystem, SYSTEM_VIEW_TUNE, type OpenedBody } from './galaxySystem.ts';
import type { BodyWear } from './galaxySystemView.ts';
import { SKY_BODIES } from '../sky/look/bodiesFile.ts';
import { viewerSkyOf } from '../sky/look/lookPictures.ts';
import type { SystemsRecord } from '../sky/system/worldDays.ts';

/**
 * What a space zone with no pack says on its card and its panel: the command, and that the game sees it after a reload,
 * since a missing pack is asked for once a session (`loadSpacePack`).
 */
const SPACE_UNCONVERTED = 'not converted (asked once this session): npm run swg -- space @SWG all assets-private --retail-only, then reload the page';

/**
 * A named place from a converted pack's pois.json, in SWG coordinates. `place` is the client's own
 * named place: a point with a description and no reach of its own, which is why it is drawn as a
 * dot and never as a ring. `desc` is the client's own words for it, where it has any.
 */
export interface Poi {
  name: string;
  x: number;
  z: number;
  r: number;
  kind: 'city' | 'starport' | 'shuttleport' | 'place' | 'landmark' | 'area' | 'region';
  desc?: string;
  /** The world state it stands in, where only one (Restuss's two sets of ports: `worldState.ts`). */
  state?: string;
  /**
   * A place of ours (Map-maker II's eighth wave: the world's locations file, merged in `loadPoisRaw`): its id there, its shape
   * (the city line and the minimap's outline read it), whether its name is said walking in and whether players may build in
   * it. Absent on every row of the pack's own.
   */
  ours?: true;
  id?: string;
  shape?: LocationShape;
  say?: boolean;
  build?: boolean;
}

/**
 * One of the game's own services, as the `pois` command writes it into `pois.json` (`services`, Map-maker II's eighth wave):
 * its kind (`cantina`, `bank`, `terminal_mission`...), the server's own category, and its place in the raw frame.
 */
export interface ServiceRow {
  kind: string;
  cat?: string;
  sub?: string;
  x: number;
  z: number;
  state?: string;
}

/** A world's places file as read: its pack's places and centre, ours merged in, its services and the game's no-build rows. */
export interface PoisFile {
  center: { x: number; z: number } | null;
  pois: Poi[];
  /** The game's own services (none on a pack converted before them). */
  services: ServiceRow[];
  /** The game's own no-build rows (none on a pack converted before them). */
  noBuild: GameNoBuild[];
  /** The world's locations file's rows, as they stand (every state's). */
  locations: LocationRow[];
}


/** What the galaxy tab needs from the game to offer a jump into a system's orbit. */
export interface GalaxyDeps {
  baseUrl: string;
  /** Whether the player is at a ship's controls in space, so an orbit can be jumped to. */
  piloting: () => boolean;
  /** Every space zone's pack and destinations: the System Map's own catalogue, shared with it. */
  catalogue: () => Promise<HyperspaceCatalogue>;
  /** Why a destination cannot be jumped to now (`Hyperspace.why`), or null. */
  why: (d: Destination) => string | null;
  /** Start the jump: null when it began (and the map closes), else the refusal to show on the panel. */
  onHyperspace: (d: Destination) => string | null;
}

/** How often the open panel reads the refusals afresh (the ship flies on underneath). */
const REFRESH_MS = 500;

/** The galaxy tab's own styles, added once so nothing outside this file has to carry them. */
const GALAXY_CSS = `
.galaxy-bar { display: flex; align-items: center; gap: 8px; padding: 8px 18px 0; }
.galaxy-bar .hint { flex: 1 1 auto; font-size: 11px; color: var(--muted); }
.galaxy-bar button { padding: 3px 9px; font-size: 11px; color: var(--text); background: color-mix(in srgb, var(--pool) 30%, transparent); border: 1px solid var(--accent); border-radius: 4px; cursor: pointer; }
.galaxy-bar button.on { background: color-mix(in srgb, var(--pool) 70%, transparent); }
.galaxy-main { display: flex; flex: 1 1 auto; min-height: 0; gap: 10px; padding: 8px 14px 12px; }
.galaxy-main[hidden] { display: none; }
.galaxy-view { position: relative; flex: 1 1 auto; min-width: 0; min-height: 320px; background: var(--void); border: 1px solid var(--panel-border); border-radius: 8px; overflow: hidden; }
.galaxy-view .map3d { position: absolute; inset: 0; }
.galaxy-labels { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.galaxy-catch { position: absolute; inset: 0; cursor: grab; touch-action: none; }
.galaxy-catch:active { cursor: grabbing; }
.galaxy-note { position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: var(--muted); pointer-events: none; }
.galaxy-label { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 5px; font-size: 11px; color: var(--ink); text-shadow: 0 1px 2px var(--void); white-space: nowrap; }
.galaxy-label[hidden] { display: none; }
.galaxy-label i { display: block; width: 5px; height: 5px; background: currentColor; border-radius: 50%; }
.galaxy-label.on { color: var(--accent); }
.galaxy-label.here { color: var(--hot); }
.galaxy-label.ours b::after { content: ' *'; opacity: 0.7; }
.galaxy-info { width: 310px; flex: 0 0 auto; overflow-y: auto; padding: 10px 12px; font-size: 12px; background: color-mix(in srgb, var(--void) 70%, transparent); border: 1px solid var(--panel-border); border-radius: 8px; }
.galaxy-info h3 { margin: 0 0 2px; font-size: 15px; color: var(--accent); }
.galaxy-info .square { margin: 0 0 10px; font-size: 11px; color: var(--muted); }
.galaxy-world { padding: 8px 0; border-top: 1px solid color-mix(in srgb, var(--ink) 8%, transparent); }
.galaxy-world:first-of-type { border-top: 0; }
.galaxy-world h4 { margin: 0 0 1px; font-size: 13px; }
.galaxy-world .tag { font-size: 11px; color: var(--muted); }
.galaxy-world p { margin: 5px 0; color: var(--muted); line-height: 1.45; }
.ground-wrap { position: relative; width: 130px; height: 130px; margin: 6px 0; }
.galaxy-world img.ground { display: block; box-sizing: border-box; width: 100%; height: 100%; object-fit: fill; border: 1px solid var(--panel-border); border-radius: 4px; }
.ground-dot { position: absolute; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; padding: 0; background: var(--accent); border: 1px solid color-mix(in srgb, var(--void) 70%, transparent); border-radius: 50%; cursor: pointer; }
.ground-dot.travel { background: var(--component); }
.ground-dot:hover { width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; }
.galaxy-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin: 6px 0 2px; }
.galaxy-actions button { padding: 3px 9px; font-size: 11px; color: var(--text); background: color-mix(in srgb, var(--pool) 35%, transparent); border: 1px solid var(--accent); border-radius: 4px; cursor: pointer; }
.galaxy-actions button[disabled] { opacity: 0.4; cursor: default; }
.galaxy-actions .why { font-size: 11px; color: var(--muted); }
.galaxy-body .planets[hidden] { display: none; }
`;

/** The galaxy: the map window's other tab. */
export class GalaxyMap {
  readonly root: HTMLElement;
  private currentId = '';
  private currentZone: string | undefined;
  /** Each pack's `pois.json` as read with the world's places of ours merged in, its own centre, fetched once a session (a failed read is empty). */
  private readonly pois = new Map<string, Promise<PoisFile>>();
  private readonly view: GalaxyView;
  private readonly viewHolder: HTMLElement;
  private readonly catchLayer: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly infoEl: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly listButton: HTMLButtonElement;
  private readonly mainEl: HTMLElement;
  private picked: GalaxySystemDef | null = null;
  private pickedShown = '';
  /** The jump rows on the panel, refreshed while the ship flies on. */
  private jumps: { dest: Destination | null; button: HTMLButtonElement; why: HTMLElement }[] = [];
  private catalogue: HyperspaceCatalogue | null = null;
  private timer: number | null = null;
  private dragging = false;
  private panning = false;
  private dragMoved = false;
  private lastX = 0;
  private lastY = 0;
  private globesAsked = false;
  private readonly scratch = new THREE.Vector3();
  private readonly textures = new THREE.TextureLoader();
  /**
   * Pass 2, wave 4b (maker C, `galaxyLooks.ts`): each system's globe's place (its zone's main planet, the viewer's id) and its
   * appearance, learnt as its zone's pack arrives; and what its globe wears now (its look's id and whether its pictures were had),
   * so a show asks again only what a loading screen's bakes have changed. WebGPU's alone.
   */
  private readonly globePlaces = new Map<string, { place: string; appearance: string }>();
  private readonly globeWorn = new Map<string, string>();
  /**
   * Pass 2, wave 5 (maker M): the bar's way back from an opened system and the panel's line about the body picked in it (both
   * made on WebGPU alone, null on WebGL, where no system opens).
   */
  private readonly backButton: HTMLButtonElement | null = null;
  private readonly bodyInfo: HTMLElement | null = null;

  constructor(
    parent: HTMLElement,
    private readonly onTravel: (p: PlanetDef, zone?: string) => void,
    private readonly onTeleport: (p: PlanetDef, poi: Poi, zone?: string) => void,
    private readonly deps: GalaxyDeps,
  ) {
    if (!document.getElementById('galaxy-map-style')) {
      const style = document.createElement('style');
      style.id = 'galaxy-map-style';
      style.textContent = GALAXY_CSS;
      document.head.appendChild(style);
    }
    this.root = document.createElement('div');
    this.root.className = 'galaxy-body hidden';
    this.root.innerHTML = `
      <div class="galaxy-bar">
        <span class="hint">Drag turns, right-drag slides, wheel zooms, click a system. Where the systems hang is ours, from the published grid, not from the game's own files; a name with a star beside it is placed by us.</span>
        <button type="button" class="reset">Reset view</button>
        <button type="button" class="list">List</button>
      </div>
      <div class="galaxy-main">
        <div class="galaxy-view">
          <div class="galaxy-labels"></div>
          <div class="galaxy-catch"></div>
          <div class="galaxy-note"></div>
        </div>
        <div class="galaxy-info"></div>
      </div>
      <p class="menu-hint" hidden>Choose a destination. Starports and shuttle tickets come later; for now the Force provides. A place under a world jumps straight to it.</p>
      <div class="planets" hidden></div>`;
    parent.appendChild(this.root);
    this.viewHolder = this.root.querySelector<HTMLElement>('.galaxy-view')!;
    this.catchLayer = this.root.querySelector<HTMLElement>('.galaxy-catch')!;
    this.noteEl = this.root.querySelector<HTMLElement>('.galaxy-note')!;
    this.infoEl = this.root.querySelector<HTMLElement>('.galaxy-info')!;
    this.mainEl = this.root.querySelector<HTMLElement>('.galaxy-main')!;
    this.cards = this.root.querySelector<HTMLElement>('.planets')!;
    this.listButton = this.root.querySelector<HTMLButtonElement>('.list')!;
    this.view = new GalaxyView(this.root.querySelector<HTMLElement>('.galaxy-labels')!);
    this.listButton.addEventListener('click', () => this.toggleList());
    this.root.querySelector<HTMLButtonElement>('.reset')!.addEventListener('click', () => this.view.orbit.reset());
    // Pass 2, wave 5 (maker M): the way back from an opened system, Reset shutting it too, and the body line on the panel.
    if (GPU.webgpu) {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'back';
      back.textContent = 'Back to the galaxy';
      back.hidden = true;
      back.addEventListener('click', () => this.closeSystem(true));
      this.root.querySelector('.galaxy-bar')!.insertBefore(back, this.root.querySelector('.reset'));
      this.backButton = back;
      this.root.querySelector<HTMLButtonElement>('.reset')!.addEventListener('click', () => this.closeSystem(false));
      const info = document.createElement('div');
      info.className = 'galaxy-body-info';
      info.hidden = true;
      this.bodyInfo = info;
    }
    this.bindMouse();
    this.buildCards();
    this.showSystem(null);
  }

  // ---- An opened system (pass 2, wave 5, maker M; the game on WebGPU alone) ----

  /**
   * A system opened in the picture: its applied star system's clockwork from the owner's Save to game (`SKY_BODIES.file.systems`)
   * seen from the world the player stands on where it is one of them, else its worlds in a ring; each body in its look (the
   * pictures baked behind a loading screen), its rim and its rings. Never in a frame.
   */
  private openSystem(sys: GalaxySystemDef): void {
    if (!GPU.webgpu) return;
    const systems = ((SKY_BODIES.file as { systems?: SystemsRecord } | null)?.systems ?? null) as SystemsRecord | null;
    const opened = OpenedSystem.open(sys, systems, this.currentId || null);
    const wear = opened.bodies.map((b) => this.wearOf(sys, b));
    if (!this.view.openSystem(opened, wear)) return;
    this.openedBakes = MAP_LOOKS.at;
    if (this.backButton) this.backButton.hidden = false;
    this.showBody(-1);
  }

  /** The bakes' stamp an opened system was laid from (`MAP_LOOKS.at`): a show after a newer screen lays it again. */
  private openedBakes = '';

  /** What a body of an opened system wears: its look's pictures, else SWG's picture of the system's main world, its rim, its rings. */
  private wearOf(sys: GalaxySystemDef, b: OpenedBody): BodyWear | null {
    if (b.star) return null;
    const hit = systemBodyLook(b, b.ground);
    let pics = hit ? systemBodyPictures(hit) : null;
    const main = worldsOf(sys)[0]?.planet.id ?? null;
    // The system's main world wears its globe's own pictures where its look was baked for the galaxy and not for a system.
    if (!pics && b.ground && b.ground === main) {
      const at = this.globePlaces.get(sys.id);
      pics = at ? globePictures(at.place) : null;
    }
    const swg = !pics && b.ground && b.ground === main ? this.view.globeSwg(sys.id) : null;
    return { pics, swg, rim: systemBodyRim(b.kind, b.ground, hit?.look ?? null), rings: lookRingsOf(hit?.look ?? null), look: hit?.id ?? null };
  }

  /** The opened system shut: the galaxy back (`restore`: the view as it stood before it opened). */
  private closeSystem(restore: boolean): void {
    this.view.closeSystem(restore);
    if (this.backButton) this.backButton.hidden = true;
    if (this.bodyInfo) this.bodyInfo.hidden = true;
  }

  /**
   * A body of the opened system picked (or none, -1): its orbit and name lit, and the panel's line saying what it is, how it goes
   * round, and how lit its world sees it now; a world of the game's is brought into view on the panel, with its Travel and its
   * Hyperspace.
   */
  private showBody(i: number): void {
    const opened = this.view.systemOpen;
    const info = this.bodyInfo;
    if (!opened || !info) return;
    this.view.setPickedBody(i);
    if (!info.isConnected) this.infoEl.insertBefore(info, this.infoEl.children[2] ?? null);
    const b = i >= 0 ? opened.bodies[i] : null;
    info.replaceChildren();
    info.hidden = false;
    const p = document.createElement('p');
    p.className = 'square';
    if (!b) {
      p.textContent = opened.layout === 'clockwork'
        ? `${opened.name}: every body where its clockwork puts it now, as your Save to game applies it. Click a body.`
        : 'No star system applied for these worlds: they stand in a ring round their sun. Apply one in the space body viewer and Save to game.';
      info.appendChild(p);
      return;
    }
    const h = document.createElement('b');
    h.textContent = b.name;
    const parent = b.parent >= 0 ? opened.bodies[b.parent].name : '';
    const round = b.au > 0 && parent ? ` · ${b.au < 0.01 ? `${(b.au * 149.6).toFixed(2)} million km` : `${b.au.toFixed(2)} AU`} round ${parent}${b.periodDays > 0 ? `, once in ${b.periodDays < 2 ? `${(b.periodDays * 24).toFixed(1)} hours` : `${Math.round(b.periodDays)} days`}` : ''}` : '';
    // Its phase as the world the system is seen from sees it (the player's where he stands on one, else its first ground world).
    const lit = opened.litSeen[i];
    const from = opened.bodies.find((x) => x.here) ?? opened.bodies.find((x) => !!x.ground && viewerSkyOf(x.ground) === opened.world);
    const seen = lit >= 0 && !b.star && from ? ` · from ${from.name}: ${Math.round(lit * 100)}% lit` : '';
    p.append(h, ` ${b.kind}${round}${seen}`);
    info.appendChild(p);
    if (b.ground) {
      const block = this.infoEl.querySelector<HTMLElement>(`.galaxy-world[data-world="${b.ground}"]`);
      block?.scrollIntoView({ block: 'nearest' });
    }
  }

  // ---- The cards: the list this tab used to be, kept for reading and for the keyboard ----

  /**
   * The cards made again from the planet list as it stands (the race drawer's fourth wave): a world of yours made, changed or
   * taken out in play, and its places read again under its key.
   */
  refreshWorlds(): void {
    for (const p of PLANETS) if (p.ours) this.pois.delete(editKeyOf(p));
    this.cards.replaceChildren();
    this.buildCards();
  }

  private buildCards(): void {
    for (const p of PLANETS) {
      // The instances zone is reached only through a dungeon's own way in, never travelled to.
      if (p.instances) continue;
      const card = document.createElement('div');
      card.className = 'planet-card';
      card.dataset.id = p.id;
      const sky = `#${p.sky.top.toString(16).padStart(6, '0')}`;
      const ground = `#${p.palette.mid.toString(16).padStart(6, '0')}`;
      card.innerHTML = `
        <div class="globe" style="background: radial-gradient(circle at 35% 35%, ${sky} 0%, ${ground} 55%, var(--void) 100%)"></div>
        <div class="card-body">
          <h3>${p.name}</h3>
          <div class="tag">${p.tagline}</div>
          <p>${p.description}</p>
          <div class="meta">${p.space ? (planetBelow(p) ? 'Orbit · no gravity · flown in a ship' : 'Deep space · no gravity · flown in a ship') : `Gravity ${p.gravity} m/s² · ${p.creatures.name} country`}<span class="space-missing"></span></div>
          <div class="pois"></div>
        </div>`;
      card.addEventListener('click', () => {
        if (p.id !== this.currentId) this.onTravel(p);
      });
      this.cards.appendChild(card);
      void this.fillPois(p, card.querySelector('.pois')!);
    }
  }

  /** The List button: the cards in place of the picture, for reading and for the keyboard. */
  private toggleList(): void {
    const on = this.cards.hidden;
    this.cards.hidden = !on;
    this.mainEl.hidden = on;
    const hint = this.root.querySelector<HTMLElement>('.menu-hint');
    if (hint) hint.hidden = !on;
    this.listButton.classList.toggle('on', on);
  }

  /**
   * Places from the planet's converted pack; a click there teleports instead of travelling. A
   * planet split into zones gets one block per zone, headed by the zone itself.
   */
  private async fillPois(p: PlanetDef, holder: HTMLElement): Promise<void> {
    if (p.zones?.length) {
      for (const zone of p.zones) {
        const head = document.createElement('button');
        head.type = 'button';
        head.className = 'poi zone';
        head.textContent = zone.name;
        head.title = `zone of ${p.name}`;
        head.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onTravel(p, zone.id);
        });
        holder.appendChild(head);
        const body = document.createElement('div');
        holder.appendChild(body);
        // A world's places are kept under its edit key (`editKeyOf`): a copy of yours' are its own, never its source's.
        await this.fillPackPois(p, body, editKeyOf(p, zone.id), zone.id, true);
      }
      return;
    }
    await this.fillPackPois(p, holder, editKeyOf(p), undefined, false);
  }

  private async fillPackPois(p: PlanetDef, holder: HTMLElement, packId: string, zone: string | undefined, collapsedCities: boolean): Promise<void> {
    const pois = await this.loadPois(packId);
    if (!pois.length) return;
    const chip = (poi: Poi) => {
      const b = document.createElement('button');
      b.className = `poi ${poi.kind}`;
      b.type = 'button';
      b.textContent = poi.name;
      // The client's own description where the place has one, and where it has not, what it is and
      // where. A `title` is the browser's own tooltip: nothing is drawn and nothing is measured.
      b.title = poi.desc ? `${poi.desc}\n${poi.x.toFixed(0)}, ${poi.z.toFixed(0)}` : `${poi.kind} at ${poi.x.toFixed(0)}, ${poi.z.toFixed(0)}`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onTeleport(p, poi, zone);
      });
      return b;
    };
    const section = (label: string, list: Poi[], collapsed: boolean) => {
      if (!list.length) return;
      const title = document.createElement('button');
      title.type = 'button';
      title.className = 'pois-title';
      const body = document.createElement('div');
      body.className = 'pois-body';
      body.hidden = collapsed;
      const render = () => {
        title.textContent = `${body.hidden ? '▸' : '▾'} ${label} (${list.length})`;
      };
      title.addEventListener('click', (e) => {
        e.stopPropagation();
        body.hidden = !body.hidden;
        render();
      });
      render();
      for (const poi of list) body.appendChild(chip(poi));
      holder.appendChild(title);
      holder.appendChild(body);
    };
    const cities = pois.filter((x) => x.kind === 'city');
    const travel = pois.filter((x) => x.kind === 'starport' || x.kind === 'shuttleport');
    const places = pois.filter((x) => x.kind === 'place');
    const landmarks = pois.filter((x) => x.kind === 'landmark' || x.kind === 'region');
    const areas = pois.filter((x) => x.kind === 'area');
    section('Cities', cities, collapsedCities);
    section('Travel', travel, cities.length > 0 || collapsedCities);
    // The client's own named places stand ahead of the emulator's landmarks, and open on a world
    // with no cities (the lava world, the tree world's zones), where they are the only names there
    // are and the card would otherwise be headings and nothing else. A starport does not close it:
    // the tree world's main zone has one, and closing it there is exactly the case this is for.
    section('Places', places, cities.length > 0);
    section('Landmarks', landmarks, true);
    section('Regions', areas, true);
  }

  loadPois(planetId: string): Promise<Poi[]> {
    return this.loadPoisFile(planetId).then((f) => f.pois);
  }

  /**
   * A pack's `pois.json` whole: its places and the centre they are measured about (null where the file has none,
   * or could not be read). What a travel to a place on another world reads to work the place out in the game's
   * frame before that world is loaded (`App.teleport`, `placeFromPois`). Read once a session, shared with
   * `loadPois`. Only the rows of the world state that world stands in now (`inState`: Restuss's two sets of
   * ports, each named alike), filtered at each ask, since a state is taken at an arrival and the file is kept.
   */
  loadPoisFile(planetId: string): Promise<{ center: { x: number; z: number } | null; pois: Poi[] }> {
    return this.loadPoisRaw(planetId).then((f) => ({ center: f.center, pois: inState(f.pois) }));
  }

  /**
   * The same file as it stands, every state's rows: what the game keeps and filters again as states change. The world's own
   * places of ours (its locations file, Map-maker II's eighth wave) are merged in after the pack's (`mergeLocations`), and the
   * game's services and no-build rows ride beside them. A packless world's places are measured about (0, 0), its centre.
   */
  loadPoisRaw(planetId: string): Promise<PoisFile> {
    let p = this.pois.get(planetId);
    if (!p) {
      // A copy of yours' places are its own (its locations file, under its own id) over its source's centre alone: none of
      // the source's places, services or no-build rows (`placesPackOf`); every other world reads exactly what it read.
      const from = placesPackOf(planetId);
      const pack = from.centreOnly ? this.loadPackPlaces(from.pack).then((f) => ({ center: f.center, pois: [], services: [], noBuild: [] })) : this.loadPackPlaces(planetId);
      const locs = this.locationsOf(planetId);
      p = Promise.all([pack, locs]).then(([f, rows]) => this.mergedFile(planetId, f, rows));
      this.pois.set(planetId, p);
    }
    return p;
  }

  /** The pack's own places file alone, read once a session. */
  private loadPackPlaces(planetId: string): Promise<{ center: { x: number; z: number } | null; pois: Poi[]; services: ServiceRow[]; noBuild: GameNoBuild[] }> {
    let p = this.packPlaces.get(planetId);
    if (!p) {
      // Asked only of a ground world with a pack of its own (`packHolds`): every boot used to ask for eighteen that
      // cannot exist, the real-elevation worlds', the gallery's and every space zone's.
      p = packJson<{ pois?: Poi[]; services?: ServiceRow[]; noBuild?: GameNoBuild[] }>(planetId, 'pois.json', import.meta.env.BASE_URL, { probe: false })
        .then((data) => {
          if (!data) return { center: null, pois: [], services: [], noBuild: [] };
          return { center: poisCentreOf(data), pois: Array.isArray(data.pois) ? data.pois : [], services: Array.isArray(data.services) ? data.services : [], noBuild: Array.isArray(data.noBuild) ? data.noBuild : [] };
        })
        .catch(() => ({ center: null, pois: [], services: [], noBuild: [] }));
      this.packPlaces.set(planetId, p);
    }
    return p;
  }

  /** Each pack's own places file, read once a session; the merged file is made again from it when the places of ours change. */
  private readonly packPlaces = new Map<string, Promise<{ center: { x: number; z: number } | null; pois: Poi[]; services: ServiceRow[]; noBuild: GameNoBuild[] }>>();

  /** The merged file: the pack's places and ours, the packless centre (0, 0). */
  private mergedFile(planetId: string, f: { center: { x: number; z: number } | null; pois: Poi[]; services: ServiceRow[]; noBuild: GameNoBuild[] }, rows: LocationRow[]): PoisFile {
    const packless = PLANETS.some((p) => p.id === planetId && p.pack === false);
    return { center: f.center ?? (packless ? { x: 0, z: 0 } : null), pois: mergeLocations(f.pois, rows), services: f.services, noBuild: f.noBuild, locations: rows };
  }

  /**
   * A world's locations file (`public/placements/locations/<world>.json`), read as the other edit files are (a built game asks
   * only for one its own list ships; the dev server answers from the disk): its rows, none where there is no file or it does
   * not read (said on the console). A space zone's is in the game's frame and drawn nowhere this pass, so none is read.
   */
  private async locationsOf(planetId: string): Promise<LocationRow[]> {
    const def = PLANETS.find((p) => p.id === planetId || p.zones?.some((z) => z.pack === planetId));
    if (!def || def.space || def.instances) return [];
    const path = editFilePath('locations', planetId);
    try {
      const res = await fetchPublic(path, { cache: 'no-store' }, import.meta.env.BASE_URL);
      if (!res || !res.ok) return [];
      const type = res.headers.get('content-type') ?? '';
      if (!(type.includes('json') || type.includes('text/plain'))) return [];
      const text = await res.text();
      const read = readLocationsFile(text, planetId, 'ground');
      this.locInfo.set(planetId, { bytes: text.length, problem: read.problem });
      if (read.problem) console.warn(`places: public/${path} is not read (${read.problem})`);
      if (read.skipped.length) console.warn(`places: public/${path}: ${read.skipped.map((s) => `${s.id}: ${s.why}`).join('; ')}`);
      if (read.unknown.length) console.warn(`places: public/${path}: fields this build does not read: ${read.unknown.join(', ')}`);
      return read.problem ? [] : read.rows;
    } catch {
      return [];
    }
  }

  /** Each world's locations file as last read: its size and why it was not read (the world editor's Tools tab says them). */
  private readonly locInfo = new Map<string, { bytes: number | null; problem: string | null }>();
  locationsFileInfo(planetId: string): { bytes: number | null; problem: string | null } {
    return this.locInfo.get(planetId) ?? { bytes: null, problem: null };
  }

  /**
   * The places of ours of a world laid again (the world editor's write, the dev server's word: rows put by id and ids taken
   * out, `deleted`), the merged file made again from the pack's own as it was read, and its card's places drawn again. Answers
   * the merged file. Nothing is fetched.
   */
  async landLocations(planetId: string, put: readonly LocationRow[], deleted: readonly string[]): Promise<PoisFile> {
    const was = await this.loadPoisRaw(planetId);
    const rows = landedLocations(was.locations, put, deleted);
    const from = placesPackOf(planetId);
    const own = await this.loadPackPlaces(from.pack);
    const f = this.mergedFile(planetId, from.centreOnly ? { center: own.center, pois: [], services: [], noBuild: [] } : own, rows);
    this.pois.set(planetId, Promise.resolve(f));
    this.refreshCard(planetId);
    return f;
  }

  /** A world's card's places drawn again from the merged file (a place of ours landed). */
  private refreshCard(packId: string): void {
    for (const p of PLANETS) {
      if (p.id !== packId && !p.zones?.some((z) => z.pack === packId)) continue;
      const holder = this.cards.querySelector<HTMLElement>(`.planet-card[data-id="${p.id}"] .pois`);
      if (!holder) continue;
      holder.textContent = '';
      void this.fillPois(p, holder);
    }
  }

  /**
   * A world's own ground map picture, from its pack, with the ground the picture covers; null where
   * none is converted. The frame is what puts a city on it (`mapFrame`): the picture spans its width
   * both ways about its own middle, with the places' own coordinates already in that frame.
   */
  private groundMap(packId: string): Promise<{ url: string; frame: MapFrame } | null> {
    // The one loader every map shares (`mapImages.ts`): a thumbnail wants the address, not the pixels.
    return mapMeta(packId);
  }

  /**
   * The world's ground map on the panel with its cities and ports dotted on it, each dot the same
   * jump the chips below make. Every dot is placed as a share of the picture, so the picture's size
   * on the panel does not matter, and a place outside the ground the picture covers is left off.
   */
  private async addGroundMap(box: HTMLElement, after: HTMLElement, planet: PlanetDef, packId: string, zone: string | undefined): Promise<void> {
    const meta = await this.groundMap(packId);
    if (!meta || !box.isConnected) return;
    const wrap = document.createElement('div');
    wrap.className = 'ground-wrap';
    const img = document.createElement('img');
    img.className = 'ground';
    img.src = meta.url;
    img.alt = `${planet.name} from above`;
    wrap.appendChild(img);
    box.insertBefore(wrap, after.nextSibling);
    const pois = await this.loadPois(packId);
    if (!wrap.isConnected) return;
    const frame = meta.frame;
    // The cities and the ports, and on a world with no cities the client's own named places as well,
    // since there they are the names the world has: the lava world would be blank without them and
    // the tree world's main zone would be one starport among nine places it does not draw. A world
    // with cities is left as it was, or its thumbnail fills with dots.
    const dotted = pois.filter((p) => p.kind === 'city' || p.kind === 'starport' || p.kind === 'shuttleport');
    const withPlaces = pois.some((p) => p.kind === 'city') ? dotted : [...dotted, ...pois.filter((p) => p.kind === 'place')];
    for (const poi of withPlaces) {
      const travel = poi.kind === 'starport' || poi.kind === 'shuttleport';
      const left = mapShareX(frame, poi.x);
      const top = mapShareY(frame, poi.z);
      if (!(left >= 0 && left <= 1 && top >= 0 && top <= 1)) continue;
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = travel ? 'ground-dot travel' : 'ground-dot';
      dot.title = `${poi.name} · ${poi.kind}`;
      dot.style.left = `${(left * 100).toFixed(2)}%`;
      dot.style.top = `${(top * 100).toFixed(2)}%`;
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onTeleport(planet, poi, zone);
      });
      wrap.appendChild(dot);
    }
  }

  // ---- The picture: the mouse, the globes and the routes ----

  private bindMouse(): void {
    const c = this.catchLayer;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      this.dragging = e.button === 0;
      this.panning = e.button === 1 || e.button === 2;
      this.dragMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      c.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.dragging && !this.panning) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;
      if (this.dragging) this.view.orbit.turn(dx, dy);
      else {
        const perPixel = (2 * this.view.orbit.orbit.distance * Math.tan((50 * Math.PI) / 360)) / Math.max(1, this.viewHolder.clientHeight);
        const m = this.viewMatrix();
        this.view.orbit.pan(dx, dy, perPixel, m[0], m[1], m[2], m[4], m[5], m[6]);
      }
    });
    c.addEventListener('pointerup', (e) => {
      const clicked = this.dragging && !this.dragMoved;
      this.dragging = false;
      this.panning = false;
      if (!clicked) return;
      // Pass 2, wave 5 (maker M): inside an opened system a click picks one of its bodies.
      if (this.view.systemOpen) {
        this.showBody(this.view.pickBody(e.offsetX, e.offsetY, this.viewHolder.clientWidth || 1, this.viewHolder.clientHeight || 1));
        return;
      }
      const id = this.view.pickAt(e.offsetX, e.offsetY, this.viewHolder.clientWidth || 1, this.viewHolder.clientHeight || 1);
      // Whoever has borrowed the view gets first refusal on the pick: the travel terminal shows this
      // same galaxy and wants a click to mean "buy a ticket there", not "fill in the map's panel".
      if (this.onPick && this.onPick(id)) return;
      this.showSystem(id ? (drawnSystems().find((s) => s.id === id) ?? null) : null);
      // Pass 2, wave 5 (maker M): and a system picked opens.
      if (GPU.webgpu && this.picked) this.openSystem(this.picked);
    });
    c.addEventListener('pointercancel', () => {
      this.dragging = false;
      this.panning = false;
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.view.pointUnder(e.offsetX, e.offsetY, this.viewHolder.clientWidth || 1, this.viewHolder.clientHeight || 1, this.scratch);
      this.view.orbit.zoomToward(e.deltaY > 0 ? 1 : -1, this.scratch.x, this.scratch.y, this.scratch.z);
    }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      // Pass 2, wave 5 (maker M): inside an opened system a double click centres on a body.
      if (this.view.systemOpen) {
        const i = this.view.pickBody(e.offsetX, e.offsetY, this.viewHolder.clientWidth || 1, this.viewHolder.clientHeight || 1);
        const b = i >= 0 ? this.view.bodyPlace(i) : null;
        if (b) this.view.orbit.centreOn(b.x, b.y, b.z);
        return;
      }
      const id = this.view.pickAt(e.offsetX, e.offsetY, this.viewHolder.clientWidth || 1, this.viewHolder.clientHeight || 1);
      const at = id ? this.view.placeOf(id) : null;
      if (at) this.view.orbit.centreOn(at.x, at.y, at.z);
    });
  }

  /** The drawing camera's own right and up, for sliding the view; the view keeps them for us. */
  private viewMatrix(): ArrayLike<number> {
    return this.view.cameraMatrix;
  }

  /** The map window's canvas, moved into this tab while it shows: the game keeps one map renderer. */
  attachCanvas(canvas: HTMLElement): void {
    this.viewHolder.prepend(canvas);
  }

  /**
   * The holder the canvas and the labels live in, for a panel that borrows the whole view.
   *
   * It is the holder and not the bare canvas because the labels, the layer that catches the mouse
   * and the note are all children of it: moving the canvas alone would leave the names of the worlds
   * behind in the map window.
   */
  get holder(): HTMLElement {
    return this.viewHolder;
  }

  /** The holder put back where this window's own tabs look for it. */
  returnHolder(): void {
    this.mainEl.prepend(this.viewHolder);
  }

  /**
   * First refusal on a click, for whoever has borrowed the view. Returning true means "handled":
   * the map's own panel is left alone.
   */
  onPick: ((systemId: string | null) => boolean) | null = null;

  /** Which systems may be picked at all, or null for every one. Passed straight to the view. */
  setReachable(systems: ReadonlySet<string> | null): void {
    this.view.setReachable(systems);
  }

  /** Whether a system may be picked, for a borrower deciding what a click means. */
  canPick(systemId: string): boolean {
    return this.view.canPick(systemId);
  }

  /**
   * Fetch the globes and the routes without showing the window.
   *
   * A borrower needs this: the pictures and the route file are asked for once, from `show`, and a
   * view lent out before the map has ever been opened would otherwise be bare globes and no lines.
   */
  warmUp(): void {
    // Pass 2, wave 5 (maker M): a borrower (the travel terminal) is lent the galaxy, never an opened system.
    if (GPU.webgpu) this.closeSystem(false);
    this.askGlobes();
  }

  /**
   * One frame of the galaxy, with the map window's own renderer. The renderer is the space view's as
   * well, and each tab sizes it to its own holder on the frame it draws: the drawing buffer is the
   * only thing that changes, so moving between the tabs costs nothing but a resize.
   */
  drawView(renderer: THREE.WebGLRenderer): void {
    const w = this.viewHolder.clientWidth;
    const h = this.viewHolder.clientHeight;
    // The hidden test is only about this window's own tab. Lent out, the holder is somewhere else
    // altogether and this window is shut, so its own body being hidden says nothing -- the holder's
    // own box is what says whether there is anything to draw into, and it is zero when there is not.
    if (!w || !h || (this.mainEl.hidden && this.viewHolder.parentElement === this.mainEl)) return;
    const ratio = renderer.getPixelRatio();
    // Compared the way three sizes the buffer (it floors): compared rounded, a holder whose width times
    // 1.25 or 1.5 ends in more than a half set the size again on every frame, which throws the
    // buffer away each time.
    if (renderer.domElement.width !== Math.floor(w * ratio) || renderer.domElement.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
    this.view.draw(renderer, w, h);
  }

  /** Each system's globe: the picture its own orbit's pack carries, else its world's colour. Asked once. */
  private askGlobes(): void {
    if (this.globesAsked) return;
    this.globesAsked = true;
    for (const sys of drawnSystems()) {
      const worlds = worldsOf(sys);
      const first = worlds[0];
      if (!first) continue;
      const colour = first.planet.palette.mid;
      this.view.setGlobe(sys.id, colour, null);
      const zone = zoneFor(sys, first.planet);
      if (!zone) continue;
      void loadSpacePack(this.deps.baseUrl, zone).then((pack) => {
        const keys = [first.planet.id, sys.id, zone.replace(/^space_/, '')];
        // Pass 2, wave 4b (maker C): the globe's place in the viewer, and its look and rim where the game is on WebGPU.
        if (GPU.webgpu && pack?.planets?.length) {
          const place = globePlaceOf(zone, pack.planets, keys);
          const i = globePlanetIndex(pack.planets, keys);
          if (place && i >= 0) {
            this.globePlaces.set(sys.id, { place, appearance: pack.planets[i].appearance });
            this.lookGlobe(sys.id);
          }
        }
        const path = planetTextureOf(pack, keys);
        if (!path) return;
        this.textures.load(
          `${this.deps.baseUrl}assets-private/${zone}/${path}`,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            this.view.setGlobe(sys.id, colour, tex);
          },
          undefined,
          () => {},
        );
      });
    }
    void loadGalaxyFile(this.deps.baseUrl).then((file) => {
      const routes = systemRoutes(file);
      this.view.setRoutes(routes);
      this.noteEl.textContent = routes.length
        ? `${routes.length} shuttle routes, from the game's own fares`
        : 'No shuttle routes yet: npm run swg -- maps @SWG assets-private --retail-only';
    });
  }

  /**
   * Pass 2, wave 4b (maker C): a system's globe in its main world's look as this session's bakes hold it (`globePictures`, never
   * a bake) with its painted rim (`globeRim`), or SWG's picture with the rim; laid only when what it would wear has changed.
   */
  private lookGlobe(systemId: string): void {
    const at = this.globePlaces.get(systemId);
    if (!at) return;
    const pics = globePictures(at.place);
    const key = pics ? `${pics.look}:${pics.width}` : 'swg';
    if (this.globeWorn.get(systemId) === key) return;
    this.globeWorn.set(systemId, key);
    this.view.setGlobeLook(systemId, pics, globeRim(at.place, at.appearance));
  }

  // ---- The panel beside the map ----

  /** Pick a system (or nothing): the panel writes its worlds, and the view rings it. */
  private showSystem(sys: GalaxySystemDef | null): void {
    this.picked = sys;
    this.view.setPicked(sys?.id ?? null);
    const key = sys ? sys.id : '';
    if (this.pickedShown === key && sys) return;
    this.pickedShown = key;
    this.jumps = [];
    this.infoEl.replaceChildren();
    if (!sys) {
      const p = document.createElement('p');
      p.className = 'square';
      p.textContent = 'Click a system to see its worlds.';
      this.infoEl.appendChild(p);
      return;
    }
    const h = document.createElement('h3');
    h.textContent = sys.name;
    const square = document.createElement('p');
    square.className = 'square';
    const where = sys.grid ? `Grid ${sys.grid}` : 'Off the grid';
    const sure = sys.confidence === 'good' ? '' : sys.confidence === 'fair' ? ' · square not certain' : sys.confidence === 'ours' ? ' · placed by us' : ' · made up';
    square.textContent = `${where}${sure}${sys.note ? ` ${sys.note}` : ''}`;
    this.infoEl.append(h, square);
    for (const { def, planet } of worldsOf(sys)) {
      // (Row 23d) a world with no orbit of SWG's says so only while no zone of the owner's is its space.
      this.infoEl.appendChild(this.worldBlock(sys, noOrbitOf(def, planet), planet));
    }
    this.refresh();
  }

  /** One world on the panel: what it is, where to go on it, and the two ways to get there. */
  private worldBlock(sys: GalaxySystemDef, noOrbit: string | null, planet: PlanetDef): HTMLElement {
    const box = document.createElement('div');
    box.className = 'galaxy-world';
    // Pass 2, wave 5 (maker M): found by an opened system's body picked.
    if (GPU.webgpu) box.dataset.world = planet.id;
    const h = document.createElement('h4');
    h.textContent = planet.name;
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.textContent = planet.tagline;
    const desc = document.createElement('p');
    desc.textContent = planet.description;
    box.append(h, tag, desc);
    // The world's own ground map, small, with its cities and ports dotted on it, where its pack has
    // one. A world split into zones shows the first zone's map and jumps into that zone.
    if (!planet.space) {
      const zone = planet.zones?.length ? planet.zones[0].id : undefined;
      void this.addGroundMap(box, desc, planet, packIdOf(planet, zone), zone);
    }
    const actions = document.createElement('div');
    actions.className = 'galaxy-actions';
    const travel = document.createElement('button');
    travel.type = 'button';
    travel.textContent = planet.space ? 'Fly there' : 'Travel';
    travel.disabled = planet.id === this.currentId;
    travel.addEventListener('click', () => this.onTravel(planet));
    actions.appendChild(travel);
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.textContent = 'Hyperspace to orbit';
    const why = document.createElement('span');
    why.className = 'why';
    if (noOrbit) {
      jump.hidden = true;
      why.textContent = noOrbit;
    } else {
      jump.addEventListener('click', () => this.jumpTo(jump));
      this.jumps.push({ dest: null, button: jump, why });
      jump.disabled = true;
    }
    actions.append(jump, why);
    // Flying to a space zone the `space` command has not written would drop you into an empty zone
    // behind the loading screen. The card list carries this note too, but the cards are behind the
    // List button now, so the panel has to say it where the button to fly there is.
    if (planet.space) {
      const missing = document.createElement('span');
      missing.className = 'why';
      actions.appendChild(missing);
      void loadSpacePack(this.deps.baseUrl, planet.id).then((pack) => {
        if (pack || !missing.isConnected) return;
        missing.textContent = SPACE_UNCONVERTED;
      });
    }
    box.appendChild(actions);
    // The places on it: the same chips the card list shows, teleported to as they are there.
    const places = document.createElement('div');
    places.className = 'pois';
    box.appendChild(places);
    if (!planet.space) void this.fillPois(planet, places);
    // The jump's own destination, once the catalogue is in.
    if (!noOrbit) {
      const row = this.jumps[this.jumps.length - 1];
      void this.deps.catalogue().then((cat) => {
        this.catalogue = cat;
        row.dest = destinationFor(sys, planet, cat);
        this.refresh();
      }, () => {});
    }
    return box;
  }

  /** Press: the game starts the jump and closes the map, or hands the refusal back to the panel. */
  private jumpTo(button: HTMLButtonElement): void {
    const row = this.jumps.find((j) => j.button === button);
    if (!row?.dest) return;
    const why = this.deps.onHyperspace(row.dest);
    if (why !== null) row.why.textContent = why;
  }

  /** What changes while the ship flies on: whether each jump can be pressed, and why not. */
  private refresh(): void {
    if (this.root.classList.contains('hidden')) return;
    for (const row of this.jumps) {
      if (!row.dest) {
        row.button.disabled = true;
        const text = this.catalogue ? 'This system is not converted for hyperspace yet.' : 'reading the systems…';
        if (row.why.textContent !== text) row.why.textContent = text;
        continue;
      }
      let note: string | null;
      try {
        note = this.deps.piloting() ? this.deps.why(row.dest) : 'Only from a ship\'s controls in space.';
      } catch (err) {
        note = 'the jump is not available';
        console.warn('galaxy: why failed', err);
      }
      row.button.disabled = note !== null;
      const text = note ?? `to ${row.dest.name}`;
      if (row.why.textContent !== text) row.why.textContent = text;
    }
  }

  setCurrent(id: string, zone?: string): void {
    this.currentId = id;
    this.currentZone = zone;
    void this.currentZone;
    this.view.setCurrent(systemOf(id)?.id ?? null);
    this.cards.querySelectorAll<HTMLElement>('.planet-card').forEach((c) => {
      c.classList.toggle('current', c.dataset.id === id);
    });
    // A world travelled to while the panel is open: its Travel button is the one that changes.
    if (this.picked) {
      this.pickedShown = '';
      this.showSystem(this.picked);
    }
    // Pass 2, wave 5 (maker M): an opened system opened again from where the player now stands (who is here, what is baked).
    const open = this.view.systemOpen;
    if (open) {
      const sys = drawnSystems().find((s) => s.id === open.galaxyId);
      if (sys) this.openSystem(sys);
    }
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.askGlobes();
    // Pass 2, wave 4b (maker C): the globes whose looks a loading screen has baked since they were last laid.
    if (GPU.webgpu) for (const id of this.globePlaces.keys()) this.lookGlobe(id);
    // Pass 2, wave 5 (maker M): an opened system laid again where a loading screen has baked since it opened.
    if (GPU.webgpu && this.view.systemOpen && this.openedBakes !== MAP_LOOKS.at) {
      const open = this.view.systemOpen;
      const sys = drawnSystems().find((s) => s.id === open.galaxyId);
      if (sys) this.openSystem(sys);
    }
    this.attachDebug();
    this.markUnconverted();
    // The system flown in is the one picked, the first time the tab is opened on it.
    if (!this.picked) this.showSystem(systemOf(this.currentId));
    if (this.timer === null) this.timer = window.setInterval(() => this.refresh(), REFRESH_MS);
    this.refresh();
  }

  /**
   * `__debug.galaxy()`: where every system stands, what is drawn and what is picked, and the numbers we
   * invented for the layout and the view, which an object retunes live. The hook is added here rather
   * than where the rest of `__debug` is built, so nothing outside this file carries the galaxy's knobs.
   */
  private attachDebug(): void {
    const w = window as unknown as { __debug?: Record<string, unknown> };
    if (!w.__debug || w.__debug.galaxy) return;
    w.__debug.galaxy = (tune?: Partial<typeof GALAXY_TUNE> & Partial<typeof GALAXY_VIEW_TUNE> & { focus?: string; distance?: number; globes?: Partial<typeof GLOBE_TUNE>; system?: Partial<typeof SYSTEM_VIEW_TUNE>; open?: string | null; body?: string | number }) => {
      // Pass 2, wave 5 (maker M): the opened system's dials (`SYSTEM_VIEW_TUNE`, laid at the next opening), a system opened by its
      // id (`{ open: 'naboo' }`, `{ open: null }` shuts it) and a body picked in it by its name or index (`{ body: 'Rori' }`).
      if (tune && GPU.webgpu) {
        const st = tune.system;
        if (st && typeof st === 'object') {
          for (const k of Object.keys(SYSTEM_VIEW_TUNE) as (keyof typeof SYSTEM_VIEW_TUNE)[]) {
            const v = st[k];
            if (typeof v === 'number' && Number.isFinite(v) && v >= 0) SYSTEM_VIEW_TUNE[k] = v;
          }
        }
        if (tune.open === null) this.closeSystem(true);
        else if (typeof tune.open === 'string') {
          const sys = drawnSystems().find((s) => s.id === tune.open);
          if (sys) {
            this.showSystem(sys);
            this.openSystem(sys);
          }
        }
        const open = this.view.systemOpen;
        if (open && tune.body !== undefined) {
          const i = typeof tune.body === 'number' ? tune.body : open.bodies.findIndex((b) => b.name === tune.body || b.id === tune.body);
          this.showBody(i);
          // With a distance, the view centred on the body picked from there (the prover's close look; a double click's).
          const at = i >= 0 && typeof tune.distance === 'number' && tune.distance > 0 ? this.view.bodyPlace(i) : null;
          if (at) {
            this.view.orbit.centreOn(at.x, at.y, at.z);
            this.view.orbit.orbit.distance = tune.distance!;
          }
        }
        // How far the view looks down on an opened system (radians; 0 along its plane, where the disc behind reads as the band).
        if (open && typeof (tune as { pitch?: unknown }).pitch === 'number') this.view.orbit.orbit.pitch = (tune as { pitch: number }).pitch;
        if (tune.open !== undefined || tune.body !== undefined || tune.system) return { ...this.view.describe(), system: { ...SYSTEM_VIEW_TUNE } };
      }
      if (tune) {
        for (const k of Object.keys(GALAXY_TUNE) as (keyof typeof GALAXY_TUNE)[]) {
          const v = tune[k];
          if (typeof v === 'number' && Number.isFinite(v)) GALAXY_TUNE[k] = v;
        }
        for (const k of Object.keys(GALAXY_VIEW_TUNE) as (keyof typeof GALAXY_VIEW_TUNE)[]) {
          const v = tune[k];
          if (typeof v === 'number' && Number.isFinite(v)) GALAXY_VIEW_TUNE[k] = v;
        }
        // Pass 2, wave 4b (maker C): the globes' own dials (`GLOBE_TUNE`): the spin and the rim's strength live, the sizes at
        // the next layout; and a system centred at a distance (the prover's: `{ focus: 'naboo', distance: 60 }`).
        const gt = tune.globes;
        if (gt && typeof gt === 'object') {
          for (const k of Object.keys(GLOBE_TUNE) as (keyof typeof GLOBE_TUNE)[]) {
            const v = gt[k];
            if (typeof v === 'number' && Number.isFinite(v) && v >= 0) GLOBE_TUNE[k] = v;
          }
        }
        this.view.retune();
        if (typeof tune.focus === 'string') {
          const at = this.view.placeOf(tune.focus);
          if (at) this.view.orbit.centreOn(at.x, at.y, at.z);
        }
        if (typeof tune.distance === 'number' && tune.distance > 0) this.view.orbit.orbit.distance = tune.distance;
      }
      return { ...this.view.describe(), tune: { ...GALAXY_TUNE, ...GALAXY_VIEW_TUNE }, globes: { tune: { ...GLOBE_TUNE }, places: Object.fromEntries(this.globePlaces), worn: Object.fromEntries(this.globeWorn), baked: { ...MAP_LOOKS } }, ...(GPU.webgpu ? { system: { ...SYSTEM_VIEW_TUNE } } : {}) };
    };
  }

  /**
   * A space system with no pack at all (Kessel, Ord Mantell and Deep Space before the `space` run) would be travelled to
   * behind the loading screen into an empty zone: its card says so, with the command. `loadSpacePack` keeps a missing
   * pack for the session (asked again on every showing, each was a request that could only miss), so the note says a
   * conversion is seen after a reload; a pack from before hyperspace still flies and is not marked.
   */
  private markUnconverted(): void {
    for (const p of PLANETS) {
      if (!p.space) continue;
      const note = this.cards.querySelector<HTMLElement>(`.planet-card[data-id="${p.id}"] .space-missing`);
      if (!note) continue;
      void loadSpacePack(import.meta.env.BASE_URL, p.id).then((pack) => {
        const text = pack ? '' : ` · ${SPACE_UNCONVERTED}`;
        if (note.textContent !== text) note.textContent = text;
      });
    }
  }

  hide(): void {
    this.root.classList.add('hidden');
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}
