// The thin dust of a space zone (`src/space/spaceDust.ts`), the game's own code under node:
//   1. where it hangs: round a station and a wreck (whose places are in the client's frame, X mirrored), in a nebula and in a field of rocks, one strewn along
//      a line along all of it; whole near the middle, none past its end, and thinning evenly between;
//   2. the thickest counts, never the sum, and a nebula's own colour is the dust's inside it, the more the deeper in;
//   3. flown through: never a step, at a stroll and at the fastest ship's speed, and carried thousands of metres in one frame none either; in a zone
//      just laid it stands at once;
//   4. open space has none, and a zone left takes its dust with it;
//   5. the console's line and the sliders: every number held to its range, what is not known refused in words, each slider moving its own number and back.
//   node tools/swg/tests/spaceDust.test.ts
import assert from 'node:assert/strict';
import { DUSTS, DUST_EASE_S, DUST_PALE, DUST_TINT, SPACE_RAYS, SPACE_RAYS_RANGES, SpaceDust, WHOLE, spaceRaysAt, spaceRaysRange, tuneSpaceRays } from '../../../src/space/spaceDust.ts';
import { spaceRaysDialsFor } from '../../../src/space/spaceRaysDials.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const STATION = { x: 1000, y: 200, z: -400, radius: 100 };
const WRECK = { x: -3000, y: 0, z: 0, radius: 50 };
const NEBULA = { at: [0, 5000, 0], radius: 2000, facing: { colour: [0.4, 1, 0.4, 0.1] } };
const BALL = { at: [9000, 0, 0], radius: 300, spline: [] };
const LINE = { at: [0, -9000, 0], radius: 200, spline: [[0, -9000, 0], [4000, -9000, 0], [4000, -9000, 3000]] };
const zone = (o: Any = {}): Any => ({ nebulae: [], stations: [], scenery: [], fields: [], ...o });
const ALL = zone({ nebulae: [NEBULA], stations: [STATION], scenery: [WRECK], fields: [BALL, LINE] });

/** The dust as it stands at a place come to at once: how thick, its colour (over the thickness) and how deep in a nebula. */
const at = (pack: Any, x: number, y: number, z: number): { any: boolean; thick: number; colour: number[]; deep: number } => {
  const d = new SpaceDust();
  d.lay(pack);
  const m = new Array<number>(16).fill(0);
  [m[12], m[13], m[14]] = [x, y, z];
  const any = d.step(m);
  const n = d.now;
  return { any, thick: n[5], colour: [6, 7, 8].map((i) => (n[5] > 0 ? n[i] / n[5] : 0)), deep: n[9] };
};
const near = (a: number, b: number, by = 1e-9): boolean => Math.abs(a - b) < by;

// ---------------------------------------------------------------- 1. where it hangs
{
  const by = (r: number): number => at(ALL, -STATION.x + r, STATION.y, STATION.z).thick;
  const E = SPACE_RAYS.ends.stations;
  ok(by(0) === 1 && by(STATION.radius * E * WHOLE.stations) === 1 && by(STATION.radius * E) === 0 && at(ALL, STATION.x, STATION.y, STATION.z).thick === 0, `round a station it is whole out to its own radius and none at ${E} of it, and the station's place is read with X mirrored`);
  const r = Array.from({ length: 200 }, (_, i) => by((i * STATION.radius * E) / 200));
  ok(r.every((v, i) => i === 0 || v <= r[i - 1]) && near(by(STATION.radius * E * ((1 + WHOLE.stations) / 2)), 0.5), 'it thins from the one to the other without a stop, half way out half as thick');
  ok(at(ALL, 3000, 0, 0).thick === 1 && at(ALL, 9000, 250, 0).thick === 1, 'a wreck has it as a station has, and a field of rocks');
  const along = [0, 1000, 2500, 4000].map((x) => at(ALL, x, -9000, 0).thick).concat([500, 3000].map((z) => at(ALL, 4000, -9000, z).thick));
  ok(along.every((v) => v === 1) && at(ALL, 2000, -9000, 1500).thick === 0, 'one strewn along a line has it along every straight of that line, and none where the line only goes round');
  ok(at(ALL, 0, 5000 + NEBULA.radius * 0.95, 0).thick === 0 && at(ALL, 0, 5000 + NEBULA.radius * 0.35, 0).thick === 1 && at(ALL, 0, 5000, 0).deep === 1, 'a nebula is whole in its middle third and has none by its edge');
}

// ---------------------------------------------------------------- 2. several over one another
{
  const twelve = zone({ nebulae: Array.from({ length: 12 }, (_, i) => ({ ...NEBULA, at: [i * 10, 5000, 0] })) });
  ok(at(twelve, 0, 5000, 0).thick === 1, 'twelve nebulae over one another are as thick as one');
  const own = [1, 2, 3].map((i) => NEBULA.facing.colour[i] + (1 - NEBULA.facing.colour[i]) * DUST_PALE);
  const both = zone({ nebulae: [NEBULA], fields: [{ ...BALL, at: NEBULA.at }] });
  ok(at(both, 0, 5000, 0).colour.every((v, i) => near(v, own[i])), "in a nebula the dust has its colour, the rocks' in it as well");
  ok(at(ALL, 9000, 0, 0).colour.every((v, i) => near(v, DUST_TINT[i])) && at(ALL, 9000, 0, 0).deep === 0, 'and outside one its own');
  const edge = 5000 + NEBULA.radius * 0.6;
  const mixed = at(zone({ nebulae: [NEBULA], fields: [{ ...BALL, at: [0, edge, 0] }] }), 0, edge, 0);
  // (Both are as red as can be.)
  ok([1, 2].every((i) => mixed.colour[i] > own[i] && mixed.colour[i] < DUST_TINT[i]) && mixed.thick === 1, 'where rocks lie in its edge, a colour between the two');
}

// ---------------------------------------------------------------- 3. flown through
{
  const dt = 1 / 60;
  /** The most any of the five numbers moved in one frame, over a flight of `metres` a second straight through the zone's middle things. */
  const worst = (speed: number, pack: Any, from: number[], way: number[], seconds: number): { step: number; most: number } => {
    const d = new SpaceDust();
    d.lay(pack);
    const m = new Array<number>(16).fill(0);
    [m[12], m[13], m[14]] = from;
    d.step(m);
    let step = 0;
    let most = 0;
    let was = [...d.now.slice(5)];
    for (let i = 0; i < seconds * 60; i++) {
      for (let k = 0; k < 3; k++) m[12 + k] += way[k] * speed * dt;
      d.time[0] += dt;
      d.step(m);
      const now = [...d.now.slice(5)];
      now.forEach((v, k) => (step = Math.max(step, Math.abs(v - was[k]))));
      most = Math.max(most, now[0]);
      was = now;
    }
    return { step, most };
  };
  const held = dt / DUST_EASE_S;
  for (const [what, speed, seconds] of [['30', 30, 60], ['500', 500, 12], ['3,000', 3000, 3]] as const) {
    const w = worst(speed, ALL, [-STATION.x, STATION.y, STATION.z - 800], [0, 0, 1], seconds);
    ok(w.most > 0.2 && w.step <= held + 1e-12, `past the station at ${what} m/s it comes and goes by ${(w.step * 100).toFixed(1)} parts of 100 a frame at the most`);
  }
  const slow = worst(30, ALL, [-STATION.x, STATION.y, STATION.z - 800], [0, 0, 1], 60).step;
  ok(slow < held * 0.7, 'slowly flown it is the way alone that says it, with no lag');
  // Carried from open space to the middle of a nebula from one frame to the next.
  const d = new SpaceDust();
  d.lay(ALL);
  const m = new Array<number>(16).fill(0);
  m[13] = 50000;
  d.step(m);
  const went: number[] = [];
  for (let i = 0; i < 60; i++) {
    m[13] = 5000;
    d.time[0] += dt;
    d.step(m);
    went.push(d.now[5]);
  }
  ok(near(went[0], held) && went.every((v, i) => i === 0 || v - went[i - 1] <= held + 1e-12) && went.at(-1) === 1 && near(went.findIndex((v) => v === 1) * dt, DUST_EASE_S, 0.04), `carried into the middle of a nebula in one frame it comes up over ${DUST_EASE_S} s`);
  d.lay(zone({ nebulae: [NEBULA] }));
  ok(d.step(m) && d.now[5] === 1, 'and in a zone just laid, behind its screen or the tunnel, it stands whole at once');
  d.lay(ALL);
  m[13] = 50000;
  ok(!d.step(m) && d.now[5] === 0, 'or not at all, as it is there');
}

// ---------------------------------------------------------------- 4. none
{
  const open = at(ALL, -20000, 20000, 20000);
  ok(!open.any && open.thick === 0 && open.colour.every((v) => v === 0), 'open space has none');
  const d = new SpaceDust();
  d.lay(ALL);
  const m = new Array<number>(16).fill(0);
  m[13] = 5000;
  const there = d.step(m);
  d.lay(null);
  ok(there && !d.step(m) && d.size === 0, 'a zone left takes its dust with it');
  SPACE_RAYS.everywhere = 0.5;
  ok(at(ALL, -20000, 20000, 20000).thick === 0.5 && at(ALL, -STATION.x, STATION.y, STATION.z).thick === 1, 'with a little everywhere open space has that much, and a station no more than it had');
  SPACE_RAYS.everywhere = 0;
  SPACE_RAYS.much.stations = 0;
  ok(at(ALL, -STATION.x, STATION.y, STATION.z).thick === 0 && at(ALL, 9000, 0, 0).thick === 1, 'each dust is turned down by itself');
  SPACE_RAYS.much.stations = 1;
  const eye = { x: -STATION.x, y: STATION.y, z: STATION.z };
  const said = new SpaceDust();
  said.lay(ALL);
  const n = said.near(eye);
  ok(n[0].what === 'stations' && n[0].metresToEdge === -Math.round(STATION.radius * SPACE_RAYS.ends.stations) && n.length === 4, 'the console names the nearest, and how far inside its edge one is');
}

// ---------------------------------------------------------------- 5. the console's line and the sliders
{
  const was = JSON.stringify(SPACE_RAYS);
  const said = tuneSpaceRays({ much: { stations: 9, moons: 1 }, forward: 2, reach: 900, toward: 'far', nothing: 1, on: false, strength: 3 });
  ok(SPACE_RAYS.much.stations === 3 && SPACE_RAYS.forward === 0.95 && SPACE_RAYS.reach === 900 && SPACE_RAYS.toward === 1500 && SPACE_RAYS.on && SPACE_RAYS.strength === 1, 'the console\'s line holds each number to its range and leaves the page\'s two alone');
  ok(said.length === 7 && said.some((s) => s.includes("'much.moons'")) && said.some((s) => s.includes('far is not a number')) && said.filter((s) => s.includes('no number')).length === 4, `and says what it held or refused (${said.length} words)`);
  Object.assign(SPACE_RAYS, JSON.parse(was));
  const set = spaceRaysDialsFor('spaceRays')!;
  const dials = set.groups.flatMap((g) => g.dials) as { key: string; min: number; max: number; get(): number; set(v: number): unknown; label: string; note: string }[];
  const paths = Object.keys(SPACE_RAYS_RANGES).flatMap((k) => (k === 'much' || k === 'ends' ? DUSTS.map((d) => `${k}.${d}`) : [k]));
  ok(dials.length === paths.length && paths.every((p) => dials.some((d) => d.key === p)) && spaceRaysDialsFor('shafts') === null, `every number has one slider (${dials.length})`);
  for (const d of dials) {
    const start = d.get();
    const [lo, hi] = spaceRaysRange(d.key)!;
    assert.ok(d.min === lo && d.max === hi && start >= lo && start <= hi, d.key);
    d.set(hi);
    assert.equal(spaceRaysAt(d.key), hi, d.key);
    d.set(start);
    assert.equal(d.get(), start, d.key);
  }
  ok(JSON.stringify(SPACE_RAYS) === was, 'each moves its own number over its whole range, and back');
  ok(dials.every((d) => set.shipped.get(d.key) === d.get()), 'and the menu knows where each started, for its reset');
}

console.log(`\nspaceDust: ${checks} checks passed`);
