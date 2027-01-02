// Whom the sight is on: whoever a shot fired along the crosshair would meet, as far as the gun in hand reaches, and how far off he is.
//
// The names over heads are picked by another question (`pickPlate` in `src/ui/nameplate.ts`: near by, and a little beside the crosshair
// will do), which is the right one for a name and the wrong one for a sight: a sight that lights up beside a man is a shot missed. So
// this asks the physics along the line itself, by what a bolt flies by, and a gun whose shot falls is asked along the curve it falls in
// as well. Past the couple of hundred metres in which anything solid stands the land is read from its own heights, so a hill out
// there has its metres and hides whoever is behind it.
//
// Two answers, and they differ for a slug alone: `who` is whom the mark rests on, and how far off he is, which is what one reads the
// distance by; `sure` is that the shot itself would land on him, and only then is a sight lit.
//
// Asked `AIM_ASK.hz` times a second and kept between, by the gunner (`bountyHunter.ts`). The engine hands each ray's answer back as
// objects of its own, so it is not asked every frame; nothing else here makes any.
//
// Pure: no three, no rapier, no page, so node runs it (`tools/swg/tests/aimAsk.test.ts`). Whoever asks hands it the world.
import { KeptGround } from '../core/keptRecords.ts';
import type { Living } from './kit';
import { GUN_FRAME } from './gunRules.ts';

export const AIM_ASK = {
  /** Times a second. Ours: often enough that a mark drawn across a man lights on him, and a fraction of what one a frame would cost. */
  hz: 20,
  /** From how far out the land is read from its heights (m), what is solid having answered nearer; the step it is read by; and how far out. */
  land: 120,
  step: 10,
  landMost: 900,
  /** How far under the land the line may run before whoever stands beyond it is hidden (m): the far heights are coarse. */
  under: 3,
  /** A falling shot's curve is asked in straight pieces this long (m), and no further than this. */
  chord: 40,
  curve: 600,
};

/** One straight piece asked about: its start, its way (of length one) and its length; and what it met: how far along it, Infinity for nothing, and who that was. */
export class AimLine {
  ox = 0.5;
  oy = 0.5;
  oz = 0.5;
  dx = 0.5;
  dy = 0.5;
  dz = 0.5;
  len = 0.5;
  far = 0.5;
  who: Living | null = null;
}
/** What it asks: the first thing a shot along a line would meet, and the height of the land at a place (NaN where there is none to read). */
export interface AimWorld {
  meet(line: AimLine): void;
  ground(at: KeptGround): void;
}

export class AimAsk {
  // --- what it is asked with, written first
  /** The eye, and the way it looks (of length one). */
  ox = 0.5;
  oy = 0.5;
  oz = 0.5;
  dx = 0.5;
  dy = 0.5;
  dz = 0.5;
  /** How far the gun reaches (m), how fast its shot goes (m/s, nought for one that lands at once) and how hard it falls (m/s2). */
  reach = 0.5;
  speed = 0.5;
  fall = 0.5;
  /** There is land to read: not in a room, a hull or space. */
  open = false;

  // --- what it answers
  /** Whom the mark is on, or the shot, which for anything but a slug is the same. */
  who: Living | null = null;
  /** And the shot itself would land on him. */
  sure = false;
  /** How far off he is, or else whatever stands or lies there (m); NaN for nothing. */
  far = 0.5;

  private wait = 0.5;
  private readonly q = new AimLine();
  private readonly at = new KeptGround();
  /** Where the line goes under the land, and how far out it is well under it: Infinity for never. */
  private crosses = 0.5;
  private buried = 0.5;

  constructor() {
    this.wait = 0;
    this.rest();
  }

  /** Nobody is asking: no gun in the hands, or nobody on foot. The next to ask is answered at once. */
  rest(): void {
    this.who = null;
    this.sure = false;
    this.far = Number.NaN;
    this.wait = 0;
  }

  /** A frame gone: whether it is time to ask again. Whoever has died since is nobody. */
  due(): boolean {
    if (this.who?.dead) {
      this.who = null;
      this.sure = false;
    }
    this.wait -= GUN_FRAME.dt;
    if (this.wait > 0) return false;
    this.wait = 1 / Math.max(1, AIM_ASK.hz);
    return true;
  }

  ask(world: AimWorld): void {
    const q = this.q;
    q.ox = this.ox;
    q.oy = this.oy;
    q.oz = this.oz;
    q.dx = this.dx;
    q.dy = this.dy;
    q.dz = this.dz;
    q.len = this.reach;
    this.who = null;
    this.sure = false;
    this.far = Number.NaN;
    this.meet(world);
    let far = q.far;
    let who = q.who;
    if (this.open && far > AIM_ASK.land) {
      this.land(world, Math.min(far, this.reach, AIM_ASK.landMost));
      // A man shows over the land where his feet are not seen, and the far heights are coarse: only what is well over the line hides him.
      if (who && this.buried < far) who = null;
      if (!who && this.crosses < far) far = this.crosses;
    }
    if (far < Infinity) this.far = far;
    this.who = who;
    this.sure = who !== null;
    if (this.fall > 0 && this.speed > 0) this.curve(world);
  }

  private meet(world: AimWorld): void {
    const q = this.q;
    q.far = Infinity;
    q.who = null;
    world.meet(q);
  }

  /** The line against the land's own heights, from where nothing solid answers out to `most`. */
  private land(world: AimWorld, most: number): void {
    const { at, ox, oy, oz, dx, dy, dz } = this;
    const { step, under } = AIM_ASK;
    this.crosses = this.buried = Infinity;
    for (let d = AIM_ASK.land; d < most; d += step) {
      at.x = ox + dx * d;
      at.z = oz + dz * d;
      world.ground(at);
      // (Nothing to read there: nothing said of it.)
      const over = at.y - (oy + dy * d);
      if (!(over > 0)) continue;
      if (this.crosses === Infinity) {
        // Halved down to where it goes under.
        let a = d - step, b = d;
        for (let i = 0; i < 4; i++) {
          const m = (a + b) / 2;
          at.x = ox + dx * m;
          at.z = oz + dz * m;
          world.ground(at);
          if (at.y > oy + dy * m) b = m;
          else a = m;
        }
        this.crosses = b;
      }
      if (over > under) {
        this.buried = d;
        return;
      }
    }
  }

  /** The curve a falling shot goes in, a piece at a time: whoever it meets is who the shot is on, and lit; and if it meets none it is on nobody, whomever the mark rests on. */
  private curve(world: AimWorld): void {
    const q = this.q;
    const { ox, oy, oz, dx, dy, dz, speed, fall, at } = this;
    this.sure = false;
    const long = AIM_ASK.chord;
    const n = Math.ceil(Math.min(this.reach, AIM_ASK.curve) / long);
    const t = long / speed;
    for (let i = 0; i < n; i++) {
      const s = i * t, e = s + t;
      const x = dx * speed * t, z = dz * speed * t;
      const y = dy * speed * t - 0.5 * fall * (e * e - s * s);
      const len = Math.sqrt(x * x + y * y + z * z);
      q.ox = ox + dx * speed * s;
      q.oy = oy + dy * speed * s - 0.5 * fall * s * s;
      q.oz = oz + dz * speed * s;
      q.dx = x / len;
      q.dy = y / len;
      q.dz = z / len;
      q.len = len;
      this.meet(world);
      if (q.far < Infinity) {
        if (!q.who) return;
        this.who = q.who;
        this.sure = true;
        this.far = i * long + q.far;
        return;
      }
      if (!this.open || (i + 1) * long < AIM_ASK.land) continue;
      at.x = q.ox + x;
      at.z = q.oz + z;
      world.ground(at);
      if (at.y > q.oy + y + AIM_ASK.under) return;
    }
  }
}
