// An NPC pilot. The game's server flew its NPC ships and none of that shipped, so every state and
// number here is INVENTED: patrolling an anchor's route, holding a formation slot, engaging with a
// lead on the target, breaking off before a collision, jinking when shot from behind, fleeing when
// the hull is nearly gone (TIE pilots never flee), and returning to the anchor. The brain fills the
// ship's drive in place (flyShip reads the stick, the roll and the cruise from it), and fires the
// ship's own guns through its combat's turn and cooldown with the bolts its components fire.
//
// What it wants, a way and a speed, is flown by one of two hands: the stick of pilot.ts, or the mark and the keys
// the player flies by (pilotHand.ts), which is a fighter's while the player's new flight is on (`npcByHand`).
//
// Nothing is allocated per frame: module scratch vectors, and each brain's own kept objects.
import * as THREE from 'three';
import { NOBODY, PLAYER_KEY, type Living } from '../combat/kit';
import { boltColour } from '../combat/boltLight.ts';
import type { Bolts, ProjectileVisual } from '../combat/bolts';
import type { Effects } from '../combat/effects';
import { RAPIER, type Physics } from '../core/physics';
import type { DriveInput } from '../vehicles/vehicle';
import { NpcWingHand, npcFighting } from '../vehicles/wings.ts';
import { ShipContact, type ShipContacts } from './contacts';
import { shipHostile } from './factions';
import { slotOf } from './hullNpc.ts';
import { AVOID_TUNE, PILOT_SKILL, aimPoint, formationPoint, pushApart, skillOfTier, skillStick, slotCruise, steerToward, toLocal, type PilotSkill, type Stick } from './pilot';
import { NPC_FIGHT, npcByHand, pauseOf, turnsWhenChased, type Shooter } from './npcTune.ts';
import { PILOT_HAND, handsOff, newPilotHand, pilotKeys } from './pilotHand.ts';
import { targetable } from './shipCombat';
import { skillTier } from './tierLadder.ts';
import type { NpcShip } from './npcShips';
import { combatSounds } from '../audio/combatSounds';

export type BrainState = 'patrol' | 'formation' | 'engage' | 'breakoff' | 'evade' | 'flee' | 'return';

/** How well a tier flies and shoots: invented, kept with the pilot's other numbers in pilot.ts (PILOT_SKILL). */
export const SKILL = PILOT_SKILL;
/** How far a pilot sees a ship it would attack (metres), in space and near a planet (invented). */
export const DETECT = { space: 1500, planet: 800 };
/**
 * How far from its anchor (or where it was stood) a pilot chases before it turns back (invented): every group's own
 * `leash`, which is this for every group but one of hulls bigger than a fighter (`hullLayout`).
 */
export const LEASH = 4000;
/** The least height over the ground a pilot flies at on a planet (invented). */
export const MIN_ALTITUDE = 60;

/**
 * The rest of the brain's invented numbers, in one place. How it keeps clear of what is ahead and of
 * other ships is `AVOID_TUNE` in pilot.ts, which the shuttles' pilot keeps clear by as well.
 */
const TUNE = {
  /** Past this off the nose the pilot rolls the target overhead and pulls, as a fighter turns (radians). */
  bankBeyond: THREE.MathUtils.degToRad(35),
  /** Seconds a blow is remembered for retaliation. */
  retaliate: 20,
  /** The range an engaging pilot holds, as a share of the distance, within 0.4 and 1 of the top speed. */
  holdShare: 0.6,
  /** Coming at each other: this share of the top speed. On a target's tail: this far behind it (metres). */
  passShare: 0.55,
  tailRange: 250,
  /** Farther than this the pilot boosts toward its target (metres). */
  boostBeyond: 1200,
  /** Seconds of a break-off (plus up to one more). */
  breakSeconds: 1.2,
  /**
   * A break-off: the target's closest approach within `breakAhead` s passing nearer than the hulls and `collideMargin` (m). By the
   * player's own flight a ship slides on the way it went while its nose comes round, and has to begin sooner.
   */
  breakAhead: 0.8,
  breakAheadByHand: 1.3,
  collideMargin: 25,
  /** A jink: this long in all, each turn this long (plus up to as much again), this far off the nose (radians). */
  evadeSeconds: 3,
  jinkEvery: 0.6,
  jinkAngle: THREE.MathUtils.degToRad(70),
  /** An attacker behind within this range (m) makes a pilot jink. */
  evadeBehind: 400,
  /**
   * By the player's own flight (`turnsWhenChased`): who is this near behind with its nose this near on the pilot is on its tail, and
   * is borne for so long over the pilot's reaction. Then the roll that gives it away, so long and so hard, and one turn to that
   * side as hard as the ship can, this long (plus up to so much more) at this share of the top speed, where a ship turns best.
   */
  tailWithin: 650,
  tailNose: Math.cos(THREE.MathUtils.degToRad(20)),
  tailPatience: 0.7,
  warnSeconds: 0.4,
  warnRoll: 0.9,
  turnSeconds: 2,
  turnMore: 1.2,
  turnShare: 0.62,
  /**
   * Going round and round (`NPC_FIGHT.letGo`): the seconds in which its own nose comes round faster than this (radians a second) with
   * its target this near (m) are counted, and go again this much faster when it does not. Then straight on for so long (plus up to so
   * much more).
   */
  roundRate: THREE.MathUtils.degToRad(30),
  roundWithin: 500,
  roundFades: 3,
  straightSeconds: 2.5,
  straightMore: 1.5,
  /** Under this share of the hull a pilot flees (not an Imperial one), for this long. */
  fleeShare: 0.2,
  fleeSeconds: 12,
  /** Seconds without a target before the pilot turns back. */
  lostSeconds: 8,
  /** A patrol's next point once within this (metres), at this share of the top speed. */
  waypointReach: 150,
  patrolShare: 0.5,
  /** A wingman aims this far ahead of its slot along the leader's nose (metres). */
  slotAhead: 60,
  /** Returning: back in its place within this (metres). */
  homeReach: 1200,
  /** A shot at the player on foot: this share of its damage, aimed this high over the feet (m). */
  onFootShare: 0.25,
  chest: 1.1,
};

/** What a brain needs from the world, kept by the manager and filled once a frame. */
export interface BrainContext {
  readonly ships: ShipContacts;
  readonly bolts: Bolts;
  /** For the obstacle ray; null leaves it out. */
  physics: Physics | null;
  projectileFor(index: number): ProjectileVisual | null;
  effects(): Effects | null;
  /** The terrain's height on a planet; null in space. */
  groundAt: ((x: number, z: number) => number) | null;
  space: boolean;
  /** NPC fire allowed this frame (not passive, under the NPC bolt cap). */
  mayFire: boolean;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const pos = new THREE.Vector3();
const vel = new THREE.Vector3();
const nose = new THREE.Vector3();
const want = new THREE.Vector3();
const tPos = new THREE.Vector3();
const tVel = new THREE.Vector3();
const aim = new THREE.Vector3();
const toT = new THREE.Vector3();
const slotPt = new THREE.Vector3();
const slotV = new THREE.Vector3();
const leaderNose = new THREE.Vector3();
const local = new THREE.Vector3();
const localUp = new THREE.Vector3();
const shipUp = new THREE.Vector3();
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const shotFrom = new THREE.Vector3();
const shotDir = new THREE.Vector3();
const inherit = new THREE.Vector3();
const attitude = new THREE.Quaternion();
/** A formation slot's [x, y, z], kept (`slotOf`). */
const slotArr = [0, 0, 0];

/** A contact that may still be fought, or the player on foot still there. */
function alive(t: Living | null, me: ShipContact): boolean {
  if (!t || t === me) return false;
  if (t instanceof ShipContact) return !t.vehicle.disposed && targetable(t);
  return !t.dead;
}

export class NpcBrain implements Shooter {
  state: BrainState = 'patrol';
  targetKey = NOBODY;
  /** The target this key named when last resolved (checked every frame, chosen again every `reaction`). */
  target: Living | null = null;
  /** What flyShip reads: kept and refilled, never replaced. */
  readonly drive: DriveInput = { throttle: 0, steer: 0, heading: null, boost: false, hop: false, up: false, down: false, stickX: 0, stickY: 0, cruise: 0, hand: undefined, pull: 0, drift: false, share: 1, tune: undefined };
  /** Its hands on the player's own flight. */
  readonly hands = newPilotHand();
  /** How far it is from the player it is after, whether it may shoot at them now, and the round's mark (`giveTurns`, kept by the manager). */
  far = Infinity;
  turn = true;
  taken = false;
  /** Shots fired, for the console. */
  shots = 0;
  /** Its hand on the wings: when it last fought, and what that makes of them now. */
  readonly wingHand = new NpcWingHand();
  /**
   * How well it flies and shoots, read at its tier every time it is asked rather than once at the spawn, so the tier
   * ladder's dials (`tierLadder.ts`, `__debug.npcShips({ ladder })`) reach a pilot already in the air. A table lookup.
   */
  private get skill(): PilotSkill {
    return skillOfTier(this.ship.type.tier);
  }
  /** The stick the pilot wants (steerToward's), and the one its hand holds (capped and eased by its skill). */
  private readonly stick: Stick = { x: 0, y: 0, roll: 0 };
  private readonly held: Stick = { x: 0, y: 0, roll: 0 };
  private nextPick: number;
  private nextRay: number;
  private stateUntil = 0;
  private lostSince = 0;
  private fled = false;
  /** The last blow the brain has seen (the contact's `lastAttackedAt`), so a new one can make it jink. */
  private seenHit = -Infinity;
  private readonly fleeFrom = new THREE.Vector3();
  /** A break-off's or a jink's direction, in the world. */
  private readonly away = new THREE.Vector3();
  private jinkAt = 0;
  /** Seconds somebody has been on its tail, dying away; the end of the roll that gives a hard turn away, and the turn's side (1 left, -1 right) and climb. */
  private tail = 0.5;
  private warnUntil = 0.5;
  private turnSide = 1;
  private turnRise = 0.5;
  /** Seconds it has gone round and round with its target, and how many times `NPC_FIGHT.letGo` it bears this time: it is drawn anew each time. */
  private round = 0.5;
  private bears = 0.5;
  private avoidUntil = 0;
  private readonly avoid = new THREE.Vector3();
  private readonly rayOrigin = { x: 0, y: 0, z: 0 };
  private readonly rayDir = { x: 0, y: 0, z: 1 };
  private readonly ray = new RAPIER.Ray(this.rayOrigin, this.rayDir);
  /** The world the obstacle ray is cast in, for its filter below; set just before the cast. */
  private rayWorld: Physics | null = null;
  /**
   * What the obstacle ray may meet: not a ghosted hull (in a jump, or still being prepared; its colliders in no group), nor
   * a sensor, nor another ship's simple outline: a pilot sees the plating. Made once.
   */
  private readonly solidOnly = (c: RAPIER.Collider): boolean => c.collisionGroups() !== 0 && !c.isSensor() && !this.rayWorld?.isOutline(c.handle);
  /** Within the leash of the group's anchor (or where it was stood): nothing farther is chased. Made once. */
  private readonly leashed = (t: Living): boolean => {
    const g = this.ship.group;
    return t.pos.distanceToSquared(g.anchor ? g.anchor.pos : g.home) <= g.leash * g.leash;
  };

  constructor(
    private readonly ship: NpcShip,
    private readonly rng: () => number,
  ) {
    // Staggered, so a group does not all choose and look on the same frame.
    this.nextPick = rng() * this.skill.reaction;
    this.nextRay = rng() * AVOID_TUNE.rayEvery;
    this.tail = this.warnUntil = this.turnRise = this.round = 0;
    this.bears = 1;
  }

  /** Forget the target (it went into a jump, or the world changed). */
  drop(): void {
    this.target = null;
    this.targetKey = NOBODY;
  }

  /** Think one step: choose the target, move the state, fill the drive, and fire. */
  think(dt: number, now: number, ctx: BrainContext): void {
    const ship = this.ship;
    const v = ship.vehicle;
    const me = ship.contact;
    const combat = me.combat;
    if (v.disposed || me.dead) return;
    const space = ctx.space;
    const s = v.spec;
    const top = s.maxSpeed * (space ? 2 : 1);
    const boostTop = s.boostSpeed * (space ? 2 : 1);
    pos.copy(v.pos);
    nose.set(0, 0, 1).applyQuaternion(v.group.quaternion);
    v.going(vel);
    const group = ship.group;
    const leader = group.members[0] ?? ship;
    const isLeader = leader === ship;
    const home = group.anchor ? group.anchor.pos : group.home;

    // The target: checked every frame (`targetable`: a ship in a jump, or dead, is dropped at once), chosen again every `reaction`.
    if (this.target && !alive(this.target, me)) this.drop();
    if (now >= this.nextPick) {
      this.nextPick = now + this.skill.reaction;
      this.pick(now, ctx, isLeader ? null : leader);
    }
    const target = this.target;
    // By the player's own flight, or by the stick; and what it does with somebody on its tail.
    const byHand = npcByHand() && !s.big;
    const turns = byHand && turnsWhenChased();

    // The state.
    if (target) {
      this.lostSince = now;
      if (!this.fled && me.faction !== 'imperial' && v.hp / v.maxHp < TUNE.fleeShare) {
        this.fled = true;
        this.state = 'flee';
        this.stateUntil = now + TUNE.fleeSeconds;
        this.fleeFrom.copy(target.pos);
      } else if (this.state !== 'breakoff' && this.state !== 'evade' && this.state !== 'flee') this.state = 'engage';
      // Beyond the leash: let go and go back.
      if (this.state !== 'flee' && pos.distanceToSquared(home) > group.leash * group.leash) {
        this.drop();
        this.state = 'return';
      }
    } else if (this.state === 'engage' || this.state === 'breakoff' || this.state === 'evade') {
      this.state = now - this.lostSince > TUNE.lostSeconds || pos.distanceTo(home) > (group.anchor?.radius ?? 0) + TUNE.homeReach ? 'return' : isLeader ? 'patrol' : 'formation';
    }
    if ((this.state === 'breakoff' || this.state === 'evade') && now >= this.stateUntil) this.state = target ? 'engage' : 'return';
    if (this.state === 'flee' && now >= this.stateUntil) this.state = 'return';
    if (!target && (this.state === 'patrol' || this.state === 'formation')) this.state = isLeader ? 'patrol' : 'formation';

    // Where to go, and how fast.
    let speed = top * TUNE.patrolShare;
    let roll = 0;
    let boost = false;
    let firing = false;
    let aimValid = false;
    let targetDist = Infinity;
    switch (this.state) {
      case 'engage':
      case 'breakoff':
      case 'evade': {
        const t = target!;
        // The middle of a hull: its `pos` is its underside, and a shot sent there goes by under most fighters.
        if (t instanceof ShipContact) {
          t.vehicle.middle(tPos);
          t.vehicle.going(tVel);
        } else {
          tPos.copy(t.pos);
          tVel.set(0, 0, 0);
          tPos.y += TUNE.chest;
        }
        toT.copy(tPos).sub(pos);
        targetDist = toT.length();
        const weapon = combat && v.guns.length ? combat.weaponOfGun(combat.nextGun % v.guns.length) : null;
        const boltSpeed = weapon?.speed ?? 600;
        aimValid = aimPoint(pos, vel, tPos, tVel, boltSpeed, this.skill.lead, aim) !== null;
        if (!aimValid) aim.copy(tPos);
        if (this.state === 'engage') {
          const radii = v.radius + t.radiusToward(pos);
          // A collision course: the closest approach within `collideSeconds` passes nearer than the hulls and a margin.
          tmp.copy(tVel).sub(vel);
          const rv2 = tmp.lengthSq();
          const tca = rv2 > 1e-6 ? -toT.dot(tmp) / rv2 : -1;
          const miss = tca > 0 && tca < (byHand ? TUNE.breakAheadByHand : TUNE.breakAhead) ? tmp2.copy(toT).addScaledVector(tmp, tca).length() : Infinity;
          if (targetDist < this.skill.breakRange * 0.5 + radii || miss < radii + TUNE.collideMargin) {
            // Turn off to the side (a little away from the target), full speed, for a second or two.
            this.state = 'breakoff';
            this.stateUntil = now + TUNE.breakSeconds + this.rng();
            tmp.crossVectors(toT, WORLD_UP);
            if (tmp.lengthSq() < 1e-6) tmp.set(1, 0, 0);
            tmp.normalize().multiplyScalar(this.rng() < 0.5 ? 1 : -1);
            this.away.copy(toT).normalize().multiplyScalar(-0.3).addScaledVector(tmp, 0.95).normalize();
          } else if (this.hitFromBehind(now, ctx) || (turns && this.followed(t, targetDist, dt))) {
            this.state = 'evade';
            this.stateUntil = now + TUNE.evadeSeconds;
            this.jinkAt = now;
            if (turns) {
              this.tail = 0;
              this.warnUntil = now + TUNE.warnSeconds;
              this.stateUntil = this.warnUntil + TUNE.turnSeconds + TUNE.turnMore * this.rng();
              this.turnSide = this.rng() < 0.5 ? 1 : -1;
              this.turnRise = (this.rng() - 0.35) * 0.8;
            }
          } else if (byHand && this.goneRound(targetDist, dt)) {
            // Out of the circle by its nose, and back at its target from farther off.
            this.state = 'breakoff';
            this.stateUntil = now + TUNE.straightSeconds + TUNE.straightMore * this.rng();
            this.away.copy(nose);
          }
        }
        if (this.state === 'engage') {
          want.copy(aim).sub(pos);
          // How fast: coming at each other, slow (a longer firing pass and a tighter turn after it); on its tail, hold
          // `tailRange` behind at its own speed; else close at a share of the distance.
          const tSpeed = tVel.length();
          const away = targetDist > 1e-3 && tSpeed > 1 ? tVel.dot(toT) / (tSpeed * targetDist) : 0;
          if (away < -0.5) speed = TUNE.passShare * top;
          else if (away > 0.5) speed = THREE.MathUtils.clamp(tSpeed + (targetDist - TUNE.tailRange) * 0.5, 0.4 * top, top);
          else speed = THREE.MathUtils.clamp(targetDist * TUNE.holdShare, 0.4 * top, top);
          boost = targetDist > TUNE.boostBeyond;
          firing = true;
        } else if (this.state === 'breakoff') {
          want.copy(this.away);
          speed = top;
        } else if (turns) {
          // The nose held and the ship rolled to one side, for whoever follows to see; then round that way, as the view has it
          // (the ship leans in it), a little up or down.
          const up = this.hands.hand.flight.up;
          want.copy(nose);
          if (now < this.warnUntil) {
            roll = -TUNE.warnRoll * this.turnSide;
            speed = top * TUNE.patrolShare;
          } else {
            tmp.copy(space ? (up as THREE.Vector3) : WORLD_UP);
            want.addScaledVector(tmp2.crossVectors(tmp, nose).normalize(), 1.6 * this.turnSide).addScaledVector(tmp, this.turnRise);
            speed = top * TUNE.turnShare;
          }
        } else {
          // A jink: hard turns this way and that, boosting.
          if (now >= this.jinkAt) {
            this.jinkAt = now + TUNE.jinkEvery * (1 + this.rng());
            tmp.set(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).cross(nose);
            if (tmp.lengthSq() < 1e-6) tmp.set(0, 1, 0);
            tmp.normalize();
            this.away.copy(nose).multiplyScalar(Math.cos(TUNE.jinkAngle)).addScaledVector(tmp, Math.sin(TUNE.jinkAngle));
          }
          want.copy(this.away);
          speed = boostTop;
          boost = true;
        }
        break;
      }
      case 'flee':
        want.copy(pos).sub(this.fleeFrom);
        speed = boostTop;
        boost = true;
        break;
      case 'return':
        if (isLeader) {
          const wp = group.route[group.waypoint] ?? home;
          want.copy(wp).sub(pos);
          if (want.length() < TUNE.homeReach) this.state = 'patrol';
        } else {
          this.slotPoint(leader, space, ctx);
          want.copy(slotPt).sub(pos);
          if (want.length() < TUNE.homeReach) this.state = 'formation';
        }
        speed = top * 0.8;
        break;
      case 'formation': {
        if (isLeader) {
          // Its leader went: it leads now, on the route.
          this.state = 'patrol';
          this.patrol(pos, group);
          want.copy(group.route[group.waypoint] ?? home).sub(pos);
          break;
        }
        this.slotPoint(leader, space, ctx);
        // Aim a little ahead of the slot along the leader's nose; the cruise holds the slot.
        tmp.copy(slotPt).sub(pos);
        const off = tmp.length();
        const ahead = tmp2.copy(pos).sub(slotPt).dot(leaderNose);
        const lead = leader.vehicle;
        if (off > 500) {
          want.copy(tmp);
          speed = top;
        } else {
          want.copy(slotPt).addScaledVector(leaderNose, TUNE.slotAhead).sub(pos);
          speed = slotCruise(Math.max(0, lead.cruise), ahead, top);
        }
        break;
      }
      default:
        this.patrol(pos, group);
        want.copy(group.route[group.waypoint] ?? home).sub(pos);
        speed = top * TUNE.patrolShare;
    }
    // The wings, with the state settled: open while it fights a target it holds, shut a few seconds after its last fight
    // (the game's pilots opened them on taking a target and shut them in everything else).
    v.wings.brain = this.wingHand.want(npcFighting(this.state, this.target !== null), now);
    if (want.lengthSq() < 1e-6) want.copy(nose);
    want.normalize();

    // Always: an obstacle ahead, another ship too near, the ground too near.
    this.lookAhead(now, v, ctx);
    // Any of these pulls is flown with the whole stick at once (skillStick's `urgent`), as before the tiers had a hand.
    let urgent = now < this.avoidUntil;
    if (urgent) want.addScaledVector(this.avoid, 2).normalize();
    if (this.keepApart(v, ctx)) urgent = true;
    if (!space && ctx.groundAt) {
      const g = ctx.groundAt(pos.x, pos.z);
      const gAhead = ctx.groundAt(pos.x + vel.x * AVOID_TUNE.rayAhead, pos.z + vel.z * AVOID_TUNE.rayAhead);
      const h = Math.min(pos.y - g, pos.y + vel.y * AVOID_TUNE.rayAhead - gAhead);
      if (h < MIN_ALTITUDE) {
        want.y += 1 + (MIN_ALTITUDE - h) / MIN_ALTITUDE;
        want.normalize();
        urgent = true;
      }
    }

    const canBoost = boost && !!combat && combat.boostLeft > 0;
    const cruise = canBoost ? Math.max(speed, top * 1.05) : Math.min(speed, top);
    const d = this.drive;
    d.cruise = cruise;
    if (byHand) {
      // The mark to where it wants the nose, W and S for the speed.
      const h = this.hands;
      h.way.x = want.x;
      h.way.y = want.y;
      h.way.z = want.z;
      h.speed = cruise;
      h.boost = canBoost;
      h.urgent = urgent;
      // (Nothing is given away by a pilot who has something to miss.)
      h.roll = urgent ? 0 : roll;
      h.cruise = v.cruise;
      h.dt = dt;
      pilotKeys(h, v.attitude, PILOT_HAND[skillTier(ship.type.tier)], d);
    } else {
      // The stick, the roll and the cruise, in flyShip's own senses.
      if (d.hand) handsOff(this.hands, d);
      attitude.copy(v.group.quaternion);
      toLocal(attitude, want, local);
      const level = space ? null : toLocal(attitude, WORLD_UP, localUp);
      steerToward(local, TUNE.bankBeyond, level, this.stick);
      // The hand: the tier's cap on the stick and how quickly it gets there (all of it at once while pulling away from something).
      skillStick(this.stick, this.skill, dt, this.held, urgent);
      d.stickX = this.held.x;
      d.stickY = this.held.y;
      d.steer = this.held.roll;
      d.throttle = v.cruise < cruise - 1 ? 1 : 0;
      d.boost = canBoost;
    }

    if (firing && target && ctx.mayFire && this.turn) this.fire(target, targetDist, v, ctx);
  }

  /** The target, chosen: who struck in the last 20 s (never its own side), the leader's, the nearest it would attack, or for a hand-stood hostile group the player's ship. */
  private pick(now: number, ctx: BrainContext, leader: NpcShip | null): void {
    const me = this.ship.contact;
    const ships = ctx.ships;
    const group = this.ship.group;
    const leashed = this.leashed;
    let best: Living | null = null;
    if (me.lastAttacker !== NOBODY && now - me.lastAttackedAt < TUNE.retaliate) {
      const t = ships.find(me.lastAttacker);
      if (t && alive(t, me) && leashed(t) && !(t instanceof ShipContact && t.faction === me.faction)) best = t;
    }
    if (!best && leader && leader.brain.target && alive(leader.brain.target, me) && leashed(leader.brain.target)) best = leader.brain.target;
    if (!best) {
      const range = ctx.space ? DETECT.space : DETECT.planet;
      let bestD = Infinity;
      for (const c of ships.list) {
        if (c === me || !alive(c, me) || !shipHostile(me.faction, c.faction) || !leashed(c)) continue;
        const d2 = c.pos.distanceToSquared(me.pos);
        // Seen from the part of each hull that stands out past a fitted hull's sphere (nought for every typed hull, so
        // `range` itself): a Star Destroyer is seen as far off its bow as a fighter is off its own, and sees as far.
        const sees = range + me.reachToward(c.pos) + c.reachToward(me.pos);
        if (d2 < bestD && d2 < sees * sees) {
          bestD = d2;
          best = c;
        }
      }
    }
    const player = ships.playerShip;
    if (!best && group.byHand && player && alive(player, me) && leashed(player) && shipHostile(me.faction, player.faction)) best = player;
    const had = this.target;
    this.target = best;
    this.targetKey = best ? best.key : NOBODY;
    // A group engaging the player: its leader calls it out, once.
    if (best && best !== had && (best === player || best.key === PLAYER_KEY) && !this.ship.group.called) {
      this.ship.group.called = true;
      const speaker = this.ship.group.members[0]?.contact ?? me;
      ships.taunt(speaker, 'entercombat');
    }
  }

  /** A new blow from an attacker behind, within 400 m and pointing its guns this way: jink, by the skill's chance. */
  private hitFromBehind(now: number, ctx: BrainContext): boolean {
    const me = this.ship.contact;
    if (me.lastAttackedAt <= this.seenHit) return false;
    this.seenHit = me.lastAttackedAt;
    if (now - me.lastAttackedAt > 1) return false;
    const a = ctx.ships.find(me.lastAttacker);
    if (!(a instanceof ShipContact) || !alive(a, me)) return false;
    tmp.copy(a.pos).sub(pos);
    const d = tmp.length();
    if (d > TUNE.evadeBehind || tmp.dot(nose) > 0) return false;
    // Its nose on this ship, within twice a skilled gun cone.
    tmp2.set(0, 0, 1).applyQuaternion(a.vehicle.group.quaternion);
    if (tmp.negate().dot(tmp2) < d * Math.cos(THREE.MathUtils.degToRad(this.skill.gunConeDeg * 2))) return false;
    return this.rng() < this.skill.evadeChance;
  }

  /** Somebody it fights has been on its tail for longer than a pilot of its tier bears (`turnsWhenChased`; by the stick nobody minds until they are hit). */
  private followed(t: Living, d: number, dt: number): boolean {
    if (!(t instanceof ShipContact)) return false;
    // Behind, near, and its nose on this ship (`toT`: from here to it).
    const on = d < TUNE.tailWithin && toT.dot(nose) < 0.1 * d && -toT.dot(tmp2.set(0, 0, 1).applyQuaternion(t.vehicle.group.quaternion)) > d * TUNE.tailNose;
    this.tail = on ? this.tail + dt : Math.max(0, this.tail - dt * 1.5);
    return this.tail > TUNE.tailPatience + this.skill.reaction;
  }

  /** It has gone round and round with its target, `d` metres off, for longer than it bears. */
  private goneRound(d: number, dt: number): boolean {
    const h = this.hands.hand;
    const s = h.flight.spin;
    const on = h.on && d < TUNE.roundWithin && s.x * s.x + s.y * s.y > TUNE.roundRate * TUNE.roundRate;
    this.round = on ? this.round + dt : Math.max(0, this.round - dt * TUNE.roundFades);
    if (!(NPC_FIGHT.letGo > 0) || this.round < NPC_FIGHT.letGo * this.bears) return false;
    this.round = 0;
    this.bears = 0.8 + 0.6 * this.rng();
    return true;
  }

  /** The leader's route: the next point once within reach. */
  private patrol(at: THREE.Vector3, group: NpcShip['group']): void {
    if (!group.route.length) return;
    const wp = group.route[group.waypoint % group.route.length];
    if (at.distanceToSquared(wp) < TUNE.waypointReach * TUNE.waypointReach) group.waypoint = (group.waypoint + 1) % group.route.length;
  }

  /** This wingman's slot in the world now (into `slotPt`), and the leader's nose (into `leaderNose`). */
  private slotPoint(leader: NpcShip, space: boolean, ctx: BrainContext): void {
    const lv = leader.vehicle;
    leaderNose.set(0, 0, 1).applyQuaternion(lv.group.quaternion);
    const rows = ctx.ships.data?.formation(this.ship.group.formation, !space) ?? [];
    // The table's row, or past its rows behind and to either side; spread as the manager laid it (1 for every group but
    // one of big hulls stood by hand, `hullSpread`): the one rule the manager stands a group by (`slotOf`).
    slotV.fromArray(slotOf(rows, this.ship.slot, this.ship.group.spread, slotArr));
    formationPoint(lv.pos, lv.group.quaternion, slotV, slotPt);
  }

  /** The obstacle ray, every quarter second, along the way it goes: something ahead within 2.5 s of flight turns the pilot away for 1.5 s. */
  private lookAhead(now: number, v: NpcShip['vehicle'], ctx: BrainContext): void {
    if (now < this.nextRay || !ctx.physics) return;
    this.nextRay = now + AVOID_TUNE.rayEvery;
    const reach = Math.max(AVOID_TUNE.rayMin, Math.abs(v.speed) * AVOID_TUNE.rayAhead);
    this.rayOrigin.x = pos.x;
    this.rayOrigin.y = pos.y;
    this.rayOrigin.z = pos.z;
    // (Standing, it goes nowhere: along its nose.)
    const way = vel.lengthSq() > 1 ? tmp.copy(vel).normalize() : nose;
    this.rayDir.x = way.x;
    this.rayDir.y = way.y;
    this.rayDir.z = way.z;
    this.rayWorld = ctx.physics;
    const hit = ctx.physics.world.castRayAndGetNormal(this.ray, reach, true, undefined, undefined, undefined, v.body, this.solidOnly);
    if (!hit) return;
    this.avoid.set(hit.normal.x, hit.normal.y, hit.normal.z);
    if (this.avoid.lengthSq() < 1e-6) this.avoid.copy(WORLD_UP);
    this.avoid.normalize();
    this.avoidUntil = now + AVOID_TUNE.avoidSeconds;
  }

  /**
   * Other ships: one within the separation distance is turned away from, and one on a collision course (its closest
   * approach within `collideSeconds`, nearer than the hulls and a margin) is dodged, away from where that approach is
   * (`pushApart`, a pair at a time; a dead-centre one straight up the ship's own up). Says whether it pulled at all.
   */
  private keepApart(v: NpcShip['vehicle'], ctx: BrainContext): boolean {
    const me = this.ship.contact;
    let pulled = false;
    shipUp.set(0, 1, 0).applyQuaternion(v.group.quaternion);
    for (const c of ctx.ships.list) {
      if (c === me || c.vehicle.disposed) continue;
      const other = c.vehicle;
      if (pushApart(pos, vel, v.radius, other.pos, other.going(tmp2), other.radius, want, AVOID_TUNE, shipUp)) pulled = true;
    }
    return pulled;
  }

  /** Within range and inside the gun cone of the aim: the next gun fires, scattered by the skill. */
  private fire(target: Living, dist: number, v: NpcShip['vehicle'], ctx: BrainContext): void {
    const combat = this.ship.contact.combat;
    // (A ghost is out of the fight both ways: nobody can hit it.)
    if (!combat || !v.guns.length || v.ghosted) return;
    const w = combat.weaponOfGun(combat.nextGun % v.guns.length);
    // In reach from the part of each hull standing out past a fitted hull's sphere toward the other (nought for every
    // typed hull, so the gun's own range from the middles): a hull longer than its guns reach otherwise never fired, nor
    // was fired on, since the break-off keeps the two spheres apart.
    if (dist > w.range + this.ship.contact.reachToward(target.pos) + (target instanceof ShipContact ? target.reachToward(pos) : 0)) return;
    tmp.copy(aim).sub(pos);
    const d = tmp.length();
    if (d < 1e-3 || tmp.dot(nose) < d * Math.cos(THREE.MathUtils.degToRad(this.skill.gunConeDeg))) return;
    // (A big ship's guns go as fast as they ever did.)
    combat.rest = v.spec.big ? 0 : pauseOf(this.ship.type.tier);
    const gi = combat.takeShot();
    if (gi < 0) return;
    const g = v.guns[gi];
    v.group.updateMatrixWorld(true);
    v.muzzle(g, shotFrom, shotDir);
    shotDir.copy(aim).sub(shotFrom).normalize();
    // The skill's scatter: a random turn off the aim within its cone.
    const spread = Math.tan(THREE.MathUtils.degToRad(this.skill.scatterDeg));
    tmp.set(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).cross(shotDir);
    if (tmp.lengthSq() > 1e-8) shotDir.addScaledVector(tmp.normalize(), spread * this.rng()).normalize();
    shotFrom.addScaledVector(shotDir, 1.2);
    v.going(inherit);
    const onFoot = !(target instanceof ShipContact);
    const projectile = ctx.projectileFor(w.projectile);
    ctx.bolts.fire(shotFrom, shotDir, {
      owner: 'enemy',
      damage: w.damage * (onFoot ? TUNE.onFootShare : 1),
      metresPerSecond: w.speed,
      inherit,
      life: w.range / w.speed + 0.05,
      color: v.boltColor,
      exclude: v.body,
      projectile,
      source: this.ship.contact,
      // Its own gun's sounds, not the bolt's: three of the projectile table's bolt effects are shared
      // by several hulls, each with a shot of its own, and without this row a red bolt would be heard
      // as whichever hull fires that effect first.
      sound: combatSounds.shipGun(w.projectile),
    });
    ctx.effects()?.flash(shotFrom, boltColour(projectile?.effect, v.boltColor), 5, 6, 0.06);
    this.shots++;
  }
}
