// "In orbit: how bright" and "how dark", live in the game (the debug menu's `sky` sliders, the sky's own set): how much of the sun's
// light the bodies are drawn by, and how much of the light on the ships the shadow takes, in the zone one flies in, where that zone
// hangs in true orbit (`zoneOrbit.ts`). They move that zone alone and only until the zone is left: the numbers are the zone's own,
// kept where its height and place are, by the space body viewer. So each slider starts where the owner's file has it and says where
// to keep it.
//
// Pure: no three, no DOM.
import type { DialGroup } from '../ui/dials.ts';
import { SKY_DIAL_GROUPS } from '../sky/skyDials.ts';
import { ORBIT_RANGE, ORBIT_START } from '../sky/system/zoneWays.js';
import type { ZoneOrbit } from '../sky/system/zoneOrbit.ts';

type Dial = 'bright' | 'dark';
/** What each of the two is called: here, on the viewer's page and in the words that say where to keep it. */
const CALLED: Readonly<Record<Dial, string>> = { bright: 'How bright', dark: 'How dark' };

/** The zone flown in now, where it hangs in true orbit: its name, its record, and the two numbers as it was hung with them. */
export const ORBIT_NOW: { zone: string; orbit: ZoneOrbit | null } & Record<Dial, number> = { zone: '', orbit: null, bright: ORBIT_START.bright, dark: ORBIT_START.dark };

/** The zone just hung, or none (null) as it is left. */
export function flyInOrbit(zone: string, orbit: ZoneOrbit | null): void {
  ORBIT_NOW.zone = orbit ? zone : '';
  ORBIT_NOW.orbit = orbit;
  ORBIT_NOW.bright = orbit ? orbit.bright : ORBIT_START.bright;
  ORBIT_NOW.dark = orbit ? orbit.dark : ORBIT_START.dark;
}

/** Set how bright and how dark the zone flown in is (`{ bright, dark }`, either); words for anything held or refused. */
export function tuneOrbit(o: unknown): string[] {
  if (!o || typeof o !== 'object') return ['orbit takes { bright, dark }'];
  const said: string[] = [];
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (k !== 'bright' && k !== 'dark') {
      said.push(`orbit.${k}: no such dial (bright, dark)`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`orbit.${k}: not a number`);
      continue;
    }
    if (!ORBIT_NOW.orbit) {
      said.push(`orbit.${k}: this zone is not in true orbit`);
      continue;
    }
    const [lo, hi] = ORBIT_RANGE[k];
    const held = v < lo ? lo : v > hi ? hi : v;
    if (held !== v) said.push(`orbit.${k}: held to ${held}`);
    ORBIT_NOW.orbit[k] = held;
  }
  return said;
}

/** `__debug.sky({ orbit })`: `true` says the zone one flies in; `{ bright, dark }` sets it first. */
export function orbitConsole(arg: unknown): Record<string, unknown> {
  const said = arg && typeof arg === 'object' ? tuneOrbit(arg) : [];
  const o = ORBIT_NOW.orbit;
  if (!o) return { ...(said.length ? { said } : {}), orbit: 'none: this zone is not in true orbit (the space body viewer hangs one so)' };
  const n = (v: number): number => Number(v.toFixed(4));
  return {
    ...(said.length ? { said } : {}),
    zone: ORBIT_NOW.zone,
    bright: o.bright,
    dark: o.dark,
    keep: `to keep them: the space body viewer, this zone, Where you hang, ${CALLED.bright} ${n(o.bright)} and ${CALLED.dark} ${n(o.dark)}, then Save to game`,
    world: o.rows[0].name,
    height: n(o.height),
    lowest: n(o.lowest),
    sunLeft: Array.from(o.share, n),
    worldLit: n(o.worldLit[0]),
    sun: Array.from(o.sun.subarray(0, 3), n),
    bodies: o.rows.map((r, i) => ({ name: r.name, dir: [r.dir.x, r.dir.y, r.dir.z].map(n), size: n(r.size), distance: n(o.dist[i]) })),
  };
}

/** The group of the sky's dials. */
export function orbitDialGroup(): DialGroup {
  const dial = (key: Dial, unit: string, note: string): DialGroup['dials'][number] => ({
    kind: 'number',
    key: `orbit.${key}`,
    label: `In orbit: ${CALLED[key].toLowerCase()}`,
    note,
    min: ORBIT_RANGE[key][0],
    max: ORBIT_RANGE[key][1],
    step: 0.01,
    unit,
    get: () => ORBIT_NOW.orbit?.[key] ?? ORBIT_NOW[key],
    set: (v) => tuneOrbit({ [key]: v }),
    start: () => ORBIT_NOW[key],
    startFrom: () => (ORBIT_NOW.orbit ? "this zone's own" : ''),
    idle: () => (ORBIT_NOW.orbit ? null : 'needs a zone in true orbit'),
  });
  return {
    title: 'In orbit',
    note: `Only in a space zone that hangs in true orbit. They move the zone you fly in until you leave it; to keep a number, set it in the space body viewer (this zone, Where you hang, ${CALLED.bright} and ${CALLED.dark}) and Save to game.`,
    dials: [
      dial('bright', '×', "How much of the sun's light the planets and moons of this zone are drawn by. Seen from over its day side a planet is lit from in front, and at 1 a bright one is near white; ships and stations are lit as they were."),
      dial('dark', '', "How much of the light on ships and stations the planet's and the moons' shadow takes: 0 none of it, 1 all of it, and then only the stars and lamps are left. The planets and moons keep their own light."),
    ],
  };
}

SKY_DIAL_GROUPS.push(orbitDialGroup);
