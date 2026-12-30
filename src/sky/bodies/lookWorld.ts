// Which bodies of a world wear a look the game draws whole (the GPU port's pass 2, wave 5, maker L: `lookBody.ts` draws them):
// a ground sky's cards and the applied system's extra bodies, a space zone's planets, each with its look and its air's record.
// The world calls these behind its loading screens (`World.loadBodies`, `World.loadSpaceBodies`) and hands the plans to the
// runtime (`GPU.rt.lookBodies.make`); nothing here runs in a frame. Three's core types only.
//
// **What a place wears**: the look the applied system names for the body (maker S's `SkyMotion` item), else the Save to
// game's `uses` for its place, a generated look either way (numbers every player's game bakes alike); in development alone, his
// own look of imported pictures where its pictures are on this machine (`privateSky.ts`), its generated twin otherwise. An
// extra body of an applied system (no card of SWG's) that names no look wears the viewer's preset of its kind's recipe.

import type * as THREE from 'three';
import type { SkyBodyCard } from './bodyCard.ts';
import type { BodyCardState } from './skyBody.ts';
import type { LookBodyPlan } from './lookBody.ts';
import { bodyRecord } from './bodyAir.ts';
import { SKY_BODIES, spacePlaceOf, swgPutAway, type BodyLook, type SpacePlace } from '../look/bodiesFile.ts';
import { skyDirection, yawPitchOf } from '../system/places.js';
import { bakeable, skyPlaceId } from '../look/lookPictures.ts';
import { modelLook } from '../look/looks.js';
import { groundPlacesMix } from '../look/groundPlaces.ts';
import { privateLookOf } from '../look/privateSky.ts';
import { spaceBodyAir, spacePlaceIds } from '../../space/spaceAir.ts';
import { loadSpacePack } from '../../space/spaceData.ts';
import { packJson, siteBase } from '../../world/packFiles.ts';
import { PLANETS, planetsBelow, spaceZoneIdOf } from '../../data/planets.ts';
import { compileSystem, makeSkyState, realDays, skyAt } from '../system/system.js';
import { systemsOf } from '../system/worldDays.ts';
import { modelPoseOf, type PoseModel, type PoseState } from '../system/bodyPose.ts';
import { MOTION_TUNE, skyMotionFor, skyPlacesOf } from '../system/skyMotion.ts';
import { makeOrbit, orbitStep, type ZoneOrbit } from '../system/zoneOrbit.ts';
import { DEFAULT_USES, EXTRA_PLACES } from '../system/extraPlaces.js';
import { addedRow, lightWay, pairsOf, plainColour, swgAlone, worldOver, worldsUnder, zoneBelts, zoneBodies, type Way, type ZoneBelts, type ZonePlace, type ZoneRow } from '../system/zoneWays.js';
import type { SkyData } from '../../world/sky.ts';

// (The planet wave) What the world reads of the look bodies besides their plans: the plan's type, and the loading screen's one
// deadline for its looks (`lookBodyMath.ts`), begun with each pack's load and held by its settle, and the words for the bodies
// put off on it (`putOffWords`: why each was).
export type { LookBodyPlan } from './lookBody.ts';
export { beginLookScreen, lookScreenHolds, putOffWords } from './lookBodyMath.ts';

/** The motion's items as these plans read them (maker S's `SkyMotion.items`). */
export interface PlanMotion {
  readonly items: readonly { readonly place: string | null; readonly look: string | null; readonly drawn: boolean; readonly slot: string; readonly sizeDeg: number; readonly kind: string; readonly name: string; readonly star: boolean; readonly sheet: boolean }[];
  /** (The sky round's maker P, C) the largest each item is ever drawn (degrees), its picture's size; absent, its setting. */
  readonly largestDeg?: Float64Array;
  /** (Skies of his own worlds) the sky this world borrows under a system of its own (`SkyMotion.lent`), else null or absent. */
  readonly lent?: string | null;
  /** The places of the sky the system hides (`SkyMotion.hides`): no look is planned, and no disc picture baked, for one. */
  readonly hides?: ReadonlyMap<string, unknown>;
}

/** A look by its id in the file: a generated one or a model of ours (which is there with no file too), else none. */
function fileLook(id: string | null | undefined): { id: string; look: BodyLook } | null {
  if (!id) return null;
  const look = SKY_BODIES.file?.looks[id] ?? (modelLook(id) as BodyLook | null);
  return look && (look.kind === 'model' || bakeable(look)) ? { id, look } : null;
}

/** The look a place wears: his own of imported pictures in development where they are here, else the system's, else the file's. */
export function lookForPlace(place: string, systemLook: string | null): { id: string; look: BodyLook } | null {
  const own = privateLookOf(place);
  if (own) return own;
  return fileLook(systemLook) ?? fileLook(SKY_BODIES.file?.uses[place]);
}

/**
 * A ground sky's plans: each card of SWG's whose place wears a look (its record marked to stand down for it), then each extra
 * body of the applied system. `sky` the viewer's id of the sky, `cards` the sky's own, `group` the sky's group (the cards hang
 * there), `fovDeg` the camera's vertical field, `skyRadius` where SWG's cards hang.
 */
export function skyLookPlans(sky: string, cards: readonly SkyBodyCard[], group: THREE.Object3D, fovDeg: number, skyRadius: number, motion: PlanMotion | null, presetFor: (kind: string) => BodyLook | null): LookBodyPlan[] {
  const plans: LookBodyPlan[] = [];
  const counts: Record<string, number> = {};
  // each card of SWG's by its place (the viewer's id)
  const cardAt = new Map<string, SkyBodyCard>();
  for (const card of cards) {
    if (card.held) continue;
    const nameKey = card.slot === 'celestial' ? skyPlaceId(sky, 'celestial', card.file) : card.slot;
    counts[nameKey] = (counts[nameKey] ?? 0) + 1;
    cardAt.set(skyPlaceId(sky, card.slot, card.file, counts[nameKey]), card);
  }
  // (The sky round's maker P, the brief's A: one route under an applied system.) Every body the system names (drawn, not a star,
  // not a painted sheet) is drawn by its look at the motion's place, size, light and pose, whatever SWG's slot holds there (a
  // card of SWG's stands down for it: its record marked, `markLookDrawn`; a picture with no card, as Mustafar's sun picture in its
  // moon slot, is put away by the sky, `SwgSky.lookStands`). Its look: the system's, else the file's for its place, else (a
  // body with no place of SWG's) its kind's preset; a body on SWG's place with no look of his keeps SWG's picture there, placed,
  // sized and ordered by the system (`SwgSky.placeByMotion`). A place the system hides stays hidden (its item is undrawn).
  const used = new Set<string>();
  if (motion) {
    for (let j = 0; j < motion.items.length; j++) {
      const it = motion.items[j];
      if (!it.drawn || it.star || it.sheet) continue;
      // (a body with no place of SWG's by its number too: two bodies he gave one name are two bodies)
      const place = it.place ?? `${sky}:system:${it.name}#${j}`;
      if (used.has(place)) continue;
      const card = it.place ? cardAt.get(it.place) ?? null : null;
      const onSwg = it.slot !== 'extra' && it.slot !== 'none';
      const hit = lookForPlace(place, it.look) ?? (onSwg ? null : presetHit(it.kind, presetFor));
      if (!hit) continue;
      used.add(place);
      const deg = motion.largestDeg ? motion.largestDeg[j] : it.sizeDeg;
      plans.push({ place, id: hit.id, look: hit.look, record: card && card.air.kind === 'world' ? bodyRecord(card.air, hit.look.air) : null, where: 'sky', card, item: j, byMotion: true, group, order: -5, halfRad: ((deg > 0 ? deg : 1) * Math.PI) / 360, fovDeg });
    }
  }
  // SWG's cards the system does not draw by look (no system, or a place it does not name: SWG's rule there, as before), but for
  // the places it hides; over a lent sky (a world of his under its own system) none: every card of the lender stands down
  // (`SwgSky.useMotion`)
  if (motion?.lent) return plans;
  for (const [place, card] of cardAt) {
    if (used.has(place) || motion?.hides?.has(place)) continue;
    let item = -1;
    if (motion) {
      for (let j = 0; j < motion.items.length; j++) {
        if (motion.items[j].place === place && !motion.items[j].star) {
          item = j;
          break;
        }
      }
    }
    const hit = lookForPlace(place, item >= 0 ? motion!.items[item].look : null);
    if (!hit) continue;
    const tanD = (0.5 * card.disc.scale.x) / (skyRadius > 0 ? skyRadius : 1);
    plans.push({
      place,
      id: hit.id,
      look: hit.look,
      record: card.air.kind === 'world' ? bodyRecord(card.air, hit.look.air) : null,
      where: 'sky',
      card,
      item,
      group: card.disc.parent ?? group,
      order: card.disc.renderOrder,
      halfRad: Math.atan(tanD > 0 ? tanD : 0.01),
      fovDeg,
    });
  }
  return plans;
}

/**
 * (The sky round's maker P, A) The places a sky's plans draw by the motion's route (an item of the applied system), which the
 * sky puts SWG's own pictures away for, whatever they are (`SwgSky.lookStands`).
 */
export function motionLookPlaces(plans: readonly LookBodyPlan[]): Set<string> {
  const out = new Set<string>();
  for (const p of plans) if (p.byMotion) out.add(p.place);
  return out;
}

/** Where SWG's cards hang in a ground sky (`sky.ts`' `SKY_RADIUS`): a card's width over it is its angle's tangent. */
export const SKY_CARD_REACH = 3500;

/**
 * The places a sky's plans draw whole, and those the applied system hides: wave 4b's disc pictures are made only for the rest
 * (`wearSkyLooks`), so no loading screen bakes a picture for a card that is never shown.
 */
export function lookPlaces(plans: readonly LookBodyPlan[], motion: PlanMotion | null = null): Set<string> {
  const out = new Set<string>(motion?.hides?.keys());
  for (const p of plans) if (p.card) out.add(p.place);
  return out;
}

/** Each planned card's record told its look draws it (its card, twin and halo stand down: `SkyBodies.frame`). */
export function markLookDrawn(plans: readonly LookBodyPlan[]): void {
  for (const p of plans) {
    const st = p.card?.disc.userData.swgBodyCard as BodyCardState | undefined;
    if (st) st.lookDrawn = true;
  }
}

function presetHit(kind: string, presetFor: (kind: string) => BodyLook | null): { id: string; look: BodyLook } | null {
  const look = presetFor(kind);
  return look ? { id: `preset:${kind}`, look } : null;
}

/**
 * A space place he moved in the space body viewer (pass 2, wave 5; the file's `places`): `dir` (the planet's unit direction as the
 * game reads the zone's file, X mirrored) turned to his yaw and pitch, each where he set it, the other kept (`places.js`' own
 * reading of a zone's planet, `yawPitchOf` and `skyDirection`). Written into `dir` in place.
 */
export function placeSpaceBody(place: SpacePlace, dir: { x: number; y: number; z: number }): void {
  if (place.yaw === undefined && place.pitch === undefined) return;
  const was = yawPitchOf(dir);
  const d = skyDirection(place.yaw ?? was.yaw, place.pitch ?? was.pitch);
  dir.x = d.x;
  dir.y = d.y;
  dir.z = d.z;
}

/** A space body's radius for its size across (degrees) where the zone hangs it `distance` away: the viewer's size read back. */
export function spaceBodyRadiusOf(sizeDeg: number, distance: number): number {
  const half = ((sizeDeg > 0 ? sizeDeg : 0.01) * Math.PI) / 360;
  return distance * Math.sin(half < Math.PI / 2 ? half : Math.PI / 2);
}

/** A space zone's planets as the world hung them (its sphere, the radius it was built at, its row in the zone's file). */
export interface SpacePlanetHung {
  readonly mesh: THREE.Mesh;
  readonly radius: number;
  readonly index: number;
}

/**
 * A space zone's plans: each planet whose place wears a look (`<zone>:<appearance>`, `#n` where it repeats), its air the
 * ground world's own record where it is one, and its lean, turn, spin, brightness and light where he set them. `appearances`
 * the zone's file's planets in order.
 */
export function spaceLookPlans(zone: string, appearances: readonly string[], planets: readonly SpacePlanetHung[], group: THREE.Object3D, fovDeg: number): LookBodyPlan[] {
  const ids = spacePlaceIds(zone, appearances);
  const plans: LookBodyPlan[] = [];
  for (const p of planets) {
    const place = ids[p.index];
    if (!place) continue;
    const hit = lookForPlace(place, null);
    if (!hit) continue;
    const air = spaceBodyAir(appearances[p.index]);
    const mp = p.mesh.position;
    const d = Math.sqrt(mp.x * mp.x + mp.y * mp.y + mp.z * mp.z);
    const s = d > 1e-6 ? (p.radius * p.mesh.scale.x) / d : 0.1;
    const set = spacePlaceOf(place);
    const way = set?.light && d > 1e-6 ? lightWay(set.light, { x: mp.x / d, y: mp.y / d, z: mp.z / d }, hit.look) : null;
    plans.push({
      place,
      id: hit.id,
      look: hit.look,
      record: air.kind === 'world' ? bodyRecord(air, hit.look.air) : null,
      where: 'space',
      mesh: p.mesh,
      radius: p.radius,
      item: -1,
      group,
      order: p.mesh.renderOrder,
      halfRad: Math.asin(s < 0.999 ? s : 0.999),
      fovDeg,
      ...(set?.tilt !== undefined ? { tilt: set.tilt } : {}),
      ...(set?.turn !== undefined ? { turn: set.turn } : {}),
      ...(set?.spin !== undefined ? { spin: set.spin } : {}),
      ...(set?.brightness !== undefined ? { brightness: set.brightness } : {}),
      ...(way ? { lightDir: way } : {}),
    });
  }
  return plans;
}

// ---------------------------------------------------------------- what hangs in a zone besides its pack's own bodies

/**
 * What hangs in a zone besides the pack's own rows, in order, and its system's belts (`zoneWays.js` says how each comes to hang);
 * which of the pack's own rows do not hang (`gone`, by their places); and the record its bodies are moved by each frame where the
 * zone is in true orbit (`zoneOrbit.ts`: `orbitStep`), whose first row is the world itself.
 */
export interface ZoneHang {
  readonly rows: ZoneRow[];
  readonly belts: ZoneBelts | null;
  readonly gone: ReadonlySet<string>;
  readonly orbit: ZoneOrbit | null;
}

/** What `zoneHangOf` asks for besides the owner's file: a ground world's sky file, and the zone's own bodies' places. The game's; a test hands its own. */
export interface ZoneAsk {
  ground(world: string): Promise<SkyData | null>;
  places(zone: string): Promise<readonly ZonePlace[]>;
}
const ASK: ZoneAsk = {
  // (read once a session with every other reader of it: a zone's ground is mostly where one came from)
  ground: (world) => packJson<SkyData>(world, 'sky.json', siteBase(), { probe: false, shared: true }).catch(() => null),
  places: async (zone) => {
    const pack = await loadSpacePack(siteBase(), zone);
    return spacePlaceIds(zone, (pack?.planets ?? []).map((p) => p.appearance)).map((id) => ({ id }));
  },
};

/** A ground world's sky file with the places he sized laid over it, as that world's own screen lays them (`groundPlaces.ts`); the console's word stays that screen's. */
function groundAsDrawn(world: string, data: SkyData | null): SkyData | null {
  const mix = data ? groundPlacesMix(world, undefined, { world: '', places: {} }) : null;
  return data && mix ? mix(data) : data;
}

/** The look a body of a ground's sky wears by the file, as that ground draws it: the system's, else the one its place wears there; '' for neither. */
function groundLookId(item: { place: string | null; look: string | null }): string {
  return (fileLook(item.look) ?? fileLook(item.place ? SKY_BODIES.file?.uses[item.place] : null))?.id ?? '';
}

/**
 * What hangs in `zone` besides the converted pack's own bodies, or null where nobody changed it (it then hangs as it always
 * has): the bodies he added, and the zone's star system where he hangs it (`zoneWays.js`). `sun` is the way toward the zone's
 * sun as the zone is lit, `nowMs` the shared clock's moment: the bodies stand where the system has them at that moment, and stay,
 * but in true orbit, where they are where the system has them at every moment (`orbitStep`).
 * The places every player's game has besides SWG's (`EXTRA_PLACES`: the station over Endor) hang with no word of his.
 */
export async function zoneHangOf(zone: string, sun: Way, nowMs: number, ask: ZoneAsk = ASK): Promise<ZoneHang | null> {
  const file = SKY_BODIES.file;
  const record = file?.zoneWays?.[zone] ?? null;
  const hidden = new Set(record?.hide ?? []);
  const rows: ZoneRow[] = [];
  const planet = PLANETS.find((p) => p.id === zone);
  const below = planet ? planetsBelow(planet) : [];
  const rowOf = (id: string, a: Parameters<typeof addedRow>[1]): void => {
    const hit = fileLook(a.look);
    const row = addedRow(id, a, hit?.look ?? null, below);
    row.colour = plainColour(hit?.look);
    rows.push(row);
  };
  for (const e of EXTRA_PLACES) {
    if (e.zone !== zone || e.kind !== 'body' || hidden.has(e.id)) continue;
    const s = e.start;
    const look = file?.uses[e.id] ?? DEFAULT_USES[e.id] ?? '';
    rowOf(e.id, { name: e.what, yaw: s.yaw ?? 0, pitch: s.pitch ?? 0, size: s.size ?? 1, distance: s.distance ?? 1000, look, ...(file?.places[e.id] ?? {}) });
  }
  for (const [id, a] of Object.entries(record?.added ?? {})) if (!hidden.has(id)) rowOf(id, a);
  let belts: ZoneBelts | null = null;
  const gone = new Set<string>();
  const away = swgPutAway(zone);
  if (file && (record?.way || away)) {
    try {
      const over = worldOver(worldsUnder(zone, systemsOf(file.systems), spaceZoneIdOf), record?.world);
      if (over) {
        const own = file.zones[zone];
        const [data, swg] = await Promise.all([record?.way ? ask.ground(over.world) : null, own ? [] : ask.places(zone)]);
        const zonePlaces: ZonePlace[] = own ? Object.entries(own.bodies).map(([id, b]) => ({ id, own: true, name: b.name })) : [...swg];
        const mine: ZonePlace[] = rows.map((r) => ({ id: r.id, own: true, name: r.name }));
        const put = (b: { id: string; name: string; world: string; pair: string }): void => {
          // (one he added that stands for a world of the system is that world's body)
          const his = b.pair && b.world ? rows.find((r) => r.id === b.pair) : undefined;
          if (his) his.world = b.world;
        };
        const motion = record?.way === 'orbit' ? skyMotionFor(file.systems, over.world, over.planet, groundAsDrawn(over.world, data)) : null;
        if (motion && motion.version === 2 && motion.casterJ >= 0) {
          const made = makeOrbit({ system: over.system, motion, record, places: zonePlaces, added: rows, lookOf: groundLookId, lookAt: (place) => fileLook(file.uses[place])?.id ?? '', lookById: (id) => fileLook(id)?.look ?? null });
          for (const r of made.rows) if (!rows.includes(r)) r.colour = plainColour(fileLook(r.look)?.look);
          orbitStep(made.orbit, { count: motion.countOf(realDays(nowMs)) });
          return { rows: made.rows, belts: made.belts, gone: made.gone, orbit: made.orbit };
        }
        if (away) for (const id of swgAlone(zonePlaces, pairsOf(over.system, over.sys, [...zonePlaces, ...mine], record?.pairs ?? null), over.planet)) gone.add(id);
        if (record?.way !== 'system') return rows.length || gone.size ? { rows, belts, gone, orbit: null } : null;
        const places = skyPlacesOf(over.world, groundAsDrawn(over.world, data));
        const M = compileSystem(over.sys, (id) => places.get(id)?.sizeDeg ?? null, (id) => places.get(id)?.sheet === true, { world: over.world, placeExists: (id) => places.has(id) });
        const st = skyAt(M, realDays(nowMs), makeSkyState(M));
        const mp = modelPoseOf(M as unknown as PoseModel, st as unknown as PoseState & { T: number }, MOTION_TUNE.distanceSize);
        const at = zoneBodies({
          system: over.system, M, st, poses: mp.poses, sizes: mp.sizes, spins: mp.kit.spinDeg, sun, record,
          // (one he added that is a body of the system by its name is that body, which then hangs once)
          places: [...zonePlaces, ...mine],
          lookOf: groundLookId,
          lookById: (id) => fileLook(id)?.look ?? null,
        });
        for (const b of at.bodies) {
          put(b);
          if (!b.shown || !b.row) continue;
          b.row.colour = plainColour(fileLook(b.row.look)?.look);
          rows.push(b.row);
        }
        belts = zoneBelts(M, st, at.turn, at.bodies);
      }
    } catch (err) {
      // the zone keeps its own bodies and his: a system that cannot be worked out never stops a zone loading
      console.warn(`space: the star system could not be hung in ${zone}`, err);
    }
  }
  return rows.length || belts || gone.size ? { rows, belts, gone, orbit: null } : null;
}

/** The plans of those rows, as `spaceLookPlans` makes the pack's own: `hung[i].index` is the row's place in `rows`. */
export function zoneLookPlans(rows: readonly ZoneRow[], hung: readonly SpacePlanetHung[], group: THREE.Object3D, fovDeg: number, presetFor: (kind: string) => BodyLook | null): LookBodyPlan[] {
  const plans: LookBodyPlan[] = [];
  for (const p of hung) {
    const row = rows[p.index];
    if (!row) continue;
    const hit = (row.place ? lookForPlace(row.place, row.look || null) : fileLook(row.look)) ?? presetHit(row.kind, presetFor);
    if (!hit) continue;
    const air = row.world ? spaceBodyAir(`planet_${row.world}`) : null;
    plans.push({
      place: row.id,
      id: hit.id,
      look: hit.look,
      record: air?.kind === 'world' ? bodyRecord(air, hit.look.air) : null,
      where: 'space',
      mesh: p.mesh,
      radius: p.radius,
      item: -1,
      group,
      order: p.mesh.renderOrder,
      halfRad: (row.size * Math.PI) / 360,
      fovDeg,
      pose: row.pose,
      tilt: row.tilt,
      turn: row.turn,
      spin: row.spin,
      brightness: row.brightness,
      lightDir: row.light,
    });
  }
  return plans;
}
