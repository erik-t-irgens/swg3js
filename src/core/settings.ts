// The player's settings, kept in this browser: how the mouse feels and what the graphics cost.
// Every value has a default, a range and a live effect; the menu shows them, the game applies them.
// The effects' own keys live in `fxRegistry.ts`, which the menu and a plain node test read as well.
import { FX_DEFAULTS, type FxSettings } from './fxRegistry.ts';
import { lampShadowsFor } from '../world/lamps/lampTune.ts';
import { volFillQuality, volStampQuality } from '../world/volumetrics/volSettings.ts';

export interface Settings extends FxSettings {
  /** Mouse look speed, 1 is the game's own. */
  sensitivity: number;
  invertY: boolean;
  /** Field of view in degrees, upright. */
  fov: number;
  /** Rendering resolution over the screen's, 0.5 to 2. */
  renderScale: number;
  /**
   * The upscaled edge smoothing's share of the screen's width and height (WebGPU's alone, the GPU port's pass 1, wave 6): the
   * quality tiers' lever (Low 0.6, Medium 0.7, `src/ui/qualityTiers.ts`), handed to the smoothing's `share` dial at load and
   * whenever it moves; the dial moves the share live for the session. No row of its own; WebGL never reads it.
   */
  smoothingShare: number;
  shadows: boolean;
  /** Shadow map edge per cascade: 1024, 2048 or 4096. */
  shadowMapSize: number;
  /** How far the cascades reach, metres. */
  shadowDistance: number;
  /** Shadow blur in map texels, 1 crisp to 3 soft. */
  shadowSoftness: number;
  /** Placed buildings and props this big (radius, metres) and up cast shadows, what players put down included. */
  shadowCasterRadius: number;
  /**
   * The rooms' lights (Map-maker II's wave of the rooms' lights): how many spot lamps the room pool can light beside its eight
   * points, and how many of all its lamps may have a shadow at once (0, 2, 4 or 8). Every room program is built for both, so
   * moving either builds them again behind a short loading screen. Nought each: the rooms as SOE lit them.
   */
  roomLightSpots: number;
  roomLightShadows: number;
  // The flora's own (wave 8): what of it is drawn, how far, and what casts and takes the sun's shadow. Scene
  // content, not an effect, and nothing here builds a shader program in play (`src/world/floraSettings.ts`).
  /** The terrain's own grass, flowers and small plants round you. */
  grass: boolean;
  /** The grass's reach over the world's own (20 to 32 m), 0.5 to 3; the window of chunks built follows it. */
  grassReach: number;
  /** A share of the grass's tufts kept, 0.25 to 1. */
  grassDensity: number;
  /** The far hills' tree cards. */
  farCards: boolean;
  /** The far cards' reach over the world's own end (500 to 1000 m), 1 to 2. */
  farCardReach: number;
  /** The small plants' reach, times the world's own plant distance (never under 64 m), 1 to 4. */
  floraPlantReach: number;
  /** Metres the trees are drawn to (0: as far as the ground); past it the far tree cards stand in for them. */
  floraTreeReach: number;
  /** Trees, planted and placed, cast shadows. */
  floraTreeShadows: boolean;
  /** Small plants cast shadows, at their finest level only. */
  floraPlantShadows: boolean;
  /** The grass near you casts shadows (the original's never did). */
  grassShadows: boolean;
  /** Shadows fall on the grass and on the far tree cards. */
  grassTakesShadows: boolean;
  /** The far tree cards cast shadows (only where they stand inside Shadow distance). */
  farCardShadows: boolean;
  /** Whether a leaf takes its own tree's shadow: 'self' no (the owner's), 'all' yes, 'none' no shadow on leaves at all. */
  leafShadows: string;
  /** Multiplier over the planet's own fog density. */
  fog: number;
  /**
   * The sky on WebGPU (the GPU port's pass 2, wave 1, `src/sky/skyMode.ts`): 1 ours (the air's sky, sun discs and haze), 0
   * SWG's (today's sky exactly). Read once as the game loads; WebGL never reads it.
   */
  skyAir: number;
  /**
   * The GPU port's pass 3 clouds (`src/sky/clouds/`), our sky's on WebGPU: on (the owner's ask of 30 November, so the clouds
   * are there to explore without a console line) or off, the sky's own cloud sheets as before. Not the Volumetrics section's
   * older clouds (`volClouds`), which WebGPU never draws. WebGL and SWG's sky never read it.
   */
  skyClouds: boolean;
  /**
   * The player's own over the quality's for those clouds (`src/ui/qualityStarts.ts`, `OWN_SETTINGS`), each −1 while the quality decides:
   * the frames a second the clouds make room for; whether they give way at all (1 on, 0 off); the size of their picture, a share of the
   * display each way; whether they are cut as finely as at Ultra whatever the quality (1 on, 0 off); how far the flat and high ones are
   * drawn, kilometres.
   */
  cloudFps: number;
  cloudGiveWay: number;
  cloudSharpness: number;
  cloudFine: number;
  cloudReach: number;
  /** How strongly the normal maps bend the lighting, 0 flat to 2 doubled. */
  normalStrength: number;
  /** Tone mapping exposure (WebGL's row; WebGPU's is `exposureStops`). */
  exposure: number;
  /**
   * The GPU port's pass 2, wave 2 (`src/sky/exposure/`), WebGPU's rows: the eye's compensation in stops (-2 to 2, nought at
   * start: the eye's own exposure), and the eye adaptation (1 on: the scene measured and eased like an eye; 0 off: the
   * exposure follows the sun's height). WebGL never reads them.
   */
  exposureStops: number;
  eyeAdapt: number;
  /** How many of the largest sizes of the models' pictures are left out as they are read: 0 full, 1 half and 2 a quarter as sharp. Only of those packed for the card, which bring their smaller sizes (`src/world/packedPictures.ts`). */
  pictureSharpness: number;
  /** How far placed objects (buildings, props) load, as a scale of the game's ranges. */
  objectReach: number;
  /** Detailed ground chunks around the player, in chunks each way. */
  terrainRadius: number;
  /** Coarse far tiles each way. */
  farRadius: number;
  /**
   * The far ground drawn as rings from the world's bake to the Terrain distance (the horizon pass), or, off, as today's
   * far tiles to the Far ground radius. On for everyone since the pass's last step (the owner, 2026-11-09: "this should
   * ship for everyone"); a world with no bake on disk draws the far tiles as before.
   */
  farRings: boolean;
  /** How far the rings reach, kilometres, −1 while the quality decides (`qualityStarts.ts`; the fog and reversed depth hold it shorter). */
  terrainDistance: number;
  /** The far tree cards on past their own distance as far as the rings reach (the horizon's fifth wave, §1b Q11); off until its cost is known. */
  farCardsHorizon: boolean;
  /**
   * How far the rings draw the near ground's own look (its pictures, alternates, masks, tint, bump and gloss), kilometres;
   * past it they fade into the bake's per-tile mean (the horizon pass's third wave).
   */
  groundDetailDistance: number;
  /**
   * How far the rings keep the near ground's own 2 m shape (the horizon pass's wave 3b), kilometres; past it they give way
   * to 4 m and then 8 m, never coarser than they were without it. Nought is the rings' shape of before.
   */
  terrainShapeDetail: number;
  /**
   * The rings' shape window's samples a side (wave h6a): 1,024 (2 km of 2 m heights round you, the Terrain shape detail to
   * 0.7 km) or 2,048 (4 km, to 1.55 km), at about 18 MB more on the card and 28 MB more on the CPU (the window's heights and
   * the raw grids kept beside the worker's blocks) and four times the worker's fill.
   */
  terrainShapeWindow: number;
  /** How many creatures and NPCs the spawner may have out at once (nothing the world itself stands is counted). */
  mobileCap: number;
  /** Metres past which a creature or NPC holds its pose until it comes nearer. */
  mobileAnimRange: number;
  // Interactive water: a height field forced by an overhead render of whatever is in the water,
  // so a ripple takes the shape of the thing that made it. Scene content, not an effect: it works
  // with the effects off, and its cost does not depend on how much water is on screen.
  waterRipples: boolean;
  /** Grid a side: 256, 512, 768 or 1024. Reach grows with it, so the texel shrinks either way. */
  waterRippleDetail: number;
  /** How tall ripples stand, 1 the tuned height. */
  waterRippleHeight: number;
  /** How long they linger, 0 a dead pond to 1 a bathtub. */
  waterRipplePersistence: number;

  // The weather: scene content, not an effect, so these work with the effects off.
  /** Rain, dust storms and snow as the planet's environment rows have them. */
  weather: boolean;
  /** How many sheets, clouds and flakes fall: 1 as the game has them (0.25 .. 1.5). */
  weatherDensity: number;
  /** How solid the falling rain looks: 1 is the game's own sheets, lower lets more through (0.1 .. 1). */
  rainOpacity: number;
  /** Rain wets and glosses surfaces and leaves puddles; snow settles. */
  wetSurfaces: boolean;
  /** The clouds' storms flash with lightning. Off, none shows at all, for eyes that flashing lights harm. */
  lightningFlashes: boolean;
  /** -1 the schedule; 0..4 hold that level of the area's own rows. */
  weatherForce: number;
  /** 0 the area's own effect; 1 rain, 2 dust storm, 3 snow in its place. */
  weatherKind: number;
  /** Life Day's areas: -1 in season (15 December to 5 January), 1 always, 0 never. */
  lifeDay: number;
  /**
   * The holidays' dressing (`src/world/holidays.ts`), each -1 in its season, 1 always, 0 never, taken at the next arrival
   * whether the weather is on or not: the Galactic Moon Festival's (Halloween: 20 October to 4 November), Love Day's (7 to
   * 21 February) and Empire Day's with Remembrance Day's (1 to 21 May). Life Day's dressing follows `lifeDay`.
   */
  halloween: number;
  loveday: number;
  empireday: number;
  // Sound. One slider for everything and one per layer, so a bed can be turned down without
  // losing the footsteps; the switches are the things a player may simply not want.
  /** Everything, 0 to 1. */
  soundMaster: number;
  /** The area beds, the room beds and the world's placed emitters. */
  soundAmbience: number;
  /** Weapons, explosions, machines and items. */
  soundEffects: number;
  /** Creatures, people and droids, and the emote voices. */
  soundVoices: number;
  /** Feet, on any surface. */
  soundFootsteps: number;
  /** Speeders, ships and their engines. */
  soundVehicles: number;
  /** The panels' own clicks. */
  soundInterface: number;
  /** Music; nothing plays on it until the music pass, so the menu does not show it yet. */
  soundMusic: number;
  /** Head-related panning, which places a sound around the head rather than across the speakers. */
  soundHeadphones: boolean;
  /** A little echo in rooms and halls. The amounts are ours; the client's are not in the archives. */
  soundRoomEcho: boolean;
  /** Keep playing while the tab is in the background. */
  soundInBackground: boolean;
  /** Which lightsaber sounds: 'jka' Jedi Academy's, 'swg' the game's own. */
  soundSabers: string;
  /** A nebula's lightning takes shields and armour off a ship it strikes; off, a strike only flashes. */
  nebulaLightningDamage: boolean;
  /**
   * How solid the nebulae are, 0 to 1: their sheets and the haze inside one together, and how much
   * they dim the lens flare with them. 1 is as they are drawn; 0 is none at all.
   */
  nebulaOpacity: number;
  /**
   * How a space zone's nebulae are drawn on WebGPU (the GPU port's pass 2, wave 4b, `src/space/nebulaForm.ts`): -1 by the
   * quality tier (Sheets below High, Volumes from High), 0 Off, 1 Sheets (SWG's own), 2 Volumes (the sheets, and the zone's
   * gas drawn as a true volume where it has one: Kessel's Maelstrom). WebGL never reads it: its nebulae are the sheets.
   */
  nebulaForm: number;
  // The screen's own display. Every number here is ours -- the game's own interface is not read for
  // any of it -- and every one of them is invented; they are kept together so they can be judged
  // together, and `__debug.hud({ ... })` moves the first two live without opening the menu.
  /** How large the display is drawn, 0.75 small to 1.5 large; 1 is what it was designed at. */
  hudScale: number;
  /** Device pixels per screen pixel on the overlay: 1 cheap, 2 sharper hairlines on a dense screen. */
  hudDpr: number;
  /** The flown ship's shields, armour, hull and its row of part squares. */
  hudShipCondition: boolean;
  /** The bracket, the name, the range and the bars on the ship targeted. */
  hudTargetBlock: boolean;
  /** The speed, gun and booster arcs around the reticle in flight. */
  hudArcs: boolean;
  /** A race run's block: the countdown, the lap, the time, the splits against the best, and the gates ahead drawn on the overlay. */
  hudRaceBlock: boolean;
  /** The bottom-left line where everything that happens is said. */
  hudMessages: boolean;
  /** How many of those lines stand at once in the classic display, 3 to 8; and in the hologram one, 1 to 8. */
  hudMessageLines: number;
  hudNewsLines: number;
  /** The long line under the display that names every key. Off: the action bar names the keys now. */
  hudFullPrompts: boolean;
  /** The arc on the side a blow came from. The red flash underneath it is not switched off by this. */
  hudDamageArc: boolean;
  /** Small numbers rising where a blow lands. Off: the game said its results in words, not numbers. */
  hudDamageNumbers: boolean;
  /** The name and the health of whatever the crosshair is on, drawn over its head. */
  hudNameplate: boolean;
  /** A crosshair for a Jedi as well as a Bounty Hunter, since a Force power is aimed too. */
  hudJediCrosshair: boolean;
  /** The grapple's diamond where the dart would bite: drawn whether or not the hook is ever fired, so it has a switch. */
  hudGrappleMark: boolean;
  /** The minimap at the top left: the planet's own picture round you, with your waypoints on it. */
  hudMinimap: boolean;
  /** Metres from the minimap's middle to its rim, 300 to 3200. */
  hudMinimapRange: number;
  /** North at the top of the minimap; off, the map turns so the way you face is up. */
  hudMinimapNorthUp: boolean;
  /** Your waypoints marked where they stand in the world. */
  hudWaypointMarks: boolean;
  /** The same marks while flying a ship. */
  hudWaypointMarksInFlight: boolean;
  /** The jobs followed, down the right edge under the group's roster. */
  hudTracker: boolean;
  /** In the hologram display they step aside a few seconds after anything on them changed; one with a clock running stays. */
  hudTrackerFade: boolean;
  /** The same while flying a ship. */
  hudTrackerInFlight: boolean;
  /** The frame rate alone at the top right, no box, as `62 fps`. */
  hudFps: boolean;
  /** The weather in a word or two under the minimap (in its place when it is off); never in space or a dungeon. */
  hudWeather: boolean;
  /** The world's time of day just above the minimap's coordinates. */
  hudClock: boolean;
  /** Where the bars, the weapon mark and the action bar stand: 'left', 'middle' or 'right' (left and right mirror each other). */
  hudBlockAlign: string;
  /** How the Force bar meets the health bar: 'over' (laid over its edge, in front) or 'inside' (half a pill along the edge). */
  hudForceLook: string;
  /** Which of the health bar's edges the Force bar is on: 'lower' or 'upper'. */
  hudForceEdge: string;
  /** The weapon mark's lightsaber draws its blade in and out with the real one; off, its blade stands out always. */
  hudMarkBlade: boolean;
  /** Health, Force, stamina and breath stay up when full instead of going away (for judging their size and place). */
  hudBarsKept: boolean;
  /** The lines between the action bar's cells (and the use prompt's actions): 'short' (`slotLineShare` of the bar's height) or 'full'. */
  hudSlotLines: string;
  /** A soft blur of the world behind the use prompt and the long prompt line. */
  hudPromptBlur: boolean;
  /** The interface's colour theme, by its word in `THEMES` (`src/core/themes.ts`): 'default' is the palette as it stands. */
  hudTheme: string;
  /** Which display is up: the hologram one with one of its three maps (`src/ui/holo/holoPlate.ts`), or `classic`, the one before it. */
  hudLook: string;
  /** The hologram display's titles a second time in Aurebesh: under the word, over it, or not at all. */
  hudAurebesh: string;
  /** Where its slots stand on foot: beside the map, or in the middle. */
  hudSlotsAt: string;
  /** How far from you its map's rim is, in metres: on foot, and at any controls. */
  hudMapReach: number;
  hudMapReachAboard: number;
  /** How strong the land on its map is, and how strong its sights are: 1 is as they were drawn. */
  hudMapStrength: number;
  hudSightStrength: number;
  /** The land standing up and the models beside it, which take a small drawing surface of their own on the graphics card. */
  hudHolograms: boolean;
  /** Whoever means you harm marked on its map on foot. */
  hudMapHostiles: boolean;
  /** How the windows look, one of `HUD_WINDOWS`, and whether the world goes soft behind them (`src/ui/windowFrames.ts`). */
  hudWindows: string;
  hudWindowBlur: boolean;
  /** How dark it is under the words that stand over the world with no window round them in the glass look: the chat's log and the emote wheel (`HUD_WORDS_DARK`). */
  hudWordsDark: number;
  // Gameplay.
  /**
   * The developer's tools (`src/ui/devTools.ts`): their key, their button in the Escape menu and their strip of windows. Off, none of
   * the three is there. A server may keep them to its admin whatever this says.
   */
  devTools: boolean;
  /**
   * How hard the world's own people and creatures are: one scale on their health and their blows,
   * 1 their own numbers (`src/world/difficulty.ts`). Never the player's or another player's.
   */
  difficulty: number;
  /**
   * How Restuss stands when you next arrive on Rori with no server's word on it: the living launch city or its ruins
   * (`src/world/worldState.ts`). Kept as the world state's own setting (`swg.world.restuss`), which this mirrors;
   * a server that keeps one stands it for everybody.
   */
  restuss: 'living' | 'ruins';
  /**
   * Whether SOE's earlier objects stand when you next arrive on a world that has them, with no server's word on it
   * (`src/world/worldState.ts`'s `soe`): the worlds as SOE left them, or with what older publishes placed. Kept as the
   * world state's own setting (`swg.world.soe`), which this mirrors, as `restuss` is.
   */
  soe: 'final' | 'earlier';
  /**
   * A Force push, pull or repulse knocks a body when its wave reaches it (dodgeable), rather than at the press
   * (`src/combat/forceWaveTune.ts`). Gameplay: it reads no graphics setting.
   */
  forceKnockTravels: boolean;
  /** How fast a Force power's wave runs, and with it the knock, times the air's own wave (0.25 to 4). */
  forceWaveSpeed: number;
  // The volumetrics' scene content (src/world/volumetrics/volSettings.ts speaks for these): the moving air, the dust it
  // carries and the light through it, each with its own detail, what may stir it, and how far the game's own storm
  // sheets thin while the dust draws a storm. The master and the volume's own keys are the effects' (fxRegistry.ts).
  /** The air moves: one layer of it over the ground near you, stirred by engines, blasts and the Force. */
  volAir: boolean;
  /** Cells across the air's 192 m square: 64, 96, 128, 160 or 192. */
  volAirDetail: number;
  /** Pressure steps a solve, 8 to 40. */
  volAirSolve: number;
  /** Solver steps a second: 30 or 60. */
  volAirRate: number;
  /** The air carries dust off sand and dirt, and none off rock, paving or water. */
  volDust: boolean;
  /** The dust's own grid as a multiple of the air's: 2, 3, 4 or 6. */
  volDustDetail: number;
  /** The motes behind a machine are grains thrown up that fall back to the sand, not motes that only rise. */
  volKickUp: boolean;
  /** The dust shades itself toward the sun: a lit face and a dark heart. */
  volLight: boolean;
  /** The light's grid as a multiple of the air's: 1, 2 or 3. */
  volLightDetail: number;
  /** Steps toward the sun, 12 to 40. */
  volLightSteps: number;
  /** How far the game's own storm sheets thin while the dust draws the storm, 0 (kept) to 1 (stood down). */
  volStormThin: number;
  /** Every engine and every hovering hull stirs the air. */
  volFromEngines: boolean;
  /** The Force push, pull and repulse stir the air. */
  volFromForce: boolean;
  /** Grenades, mines, charges, splash and wrecks stir the air. */
  volFromBlasts: boolean;
  /** The ground's pattern drifts under a strong jet and heals back (the carried offsets). */
  volSand: boolean;
  /** The carried offsets' grid as a multiple of the air's: 2, 3, 4 or 6. */
  volSandDetail: number;
  /** Footprints, ruts, scour pits and craters pressed into the ground. */
  volPrints: boolean;
  /** The dents' texels over their 128 m square: 1024, 2048 or 4096. */
  volPrintDetail: number;
  /** How strongly the blowing sand shows over the still ground, 0 (none) to 1. */
  volArtSand: number;
  /** How deep the dents show, their bent light and their darkening, 0 (none) to 1.5. */
  volArtPrints: number;
  /** How dark the dust's shadow on the ground is, 0 (none) to 1. */
  volArtShade: number;
  /** A footstep on ground that keeps marks presses a dent rather than laying a decal. */
  volFromFeet: boolean;
  /** How bright the dust is drawn, 0 to 2 (1 the first wave's light, 0.6 the start). */
  volDustBright: number;
  /** How strongly the dust shades itself toward the sun, 0 (not at all) to 2 (1 the march's own extinction). */
  volDustSelfShadow: number;
  /** Layers of air over the ground (the third wave): 1, 2 or 3; the higher carry smoke and high dust on the faster wind. */
  volAirLayers: number;
  /** The air carries smoke: blasts, wrecks, burning engines and the gas clouds. */
  volSmoke: boolean;
  /** Ground fog on the mornings and evenings a world's day draws foggy. */
  volFog: boolean;
  /** Smoke's and fog's own grid as a multiple of the air's: 1, 2 or 3. */
  volSmokeDetail: number;
  /** How the dust breaks into wisps: 0 off, 1 bands, 2 noise, 3 noise ×2. */
  volDustWisps: number;
  /** A dust field for each layer of air, so high dust really runs ahead of low (Ultra only). */
  volDustLayers: boolean;
  /** The air carries particles besides dust (the fourth wave): leaves, puffs of sand, spray, fine streaks. */
  volParticles: boolean;
  /** Each kind on its own: leaves off grass and forest floor, puffs off sand, spray off water, fine streaks in a storm or a strong wash. */
  volLeaves: boolean;
  volPuffs: boolean;
  volSpray: boolean;
  volStreaks: boolean;
  /** How many particles the air holds, a share of High's: 0.5, 1 or 2. */
  volParticleDetail: number;
  /** Leaves take the sun's shadow. */
  volParticleShadows: boolean;
  /** Rain of ours, carried by the air round buildings. */
  volRain: boolean;
  /** Snow of ours by the same drops (off until the owner says). */
  volSnow: boolean;
  /** Drops in the box round you: 4096, 8192, 16384 or 32768. */
  volRainDetail: number;
  /** How far the game's own rain and snow sheets stand down while ours falls, 0 (kept) to 1 (stood down). */
  volRainThin: number;
  volSnowThin: number;
  /** The fifth wave's: water has a current the wind and whatever stirs it drives, its surface detail and ripples carried by it. */
  volCurrent: boolean;
  /** The liquid tile's cells over the 192 m square: 64, 96, 128 or 192. */
  volLiquidDetail: number;
  /** Lava's crust is carried by the lava's own flow and torn where something stirs it. */
  volLava: boolean;
  /** How far the current moves the water's own surface detail and carries the ripples, 0 (today's) to 1. */
  volArtWater: number;
  /** How far the crust is carried and torn, 0 (today's) to 1. */
  volArtLava: number;
  /** The sixth wave's: the grass near you leans in the moving air at its foot (a twin of its one material). */
  volGrass: boolean;
  /** How far the moving air bends the grass, 0 (today's) to 1. */
  volArtGrass: number;
  /** Other players' rides stir the air on this screen (from where it draws them, with a thrust of ours). */
  volFromPeers: boolean;
  /**
   * The seventh wave's: one wind every reader takes, updated by the weather -- a profile for each kind of weather over the
   * game's own Wind Speed Scale, travelling gusts every player sees alike, the calm day's dirt (`volWind`); dust devils
   * (`volWindDevils`); the trees taking each gust where they stand, chosen at an arrival (`volWindTrees`); and how strong
   * the gusts, the devils and the gust shed are over the game's own wind, 0 (today's) to 1.5 (`volArtWind`).
   */
  volWind: boolean;
  volWindDevils: boolean;
  volWindTrees: boolean;
  volArtWind: number;
  /**
   * The seventh wave's clouds (their switch, quality and strength are the effects', `fxRegistry.ts`): the weather map's
   * texels over its 52 km square (`volCloudsWeather`: 256, 512 or 1024); the gusts streaming a cloud's edges
   * (`volCloudsSmear`); the low deck in rain and overcast (`volCloudsLow`) and the holes a hull punches in it
   * (`volCloudsHoles`); how bright the clouds are lit, 0 to 2 (`volCloudsBright`); how far the game's own pictures shape the
   * decks, 0 to 1 (`volCloudsArt`); and the share of the sky's top sheet kept over the deck as a painted veil, 0 to 1
   * (`volCloudSheets`).
   */
  volCloudsWeather: number;
  volCloudsSmear: boolean;
  volCloudsLow: boolean;
  volCloudsHoles: boolean;
  volCloudsBright: number;
  volCloudsArt: number;
  volCloudSheets: number;
  /** The terrain's ribbons drawn: the strips of lava (or water) its ribbon affectors lay down a slope (Mustafar's lava falls), which the game never drew. */
  waterRibbons: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  invertY: false,
  fov: 60,
  renderScale: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2),
  // The smoothing dial's own start (`TAA_TUNE.share`): the design's "about 70%", the Medium tier's.
  smoothingShare: 0.7,
  shadows: true,
  shadowMapSize: 2048,
  shadowDistance: 320,
  shadowSoftness: 1.4,
  shadowCasterRadius: 1.2,
  // Nought, both: every room's program is the one it always was. A spot put down in the world editor lights nothing until the
  // first is moved, and no lamp has a shadow until the second is.
  roomLightSpots: 0,
  roomLightShadows: 0,
  // The flora's: every default is what the game drew before the page had a Flora section, but the two the wave
  // added, and each says whose it is. Ours throughout unless it says otherwise.
  grass: true,
  grassReach: 1,
  grassDensity: 1,
  farCards: true,
  farCardReach: 1,
  floraPlantReach: 2,
  floraTreeReach: 0,
  floraTreeShadows: true,
  floraPlantShadows: false,
  // Off: the client's grass cast nothing, and casting adds up to three times the grass's vertex work.
  grassShadows: false,
  // On (new): the client's shadow volumes darkened whatever was drawn inside them, the grass included (inferred).
  grassTakesShadows: true,
  farCardShadows: false,
  // The owner's: no leaf takes its own tree's shadow.
  leafShadows: 'self',
  fog: 1,
  skyAir: 1,
  // On: the owner's ask (30 November), the new clouds there from the start under our sky.
  skyClouds: true,
  // By the quality, all five, until a player moves one (`qualityTiers.ts`' table holds the numbers).
  cloudFps: -1,
  cloudGiveWay: -1,
  cloudSharpness: -1,
  cloudFine: -1,
  cloudReach: -1,
  normalStrength: 1,
  exposure: 1,
  exposureStops: 0,
  eyeAdapt: 1,
  // Full for everyone, whatever the card: the owner's word.
  pictureSharpness: 0,
  objectReach: 1,
  terrainRadius: 6,
  farRadius: 6,
  farRings: true,
  terrainDistance: -1,
  farCardsHorizon: false,
  groundDetailDistance: 2.5,
  terrainShapeDetail: 0.7,
  terrainShapeWindow: 1024,
  mobileCap: 40,
  mobileAnimRange: 160,
  waterRipples: true,
  waterRippleDetail: 512,
  waterRippleHeight: 1,
  waterRipplePersistence: 0.85,
  weather: true,
  weatherDensity: 1,
  rainOpacity: 0.55,
  wetSurfaces: true,
  lightningFlashes: true,
  weatherForce: -1,
  weatherKind: 0,
  lifeDay: -1,
  // Each in its season, as Life Day is [the owner, 2026-10-31: "a switch like the snow for life day"].
  halloween: -1,
  loveday: -1,
  empireday: -1,
  soundMaster: 0.8,
  soundAmbience: 1,
  soundEffects: 1,
  soundVoices: 1,
  soundFootsteps: 1,
  soundVehicles: 1,
  soundInterface: 0.7,
  soundMusic: 1,
  soundHeadphones: false,
  soundRoomEcho: true,
  soundInBackground: false,
  soundSabers: 'jka',
  nebulaLightningDamage: true,
  nebulaOpacity: 0.1,
  // By the quality tier (the design's 2.9: only High starts on the volumes, Sheets below it).
  nebulaForm: -1,
  hudScale: 1,
  hudDpr: 1,
  hudShipCondition: true,
  hudTargetBlock: true,
  hudArcs: true,
  // Ours, and on: a run with no clock and no gates on the screen is not a race anybody can run.
  hudRaceBlock: true,
  hudMessages: true,
  hudMessageLines: 8,
  hudNewsLines: 3,
  // Invented, and off: the short action bar now puts the key you have bound on every action it
  // offers, so the long line is no longer the only place a key is named. It stays as a switch so
  // that the short bar can be judged against it -- turn it on, and whatever the bar has hidden is
  // the thing to say -- but it is not on by default, or both are on the screen at once and there is
  // nothing to compare.
  hudFullPrompts: false,
  // Invented, like every other default in this block: the arc, the nameplate and the Jedi's
  // crosshair start on because they say something the screen otherwise does not say at all, and the
  // floating numbers start off because the game put its combat results in words and the message line
  // is where those words go. All four are switches on the Interface page.
  hudDamageArc: true,
  hudDamageNumbers: false,
  hudNameplate: true,
  hudJediCrosshair: true,
  // On, the owner's answer: it is the only way to aim the hook, and it shows nearly everywhere outdoors.
  hudGrappleMark: true,
  // Ours, all five: the minimap and the marks start on because they are the only way a waypoint is
  // seen without opening the map; eight hundred metres is the design's reach, and north up is how the
  // map window itself is drawn.
  hudMinimap: true,
  hudMinimapRange: 800,
  hudMinimapNorthUp: true,
  hudWaypointMarks: true,
  hudWaypointMarksInFlight: true,
  // Ours, both: the jobs followed stand on the screen on foot, and stand aside at a ship's controls, where
  // the flight display has the right edge's attention.
  hudTracker: true,
  hudTrackerFade: true,
  hudTrackerInFlight: false,
  // The interface rewrite's first wave (the owner's, 19 November 2026): the frame rate and the clock are switches that
  // start off, the weather's word one that starts on. The block stands in the middle, where it always stood; the Force
  // bar's two switches the owner did not name start where today's look is closest: laid over, on health's lower edge.
  hudFps: false,
  hudWeather: true,
  hudClock: false,
  hudBlockAlign: 'middle',
  hudForceLook: 'over',
  hudForceEdge: 'lower',
  // The owner's answer of 19 November 2026 on the weapon mark's blade drawing in and out with the real one: "Start on not off".
  hudMarkBlade: true,
  // The owner's ask of 20 November 2026, to size the bars and judge them: a switch that keeps them up when full. Off to
  // begin with, so the bars still go away when full as he first asked.
  hudBarsKept: false,
  // The interface rewrite's second wave: the lines between the action bar's cells start at about 80% of the bar's height,
  // the full-height line a switch away (the wave's default, not yet answered); the blur behind the use prompt starts off
  // (the owner's tab: blurring the world behind it costs the graphics card a little every frame).
  hudSlotLines: 'short',
  hudPromptBlur: false,
  // The Colours switch (the second wave, item 11): Default, the palette as it stands (the wave's default, not yet
  // answered), kept with the other settings in this browser.
  hudTheme: 'default',
  // The hologram display (the owner's pick of 1 January 2027): its round map, which lies down into an oval as you take any
  // controls; titles with their Aurebesh under them; the slots beside the map.
  hudLook: 'round',
  hudAurebesh: 'under',
  hudSlotsAt: 'beside',
  hudMapReach: 200,
  hudMapReachAboard: 900,
  hudMapStrength: 1,
  hudSightStrength: 1,
  hudHolograms: true,
  // Off: who is near you is yours to find out.
  hudMapHostiles: false,
  // The owner's pick of 1 January 2027: the curved glass, with the world soft behind it.
  hudWindows: 'glass',
  hudWindowBlur: true,
  // Where the smallest words of the log are five to one against sand at noon, and the sand still seen; the owner's to move.
  hudWordsDark: 0.74,
  // On for everybody: until a ride can be bought or found, a game without them has none but the garage's.
  devTools: true,
  // Ours, and one: every body stands at its own numbers until the player says otherwise.
  difficulty: 1,
  // The owner's (2026-10-19, the pass's design §10 Q1): Restuss stands as its ruins, how SOE's live game ended.
  restuss: 'ruins',
  // The map fixes design §5: the worlds as SOE left them, the earlier objects a switch away.
  soe: 'final',
  // The owner's (2026-10-24, the volumetrics design's Q16: "Let's make it both"): a Force power's knock travels with its
  // wave, at the air's own pace; the switch off puts back the instant knock to compare.
  forceKnockTravels: true,
  forceWaveSpeed: 1,
  // The volumetrics': every switch on under the master (which is off, an effects key), every detail at the High
  // preset (`VOL_PRESETS` in volSettings.ts), and the storm sheets thinned to half while the dust draws the storm
  // (ours, the design's Q7: their streaks show the wind at a scale the air's cells cannot).
  volAir: true,
  volAirDetail: 128,
  volAirSolve: 20,
  volAirRate: 60,
  volDust: true,
  volDustDetail: 4,
  volKickUp: true,
  volLight: true,
  volLightDetail: 2,
  volLightSteps: 26,
  volStormThin: 0.5,
  volFromEngines: true,
  volFromForce: true,
  volFromBlasts: true,
  // The second wave's: the ground's effects on and at High, and every art dial at the demo's full look (the owner's to
  // turn down; at nought each leaves the ground's own art exactly as it is).
  volSand: true,
  // ×2 from the sixth wave (the design's decision 54): from wave 2b the offsets carry a smooth field and the grains are
  // the picture's, so twice the air's grid draws the same at a quarter of the memory (`VOL_QUALITY_MOVED` moves a file's
  // old preset row onto its new one).
  volSandDetail: 2,
  volPrints: true,
  volPrintDetail: 2048,
  volArtSand: 1,
  volArtPrints: 1,
  volArtShade: 1,
  volFromFeet: true,
  // Wave 2b's look of the dust [ours, the design's §2.8]: at 0.6 fresh dust on sand at noon comes out about its
  // ground's own brightness; at a self-shadow of 1 the dust shades itself exactly as the march's own extinction says.
  volDustBright: 0.6,
  volDustSelfShadow: 1,
  // The third wave's, at the High preset: three layers of air, smoke and fog on, their grid twice the air's, the dust's
  // wisps one octave of noise; a dust field a layer is Ultra's alone (the owner's Q19) and starts off.
  volAirLayers: 3,
  volSmoke: true,
  volFog: true,
  volSmokeDetail: 2,
  volDustWisps: 2,
  volDustLayers: false,
  // The fourth wave's, at the High preset: every kind on, the count High's, the leaves in the sun's shadow; our rain on
  // and our snow off until the owner says (the design's Q13); the game's own rain and snow sheets stood down while ours
  // falls (ours, Q12: their one lean for the whole sky against each drop's own reads as two rains).
  volParticles: true,
  volLeaves: true,
  volPuffs: true,
  volSpray: true,
  volStreaks: true,
  volParticleDetail: 1,
  volParticleShadows: true,
  volRain: true,
  volSnow: false,
  volRainDetail: 16384,
  volRainThin: 1,
  volSnowThin: 1,
  // The fifth wave's, at the High preset: the current and the crust on, the liquid tile 128 cells over the square, and
  // both art dials at their full look (at nought each leaves the water's and the lava's own art exactly as it is).
  volCurrent: true,
  volLiquidDetail: 128,
  volLava: true,
  volArtWater: 1,
  volArtLava: 1,
  // The sixth wave's: the grass leans in the moving air, its art at its full look (at nought the grass is exactly as it
  // is), and other players' rides stir the air.
  volGrass: true,
  volArtGrass: 1,
  volFromPeers: true,
  // The seventh wave's (under the master, which starts off): the unified wind, its devils and the trees' gust form on,
  // the wind's art at its full look (at nought, the same as `volWind` off, the wind is today's for every reader).
  volWind: true,
  volWindDevils: true,
  volWindTrees: true,
  volArtWind: 1,
  // The seventh wave's clouds (under the master, off), at the High preset: the weather map at 512 texels, the smear, the
  // low deck and its holes on; both look dials at their full look, and none of the sky's own sheets kept over the deck
  // (the design's decision 90: drawn as well they are the cloud twice over).
  volCloudsWeather: 512,
  volCloudsSmear: true,
  volCloudsLow: true,
  volCloudsHoles: true,
  volCloudsBright: 1,
  volCloudsArt: 1,
  volCloudSheets: 0,
  // Off (ours, the owner's standing order for the pass: off, the game is today's): the terrain's ribbons were never drawn
  // here, and drawing them is a look of the world beside the water's own settings, not an effect of the volumetrics.
  waterRibbons: false,
  ...FX_DEFAULTS,
};

/** What the display's scale and its sharpness may be set to; the menu and `__debug.hud` clamp to these. */
export const HUD_SCALE_RANGE = { min: 0.75, max: 1.5 } as const;
export const HUD_DPR_RANGE = { min: 1, max: 2 } as const;
export const HUD_LINES_RANGE = { min: 3, max: 8 } as const;
/** The hologram display's own count of lines, which may be as few as one. */
export const HUD_NEWS_RANGE = { min: 1, max: 8 } as const;
/** The minimap's reach, in metres from its middle to its rim: the menu and `__debug.minimap` clamp to it. */
export const HUD_MINIMAP_RANGE = { min: 300, max: 3200 } as const;
/** The words the block's three switches take; the menu offers these and `__debug.hud` refuses anything else. */
export const HUD_BLOCK_ALIGNS = ['left', 'middle', 'right'] as const;
export const HUD_FORCE_LOOKS = ['over', 'inside'] as const;
export const HUD_FORCE_EDGES = ['lower', 'upper'] as const;
/** The hologram display's: which map (or the display before it), its Aurebesh, its slots, and its four numbers' ends. */
export const HUD_LOOKS = ['round', 'oval', 'compass', 'classic'] as const;
export const HUD_AUREBESH = ['under', 'over', 'none'] as const;
export const HUD_SLOTS_AT = ['beside', 'middle'] as const;
/** How the windows look: dark glass with a curved edge over the ground you stand on, or the plain panels. */
export const HUD_WINDOWS = ['glass', 'classic'] as const;
export const HUD_MAP_REACH = { min: 100, max: 800 };
export const HUD_MAP_REACH_ABOARD = { min: 300, max: 2400 };
export const HUD_STRENGTH_RANGE = { min: 0.3, max: 1.5 };
/** How dark it may be under the chat's log and the emote wheel: from barely to black. */
export const HUD_WORDS_DARK = { min: 0.2, max: 1 };
/** The words the action bar's lines take (the interface rewrite's second wave): a share of the bar's height, or all of it. */
export const HUD_SLOT_LINES = ['short', 'full'] as const;

/**
 * The settings this session is playing with: the object `loadSettings` last returned, which the
 * game keeps and the menu writes into, so anything that reads through here sees a switch the
 * moment it is flicked. Before the game has loaded any (a node test), it is the defaults.
 */
let live: Settings = DEFAULT_SETTINGS;

/** The live settings; never replace what it returns, only read it. */
export function liveSettings(): Settings {
  return live;
}

/**
 * Keys renamed when the effects got a registry of their own: a value kept under an old name moves
 * to the new one, so a player who had turned the speed blur off still has it off. Old names are
 * dropped here and never written again, since saving only walks the live object.
 */
export function migrateSettings(saved: Record<string, unknown>): Record<string, unknown> {
  const out = { ...saved };
  if (typeof out.motionBlur === 'number') {
    out.motionBlurStrength ??= out.motionBlur;
    delete out.motionBlur;
  }
  if (typeof out.speedBlur === 'boolean') {
    out.motionBlur ??= out.speedBlur;
    delete out.speedBlur;
  }
  // Pass 2, wave 2: WebGPU's Exposure is stops of compensation over the eye; a brightness chosen before on the old row (a
  // factor, which WebGL keeps) starts the new one at the same factor in stops, held to its ±2.
  if (typeof out.exposure === 'number' && out.exposure > 0 && out.exposureStops === undefined) {
    const s = Math.log2(out.exposure);
    out.exposureStops = s < -2 ? -2 : s > 2 ? 2 : Math.round(s * 4) / 4;
  }
  // God rays switched off while they were a streak laid over the finished picture say nothing of the light in the air that carries the name:
  // it starts on. A choice made since is saved with its strength beside it (`saveSettings`), which no file from before holds.
  if (out.godRays === false && out.rayStrength === undefined) delete out.godRays;
  // The hologram display's lines had no count of their own: one chosen by hand before is taken for it. The count is saved beside
  // the older one from then on (`saveSettings`), so a three chosen since is not read for none.
  if (typeof out.hudMessageLines === 'number') out.hudNewsLines ??= out.hudMessageLines;
  // A number of lamps' shadows the page no longer offers.
  if (typeof out.roomLightShadows === 'number') out.roomLightShadows = lampShadowsFor(out.roomLightShadows);
  return out;
}

const KEY = 'swg.settings';

export function loadSettings(): Settings {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const saved = migrateSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>);
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = saved[k];
      if (typeof v === typeof DEFAULT_SETTINGS[k]) (out as unknown as Record<string, unknown>)[k] = v;
    }
    // A volumetrics quality key a later wave added, which a file saved before it never wrote, takes the preset the
    // file's other quality keys hold: a Low chosen before stays Low rather than reading Custom.
    volFillQuality(saved, out);
  } catch {
    /* none saved, or not ours */
  }
  live = out;
  return out;
}

/**
 * Step 6b's check: the mark that settings were saved in this browser once, written with every save and never taken away. The settings
 * themselves hold only what differs from the defaults and are removed when every one stands at its default again, so without the mark a
 * player on a Retina screen who chose the render scale's default (the screen's own 2) left nothing saved, was read as a fresh profile at
 * the next load and put back on High's 1.5 (`isNewPlayer`, `startOnTier`).
 */
const SAVED_ONCE = 'swg.settingsSavedOnce';

/**
 * Whether this browser has saved settings (the GPU port's pass 1, wave 6's fixer; step 6b: a profile with none is fresh, whom the quality
 * tiers start on High on WebGPU, `isNewPlayer`): settings saved now, or saved once and since all put back to their defaults
 * (`SAVED_ONCE`). False where storage cannot be read. WebGPU's alone calls it.
 */
export function settingsSaved(): boolean {
  try {
    return localStorage.getItem(KEY) !== null || localStorage.getItem(SAVED_ONCE) !== null;
  } catch {
    return false;
  }
}

export function saveSettings(s: Settings): void {
  try {
    const changed: Record<string, unknown> = Object.fromEntries(Object.entries(s).filter(([k, v]) => v !== DEFAULT_SETTINGS[k as keyof Settings]));
    // The GPU port's pass 2, wave 2's fixer: WebGPU's Exposure in stops is saved beside any old brightness kept for WebGL, even
    // at its nought, so the migration (`migrateSettings`, which takes the old brightness only where no stops are saved) runs
    // once: dropped for being at its default, a nought the player chose was taken from the old row again at every start.
    if ('exposure' in changed && !('exposureStops' in changed)) changed.exposureStops = s.exposureStops;
    // The same for the god rays: off is saved with their strength, by which the migration knows the choice for one of today's.
    if ('godRays' in changed) changed.rayStrength = s.rayStrength;
    // And the hologram display's count of lines beside the classic one's, by which the migration knows it was chosen.
    if ('hudMessageLines' in changed) changed.hudNewsLines = s.hudNewsLines;
    // The volumetrics' wave the file was written in, where it holds a quality key, so a quality key a later wave adds is
    // filled only in a file from before it (`volFillQuality`), never in one that left it out for being at its default.
    volStampQuality(changed);
    if (Object.keys(changed).length) localStorage.setItem(KEY, JSON.stringify(changed));
    else localStorage.removeItem(KEY);
    // Step 6b's check: a save is a choice, kept even where it put every setting back to its default (`settingsSaved`).
    if (localStorage.getItem(SAVED_ONCE) === null) localStorage.setItem(SAVED_ONCE, '1');
  } catch {
    /* no storage: the settings last the session */
  }
}
