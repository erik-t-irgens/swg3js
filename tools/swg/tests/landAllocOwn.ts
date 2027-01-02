// The map's own read of the ground as the game hands it over, for `landAlloc.test.ts`: a real world's terrain with the near ground's
// blocks made, a far tile's grid beyond them and nothing beyond that, read a few hundred points a frame by `HoloLand`. Not a test itself.
//
// Run: node --expose-gc --allow-natives-syntax tools/swg/tests/landAllocOwn.ts <tiles|bake|lake> [profile]
import { HorizonField } from '../../../src/world/horizon/horizonField.ts';
import { HoloLand } from '../../../src/ui/holo/holoLand.ts';
import { Terrain } from '../../../src/world/terrain.ts';
import { tell } from './allocLoop.ts';
import { KeptGround } from '../../../src/core/keptRecords.ts';
import { bakedWorlds, loadBaked } from './horizonWorld.ts';

// (`lake`: the water's surface in and about the widest lake of a world that has one.)
const LAKE = process.argv[2] === 'lake';
const w = (await loadBaked(LAKE ? 'talus' : bakedWorlds()[0]))!;
const swg = w.swg;
const at = { x: 37, z: -51 };
for (let x = -260; x <= 260; x += 24) for (let z = -260; z <= 260; z += 24) swg.heightAt(at.x + x, at.z + z);
const sh = swg.groundShift;
for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i !== 2 || j !== 2) swg.farGrid(i * 512 + sh.x, j * 512 + sh.z, 512, 32, true);
if (process.argv[2] === 'bake') {
  const field = new HorizonField(w.name, w.centre, swg.groundShift);
  Object.assign(field as unknown as Record<string, unknown>, { header: w.header, fineH: w.fine, coarseH: w.coarse });
  swg.horizon = field;
}
if (LAKE) {
  const q = new KeptGround();
  const lake = swg.waterTables.reduce((a, b) => (b.maxX - b.minX > a.maxX - a.minX ? b : a));
  let n = 0;
  let wet = 0;
  await tell(
    () => {
      for (let i = 0; i < 400; i++) {
        n = (n + 7919) % 1_000_003;
        q.x = lake.minX - 9.5 + ((lake.maxX - lake.minX + 19) * (n % 997)) / 997;
        q.z = lake.minZ - 9.5 + ((lake.maxZ - lake.minZ + 19) * (n % 1009)) / 1009;
        swg.waterInto(q);
        if (q.y === lake.height) wet++;
      }
    },
    () => ({ read: wet, whole: 1000 }),
    4000,
  );
}
const land = new HoloLand();
// Through as many hands as in the game (the display's own, the world's, the terrain's): with fewer the compiler builds in what it does not there.
const terrain = Object.assign(Object.create(Terrain.prototype) as Terrain, { swg, dem: null });
class World {
  readonly terrain = terrain;
  groundInto(q: { x: number; z: number; y: number }): void {
    this.terrain.cachedInto(q, 512, 32);
  }
}
const world = new World();
const ground = (q: { x: number; z: number; y: number }): void => world.groundInto(q);
const SPANS = [180, 420, 900];
let k = 0;
let read = 0;
land.dt = 1 / 60;
await tell(
  () => {
    k++;
    // Never done with: a wider or a narrower square each time one is whole.
    const was = land.version;
    land.from(at.x + (k % 400) * 0.3, at.z, SPANS[was % 3]).step(ground, null);
    if (land.version !== was) read++;
  },
  () => ({ read, whole: Math.round(land.whole * 1000) }),
  4000,
);
