import * as THREE from 'three';
import { KICK_DAMAGE } from './saber';
import { THROW } from './saberThrow';
import { DEFAULT_LOADOUT, SLOT_ACTIONS, SLOT_COUNT, adoptPowerPack, powerById, powerVoice, type PowerDef } from './forcePowers';
import { sabers } from '../audio/saberSounds.ts';
import type { Hittable, Kit, KitContext, KitSlot, Living, Resource } from './kit';
import { nearestInCone, type ConeQuery } from './targets';
import { BLADE_RADIUS, BladePath, playerStrike, strikeSweep } from './sweep.ts';
import { strikeAs } from './strikeTag.ts';
import { BrushClock, SABER_HIT, bodyTeleported, brushDamage, noteBrush, saberSwingStart, type HitLedger } from './saberHit.ts';
import { roomFrame } from '../vehicles/surfaceRoom.ts';
import { loosePropAhead, shoveLooseProps } from '../world/looseProps.ts';
import { FRONT_KIND } from '../world/volumetrics/airMath.ts';
import { ForceWaves } from './forceWave.ts';
import { WaveKnock } from './forceWaveKnock.ts';
import { FORCE_WAVE } from './forceWaveTune.ts';
import type { BoltFrame } from './bolts';
import { Unarmed } from './unarmed';

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
/** The spark a blade leaves where it bites, which is the colour every sweep has always thrown. */
const SABER_SPARK = 0x9fd4ff;
/** The narrowings the powers ask `targetAhead` for, as kept predicates rather than a closure a frame. */
const CAN_SLOW = (t: Living): boolean => !!t.slow;
const CAN_HOLD = (t: Living): boolean => !!t.holdAt;
/** Rage lasts this long, then rests this long. */
const RAGE_TIME = 10;
const RAGE_REST = 20;
/**
 * The three powers that are held and the three that are toggled, looked up once rather than on
 * every frame they are held: what each one sounds like is on the power itself (`forcePowers.ts`).
 */
const HELD_POWERS = { lightning: powerById('lightning'), drain: powerById('drain'), grip: powerById('grip') };
const KEPT_POWERS = { speed: powerById('speed'), protect: powerById('protect'), rage: powerById('rage') };

/**
 * The Jedi's saber and Force powers. **A power draws nothing of its own**: it costs, hurts, heals, throws and sounds, its
 * cell on the action bar lights while it lasts (`slotActive`), and a push, a pull and a repulse stir the moving air, which
 * is the world answering them.
 */
export class JediKit implements Kit {
  readonly id = 'jedi' as const;
  readonly name = 'Jedi';
  /**
   * The power in each number slot, by id (null for an empty slot); the HUD's slots follow it. One
   * array for the life of the kit, emptied and filled again by `setLoadout`.
   */
  readonly loadout: (string | null)[] = [];
  /**
   * The slots as the display shows them: one per number key with a power in it. One array, built
   * only when the loadout changes, because the display walks it every frame and a getter that
   * returned a fresh array of fresh objects was building five arrays and sixteen objects a frame.
   */
  readonly slots: KitSlot[] = [];
  /** The power behind each of those slots, in the same order, so neither test below has to search for it by name. */
  private readonly slotPowers: PowerDef[] = [];
  readonly resource: Resource = { label: 'Force', value: 100, max: 100 };
  speedActive = false;
  lightningActive = false;
  protectActive = false;
  drainActive = false;
  /** Seconds of rage left, and of its rest after. */
  private rageLeft = 0;
  private rageRest = 0;
  /** Whatever the Force is holding, while the grip lasts: a creature, a fighter, anything alive. */
  private gripped: Living | null = null;
  /**
   * One kept cone query and one kept test for `targetAhead`, which runs every frame lightning,
   * drain or a grip is held: a fresh object literal and a fresh closure a frame is exactly what
   * the rule against allocating inside a frame is about. The two fields are the test's inputs.
   */
  private aheadNeed: ((t: Living) => boolean) | null = null;
  private aheadMe: Living | null = null;
  private readonly aheadTest = (t: Living): boolean => t !== this.aheadMe && (!this.aheadNeed || this.aheadNeed(t));
  private readonly aheadQuery: ConeQuery<Living> = { from: tmp, forward: tmp, range: 0, cone: 0, need: this.aheadTest };
  private healCd = 0;
  private repulseCd = 0;
  private slowCd = 0;
  private pullCd = 0;
  /**
   * The Force's waves: while `FORCE_WAVE.travels` a push, a pull or a repulse begins a wave here and each body is knocked when
   * its front arrives (`WaveKnock.step`, `forceWaveKnock.ts`), by the power's own arithmetic; with it off each is knocked at
   * once (`shove`, `repulse`). The world the waves were begun in, so a travel lets them go. Gameplay: it reads no graphics
   * setting.
   */
  readonly waves = new ForceWaves();
  private readonly knock = new WaveKnock(this.waves);
  private wavePlanet: unknown = null;
  /** Last style change, for the HUD. */
  styleNote = '';
  private readonly hitThisSwing = new Set<Hittable>();
  /**
   * Where each lit blade was last frame: one per blade the player can have out (the staff's second
   * and the dual style's left-hand saber), kept here rather than at module scope, since the blades
   * belong to whoever holds them.
   */
  private readonly bladePaths: BladePath[] = [new BladePath(), new BladePath()];
  /** Whom a merely lit blade has already brushed, and when, so it takes its tenth four times a second and no more. */
  private readonly brush = new BrushClock();
  /** The hull's frame while aboard, and the way back into it: kept, because they are asked every lit frame. */
  private aboardFrame: BoltFrame | null = null;
  private readonly intoFrame = new THREE.Matrix4();
  /**
   * Where the body itself stood when a blade was last swept, and when. A body that moved further
   * than `SABER_HIT.carry` could carry it was *put* there -- a lift's pick, a teleport, an arrival
   * -- and every path it holds starts fresh, which is the one case the path's own rules cannot see:
   * a lift puts the player just through a doorway, which is well inside the blade's own `jump`, and
   * a path swept across it would cast the capsule through the wall beside the door.
   */
  private readonly bodyWas = new THREE.Vector3();
  private bodyAt = -Infinity;
  private lastAttackId = -1;
  /** The body's count of bolts turned away, as it stood last frame: a rise in it is a block heard. */
  private lastBlocks = -1;
  /** What the thrown saber has hit on its current leg out or back. */
  private readonly hitThisLeg = new Set<Hittable>();
  private lastLegId = -1;
  private orbitTimer = 0;
  /** Bare hands on: the saber away, the buttons punching and kicking. */
  fistsActive = false;
  private readonly unarmed = new Unarmed();

  constructor() {
    // The slots are filled the one way they are ever filled, so the array the display walks exists
    // and agrees with the loadout from the first frame.
    this.setLoadout(DEFAULT_LOADOUT);
  }

  /** Put powers in the slots (ids; unknown ones are dropped), keeping toggles that are no longer there off. */
  setLoadout(ids: (string | null)[]): void {
    this.loadout.length = 0;
    this.slots.length = 0;
    this.slotPowers.length = 0;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const p = ids[i] ? powerById(ids[i]!) : undefined;
      this.loadout.push(p ? ids[i]! : null);
      if (!p) continue;
      this.slots.push({ key: String(i + 1), name: p.name, cost: p.cost });
      this.slotPowers.push(p);
    }
    if (!this.loadout.includes('speed')) this.speedActive = false;
    if (!this.loadout.includes('protect')) this.protectActive = false;
    if (!this.loadout.includes('rage')) this.rageLeft = 0;
    if (!this.loadout.includes('fists')) this.fistsActive = false;
  }

  /** The slot index (0-based among the HUD's slots) for the i-th number key, or -1. */
  private hudIndexOf(id: string): number {
    let n = 0;
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (!this.loadout[i]) continue;
      if (this.loadout[i] === id) return n;
      n++;
    }
    return -1;
  }

  slotActive(i: number): boolean {
    switch (this.slotPowers[i]?.id) {
      case 'speed':
        return this.speedActive;
      case 'lightning':
        return this.lightningActive;
      case 'drain':
        return this.drainActive;
      case 'protect':
        return this.protectActive;
      case 'rage':
        return this.rageLeft > 0;
      case 'grip':
        return this.gripped !== null;
      case 'fists':
        return this.fistsActive;
      default:
        return false;
    }
  }

  slotCooldown(i: number): number {
    switch (this.slotPowers[i]?.id) {
      case 'heal':
        return this.healCd / 6;
      case 'repulse':
        return this.repulseCd / 4;
      case 'slow':
        return this.slowCd / 5;
      case 'pull':
        return this.pullCd / 1.5;
      case 'rage':
        return this.rageLeft > 0 ? 0 : this.rageRest / RAGE_REST;
      default:
        return 0;
    }
  }

  update(ctx: KitContext): void {
    const { dt, input, player, world, cam } = ctx;
    const planet = world.planet;
    const res = this.resource;
    const onFoot = !player.driving;
    // Where the player's own sounds are heard, and which blades in the world are the player's: the
    // move machine and the parries know when something happens but not where the body is, and the
    // blades in other hands hum as somebody else's. The figure's world place, not `pos`, because
    // aboard a ship `pos` is in the hull's frame and a power used there would sound out in the zone.
    sabers.follow(player.worldPos, player.saberBlades);
    // A bolt turned away rings off the blade. The count is what the body raises for every bolt it
    // really blocked, which is the only thing that knows it happened: the parry animation plays
    // only when the legs have nothing better to do, so a block heard from there would be silent
    // whenever the player was moving or already swinging, and the maths that turns the bolt round
    // is a pure function several things may one day ask without a bolt being blocked at all.
    if (this.lastBlocks < 0) this.lastBlocks = player.blocks;
    else if (player.blocks !== this.lastBlocks) {
      this.lastBlocks = player.blocks;
      sabers.contact('block');
    }

    // Lightsaber: the player runs the swing itself (Jedi Academy's move system); each new swing
    // may hit every creature once.
    player.force = res;
    if (input.pressedAction('saberStyle') && onFoot) this.styleNote = player.allowedStyles.length > 1 ? `saber style: ${player.saber.cycleStyle(player.allowedStyles)}` : `${player.equipped.right?.id ?? 'this weapon'} fights only as ${player.saber.style}`;
    if (player.saber.attackId !== this.lastAttackId) {
      this.lastAttackId = player.saber.attackId;
      this.hitThisSwing.clear();
    }
    if (player.swing === 0) this.hitThisSwing.clear();
    // Bare hands: the saber is away and the buttons brawl.
    player.fists = this.fistsActive && onFoot;
    if (player.fists) {
      this.unarmed.update(ctx);
      player.fistsBusy = this.unarmed.busy;
    } else {
      this.unarmed.reset();
      player.fistsBusy = false;
    }
    // Every lit blade sweeps: the staff's second and the dual style's left-hand saber too. The cast
    // is stepped along the path the blade covered since last frame (`SABER_HIT`), so a swing at a
    // run no longer steps over a thin body between two frames, and a blade that is merely lit still
    // writes its path down, so the first frame of the next swing has somewhere to step from. A lit
    // blade nobody is swinging brushes what it stands in for a tenth of the style's damage, at most
    // four times a second per body, which is `brushShare` and is off at 0; what counts as lit there
    // is the renderers' own answer and not this file's. Aboard, the path, the capsule and the query
    // are all in the hull's frame and in the room's own physics, as a bolt fired aboard is, or the
    // ship's own motion would be part of every swing.
    const bladeFrame = this.frameOf(ctx);
    // The sound the weapons pack names for each power (`powerVoice`). The rack may arrive after the
    // kit is made, so it is asked for here; one manifest is read once.
    if (ctx.weapons) adoptPowerPack(ctx.weapons.manifest);
    const swinging = onFoot && player.saberOn && player.bladeActive;
    const inHand = onFoot && player.saberOn && !player.fists && !player.thrown.inFlight && !player.orbiting;
    if (swinging || inHand) {
      const now = world.simTime;
      saberSwingStart(player.saber.attackId);
      // The body was put where it stands rather than having walked there: nothing it holds swept
      // anything on the way, so every path starts again from here.
      // `pos` and not `worldPos`, because that is the frame the path itself is kept in: aboard a
      // hull at 900 m/s the world place moves kilometres a frame and would call every swing a
      // teleport, while in the hull's frame the body is standing still, which it is.
      if (bodyTeleported(this.bodyWas.distanceTo(player.pos), now - this.bodyAt)) for (const path of this.bladePaths) path.reset();
      this.bodyWas.copy(player.pos);
      this.bodyAt = now;
      for (let i = 0; i < player.bladeCount; i++) {
        player.bladeSegmentAt(i, a, b);
        if (bladeFrame) {
          a.applyMatrix4(this.intoFrame);
          b.applyMatrix4(this.intoFrame);
        }
        const path = this.bladePaths[i];
        if (swinging) this.sweep(ctx, a, b, BLADE_RADIUS, player.saberDamage, this.hitThisSwing, 5, path, now, bladeFrame);
        else path.mark(a, b, now);
      }
      // The brush, from the renderers and from nowhere else: `SaberBlade.glowing` is the one thing
      // that knows a blade is really drawn and out, so a sword or a polearm from the rack (which
      // `bladeSegmentAt` answers for, on purpose, so its swing lands) brushes nobody, and a blade
      // part-way through its ignition brushes with only the part that is out. One cast where the
      // blade is drawn, never a stepped path: this is what standing *in* a blade costs.
      if (!swinging && inHand && SABER_HIT.brushShare > 0) {
        this.brush.begin(now);
        let brushed = 0;
        for (const blade of player.saberBlades) {
          if (!blade.glowing) continue;
          a.copy(blade.drawnBase);
          b.copy(blade.drawnTip);
          if (bladeFrame) {
            a.applyMatrix4(this.intoFrame);
            b.applyMatrix4(this.intoFrame);
          }
          brushed += this.sweep(ctx, a, b, SABER_HIT.brushRadius, brushDamage(player.saberDamage), this.brush, SABER_HIT.brushPush, null, now, bladeFrame);
        }
        noteBrush(brushed, now, this.brush.declined);
      }
    } else {
      for (const path of this.bladePaths) path.reset();
      this.bodyAt = -Infinity;
    }
    // A kick: the foot out in its direction, from the body's middle.
    const kick = onFoot ? player.saber.kicking : null;
    if (kick) {
      const yaw = player.heading + (kick === 'L' ? Math.PI / 2 : kick === 'R' ? -Math.PI / 2 : kick === 'B' ? Math.PI : 0);
      a.copy(player.pos).y += 0.8;
      b.set(a.x + Math.sin(yaw) * 1.3, a.y + 0.1, a.z + Math.cos(yaw) * 1.3);
      // The shove times what progress makes of it, exactly 1 until Melee moves it.
      this.sweep(ctx, a, b, 0.3, KICK_DAMAGE.min + Math.floor(Math.random() * (KICK_DAMAGE.max - KICK_DAMAGE.min + 1)), this.hitThisSwing, KICK_DAMAGE.push * player.stats.meleePush);
    }
    // The dual kata's circling sabers cut everything they pass, again each half turn.
    if (player.orbiting) {
      this.orbitTimer += dt;
      if (this.orbitTimer > 0.33) {
        this.orbitTimer = 0;
        this.hitThisSwing.clear();
      }
      for (let i = 0; i < 2; i++) {
        player.orbitSegment(i, a, b);
        this.sweep(ctx, a, b, 0.25, player.saberDamage, this.hitThisSwing, 4);
      }
    }
    // The thrown saber cuts what it flies through, once on the way out and once on the way back (not aboard, where it flies in the hull's frame).
    if (player.thrown.inFlight && !player.aboard) {
      if (player.thrown.legId !== this.lastLegId) {
        this.lastLegId = player.thrown.legId;
        this.hitThisLeg.clear();
      }
      player.thrown.direction(tmp);
      // The blade lies across the flight, spinning: a disc of its length.
      a.copy(player.thrown.pos).addScaledVector(tmp, -0.55);
      b.copy(player.thrown.pos).addScaledVector(tmp, 0.55);
      this.sweep(ctx, a, b, 0.55, player.thrown.returning ? THROW.returnHitDamage : THROW.hitDamage, this.hitThisLeg, 3);
    }

    // The Force's waves on (the knock that travels, `FORCE_WAVE`): each body a wave's front reaches this step is knocked
    // as the power knocks it (`WaveKnock.step`, the loop the node test drives); a world left lets every wave go.
    if (this.wavePlanet !== planet) {
      this.waves.clear();
      this.wavePlanet = planet;
    }
    if (this.waves.waves.length > 0) this.knock.step(ctx);

    // The powers in the slots.
    this.healCd = Math.max(0, this.healCd - dt);
    this.repulseCd = Math.max(0, this.repulseCd - dt);
    this.slowCd = Math.max(0, this.slowCd - dt);
    this.pullCd = Math.max(0, this.pullCd - dt);
    this.rageRest = Math.max(0, this.rageRest - dt);
    let lightning = false;
    let drain = false;
    let grip = false;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const id = this.loadout[i];
      if (!id) continue;
      const action = SLOT_ACTIONS[i];
      // (At a ship's controls no power answers, not even those that do in a saddle.)
      const pressed = !player.atControls && input.pressedAction(action);
      const held = !player.atControls && input.held(action);
      switch (id) {
        case 'jump':
          if (onFoot && pressed && player.grounded && !player.swimming && res.value >= 20) {
            res.value -= 20;
            player.launch(Math.sqrt(2 * planet.gravity * 11), 9, cam);
            sabers.power(powerVoice(powerById(id)), 'once');
          }
          break;
        case 'speed':
          if (pressed) {
            if (this.speedActive) this.speedActive = false;
            else if (res.value >= 10) this.speedActive = true;
          }
          break;
        case 'push':
          if (onFoot && pressed && res.value >= 25) {
            res.value -= 25;
            if (FORCE_WAVE.travels) this.shoveWave(ctx, 1);
            else this.shove(ctx, 1);
            sabers.power(powerVoice(powerById(id)), 'once');
          }
          break;
        case 'pull':
          if (onFoot && pressed && res.value >= 20 && this.pullCd <= 0) {
            res.value -= 20;
            this.pullCd = 1.5;
            if (FORCE_WAVE.travels) this.shoveWave(ctx, -1);
            else this.shove(ctx, -1);
            sabers.power(powerVoice(powerById(id)), 'once');
          }
          break;
        case 'lightning':
          lightning = onFoot && held && res.value > 0;
          break;
        case 'drain':
          drain = onFoot && held && res.value > 0 && !lightning;
          break;
        case 'grip':
          grip = onFoot && held && res.value > 0;
          break;
        case 'repulse':
          if (onFoot && pressed && res.value >= 40 && this.repulseCd <= 0) {
            res.value -= 40;
            this.repulseCd = 4;
            if (FORCE_WAVE.travels) this.repulseWave(ctx);
            else this.repulse(ctx);
            sabers.power(powerVoice(powerById(id)), 'once');
          }
          break;
        case 'slow':
          if (onFoot && pressed && res.value >= 25 && this.slowCd <= 0) {
            const target = this.targetAhead(ctx, 24, 0.5, CAN_SLOW);
            if (target) {
              res.value -= 25;
              this.slowCd = 5;
              target.slow?.(5);
              // Heard at the body it slowed, not at the player.
              tmp.copy(target.pos).y += target.halfHeight;
              sabers.power(powerVoice(powerById(id)), 'once', tmp);
            }
          }
          break;
        case 'heal':
          if (pressed && res.value >= 30 && this.healCd <= 0 && player.hp < player.maxHp) {
            res.value -= 30;
            this.healCd = 6;
            player.heal(35);
            sabers.power(powerVoice(powerById(id)), 'once');
          }
          break;
        case 'protect':
          if (pressed) {
            if (this.protectActive) this.protectActive = false;
            else if (res.value >= 15) this.protectActive = true;
          }
          break;
        case 'rage':
          if (pressed && this.rageLeft <= 0 && this.rageRest <= 0 && player.hp > 25) this.rageLeft = RAGE_TIME;
          break;
        case 'fists':
          if (pressed) this.fistsActive = !this.fistsActive;
          break;
      }
    }

    // And none that is kept up goes on there, where no key could end it.
    if (player.atControls) this.speedActive = this.protectActive = false;
    // Speed: a toggle that drains while it lasts.
    if (this.speedActive) {
      res.value -= 6 * dt;
      if (res.value <= 0) this.speedActive = false;
    }
    // Protect: what hurts counts for a third, while it drains.
    if (this.protectActive) {
      res.value -= 5 * dt;
      if (res.value <= 0) this.protectActive = false;
    }
    player.damageTaken = this.protectActive ? 0.34 : 1;
    // Rage: faster and harder for its time, paid for in health; then the rest.
    if (this.rageLeft > 0) {
      this.rageLeft -= dt;
      player.hp = Math.max(8, player.hp - 3 * dt);
      if (this.rageLeft <= 0) this.rageRest = RAGE_REST;
    }
    const raging = this.rageLeft > 0;
    player.damageBoost = raging ? 1.5 : 1;
    player.speedMultiplier = (this.speedActive ? 2.1 : 1) * (raging ? 1.3 : 1);

    // Lightning and Drain: the nearest creature ahead, hurt while the key is down; the drain gives
    // what it takes back to the player.
    this.lightningActive = lightning;
    this.drainActive = drain;
    if (lightning || drain) {
      res.value -= (drain ? 10 : 18) * dt;
      const target = this.targetAhead(ctx, 26, 0.45);
      if (target) {
        const hurt = (drain ? 20 : 30) * dt;
        // The source is what makes it fight back: without it a defensive or skittish body would
        // simply stand there while it was burned.
        strikeAs('force', target, hurt, player.pos, 0, world.playerTarget);
        if (drain) player.heal(hurt * 0.6);
        if (!drain && target.grounded && Math.random() < dt * 1.2) {
          tmp2.copy(target.pos).sub(player.pos).setY(0).normalize();
          target.knock?.(tmp2, 4);
        }
      }
    }

    // Grip: whatever is under the crosshair lifted and held ahead, choking; let go and it is thrown.
    if (grip) {
      // A body first, and a loose prop when there is none: a prop is deliberately not in
      // `targets()`, which `targetAhead` reads, so it is asked for by name. Same reach, same cone.
      // The camera's forward is read before the choice rather than after it, since the cone is what
      // picks the prop; and a prop is looked for only out in the world, never from inside a hull's
      // rooms, where `pos` is the hull's frame and the props are still standing on the planet.
      cam.forward(tmp);
      if (!this.gripped || this.gripped.dead) this.gripped = this.targetAhead(ctx, 14, 0.7, CAN_HOLD) ?? (player.aboard ? null : loosePropAhead(player.worldPos, tmp, 14, 0.7));
      const g = this.gripped;
      if (g) {
        res.value -= 12 * dt;
        tmp2.copy(player.pos).addScaledVector(tmp, 3.2 + g.halfHeight);
        tmp2.y = player.pos.y + 1.6 + g.halfHeight;
        g.holdAt?.(tmp2, dt);
        strikeAs('force', g, 6 * dt, player.pos, 0, world.playerTarget);
      }
    } else if (this.gripped) {
      cam.forward(tmp);
      this.gripped.release?.(tmp, 18);
      this.gripped = null;
    }

    // What the powers that last sound like while they last. Each is asked every frame and speaks
    // only when it changes: one sound as it comes on, a loop that follows the player, one as it
    // goes -- whether it was switched off, ran the Force out or simply ended. The grip speaks only
    // once it has hold of something, which is the moment the choking starts.
    sabers.holdPower(powerVoice(KEPT_POWERS.speed), this.speedActive);
    sabers.holdPower(powerVoice(KEPT_POWERS.protect), this.protectActive);
    sabers.holdPower(powerVoice(KEPT_POWERS.rage), raging);
    sabers.holdPower(powerVoice(HELD_POWERS.lightning), lightning);
    sabers.holdPower(powerVoice(HELD_POWERS.drain), drain);
    sabers.holdPower(powerVoice(HELD_POWERS.grip), grip && !!this.gripped);
    res.value = Math.min(res.max, Math.max(0, res.value + 9 * dt));
  }

  /**
   * The nearest living thing within `range` metres and the cone about the view (`cone` is the
   * cosine at its edge), over everything alive but the player. `need` narrows it to what the
   * power can actually do something with (a grip wants a body that can be held).
   */
  private targetAhead(ctx: KitContext, range: number, cone: number, need?: (t: Living) => boolean): Living | null {
    const { player, world, cam } = ctx;
    cam.forward(tmp);
    const q = this.aheadQuery;
    q.from = player.pos;
    q.forward = tmp;
    q.range = range;
    q.cone = cone;
    this.aheadNeed = need ?? null;
    this.aheadMe = world.playerTarget;
    return nearestInCone(world.targets(), q);
  }

  /** Push (`sign` 1) or Pull (-1): everything ahead thrown away from, or dragged toward, the player; vehicles too. */
  private shove(ctx: KitContext, sign: number): void {
    const { player, world, cam } = ctx;
    cam.forward(tmp);
    for (const c of world.targets()) {
      if (c === world.playerTarget || c.dead) continue;
      tmp2.copy(c.pos).sub(player.pos);
      const d = tmp2.length();
      if (d > 16) continue;
      tmp2.normalize();
      if (d > 3 && tmp2.dot(tmp) < 0.35) continue;
      strikeAs('force', c, sign > 0 ? 10 : 4, player.pos, 0, world.playerTarget);
      // Pulled, it comes to the player's feet: the shove scales with how far it is.
      tmp2.multiplyScalar(sign);
      c.knock?.(tmp2, sign > 0 ? 22 * (1 - d / 18) + 6 : 4 + d * 1.1);
    }
    for (const sp of world.vehicles) {
      tmp2.copy(sp.pos).sub(player.pos);
      const d = tmp2.length();
      if (d > 12 || sp === player.mounted || sp === player.aboard?.vehicle) continue;
      tmp2.normalize().multiplyScalar(sign);
      const m = sp.body.mass();
      // Its walls first: one standing where it was left has let go of them (`Vehicle.takeHold`).
      sp.takeHold();
      sp.body.applyImpulse({ x: tmp2.x * m * 9 * (1 - d / 14), y: m * 4, z: tmp2.z * m * 9 * (1 - d / 14) }, true);
    }
    // The loose props (src/world/looseProps.ts). They are not in `targets()` -- nothing should ever
    // pick a fight with a crate -- so a power that wants one asks for it by name. `tmp` is the
    // camera's forward, which is the same cone the bodies above are chosen with. It is measured from
    // `worldPos` and not `pos`, because a prop only ever stands in the world's own frame.
    shoveLooseProps(player.worldPos, 16, sign, tmp, sign > 0 ? 18 : 10);
    // The moving air (the volumetrics; null while they are off): the same cone, out to the same 16 m. Never aboard, where
    // the shove happens in a hull's rooms and not out in the air.
    if (!player.aboard) world.air?.force(player.worldPos.x, player.worldPos.y, player.worldPos.z, tmp.x, tmp.z, 1, sign, 16);
  }

  /** Repulse: a blast in every direction from the player. */
  private repulse(ctx: KitContext): void {
    const { player, world } = ctx;
    for (const c of world.targets()) {
      if (c === world.playerTarget || c.dead) continue;
      tmp2.copy(c.pos).sub(player.pos);
      const d = tmp2.length();
      if (d > 10) continue;
      tmp2.setY(0).normalize();
      strikeAs('force', c, 25 * (1 - d / 12) + 5, player.pos, 0, world.playerTarget);
      c.knock?.(tmp2, 26 * (1 - d / 12) + 8);
    }
    for (const sp of world.vehicles) {
      tmp2.copy(sp.pos).sub(player.pos);
      const d = tmp2.length();
      if (d > 10 || sp === player.mounted || sp === player.aboard?.vehicle) continue;
      tmp2.normalize();
      const m = sp.body.mass();
      sp.takeHold();
      sp.body.applyImpulse({ x: tmp2.x * m * 10 * (1 - d / 12), y: m * 5, z: tmp2.z * m * 10 * (1 - d / 12) }, true);
    }
    // Every loose prop within reach, in every direction: no cone, as the bodies above take none.
    shoveLooseProps(player.worldPos, 10, 1, null, 20);
    // And the moving air, all round to the same 10 m.
    if (!player.aboard) world.air?.force(player.worldPos.x, player.worldPos.y, player.worldPos.z, 0, 0, 1, 1, 10);
  }

  /**
   * Push (`sign` 1) or Pull (-1) as a wave that travels (`FORCE_WAVE.travels`): the air's front at the press, as `shove`
   * makes it, and the wave begun here, measured from where the player stands now along the way the camera looks, out to
   * the same 16 m; the bodies, vehicles and props are knocked as its front reaches them (`WaveKnock.step`), each by
   * `shove`'s own arithmetic.
   */
  private shoveWave(ctx: KitContext, sign: number): void {
    const { player, world, cam } = ctx;
    cam.forward(tmp);
    const p = player.pos;
    const wp = player.worldPos;
    this.waves.begin(sign > 0 ? FRONT_KIND.push : FRONT_KIND.pull, p.x, p.y, p.z, wp.x, wp.y, wp.z, tmp.x, tmp.y, tmp.z, 16);
    if (!player.aboard) world.air?.force(player.worldPos.x, player.worldPos.y, player.worldPos.z, tmp.x, tmp.z, 1, sign, 16);
  }

  /** Repulse as a wave that travels: the air's front at the press, and the wave begun, out to 10 m all round. */
  private repulseWave(ctx: KitContext): void {
    const { player, world } = ctx;
    const p = player.pos;
    const wp = player.worldPos;
    this.waves.begin(FRONT_KIND.repulse, p.x, p.y, p.z, wp.x, wp.y, wp.z, 1, 0, 0, 10);
    if (!player.aboard) world.air?.force(player.worldPos.x, player.worldPos.y, player.worldPos.z, 0, 0, 1, 1, 10);
  }

  /**
   * Hurt every creature a capsule between two points touches, each once per `already` (the damage
   * is the style's, with the rage already in it). With a `path`, the capsule is stepped along
   * everything the blade covered since last frame rather than cast at its two ends alone, and with
   * a `frame` all of it -- the path, the capsule and the query -- is in the hull's frame while the
   * blow is heard out in the world. Returns how many bodies were caught.
   */
  private sweep(ctx: KitContext, from: THREE.Vector3, to: THREE.Vector3, radius: number, damage: number, already: HitLedger, push = 5, path: BladePath | null = null, now = 0, frame: BoltFrame | null = null): number {
    const who = playerStrike(ctx, frame, radius, damage, push, SABER_SPARK, now);
    const hit = path ? path.sweep(who, from, to, already) : strikeSweep(who, from, to, already);
    // The blade met a body. One sound however many it caught, at the middle of what it swept, and
    // never again for the same body in the same swing: `already` is what makes that true.
    if (hit > 0) {
      tmp2.copy(from).lerp(to, 0.5);
      // Aboard, the swing was measured in the hull's frame and the ear is out in the world.
      if (frame) tmp2.applyMatrix4(frame.matrix);
      sabers.contact('body', tmp2);
    }
    return hit;
  }

  /**
   * The frame a blade swings in: the hull's while aboard (the room's own physics with it, as a
   * bolt fired aboard has), else none. One kept struct and one kept inverse, since this is asked
   * on every frame a blade is lit.
   */
  private frameOf(ctx: KitContext): BoltFrame | null {
    const room = ctx.player.aboard;
    if (!room) return null;
    const matrix = roomFrame(room);
    if (this.aboardFrame) {
      this.aboardFrame.matrix = matrix;
      this.aboardFrame.physics = room.physics;
    } else this.aboardFrame = { matrix, physics: room.physics };
    this.intoFrame.copy(matrix).invert();
    return this.aboardFrame;
  }

  dispose(): void {
    // The kit is going for good (a change of class only stops stepping it, `App.setClass`): anything a
    // power was holding open goes with it, since nothing else will ever be told to end it.
    sabers.stopPowers();
    sabers.follow(null);
    // The brush's ring holds the bodies it last touched; nothing else will ever let go of them.
    this.brush.clear();
    // And the Force's waves still travelling, with the bodies they have knocked.
    this.waves.clear();
    for (const path of this.bladePaths) path.reset();
    this.bodyAt = -Infinity;
  }
}
