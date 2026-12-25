// The air's sliders. Each world has a group of its own ("The air of ..."): its clear-day visibility, the blue of its clear sky, its
// steer toward SWG's colours, its own limits on the fit (the ozone, the clean air's strength), its haze's colour, the glow round its
// sun, and its smoke and ash with the glow from below. Beside them stand the all-worlds limits, the haze volume's tests and the haze
// floor's comparison. All join the sky's dial set (`src/sky/skyDials.ts`'s `SKY_DIAL_GROUPS`), so the menu's copied line is the sky's
// helper's own argument: `__debug.sky({ air: { tatooine: { visibilityKm: 25 } } })`, which hands `air` to `tuneAirDials`. Feel is the
// owner's: each starts where `airParams.ts` says, with its reason there, and nobody tunes it by measuring. Moved, the world's rows
// take the new haze at once, and the fit's worker is asked again for what it alone makes (`AirRun.frame`).
//
// Pure: no three, no DOM.
import { PLANETS } from '../../data/planets.ts';
import type { DialGroup, NumberDial } from '../../ui/dials.ts';
import { SKY_DIAL_GROUPS } from '../skyDials.ts';
import { AIR_BLUE_RANGE, AIR_DIAL_RANGE, AIR_OZONE, AIR_OZONE_RANGE, AIR_PAINTED_BLUE, AIR_RAYLEIGH, AIR_RAYLEIGH_RANGE, EARTH_POWER, STAR_WHITE_RANGE, airDialsOf, airStartOf, glowStartOf, smokeStartOf, tuneAirDials } from './airParams.ts';
import { STAR_WHITE } from '../stars.ts';
import type { SmokeDials } from '../look/airProfile.js';
import { HAZE_GRIDS, HAZE_TEST, HAZE_TEST_RANGE, tuneHazeTest } from './hazeTest.ts';

/** The worlds whose air has dials (the converted worlds, Hoth's heroic among them as `adventure2`). */
export const AIR_DIAL_WORLDS: readonly [string, string][] = [
  ['tatooine', 'Tatooine'],
  ['naboo', 'Naboo'],
  ['corellia', 'Corellia'],
  ['dantooine', 'Dantooine'],
  ['lok', 'Lok'],
  ['endor', 'Endor'],
  ['dathomir', 'Dathomir'],
  ['yavin4', 'Yavin IV'],
  ['talus', 'Talus'],
  ['rori', 'Rori'],
  ['mustafar', 'Mustafar'],
  ['kashyyyk', 'Kashyyyk'],
  ['taanab', 'Taanab'],
  ['adventure2', 'Hoth (Echo Base)'],
];

function dial(id: string, key: 'visibilityKm' | 'steer' | 'hazeR' | 'hazeG' | 'hazeB' | 'glow' | keyof SmokeDials, label: string, step: number, unit: string, note: string): NumberDial {
  const [min, max] = AIR_DIAL_RANGE[key];
  return {
    kind: 'number',
    key: `air.${id}.${key}`,
    label,
    note,
    min,
    max,
    step,
    unit,
    get: () => airDialsOf(id)[key],
    set: (v) => tuneAirDials({ [id]: { [key]: v } }),
    start: () => airStartOf(id, key),
  };
}

/**
 * The skies of a world split into zones (Kashyyyk), each with a painting of its own and so a blue of its own: the id each one's blue
 * is kept under, and the zone's name. The first zone, where travel lands, is kept under the world's own id, which the world seen from
 * space reads too (`bodyAir.ts`); every other under its pack's. None for a world of one sky. (One number for them all would make
 * them alike: Kachirho is painted 5.7, the hunting grounds 2.)
 */
export function blueZonesOf(id: string): [string, string][] {
  return (PLANETS.find((p) => p.id === id)?.zones ?? []).map((z, i) => [i === 0 ? id : z.pack, z.name]);
}

/** The id the blue of a world's sky is kept under while its pack `packId` is the one stood on (`blueZonesOf`'s rule). */
export function blueIdOf(id: string, packId: string): string {
  return blueZonesOf(id).some(([z]) => z === packId) ? packId : id;
}

/**
 * The blue of the clear sky (`AirDialRow.blue`), `zone` the zone's name where the world has several. The slider stands at the number
 * chosen, else at the one the fit read off SWG's painted noon (`AIR_PAINTED_BLUE`), which its side says and its reset goes back to.
 * What it keeps is the choice alone (`hold`: nought while there is none), so a slider never touched writes nothing into the copied
 * line and follows its painting. The side's words are short, since the menu cuts them at some twenty letters; a later zone's note
 * is one line, the first zone's saying the rest above it.
 */
function blueDial(id: string, zone = ''): NumberDial {
  const [min, max] = AIR_BLUE_RANGE;
  const painted = (): string => (AIR_PAINTED_BLUE[id] === undefined ? '' : AIR_PAINTED_BLUE[id].toFixed(2));
  const put = (v: number): string[] => tuneAirDials({ [id]: { blue: v } });
  const later = !AIR_DIAL_WORLDS.some(([w]) => w === id);
  return {
    kind: 'number',
    key: `air.${id}.blue`,
    label: zone ? `Blue: ${zone}` : 'Blue of the clear sky',
    note: later
      ? "This zone's own blue: it starts where SWG's painting of this zone put it, and moves this zone alone."
      : `How blue the clean air is: 2 is the palest, 4 is clean air as on Earth, 6 is bluer than real air gets. Haze and smoke pale it and a red sun tints it, so one number looks different from world to world. It starts where SWG's painted noon sky put it, and its reset goes back there. ${zone ? 'It is this zone\'s alone: each zone has its own, below. ' : ''}The other areas here move with it and keep their difference, never past 2 or 6. The noon light on the ground stays. Seen from space the planet is drawn at 4 until you move this, then at your number.`,
    min,
    max,
    step: 0.05,
    unit: '',
    get: () => {
      const own = airDialsOf(id).blue;
      return own > 0 ? own : Number((AIR_PAINTED_BLUE[id] ?? EARTH_POWER).toFixed(2));
    },
    set: put,
    text: () => {
      const p = painted();
      if (airDialsOf(id).blue > 0) return p ? `SWG's: ${p}` : "SWG's: not read yet";
      return p ? "SWG's painting" : 'not read yet: go there';
    },
    hold: { value: () => airDialsOf(id).blue, put, moved: () => airDialsOf(id).blue > 0, clear: () => put(0) },
  };
}

/** A world's own ozone limit (pass 2, wave 2): nought is "the all-worlds limit". */
function ozoneDial(id: string, key: 'ozoneMin' | 'ozoneMax', label: string, note: string): NumberDial {
  const [min, max] = AIR_OZONE_RANGE.own;
  return {
    kind: 'number',
    key: `air.${id}.${key}`,
    label,
    note,
    min,
    max,
    step: 0.05,
    unit: '×',
    get: () => airDialsOf(id)[key],
    set: (v) => tuneAirDials({ [id]: { [key]: v } }),
    text: (v) => (v > 0 ? `${v.toFixed(2)}×` : 'all worlds\''),
  };
}

/** The colour wave (pass 3, W1): a world's own floor on the noon hold's thinning of its Rayleigh; nought is "the all-worlds floor". */
function floorDial(id: string): NumberDial {
  const [min, max] = AIR_RAYLEIGH_RANGE.own;
  return {
    kind: 'number',
    key: `air.${id}.rayleighFloor`,
    label: "Clean air's strength at least",
    note: "This world's own floor on how far the fit's noon hold may thin its clean air (its Rayleigh), a share of Earth's; nought takes the all-worlds floor. With its ozone top raised to 4 and this at 0.05 a world has its old tint back. Moved, its rows are fitted again (a second or so).",
    min,
    max,
    step: 0.01,
    unit: '×',
    get: () => airDialsOf(id).rayleighFloor,
    set: (v) => tuneAirDials({ [id]: { rayleighFloor: v } }),
    text: (v) => (v > 0 ? `${v.toFixed(2)}×` : "all worlds'"),
  };
}

/** A world's dials as one group of the sky's set. */
export function airDialGroup(id: string, name: string): DialGroup {
  const zones = blueZonesOf(id);
  return {
    title: `The air of ${name}`,
    note: "Its clear-day visibility, from which every weather row's haze is scaled (a storm with ten times the clear row's fog sees a tenth as far), how blue its clean air is, how far its light and sky are bent toward SWG's own colours of the hour (0: the physical air alone), its own limits on the fit's ozone (nought: the all-worlds limits), its haze's colour (1, 1, 1: grey, the sky as it was), the glow round the sun its haze throws (the world's own to start), and a second layer of smoke and ash with the lava's glow from below (none to start but Mustafar's measured plume).",
    dials: [
      dial(id, 'visibilityKm', 'Clear-day visibility', 0.5, 'km', "How far a dark thing stays seen on a clear day (2% contrast): 40 km is a very clear day. Weather scales from here, so nearer than 2 km in storms is in reach. It moves the haze alone: the clean air's blue is below."),
      ...(zones.length > 1 ? zones.map(([sky, zone]) => blueDial(sky, zone)) : [blueDial(id)]),
      dial(id, 'steer', 'Steer to SWG', 0.05, '', "0 draws the physical air alone (realism first); 1 bends the sky's light and the lights' colours to SWG's of the hour, channel by channel."),
      ozoneDial(id, 'ozoneMin', 'Ozone at least', "This world's own floor on the fit's ozone, as a share of Earth's; nought takes the all-worlds floor. Moved, its rows are fitted again (a second or so) and its sky follows."),
      ozoneDial(id, 'ozoneMax', 'Ozone at most', "This world's own top on the fit's ozone; nought takes the all-worlds top (Earth's own since the colour wave). At wave 1's 4, six worlds' fits stood at the top (Naboo, Kashyyyk, Endor, Rori, Lok, Yavin 4) and their low sun turned magenta; 4 here gives a world that back."),
      floorDial(id),
      // Pass 2, wave 4a: the haze's colour, a share of its scattering a channel (1, 1, 1 a grey haze: every world starts grey).
      dial(id, 'hazeR', 'Haze colour: red', 0.01, '', "The share of the haze's scattering in the red: 1 with green and blue at 1 is a grey haze (the start, the sky as it was). What a channel scatters less it absorbs, so the sun through the haze is dimmed, never tinted. A desert's warm dust is about 1, 0.9, 0.7."),
      dial(id, 'hazeG', 'Haze colour: green', 0.01, '', "The share of the haze's scattering in the green (1 to start: grey). Moved, the world's rows are fitted again for their multiple scattering (a second or so) and its sky and haze follow; nothing is built."),
      dial(id, 'hazeB', 'Haze colour: blue', 0.01, '', "The share of the haze's scattering in the blue (1 to start: grey). Lower than the green and red for a warm dust or a brown ash."),
      // The sky and light fix round (maker L): the haze's phase g, each world's own to start.
      dial(id, 'glow', 'Glow round the sun', 0.01, '', `How strongly the haze throws light forward (its phase's g), which shapes the glow round the sun and the moon: ${glowStartOf(id)} to start (this world's own haze). Lower spreads it wider and dimmer, so a thick haze (a low Clear-day visibility) shows a smaller, softer sun; higher draws it tighter and brighter round the disc. Moved, the world's rows are fitted again (a second or so); nothing is built.`),
      // Pass 2, wave 6: the second aerosol layer, smoke and ash, and the glow from below (none to start but Mustafar's plume).
      ...smokeDials(id),
    ],
  };
}

/** Pass 2, wave 6: a world's smoke and ash dials (the viewer's air box carries the same names: `airProfile.js`' `AIR_DIALS`). */
function smokeDials(id: string): NumberDial[] {
  const s = smokeStartOf(id);
  const start = (v: number, u = ''): string => `${v}${u} to start${id === 'mustafar' ? " (Mustafar's measured plume: the reasons are airParams.ts' SMOKE_STARTS)" : ''}`;
  return [
    dial(id, 'smokeDepth', 'Smoke and ash: depth', 0.01, '', `How much a second layer of smoke and ash dims the sun straight overhead (its optical depth at 550 nm): ${start(s.smokeDepth)}; 0 is none, the sky as it was. At 1 about a third of the overhead sun comes through, and a low sun is a dim red disc. Moved, the world's rows take it at once and are fitted again for their multiple scattering (a second or so); nothing is built.`),
    dial(id, 'smokeAngstrom', 'Smoke and ash: fine or coarse', 0.05, '', `Its Angstrom exponent, how much more it dims the blue than the red: ${start(s.smokeAngstrom)}. About 2 for fine smoke (the sun through it reddens hard), near 0 for coarse ash (grey, every colour dimmed alike).`),
    dial(id, 'smokeAlbedo', 'Smoke and ash: brightness', 0.01, '', `The share of the light it meets that it scatters rather than absorbs, in the green: ${start(s.smokeAlbedo)}. Ash about 0.9, smoke 0.8 to 0.9, soot lower and darker.`),
    dial(id, 'smokeBrown', 'Smoke and ash: brown', 0.05, '', `How much more it absorbs the blue than the red (its absorption Angstrom exponent): ${start(s.smokeBrown)}. 1 a grey soot, 2 a brown smoke, higher browner.`),
    dial(id, 'smokeHeightKm', 'Smoke and ash: height', 0.1, 'km', `The middle of the layer above the ground: ${start(s.smokeHeightKm, ' km')}.`),
    dial(id, 'smokeThickKm', 'Smoke and ash: thickness', 0.1, 'km', `How deep the layer is, thickening from its bottom to its middle and thinning to its top: ${start(s.smokeThickKm, ' km')}.`),
    dial(id, 'smokeG', 'Smoke and ash: forward glow', 0.01, '', `How strongly it throws light forward (its phase's g), the glow round a sun seen through it: ${start(s.smokeG)}.`),
    dial(id, 'glowLux', 'Glow from below', 0.05, 'lx', `The lava's light the air above it scatters back down, as the upward light at the ground: ${start(s.glowLux, ' lux')}; 0 is none. A full moon gives 0.25 lux: a few lux is an orange night sky over lava.`),
    dial(id, 'glowKelvin', 'Glow colour', 10, 'K', `The lava's temperature: ${start(s.glowKelvin, ' K')}. 1,000 a deep red, 1,250 orange, 1,500 a yellow-orange.`),
  ];
}

/** The all-worlds ozone limits (pass 2, wave 2, the owner's answer 3): two dials over every world whose own are nought. */
export function airOzoneGroup(): DialGroup {
  const one = (key: 'ozoneMin' | 'ozoneMax', label: string, note: string): NumberDial => {
    const [min, max] = AIR_OZONE_RANGE.all;
    return { kind: 'number', key: `air.all.${key}`, label, note, min, max, step: 0.05, unit: '×', get: () => AIR_OZONE[key === 'ozoneMin' ? 'min' : 'max'], set: (v) => tuneAirDials({ all: { [key]: v } }) };
  };
  return {
    title: "The air's ozone, all worlds",
    note: "How far the fit may move each world's ozone from Earth's toward the dusk SWG paints: ozone's absorption of the orange is what keeps a clear twilight's zenith blue. Moved, every world whose own limits are nought is fitted again (the one you stand on at once, a second or so in the worker) and its sky follows; nothing is built.",
    dials: [
      one('ozoneMin', 'Ozone at least', "0.75 to start (wave 1's): at three quarters of Earth's a clear twilight's zenith is blue over green on every world's fitted clear row; lower lets SWG's red dusks come through greener."),
      one('ozoneMax', 'Ozone at most', "1 to start, Earth's own (your answer of 29 November). At wave 1's 4 six worlds' fits stood at it and four more over Earth's, which turned a low sun magenta there (Kachirho's dawn, Naboo's dusk); higher lets the fit go further toward SWG's dusk pictures."),
      // The colour wave (pass 3, W1): the floor on the noon hold's thinning, and the star's white balance.
      {
        kind: 'number',
        key: 'air.all.rayleighFloor',
        label: "Clean air's strength at least",
        note: "0.6 to start: the fit's noon hold (which keeps the noon sun's light by scaling the air's Rayleigh) never thins it under this share of Earth's. With the ozone at Earth's it thins nothing anywhere, so this binds only on a world given a higher ozone top, where the hold thinned the blue to a third and its dusk turned violet. 0.05 is as good as none.",
        min: AIR_RAYLEIGH_RANGE.all[0],
        max: AIR_RAYLEIGH_RANGE.all[1],
        step: 0.01,
        unit: '×',
        get: () => AIR_RAYLEIGH.floor,
        set: (v) => tuneAirDials({ all: { rayleighFloor: v } }),
      },
      {
        kind: 'number',
        key: 'air.all.starWhite',
        label: 'A Sun-like star is white',
        note: "1 to start (your answer of 29 November): every star's colour as the eye and a camera take it, white-balanced on a Sun-like star (5,778 K), so a G star's noon is white, a red dwarf still red and a blue star blue, for the land, the sky, the clouds and the bodies alike. 0 is the plain black body (a G star a little warm, its noon light about 5,000 K at the ground). Moved, the world is fitted again; the night's stars take it at the next page load.",
        min: STAR_WHITE_RANGE[0],
        max: STAR_WHITE_RANGE[1],
        step: 0.01,
        unit: '',
        get: () => STAR_WHITE.share,
        set: (v) => tuneAirDials({ all: { starWhite: v } }),
      },
    ],
  };
}

/** One of `hazeTest.ts`' dials as a slider: its key in `sky({ air: { haze } })`, its range, set through the console's own setter. */
const hazeDial = (key: keyof typeof HAZE_TEST, label: string, step: number, unit: string, note: string, text?: (v: number) => string): NumberDial => {
  const [min, max] = HAZE_TEST_RANGE[key];
  return { kind: 'number', key: `air.haze.${key}`, label, note, min, max, step, unit, get: () => HAZE_TEST[key], set: (v) => tuneHazeTest({ [key]: v }), ...(text ? { text } : {}) };
};

/**
 * Small fixes 1, item 4 (`hazeTest.ts`; the cloud-light handoff's doc 02, part 2, and doc 06's H1 to H4): the haze volume's
 * test dials, each at today's volume to start, to measure what Pass 4's far cascade needs. Set as `sky({ air: { haze } })`.
 */
export function hazeTestGroup(): DialGroup {
  return {
    title: "The haze volume's tests",
    note: "Measuring sticks for Pass 4's far cascade, each at today's volume to start: read the shadows' blocks and shimmer in rain at each setting, and the haze's cost in gpu({ perf: { gpu: true } })'s gpu.compute.hazeMs. Only a bigger volume fixing it says the volume is too coarse; the four taps fixing it, that it aliases. Moved, nothing is built: the volume is made again at its new size.",
    dials: [
      hazeDial('blur', 'Shadow over the cell', 1, '', "0 today: the clouds' shadow read at one point of each cell. 1: the mean of four points across the cell's own width and height (four times the shadow's reads)."),
      hazeDial('grid', 'Columns', 1, '', '0 today, 32 by 32; 1 is 64 by 36, 2 is 96 by 54, 3 is 128 by 72 (the screen\'s shape): the cost grows with the columns.', (v) => {
        const g = HAZE_GRIDS[Math.round(v)] ?? HAZE_GRIDS[0];
        return `${g[0]} by ${g[1]}`;
      }),
      hazeDial('depth', 'Slices', 32, '', '32 today: the volume\'s slices out to 24 km (64 halves each one\'s depth).'),
      hazeDial('sub', 'Steps a slice', 1, '', '2 today: the sub-steps between two slices (4 reads the shadow twice as often along the view).'),
    ],
  };
}

/**
 * The haze floor (19 December; `hazeTest.ts`' `oldFloor`): its comparison switch, beside the haze volume's tests and off to start
 * (the fix in force), to flip by eye. Set as `sky({ air: { haze: { oldFloor } } })`. Not a look: removed at the slider review
 * before Pass 3 ends.
 */
export function hazeFloorGroup(): DialGroup {
  return {
    title: "The haze floor's comparison",
    note: "A switch to compare by eye, not a look: the old floor back (1) against the fix (0). Moved, nothing is built: the haze volume's march reads it. It goes at the slider review before Pass 3 ends.",
    dials: [
      hazeDial(
        'oldFloor',
        'Old haze floor',
        1,
        '',
        "0 today: every cell of the haze volume counts the air to its own distances, past world height 0, from the camera's own height, so far low land, the sea below 0 and a camera below 0 take their whole haze. 1 brings back the old floor to compare: the haze stopped at world height 0 and the camera held 1 m over it.",
        (v) => (v > 0.5 ? 'on: the old floor' : 'off (the fix)'),
      ),
    ],
  };
}

let registered = false;

/** The air's groups put into the sky's set (once; the set reads them the first time the menu asks for it). */
export function registerAirDials(): void {
  if (registered) return;
  registered = true;
  SKY_DIAL_GROUPS.push(airOzoneGroup);
  // Small fixes 1, item 4, and the haze floor's comparison beside it.
  SKY_DIAL_GROUPS.push(hazeTestGroup);
  SKY_DIAL_GROUPS.push(hazeFloorGroup);
  for (const [id, name] of AIR_DIAL_WORLDS) SKY_DIAL_GROUPS.push(() => airDialGroup(id, name));
}

/** The console's `air` part of `__debug.sky({ air })`: the dials moved, words for anything held or refused. */
export function skyAirArgument(o: unknown): string[] {
  if (o === undefined) return [];
  if (!o || typeof o !== 'object') return ['air: { <world>: { visibilityKm, steer, blue, ozoneMin, ozoneMax, rayleighFloor, hazeR, hazeG, hazeB, glow, smokeDepth, smokeAngstrom, smokeAlbedo, smokeBrown, smokeHeightKm, smokeThickKm, smokeG, glowLux, glowKelvin }, all: { ozoneMin, ozoneMax, rayleighFloor, starWhite }, haze: { blur, grid, depth, sub, oldFloor } }'];
  // Small fixes 1, item 4: the haze volume's test dials are no world's: taken out before the worlds' dials are read.
  const { haze, ...worlds } = o as Record<string, unknown>;
  const said = haze === undefined ? [] : tuneHazeTest(haze);
  return Object.keys(worlds).length ? [...said, ...tuneAirDials(worlds)] : said;
}
