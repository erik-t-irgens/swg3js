// The worlds that keep their own day under an applied star system, on the server (the GPU port's pass 2, wave 5, maker S; the
// owner's answer of 21 November: one steady spin per world, night as long as day): `server/clock.mjs`' `WorldDays` and
// `ownDayFraction`, the story's hour (`server/storyWorlds.mjs`), and a real relay reading a bodies file (`--bodies`), handing
// the worlds' days in its hail and their hours on its status page, two browsers' own `Net` taking the hail, every hour the very
// sum the browser's day makes of the shared clock (`SharedClock.ownTimeOfDay`).
//
// Run: node tools/swg/tests/ownDays.test.ts
import assert from 'node:assert/strict';
import { draftSystem } from '../../../src/sky/system/drafts.js';
import { worldDaysOf, worldHourAt, zoneDaysOf, SERVER_WORLD_DAYS, takeServerDays } from '../../../src/sky/system/worldDays.ts';
import { WorldClock, WorldDays, ownDayFraction } from '../../../server/clock.mjs';
import { storyWorlds } from '../../../server/storyWorlds.mjs';
import { SharedClock } from '../../../src/world/sharedClock.ts';
import { hourOfDay } from '../../../src/world/dayPhase.ts';

let passed = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
};

const systems = { yavin: draftSystem('yavin'), naboo: draftSystem('naboo') };
const table = worldDaysOf(systems);
{
  ok(Object.keys(table).sort().join(',') === 'naboo,otoh_gunga,rori,yavin4', `every ground world of the applied systems keeps its own day (${Object.keys(table).sort().join(', ')})`);
  const days = new WorldDays(table);
  ok(days.of('yavin4')?.lengthSeconds === 4 * 3600 && days.of('tatooine') === null && days.of('constructor') === null, "a world's own day by its pack; a world no system holds, or a word that is no world, has none");
  ok(new WorldDays({ bad: { lengthSeconds: 0.2, phase: 0 }, BAD: { lengthSeconds: 3600, phase: 0 }, ok_one: { lengthSeconds: 7200, phase: Number.NaN }, fine: { lengthSeconds: 7200, phase: -3 } }).hand().fine?.[0] === 7_200_000, 'a table entry that could not be a day is dropped (too short, a name that is no pack, a phase that is no number)');
  const hand = days.hand();
  ok(Array.isArray(hand.yavin4) && hand.yavin4[0] === 14_400_000 && hand.yavin4[1] === table.yavin4.phase, `the hail carries each world's length in ms and its phase (${JSON.stringify(hand.yavin4)})`);
  ok(Object.keys(new WorldDays({}).hand()).length === 0 && /game's own/.test(new WorldDays({}).describe()), "with no system applied the hail carries no worlds and the server says every world keeps the game's own day");
  // The server's sum against the browser's, at many moments: one hour.
  const browser = new SharedClock();
  let worst = 0;
  for (let k = 0; k < 500; k++) {
    const now = Date.UTC(2026, 10, 23) + k * 7_919_113.7;
    browser.wall = () => now;
    browser.hail(now);
    for (const w of ['yavin4', 'naboo', 'rori']) {
      const d = days.of(w)!;
      const a = ownDayFraction(now, d);
      const b = browser.ownTimeOfDay(d);
      const c = worldHourAt(d, now) / 24;
      worst = Math.max(worst, Math.abs(a - b), Math.abs(a - c));
    }
  }
  ok(worst === 0, `the server's time of day of each world, the browser's day and the console's are one sum to the bit at 500 moments (worst ${worst})`);
  // The story's hour: the world's own where it keeps one, the game's elsewhere.
  const at = Date.UTC(2026, 10, 23, 7, 30);
  const clock = new WorldClock({ now: () => at });
  const sw = storyWorlds({ clock, days: () => days });
  ok(sw.hourOf('yavin4') === hourOfDay(ownDayFraction(at, days.of('yavin4'))), `the story's hour on Yavin 4 is its own day's (${sw.hourOf('yavin4')})`);
  ok(sw.hourOf('tatooine') === storyWorlds({ clock }).hourOf('tatooine'), "and on Tatooine, which no system holds here, the game's own day's, as before");
  ok(/4 worlds keep their own day/.test(String((sw.describe() as { ownDays?: string }).ownDays)), 'the status says which worlds keep their own day');
  // An admin's change of the game's day moves no world's own.
  const before = sw.hourOf('yavin4');
  clock.setDay(3_600_000);
  ok(sw.hourOf('yavin4') === before && clock.dayMs === 3_600_000, "an admin's change of the game's day length leaves the worlds' own days as they were");
}
// (Skies of his own worlds) a world of his under a system of its own (the Utapau draft, standing on his Utapau world) keeps its
// own day on the server and in the story's hour, by its own id, as every browser on it draws it
const ownTable = worldDaysOf({ utapau: draftSystem('utapau') });
{
  const days = new WorldDays(ownTable);
  ok(days.of('ours_race_map_2')?.lengthSeconds === 4.5 * 3600 && /ours_race_map_2 4\.50 h/.test(days.describe()), `a world of his keeps its own day by its own id (${days.describe()})`);
  const at = Date.UTC(2026, 10, 24, 9, 15);
  const sw = storyWorlds({ clock: new WorldClock({ now: () => at }), days: () => days });
  ok(sw.hourOf('ours_race_map_2') === hourOfDay(ownDayFraction(at, days.of('ours_race_map_2'))), `and the story's hour there is that day's (${sw.hourOf('ours_race_map_2')})`);
}

// A space zone in true orbit: the hour there is the hour of the world it hangs over, on the server and in every browser, wherever
// round that world the owner moved the zone. The browser's half is the game's own: the zone's own door (`zoneHangOf`), its motion's
// day and the shared clock.
{
  const { gameBodiesFile } = await import('../../../viewer/gameBodies.mjs');
  const { cleanBodiesFile, SKY_BODIES } = await import('../../../src/sky/look/bodiesFile.ts');
  const { zoneHangOf } = await import('../../../src/sky/bodies/lookWorld.ts');
  const { swgSpaceZoneId, setSpaceGrounds } = await import('../../../src/data/planets.ts');
  const all = { karthakk: draftSystem('karthakk'), corell: draftSystem('corell'), kashyyyk: draftSystem('kashyyyk') };
  const starSystems = Object.fromEntries(Object.entries(all).map(([id, system]) => [id, { applied: true, system }]));
  const zoneWays = { space_lok: { way: 'orbit', orbit: { east: 140, north: -70, height: 3 } }, space_corellia: { way: 'orbit', world: 'talus' }, space_kashyyyk: { way: 'orbit' }, space_naboo: { way: 'orbit' }, space_dantooine: { way: 'system' } };
  const written = JSON.parse(JSON.stringify(gameBodiesFile({ looks: {}, uses: {}, starSystems, places: {}, zoneWays, worlds: [] }, { at: 'now' })));
  const zones = zoneDaysOf(written, swgSpaceZoneId);
  ok(Object.keys(zones).sort().join() === 'space_corellia,space_kashyyyk,space_lok', `each zone in true orbit over a world of an applied system keeps that world's day, and no other zone does (${Object.keys(zones).sort().join(', ')})`);
  const days = new WorldDays({ ...worldDaysOf(written.systems), ...zones });
  SKY_BODIES.file = cleanBodiesFile(written).file;
  const browser = new SharedClock();
  const own: Record<string, string> = { space_lok: 'lok', space_corellia: 'talus', space_kashyyyk: 'kashyyyk_main' };
  let same = 0;
  let apart = 0;
  for (const [zone, world] of Object.entries(own)) {
    const hang = await zoneHangOf(zone, { x: 0, y: 1, z: 0 }, Date.UTC(2026, 11, 29), { ground: async () => null, places: async () => [] });
    for (let k = 0; k < 40; k++) {
      const now = Date.UTC(2026, 11, 29) + k * 1_313_113.7;
      browser.wall = () => now;
      browser.hail(now);
      const sw = storyWorlds({ clock: new WorldClock({ now: () => now }), days: () => days });
      const here = hourOfDay(browser.ownTimeOfDay(hang!.orbit!.motion));
      if (sw.hourOf(zone) === here && sw.hourOf(world) === here) same++;
      else apart++;
    }
  }
  ok(same === 120 && apart === 0, `the hour over Lok, over Talus (chosen in Corellia's zone) and over Kashyyyk is one in the browser, on the server and on the ground below, at 40 moments each (${apart} apart)`);
  const plain = storyWorlds({ clock: new WorldClock({ now: () => Date.UTC(2026, 11, 29) }), days: () => days });
  ok(plain.hourOf('space_dantooine') === storyWorlds({ clock: new WorldClock({ now: () => Date.UTC(2026, 11, 29) }) }).hourOf('space_dantooine'), 'a zone filled another way keeps the hour it had');
  // his own pairing of a world and a zone, which the file carries, is what the server goes by too
  const paired = zoneDaysOf({ ...written, zoneWays: { space_mine: { way: 'orbit' } }, grounds: { lok: 'space_mine' } }, swgSpaceZoneId);
  ok(paired.space_mine?.lengthSeconds === zones.space_lok.lengthSeconds && Object.keys(zoneDaysOf({ ...written, grounds: { lok: '' } }, swgSpaceZoneId)).sort().join() === 'space_corellia,space_kashyyyk' && Object.keys(zoneDaysOf(null, swgSpaceZoneId)).length === 0, 'and a zone is over the world the owner paired it with, as in the browser');
  setSpaceGrounds(null);
  SKY_BODIES.file = null;
}

if (typeof WebSocket === 'undefined') {
  console.log('     the relay round trip was skipped: this node has no WebSocket of its own');
  console.log(`\nownDays: ${passed} checks passed`);
} else {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'swg-own-days-'));
  const bodies = join(dir, 'bodies.json');
  writeFileSync(bodies, JSON.stringify({ version: 1, made: '', credits: '', looks: {}, uses: {}, systems: { ...systems, utapau: draftSystem('utapau') }, air: {}, pictures: {} }));
  // A port of the wave's own (8790 to 8794: never the owner's 8787).
  const port = 8793;
  process.env.PORT = String(port);
  process.argv.push(`--data=${dir}`, `--bodies=${bodies}`);
  await import('../../../server/relay.mjs');
  const shelf = new Map<string, string>();
  const g = globalThis as unknown as Record<string, unknown>;
  g.localStorage = { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, String(v)), removeItem: (k: string) => void shelf.delete(k) };
  g.window = { setTimeout, clearTimeout, setInterval, clearInterval };
  const { Net } = await import('../../../src/net/net.ts');
  const { sharedClock } = await import('../../../src/world/sharedClock.ts');
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const until = async (what: () => boolean, ms = 4000) => {
    for (let t = 0; t < ms && !what(); t += 50) await wait(50);
    return what();
  };
  const browser = (name: string, character: string, planet: string) => {
    const net = new Net();
    net.session.noteCharacter({ id: character, name }, { species: 'human_male', class: 'jedi', planet, zone: '' });
    net.connect(`ws://127.0.0.1:${port}`, { name, species: 'human_male', class: 'jedi', planet });
    return net;
  };
  const a = browser('Mon', 'char-own-days-a', 'yavin4');
  const b = browser('Wedge', 'char-own-days-b', 'yavin4');
  try {
    ok(await until(() => a.session.authority === 'server' && b.session.authority === 'server'), 'a real relay reading the bodies file takes both browsers');
    const t = SERVER_WORLD_DAYS.table;
    ok(!!t && t.yavin4?.lengthSeconds === 14_400 && t.yavin4?.phase === table.yavin4.phase && t.rori?.lengthSeconds === table.rori.lengthSeconds, `its hail told the browser which worlds keep their own day, and each one's day as this browser's file has it (${JSON.stringify(t?.yavin4)})`);
    const status = (await (await fetch(`http://127.0.0.1:${port}/`)).json()) as { ownDays: { said: string; file: string; hours: Record<string, number> } };
    const browserHour = 24 * sharedClock.ownTimeOfDay(t!.yavin4);
    const serverHour = status.ownDays.hours.yavin4;
    ok(Math.abs(serverHour - browserHour) < 0.01, `the server's status and a browser on its clock put Yavin 4 at one hour (${serverHour} and ${browserHour.toFixed(4)}; ${status.ownDays.said})`);
    ok(status.ownDays.file === bodies, 'and it read the bodies file it was told to (`--bodies`)');
    // (skies of his own worlds) his Utapau world's own day in the hail and on the status page, the browser's hour on its clock
    const mine = t?.ours_race_map_2;
    ok(!!mine && mine.lengthSeconds === ownTable.ours_race_map_2.lengthSeconds && Math.abs(status.ownDays.hours.ours_race_map_2 - 24 * sharedClock.ownTimeOfDay(mine)) < 0.01, `a world of his under its own system: the relay's hour and a browser's one (${status.ownDays.hours.ours_race_map_2} and ${mine ? (24 * sharedClock.ownTimeOfDay(mine)).toFixed(4) : '?'})`);
    // The file changed on disk (a Save to game): the relay reads it again within a few seconds and the hail of a new line says so.
    writeFileSync(bodies, JSON.stringify({ version: 1, systems: {} }));
    await wait(5200);
    const after = (await (await fetch(`http://127.0.0.1:${port}/`)).json()) as { ownDays: { said: string; hours: Record<string, number> } };
    ok(Object.keys(after.ownDays.hours).length === 0 && /game's own/.test(after.ownDays.said), `a changed file is read again: with no system applied every world keeps the game's own day (${after.ownDays.said})`);
    takeServerDays({ w: [3_600_000, 0.5], bad: 'x', also: [0, 1] });
    ok(SERVER_WORLD_DAYS.table?.w?.lengthSeconds === 3600 && !SERVER_WORLD_DAYS.table?.bad && !SERVER_WORLD_DAYS.table?.also, "the browser keeps only a hail's days that read as days");
  } finally {
    a.disconnect?.();
    b.disconnect?.();
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // the relay may still hold its world file open on Windows; the temp folder goes with the machine's own cleaning
    }
  }
  console.log(`\nownDays: ${passed} checks passed`);
  process.exit(0);
}
