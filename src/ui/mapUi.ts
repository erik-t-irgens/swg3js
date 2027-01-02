// The map window (M): where you are. On a planet, the client's own map of it (the picture the
// game's planetary map showed) with its places marked and you on it, panned and zoomed with the
// mouse, an altitude under your mark when flying; in space, a three-axis picture of the zone's
// rocks, stations and ships round your own, turned, slid and zoomed with the mouse, its stations,
// hyperspace points, launch point, asteroid fields and nebulae drawn as layers that can be switched
// on and off, each with the client's own zone-map icon where the pack has it. The galaxy, to
// travel, is the window's second tab.
//
// Its other two tabs are lists rather than pictures (`mapTabs.ts`): the character's waypoints (Y) and
// the group (the full stop, and only while a server holds a group for this browser). Their pages are made
// by their own files (`waypointsUi.ts`, `groupUi.ts`) and handed to the window (`adoptBody`), which shows
// and hides them and says so. A list tab never touches the window's one WebGL canvas: it is not moved,
// sized or drawn into, and no frame loop runs while a list shows, so going to a list and back costs the
// pictures nothing. The window opens on whichever tab was used last, kept in local storage.
//
// The people you are grouped with are a layer of their own on both maps, switched on and off like the
// zone's own layers: a diamond and a name where each of them stands, the leader's larger and ringed.
// The layer is read from `groupMapFeed` (`spaceMapLayers.ts`), which is empty while there is no group
// and no server, and its box is not shown at all then — on a planet, where it is the only box there
// is, that means no layer bar either, so a game playing alone has exactly the map it has always had.
//
// The character's own waypoints are another such layer, read from `waypointMapFeed`: a diamond in the
// waypoint's own palette colour and its name where each one switched on stands, the tracked one ringed
// on the planet and larger in space. A right-click on the planet's map sets one where it fell, named for
// the place nearest it; its box shows only while there are any.
//
// A click never takes you anywhere: on either picture it opens the card of what it fell on (`mapSide.ts`,
// its words in `mapRules.ts`), and going there, being guided there and marking it are the card's buttons.
// The search box at the left finds by name and by what a thing is; `/` puts you in it. What you are guided
// to is joined to you by a dashed line on both pictures.
//
// The space view holds its own follow flag: it follows your ship until you slide the view, and F or
// the Follow button puts it back. Nothing three draws is made during a frame: every mark, shell,
// line, cone and label comes from a pool (`spaceMapLayers.ts`), grown to what a zone wants when its
// marks are read, and only moved after. The frame does still write a handful of strings, and only
// when what they say has changed: the readout, and a label whose name, layer or place in pixels is
// not the one it was placed at last.

import { closeWords } from './closeWords.ts';
import * as THREE from 'three';
import { COL, colourHex, colourMix, colourOf, onPaletteChange, type PaletteName } from '../core/palette.ts';
import type { GalaxyMap, Poi } from './galaxyMap';
import { distanceText, drawnAsLine, drawnAsShell, GROUP_MAP_TUNE, GroupLabels, GroupList, groupMapFeed, hasLayer, LABEL_MOVE, LABEL_TEXT, LAYERS, mapFrame, mapFromGameX, mapFromGameZ, mapFromScreenX, mapFromScreenY, MapView, marksOf, ObjectList, Pool, poolWants, screenFromMapX, screenFromMapY, ShipList, VIEW_TUNE, WAYPOINT_MAP_TUNE, WaypointList, waypointMapFeed, type GroupMark, type LayerId, type MapFrame, type MapMark, type MapPack, type ShipMark, type WaypointMark } from './spaceMapLayers.ts';
import { WAYPOINT_COLOURS } from '../story/waypoints.ts';
import { mapCopyAt, mapCopyPicture, mapPicture } from './mapImages.ts';
import { isListTab, recallTab, rememberTab, tabShown, type MapTab } from './mapTabs.ts';
import { SERVICE_LAYERS, SERVICE_TUNE, drawServiceMark, serviceColour, serviceLabel, serviceLayerOf, type ServiceLayer } from './serviceMarks.ts';
import { MapSide } from './mapSide.ts';
import { MINE, makeThing, placeKey, townAt, worldThings, type CardAct, type MapThing, type MapYou } from './mapRules.ts';
import { waypointWords } from './waypointHud.ts';
import type { ServiceRow } from './galaxyMap';

/** Where the player is and what is round them, read fresh every time the map draws. */
export interface MapSource {
  /** The world the player is on: its pack (for the map image and the places), its name, and whether it is a space zone. */
  here(): { packId: string; name: string; space: boolean };
  /** The player (or the ship they are in), in the game's coordinates: metres, heading in radians, and, when flying, the height over the ground. */
  player(): { x: number; y: number; z: number; heading: number; altitude: number | null };
  /** The pack's layout centre in the game's own coordinates (the snapshot's), which the map image and the places are in. */
  center(): { x: number; z: number } | null;
  pois(packId: string): Promise<Poi[]>;
  /** The zone's placed objects, in the game's coordinates: the rocks and the stations' hulls. Read once per zone, into the list the map owns. */
  objects(out: ObjectList): void;
  /** The ships about (and the player on foot), in any order, each named for the cursor, into the list the map owns. */
  ships(out: ShipList): void;
  /** The space zone's own pack (space.json), which the map's layers are read from; null on a planet and before it loads. */
  pack(): MapPack | null;
  /** Whether the player is at a ship's controls in space, so a place on the map can be jumped to. */
  piloting(): boolean;
  /** Open the System Map to jump, with the place picked on the map (`<zone>:<id>`) picked there. */
  onHyperspace(destination: string): void;
  /**
   * The place last picked on the System Map or here, by the jump's own key, '' for none; and one picked here. The two
   * windows show one pick. Optional: with nothing here each keeps its own.
   */
  pickedJump?(): string;
  onPickJump?(destination: string): void;
  /** The card's button for going to a place at once. */
  onTeleport(poi: Poi): void;
  /**
   * What is yours on this world, in the map's own frame: your waypoints and the jobs', the people in your group, what you
   * have parked and built, and the nearest trainer. Asked as the window opens and a few times a second after, never in a
   * frame. Optional: with nothing here the map knows the world's own places alone.
   */
  yours?(): MapThing[];
  /** What you are being guided to, and whether it is on this world; and a guide begun, or ended with null. */
  guide?(): { readonly thing: MapThing; readonly here: boolean; readonly worldName: string } | null;
  onGuide?(thing: MapThing | null): void;
  /** A waypoint wanted at a thing of the map; and why none can be set there now, or ''. */
  onMarkThing?(thing: MapThing): void;
  markWhy?(thing: MapThing): string;
  /** What to say when a search finds nothing. */
  nothingFound?(text: string): string;
  /**
   * The people you are grouped with, written into the list the map owns, in the game's coordinates.
   * Optional: with nothing here the map reads `groupMapFeed` instead, and with neither it draws no
   * group at all.
   */
  group?(out: GroupList): void;
  /** The character's waypoints, the same way: optional, and `waypointMapFeed` read in its place. */
  waypoints?(out: WaypointList): void;
  /**
   * A right-click on the planet's map: a waypoint wanted at that point of the map's own frame (the
   * snapshot's, which is the raw frame a planet's waypoints are kept in), with the name of the place
   * nearest it and how far it is past that place's own radius, in metres (Infinity with none). Optional:
   * with nothing here a right-click does nothing.
   */
  onMark?(x: number, z: number, near: string | null, metres: number): void;
  /**
   * Whether the Group tab is on offer: a server holds a group for this browser. Asked whenever the window
   * opens and whenever a tab is shown. Optional: with nothing here the tab is never offered.
   */
  groupTab?(): boolean;
  /**
   * The world's own services (Map-maker II's eighth wave: `pois.json`'s `services`, those standing in the world's state now),
   * in the map's own frame. Optional: with nothing here, or a pack converted before them, none is drawn and no switch shown.
   */
  services?(packId: string): Promise<ServiceRow[]>;
}

interface MapImage {
  image: CanvasImageSource;
  /** The ground the picture covers, in the map's own frame (`mapFrame`). */
  frame: MapFrame;
}

/** The frame drawn while no picture is converted: the planet-wide 16384 m about the origin, as a grid. */
const NO_PICTURE: MapFrame = mapFrame(null);

/** Ours: metres to the pixel the planet's map opens at when it is asked to show a point (`showAt`), or a thing is picked from a list. */
const FOCUS_SCALE = 4;
/** Ours: a town picked from a list is shown this many times its own reach across. */
const FOCUS_TOWN = 3;
/** Ours: how near the cursor a mark on the planet's map must be to be the one clicked, in pixels; a name is as good as its mark. */
const PICK_PX = 12;
/** Ours: names of places are written from this many metres to the pixel on. */
const LABELS_FROM = 20;
/** Ours: milliseconds between two looks at what is yours, and at how far the picked thing is. */
const LOOK_EVERY = 250;
/** Ours: the line of a guide on the planet's map, a dash and a gap in pixels. */
const GUIDE_DASH: number[] = [9, 7];
const NO_DASH: number[] = [];
const NOTHING: MapThing[] = [];

type Tab = MapTab;

/** A list tab's page, handed in from outside, and what it is told as it is shown and hidden. */
interface ListPage {
  readonly body: HTMLElement;
  shown: (on: boolean) => void;
}

/** A label from the pool, with the key of the mark it names and the pixels it was last placed at: a mark that has not moved writes nothing. */
type LabelEl = HTMLElement & { placedX?: number; placedY?: number; names?: string };

/** A place drawn no larger than this (metres) is a dot; larger ones get a ring of their own size. */
const POI_RING_MIN = 200;

/**
 * Invented: how big the space map draws what it shows, how easily it is clicked, and how often it
 * writes what changes slowly. Every number here is ours, tuned by eye against the zones' own
 * distances, and every one is live through
 * `__debug.spaceMap({ shipSize, pointSize, shipMin, pointMin, stationMin, stationScale, shellMin,
 * fieldOpacity, nebulaOpacity, pickPixels, pickLine, hoverMove, rockRetry, selectEvery })`; the
 * mouse's own numbers are `VIEW_TUNE` in `spaceMapLayers.ts`, tuned through the same call.
 */
const MARK_TUNE = {
  /** A ship's cone, as a share of the distance looked at, so it stays the same size on screen. */
  shipSize: 0.012,
  /** A hyperspace point's and the launch point's marker, the same way. */
  pointSize: 0.009,
  /** A ship's cone is never smaller than this many metres, so a close view still shows it. */
  shipMin: 12,
  /** A point's marker, the same way. */
  pointMin: 8,
  /** A station is drawn at its own size, but never smaller than this many metres. */
  stationMin: 80,
  /** How much of a station's own radius its mark is drawn at. */
  stationScale: 0.6,
  /** A field's or a nebula's shell is never smaller than this many metres. */
  shellMin: 50,
  /** How faint an asteroid field's shell is. */
  fieldOpacity: 0.16,
  /** How faint a nebula's shell is, over its own colour. */
  nebulaOpacity: 0.13,
  /** How near the cursor a mark's middle must be, in screen pixels, to be the one picked. */
  pickPixels: 12,
  /** A belt's line is picked within this share of the distance looked at (a few pixels' worth). */
  pickLine: 0.008,
  /** A rock is picked within this share of the distance looked at. */
  pickRock: 0.008,
  /** The cursor is asked again when the camera has moved this share of the distance looked at. */
  hoverMove: 0.002,
  /** Frames between tries at reading a zone's placed objects while none have arrived. */
  rockRetry: 30,
  /** Frames between looks at what stands under a still cursor while the picture moves. */
  selectEvery: 15,
};

/** Invented: how many marks the map will name at once (the labels are HTML, made once and moved). */
const LABEL_POOL = 48;

/**
 * Invented: a spline field is drawn through at most this many control points. None read has more
 * than a dozen, so this is only a cap on what a line's buffer must hold.
 */
const SPLINE_POINTS = 64;

/**
 * Invented: the picture the marks stand in, read once when the map is built and therefore not live.
 * The grid is a little wider than a zone's own reach, a square every 500 m, and the axes are drawn
 * long enough to read against it; a shell is a sphere of this many segments, which is as coarse as
 * a wireframe can be before it stops reading as a ball.
 */
const MAP_BUILD = { gridSize: 24000, gridSquares: 48, axes: 1500, shellSegments: 16, shellRings: 10 };

/**
 * The map window's canvases' pixels per CSS pixel: the screen's own (1.25 and 1.5 at Windows' 125% and
 * 150%), capped at 2 as it always was. Both canvases compare their buffer with their box times this on
 * every frame they draw, so a window made bigger or smaller, or carried to another screen, is drawn at
 * its new size on the very frame it is laid out at it.
 */
function mapPixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

/** The layers that are on when the map is first opened. */
const LAYERS_ON: readonly LayerId[] = ['stations', 'points', 'launch', 'fields', 'nebulae', 'ships', 'group', 'waypoints'];

/**
 * The palette colour each layer is drawn and named in (the interface rewrite's second wave, item 11: they were seven
 * colours of the map's own, and a colour theme now reaches them). The nearest of the eighteen by look and by meaning:
 * a station keeps its amber (`component`, the very value it had), a hyperspace point its green (`good`, from a paler
 * one), the launch point white's `ink`, a field its grey (`muted`), a ship its cyan (`accent`); a nebula, violet
 * before, takes the pool's blue (`pool`) and the group, a rose before, takes `armour`, the palette having no violet or
 * rose. Your own hull and the planet map's arrow, an orange of their own before, are `chassis` (`MAP_YOU`), which the
 * themes' check keeps apart from a station's colour. A waypoint wears its own palette colour; the layer's is only the
 * one its box is named in.
 */
const LAYER_PALETTE: Record<LayerId, PaletteName> = { stations: 'component', points: 'good', launch: 'ink', fields: 'muted', nebulae: 'pool', ships: 'accent', group: 'armour', waypoints: 'accent' };
/** The same as CSS has it, for the labels over the canvas: a `var(--…)`, so a theme switched reaches them with no write. */
const LAYER_CSS = Object.fromEntries(Object.entries(LAYER_PALETTE).map(([k, v]) => [k, `var(--${v})`])) as Record<LayerId, string>;
/** Your own mark on both views: the hull in space and its fall line, the arrow on a planet's map, and its height's words. */
const MAP_YOU: PaletteName = 'chassis';
/** How far the space view's faint grid lines sit from `void` toward the pool's blue (its middle lines are `pool` itself). */
const GRID_FAINT = 0.4;

/** A waypoint's palette name as an index the canvas draws with: an unknown name reads as `accent`. */
function waypointCol(name: string): number {
  return COL[name as PaletteName] ?? COL.accent;
}

/** The space view's own styles, added once so nothing outside this file has to carry them. */
const SPACE_MAP_CSS = `
/* The bar takes no clicks of its own: on a planet the map under it is dragged, wheeled and clicked,
   and the bar's own corner must not swallow a place. Its boxes and its button take theirs. It stands
   under the search box, in that column (mapSide.ts). */
.map-layers { flex: 0 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; font-size: 11px; color: var(--text); background: color-mix(in srgb, var(--void) 72%, transparent); border: 1px solid var(--panel-border); border-radius: 6px; pointer-events: none; }
.map-layers[hidden] { display: none; }
.map-layers label { display: flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap; pointer-events: auto; }
/* A box with nothing behind it is taken out of the bar: the rule above would otherwise lay out a
   hidden label anyway, since a display of its own beats the browser's own rule for [hidden]. */
.map-layers label[hidden], .map-layers .follow[hidden] { display: none; }
.map-layers .follow { margin-top: 5px; pointer-events: auto; padding: 3px 8px; font-size: 11px; background: color-mix(in srgb, var(--pool) 35%, transparent); color: var(--text); border: 1px solid var(--accent); border-radius: 4px; cursor: pointer; }
.map-layers .follow.on { background: color-mix(in srgb, var(--pool) 70%, transparent); }
.map-labels { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.map-labels[hidden] { display: none; }
/* Every element of a window takes the mouse unless it says it does not (style.css, .overlay *), and a name that took it kept every
   click, drag and turn of the wheel from the picture under it, which knows what each name stands for (namesAt). */
.map-labels .map-label, .map-labels .map-label * { pointer-events: none; }
.map-label { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 4px; padding: 1px 5px 1px 3px; font-size: 11px; color: var(--text); text-shadow: 0 1px 2px var(--void); white-space: nowrap; }
.map-label[hidden] { display: none; }
.map-label i { display: block; width: 14px; height: 14px; background: no-repeat center / contain; border-radius: 2px; }
.map-label i.plain { width: 6px; height: 6px; margin: 0 4px; background: currentColor; }
/* A waypoint's own mark beside its name: a diamond of ours in the waypoint's colour, never the client's icon. */
.map-label i.wp { width: 7px; height: 7px; margin: 0 4px; background: currentColor; transform: rotate(45deg); border-radius: 1px; }
`;

/** What the names on the map are set in: the display's own letters, a little larger, while the windows are glass. */
function nameFont(strong = false): string {
  const glass = typeof document !== 'undefined' && !!document.documentElement?.classList?.contains('rim');
  if (glass) return `${strong ? 600 : 500} 13px "Chakra Petch", system-ui, sans-serif`;
  return `${strong ? 'bold ' : ''}11px system-ui, sans-serif`;
}

export class MapUi {
  readonly root: HTMLElement;
  /** The galaxy tab's view, and where the player is: written out rather than as parameter properties, so a node test can build the window. */
  readonly galaxy: GalaxyMap;
  private readonly source: MapSource;
  private tab: Tab = 'here';
  /** The tab used last, which a plain opening opens on; read from storage when the window is built. */
  private lastTab: Tab = 'here';
  private readonly hereBody: HTMLElement;
  /** The two list tabs' bodies, and the page each holds once one has been handed in. */
  private readonly listBodies: Record<'waypoints' | 'group', HTMLElement>;
  private readonly lists: Partial<Record<'waypoints' | 'group', ListPage>> = {};
  /** The list tab whose page has been told it is showing, or null: told once each way, never twice. */
  private listOn: 'waypoints' | 'group' | null = null;
  private readonly groupButton: HTMLElement;
  private readonly closeButton: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly canvas2d = document.createElement('canvas');
  private readonly canvas3d = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private image: MapImage | null = null;
  /**
   * A point of the map's own frame to open on (`showAt`), held until the world's picture has answered --
   * arrived, or turned out not to exist -- and let go by the first fit made after that.
   */
  private focus: { x: number; z: number; scale: number } | null = null;
  private imageFor = '';
  /** Which copy of a zone of copies the picture is (`mapCopyAt`), -1 for the world's own picture. */
  private imageCopy = -1;
  /**
   * Whether the picture asked for `imageFor` has answered, with a picture or with none. A world with no
   * picture answers null and never sets `image`, so `image` alone cannot say the wait is over.
   */
  private imageDone = false;
  private pois: Poi[] = [];
  private poisFor = '';
  /** The world's services (Map-maker II's eighth wave) and the pack they were asked for, and which of their two switches are on. */
  private services: ServiceRow[] = [];
  private servicesFor = '';
  private readonly serviceBoxes = new Map<ServiceLayer, HTMLElement>();
  /** Told when a services switch moves (the minimap draws the same switches). */
  onServicesSwitched: (() => void) | null = null;
  /** What the last planet frame drew of the services, for the console. */
  readonly servicesDrawn = { services: 0, terminals: 0 };
  private frame = 0;
  private raf = 0;
  /** The 2D view: metres per screen pixel, and the map point (SWG metres) at the canvas centre. */
  private scale = 0;
  private readonly look = { x: 0, z: 0 };
  private followed = false;
  private dragging = false;
  private dragMoved = false;
  private lastX = 0;
  private lastY = 0;
  /** The 3D view. */
  private renderer3d: THREE.WebGLRenderer | null = null;
  private readonly scene3d = new THREE.Scene();
  private readonly camera3d = new THREE.PerspectiveCamera(50, 16 / 9, 1, 60000);
  /** Where the space view looks and whether it follows the ship: its own flag, never the 2D map's. */
  private readonly view = new MapView();
  private rocks: THREE.Points | null = null;
  /** The marks, in three groups so the cursor can be asked what it rests on without walking the scene. */
  private readonly markGroup = new THREE.Group();
  private readonly shellGroup = new THREE.Group();
  private readonly shipMarks = new THREE.Group();
  private readonly splineGroup = new THREE.Group();
  /** The group's members, apart from the zone's own marks: nothing picks a person out of the pack. */
  private readonly groupMarks = new THREE.Group();
  /** The groups a pick asks, in the order it asks them, so asking makes no array. */
  private readonly pickGroups: THREE.Group[] = [];
  private readonly drop: THREE.Line;
  private objectsFor = '';
  private objectCount = 0;
  private panning3d = false;
  /** What the cursor is over in the space view, named beside it. */
  private readonly tip = document.createElement('div');
  private readonly raycaster = new THREE.Raycaster();
  private readonly hover = { x: -1, y: -1 };
  /** True while the cursor has moved since the last time the map asked what is under it. */
  private hoverMoved = false;
  /** Where the camera stood when the cursor was last asked: it moves under a still cursor while the view follows. */
  private readonly hoverCam = new THREE.Vector3();
  // The zone's marks, read from its pack once per zone, and what is picked out of them.
  private marks: MapMark[] = [];
  private marksFor = '';
  /** False while the zone's pack has given no station: the placed hulls stand in for them meanwhile. */
  private hasStationMark = false;
  /** The pack the marks were read from: a zone's pack arrives after the zone does, and never changes after. */
  private packSeen: MapPack | null = null;
  private selected: MapMark | null = null;
  /** The search, the card and the guide's line beside the picture, and everything they can name: the world's own, and yours. */
  private readonly side: MapSide;
  private things: MapThing[] = NOTHING;
  private ofWorld: MapThing[] = NOTHING;
  private ofWorldFrom: { pois: Poi[]; services: ServiceRow[] } | null = null;
  private ofZone: MapThing[] = NOTHING;
  private mine: MapThing[] = NOTHING;
  private lookedAt = -Infinity;
  /** Where you are in the map's frame: one record, refilled. */
  private readonly you: MapYou = { x: 0, y: 0, z: 0, space: false };
  /** The keys of everything that lay under the last click, the picked one first: its card names the others. */
  private under: string[] = [];
  /** A thing to open the card of as soon as it is known (`pickKey`), and whether the System Map's pick is still to be taken. */
  private wantKey = '';
  private takeJump = false;
  /** The dashed line to what you are guided to, in space. */
  private readonly guideLine: THREE.Line;
  private readonly layersOn = new Set<LayerId>(LAYERS_ON);
  // The lists the game fills each frame, and the pools that draw them.
  private readonly shipList = new ShipList();
  private readonly objectList = new ObjectList();
  private markPool!: Pool<THREE.Mesh>;
  private shellPool!: Pool<THREE.Mesh>;
  private shipPool!: Pool<THREE.Mesh>;
  private splinePool!: Pool<THREE.Line>;
  private labelPool!: Pool<HTMLElement>;
  // The group: read once a frame into the list the map owns, drawn by both views from that one read.
  private readonly groupList = new GroupList();
  private readonly groupLabels = new GroupLabels();
  private groupPool!: Pool<THREE.Mesh>;
  private groupLabelPool!: Pool<HTMLElement>;
  /** What the last frame of each view drew of the group, for `__debug.mapGroup()`. */
  private readonly groupDrawn = { planet: 0, space: 0 };
  // The waypoints: read once a frame into the list the map owns, drawn by both views from that one read.
  private readonly waypointList = new WaypointList();
  private readonly waypointLabels = new GroupLabels();
  private waypointPool!: Pool<THREE.Mesh>;
  private waypointLabelPool!: Pool<HTMLElement>;
  /** One solid look per waypoint colour, made once: a mark is handed the one its colour names. */
  private readonly waypointMaterials = new Map<string, THREE.MeshBasicMaterial>();
  /** The colour each space label was last written in, by pool slot, so a still map writes nothing. */
  private readonly waypointLabelColours: string[] = [];
  /** What the last frame of each view drew of the waypoints, for `__debug.spaceMap()`. */
  private readonly waypointDrawn = { planet: 0, space: 0 };
  /** The layer bar's boxes, so one can be taken out of it while there is nothing behind it. */
  private readonly layerBoxes = new Map<LayerId, HTMLElement>();
  /** The made-up group the console can stand to look at the layer with one browser; 0 is none. */
  private testGroup = 0;
  private testFill: ((out: GroupList) => void) | null = null;
  private readonly testNames: string[] = [];
  /** The marks' own looks: one material a layer, made once, and each layer's colour as three takes it (`repaint`). */
  private readonly markMaterials = new Map<LayerId, THREE.MeshBasicMaterial>();
  private readonly layerHex = {} as Record<LayerId, number>;
  private readonly shipMine = new THREE.MeshBasicMaterial({ color: colourHex(MAP_YOU) });
  private readonly shipOther = new THREE.MeshBasicMaterial({ color: colourHex('accent') });
  /** The group's members' one material, and the space view's grid (rebuilt on a theme switched: its colours are its vertices'). */
  private memberMaterial: THREE.MeshBasicMaterial | null = null;
  private grid: THREE.GridHelper | null = null;
  /** The layer bar, the labels over the canvas, and the panel for what is picked. */
  private readonly layerBar = document.createElement('div');
  private readonly labelLayer = document.createElement('div');
  private followButton!: HTMLButtonElement;
  /** Each layer's zone-map icon as a CSS background, '' while it is still loading or the pack has none. */
  private readonly icons = new Map<LayerId, string>();
  /** Scratch, so projecting a mark to the screen and casting a ray through the cursor allocate nothing. */
  private readonly scratch = new THREE.Vector3();
  private readonly scratchNdc = new THREE.Vector2();
  /** What the space view's readout last said, part by part, so a frame that says the same writes nothing. */
  private readonly said = { name: '', x: 0, y: 0, z: 0, heading: 0, objects: -1, follow: false };

  constructor(parent: HTMLElement, galaxy: GalaxyMap, source: MapSource) {
    this.galaxy = galaxy;
    this.source = source;
    this.root = document.createElement('div');
    this.root.id = 'worldmap';
    this.root.className = 'overlay hidden';
    // The Group button is hidden until a group is on offer. The close button's key and each tab's title
    // are written from the bindings (`setKeys`), so a rebind reaches them.
    this.root.innerHTML = `
      <div class="map-panel">
        <div class="map-header">
          <h2>Map</h2>
          <div class="tabs"><button class="tab on" data-tab="here">Here</button><button class="tab" data-tab="galaxy">Galaxy</button><button class="tab" data-tab="waypoints">Waypoints</button><button class="tab" data-tab="group" hidden>Group</button></div>
          <span class="map-readout"></span>
          <button class="close">Close <b>M</b></button>
        </div>
        <div class="map-body here"></div>
        <div class="map-body list waypoints" hidden></div>
        <div class="map-body list group" hidden></div>
      </div>`;
    parent.appendChild(this.root);
    const panel = this.root.querySelector<HTMLElement>('.map-panel')!;
    this.hereBody = this.root.querySelector<HTMLElement>('.map-body.here')!;
    this.listBodies = { waypoints: this.root.querySelector<HTMLElement>('.map-body.list.waypoints')!, group: this.root.querySelector<HTMLElement>('.map-body.list.group')! };
    this.groupButton = this.root.querySelector<HTMLElement>('.tabs .tab[data-tab="group"]')!;
    this.closeButton = this.root.querySelector<HTMLElement>('.close')!;
    this.readout = this.root.querySelector<HTMLElement>('.map-readout')!;
    this.lastTab = recallTab() ?? 'here';
    this.canvas2d.className = 'map2d';
    this.canvas3d.className = 'map3d';
    this.tip.className = 'map-tip';
    this.tip.hidden = true;
    this.hereBody.appendChild(this.canvas2d);
    this.hereBody.appendChild(this.canvas3d);
    this.labelLayer.className = 'map-labels';
    this.labelLayer.hidden = true;
    this.hereBody.appendChild(this.labelLayer);
    this.side = new MapSide(this.hereBody, {
      things: () => this.things,
      you: () => this.youNow(),
      ask: (t) => ({ guiding: this.source.guide?.()?.thing.key ?? '', markWhy: this.source.onMarkThing ? (this.source.markWhy?.(t) ?? '') : 'No waypoint can be set here.', travel: !this.you.space && t.key.startsWith('place:'), jumpWhy: this.source.piloting() ? '' : 'Only from a ship’s controls.', also: this.underClick(t) }),
      onPick: (t, look) => this.pick(t, look),
      onAct: (act, t) => this.act(act, t),
      nothing: (text) => this.source.nothingFound?.(text) ?? 'Nothing here is called that.',
    });
    this.side.onStop = () => this.act('stop', null);
    this.buildLayerBar();
    this.hereBody.appendChild(this.tip);
    this.ctx = this.canvas2d.getContext('2d')!;
    // The galaxy tab's body, made by the galaxy map into the panel. The 3D canvas is shared with the
    // space view and moved between the two bodies as the tabs change, so the window keeps one
    // renderer and the game one map context; the galaxy takes the mouse through a layer of its own
    // over the canvas, so the space view's own listeners never see a galaxy drag.
    galaxy.root.remove();
    panel.appendChild(galaxy.root);
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.tabs .tab')) b.addEventListener('click', () => this.showTab(b.dataset.tab as Tab));
    this.closeButton.addEventListener('click', () => this.onClose());
    this.bind2d();
    this.bind3d();
    const drop = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    // A dashed line needs the distance along it at each end. `computeLineDistances` builds a new
    // attribute every time it is called, which a frame must not do, so the attribute is made here
    // and the far end's distance is written straight into it each frame.
    drop.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(2), 1));
    this.drop = new THREE.Line(drop, new THREE.LineDashedMaterial({ color: colourHex(MAP_YOU), dashSize: 40, gapSize: 25 }));
    const way = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    way.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(2), 1));
    this.guideLine = new THREE.Line(way, new THREE.LineDashedMaterial({ color: colourHex('component'), dashSize: 40, gapSize: 25 }));
    this.guideLine.frustumCulled = false;
    this.guideLine.visible = false;
    this.scene3d.add(this.markGroup, this.shellGroup, this.splineGroup, this.shipMarks, this.groupMarks, this.drop, this.guideLine);
    this.pickGroups.push(this.markGroup, this.shellGroup, this.splineGroup);
    this.buildGrid();
    this.scene3d.add(new THREE.AxesHelper(MAP_BUILD.axes));
    for (const layer of LAYERS) this.layerHex[layer.id] = colourHex(LAYER_PALETTE[layer.id]);
    this.buildPools();
    // A colour theme switched (item 11): every colour this view keeps of its own is read again. Never in a frame.
    onPaletteChange(() => this.repaint());
    // `/` puts you in the search box, from any tab; F follows the ship again. The window has the mouse while
    // the map is open, so the game reads no key of its own meanwhile; F does nothing unless the space view is
    // the one showing. Neither is heard while something is being typed.
    window.addEventListener('keydown', (e) => {
      if (!this.open) return;
      const at = e.target as HTMLElement | null;
      if (at && (at.tagName === 'INPUT' || at.tagName === 'TEXTAREA')) return;
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (this.tab !== 'here') this.showTab('here');
        this.side.focusBox();
        e.preventDefault();
        return;
      }
      if (e.code !== 'KeyF' || this.tab !== 'here' || this.canvas3d.hidden) return;
      this.view.followShip();
      e.preventDefault();
    });
  }

  /** The layer boxes and the Follow button, made once. */
  private buildLayerBar(): void {
    // The space view's own styles live with the view rather than in the sheet every other panel shares.
    if (!document.getElementById('space-map-style')) {
      const style = document.createElement('style');
      style.id = 'space-map-style';
      style.textContent = SPACE_MAP_CSS;
      document.head.appendChild(style);
    }
    this.layerBar.className = 'map-layers';
    this.layerBar.hidden = true;
    const row = (words: string, on: boolean, moved: (on: boolean) => void): HTMLElement => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = on;
      box.addEventListener('change', () => {
        // A box that keeps the focus is an input being typed into as far as every key is concerned, the map's and the game's.
        box.blur();
        moved(box.checked);
      });
      label.appendChild(box);
      label.appendChild(document.createTextNode(words));
      this.layerBar.appendChild(label);
      return label;
    };
    for (const layer of LAYERS) {
      const label = row(layer.label, this.layersOn.has(layer.id), (on) => {
        if (on) this.layersOn.add(layer.id);
        else this.layersOn.delete(layer.id);
        if (this.selected && !this.layersOn.has(this.selected.layer)) this.pick(null, false);
      });
      this.layerBoxes.set(layer.id, label);
      // A layer the client never drew (the group) has no zone-map icon to ask a pack for.
      if (layer.icon) void this.loadIcon(layer.id, layer.icon);
    }
    // The game's own services on a planet (Map-maker II's eighth wave): two switches of their own, shown only while the world
    // has any, each mark ours (`serviceMarks.ts`).
    for (const layer of SERVICE_LAYERS) {
      const label = row(layer.label, SERVICE_TUNE[layer.id], (on) => this.setServiceLayer(layer.id, on));
      label.hidden = true;
      this.serviceBoxes.set(layer.id, label);
    }
    this.followButton = document.createElement('button');
    this.followButton.className = 'follow on';
    this.followButton.textContent = 'Follow (F)';
    this.followButton.addEventListener('click', () => this.view.followShip());
    this.layerBar.appendChild(this.followButton);
    this.side.left.appendChild(this.layerBar);
  }

  // ---- What is picked, found and guided to. ----

  /** Where you are, in the map's frame, into the one record. */
  private youNow(): MapYou {
    const p = this.source.player();
    const y = this.you;
    y.space = this.source.here().space;
    if (y.space) {
      y.x = p.x;
      y.z = p.z;
    } else {
      const c = this.source.center();
      y.x = mapFromGameX(c ? c.x : 0, p.x);
      y.z = mapFromGameZ(c ? c.z : 0, p.z);
    }
    y.y = p.y;
    return y;
  }

  /** What the search and the cards know, looked at again every `LOOK_EVERY`: what is yours, how far off things are, and the guide. */
  private stepSide(space: boolean): void {
    const now = performance.now();
    if (now - this.lookedAt < LOOK_EVERY) return;
    this.lookedAt = now;
    this.you.space = space;
    if (!space && (this.ofWorldFrom?.pois !== this.pois || this.ofWorldFrom?.services !== this.services)) {
      this.ofWorldFrom = { pois: this.pois, services: this.services };
      this.ofWorld = worldThings(this.pois, this.services);
    }
    this.mine = this.source.yours?.() ?? NOTHING;
    this.things = [...(space ? this.ofZone : this.ofWorld), ...this.mine];
    if (this.wantKey) {
      const t = this.things.find((x) => x.key === this.wantKey);
      if (t) {
        this.wantKey = '';
        this.side.show(t);
      }
    }
    this.side.refresh();
    const g = this.source.guide?.() ?? null;
    if (!g) this.side.guide('');
    else {
      const t = g.here ? this.live(g.thing) : g.thing;
      const you = this.youNow();
      const d = g.here && !t.elsewhere ? waypointWords(Math.hypot(t.x - you.x, space && Number.isFinite(t.y) ? t.y - you.y : 0, t.z - you.z)) : '';
      this.side.guide(g.here ? `Guiding you to ${t.name}${d ? `, ${d}` : ''}` : `Guiding you to ${t.name}, on ${g.worldName}`);
    }
  }

  /** A thing as it was last seen: somebody in the group walks on under the open map. */
  private live(t: MapThing): MapThing {
    for (let i = 0; i < this.mine.length; i++) if (this.mine[i].key === t.key) return this.mine[i];
    return t;
  }

  /** Look at everything afresh on the next frame: something was begun, ended or set. */
  lookAgain(): void {
    this.lookedAt = -Infinity;
  }

  /** Open the card of a thing by its key, as soon as the map knows it (a waypoint shown from its list). */
  pickKey(key: string): void {
    this.wantKey = key;
    this.lookAgain();
  }

  /** What lay under the last click, as it stands now, for the card of any of it. */
  private underClick(t: MapThing): readonly MapThing[] {
    if (this.under.length < 2 || !this.under.includes(t.key)) return NOTHING;
    const out: MapThing[] = [];
    for (const key of this.under) {
      const o = this.things.find((x) => x.key === key);
      if (o) out.push(o);
    }
    return out;
  }

  /** A click on either picture: the card of the first of what it fell on, which names the rest. */
  private clicked(on: readonly MapThing[]): void {
    this.under = on.map((t) => t.key);
    this.pick(on[0] ?? null, false);
  }

  /** A thing picked, or none: its card beside the picture, and, where it was picked from a list, the picture brought to it. */
  private pick(t: MapThing | null, look: boolean): void {
    if (look) this.under = [];
    this.selected = t && this.you.space ? (this.marks.find((m) => m.key === t.key) ?? null) : null;
    this.side.show(t);
    if (this.you.space) this.source.onPickJump?.(t?.jump ?? '');
    if (!t || !look || t.elsewhere) return;
    if (this.you.space) {
      this.view.centreOn(t.x, Number.isFinite(t.y) ? t.y : 0, t.z);
      return;
    }
    const side = Math.min(this.canvas2d.clientWidth || 900, this.canvas2d.clientHeight || 560);
    const wide = t.kind === 'town' || t.kind === 'area' ? (t.r * FOCUS_TOWN) / side : 0;
    this.focus = { x: t.x, z: t.z, scale: Math.max(FOCUS_SCALE, wide) };
    this.followed = false;
  }

  /** A button of a card, or of the guide's line. */
  private act(act: CardAct, t: MapThing | null): void {
    if (act === 'stop') this.source.onGuide?.(null);
    else if (!t) return;
    else if (act === 'guide') this.source.onGuide?.(t);
    else if (act === 'mark') this.source.onMarkThing?.(t);
    else if (act === 'list') this.showTab('waypoints');
    else if (act === 'centre') this.view.centreOn(t.x, t.y, t.z);
    else if (act === 'jump') {
      if (t.jump && this.source.piloting()) this.source.onHyperspace(t.jump);
    } else if (act === 'travel') {
      const poi = this.pois.find((p) => placeKey(p) === t.key);
      if (poi) this.source.onTeleport(poi);
    }
    this.lookAgain();
  }

  /**
   * The zone-map icon a layer is drawn with, from the pack the `space` command writes. A pack
   * converted before the icons (and a dev server that answers a missing file with its index page)
   * simply leaves the layer with a plain coloured dot.
   */
  private loadIcon(layer: LayerId, name: string): Promise<void> {
    return new Promise<void>((resolve) => {
      // The page's own base, which the builder rewrites; read so that a node test, which has no `env`, can build the window.
      const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
      const url = `${env?.BASE_URL ?? '/'}assets-private/space_ui/${name}.png`;
      const img = new Image();
      img.onload = () => {
        this.icons.set(layer, `url("${url}")`);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  /** The space view's grid: its middle lines in the pool's blue and the rest far down toward `void`, half seen. */
  private buildGrid(): void {
    if (this.grid) {
      this.scene3d.remove(this.grid);
      this.grid.geometry.dispose();
      (this.grid.material as THREE.Material).dispose();
    }
    const grid = new THREE.GridHelper(MAP_BUILD.gridSize, MAP_BUILD.gridSquares, colourHex('pool'), colourMix('pool', 'void', GRID_FAINT));
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.5;
    this.grid = grid;
    this.scene3d.add(grid);
  }

  /**
   * A colour theme switched (item 11): every colour the space view keeps of its own read again from the palette -- each
   * layer's, the marks' materials, your hull and its fall line, the other ships, the group's members, the waypoints',
   * the fields' lines and rocks, and the grid (made again, its colours being its vertices'). The planet's map and the
   * labels read the palette as they are drawn and need nothing. Never in a frame.
   */
  private repaint(): void {
    for (const layer of LAYERS) this.layerHex[layer.id] = colourHex(LAYER_PALETTE[layer.id]);
    for (const [id, mat] of this.markMaterials) mat.color.setHex(this.layerHex[id]);
    this.shipMine.color.setHex(colourHex(MAP_YOU));
    this.shipOther.color.setHex(colourHex('accent'));
    (this.drop.material as THREE.LineDashedMaterial).color.setHex(colourHex(MAP_YOU));
    (this.guideLine.material as THREE.LineDashedMaterial).color.setHex(colourHex('component'));
    this.memberMaterial?.color.setHex(this.layerHex.group);
    for (const [name, mat] of this.waypointMaterials) mat.color.setHex(colourHex(name as PaletteName));
    for (const line of this.splinePool?.items ?? []) (line.material as THREE.LineBasicMaterial).color.setHex(this.layerHex.fields);
    if (this.rocks) (this.rocks.material as THREE.PointsMaterial).color.setHex(this.layerHex.fields);
    this.buildGrid();
  }

  /** Every drawn thing the space view can want, made the first frame that wants it and moved after. */
  private buildPools(): void {
    // One material a layer for the zone's own marks. The group is not one of them: nothing a pack
    // holds is ever in that layer, and its members wear a solid material of their own below.
    for (const layer of LAYERS) if (layer.id !== 'group' && layer.id !== 'waypoints') this.markMaterials.set(layer.id, new THREE.MeshBasicMaterial({ color: this.layerHex[layer.id], wireframe: true }));
    const markGeometry = new THREE.OctahedronGeometry(1);
    this.markPool = new Pool<THREE.Mesh>(
      () => {
        const m = new THREE.Mesh(markGeometry, this.markMaterials.get('stations')!);
        this.markGroup.add(m);
        return m;
      },
      (m, on) => (m.visible = on),
    );
    const shellGeometry = new THREE.SphereGeometry(1, MAP_BUILD.shellSegments, MAP_BUILD.shellRings);
    this.shellPool = new Pool<THREE.Mesh>(
      () => {
        // A shell owns its material, because a nebula wears its own colour; it is made once and only
        // ever has its colour and its opacity written. It is drawn from the back as well as the
        // front, so a nebula the view is inside still shows, and can still be named and picked.
        const m = new THREE.Mesh(shellGeometry, new THREE.MeshBasicMaterial({ color: this.layerHex.fields, wireframe: true, transparent: true, opacity: MARK_TUNE.fieldOpacity, depthWrite: false, side: THREE.DoubleSide }));
        this.shellGroup.add(m);
        return m;
      },
      (m, on) => (m.visible = on),
    );
    const cone = new THREE.ConeGeometry(0.5, 1.6, 8);
    cone.rotateX(Math.PI / 2);
    this.shipPool = new Pool<THREE.Mesh>(
      () => {
        const m = new THREE.Mesh(cone, this.shipOther);
        this.shipMarks.add(m);
        return m;
      },
      (m, on) => (m.visible = on),
    );
    this.splinePool = new Pool<THREE.Line>(
      () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPLINE_POINTS * 3), 3));
        const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: this.layerHex.fields, transparent: true, opacity: 0.5 }));
        line.frustumCulled = false;
        this.splineGroup.add(line);
        return line;
      },
      (l, on) => (l.visible = on),
    );
    this.labelPool = new Pool<HTMLElement>(
      () => this.makeLabel(false),
      (el, on) => (el.hidden = !on),
    );
    // The group's own marks and names: a pool apiece, so a member's name is never squeezed out by a
    // zone full of labels and neither pool is the other's cap. Both are made to the group's size here,
    // when the map is built, rather than by the frame somebody joins.
    const memberGeometry = new THREE.OctahedronGeometry(1);
    const memberMaterial = new THREE.MeshBasicMaterial({ color: this.layerHex.group });
    this.memberMaterial = memberMaterial;
    // Both pools are shown and hidden only when that has changed, so a group standing still over a
    // drawn frame touches neither the scene graph nor the page.
    this.groupPool = new Pool<THREE.Mesh>(
      () => {
        const m = new THREE.Mesh(memberGeometry, memberMaterial);
        this.groupMarks.add(m);
        return m;
      },
      (m, on) => {
        if (m.visible !== on) m.visible = on;
      },
    );
    this.groupLabelPool = new Pool<HTMLElement>(
      () => this.makeLabel(true),
      (el, on) => {
        if (el.hidden === on) el.hidden = !on;
      },
    );
    this.growGroupPools();
    // The waypoints' marks: one solid look per colour a waypoint may wear, from the palette, sharing the
    // group's shape and therefore its program; and names that wear a diamond of ours. Both pools grow to
    // the number of waypoints the map has been handed, on the frame it first hands more than ever before.
    for (const name of WAYPOINT_COLOURS) this.waypointMaterials.set(name, new THREE.MeshBasicMaterial({ color: colourHex(name) }));
    this.waypointPool = new Pool<THREE.Mesh>(
      () => {
        const m = new THREE.Mesh(memberGeometry, this.waypointMaterials.get('accent')!);
        this.groupMarks.add(m);
        return m;
      },
      (m, on) => {
        if (m.visible !== on) m.visible = on;
      },
    );
    this.waypointLabelPool = new Pool<HTMLElement>(
      () => {
        const el = this.makeLabel(false);
        el.dataset.layer = 'waypoints';
        (el.firstElementChild as HTMLElement).className = 'wp';
        return el;
      },
      (el, on) => {
        if (el.hidden === on) el.hidden = !on;
      },
    );
  }

  /** The waypoints' pools, grown to the list's length when it has outgrown them. A comparison when it has not. */
  private growWaypointPools(): void {
    const want = this.waypointList.length;
    if (this.waypointPool.items.length >= want && this.waypointLabelPool.items.length >= want) return;
    this.waypointPool.grow(want);
    this.waypointLabelPool.grow(want);
  }

  /**
   * The group's pools, made to the group's own size before any frame draws one: a member arriving is
   * then never the thing that builds a mesh or a `<div>`. It is asked again once a frame, which costs
   * a comparison, so that raising the cap from the console also happens between frames rather than in
   * the middle of one.
   */
  private growGroupPools(): void {
    const want = Math.max(1, Math.round(GROUP_MAP_TUNE.cap));
    if (this.groupPool.items.length >= want && this.groupLabelPool.items.length >= want) return;
    this.groupPool.grow(want);
    this.groupLabelPool.grow(want);
  }

  /**
   * One name over the space view, made once. A group label wears its layer's colour and its plain dot
   * from the moment it is made, so a frame that draws it writes only its text and its place — and
   * only when either has changed.
   */
  private makeLabel(group: boolean): HTMLElement {
    const el = document.createElement('div');
    el.className = 'map-label';
    el.innerHTML = '<i></i><b></b>';
    if (group) {
      el.dataset.layer = 'group';
      el.style.color = LAYER_CSS.group;
      (el.firstElementChild as HTMLElement).className = 'plain';
    }
    this.labelLayer.appendChild(el);
    return el;
  }

  onClose: () => void = () => {};

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  /** The tab the window is on (or was on when it was shut). */
  get tabNow(): Tab {
    return this.tab;
  }

  /**
   * A list tab's page, made by its own file and handed in once: it goes in that tab's body, and `shown`
   * is told true as the tab comes up with the window open and false as it goes, whether by another tab,
   * by the window shutting or by anything else hiding it. The page is told nothing else; what it draws is
   * its own.
   */
  adoptBody(tab: 'waypoints' | 'group', el: HTMLElement, shown: (on: boolean) => void): void {
    this.listBodies[tab].appendChild(el);
    this.lists[tab] = { body: el, shown };
  }

  /**
   * The keys on the window, as caps (`keyLabel`): the close button names the map's own key, and each tab's
   * title the key that opens the window on it -- the map's for the two pictures, which M opens on whichever
   * tab was used last. Written when the window is built and again on every rebind, never in a frame.
   */
  setKeys(map: string, waypoints: string, group: string): void {
    closeWords(this.closeButton, map);
    const keyOf: Record<Tab, string> = { here: map, galaxy: map, waypoints, group };
    for (const b of this.root.querySelectorAll<HTMLElement>('.tabs .tab')) {
      const tab = b.dataset.tab as Tab;
      const key = keyOf[tab];
      const title = key ? `${b.textContent ?? ''} (${key})` : (b.textContent ?? '');
      if (b.title !== title) b.title = title;
    }
  }

  /** Whether the Group tab is on offer now, its button shown or hidden to match: written only when that has changed. */
  private groupOffered(): boolean {
    const on = !!this.source.groupTab?.();
    if (this.groupButton.hidden === on) this.groupButton.hidden = !on;
    return on;
  }

  /**
   * Open the window. With no tab named it opens on the tab used last, kept across a reload; the Group tab
   * with no group held opens Here instead.
   */
  show(tab?: Tab): void {
    this.root.classList.remove('hidden');
    this.followed = false;
    this.wantKey = '';
    this.under = [];
    this.side.reset();
    this.lookAgain();
    // What was picked on the System Map is picked here too, once the zone's marks are in.
    this.selected = null;
    this.takeJump = true;
    // Opened the ordinary way, it opens on you: a point asked for by an earlier "Show on map" that never
    // found its picture is not this opening's. `showAt` sets its own after this.
    this.focus = null;
    this.view.followShip();
    this.attachDebug();
    this.showTab(tab ?? this.lastTab);
  }

  /**
   * `__debug.spaceMap()` the first time the map opens: the view's state and the numbers we invented for
   * it, and an object retunes them live. The hook is added here rather than where the rest of `__debug`
   * is built, so nothing outside this file carries the map's own knobs.
   */
  private attachDebug(): void {
    const w = window as unknown as { __debug?: Record<string, unknown> };
    if (!w.__debug || w.__debug.spaceMap) return;
    w.__debug.spaceMap = (tune?: Partial<typeof MARK_TUNE> & Partial<typeof VIEW_TUNE> & Partial<typeof GROUP_MAP_TUNE> & Partial<typeof WAYPOINT_MAP_TUNE>) => {
      if (tune) {
        for (const k of Object.keys(MARK_TUNE) as (keyof typeof MARK_TUNE)[]) {
          const v = tune[k];
          if (typeof v === 'number' && Number.isFinite(v)) MARK_TUNE[k] = v;
        }
        for (const k of Object.keys(VIEW_TUNE) as (keyof typeof VIEW_TUNE)[]) {
          const v = tune[k];
          if (typeof v === 'number' && Number.isFinite(v)) VIEW_TUNE[k] = v;
        }
        for (const k of Object.keys(GROUP_MAP_TUNE) as (keyof typeof GROUP_MAP_TUNE)[]) {
          const v = tune[k];
          if (typeof v === 'number' && Number.isFinite(v)) GROUP_MAP_TUNE[k] = v;
        }
        for (const k of Object.keys(WAYPOINT_MAP_TUNE) as (keyof typeof WAYPOINT_MAP_TUNE)[]) {
          const v = tune[k];
          if (typeof v === 'number' && Number.isFinite(v)) WAYPOINT_MAP_TUNE[k] = v;
        }
      }
      return {
        follow: this.view.follow,
        target: { ...this.view.target },
        orbit: { ...this.view.orbit },
        layers: [...this.layersOn],
        marks: this.marks.length,
        selected: this.selected?.name ?? null,
        icons: this.icons.size,
        // The character's waypoints as the map was last handed them, and what the last frame of each view drew.
        waypoints: { handed: this.waypointList.length, drawn: { ...this.waypointDrawn }, writes: this.waypointLabels.writes },
        pools: { marks: this.markPool.made, shells: this.shellPool.made, splines: this.splinePool.made, ships: this.shipPool.made, labels: this.labelPool.made, shipEntries: this.shipList.made, waypoints: this.waypointPool.made, waypointLabels: this.waypointLabelPool.made },
        tune: { ...MARK_TUNE, ...VIEW_TUNE, ...GROUP_MAP_TUNE, ...WAYPOINT_MAP_TUNE },
      };
    };
    /**
     * `__debug.mapGroup()`: who the map is being told you are grouped with, and what the last frame of
     * each view drew of them. It reads the group itself, so it answers with the map shut and in a tab
     * that is drawing no frames at all — which is the only way a session that cannot see the screen
     * can check this layer. `writes` is every property the group's names have written to the page
     * since the map was built: a still map must not move it.
     */
    w.__debug.mapGroup = (opt?: { test?: number }) => {
      if (opt && typeof opt.test === 'number' && Number.isFinite(opt.test)) this.standTestGroup(Math.max(0, Math.min(GROUP_MAP_TUNE.cap, Math.round(opt.test))));
      this.readGroup();
      const members: { key: string; name: string; leader: boolean; here: boolean; at: number[] }[] = [];
      for (let i = 0; i < this.groupList.length; i++) {
        const m = this.groupList.items[i];
        members.push({ key: m.key, name: m.name, leader: m.leader, here: m.here, at: [Math.round(m.x), Math.round(m.y), Math.round(m.z)] });
      }
      return {
        fed: !!(this.source.group ?? groupMapFeed.fill),
        test: this.testGroup,
        layerOn: this.layersOn.has('group'),
        boxShown: !this.layerBoxes.get('group')?.hidden,
        members: this.groupList.length,
        here: this.groupList.here,
        // People handed over beyond the group's own size, which nothing here draws or keeps.
        dropped: this.groupList.dropped,
        leader: this.groupList.leader?.name ?? null,
        drawn: { ...this.groupDrawn },
        writes: this.groupLabels.writes,
        slots: this.groupLabels.slots,
        pools: { marks: this.groupPool.made, labels: this.groupLabelPool.made, entries: this.groupList.made },
        list: members,
      };
    };
  }

  /**
   * `__debug.mapGroup({ test: n })`: stand n made-up people round the player so the layer can be seen
   * and its numbers read from one browser alone, and `{ test: 0 }` takes them away again. They are a
   * console aid and nothing else: the map holds them itself rather than putting them where a real
   * group is read from, so taking them away always works and nothing that holds a group is disturbed.
   * The first of them leads. The ring they stand in is a radius, and it is one of ours: on the ground
   * a share of the screen (`GROUP_MAP_TUNE.testRing`, in pixels, turned into metres at whatever the
   * map is zoomed to), and in space a share of the distance the view is looking at (`testShare`).
   *
   * It is also the one thing here that reads the player every frame, which is one object a frame from
   * the game — the map's own arrow already asks for the same one, and only while a stand-in is up.
   */
  private standTestGroup(n: number): void {
    this.testGroup = n;
    // Their names are made when they are stood, never by a frame that draws them.
    this.testNames.length = 0;
    for (let i = 0; i < n; i++) this.testNames.push(`Test ${i + 1}`);
    if (!n) {
      this.testFill = null;
      return;
    }
    if (!this.testFill) {
      this.testFill = (out: GroupList) => {
        const p = this.source.player();
        // Before the first frame has fitted the map there is no scale yet: the same fallbacks `fit` uses.
        const scale = this.scale || (this.image?.frame ?? NO_PICTURE).width / Math.min(this.canvas2d.clientWidth || 900, this.canvas2d.clientHeight || 560);
        const r = this.canvas3d.hidden ? scale * GROUP_MAP_TUNE.testRing : this.view.orbit.distance * GROUP_MAP_TUNE.testShare;
        for (let i = 0; i < this.testGroup; i++) {
          const a = (i / this.testGroup) * Math.PI * 2;
          out.add(this.testNames[i], this.testNames[i], i === 0, true, p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
        }
      };
    }
  }

  hide(): void {
    this.root.classList.add('hidden');
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    // The galaxy tab reads the jump's refusals on a clock of its own while it shows: closing the
    // window on that tab stops it, and opening it again starts it.
    this.galaxy.hide();
    // A list's page is told it is no longer showing, so the group's roster stops stepping for it.
    this.listShown(null);
  }

  /** Tell the list pages which of them is showing now (null: none), each told once as it comes and once as it goes. */
  private listShown(tab: 'waypoints' | 'group' | null): void {
    if (this.listOn === tab) return;
    const was = this.listOn;
    this.listOn = tab;
    if (was) this.lists[was]?.shown(false);
    if (tab) this.lists[tab]?.shown(true);
  }

  setCurrent(id: string, zone?: string): void {
    this.galaxy.setCurrent(id, zone);
  }

  /**
   * Show one tab of the open window (the game's keys switch tabs through this as well as the clicks). A list
   * tab never touches the shared canvas -- no `attachCanvas`, no size, no pixel ratio, no move -- and runs no
   * frame loop: the canvas waits, its context intact, in whichever picture's body had it last, which is
   * hidden, and the pictures' own draws already skip a canvas with no size. Group with no group held shows
   * Here. Whatever is shown becomes the tab the window next opens on.
   */
  showTab(want: Tab): void {
    const tab = tabShown(want, this.groupOffered());
    this.tab = tab;
    this.lastTab = tab;
    rememberTab(tab);
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.tabs .tab')) b.classList.toggle('on', b.dataset.tab === tab);
    this.hereBody.hidden = tab !== 'here';
    this.listBodies.waypoints.hidden = tab !== 'waypoints';
    this.listBodies.group.hidden = tab !== 'group';
    if (isListTab(tab)) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.galaxy.hide();
      this.readout.textContent = '';
      this.said.objects = -1;
      this.listShown(this.open ? (tab as 'waypoints' | 'group') : null);
      return;
    }
    this.listShown(null);
    if (tab === 'galaxy') {
      // The one 3D canvas goes to whichever tab is drawing. It keeps its context across the move, and
      // the renderer is sized from whatever holds it on the next frame.
      this.canvas3d.hidden = false;
      this.galaxy.attachCanvas(this.canvas3d);
      this.galaxy.show();
    } else {
      this.hereBody.insertBefore(this.canvas3d, this.labelLayer);
      this.galaxy.hide();
    }
    this.readout.textContent = '';
    // The space view only writes the line when what it says has changed, so emptying it here has to
    // forget what it last said or it would never be written again.
    this.said.objects = -1;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.loop();
  }

  private loop(): void {
    if (!this.open) return;
    if (this.tab === 'galaxy') this.galaxy.drawView(this.mapRenderer());
    else this.draw();
    this.raf = requestAnimationFrame(() => this.loop());
  }

  /** Whoever has the galaxy view just now, or null. While it is lent the map may not be opened. */
  private lentTo: HTMLElement | null = null;
  private lendRaf = 0;

  /** Whether the galaxy view is somewhere else, which is what `canOpen` must ask before showing. */
  get lent(): boolean {
    return !!this.lentTo;
  }

  /**
   * Lend the galaxy -- the canvas, the labels, the mouse layer and all -- to another panel's box.
   *
   * There is **one** WebGL context for this window and it is deliberate: the two tabs pass the same
   * canvas between them. A second galaxy in a context of its own would be a fifth context in the
   * game and would upload all twelve globe pictures again, some forty megabytes of them, because
   * three's texture cache is per renderer and disposing one copy would take the other with it. So the
   * view is lent rather than copied, which is safe because the map window and the travel terminal can
   * never be open at once: both ways into the terminal close the map first.
   *
   * Handing it back puts everything where `showTab` expects to find it.
   */
  lendGalaxy(holder: HTMLElement | null): void {
    if (this.lentTo === holder) return;
    cancelAnimationFrame(this.lendRaf);
    this.lendRaf = 0;
    if (!holder) {
      this.lentTo = null;
      this.galaxy.hide();
      // Back where the window's own tabs look for them.
      this.hereBody.insertBefore(this.canvas3d, this.labelLayer);
      this.galaxy.returnHolder();
      this.galaxy.setReachable(null);
      this.galaxy.onPick = null;
      return;
    }
    this.lentTo = holder;
    this.canvas3d.hidden = false;
    this.galaxy.attachCanvas(this.canvas3d);
    holder.appendChild(this.galaxy.holder);
    // The pictures and the route file are asked for from `show`, which a borrower never calls.
    this.galaxy.warmUp();
    const frame = () => {
      if (this.lentTo !== holder) return;
      this.galaxy.drawView(this.mapRenderer());
      this.lendRaf = requestAnimationFrame(frame);
    };
    frame();
  }

  /** The galaxy's own pick and lighting, for a borrower. */
  get galaxyView(): GalaxyMap {
    return this.galaxy;
  }

  /**
   * The map window's own renderer, made on the first frame that wants it. The space view makes the
   * same one where it draws first; whichever tab is opened first builds it, and both draw with it.
   */
  private mapRenderer(): THREE.WebGLRenderer {
    if (!this.renderer3d) {
      this.renderer3d = new THREE.WebGLRenderer({ canvas: this.canvas3d, antialias: true, alpha: true });
      this.renderer3d.setPixelRatio(mapPixelRatio());
    }
    // The window can be dragged onto a screen of another scale, or the browser zoomed, while the map
    // is open: the ratio is read each frame (one comparison) and the buffer follows on the frame it
    // changes, the same frame it is drawn into, so no blank frame is ever shown between the two.
    const ratio = mapPixelRatio();
    if (this.renderer3d.getPixelRatio() !== ratio) this.renderer3d.setPixelRatio(ratio);
    return this.renderer3d;
  }

  private draw(): void {
    const here = this.source.here();
    this.canvas2d.hidden = here.space;
    this.canvas3d.hidden = !here.space;
    this.labelLayer.hidden = !here.space;
    // The group and the waypoints are read once a frame, before either view draws, so both draw from
    // the same lists and the bar can hide a layer's box the moment there is nothing in it.
    this.readGroup();
    this.readWaypoints();
    this.fitLayerBar(here.space);
    // The view that is not drawing drew nothing of either, so its count says so rather than holding
    // what it drew the last time the map was the other way round.
    if (here.space) {
      this.groupDrawn.planet = 0;
      this.waypointDrawn.planet = 0;
    } else {
      this.groupDrawn.space = 0;
      this.waypointDrawn.space = 0;
    }
    if (!here.space) this.tip.hidden = true;
    // The world is asked once a frame and handed on, rather than asked again by the space view.
    if (here.space) this.draw3d(here.packId, here.name);
    else this.draw2d(here.packId, here.name);
    this.stepSide(here.space);
  }

  /**
   * The group, into the list the map owns. Whoever holds the group fills it; with no server, no group
   * or an old relay there is nothing to fill it and the list comes out empty, which every reader
   * below takes as "there is no group". A stand-in put up from the console wins over both, so that
   * taking it away again always works and a real group is never what it replaced.
   */
  private readGroup(): void {
    this.growGroupPools();
    this.groupList.begin();
    const fill = this.testFill ?? this.source.group ?? groupMapFeed.fill;
    if (fill) fill(this.groupList);
  }

  /** The waypoints, into the list the map owns: whoever holds the book fills it, and with none it stays empty. */
  private readWaypoints(): void {
    this.waypointList.begin();
    const fill = this.source.waypoints ?? waypointMapFeed.fill;
    if (fill) fill(this.waypointList);
    this.growWaypointPools();
  }

  /**
   * Which boxes the bar shows: the zone's layers in space, the group's box wherever there is a group,
   * the waypoints' wherever there are any on the world shown, and the Follow button only in space. On a
   * planet with neither there is nothing to show, so the bar itself goes — the map is then exactly the
   * map a game with no server has always had. Nothing is written unless it has changed.
   */
  private fitLayerBar(space: boolean): void {
    let any = false;
    for (const layer of LAYERS) {
      const box = this.layerBoxes.get(layer.id);
      if (!box) continue;
      const on = (space || layer.planet) && (layer.id !== 'group' || this.groupList.length > 0) && (layer.id !== 'waypoints' || this.waypointList.length > 0);
      if (box.hidden === on) box.hidden = !on;
      if (on) any = true;
    }
    // The services' two switches, on a planet whose pack has any of that switch's kind.
    for (const layer of SERVICE_LAYERS) {
      const box = this.serviceBoxes.get(layer.id);
      if (!box) continue;
      const on = !space && this.services.some((s) => serviceLayerOf(s.kind) === layer.id);
      if (box.hidden === on) box.hidden = !on;
      if (on) any = true;
    }
    if (this.followButton.hidden === space) this.followButton.hidden = !space;
    if (this.layerBar.hidden === any) this.layerBar.hidden = !any;
  }

  // ---- The planet: the client's map, panned and zoomed. ----

  /** The world's picture, from the one loader every map shares (`mapImages.ts`), decoded once per pack; a copy's in a zone of copies. */
  private loadImage(packId: string, copy = -1): Promise<MapImage | null> {
    return copy >= 0 ? mapCopyPicture(packId, copy) : mapPicture(packId);
  }

  /**
   * Open on the planet's map with a point of its own frame in the middle, at a scale the ground can be
   * read at: the Waypoints tab's "Show on map". The point is kept until the picture has answered and
   * fitted, so a world whose picture is still on its way opens on the waypoint and not on the player.
   *
   * It is not fitted here but on the next draw, which first finds out which world's picture it draws: just
   * after a travel `image` is still the last world's, and a fit made with it would let the point go
   * before this world's picture had even been asked for.
   */
  showAt(mapX: number, mapZ: number): void {
    this.show('here');
    this.focus = { x: mapX, z: mapZ, scale: FOCUS_SCALE };
    this.followed = false;
  }

  /** Game coordinates to the map's (the snapshot's): the game mirrors X and recentres. */
  private toMap(x: number, z: number): { x: number; z: number } {
    const c = this.source.center() ?? { x: 0, z: 0 };
    return { x: mapFromGameX(c.x, x), z: mapFromGameZ(c.z, z) };
  }

  private fit(): void {
    const w = this.canvas2d.clientWidth || 900;
    const h = this.canvas2d.clientHeight || 560;
    this.scale = (this.image?.frame ?? NO_PICTURE).width / Math.min(w, h);
    // A point asked for (`showAt`) is looked at close enough to read the ground round it, ours, and
    // is let go once this world's picture has answered: until then the picture's arrival fits the map
    // again, and must fit it on the point. Every fit runs after `draw2d` has set `imageFor` to the world
    // it draws, so `imageDone` is this world's answer and never the last world's.
    const f = this.focus;
    if (f) {
      this.scale = Math.min(this.scale, f.scale);
      this.look.x = f.x;
      this.look.z = f.z;
      if (this.imageDone) this.focus = null;
    } else {
      const p = this.source.player();
      const m = this.toMap(p.x, p.z);
      this.look.x = m.x;
      this.look.z = m.z;
    }
    this.followed = true;
  }

  private bind2d(): void {
    const c = this.canvas2d;
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.dragging = true;
      this.dragMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.look.x -= dx * this.scale;
      this.look.z += dy * this.scale;
    });
    const up = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      // A click, not a drag: the card of what it fell on, or none. It takes you nowhere.
      if (!this.dragMoved) this.clicked(this.thingsAt(e.offsetX, e.offsetY));
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => (this.dragging = false));
    // A right-click sets a waypoint where it fell, in the map's own frame, and the browser's own menu
    // never opens over the map.
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.markAt2d(e.offsetX, e.offsetY);
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      // Zoom about the cursor: the map point under it stays under it.
      const rect = c.getBoundingClientRect();
      const px = e.clientX - rect.left - rect.width / 2;
      const py = e.clientY - rect.top - rect.height / 2;
      const before = this.scale;
      this.scale = THREE.MathUtils.clamp(this.scale * (e.deltaY > 0 ? 1.18 : 1 / 1.18), 0.15, 60);
      this.look.x += px * (before - this.scale);
      this.look.z -= py * (before - this.scale);
    }, { passive: false });
    c.addEventListener('dblclick', () => this.fit());
  }

  /** The screen point of a map point, from the canvas's top left. */
  private toScreen(mx: number, mz: number): { x: number; y: number } {
    const w = this.canvas2d.clientWidth;
    const h = this.canvas2d.clientHeight;
    return { x: screenFromMapX(mx, this.look.x, this.scale, w), y: screenFromMapY(mz, this.look.z, this.scale, h) };
  }

  /**
   * The point of the planet's map under a place on its canvas, handed on as a waypoint wanted there, with
   * the named place nearest it and how far it is past that place's own radius.
   */
  private markAt2d(x: number, y: number): void {
    if (!this.source.onMark || !this.scale) return;
    const w = this.canvas2d.clientWidth;
    const h = this.canvas2d.clientHeight;
    const mx = mapFromScreenX(x, this.look.x, this.scale, w);
    const mz = mapFromScreenY(y, this.look.z, this.scale, h);
    let near: Poi | null = null;
    let past = Infinity;
    for (const p of this.pois) {
      const d = Math.max(0, Math.hypot(p.x - mx, p.z - mz) - (p.r || 0));
      if (d < past) {
        past = d;
        near = p;
      }
    }
    this.source.onMark(mx, mz, near?.name ?? null, past);
  }

  /** Whether a thing has a mark on the planet's map just now, which is what a click can fall on. */
  private drawn2d(t: MapThing): boolean {
    if (t.elsewhere || t.quiet) return false;
    if (t.kind === 'service') return SERVICE_TUNE[t.key.startsWith('service:terminal') ? 'terminals' : 'services'];
    if (t.kind === 'mate') return this.layersOn.has('group');
    if (t.kind === 'waypoint' || t.kind === 'job') return this.layersOn.has('waypoints');
    return t.kind !== 'trainer';
  }

  /**
   * What a click on the planet's map fell on: every mark within reach of it, the nearest first, with a name as good as its mark
   * and your own things and the group's before the places they stand in; else the town whose ring it is inside; else nothing.
   */
  private thingsAt(x: number, y: number): MapThing[] {
    const hits: { t: MapThing; d: number }[] = [];
    // Too far out to tell one from another, a town's own ports and services are the town's: the whole of it is a few pixels.
    const heaped = this.scale >= LABELS_FROM;
    this.ctx.font = nameFont();
    for (const t of this.things) {
      if (!this.drawn2d(t) || (heaped && t.town && (t.kind === 'service' || t.kind === 'port'))) continue;
      const s = this.toScreen(t.x, t.z);
      let d = Math.hypot(s.x - x, s.y - y);
      const named = t.kind === 'town' || t.what === 'Place' || t.kind === 'waypoint' || t.kind === 'job' || t.kind === 'mate' || (t.kind === 'service' ? this.scale < SERVICE_TUNE.labelScale : this.scale < LABELS_FROM);
      if (named && d > PICK_PX / 2 && x > s.x && Math.abs(y - s.y) < 8 && x < s.x + 10 + this.ctx.measureText(t.kind === 'service' ? t.what : t.name).width) d = PICK_PX / 2;
      if (MINE.includes(t.kind)) d -= 3;
      if (d < PICK_PX) hits.push({ t, d });
    }
    if (hits.length) return hits.sort((a, b) => a.d - b.d).map((h) => h.t);
    const mx = mapFromScreenX(x, this.look.x, this.scale, this.canvas2d.clientWidth);
    const mz = mapFromScreenY(y, this.look.z, this.scale, this.canvas2d.clientHeight);
    const town = townAt(this.pois.filter((p) => p.kind === 'city' && Math.hypot(p.x - mx, p.z - mz) <= Math.max(p.r, 1)), mx, mz);
    return town ? this.things.filter((t) => t.key === placeKey(town)) : [];
  }

  private draw2d(packId: string, name: string): void {
    const c = this.canvas2d;
    const dpr = mapPixelRatio();
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    // In a zone of copies the picture is the copy the player stands in, framed over that copy (`mapCopyAt`).
    const me = this.source.player();
    const mc = this.source.center();
    const copy = mc ? mapCopyAt(packId, mapFromGameX(mc.x, me.x), mapFromGameZ(mc.z, me.z)) : -1;
    if (this.imageFor !== packId || this.imageCopy !== copy) {
      this.imageFor = packId;
      this.imageCopy = copy;
      this.image = null;
      this.imageDone = false;
      void this.loadImage(packId, copy).then((img) => {
        if (this.imageFor === packId && this.imageCopy === copy) {
          this.image = img;
          this.imageDone = true;
          this.fit();
        }
      });
    }
    if (this.poisFor !== packId) {
      this.poisFor = packId;
      this.pois = [];
      void this.source.pois(packId).then((p) => {
        if (this.poisFor === packId) this.pois = p;
      });
    }
    if (this.servicesFor !== packId) {
      this.servicesFor = packId;
      this.services = [];
      void this.source.services?.(packId).then((s) => {
        if (this.servicesFor === packId) this.services = s;
      });
    }
    if (!this.followed || !this.scale) this.fit();
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colourOf(COL.void);
    ctx.fillRect(0, 0, w, h);
    // The picture's ground, about the point under its middle (`mapFrame`): the launch worlds' pictures
    // cover the whole terrain about the origin, the expansion zones' a composite rectangle of their own.
    const frame = this.image?.frame ?? NO_PICTURE;
    const extent = frame.width;
    const tl = this.toScreen(frame.x - extent / 2, frame.z + extent / 2);
    const px = extent / this.scale;
    if (this.image) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.image.image, tl.x, tl.y, px, px);
    } else {
      // No image converted: the ground's extent as a grid, a kilometre a square, in the palette's hairline.
      ctx.strokeStyle = colourOf(COL.rule);
      ctx.lineWidth = 1;
      const step = 1000 / this.scale;
      for (let i = 0; i <= extent / 1000; i++) {
        ctx.beginPath();
        ctx.moveTo(tl.x + i * step, tl.y);
        ctx.lineTo(tl.x + i * step, tl.y + px);
        ctx.moveTo(tl.x, tl.y + i * step);
        ctx.lineTo(tl.x + px, tl.y + i * step);
        ctx.stroke();
      }
    }
    // The picture's edge, `accent` a little under half seen (the alpha the line always had, as `globalAlpha`).
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = colourOf(COL.accent);
    ctx.lineWidth = 1;
    ctx.strokeRect(tl.x, tl.y, px, px);
    ctx.globalAlpha = 1;
    // The places: cities as rings the size of their reach with their names, the rest as dots
    // named once the map is close enough to read them.
    ctx.font = nameFont();
    ctx.textBaseline = 'middle';
    for (const p of this.pois) {
      const s = this.toScreen(p.x, p.z);
      if (s.x < -60 || s.y < -20 || s.x > w + 60 || s.y > h + 20) continue;
      const city = p.kind === 'city';
      const travel = p.kind === 'starport' || p.kind === 'shuttleport';
      // The client's own named places wear `ink`, the palette's name for a neutral mark, which is
      // what they are; it is brighter than the landmark grey below so they read first. The four
      // signal colours would separate further but they mean state and nothing else. A landmark is
      // `muted` and a region or an area `muted` at the 0.6 it always had (the interface rewrite's
      // second wave, item 11, moved those two from colours of the map's own onto the palette).
      const faint = p.kind === 'region' || p.kind === 'area';
      const colour = city ? colourOf(COL.accent) : travel ? colourOf(COL.component) : p.kind === 'place' ? colourOf(COL.ink) : colourOf(COL.muted);
      const alpha = faint ? 0.6 : 1;
      ctx.globalAlpha = alpha;
      const r = p.r / this.scale;
      // A place of ours drawn by its own shape (Map-maker II's eighth wave): a rectangle or an outline as itself.
      if (p.shape && p.shape.kind !== 'circle') {
        ctx.strokeStyle = colour;
        ctx.lineWidth = city ? 1.5 : 1;
        this.shapePath2d(p.shape);
        ctx.stroke();
      } else if (city || (r > 6 && p.r >= POI_RING_MIN)) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = city ? 1.5 : 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(3, r), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, city ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
      // A city's name always, and the client's own named places too: on the lava world and the tree
      // world's zones they are every name there is, and a map of unnamed dots would be no map at
      // all. A port's or a landmark's once the map is close enough that it does not sit on a city's.
      if (city || p.kind === 'place' || this.scale < LABELS_FROM) {
        // The name's shadow in the palette's dark at 0.7, as it always was in black.
        ctx.globalAlpha = alpha * 0.7;
        ctx.fillStyle = colourOf(COL.void);
        ctx.fillText(p.name, s.x + 7, s.y + 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = colour;
        ctx.fillText(p.name, s.x + 6, s.y);
      }
    }
    ctx.globalAlpha = 1;
    // The game's own services (Map-maker II's eighth wave), under every mark of yours and theirs; then the line to what you
    // are guided to, and what you have parked and built.
    this.drawServices2d(w, h);
    this.drawGuide2d();
    this.drawYours2d(w, h);
    // Your waypoints, then the people you are grouped with, both under your own mark so yours is never
    // hidden by one of theirs.
    this.drawWaypoints2d(w, h);
    this.drawGroup2d(w, h);
    this.drawPicked2d();
    // The player: an arrow the way they face (the map's X runs the other way from the game's).
    const p = this.source.player();
    const m = this.toMap(p.x, p.z);
    const s = this.toScreen(m.x, m.z);
    const ax = -Math.sin(p.heading);
    const ay = -Math.cos(p.heading);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(ay, ax) + Math.PI / 2);
    // Your arrow in your own colour (`MAP_YOU`), its outline the palette's dark at 0.8.
    ctx.fillStyle = colourOf(COL[MAP_YOU]);
    ctx.strokeStyle = colourOf(COL.void);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.restore();
    if (p.altitude !== null) {
      const text = `${Math.round(p.altitude)} m up`;
      ctx.font = nameFont(true);
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = colourOf(COL.void);
      ctx.fillText(text, s.x + 1, s.y + 17);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colourOf(COL[MAP_YOU]);
      ctx.fillText(text, s.x, s.y + 16);
      ctx.textAlign = 'left';
    }
    this.readout.textContent = `${name} · ${Math.round(m.x)}, ${Math.round(m.z)}${p.altitude !== null ? ` · ${Math.round(p.altitude)} m up` : ''} · ${(this.scale * 100).toFixed(0)} m per 100 px · click for a card, right-click to mark, double-click back to you`;
  }

  /** The way to what you are guided to: a dashed line from you, straight, its dashes lying still at the far end as you go. */
  private drawGuide2d(): void {
    const g = this.source.guide?.();
    if (!g || !g.here) return;
    const t = this.live(g.thing);
    if (t.elsewhere) return;
    const you = this.youNow();
    const a = this.toScreen(you.x, you.z);
    const b = this.toScreen(t.x, t.z);
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(a.x, a.y);
    ctx.setLineDash(GUIDE_DASH);
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = colourOf(COL.void);
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colourOf(COL.component);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
  }

  /** What is yours on this world and has a place: a ride, a ship, a house, each with a mark of ours and, near enough, its name. */
  private drawYours2d(w: number, h: number): void {
    const ctx = this.ctx;
    const shade = colourOf(COL.void);
    const half = SERVICE_TUNE.markPx + 1;
    for (const t of this.mine) {
      if (t.kind !== 'ride' && t.kind !== 'ship' && t.kind !== 'house') continue;
      const sx = screenFromMapX(t.x, this.look.x, this.scale, w);
      const sy = screenFromMapY(t.z, this.look.z, this.scale, h);
      if (sx < -60 || sy < -20 || sx > w + 60 || sy > h + 20) continue;
      const colour = colourOf(COL[t.colour as PaletteName] ?? COL.ink);
      drawServiceMark(ctx, t.kind, sx, sy, half, colour, shade);
      if (this.scale >= LABELS_FROM) continue;
      ctx.fillStyle = shade;
      ctx.fillText(t.name, sx + half + 4, sy + 1);
      ctx.fillStyle = colour;
      ctx.fillText(t.name, sx + half + 3, sy);
    }
  }

  /** The picked thing ringed, and drawn and named where the map would not draw it: a terminal with its switch off, a trainer. */
  private drawPicked2d(): void {
    const t = this.side.picked;
    if (!t || t.elsewhere) return;
    const ctx = this.ctx;
    const s = this.toScreen(t.x, t.z);
    const colour = colourOf(COL[t.colour as PaletteName] ?? COL.ink);
    if (!this.drawn2d(t)) {
      if (t.kind === 'service') drawServiceMark(ctx, t.key.split(':')[1], s.x, s.y, SERVICE_TUNE.markPx, colour, colourOf(COL.void));
      else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = colour;
        ctx.fill();
      }
      ctx.fillStyle = colourOf(COL.void);
      ctx.fillText(t.name, s.x + 15, s.y + 1);
      ctx.fillStyle = colour;
      ctx.fillText(t.name, s.x + 14, s.y);
    }
    ctx.beginPath();
    ctx.arc(s.x, s.y, 11, 0, Math.PI * 2);
    ctx.strokeStyle = colourOf(COL.void);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = colourOf(COL.ink);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /** A place of ours's rectangle or outline as the canvas's path, in the map's own frame through the view. */
  private shapePath2d(s: NonNullable<Poi['shape']>): void {
    const ctx = this.ctx;
    const w = this.canvas2d.clientWidth;
    const h = this.canvas2d.clientHeight;
    ctx.beginPath();
    if (s.kind === 'rect') {
      const x0 = screenFromMapX(s.min[0], this.look.x, this.scale, w);
      const x1 = screenFromMapX(s.max[0], this.look.x, this.scale, w);
      const y0 = screenFromMapY(s.min[1], this.look.z, this.scale, h);
      const y1 = screenFromMapY(s.max[1], this.look.z, this.scale, h);
      ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      return;
    }
    if (s.kind !== 'poly') return;
    for (let i = 0; i < s.pts.length; i++) {
      const x = screenFromMapX(s.pts[i][0], this.look.x, this.scale, w);
      const y = screenFromMapY(s.pts[i][1], this.look.z, this.scale, h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /** A services switch moved (the bar's box, or the console): the one table the minimap reads too (`SERVICE_TUNE`). */
  setServiceLayer(layer: ServiceLayer, on: boolean): void {
    SERVICE_TUNE[layer] = on;
    this.syncServiceBoxes();
    this.onServicesSwitched?.();
  }

  /** The bar's two boxes written from the table (a switch moved from the console). */
  syncServiceBoxes(): void {
    for (const l of SERVICE_LAYERS) {
      const box = this.serviceBoxes.get(l.id)?.querySelector('input');
      if (box && box.checked !== SERVICE_TUNE[l.id]) box.checked = SERVICE_TUNE[l.id];
    }
  }

  /** A world's places or services changed (a place of ours landed): the next frame asks for them again. */
  placesChanged(packId: string): void {
    if (this.poisFor === packId) this.poisFor = '';
    if (this.servicesFor === packId) this.servicesFor = '';
  }

  /** A world's picture was made (again) in the browser (`setMadePicture`): the next frame takes it, its view kept. */
  pictureChanged(packId: string): void {
    if (this.imageFor !== packId) return;
    void mapPicture(packId).then((img) => {
      if (this.imageFor === packId && this.imageCopy < 0) {
        const fresh = !this.image;
        this.image = img;
        this.imageDone = true;
        if (fresh) this.fit();
      }
    });
  }

  /**
   * The game's own services on the planet's map: each a mark of ours at its place, the switches on, a building's name beside
   * it once the map is close (`SERVICE_TUNE.labelScale`). Drawn straight onto the canvas, so a frame writes nothing to the page.
   */
  private drawServices2d(w: number, h: number): void {
    this.servicesDrawn.services = 0;
    this.servicesDrawn.terminals = 0;
    if (!this.services.length || (!SERVICE_TUNE.services && !SERVICE_TUNE.terminals)) return;
    const ctx = this.ctx;
    const shade = colourOf(COL.void);
    const half = SERVICE_TUNE.markPx;
    const named = this.scale < SERVICE_TUNE.labelScale;
    ctx.font = nameFont();
    ctx.textBaseline = 'middle';
    for (const s of this.services) {
      const layer = serviceLayerOf(s.kind);
      if (!SERVICE_TUNE[layer]) continue;
      const sx = screenFromMapX(s.x, this.look.x, this.scale, w);
      const sy = screenFromMapY(s.z, this.look.z, this.scale, h);
      if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
      const colour = colourOf(COL[serviceColour(s.kind)]);
      drawServiceMark(ctx, s.kind, sx, sy, half, colour, shade);
      this.servicesDrawn[layer]++;
      if (named && layer === 'services') {
        ctx.fillStyle = shade;
        ctx.fillText(serviceLabel(s.kind), sx + half + 4, sy + 1);
        ctx.fillStyle = colour;
        ctx.fillText(serviceLabel(s.kind), sx + half + 3, sy);
      }
    }
  }

  /**
   * The group on the planet's map: a diamond where each member stands and their name beside it, the
   * leader's larger and ringed. Only the members on this world have a place here; the rest are the
   * roster's business, not the map's. Everything is drawn straight onto the canvas, so a frame of it
   * writes nothing to the page.
   */
  private drawGroup2d(w: number, h: number): void {
    this.groupDrawn.planet = 0;
    if (!this.layersOn.has('group') || !this.groupList.length) return;
    const ctx = this.ctx;
    ctx.font = nameFont();
    ctx.textBaseline = 'middle';
    // The same two steps `toMap` and `toScreen` take, through the same four functions, one number at
    // a time: both of those hand back a point of their own and this runs for every member of every
    // frame the map draws.
    const centre = this.source.center();
    const cx = centre ? centre.x : 0;
    const cz = centre ? centre.z : 0;
    for (let i = 0; i < this.groupList.length && this.groupDrawn.planet < GROUP_MAP_TUNE.cap; i++) {
      const m = this.groupList.items[i];
      if (!m.here) continue;
      const sx = screenFromMapX(mapFromGameX(cx, m.x), this.look.x, this.scale, w);
      const sy = screenFromMapY(mapFromGameZ(cz, m.z), this.look.z, this.scale, h);
      // Off the canvas by more than a name's width, or a line's height: the same margin the places use.
      if (sx < -60 || sy < -20 || sx > w + 60 || sy > h + 20) continue;
      const r = GROUP_MAP_TUNE.memberPixels * (m.leader ? GROUP_MAP_TUNE.leaderScale : 1);
      // The group's palette colour (a canvas takes no `var(--…)`), outlined and shadowed in the palette's dark.
      const groupColour = colourOf(COL[LAYER_PALETTE.group]);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = groupColour;
      ctx.strokeStyle = colourOf(COL.void);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (m.leader) {
        // The ring is a multiple of the leader's own mark, so widening a member widens it too.
        ctx.beginPath();
        ctx.arc(0, 0, r * GROUP_MAP_TUNE.leaderRing, 0, Math.PI * 2);
        ctx.strokeStyle = groupColour;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
      const gap = GROUP_MAP_TUNE.labelGap;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = colourOf(COL.void);
      ctx.fillText(m.label, sx + gap + 1, sy + 1);
      ctx.globalAlpha = 1;
      ctx.fillStyle = groupColour;
      ctx.fillText(m.label, sx + gap, sy);
      this.groupDrawn.planet++;
    }
  }

  /**
   * The waypoints on the planet's map: a diamond in each one's own colour where it stands and its name
   * beside it, the tracked one larger and ringed. Drawn straight onto the canvas, through the same four
   * projection functions as everything else on it, so a frame of it writes nothing to the page.
   */
  private drawWaypoints2d(w: number, h: number): void {
    this.waypointDrawn.planet = 0;
    if (!this.layersOn.has('waypoints') || !this.waypointList.length) return;
    const ctx = this.ctx;
    ctx.font = nameFont();
    ctx.textBaseline = 'middle';
    const centre = this.source.center();
    const cx = centre ? centre.x : 0;
    const cz = centre ? centre.z : 0;
    const shade = colourOf(COL.void);
    for (let i = 0; i < this.waypointList.length; i++) {
      const m = this.waypointList.items[i];
      const sx = screenFromMapX(mapFromGameX(cx, m.x), this.look.x, this.scale, w);
      const sy = screenFromMapY(mapFromGameZ(cz, m.z), this.look.z, this.scale, h);
      if (sx < -60 || sy < -20 || sx > w + 60 || sy > h + 20) continue;
      const colour = colourOf(waypointCol(m.colour));
      const r = WAYPOINT_MAP_TUNE.waypointPixels * (m.tracked ? WAYPOINT_MAP_TUNE.waypointTracked : 1);
      ctx.fillStyle = colour;
      ctx.strokeStyle = shade;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (m.tracked) {
        ctx.beginPath();
        ctx.arc(sx, sy, r * WAYPOINT_MAP_TUNE.waypointRing, 0, Math.PI * 2);
        ctx.strokeStyle = colour;
        ctx.stroke();
      }
      const gap = WAYPOINT_MAP_TUNE.waypointGap;
      ctx.fillStyle = shade;
      ctx.fillText(m.name, sx + gap + 1, sy + 1);
      ctx.fillStyle = colour;
      ctx.fillText(m.name, sx + gap, sy);
      this.waypointDrawn.planet++;
    }
  }

  // ---- Space: the zone in three axes, turned and zoomed. ----

  private bind3d(): void {
    const c = this.canvas3d;
    c.addEventListener('pointerdown', (e) => {
      this.dragging = e.button === 0;
      this.panning3d = e.button === 2 || e.button === 1;
      this.dragMoved = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      c.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerleave', () => {
      this.hover.x = -1;
      this.hoverMoved = true;
      this.tip.hidden = true;
    });
    c.addEventListener('pointermove', (e) => {
      this.hover.x = e.offsetX;
      this.hover.y = e.offsetY;
      this.hoverMoved = true;
      if (!this.dragging && !this.panning3d) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;
      if (this.dragging) this.view.turn(dx, dy);
      else {
        // Slide the point looked at across the screen: the camera's own right and up, and the metres
        // one pixel covers at the distance looked at.
        const perPixel = (2 * this.view.orbit.distance * Math.tan(THREE.MathUtils.degToRad(this.camera3d.fov) / 2)) / Math.max(1, c.clientHeight);
        const m = this.camera3d.matrixWorld.elements;
        this.view.pan(dx, dy, perPixel, m[0], m[1], m[2], m[4], m[5], m[6]);
      }
    });
    const up = (e: PointerEvent) => {
      const clicked = this.dragging && !this.dragMoved;
      this.dragging = false;
      this.panning3d = false;
      // A click, not a drag: what is under it is picked, and empty space clears the pick.
      if (clicked) this.clicked(this.thingsAt3d(e.offsetX, e.offsetY));
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => {
      this.dragging = false;
      this.panning3d = false;
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const steps = e.deltaY > 0 ? 1 : -1;
      // The wheel always zooms toward the point under the cursor, so what is under it stays under
      // it. While the view follows a ship this reads as a zoom about the ship: the next frame puts
      // the point looked at back on it before the camera is placed.
      this.rayThrough(e.offsetX, e.offsetY);
      this.raycaster.ray.at(this.view.orbit.distance, this.scratch);
      this.view.zoomToward(steps, this.scratch.x, this.scratch.y, this.scratch.z);
    }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      const t = this.thingsAt3d(e.offsetX, e.offsetY)[0];
      if (t) this.pick(t, true);
    });
  }

  /** The picking ray through a point on the space canvas, into the raycaster (nothing allocated). */
  private rayThrough(x: number, y: number): void {
    const w = this.canvas3d.clientWidth || 1;
    const h = this.canvas3d.clientHeight || 1;
    this.scratchNdc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    this.raycaster.setFromCamera(this.scratchNdc, this.camera3d);
  }

  /** How many pixels a point of the zone stands from a place on the space canvas; Infinity behind the camera. */
  private pixelsTo(at: { readonly x: number; readonly y: number; readonly z: number }, x: number, y: number): number {
    const v = this.scratch.set(at.x, Number.isFinite(at.y) ? at.y : 0, at.z).project(this.camera3d);
    if (v.z > 1) return Infinity;
    return Math.hypot((v.x * 0.5 + 0.5) * (this.canvas3d.clientWidth || 1) - x, (-v.y * 0.5 + 0.5) * (this.canvas3d.clientHeight || 1) - y);
  }

  /** The mark under a point on the space canvas, nearest first, or null. */
  private markAt(x: number, y: number): MapMark | null {
    // A mark is small on screen — a hyperspace point is a few pixels tall at any zoom — so the pick
    // is made in screen space first: the nearest mark's middle within `pickPixels` of the cursor
    // wins, whatever it is drawn as. (The ray's own `params` are per shape and did nothing here.)
    let best: MapMark | null = null;
    let bestD = MARK_TUNE.pickPixels;
    for (const mk of this.marks) {
      if (!this.layersOn.has(mk.layer)) continue;
      const d = this.pixelsTo(mk, x, y);
      if (d < bestD) {
        bestD = d;
        best = mk;
      }
    }
    return best ?? this.bigAt(x, y);
  }

  /** The big things one points at anywhere on, by a ray: a shell's wall, or a belt's line. */
  private bigAt(x: number, y: number): MapMark | null {
    this.rayThrough(x, y);
    this.raycaster.params.Line.threshold = this.view.orbit.distance * MARK_TUNE.pickLine;
    for (const group of this.pickGroups) {
      const hits = this.raycaster.intersectObjects(group.children, false);
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        const i = hit.object.userData.markIndex as number | undefined;
        if (i !== undefined && i >= 0 && this.marks[i]) return this.marks[i];
      }
    }
    return null;
  }

  /** The keys of whatever has its name or its icon under a point on the space canvas. */
  private namesAt(x: number, y: number): Set<string> {
    const out = new Set<string>();
    for (const pool of [this.labelPool, this.groupLabelPool, this.waypointLabelPool]) {
      for (let i = 0; i < pool.used; i++) {
        const el = pool.items[i] as LabelEl;
        const dx = x - (el.placedX ?? Infinity);
        const dy = y - (el.placedY ?? Infinity);
        if (el.names && dx >= 0 && dy >= 0 && dx <= el.offsetWidth && dy <= el.offsetHeight) out.add(pool === this.groupLabelPool ? `mate:${el.names}` : el.names);
      }
    }
    return out;
  }

  /**
   * What a click on the space map fell on: every mark within reach of it, yours and the group's first and then the zone's own,
   * the nearest first, with a name or an icon as good as the mark it stands beside; else the shell or the belt it is on.
   */
  private thingsAt3d(x: number, y: number): MapThing[] {
    const named = this.namesAt(x, y);
    const reach = MARK_TUNE.pickPixels;
    const hits: { t: MapThing; d: number }[] = [];
    const look = (t: MapThing, before: number): void => {
      const d = Math.min(this.pixelsTo(t, x, y), named.has(t.key) ? reach / 2 : Infinity);
      if (d < reach) hits.push({ t, d: d - before });
    };
    for (const t of this.mine) if (this.drawn2d(t)) look(t, reach);
    this.marks.forEach((mk, i) => this.layersOn.has(mk.layer) && look(this.ofZone[i], 0));
    if (hits.length) return hits.sort((a, b) => a.d - b.d).map((h) => h.t);
    const big = this.bigAt(x, y);
    return big ? this.ofZone.filter((t) => t.key === big.key) : [];
  }

  /** A mark of the zone as the search and the cards know it. A field of rocks or a nebula has a card and is not searched for: the files give them no name a player could type. */
  private thingOf(mk: MapMark): MapThing {
    const made = mk.invented ? ', placed by us: the game kept it on its servers' : '';
    const size = mk.radius > 0 ? ` · ${distanceText(mk.radius)} across at its middle` : '';
    const lanes = mk.lanes > 0 ? ` · ${mk.lanes} docking ${mk.lanes === 1 ? 'lane' : 'lanes'}` : '';
    const [kind, what] = mk.layer === 'stations' ? (mk.key.startsWith('scenery:') ? (['station', 'It stands in this zone'] as const) : (['station', 'Station'] as const)) : mk.layer === 'points' ? (['point', 'Hyperspace point'] as const) : mk.layer === 'launch' ? (['launch', 'Launch point'] as const) : (['cloud', mk.layer === 'fields' ? 'Asteroid field' : 'Nebula'] as const);
    return makeThing({ key: mk.key, kind, name: mk.name, what: `${what}${made}`, about: mk.description, facts: `${Math.round(-mk.x)}, ${Math.round(mk.y)}, ${Math.round(mk.z)}${size}${lanes}`, x: mk.x, y: mk.y, z: mk.z, r: mk.radius, colour: LAYER_PALETTE[mk.layer], jump: mk.destination ?? '' });
  }

  /** The place picked on the System Map, picked here as well: once, when the zone's marks are in and nothing is picked yet. */
  private takePickedJump(): void {
    if (!this.takeJump || !this.marks.length) return;
    this.takeJump = false;
    const key = this.source.pickedJump?.() ?? '';
    const mark = key && !this.side.picked ? this.marks.find((m) => m.destination === key) : undefined;
    if (!mark) return;
    this.selected = mark;
    this.side.show(this.ofZone.find((t) => t.key === mark.key) ?? null);
  }

  /** The zone's rocks as one cloud of points; its stations and the rest are marks from its pack. */
  private rebuild3d(packId: string): void {
    this.objectsFor = packId;
    if (this.rocks) {
      this.scene3d.remove(this.rocks);
      this.rocks.geometry.dispose();
      (this.rocks.material as THREE.Material).dispose();
      this.rocks = null;
    }
    this.objectList.begin();
    this.source.objects(this.objectList);
    this.objectCount = this.objectList.length;
    const pos = new Float32Array(this.objectList.length * 3);
    let n = 0;
    for (let i = 0; i < this.objectList.length; i++) {
      const o = this.objectList.items[i];
      if (o.station) continue;
      pos[n++] = o.x;
      pos[n++] = o.y;
      pos[n++] = o.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, n), 3));
    this.rocks = new THREE.Points(g, new THREE.PointsMaterial({ color: this.layerHex.fields, size: 3, sizeAttenuation: false }));
    this.scene3d.add(this.rocks);
    // While the zone's pack has named no station, its placed hulls stand in for them: they are
    // counted here, where they arrive, rather than by the frame that first draws them.
    if (!this.hasStationMark) this.markPool.grow(poolWants(this.marks, LABEL_POOL).marks + this.stationObjects());
  }

  /** The zone's marks, read from its pack once: it is fetched once per zone and never changes after. */
  private rebuildMarks(packId: string, pack: MapPack | null): void {
    this.marksFor = packId;
    this.packSeen = pack;
    this.marks = marksOf(pack);
    this.hasStationMark = hasLayer(this.marks, 'stations');
    // Everything this zone wants is made here, with the zone's marks, rather than by whichever frame
    // first wants one more than any frame before it.
    const wants = poolWants(this.marks, LABEL_POOL);
    this.markPool.grow(wants.marks + (this.hasStationMark ? 0 : this.stationObjects()));
    this.shellPool.grow(wants.shells);
    this.splinePool.grow(wants.splines);
    this.labelPool.grow(wants.labels);
    this.ofZone = this.marks.map((m) => this.thingOf(m));
    this.lookAgain();
    // Whatever was picked belonged to the zone left behind.
    this.selected = null;
    this.side.show(null);
    this.takeJump = true;
  }

  /** How many of the zone's placed objects are a station's hull: what stands in while the pack has none. */
  private stationObjects(): number {
    let n = 0;
    for (let i = 0; i < this.objectList.length; i++) if (this.objectList.items[i].station) n++;
    return n;
  }

  private draw3d(packId: string, name: string): void {
    const c = this.canvas3d;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    // Made on the first frame either tab draws, and its ratio kept to the screen's on every frame.
    const r = this.mapRenderer();
    // Floored, as three sizes the buffer: rounded, a box whose size times 1.25 or 1.5 ends in more than a
    // half read as a new size on every frame and threw the buffer away each time.
    const resized = c.width !== Math.floor(w * r.getPixelRatio()) || c.height !== Math.floor(h * r.getPixelRatio());
    if (resized || this.camera3d.far !== VIEW_TUNE.far) {
      if (resized) {
        r.setSize(w, h, false);
        this.camera3d.aspect = w / h;
      }
      this.camera3d.far = VIEW_TUNE.far;
      this.camera3d.updateProjectionMatrix();
    }
    // Built once per zone, and again while the zone's objects are still arriving.
    if (this.objectsFor !== packId || (this.objectCount === 0 && this.frame % Math.max(1, MARK_TUNE.rockRetry) === 0)) this.rebuild3d(packId);
    const pack = this.source.pack();
    if (this.marksFor !== packId || this.packSeen !== pack) this.rebuildMarks(packId, pack);
    // The ships: cones the way each points, the player's in orange. Your own always shows, so the view
    // has something to follow even with the ships layer off.
    this.shipList.begin();
    this.source.ships(this.shipList);
    this.shipPool.begin();
    const shipsOn = this.layersOn.has('ships');
    const shipSize = Math.max(MARK_TUNE.shipMin, this.view.orbit.distance * MARK_TUNE.shipSize);
    let me: ShipMark | null = null;
    for (let i = 0; i < this.shipList.length; i++) {
      const s = this.shipList.items[i];
      if (s.mine) me = s;
      if (!shipsOn && !s.mine) continue;
      const m = this.shipPool.take();
      m.position.set(s.x, s.y, s.z);
      m.quaternion.set(s.qx, s.qy, s.qz, s.qw);
      m.scale.setScalar(shipSize);
      m.material = s.mine ? this.shipMine : this.shipOther;
      m.name = s.label;
    }
    this.shipPool.end();
    // A dashed line from your own mark down to the zone's plane, so its height reads.
    this.drop.visible = !!me;
    if (me) {
      const dropPos = this.drop.geometry.getAttribute('position') as THREE.BufferAttribute;
      dropPos.setXYZ(0, me.x, me.y, me.z);
      dropPos.setXYZ(1, me.x, 0, me.z);
      dropPos.needsUpdate = true;
      // The dashes run from the plane up to the mark: the near end is 0 and stays 0.
      const dropDist = this.drop.geometry.getAttribute('lineDistance') as THREE.BufferAttribute;
      dropDist.setX(1, Math.abs(me.y));
      dropDist.needsUpdate = true;
      this.view.frameShip(me.x, me.y, me.z);
    }
    const o = this.view.orbit;
    const t = this.view.target;
    this.camera3d.position.set(t.x + o.distance * Math.cos(o.pitch) * Math.sin(o.yaw), t.y + o.distance * Math.sin(o.pitch), t.z + o.distance * Math.cos(o.pitch) * Math.cos(o.yaw));
    this.camera3d.lookAt(t.x, t.y, t.z);
    // The labels are placed from this frame's camera, so its matrices are brought up to date before
    // the marks are laid out rather than by the render that follows them.
    this.camera3d.updateMatrixWorld(true);
    this.camera3d.matrixWorldInverse.copy(this.camera3d.matrixWorld).invert();
    this.takePickedJump();
    this.drawMarks(w, h);
    this.drawGuide3d(me);
    this.followButton.classList.toggle('on', this.view.follow);
    r.render(this.scene3d, this.camera3d);
    this.hover3d();
    this.sayWhere(name);
    this.frame++;
  }

  /** The line under the header: only written when what it says has changed. */
  private sayWhere(name: string): void {
    const p = this.source.player();
    const x = Math.round(-p.x);
    const y = Math.round(p.y);
    const z = Math.round(p.z);
    const heading = Math.round((THREE.MathUtils.radToDeg(p.heading) % 360 + 360) % 360);
    const s = this.said;
    if (s.name === name && s.x === x && s.y === y && s.z === z && s.heading === heading && s.objects === this.objectCount && s.follow === this.view.follow) return;
    s.name = name;
    s.x = x;
    s.y = y;
    s.z = z;
    s.heading = heading;
    s.objects = this.objectCount;
    s.follow = this.view.follow;
    const follow = this.view.follow ? 'following' : 'free (F follows)';
    this.readout.textContent = `${name} · ${x}, ${y}, ${z} · heading ${heading}° · ${this.objectCount} objects · ${follow} · click for a card, drag turns, right-drag slides`;
  }

  /** The dashed line from your mark to what you are guided to, its dashes as long on the screen at any zoom. */
  private drawGuide3d(me: ShipMark | null): void {
    const g = this.source.guide?.();
    const t = g && g.here ? this.live(g.thing) : null;
    const line = this.guideLine;
    line.visible = !!me && !!t && !t.elsewhere;
    if (!me || !t || !line.visible) return;
    const ty = Number.isFinite(t.y) ? t.y : me.y;
    const p = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    p.setXYZ(0, t.x, ty, t.z);
    p.setXYZ(1, me.x, me.y, me.z);
    p.needsUpdate = true;
    const along = line.geometry.getAttribute('lineDistance') as THREE.BufferAttribute;
    along.setX(1, Math.hypot(t.x - me.x, ty - me.y, t.z - me.z));
    along.needsUpdate = true;
    const mat = line.material as THREE.LineDashedMaterial;
    mat.dashSize = this.view.orbit.distance * 0.016;
    mat.gapSize = this.view.orbit.distance * 0.011;
  }

  /** Every mark of every layer that is on: its shape from a pool, and its name beside it. */
  private drawMarks(w: number, h: number): void {
    this.markPool.begin();
    this.shellPool.begin();
    this.splinePool.begin();
    this.labelPool.begin();
    const pointSize = Math.max(MARK_TUNE.pointMin, this.view.orbit.distance * MARK_TUNE.pointSize);
    for (let i = 0; i < this.marks.length; i++) {
      const mk = this.marks[i];
      if (!this.layersOn.has(mk.layer)) continue;
      if (drawnAsLine(mk)) {
        // A belt is its own shape: the table's radius is how thick it is, not how far it reaches,
        // so a shell of that radius at its centre would be a ball at one end of it.
        const line = this.splinePool.take();
        const spline = mk.spline!;
        const n = Math.min(spline.length, SPLINE_POINTS);
        if (line.userData.splineKey !== mk.key) {
          line.userData.splineKey = mk.key;
          const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
          for (let k = 0; k < n; k++) attr.setXYZ(k, spline[k][0], spline[k][1], spline[k][2]);
          attr.needsUpdate = true;
          line.geometry.setDrawRange(0, n);
          // The line is picked by a ray, which asks the geometry for a sphere round it once.
          line.geometry.boundingSphere = null;
        }
        line.userData.markIndex = i;
      } else if (drawnAsShell(mk)) {
        const shell = this.shellPool.take();
        shell.position.set(mk.x, mk.y, mk.z);
        shell.scale.setScalar(Math.max(MARK_TUNE.shellMin, mk.radius));
        const mat = shell.material as THREE.MeshBasicMaterial;
        // The table's colours are the ones the game's artists picked on screen, so they are read as sRGB.
        if (mk.colour) mat.color.setRGB(mk.colour[0], mk.colour[1], mk.colour[2], THREE.SRGBColorSpace);
        else mat.color.setHex(this.layerHex[mk.layer]);
        mat.opacity = mk.layer === 'nebulae' ? MARK_TUNE.nebulaOpacity : MARK_TUNE.fieldOpacity;
        shell.userData.markIndex = i;
      } else {
        const mesh = this.markPool.take();
        mesh.position.set(mk.x, mk.y, mk.z);
        mesh.scale.setScalar(mk.layer === 'stations' ? Math.max(MARK_TUNE.stationMin, mk.radius * MARK_TUNE.stationScale) : pointSize);
        mesh.material = this.markMaterials.get(mk.layer)!;
        mesh.userData.markIndex = i;
      }
      this.placeLabel(mk, w, h);
    }
    // A zone's pack arrives after the zone itself, and a zone may have none: while it has given no
    // station, the hulls the game placed stand in for them, so the map never shows nothing where a
    // station is. They carry no name, so nothing can be picked out of them.
    if (this.layersOn.has('stations') && !this.hasStationMark) {
      for (let i = 0; i < this.objectList.length; i++) {
        const o = this.objectList.items[i];
        if (!o.station) continue;
        const mesh = this.markPool.take();
        mesh.position.set(o.x, o.y, o.z);
        mesh.scale.setScalar(Math.max(MARK_TUNE.stationMin, o.radius * MARK_TUNE.stationScale));
        mesh.material = this.markMaterials.get('stations')!;
        mesh.userData.markIndex = -1;
      }
    }
    this.markPool.end();
    this.shellPool.end();
    this.splinePool.end();
    this.labelPool.end();
    this.drawGroup3d(w, h);
    this.drawWaypoints3d(w, h);
  }

  /**
   * The waypoints in space: a solid mark in each one's own colour where it stands, the tracked one larger,
   * with its name beside it. The marks share the group's shape, and so its program; a name that says the
   * same thing in the same place and colour writes nothing.
   */
  private drawWaypoints3d(w: number, h: number): void {
    this.waypointPool.begin();
    this.waypointLabelPool.begin();
    this.waypointDrawn.space = 0;
    if (this.layersOn.has('waypoints')) {
      const size = Math.max(WAYPOINT_MAP_TUNE.waypointMin, this.view.orbit.distance * WAYPOINT_MAP_TUNE.waypointSize);
      for (let i = 0; i < this.waypointList.length; i++) {
        const m = this.waypointList.items[i];
        const mesh = this.waypointPool.take();
        mesh.position.set(m.x, m.y, m.z);
        mesh.scale.setScalar(m.tracked ? size * WAYPOINT_MAP_TUNE.waypointTracked : size);
        const mat = this.waypointMaterials.get(m.colour) ?? this.waypointMaterials.get('accent')!;
        if (mesh.material !== mat) mesh.material = mat;
        this.placeWaypointLabel(m, w, h);
        this.waypointDrawn.space++;
      }
    }
    this.waypointPool.end();
    this.waypointLabelPool.end();
  }

  /** A waypoint's name over the space canvas, kept by pool slot as the group's names are. */
  private placeWaypointLabel(m: WaypointMark, w: number, h: number): void {
    this.scratch.set(m.x, m.y, m.z).project(this.camera3d);
    if (this.scratch.z > 1 || Math.abs(this.scratch.x) > 1 || Math.abs(this.scratch.y) > 1) return;
    const slot = this.waypointLabelPool.used;
    const el = this.waypointLabelPool.take();
    const px = Math.round((this.scratch.x * 0.5 + 0.5) * w) + 8;
    const py = Math.round((-this.scratch.y * 0.5 + 0.5) * h) - 8;
    const write = this.waypointLabels.place(slot, m.name, px, py);
    if (write & LABEL_TEXT) (el.lastElementChild as HTMLElement).textContent = m.name;
    if (write & LABEL_MOVE) this.moveLabel(el, px, py);
    (el as LabelEl).names = m.key;
    if (this.waypointLabelColours[slot] !== m.colour) {
      this.waypointLabelColours[slot] = m.colour;
      el.style.color = `var(--${m.colour})`;
    }
  }

  /**
   * The group in space: a solid mark where each member is, the leader's larger, with their name over
   * it. The marks and the names come from pools of the group's own size, made when the map was built,
   * so a member arriving makes nothing.
   */
  private drawGroup3d(w: number, h: number): void {
    this.groupPool.begin();
    this.groupLabelPool.begin();
    this.groupDrawn.space = 0;
    if (this.layersOn.has('group')) {
      const size = Math.max(GROUP_MAP_TUNE.memberMin, this.view.orbit.distance * GROUP_MAP_TUNE.memberSize);
      for (let i = 0; i < this.groupList.length && this.groupDrawn.space < GROUP_MAP_TUNE.cap; i++) {
        const m = this.groupList.items[i];
        if (!m.here) continue;
        const mesh = this.groupPool.take();
        mesh.position.set(m.x, m.y, m.z);
        mesh.scale.setScalar(m.leader ? size * GROUP_MAP_TUNE.leaderScale : size);
        this.placeGroupLabel(m, w, h);
        this.groupDrawn.space++;
      }
    }
    this.groupPool.end();
    this.groupLabelPool.end();
  }

  /**
   * A member's name over the canvas. What was last written is kept by the pool's slot rather than by
   * the member, because the slot a member is drawn from changes whenever the group does; a name in
   * the same place saying the same thing writes nothing.
   */
  private placeGroupLabel(m: GroupMark, w: number, h: number): void {
    this.scratch.set(m.x, m.y, m.z).project(this.camera3d);
    if (this.scratch.z > 1 || Math.abs(this.scratch.x) > 1 || Math.abs(this.scratch.y) > 1) return;
    const slot = this.groupLabelPool.used;
    const el = this.groupLabelPool.take();
    // Beside the mark and a little above it: the same offsets the zone's own labels are placed with.
    const px = Math.round((this.scratch.x * 0.5 + 0.5) * w) + 8;
    const py = Math.round((-this.scratch.y * 0.5 + 0.5) * h) - 8;
    const write = this.groupLabels.place(slot, m.label, px, py);
    if (write & LABEL_TEXT) (el.lastElementChild as HTMLElement).textContent = m.label;
    if (write & LABEL_MOVE) this.moveLabel(el, px, py);
    (el as LabelEl).names = m.key;
  }

  /** The member under a point on the space canvas, nearest first, or null: what the cursor names. */
  private groupAt(x: number, y: number): GroupMark | null {
    if (!this.layersOn.has('group')) return null;
    const w = this.canvas3d.clientWidth || 1;
    const h = this.canvas3d.clientHeight || 1;
    let best: GroupMark | null = null;
    let bestD = MARK_TUNE.pickPixels;
    for (let i = 0; i < this.groupList.length; i++) {
      const m = this.groupList.items[i];
      if (!m.here) continue;
      this.scratch.set(m.x, m.y, m.z).project(this.camera3d);
      if (this.scratch.z > 1) continue;
      const d = Math.hypot((this.scratch.x * 0.5 + 0.5) * w - x, (-this.scratch.y * 0.5 + 0.5) * h - y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  /** A label put at its pixels, which are kept: a click on it is one on what it names (`namesAt`). */
  private moveLabel(el: LabelEl, px: number, py: number): void {
    el.placedX = px;
    el.placedY = py;
    el.style.transform = `translate(${px}px, ${py}px)`;
  }

  /** A mark's name and icon over the canvas, while it is on screen and the labels are not all taken. */
  private placeLabel(mk: MapMark, w: number, h: number): void {
    if (this.labelPool.used >= LABEL_POOL) return;
    this.scratch.set(mk.x, mk.y, mk.z).project(this.camera3d);
    if (this.scratch.z > 1 || Math.abs(this.scratch.x) > 1 || Math.abs(this.scratch.y) > 1) return;
    const el = this.labelPool.take();
    const icon = el.firstElementChild as HTMLElement;
    const text = el.lastElementChild as HTMLElement;
    if (text.textContent !== mk.name) text.textContent = mk.name;
    if (el.dataset.layer !== mk.layer) {
      el.dataset.layer = mk.layer;
      el.style.color = LAYER_CSS[mk.layer];
    }
    // The client's own zone-map icon where the pack has it; a plain dot in the layer's colour where it does not.
    const url = this.icons.get(mk.layer) ?? '';
    const want = url ? '' : 'plain';
    if (icon.className !== want) icon.className = want;
    if (icon.style.backgroundImage !== url) icon.style.backgroundImage = url;
    // A label that has not moved a whole pixel is left alone, so a still picture writes no styles.
    const at = el as LabelEl;
    const px = Math.round((this.scratch.x * 0.5 + 0.5) * w) + 8;
    const py = Math.round((-this.scratch.y * 0.5 + 0.5) * h) - 8;
    at.names = mk.key;
    if (at.placedX !== px || at.placedY !== py) this.moveLabel(at, px, py);
  }

  /** Name what the cursor rests on: a rock, a mark, a ship. Asked again only once the cursor has moved. */
  private hover3d(): void {
    if (this.hover.x < 0 || this.dragging || this.panning3d) {
      this.tip.hidden = true;
      return;
    }
    // The picture moves under a still cursor while the view follows a ship, so what is named is
    // asked again when the camera has moved a little as well as when the cursor has — but only a
    // few times a second, since asking is the one thing here that makes anything (three hands back
    // an array of what a ray met).
    const near = this.view.orbit.distance * MARK_TUNE.hoverMove;
    const drifted = this.frame % Math.max(1, MARK_TUNE.selectEvery) === 0 && this.camera3d.position.distanceToSquared(this.hoverCam) > near * near;
    if (!this.hoverMoved && !drifted) return;
    this.hoverMoved = false;
    this.hoverCam.copy(this.camera3d.position);
    // The group first, then the ships: a nebula's shell can be kilometres across and would otherwise
    // name every ship inside it, and a member standing at a station should still be the one named.
    this.rayThrough(this.hover.x, this.hover.y);
    let label: string | null = null;
    const member = this.groupAt(this.hover.x, this.hover.y);
    if (member) label = member.label;
    if (!label) {
      for (const hit of this.raycaster.intersectObjects(this.shipMarks.children, false)) {
        if (!hit.object.visible) continue;
        label = hit.object.name;
        break;
      }
    }
    if (!label) {
      const mark = this.markAt(this.hover.x, this.hover.y);
      if (mark) label = mark.name;
    }
    if (!label && this.rocks) {
      // A rock is one point: it is hit within a few pixels' worth of the distance looked at.
      this.rayThrough(this.hover.x, this.hover.y);
      this.raycaster.params.Points.threshold = this.view.orbit.distance * MARK_TUNE.pickRock;
      const rocks = this.raycaster.intersectObject(this.rocks, false);
      if (rocks.length) label = 'asteroid';
    }
    if (!label) {
      this.tip.hidden = true;
      return;
    }
    this.tip.textContent = label;
    this.tip.hidden = false;
    this.tip.style.left = `${this.hover.x + 14}px`;
    this.tip.style.top = `${this.hover.y + 10}px`;
  }
}
