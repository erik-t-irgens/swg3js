import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PlanetDef } from '../data/planets';
import { RAPIER, type Physics } from '../core/physics';
import type { Terrain } from './terrain';
import { ACTOR_LAYER } from './portalRender';
import { Ragdoll } from '../combat/ragdoll';
import { nextLivingKey, type Aggression, type Living, type Side } from '../combat/kit';
import { applyDifficultyTo, rescaleBody, scaledByDifficulty } from './difficulty.ts';
import { skinnedPlugin } from '../core/skinnedLoad.ts';
import { fellOut } from './fellOut.ts';
import { SlopeTilt, T_DIST, T_DT, T_HEADING, T_NEAR, T_X, T_Y, T_Z } from './mobiles/slopeTilt.ts';
import { LOD_TUNE } from './mobiles/lod.ts';

export type CreatureDef = PlanetDef['creatures'];

const tmp = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
/** The slope tilt asks the terrain alone here: these creatures are stood by hand near the player, inside the physics' reach. */
const NO_WORLD = {};
const AGGRO_RANGE = 32;
/**
 * Seconds a creature remembers who hurt it, and how far the neighbours of the same herd are
 * told. A stop-gap: the mobiles' brain owns these numbers properly (BRAIN_TUNE.memory and
 * .assist) once every living thing runs on it.
 */
const MEMORY = 20;
const ASSIST = 12;
/** Converted SWG models already face +Z, the direction the creatures move in. */
const MODEL_YAW = 0;

/** A converted creature (tools/swg creatures command): a skinned model with the clips the game drives. */
export interface CreatureModel {
  gltf: GLTF;
  clips: Map<string, THREE.AnimationClip>;
  /** Movement speed each locomotion clip was animated at (m/s), to scale playback to the real speed. */
  speeds: Map<string, number>;
}

/** Load the converted creature for a species name, or null when the pack has none. */
export async function loadCreatureModel(name: string): Promise<CreatureModel | null> {
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const base = `${import.meta.env.BASE_URL}assets-private/creatures/`;
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    const manifest = (await res.json()) as { creatures: { id: string; file: string; clipSpeeds?: Record<string, number> }[] };
    const entry = manifest.creatures.find((c) => c.id === id);
    if (!entry) return null;
    // Float32 joints and the morph ladder at load (`skinnedLoad.ts`), before anything draws it.
    const gltf = await new GLTFLoader().register(skinnedPlugin).loadAsync(`${import.meta.env.BASE_URL}assets-private/${entry.file}`);
    gltf.scene.traverse((o) => {
      o.layers.enable(ACTOR_LAYER);
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.frustumCulled = false;
      }
    });
    return { gltf, clips: new Map(gltf.animations.map((a) => [a.name, a])), speeds: new Map(Object.entries(entry.clipSpeeds ?? {})) };
  } catch (err) {
    console.warn('creature model', id, err);
    return null;
  }
}

export class Creature implements Living {
  readonly group = new THREE.Group();
  readonly inner = new THREE.Group();
  /** Feet position, mirrored from the physics body every frame. */
  readonly pos = new THREE.Vector3();
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly halfHeight: number;
  /** Its place in the one list of living things, for as long as it lives: one life, one key. */
  readonly key = nextLivingKey();
  readonly label: string;
  readonly side: Side = 'wild';
  readonly aggression: Aggression;
  /** Told the manager who struck, so the herd may turn together. */
  alert: ((self: Creature, source: Living) => void) | null = null;
  hp: number;
  /** What it started with, so a readout can show its health as a share of it: its own at the difficulty in force. */
  maxHp: number;
  dead = false;
  deadTimer = 0;
  stunned = 0;
  grounded = true;
  heading = Math.random() * Math.PI * 2;
  private readonly target = new THREE.Vector3();
  private retarget = 0;
  private attackCd = 0;
  private phase = Math.random() * 10;
  private tumble = 0;
  private moving = false;
  private speed = 0;
  private readonly legs: THREE.Object3D[] = [];
  private model: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private clipSpeeds = new Map<string, number>();
  private current: THREE.AnimationAction | null = null;
  private oneShot: THREE.AnimationAction | null = null;
  /**
   * Its drawn body pitched to its ground beyond the near tier, as a mobile's is (movement wave 0, part 0f, `slopeTilt.ts`):
   * every one of these is the planet's four-legged creature, its length its collision box's. Off as shipped.
   */
  readonly tilt: SlopeTilt;

  constructor(readonly def: CreatureDef, mat: THREE.Material, private readonly physics: Physics, x: number, y: number, z: number) {
    const s = def.size;
    this.tilt = new SlopeTilt(1.6 * s, 0);
    this.maxHp = scaledByDifficulty(def.hp);
    this.hp = this.maxHp;
    this.halfHeight = 0.5 * s;
    this.label = def.name;
    // The planet's own values read as an aggression: it hunts, it bolts, or it stands its ground.
    this.aggression = def.aggressive ? 'aggressive' : def.speed > 3 ? 'skittish' : 'defensive';

    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 0.6 * s, 1.6 * s), mat);
    bodyMesh.position.y = 0.75 * s;
    bodyMesh.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.45 * s, 0.6 * s), mat);
    head.position.set(0, 0.95 * s, 0.95 * s);
    head.castShadow = true;
    this.inner.add(bodyMesh, head);
    const legGeo = new THREE.BoxGeometry(0.2 * s, 0.6 * s, 0.2 * s).translate(0, -0.3 * s, 0);
    for (const [lx, lz] of [[-0.3, 0.55], [0.3, 0.55], [-0.3, -0.55], [0.3, -0.55]]) {
      const leg = new THREE.Mesh(legGeo, mat);
      leg.position.set(lx * s, 0.6 * s, lz * s);
      leg.castShadow = true;
      this.inner.add(leg);
      this.legs.push(leg);
    }
    this.inner.position.y = -this.halfHeight;
    this.group.add(this.inner);

    const world = physics.world;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y + this.halfHeight + 0.05, z)
        .lockRotations()
        .setLinearDamping(0.6)
        .setAngularDamping(2.5),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.45 * s, this.halfHeight, 0.8 * s).setMass(60 * s * s).setFriction(0.8),
      this.body,
    );
    this.pos.set(x, y, z);
    this.target.copy(this.pos);
  }

  /** The difficulty knob moved: its whole set again from the planet's own number, keeping the share of it it had. */
  applyDifficulty(scale: number): void {
    rescaleBody(this, this.def.hp, scale);
  }

  /** Swap the procedural body for the planet's converted creature model. */
  setModel(model: CreatureModel): void {
    if (this.model) return;
    for (const o of [...this.inner.children]) this.inner.remove(o);
    this.legs.length = 0;
    const scene = cloneSkeleton(model.gltf.scene);
    scene.rotation.y = MODEL_YAW;
    this.inner.add(scene);
    this.model = scene;
    this.mixer = new THREE.AnimationMixer(scene);
    for (const [name, clip] of model.clips) this.actions.set(name, this.mixer.clipAction(clip));
    this.clipSpeeds = model.speeds;
    this.play('idle');
  }

  private action(...names: string[]): THREE.AnimationAction | null {
    for (const n of names) {
      const exact = this.actions.get(n);
      if (exact) return exact;
      for (const [k, a] of this.actions) if (k.includes(n)) return a;
    }
    return null;
  }

  /** Cross-fade to a looping clip; moving clips play at the rate that matches the ground speed. */
  private play(name: string, moveSpeed = 0): void {
    const order = name === 'run' ? ['run', 'walk'] : name === 'walk' ? ['walk', 'run'] : [name];
    let next: THREE.AnimationAction | null = null;
    let clipName = '';
    for (const n of order) {
      next = this.action(n);
      if (next) {
        clipName = n;
        break;
      }
    }
    if (!next) return;
    if (moveSpeed > 0) {
      const natural = this.clipSpeeds.get(clipName) ?? 0;
      next.timeScale = natural > 0.05 ? Math.min(2.5, Math.max(0.6, moveSpeed / natural)) : 1;
    } else next.timeScale = 1;
    if (next === this.current) return;
    next.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    if (this.current) next.crossFadeFrom(this.current, 0.25, false);
    this.current = next;
  }

  /** Play a clip once over the loop (attack, hit, death); `then` runs as it ends. */
  private playOnce(name: string, hold = false, then?: () => void): boolean {
    const a = this.action(name);
    if (!a || !this.mixer) return false;
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = hold;
    a.play();
    const back = this.current && !hold ? this.current : null;
    if (back || then) {
      const onDone = (e: { action: THREE.AnimationAction }) => {
        if (e.action !== a) return;
        this.mixer?.removeEventListener('finished', onDone);
        back?.reset().play();
        then?.();
      };
      this.mixer.addEventListener('finished', onDone);
    }
    this.oneShot = a;
    return true;
  }

  /** The body left to the physics once the death clip has played; gone ten seconds later. */
  ragdoll: Ragdoll | null = null;

  /** Hand the skinned body to the physics from the pose it is in now; the creature's own body goes quiet. */
  private startRagdoll(): void {
    if (this.ragdoll || !this.model || !this.dead) return;
    this.group.updateMatrixWorld(true);
    const v = this.body.linvel();
    this.ragdoll = new Ragdoll(this.physics, this.model, { velocity: new THREE.Vector3(v.x, v.y, v.z) });
    this.body.setEnabled(false);
    this.mixer?.stopAllAction();
    this.deadTimer = 10;
  }

  private endRagdoll(): void {
    if (!this.ragdoll) return;
    this.ragdoll.dispose();
    this.ragdoll = null;
    this.body.setEnabled(true);
  }


  /** Seconds left in a Force slow: it moves and animates at a crawl. */
  slowed = 0;
  /** Held in the air by the Force: it hangs where it is put, and its own moves stop. */
  held = false;

  /** Slow it for `seconds` (a Force stasis, a carbonite bolt). */
  slow(seconds: number): void {
    if (this.dead) return;
    this.slowed = Math.max(this.slowed, seconds);
  }

  /** Damage over time (a burn, acid): `dps` a second for `seconds`; a new one replaces a weaker one. */
  private dotDps = 0;
  private dotLeft = 0;
  afflict(dps: number, seconds: number): void {
    if (this.dead) return;
    if (dps * seconds >= this.dotDps * this.dotLeft) {
      this.dotDps = dps;
      this.dotLeft = seconds;
    }
  }

  /** Stagger it: no moves of its own for `seconds`. */
  stun(seconds: number): void {
    if (this.dead) return;
    this.stunned = Math.max(this.stunned, seconds);
  }

  /** Hold it at a point in the air this frame: pulled there, its own moves stopped. */
  holdAt(point: THREE.Vector3, dt: number): void {
    if (this.dead) return;
    this.held = true;
    this.stunned = Math.max(this.stunned, 0.3);
    this.grounded = false;
    // A spring toward the point, damped: it settles there and hangs.
    tmp.copy(point).sub(this.pos);
    const k = Math.min(12, 1 / Math.max(dt, 1e-3));
    this.body.setLinvel({ x: tmp.x * k * 0.5, y: tmp.y * k * 0.5 + 0.5, z: tmp.z * k * 0.5 }, true);
  }

  /** Let go of a held creature, thrown along `dir`. */
  release(dir: THREE.Vector3, power: number): void {
    this.held = false;
    this.knock(dir, power);
  }

  /** Apply a horizontal shove plus lift. Power is a target speed in m/s for a size-1 creature. */
  knock(dir: THREE.Vector3, power: number): void {
    if (this.dead) return;
    const k = power / Math.sqrt(this.def.size);
    this.body.setLinvel({ x: dir.x * k, y: Math.max(k * 0.55, 2), z: dir.z * k }, true);
    this.stunned = Math.max(this.stunned, 0.8);
    this.grounded = false;
  }

  /** How far its body reaches toward a point, across the ground: the box is longer than it is wide. */
  radiusToward(from: THREE.Vector3): number {
    const dx = from.x - this.pos.x;
    const dz = from.z - this.pos.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-5) return 0.45 * this.def.size;
    // The direction in the body's own frame: forward is (sin, cos) of the heading, right a quarter round.
    const along = Math.abs((dx * Math.sin(this.heading) + dz * Math.cos(this.heading)) / len);
    const across = Math.abs((dx * Math.cos(this.heading) - dz * Math.sin(this.heading)) / len);
    return this.def.size * (0.8 * along + 0.45 * across);
  }

  /** Who hurt it last and how long it remembers: it turns on whoever struck, whatever side they are on. */
  provoked: Living | null = null;
  private provokedFor = 0;

  /** Remember an attacker (the manager passes it on to the herd), unless nothing can provoke this one. */
  provoke(source: Living | null | undefined): void {
    // A passive one is never provoked (a hologram, a vendor), which is the same rule the manager's
    // `assist` keeps: both halves of it must agree or a passive body turns on what shot it.
    if (!source || this.dead || this.aggression === 'passive' || source.key === this.key) return;
    this.provoked = source;
    this.provokedFor = MEMORY;
  }

  damage(amount: number, from?: THREE.Vector3, knock = 0, source?: Living | null): void {
    if (this.dead) return;
    if (source) {
      this.provoke(source);
      this.alert?.(this, source);
    }
    this.hp -= amount;
    this.stunned = Math.max(this.stunned, 0.25);
    if (this.model && this.hp > 0) this.playOnce('rea_stand_get_hit_light', false);
    if (from && knock > 0) {
      tmp.copy(this.pos).sub(from).setY(0).normalize();
      this.knock(tmp, knock);
    }
    if (this.hp <= 0) this.die(from);
  }

  private die(from?: THREE.Vector3): void {
    this.dead = true;
    this.deadTimer = 9;
    if (this.model) {
      // A real body plays its incapacitation, then falls to the physics from that pose; the boxes tumble.
      this.current?.stop();
      this.current = null;
      if (!this.playOnce('trn_stand_to_incapacitated', true, () => this.startRagdoll())) this.startRagdoll();
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }
    this.body.setEnabledRotations(true, true, true, true);
    tmp.set(0, 0, 0);
    if (from) tmp.copy(this.pos).sub(from).setY(0).normalize();
    const m = this.body.mass();
    this.body.applyImpulse({ x: tmp.x * m * 2.5, y: m * 3, z: tmp.z * m * 2.5 }, true);
    this.body.applyTorqueImpulse({ x: m * 1.5, y: 0, z: m * (Math.random() - 0.5) }, true);
  }

  /**
   * `onAttack` is a bite on the player it hunts unprovoked, with where it stood and what bit: the one
   * blow on the player that does not go through `damage`, so it carries its striker the whole way down
   * (`World.hurtPlayer`) or whatever reads who struck (the followers) would never hear of the commonest.
   */
  update(dt: number, terrain: Terrain, playerPos: THREE.Vector3, onAttack: (damage: number, from?: THREE.Vector3, source?: Living) => void, eye: THREE.Vector3 | null = null): void {
    if (this.ragdoll) {
      // The physics has the body: the skin follows it, and the creature's place is where the trunk lies.
      this.ragdoll.update(dt);
      this.ragdoll.centre(tmp);
      this.pos.set(tmp.x, tmp.y - 0.3, tmp.z);
      this.deadTimer -= dt;
      return;
    }
    const t = this.body.translation();
    this.pos.set(t.x, t.y - this.halfHeight, t.z);
    this.group.position.set(t.x, t.y, t.z);
    const r = this.body.rotation();
    this.group.quaternion.set(r.x, r.y, r.z, r.w);

    // Slowed by the Force, it lives at a crawl: its clips, its moves and its attacks all at the same fraction.
    this.slowed = Math.max(0, this.slowed - dt);
    const slowness = this.slowed > 0 ? 0.12 : 1;
    if (slowness < 1 && !this.dead) {
      const v0 = this.body.linvel();
      this.body.setLinvel({ x: v0.x * 0.5, y: v0.y, z: v0.z * 0.5 }, true);
    }
    dt *= slowness;
    this.mixer?.update(dt);
    // Its drawn body pitched to its ground beyond the near tier (movement wave 0, part 0f), every frame as its mixer runs,
    // measured from the camera where one is handed (else the player); level again in the air. The converted model takes the
    // turn on `inner`; the boxes' own body takes it beside its tumble, below.
    const tl = this.tilt.st;
    const from = eye ?? playerPos;
    const ex = t.x - from.x;
    const ey = t.y - from.y;
    const ez = t.z - from.z;
    tl[T_DT] = dt;
    tl[T_X] = this.pos.x;
    tl[T_Y] = this.pos.y;
    tl[T_Z] = this.pos.z;
    tl[T_HEADING] = this.heading;
    tl[T_DIST] = Math.sqrt(ex * ex + ey * ey + ez * ez);
    tl[T_NEAR] = LOD_TUNE.near;
    if (this.tilt.step(true, !this.grounded, terrain, NO_WORLD) && this.model) this.tilt.writeInto(this.inner);
    if (this.dead) {
      this.deadTimer -= dt;
      return;
    }
    // A burn or acid eats at it, in real time, whatever it is doing.
    if (this.dotLeft > 0) {
      const step = Math.min(this.dotLeft, dt / slowness);
      this.dotLeft -= step;
      this.hp -= this.dotDps * step;
      if (this.hp <= 0) this.die();
      if (this.dead) return;
    }
    // Held in the air: nothing of its own until it is let go.
    if (this.held) {
      this.held = false;
      return;
    }

    this.stunned = Math.max(0, this.stunned - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    const gd = this.physics.groundDistance(t.x, t.y, t.z, this.halfHeight + 0.4, this.body);
    const wasGrounded = this.grounded;
    this.grounded = gd !== null;
    if (!this.grounded) this.tumble += dt * 5;
    else if (!wasGrounded) this.tumble = 0;

    // Whoever hurt it last is its business, whatever side they are on, until it forgets or they die.
    if (this.provoked) {
      this.provokedFor -= dt;
      if (this.provokedFor <= 0 || this.provoked.dead) this.provoked = null;
    }
    const v = this.body.linvel();
    this.moving = false;
    if (this.grounded && this.stunned <= 0) {
      const foe = this.provoked;
      const at = foe ? foe.pos : playerPos;
      const toPlayer = tmp.copy(this.pos).sub(at);
      const dist = toPlayer.length();
      // A skittish thing that is hurt runs from whoever hurt it rather than turning on them;
      // anything else that is hurt turns, whatever side the attacker is on.
      const bolting = !!foe && this.aggression === 'skittish';
      const flee = bolting || (!foe && !this.def.aggressive && dist < 6 * this.def.size && this.def.speed > 3);
      const chase = (!!foe && !bolting) || (this.def.aggressive && dist < AGGRO_RANGE);
      this.retarget -= dt;
      if (chase) {
        this.target.copy(at);
      } else if (this.retarget <= 0 || (flee && this.retarget > 1)) {
        const angle = flee ? Math.atan2(toPlayer.x, toPlayer.z) + (Math.random() - 0.5) : Math.random() * Math.PI * 2;
        const range = flee ? 25 : 12 + Math.random() * 30;
        this.target.set(this.pos.x + Math.sin(angle) * range, 0, this.pos.z + Math.cos(angle) * range);
        this.retarget = 2 + Math.random() * 5;
      }

      const dx = this.target.x - this.pos.x;
      const dz = this.target.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const reach = chase ? 1.3 * this.def.size + 0.9 : 1.5;
      if (chase && d <= reach + 0.3) {
        if (this.attackCd <= 0) {
          // It bites whatever it is after: the one that hurt it, or the player it hunts.
          if (foe) foe.damage(scaledByDifficulty(this.def.damage), this.pos, 0, this);
          else onAttack(scaledByDifficulty(this.def.damage), this.pos, this);
          this.attackCd = 1.6;
          if (this.model) this.playOnce('cbt_stand_combat_attack_light', false);
        }
      }
      if (d > reach) {
        const desired = Math.atan2(dx, dz);
        let diff = desired - this.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        this.heading += diff * Math.min(1, dt * (chase ? 5 : 3));
        const speed = (flee || chase ? this.def.speed * 1.5 : this.def.speed) * (this.retarget > 1.5 || chase ? 1 : 0.5);
        const nx = this.pos.x + Math.sin(this.heading) * speed * 0.5;
        const nz = this.pos.z + Math.cos(this.heading) * speed * 0.5;
        if (terrain.heightAt(nx, nz) > terrain.waterLevel - 0.3) {
          this.body.setLinvel({ x: Math.sin(this.heading) * speed, y: v.y, z: Math.cos(this.heading) * speed }, true);
          this.moving = true;
          this.speed = speed;
          this.phase += dt * speed * 2.5;
        } else {
          this.retarget = 0;
          this.heading += Math.PI;
        }
      }
      if (!this.moving) this.body.setLinvel({ x: v.x * 0.8, y: v.y, z: v.z * 0.8 }, true);
      tmpQ.setFromAxisAngle(tmp.set(0, 1, 0), this.heading);
      this.body.setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w }, true);
    }

    if (this.model) {
      // Locomotion clips by speed; one-shot clips (attack, hit) play over them.
      if (!this.oneShot || !this.oneShot.isRunning()) {
        this.oneShot = null;
        this.play(!this.moving ? 'idle' : this.speed >= this.def.speed * 1.4 ? 'run' : 'walk', this.moving ? this.speed : 0);
      }
      return;
    }
    // Its tumble in the air, and the slope tilt's pitch on the ground (nose up is a turn the other way about x; nought as shipped).
    this.inner.rotation.x = this.tumble - this.tilt.pitch;
    const swing = this.moving ? Math.sin(this.phase) * 0.55 : 0;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.legs[2].rotation.x = -swing;
    this.legs[3].rotation.x = swing;
    this.inner.position.x = this.stunned > 0 && this.grounded ? Math.sin(this.stunned * 60) * 0.04 : 0;
  }

  dispose(): void {
    // Anything still holding this one (a kit's target set, another body's attacker memory) reads
    // it as dead from here on, which is what every such holder already tests for.
    this.dead = true;
    this.provoked = null;
    this.alert = null;
    this.endRagdoll();
    this.physics.world.removeRigidBody(this.body);
    this.mixer?.stopAllAction();
    if (!this.model) {
      this.inner.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
  }
}

export class CreatureManager {

  readonly group = new THREE.Group();
  readonly creatures: Creature[] = [];
  readonly byCollider = new Map<number, Creature>();
  /** Bumped on every spawn and every removal, so the world's target list knows when to rebuild. */
  version = 0;
  private readonly mat: THREE.MeshStandardMaterial;
  private model: CreatureModel | null = null;
  /** Whether the converted model has been asked for: only once a creature of this kind is stood. */
  private modelAsked = false;
  private disposed = false;
  /**
   * Told when the converted model has been hung on every body already standing, with the group they all
   * stand in: the model is hung under each body's own group, deeper than anything the world's material
   * scan listens to, so the world queues the group for it (`World.noteAdded`). Null says nothing.
   */
  onModel: ((root: THREE.Object3D) => void) | null = null;

  constructor(private readonly planet: PlanetDef, private readonly terrain: Terrain, private readonly physics: Physics) {
    this.mat = new THREE.MeshStandardMaterial({ color: planet.creatures.color, flatShading: true, roughness: 0.9 });
  }

  /**
   * Fetch and parse the converted model the first time one of these creatures is stood. Nothing stands
   * one but the NPC tab, and only where the catalogue has no such species, so a GLB for bodies that
   * never stand is never downloaded.
   */
  private ensureModel(): void {
    if (this.modelAsked) return;
    this.modelAsked = true;
    const name = this.planet.creatures.name;
    void loadCreatureModel(name).then((m) => {
      if (!m || this.disposed) return;
      this.model = m;
      for (const c of this.creatures) c.setModel(m);
      this.onModel?.(this.group);
      console.info(`creatures: ${name} uses the converted model (${[...m.clips.keys()].join(', ')})`);
    });
  }

  /** The difficulty knob moved: every creature out takes it (`Creature.applyDifficulty`). */
  applyDifficulty(scale: number): void {
    applyDifficultyTo(this.creatures, scale);
  }

  /**
   * Stand one of the planet's creatures at a point: the NPC tab's spawn, and the only way one is ever
   * stood since the planet's own ring of them round the arrival point went.
   */
  spawnAt(x: number, z: number): Creature {
    return this.add(new Creature(this.planet.creatures, this.mat, this.physics, x, this.terrain.heightAt(x, z), z));
  }

  private add(c: Creature): Creature {
    this.ensureModel();
    if (this.model) c.setModel(this.model);
    c.alert = (self, source) => this.assist(self, source);
    this.creatures.push(c);
    this.byCollider.set(c.collider.handle, c);
    this.group.add(c.group);
    this.version++;
    return c;
  }

  /** The herd turns together: everything of the same kind within a dozen metres remembers the attacker too. */
  assist(self: Creature, source: Living): void {
    for (const c of this.creatures) {
      if (c === self || c.dead || c.aggression === 'passive') continue;
      if (c.pos.distanceTo(self.pos) > ASSIST) continue;
      c.provoke(source);
    }
  }

  /** Take every creature away. */
  removeAll(): number {
    const n = this.creatures.length;
    for (const c of this.creatures) {
      this.group.remove(c.group);
      c.dispose();
    }
    this.creatures.length = 0;
    this.byCollider.clear();
    this.version++;
    return n;
  }

  /** `eye`: where the camera stands, which the slope tilt measures its distance from (part 0f); none, the player. */
  update(dt: number, playerPos: THREE.Vector3, onAttack: (damage: number, from?: THREE.Vector3, source?: Living) => void, eye: THREE.Vector3 | null = null): void {
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      // Every one was stood by hand: it lies where it fell and is then taken away, which is what the
      // panel's own note has always claimed. It is never recycled by distance: walking away from one
      // you put there by hand must not quietly delete it.
      if ((c.dead && c.deadTimer <= 0) || fellOut(this.terrain, c.pos.x, c.pos.z, c.pos.y, 20)) {
        this.group.remove(c.group);
        this.byCollider.delete(c.collider.handle);
        c.dispose();
        this.creatures.splice(i, 1);
        this.version++;
        continue;
      }
      c.update(dt, this.terrain, playerPos, onAttack, eye);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const c of this.creatures) c.dispose();
    this.creatures.length = 0;
    this.byCollider.clear();
    this.version++;
    this.mat.dispose();
  }
}
