import RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderPart } from '../world/floraCollision.ts';
import { markEnd, markStart, ST_COLLIDERS } from './loadTimes.ts';

/**
 * Collision group bits. Everything is in `all` by default; terrain and building shells get
 * their own bits so a character standing inside a building can ignore both (the game only
 * collides with a building's interior cells while you are in them, and never with the ground).
 *
 * `peer` is another player's body, which is in a group of its own and collides with nothing: its
 * colliders are made with membership `peer` and a filter of zero, so every query that passes an
 * interaction group misses them (the character controller, a ship's set-down probe, the weather's
 * roof grid, the camera's block ray) while a query that passes none is not group-tested at all and
 * finds them (a bolt's ray, a blade's sweep, an aiming ray). See src/net/remoteBodies.ts.
 *
 * `player` is the player's own capsule, and is used in the **solver** groups only, never the collision
 * groups, so no query and no contact test changes for it: the capsule's solver membership is that bit
 * alone (`PLAYER_SOLVER`), which every collider's default solver filter still takes, and somebody following
 * the player leaves it out of its own solver filter (`WALK_THROUGH_SOLVER`): the narrow phase still finds
 * the two touching, and a bolt and a blade still stop on the follower, but no force passes between them, so
 * the player's kinematic capsule walking through one never shoves it, nor pins one parked against a wall.
 *
 * `skin`, `solid` and `prop` are for the hulls (src/vehicles/vehicle.ts), which carry two shapes on one body. The `skin`
 * is the hull's own triangles, which people, creatures, shots, blades, the camera and the grapple meet. The `solid` is the
 * simple outline, a few convex parts, which the still world and other hulls' outlines meet and nothing else does. `all`
 * leaves `solid` out, so a lookup that names `all` cannot see an outline, and a lookup that names no group must ask
 * `isOutline` by handle: another player's body is found only by such a lookup, so a group there would hide them. `prop` is a
 * loose prop's second bit (it is a member of `exterior` too), so a skin can meet a crate and not the wall behind it;
 * `all` leaves it out as well, or a crate lying outside would be found from inside a room. `skin` is in the solver groups too
 * (`HULL_SOLVER`, `ON_FOOT_SOLVER`): people walk through a hull, and must not push it along as they do.
 *
 * A hull so big that smaller ships fly in its hollows is two things to what it bumps into. `bulk` is its plain parts, which
 * fill some of those hollows: the still world and another hull as big meet them, and nothing smaller does. `shell` is the
 * closed surface round it, of triangles: the outlines of smaller ships meet that, and no wall and no other shell does, since
 * two surfaces of triangles do not meet well. `stood` is a second bit of an outline that stands still: it is in the still
 * world's groups then, and a shell on the move has to meet it and not the houses round it. `all` leaves the three out as it
 * leaves `solid` out.
 */
export const Group = { terrain: 0x0001, exterior: 0x0002, interior: 0x0004, peer: 0x0008, player: 0x0010, skin: 0x0020, solid: 0x0040, prop: 0x0080, bulk: 0x0100, shell: 0x0200, stood: 0x0400, all: 0xf83f } as const;

/** Rapier interaction groups: membership in the high half, filter in the low half. */
export const groups = (membership: number, filter: number): number => ((membership << 16) | filter) >>> 0;

/**
 * What stands still, by where it stands: `outside` a building's shell or a thing in the open, `room` what a building's rooms are
 * made of, `any` a thing that is met from both sides (a tree, a rock, a parked shuttle). All three are met by everything, a
 * hull's outline (`Group.solid`) included, which `Group.all` as a filter would leave out: a still thing made with that is a
 * wall no ship meets. Every still shape says one of these where it is made; one that says nothing gets `any`
 * (`defaultGroups`).
 */
export const STILL = {
  outside: groups(Group.exterior, 0xffff),
  room: groups(Group.interior, 0xffff),
  any: groups(Group.terrain | Group.exterior | Group.interior, 0xffff),
} as const;
/** The engine's own answer for a collider nobody gave groups to: everything, met by everything. */
const NO_GROUPS = 0xffffffff;
/** What such a collider gets instead when it hangs on a body that moves: everything a person meets, and no hull's outline. */
const MOVING_DEFAULT = groups(Group.all, Group.all);

/**
 * The groups a collider made with none is given: by what it hangs on. With no body, or a fixed one, it stands still and is
 * a wall to a hull's outline (`STILL.any`); on a body that moves (a creature, the player, a thrown ball, a corpse) it must
 * never meet an outline, only the skin.
 */
export function defaultGroups(parent: RAPIER.RigidBody | undefined): number {
  return !parent || parent.isFixed() ? STILL.any : MOVING_DEFAULT;
}

/** The two filters of a lookup that names its groups, worked out once: indoors a room's own floor and walls, never the ground or a shell; outdoors everything but a hull's outline. */
export const LOOK_INSIDE = groups(Group.all, Group.all & ~(Group.terrain | Group.exterior));
export const LOOK_OUTSIDE = groups(Group.all, Group.all);

/** The player's capsule's solver groups: a member of `player` alone, taking every other's contacts. */
export const PLAYER_SOLVER = groups(Group.player, Group.all);
/** Rapier's own default, which every collider not touched by the others here keeps. */
export const DEFAULT_SOLVER = groups(0xffff, 0xffff);
/** A body the player walks through: a member of everything, taking every contact but the player capsule's. */
export const WALK_THROUGH_SOLVER = groups(0xffff, 0xffff & ~Group.player);
/**
 * A hull's shapes that people meet, and the capsule of anybody on foot who is not the player. Such a body stops only at what
 * stands still (`Physics.stillOrWall`), so it walks into a ship, and as its place is written rather than pushed nothing could
 * hold it: it carried a parked freighter off at walking pace. The two still touch, so a shot and a blade find both, and no
 * force passes between them.
 */
export const HULL_SOLVER = groups(Group.skin, 0xffff);
export const ON_FOOT_SOLVER = groups(0xffff, 0xffff & ~Group.skin);

/**
 * A mesh's triangles made safe for a trimesh collider: indices past the vertices, triangles with
 * a repeated corner or no area, and non-finite vertices are dropped (a bad triangle in a
 * trimesh the character controller meets is a panic inside the engine, after which every call
 * into it fails as "recursive use"), and the engine merges duplicates and doubles on top.
 */
export const TRIMESH_FLAGS = RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES | RAPIER.TriMeshFlags.DELETE_DEGENERATE_TRIANGLES | RAPIER.TriMeshFlags.DELETE_DUPLICATE_TRIANGLES;

export function cleanTrimesh(vertices: Float32Array, indices: Uint32Array): { vertices: Float32Array; indices: Uint32Array; dropped: number } | null {
  const count = Math.floor(vertices.length / 3);
  const out: number[] = [];
  let dropped = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i];
    const b = indices[i + 1];
    const c = indices[i + 2];
    if (a >= count || b >= count || c >= count || a === b || b === c || a === c) {
      dropped++;
      continue;
    }
    const ax = vertices[a * 3];
    const ay = vertices[a * 3 + 1];
    const az = vertices[a * 3 + 2];
    const ux = vertices[b * 3] - ax;
    const uy = vertices[b * 3 + 1] - ay;
    const uz = vertices[b * 3 + 2] - az;
    const vx = vertices[c * 3] - ax;
    const vy = vertices[c * 3 + 1] - ay;
    const vz = vertices[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const area2 = nx * nx + ny * ny + nz * nz;
    if (!Number.isFinite(area2) || area2 < 1e-12) {
      dropped++;
      continue;
    }
    out.push(a, b, c);
  }
  if (out.length < 3) return null;
  return { vertices, indices: Uint32Array.from(out), dropped };
}

export { RAPIER };

export const FIXED_DT = 1 / 60;

/**
 * The one rule about the ragdolls that the contact filter enforces and that can be changed while
 * the game runs. It is kept here, where the filter reads it, so the engine's own module knows
 * nothing of the combat code; the knob the owner turns is `RAGDOLL.selfCollide` in
 * src/combat/ragdoll.ts (`__debug.ragdoll({ selfCollide: true })`), which is an accessor over this.
 *
 * Off is what the game has always done: a corpse's pieces pass through one another. On, the pieces
 * of one body meet -- but never the pieces of two different bodies, and never two pieces a joint
 * holds together or that already lay inside each other in the pose the body died in, which is what
 * the pairs each piece is told to ignore are for.
 */
export const RAGDOLL_RULES = { selfCollide: false };

/** One piece of a ragdoll as the contact filter knows it. */
interface RagdollPiece {
  /** Which corpse it belongs to: two pieces of two different corpses never meet, switch or no. */
  group: number;
  /** The pieces it must never meet whatever the switch says: what a joint holds it to, and what it already lies inside. */
  ignore: Set<number>;
}

/**
 * What happens when the engine panics anyway, in its own step or anywhere else (see `Physics.broken`).
 * `reload` is whether the game then saves the character where it stands and reloads the page into it,
 * which is the only way back to a world that steps; off, the game stops where it is (no frame touches
 * the world again, the last picture stays) and the message line says to reload. The console knob is
 * `__debug.physics({ reload: false })`, which a driven tab wants, since a reload takes its frame pump
 * with it.
 */
export const PHYSICS_RECOVERY = { reload: true };

/**
 * The solid shapes (colliders) made this session, in every world there is: the game's own and a ship's rooms'. Never down. The
 * frame report counts each frame's by it, and `__debug.physics()` says it.
 */
export const SOLID_SHAPES = { made: 0 };

/**
 * Whether a thrown error came out of the physics engine itself, which is the one piece of WebAssembly
 * in the game: a panic inside it (a WebAssembly trap, `RuntimeError: unreachable`), or the "recursive
 * use of an object detected" that every later call into that world meets, because a panic unwinds past
 * the code that would have handed back what the call had borrowed. Either one means a world that can
 * never be called into again. A call on a body or a collider the world no longer holds is the usual
 * way in -- reading, writing or removing a body already removed is a panic -- and it can happen
 * anywhere a frame reaches the engine, not only in the step.
 */
export function isEngineFault(err: unknown): boolean {
  if (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError) return true;
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return /recursive use of an object detected/.test(message);
}

/** What a hull's outline answers the engine's `contactShape` with (`Physics.markOutline`). */
const noContact = (): null => null;

/** Thin wrapper around a Rapier world with a fixed-step accumulator. */
export class Physics {
  readonly world: RAPIER.World;
  private acc = 0;
  /**
   * How far the bodies stand behind the frame's time: the accumulator's remainder after the last step. A moving body's
   * pose at a frame's start is its pose led forward by this (the grapple's rope on a vehicle, `grappleFrames.ts`).
   */
  get behind(): number {
    return this.acc;
  }
  /**
   * A body of the engine's own that nothing else ever touches: fixed, with no collider, so it is in
   * no query, no contact and no island. It is written, to the very value it already holds, before
   * every step (`stepWorld`), and that write is the whole of the fix for the one panic the engine
   * has been seen to throw from inside its own step.
   *
   * Rapier 0.35 (@dimforge/rapier3d-compat 0.20) keeps, for its continuous collision pass, a list of
   * every fixed collider in the world with its box -- while there are 512 of them or fewer; past that
   * the pass uses the broad phase's own tree, which is always current, and that is why this struck in
   * open country and never in a town. It throws the list away only on a step that both runs the pass
   * (something is moving fast) **and** carries a user change, a body or a collider added, removed or
   * written since the step before. A collider taken away on a step where nothing was fast is therefore
   * never struck off, and the next step on which something fast crosses the box it had with nothing
   * written that step -- in play the second and later of a frame's catch-up steps -- looks it up by a
   * handle the world no longer holds: `colliders[handle]`, a panic inside `World.step`, after which
   * every call into this world fails as "recursive use of an object". What falls there is a corpse, a
   * creature or a prop left lying on ground the streamer has just taken away under a player who went
   * a long way off. Upstream fixed it in rapier 0.36 (rapier3d-compat 0.21): "the CCD no longer
   * sweeps against a stale list of fixed colliders after they were added, removed or moved during a
   * step where no body needed CCD". Writing this body makes every step one that carries a user change,
   * so the list is made afresh on every step that reads it; it costs one call a step and, on a step
   * with something fast, the engine's rebuild of the list (about 0.03 ms, measured). The failing
   * sequence is built in a real world, and both halves pinned, in `tools/swg/tests/physicsStep.test.ts`.
   */
  private readonly keeper: RAPIER.RigidBody;
  /**
   * The engine's panic, once this world has met one (`fail`). A panic leaves what the call had
   * borrowed of this world borrowed for good -- inside the step that is every set it has -- so nothing
   * on this world can be called again, and nothing here tries: `step` and `stepOnce` return at once
   * from then on and never throw. The engine itself survives it -- another world, made before or after,
   * with an event queue of its own, steps and answers as before -- but every body and collider the game
   * holds in this one would have to be made again, which is a whole session's worth; see
   * `Physics.onBroken`. Whatever else in a frame calls into this world still throws; the game stops
   * running its frames once told (main.ts, `physicsBroke`).
   */
  broken: Error | null = null;
  /** Told once for each world that breaks, the main one or a room's: the game saves the character and reloads into it (`PHYSICS_RECOVERY`). */
  static onBroken: ((physics: Physics, err: Error) => void) | null = null;
  /** The ragdolls' colliders: they touch only what stands still, and one another only by the rule in `hooks`. */
  private readonly ragdolls = new Map<number, RagdollPiece>();
  /** Group numbers handed out one to a corpse, so no two corpses ever share one. */
  private ragdollGroups = 0;
  /**
   * The contact filter the ragdolls ask for: a ragdoll piece meets the ground, a building, a
   * room (colliders with no body, or a fixed one) and nothing that moves on its own: no player,
   * creature, vehicle or other corpse, so a corpse never trips the living or stacks on another.
   * Its own body's other pieces it meets only while `RAGDOLL_RULES.selfCollide` is on, and then
   * only the ones it was not told to ignore.
   */
  /** How often the hook ran, how many pairs it dropped, and how many of one body's own pieces it let meet, for the console. */
  readonly hookStats = { calls: 0, dropped: 0, self: 0 };
  /** Nothing reads it, but the engine runs the contact hooks only on a step given a queue. */
  private readonly events = new RAPIER.EventQueue(false);
  private readonly hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (c1, c2, b1, b2) => {
      this.hookStats.calls++;
      const p1 = this.ragdolls.get(c1);
      const p2 = this.ragdolls.get(c2);
      if (!p1 && !p2) return RAPIER.SolverFlags.COMPUTE_IMPULSE;
      if (p1 && p2) {
        // Two pieces of a corpse. With the switch off they pass through each other as they always
        // have; with it on, the pieces of one body meet, and a pair either of them was told to
        // ignore (a joint holds them, or they already lay inside each other) never does.
        if (RAGDOLL_RULES.selfCollide && p1.group === p2.group && !p1.ignore.has(c2) && !p2.ignore.has(c1)) {
          this.hookStats.self++;
          return RAPIER.SolverFlags.COMPUTE_IMPULSE;
        }
        this.hookStats.dropped++;
        return null;
      }
      // One piece against something else. It meets whatever stands still -- a collider with no body
      // of its own (the ground, a building, a room) or a fixed one, and a door's leaf, which is a wall
      // that moves -- and nothing that moves on its own. Which the other body is was worked out before the step began: nothing here
      // may call into the engine, because the world is mid-step and a call back into it is a
      // recursive borrow that throws out of the step's own callback (see `movers`).
      const other = p1 ? b2 : b1;
      if (other === undefined || other === null || !this.movers.has(other)) return RAPIER.SolverFlags.COMPUTE_IMPULSE;
      this.hookStats.dropped++;
      return null;
    },
    filterIntersectionPair: () => true,
  };

  /**
   * The bodies that move on their own, by handle. The contact filter has one question it cannot ask
   * the engine -- whether the body a corpse's piece has met is fixed -- because a call into the
   * world from inside `world.step` throws "recursive use of an object detected", which unwinds out
   * of the filter itself. So the answer is worked out here, before the step, and only while
   * something is actually dead: with no corpse in the world the filter never reaches this branch
   * and the pass is never made.
   */
  private readonly movers = new Set<number>();

  /**
   * Kept, not made per call: this runs once a frame for every body in the streamed world while anything
   * is dead. A wall that moves (a door's leaf, `markWall`) is no mover: a corpse lands against a shut door
   * as it lands against the wall beside it, rather than falling through it into the next room.
   */
  private readonly noteMover = (b: RAPIER.RigidBody): void => {
    if (!b.isFixed() && !this.wallBodies.has(b.handle)) this.movers.add(b.handle);
  };

  private refreshMovers(): void {
    this.movers.clear();
    this.world.forEachRigidBody(this.noteMover);
  }

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -20, z: 0 });
    this.world.timestep = FIXED_DT;
    // More solver passes than the default four: a ragdoll is a chain of twenty jointed pieces
    // against the ground, and with four they shiver where they lie.
    this.world.integrationParameters.numSolverIterations = 8;
    this.keeper = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    // Every collider this world makes, whoever makes it, counted (`SOLID_SHAPES`), and timed as the colliders' stage of
    // `__debug.load()` while a journey is open (`loadTimes.ts`): the engine's own build of a mesh's tree is inside the call.
    // Closed, one flag read. And a collider that came with no groups said gets the right ones for what it hangs on
    // (`defaultGroups`), so a still thing somebody adds and forgets is a wall to a ship, and a moving one never meets an outline.
    const make = this.world.createCollider.bind(this.world);
    this.world.createCollider = (desc: RAPIER.ColliderDesc, parent?: RAPIER.RigidBody): RAPIER.Collider => {
      const t0 = markStart();
      if (desc.collisionGroups === NO_GROUPS) desc.collisionGroups = defaultGroups(parent);
      const c = make(desc, parent);
      markEnd(ST_COLLIDERS, t0);
      SOLID_SHAPES.made++;
      return c;
    };
  }

  /**
   * How many bodies the world holds besides the one of its own (`keeper`): what a caller that counts
   * the bodies in a world it made means by "every body in it".
   */
  bodyCount(): number {
    return this.world.bodies.len() - 1;
  }

  /** Whether a body is the one this wrapper keeps for itself, for anything that walks every body. */
  isKeeper(body: RAPIER.RigidBody): boolean {
    return body.handle === this.keeper.handle;
  }

  /**
   * One step of the engine, with the keeper written first so that the step carries a user change
   * (see `keeper`), and a throw caught here rather than left to fail the frame: false once the world
   * has broken, and nothing is asked of it again.
   */
  private stepWorld(): boolean {
    if (this.broken) return false;
    try {
      // The value it already holds: nothing moves, and the write is what the engine counts.
      this.keeper.setLinearDamping(0);
      // The hooks run only on the step that takes an event queue; without one they are silently left out.
      this.world.step(this.events, this.hooks);
    } catch (err) {
      // Nothing thrown out of the step is anything but the engine's: a throw inside one of the hooks
      // is swallowed by the engine's own glue and never reaches here.
      this.fail(err);
      return false;
    }
    this.steps++;
    return true;
  }

  /**
   * This world has met a panic of the engine's (`isEngineFault`), in its own step or anywhere else a
   * caller reached it -- the frame loop's catch, a dispose that found the world already gone bad --
   * and can never be called into again: kept in `broken`, said once, and told once to `onBroken`, which
   * is where the game saves and reloads. The step's own catch comes here, and so does anything that
   * meets the fault first; asked again once broken it does nothing.
   */
  fail(err: unknown): void {
    if (this.broken) return;
    this.broken = err instanceof Error ? err : new Error(String(err));
    this.acc = 0;
    console.error('physics: the engine panicked and this world cannot be called into again:', this.broken);
    const tell = Physics.onBroken;
    if (!tell) return;
    try {
      tell(this, this.broken);
    } catch (e) {
      console.error('physics: the recovery failed', e);
    }
  }

  /**
   * Whether a call into this world still goes through, asked without stepping it: a write to the keeper
   * takes the bodies for writing and a count takes the colliders for reading, which between them fail on
   * every panic that leaves the bodies borrowed (every call on a body, the step, the queries and the
   * character controller) and on one that left the colliders held for writing. A collider read panicked
   * on leaves them held only for reading, which this cannot see and the next step or collider write
   * will; it is for telling which of two worlds went bad, not a promise that one is sound. The count is
   * the engine's own (`raw`): the wrapper's `colliders.len()` is answered on the JavaScript side and
   * never reaches the engine at all.
   */
  answers(): boolean {
    if (this.broken) return false;
    try {
      this.keeper.setLinearDamping(0);
      this.world.colliders.raw.len();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Take a body out, once. A body the world no longer holds is left alone rather than removed again:
   * the engine's own removal asks the body for its colliders first, and on a body already gone that is a
   * panic that leaves the whole world unusable. A world already broken is not asked at all. Anything the
   * engine throws here is not caught: a fault met in a dispose is the frame's to report, not a thing to
   * swallow where it happened.
   */
  removeBody(body: RAPIER.RigidBody): void {
    if (this.broken || !body.isValid()) return;
    this.world.removeRigidBody(body);
  }

  /** A group number of its own for one corpse: every piece of it is marked with this and no other body ever takes it. */
  nextRagdollGroup(): number {
    this.ragdollGroups++;
    return this.ragdollGroups;
  }

  /** A piece of a corpse, with the body it belongs to and the handles of the pieces it must never meet. */
  markRagdoll(c: RAPIER.Collider, group: number, ignore: number[] = []): void {
    this.ragdolls.set(c.handle, { group, ignore: new Set(ignore) });
  }

  unmarkRagdoll(c: RAPIER.Collider): void {
    this.ragdolls.delete(c.handle);
  }

  /** Whether a collider is a ragdoll's, for the character controller and the sweeps to pass over. */
  isRagdoll(handle: number): boolean {
    return this.ragdolls.has(handle);
  }

  /** What a piece was told to ignore, for the console and the tests; nothing in play reads it. */
  ragdollPiece(handle: number): { group: number; ignore: number[] } | null {
    const piece = this.ragdolls.get(handle);
    return piece ? { group: piece.group, ignore: [...piece.ignore] } : null;
  }

  /**
   * The other players' bodies (src/net/remoteBodies.ts). Their collision groups already keep them
   * out of everything that passes one, so this is what the few calls that pass none use to pass over
   * them all the same: the character controller (belt and braces, and it stays right if a filter is
   * ever widened) and `groundDistance`, which casts with no filter at all and would otherwise make a
   * peer standing under a speeder into its road.
   */
  private readonly peers = new Set<number>();

  markPeer(c: RAPIER.Collider): void {
    this.peers.add(c.handle);
  }

  unmarkPeer(c: RAPIER.Collider): void {
    this.peers.delete(c.handle);
  }

  /** Whether a collider is another player's body. */
  isPeer(handle: number): boolean {
    return this.peers.has(handle);
  }

  /**
   * The hulls' simple outlines (`Group.solid`, src/vehicles/vehicle.ts): what a hull meets walls and other hulls with. People,
   * shots, blades, the camera and the grapple meet the hull's own triangles and must never be answered with one of these.
   * A lookup that names a group is kept from them by `Group.all`; one that names none asks `isOutline`.
   *
   * One question passes both by: the engine's `contactShape`, asked of a collider in hand, knows nothing of groups, and the
   * grapple's rope pushes its hanger out of every shape on a hull that way (`hullTest` in src/player/grappleFrames.ts). So
   * the outline itself answers "no contact" to it. The engine keeps one object a collider, so the answer is written there.
   */
  private readonly outlines = new Set<number>();

  markOutline(c: RAPIER.Collider, on: boolean): void {
    if (on) {
      this.outlines.add(c.handle);
      c.contactShape = noContact;
    } else {
      this.outlines.delete(c.handle);
      delete (c as Partial<RAPIER.Collider>).contactShape;
    }
  }

  /** Whether a collider is a hull's simple outline, which only walls and other hulls meet. */
  isOutline(handle: number): boolean {
    return this.outlines.has(handle);
  }

  /** How many outlines are filed, for the tests: a hull disposed leaves none. */
  outlineCount(): number {
    return this.outlines.size;
  }

  /**
   * The bodies the player walks through as though they were not there: the people following them
   * (src/world/followers.ts), who stay out of the player's way by never being in it. Two lines, as a
   * peer's body has: the player's own character controller asks this set and walks past what is in it, and
   * the collider leaves the player's capsule out of its solver groups (`WALK_THROUGH_SOLVER`), or the
   * capsule driven through it would shove it aside at walking pace. A follower still stops a bolt, a blade
   * and everybody else, and still meets everything else in the solver. Only the player's bit is taken out and put
   * back: a hull ridden by a rope and a person on foot have solver groups of their own to come back to.
   */
  private readonly walkThrough = new Set<number>();

  markWalkThrough(c: RAPIER.Collider, on: boolean): void {
    if (on) this.walkThrough.add(c.handle);
    else this.walkThrough.delete(c.handle);
    // A collider whose body has already gone keeps its handle but nothing else, and must not be asked or written to.
    if (!c.isValid()) return;
    const g = c.solverGroups();
    c.setSolverGroups((on ? g & ~Group.player : g | Group.player) >>> 0);
  }

  /** Whether the player walks through a collider (one of a follower's). */
  isWalkThrough(handle: number): boolean {
    return this.walkThrough.has(handle);
  }

  /**
   * Colliders that move and are still walls: a door's leaf (src/world/doors.ts), which hangs on a
   * kinematic body so that sliding it open never adds or removes a collider. Everything that stops only
   * at what stands still -- a fighter's character controller, the camera's block ray, a gunner's line of
   * fire -- asks this as well (`stillOrWall`), or a shut door would be no wall to a fighter, the camera
   * would swing through it and a gunner would shoot it for want of seeing it. A corpse meets one as it
   * meets a wall: a wall's body is never counted among the movers the contact filter keeps it from.
   */
  private readonly walls = new Set<number>();
  /** Each wall's body, by the wall's handle, and how many walls each such body carries: the movers leave these out. */
  private readonly wallOwner = new Map<number, number>();
  private readonly wallBodies = new Map<number, number>();

  markWall(c: RAPIER.Collider, on: boolean): void {
    if (on) {
      if (this.walls.has(c.handle)) return;
      this.walls.add(c.handle);
      const body = c.parent();
      if (!body) return;
      this.wallOwner.set(c.handle, body.handle);
      this.wallBodies.set(body.handle, (this.wallBodies.get(body.handle) ?? 0) + 1);
      return;
    }
    if (!this.walls.delete(c.handle)) return;
    // Read back from the record, never from the collider: one being taken down may have lost its body.
    const owner = this.wallOwner.get(c.handle);
    if (owner === undefined) return;
    this.wallOwner.delete(c.handle);
    const left = (this.wallBodies.get(owner) ?? 1) - 1;
    if (left > 0) this.wallBodies.set(owner, left);
    else this.wallBodies.delete(owner);
  }

  /** Whether a collider is a wall that moves (a door's leaf). */
  isWall(handle: number): boolean {
    return this.walls.has(handle);
  }

  /**
   * A building's invisible window panes: the colliders made of a primitive whose material is drawn as
   * nothing (`userData.invisible`), filed by the placed objects' collider sweep as it builds them and
   * taken out with them. The grapple's dart refuses one, since a rope held on a pane hangs on air in a
   * window; the rope itself still bends on one, as the body still meets it.
   */
  private readonly panes = new Set<number>();

  markPane(handle: number, on: boolean): void {
    if (on) this.panes.add(handle);
    else this.panes.delete(handle);
  }

  /** Whether a collider is a building's invisible window pane. */
  isPane(handle: number): boolean {
    return this.panes.has(handle);
  }

  /** How many panes are filed, for the console and the tests: a world unloaded leaves none. */
  paneCount(): number {
    return this.panes.size;
  }

  /**
   * What stops whatever stops only at what stands still, with a shut door counted: a collider with no
   * body, a fixed one, or a wall that moves (`markWall`). Kept, so a caller casting every step makes no
   * closure: the fighters' character controller, the camera's block ray, a gunner's line of fire.
   */
  readonly stillOrWall = (c: RAPIER.Collider): boolean => {
    const body = c.parent();
    return !body || body.isFixed() || this.walls.has(c.handle);
  };

  /**
   * For a line that names no group, so that it finds the other players: anything but a hull's simple outline. A hunter's
   * crosshair and shot pass over it and land on the plating. Kept, so a caller makes no closure.
   */
  readonly notOutline = (c: RAPIER.Collider): boolean => !this.outlines.has(c.handle);

  /**
   * What the one ray that filters nothing at all passes over: another player's body, a corpse, and a hull's outline.
   * None is a surface to stand on -- a peer standing under a speeder would be its road, and so
   * would a dead body lying under one -- and the two other rays that ask for a floor among things
   * that move already pass over corpses by hand (a ship's set-down probe, the boots' patch).
   * Kept, not made per call: a vehicle casts one of these per wheel per step.
   */
  private readonly notPeerOrCorpse = (c: RAPIER.Collider): boolean => !this.peers.has(c.handle) && !this.ragdolls.has(c.handle) && !this.outlines.has(c.handle);

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  /** Another world, for a room that has physics of its own (a ship's interior), after the first has initialised the engine. */
  static local(gravity = 20): Physics {
    const p = new Physics();
    p.setGravity(gravity);
    return p;
  }

  setGravity(g: number): void {
    this.world.gravity = { x: 0, y: -g, z: 0 };
  }

  /**
   * Steps taken through `step` (not the raw `world.step` calls elsewhere): a scene query is only
   * trusted after the world has stepped since its colliders were added, and this says when it has.
   */
  steps = 0;

  /**
   * Whether anything whose edge is within `r` metres of a point over the ground is still to be made solid, or is so new that no
   * question sees it yet: said by the streamer that stands this world's things (`LayoutStreamer.solidsWait`), null with none. A
   * question that finds nothing there has no answer yet, so whoever is about to put something down, or to make a ship solid where
   * it is, asks this first and takes a yes for "not yet". What asks every frame need not: a moment later it asks again.
   */
  solidsWait: ((x: number, z: number, r: number) => boolean) | null = null;

  /**
   * How many fixed steps the next `step(dt)` will take, 0 to 4, worked out from the accumulator exactly as `step`
   * will spend it, and changing nothing: what a race-driven hull plans its height over (`raceDrive.ts`), since the
   * bodies move only on these whole sixtieths of a second and a frame at 144 fps moves none on most frames.
   */
  stepsAhead(dt: number): number {
    if (this.broken) return 0;
    let a = this.acc + dt;
    let n = 0;
    while (a >= FIXED_DT && n < 4) {
      a -= FIXED_DT;
      n++;
    }
    return n;
  }

  step(dt: number): void {
    if (this.broken) return;
    this.acc += dt;
    // Which bodies move on their own, for the contact filter, which cannot ask once the step has
    // begun. Only while there is a corpse in the world: nothing else reaches that branch.
    if (this.ragdolls.size && !this.readMovers()) return;
    let n = 0;
    while (this.acc >= FIXED_DT && n < 4) {
      if (!this.stepWorld()) {
        this.acc = 0;
        return;
      }
      this.acc -= FIXED_DT;
      n++;
    }
    if (n === 4) this.acc = 0;
  }

  /**
   * One step outside the accumulator, for the few places that must advance the world at once so a
   * scene query can see what was just built or moved (a ship launched, a lift taken, a vehicle
   * righted, a world warmed up). It exists because `world.step()` with no event queue runs no hooks
   * at all: on such a step a corpse lying anywhere near meets everything, its own jointed and
   * overlapping pairs included, and each of those gets one unfiltered shove out of the engine's
   * penetration recovery. So every deliberate step goes through here or through `step`, and the
   * raw call is not used anywhere a body can be dead.
   */
  stepOnce(): void {
    if (this.broken) return;
    if (this.ragdolls.size && !this.readMovers()) return;
    this.stepWorld();
  }

  /**
   * `refreshMovers` behind the same catch as the step: it walks every body in the world, so on a world
   * a panic elsewhere has left its bodies held for writing it is the first call of the step to find
   * out, and a throw from here would fail the frame every frame without the world ever being called
   * broken. False once the world has broken.
   */
  private readMovers(): boolean {
    try {
      this.refreshMovers();
      return true;
    } catch (err) {
      this.fail(err);
      return false;
    }
  }

  /**
   * Static heightfield for one terrain chunk. `heights` is column-major with
   * (subdivs + 1)² entries: index = xi * (subdivs + 1) + zi.
   */
  createHeightfield(originX: number, originZ: number, size: number, subdivs: number, heights: Float32Array): RAPIER.Collider {
    const c = this.createHeightfieldRaw(originX, originZ, size, subdivs, heights);
    // Met by everything but a hull's outline, whose own filter leaves the ground out too: the springs hold a hull off it.
    c.setCollisionGroups(groups(Group.terrain, Group.all));
    return c;
  }

  private createHeightfieldRaw(originX: number, originZ: number, size: number, subdivs: number, heights: Float32Array): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.heightfield(subdivs, subdivs, heights, { x: size, y: 1, z: size })
      .setTranslation(originX + size / 2, 0, originZ + size / 2)
      .setFriction(0.9);
    return this.world.createCollider(desc);
  }

  /**
   * Distance from `from` toward `to` at which static geometry blocks a camera, or null when
   * clear. Moving bodies (creatures, vehicles, the player) never block it, a door's leaf does
   * (`markWall`); inside a building the ground and the building's shell are ignored, as they are
   * for the player.
   */
  /**
   * Heights of every upward-facing interior surface on the vertical line through a point,
   * highest first, between `top` and `bottom` (the floors an elevator can reach). With `stillOnly`
   * only what stands still is counted (fixed or bodiless colliders): a body standing on the line is
   * then no surface, which is what a question about the room's own floor and furniture wants.
   */
  floorsAt(x: number, z: number, top: number, bottom: number, stillOnly = false): number[] {
    const floors: number[] = [];
    const filter = groups(Group.all, Group.interior);
    const include = stillOnly ? this.fixedOnly : undefined;
    let y = top;
    for (let i = 0; i < 24 && y > bottom; i++) {
      const ray = new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 });
      const hit = this.world.castRayAndGetNormal(ray, y - bottom, true, undefined, filter, undefined, undefined, include);
      if (!hit) break;
      const hy = y - hit.timeOfImpact;
      if (hit.normal.y > 0.5) floors.push(hy);
      y = hy - 0.05;
    }
    return floors;
  }

  /**
   * (Climbing II, the feedback round II, item 0a: `excludeCollider` one collider the ray passes, the bar the body holds, handed to
   * the engine's ray as its excluded collider, never a predicate; null, every collider as before.)
   */
  cameraBlock(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, excludeBody: RAPIER.RigidBody | null, inside: boolean, excludeCollider: RAPIER.Collider | null = null): number | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return null;
    const ray = new RAPIER.Ray(from, { x: dx / len, y: dy / len, z: dz / len });
    const filter = groups(Group.all, inside ? Group.all & ~(Group.terrain | Group.exterior) : Group.all);
    const hit = this.world.castRay(ray, len, true, undefined, filter, excludeCollider ?? undefined, excludeBody ?? undefined, this.stillOrWall);
    return hit ? hit.timeOfImpact : null;
  }

  /**
   * The first fixed surface a segment from `from` to `to` meets (the world, a building's shell or rooms,
   * never a moving body): where, and its normal. Null when the segment is clear.
   */
  surfaceHit(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, excludeBody: RAPIER.RigidBody | null, inside: boolean, skip?: (colliderHandle: number) => boolean): { point: [number, number, number]; normal: [number, number, number] } | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return null;
    const ray = new RAPIER.Ray(from, { x: dx / len, y: dy / len, z: dz / len });
    const filter = groups(Group.all, inside ? Group.all & ~(Group.terrain | Group.exterior) : Group.all);
    // Any surface but the ones the caller skips (creatures): walls, the ground, props, hulls.
    const hit = this.world.castRayAndGetNormal(ray, len, true, undefined, filter, undefined, excludeBody ?? undefined, (c) => !skip?.(c.handle));
    if (!hit) return null;
    const t = hit.timeOfImpact;
    return { point: [from.x + ray.dir.x * t, from.y + ray.dir.y * t, from.z + ray.dir.z * t], normal: [hit.normal.x, hit.normal.y, hit.normal.z] };
  }

  /** The world editor's aim's ray, kept (its own: the other aim ray is another caller's). */
  private readonly editorRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });

  /**
   * The world editor's aim against what stands still (`stillOrWall`, so a shut door is a wall), only the colliders that
   * exist near the anchor: the distance along the ray, the surface's normal and the collider, written into `out`; false
   * when the ray meets nothing within `len`. Indoors the ground and the shells are left out, so a room's own floor and
   * walls answer. The engine wraps the ray and hands its answer back as objects of its own; this makes none.
   */
  aimHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number, inside: boolean, out: { toi: number; nx: number; ny: number; nz: number; handle: number }): boolean {
    if (!(len > 1e-4)) return false;
    const r = this.editorRay;
    r.origin.x = ox;
    r.origin.y = oy;
    r.origin.z = oz;
    r.dir.x = dx;
    r.dir.y = dy;
    r.dir.z = dz;
    const filter = inside ? LOOK_INSIDE : LOOK_OUTSIDE;
    const hit = this.world.castRayAndGetNormal(r, len, true, undefined, filter, undefined, undefined, this.stillOrWall);
    if (!hit) return false;
    out.toi = hit.timeOfImpact;
    out.nx = hit.normal.x;
    out.ny = hit.normal.y;
    out.nz = hit.normal.z;
    out.handle = hit.collider.handle;
    return true;
  }

  /** The rays the room's air casts every frame, kept rather than made per call, and the one predicate both use. */
  private readonly outdoorRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  private readonly segmentRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  private readonly fixedOnly = (c: RAPIER.Collider): boolean => {
    const b = c.parent();
    return !b || b.isFixed();
  };

  /**
   * Whether something fixed outdoors (the ground, a building's shell, a placed object) lies along a
   * ray, for whether a doorway is in the sun: rooms (Group.interior) are left out, since a room can
   * reach outside its shell. Hits closer than `minToi` are ignored, so a ray starting on a wall's
   * face does not count the wall. Nothing that moves ever shades. The engine still wraps the ray's
   * vectors on every cast; this makes no objects of its own.
   */
  outdoorBlocked(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, len: number, minToi = 0.05): boolean {
    const r = this.outdoorRay;
    r.origin.x = from.x + dir.x * minToi;
    r.origin.y = from.y + dir.y * minToi;
    r.origin.z = from.z + dir.z * minToi;
    r.dir.x = dir.x;
    r.dir.y = dir.y;
    r.dir.z = dir.z;
    return this.world.castRay(r, len, true, undefined, groups(Group.all, Group.terrain | Group.exterior), undefined, undefined, this.fixedOnly) !== null;
  }

  /**
   * Whether a fixed collider lies on the segment between two points (never a moving body), for
   * whether a lamp is in sight. With `inside`, the ground and building shells are ignored, as
   * cameraBlock does for a camera inside a building. With `walls` a shut door counts as well
   * (`stillOrWall`): a gunner's line of fire and a lamp's sight ask that way; the doorway test of who
   * can reach whom does not, since a body within a blow's reach of a door is within the door's own
   * radius and the door is opening for it. Makes no objects of its own.
   *
   * `full` is the AI handoff's step 1: the two ends are on different sides of an outer shell -- one in a
   * building and the other out, or in two buildings -- so the line crosses a shell and an indoor caster
   * must test everything, as an outdoor one always has (`acrossShell` in `src/world/aiLedger.ts` says
   * when). The shells are trimeshes built with no inside (`TRIMESH_FLAGS` asks for no orientation), so a
   * ray that starts within a wall's thickness meets the wall's far face where it crosses it, never at
   * nought, and the segment needs no splitting at the doorway's plane. With `full` false this is the
   * test it always was.
   */
  segmentBlocked(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, inside: boolean, walls = false, full = false): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return false;
    const r = this.segmentRay;
    r.origin.x = from.x;
    r.origin.y = from.y;
    r.origin.z = from.z;
    r.dir.x = dx / len;
    r.dir.y = dy / len;
    r.dir.z = dz / len;
    const filter = inside && !full ? groups(Group.all, Group.all & ~(Group.terrain | Group.exterior)) : groups(Group.all, Group.all);
    return this.world.castRay(r, len, true, undefined, filter, undefined, undefined, walls ? this.stillOrWall : this.fixedOnly) !== null;
  }

  /** The cover search's own ray, kept: a search casts a dozen and a half of these and must make nothing. */
  private readonly blockRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });

  /**
   * How far along the segment from a to b the first thing that **stands still** is, or `Infinity`
   * when the segment is clear.
   *
   * It is `cameraBlock`'s own question -- the same fixed-or-bodiless predicate, the same indoor
   * filter -- asked with primitives and answered with a number. Two differences, and both are the
   * reason it exists rather than being a call into that one. `cameraBlock` makes a `RAPIER.Ray` on
   * every call, which is one object a frame for a camera and sixteen per body per search for the
   * cover code; and it takes two point objects, which a caller with nothing but numbers would have
   * to build. Nothing that moves on its own may answer either way, or a body takes cover behind the
   * very creature it is fighting, behind the player, or behind a speeder that is about to drive off.
   * `ground` false leaves the terrain out as well (a flyer that keeps its own line over the ground).
   */
  blockDistance(ax: number, ay: number, az: number, bx: number, by: number, bz: number, inside = false, ground = true): number {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (!(len > 1e-4)) return Infinity;
    const r = this.blockRay;
    r.origin.x = ax;
    r.origin.y = ay;
    r.origin.z = az;
    r.dir.x = dx / len;
    r.dir.y = dy / len;
    r.dir.z = dz / len;
    const filter = inside ? groups(Group.all, Group.all & ~(Group.terrain | Group.exterior)) : groups(Group.all, ground ? Group.all : Group.all & ~Group.terrain);
    const hit = this.world.castRay(r, len, true, undefined, filter, undefined, undefined, this.fixedOnly);
    return hit ? hit.timeOfImpact : Infinity;
  }

  /** The torch's own ray, kept, and the handle of the one more body it looks through (-1: none). */
  private readonly aimRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  private aimSkip = -1;
  private readonly aimPass = (c: RAPIER.Collider): boolean => {
    // Outdoors the ray names no group, so a hull's outline is passed over here, by hand: the light falls on the hull itself.
    if (this.outlines.has(c.handle)) return false;
    if (this.aimSkip < 0) return true;
    const b = c.parent();
    return !b || b.handle !== this.aimSkip;
  };

  /**
   * How far along a ray from a point in a unit direction the first thing a light would land on is,
   * within `len`, or `Infinity` when the ray is clear: anything solid, standing still or moving (a
   * creature in front of the hand torch is lit as a wall is), but never a sensor, never `exclude`'s
   * colliders and never those of the body whose handle is `skip` (what the player rides). It is the
   * hand torch's one ray a frame along the view (`src/player/torch.ts`). Indoors the ground and the
   * buildings' shells are left out, as `cameraBlock` leaves them. Makes no objects of its own.
   */
  aimDistance(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number, inside: boolean, exclude: RAPIER.RigidBody | null, skip = -1): number {
    if (!(len > 1e-4)) return Infinity;
    const r = this.aimRay;
    r.origin.x = ox;
    r.origin.y = oy;
    r.origin.z = oz;
    r.dir.x = dx;
    r.dir.y = dy;
    r.dir.z = dz;
    this.aimSkip = skip;
    const filter = inside ? groups(Group.all, Group.all & ~(Group.terrain | Group.exterior)) : undefined;
    const hit = this.world.castRay(r, len, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, filter, undefined, exclude ?? undefined, this.aimPass);
    this.aimSkip = -1;
    return hit ? hit.timeOfImpact : Infinity;
  }

  /** The step-up's own ray, kept: a body held back at a step casts up to six of these an ask. */
  private readonly standingRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });

  /**
   * The first thing that **stands still** along a ray from a point in a unit direction, within
   * `len`, under the collision filter a body walks with: how far along it, and the upward share of
   * the surface's normal there, written into `out`. False when the ray is clear.
   *
   * It is what a walking mobile's step-up asks (`src/world/mobiles/stepUp.ts`), and it is the cover
   * ray's predicate with the normal added, for the same reason: nothing that moves may answer -- not
   * the body's own capsule the ray starts in, not the creature in front of it, not a corpse -- or a
   * body climbs onto whatever it is walking into. Sensors are left out too, since nobody stands on a
   * trigger. The engine hands its answer back as an object of its own; nothing here makes one.
   */
  standingHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number, filter: number, out: { toi: number; ny: number }): boolean {
    if (!(len > 1e-4)) return false;
    const r = this.standingRay;
    r.origin.x = ox;
    r.origin.y = oy;
    r.origin.z = oz;
    r.dir.x = dx;
    r.dir.y = dy;
    r.dir.z = dz;
    const hit = this.world.castRayAndGetNormal(r, len, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, filter, undefined, undefined, this.fixedOnly);
    if (!hit) return false;
    out.toi = hit.timeOfImpact;
    out.ny = hit.normal.y;
    return true;
  }

  /** A static cylinder, or null for a degenerate one (the physics engine aborts on non-positive or NaN sizes). */
  createStaticCylinder(x: number, y: number, z: number, radius: number, halfHeight: number): RAPIER.Collider | null {
    if (![x, y, z, radius, halfHeight].every(Number.isFinite) || radius <= 0.01 || halfHeight <= 0.01) return null;
    const desc = RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(x, y, z).setFriction(0.6).setCollisionGroups(STILL.any);
    return this.world.createCollider(desc);
  }

  /**
   * One of a planting's own collision shapes (src/world/floraCollision.ts), fixed where it stands: an
   * upright cylinder, a ball, a box turned about Y, or a small mesh, which goes through `cleanTrimesh`
   * and `TRIMESH_FLAGS` as every trimesh does. Null for one the engine would abort on (a size of
   * nothing, a number that is not one, a mesh with no triangle left).
   */
  createStaticPart(p: ColliderPart): RAPIER.Collider | null {
    if (![p.x, p.y, p.z].every(Number.isFinite)) return null;
    let desc: RAPIER.ColliderDesc;
    switch (p.kind) {
      case 'cyl':
        return this.createStaticCylinder(p.x, p.y, p.z, p.r, p.hy);
      case 'ball':
        if (!Number.isFinite(p.r) || p.r <= 0.01) return null;
        desc = RAPIER.ColliderDesc.ball(p.r).setTranslation(p.x, p.y, p.z);
        break;
      case 'box':
        if (![p.hx, p.hy, p.hz, p.qy, p.qw].every(Number.isFinite) || Math.min(p.hx, p.hy, p.hz) <= 0.005) return null;
        desc = RAPIER.ColliderDesc.cuboid(Math.max(0.01, p.hx), Math.max(0.01, p.hy), Math.max(0.01, p.hz))
          .setTranslation(p.x, p.y, p.z)
          .setRotation({ x: 0, y: p.qy, z: 0, w: p.qw });
        break;
      case 'mesh': {
        if (!p.verts || !p.idx || !p.verts.every(Number.isFinite)) return null;
        const clean = cleanTrimesh(p.verts, p.idx);
        if (!clean) return null;
        desc = RAPIER.ColliderDesc.trimesh(clean.vertices, clean.indices, TRIMESH_FLAGS);
        break;
      }
      default:
        return null;
    }
    return this.world.createCollider(desc.setFriction(0.6).setCollisionGroups(STILL.any));
  }

  removeCollider(c: RAPIER.Collider): void {
    this.world.removeCollider(c, false);
  }

  /**
   * Distance straight down to the nearest surface, or null if nothing within maxDist.
   * `filterGroups` narrows what counts (a body inside a building looks for the floor, not the
   * ground under the building): pass `groups(Group.all, Group.all & ~(Group.terrain | Group.exterior))`.
   */
  /**
   * Most callers pass no groups at all, and with none the engine does no group test, so another
   * player's body would be found here however its own groups are set, and so would a corpse, whose
   * colliders are kept out of the living by a contact filter that a ray never reaches, and so would the
   * simple outline round a parked ship. Nobody stands on any of them: all are passed over
   * (`notPeerOrCorpse`; a node test pins this call site by its exact text, so the name and the test
   * move together).
   */
  groundDistance(x: number, y: number, z: number, maxDist: number, exclude?: RAPIER.RigidBody, filterGroups?: number): number | null {
    const ray = new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, maxDist, true, undefined, filterGroups, undefined, exclude, this.notPeerOrCorpse);
    return hit ? hit.timeOfImpact : null;
  }

  private readonly downRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  /**
   * Whether a point is inside something that stands still: a wall, a floor, a rock, a crate.
   *
   * Rapier answers which colliders contain a point, and the first one that is fixed or bodiless is
   * the answer. What moves is stepped over on purpose -- a prop may be put down where somebody is
   * standing, because they will walk away and a wall will not -- and so are the peers and the
   * corpses, for the reason every other query here skips them.
   *
   * The point is a `Vector3` made once and written into: this is asked nine times a frame while a
   * prop is in hand, and nine objects a frame is nine thousand a minute.
   */
  pointInSolid(x: number, y: number, z: number): boolean {
    const p = this.solidPoint;
    p.x = x;
    p.y = y;
    p.z = z;
    let hit = false;
    this.world.intersectionsWithPoint(p, (c) => {
      if (!this.notPeerOrCorpse(c)) return true;
      const body = c.parent();
      if (body && !body.isFixed()) return true;
      hit = true;
      // False stops the walk: the first solid thing is the whole answer.
      return false;
    });
    return hit;
  }

  private readonly solidPoint = { x: 0, y: 0, z: 0 };

  /**
   * Height of the first surface straight down from (x, fromY, z) within maxDist, among colliders the
   * groups and `include` accept, or null. Reuses one ray (the weather's roof grid casts dozens a frame).
   */
  topSurface(x: number, z: number, fromY: number, maxDist: number, filterGroups: number, include: (c: RAPIER.Collider) => boolean): number | null {
    const o = this.downRay.origin;
    o.x = x;
    o.y = fromY;
    o.z = z;
    const hit = this.world.castRay(this.downRay, maxDist, true, undefined, filterGroups, undefined, undefined, include);
    return hit ? fromY - hit.timeOfImpact : null;
  }

  /** The one answer `topHit` hands back, refilled each call: the caller reads it and does not keep it. */
  private readonly downHit = { y: 0, handle: -1 };

  /**
   * The same ray as `topSurface`, but it also says which collider it found, so the caller can ask
   * what that thing is made of (a foot landing on a metal catwalk rather than the sand under it).
   * Null when nothing is within `maxDist`.
   *
   * The result object is reused: read `y` and `handle` at once. Cast with a fixed-or-bodiless
   * predicate for a floor -- from inside a capsule an unfiltered ray finds that capsule and calls
   * its middle the ground.
   */
  topHit(x: number, z: number, fromY: number, maxDist: number, filterGroups: number | undefined, include: (c: RAPIER.Collider) => boolean): { y: number; handle: number } | null {
    const o = this.downRay.origin;
    o.x = x;
    o.y = fromY;
    o.z = z;
    const hit = this.world.castRay(this.downRay, maxDist, true, undefined, filterGroups, undefined, undefined, include);
    if (!hit) return null;
    this.downHit.y = fromY - hit.timeOfImpact;
    this.downHit.handle = hit.collider.handle;
    return this.downHit;
  }
}
