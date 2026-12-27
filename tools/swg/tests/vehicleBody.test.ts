// What a vehicle looks like, by the client's own mount tables (tools/swg/vehicleBody.mjs), the stamp that says a gallery
// was converted by them, and how a jetpack stands: on the ground with nobody in it, by its wearer's legs with somebody
// (`Vehicle.wear`). The tables and files are TEST ones, made here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GALLERY_BODY_FORMAT, galleryBodyStatus, inTheCoatOf, vehicleBody } from '../vehicleBody.mjs';
import { RAPIER } from '../../../src/core/physics.ts';
import { HULL_RULE, tuneHull } from '../../../src/vehicles/hullRule.ts';
import { chunk, encode, form, W, type Node } from './iffWriter.ts';
import { inside, PUSH, quiet, way, Yard } from './hullYard.ts';
import { SETTLE_LEAST, Vehicle, specFor } from '../../../src/vehicles/vehicle.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const iff = (n: Node): Buffer => Buffer.from(encode(n));

// ---- the bodies ---------------------------------------------------------------------------------
{
  const datatable = (columns: string[], rows: string[][]): Buffer => {
    const cols = new W().i32(columns.length);
    for (const c of columns) cols.str(c);
    const type = new W();
    for (const _ of columns) type.str('s');
    const body = new W().i32(rows.length);
    for (const r of rows) for (const v of r) body.str(v);
    return iff(form('DTII', form('0001', chunk('COLS', cols.bytes()), chunk('TYPE', type.bytes()), chunk('ROWS', body.bytes()))));
  };
  const sat = (skeleton: string, meshes: string[], lat: string | null): Buffer =>
    iff(form('SMAT', form('0003',
      chunk('INFO', new W().i32(meshes.length).i32(1).u8(0).bytes()),
      chunk('MSGN', meshes.reduce((w, m) => w.str(m), new W()).bytes()),
      chunk('SKTI', new W().str(`appearance/skeleton/${skeleton}`).str('').bytes()),
      ...(lat ? [chunk('LATX', new W().i16(1).str(`appearance/skeleton/${skeleton}`).str(`appearance/lat/${lat}`).bytes())] : []))));
  const files: Record<string, Buffer> = {
    'datatables/mount/logical_saddle_name_map.iff': datatable(['sat_name', 'logical_saddle_name'], [
      ['appearance/pv_test_bike.sat', 'lookup/bike'],
      ['appearance/pv_test_pack.sat', 'lookup/pack'],
      ['appearance/pv_test_team_bike.sat', 'lookup/team'],
      ['appearance/pv_test_walker_plain.sat', 'lookup/plain'],
      ['appearance/pv_test_walker_painted.sat', 'lookup/painted'],
      ['appearance/pv_test_crawler.sat', 'lookup/crawler'],
      ['appearance/pv_test_gone.sat', 'lookup/gone'],
      ['appearance/pv_snowspeeder.sat', 'lookup/snow'],
    ]),
    'datatables/mount/saddle_appearance_map.iff': datatable(['logical_saddle_name', 'saddle_appearance_name', 'client_data_filename'], [
      ['lookup/bike', 'appearance/test_bike.apt', 'clientdata/bike.iff'],
      ['lookup/pack', 'appearance/pack_of_another_name.apt', 'clientdata/pack.iff'],
      ['lookup/team', 'appearance/team_bike_s02.apt', 'clientdata/bike.iff'],
      ['lookup/plain', 'appearance/test_walker_plain.apt', 'clientdata/walker.iff'],
      ['lookup/painted', 'appearance/pv_test_walker_painted.sat', 'clientdata/walker.iff'],
      ['lookup/crawler', 'appearance/pv_test_crawler.sat', 'clientdata/walker.iff'],
      ['lookup/gone', 'appearance/test_gone.apt', 'clientdata/gone.iff'],
      ['lookup/snow', 'appearance/pv_snowspeeder.sat', 'clientdata/snow.iff'],
    ]),
    // The jetpack's stand-in: a box on two joints with an animation table of its own.
    'appearance/pv_test_pack.sat': sat('two_joints.skt', ['appearance/mesh/box.lmg'], 'pack.lat'),
    'appearance/pv_test_team_bike.sat': sat('two_joints.skt', ['appearance/mesh/box.lmg'], 'monstrosity.lat'),
    'appearance/test_bike.apt': Buffer.from('b'),
    'appearance/team_bike.apt': Buffer.from('not this one'),
    'appearance/team_bike_s02.apt': Buffer.from('t'),
    'appearance/pack_of_another_name.apt': Buffer.from('p'),
    // The plain walker: the still model its row names was never made, and neither was the appearance its template names.
    'appearance/test_walker_plain.sat': sat('walker.skt', ['appearance/mesh/plain.lmg'], null),
    'appearance/pv_test_walker_painted.sat': sat('walker.skt', ['appearance/mesh/painted.lmg'], 'walker.lat'),
    'appearance/pv_test_crawler.sat': sat('crawler.skt', ['appearance/mesh/crawler.lmg'], 'crawler.lat'),
    'appearance/mesh/plain.lmg': Buffer.from('plain mesh'),
    'appearance/mesh/painted.lmg': Buffer.from('painted mesh'),
    'appearance/snowspeeder.apt': Buffer.from('still'),
    'appearance/pv_snowspeeder.sat': sat('two_joints.skt', ['appearance/mesh/snow.lmg'], 'monstrosity.lat'),
    'appearance/pv_test_alone.sat': sat('alone.skt', ['appearance/mesh/alone.lmg'], 'alone.lat'),
  };
  const vfs = { has: (p: string) => p in files, read: (p: string) => files[p], list: () => [] as string[] };

  ok(vehicleBody(vfs, 'appearance/pv_test_bike.sat')?.appearance === 'appearance/test_bike.apt', 'a vehicle shows the body its row names, though its template names a stand-in the archives do not even hold');
  ok(vehicleBody(vfs, 'appearance\\pv_test_pack.sat')?.appearance === 'appearance/pack_of_another_name.apt', 'a jetpack does too, whatever the slashes, though its stand-in walks with a table of its own and its body has another name');
  ok(vehicleBody(vfs, 'appearance/pv_test_team_bike.sat')?.appearance === 'appearance/team_bike_s02.apt', "and one whose own name finds another model gets the row's, not the name's");
  const plain = vehicleBody(vfs, 'appearance/pv_test_walker_plain.sat');
  ok(plain?.appearance === 'appearance/test_walker_plain.sat' && plain.walksAs === 'appearance/pv_test_walker_painted.sat', "a walker whose row names a still model nobody made is its skeletal model of that name, and walks as the one that shares its client data and skeleton, not as another skeleton's");
  ok(vehicleBody(vfs, 'appearance/pv_test_walker_painted.sat')?.walksAs === null, 'one with a table of its own walks as itself');
  ok(vehicleBody(vfs, 'appearance/pv_test_gone.sat') === null, 'one whose body is nowhere in the archives has none, and is passed over');
  ok(vehicleBody(vfs, 'appearance/pv_test_alone.sat')?.appearance === 'appearance/pv_test_alone.sat' && vehicleBody(vfs, 'appearance/pv_no_such.sat') === null, 'one the tables lack shows itself, or nothing where it is not there');
  ok(vehicleBody(vfs, 'appearance/pv_snowspeeder.sat')?.appearance === 'appearance/snowspeeder.apt', 'the snowspeeder keeps its still model');
  {
    const { 'appearance/snowspeeder.apt': _gone, ...rest } = files;
    ok(vehicleBody({ ...vfs, has: (p: string) => p in rest }, 'appearance/pv_snowspeeder.sat')?.appearance === 'appearance/pv_snowspeeder.sat', "and is what its row names where that is not there");
  }
  const coat = inTheCoatOf(vfs, 'appearance/test_walker_plain.sat', 'appearance/pv_test_walker_painted.sat')!;
  ok(coat.read('appearance/mesh/painted.lmg').toString() === 'plain mesh' && coat.read('appearance\\mesh\\painted.lmg').toString() === 'plain mesh' && coat.has('appearance/mesh/painted.lmg') && vfs.read('appearance/mesh/painted.lmg').toString() === 'painted mesh', "read as its twin, the twin's mesh is its own, and the archives themselves are not changed");
  {
    const level = (n: number) => `appearance/mesh/walker_at_rt_reg_l${n}.mgn`;
    const torn = inTheCoatOf({ ...vfs, has: (p: string) => p in files || /walker_at_rt_reg_l\d/.test(p) }, 'appearance/test_walker_plain.sat', 'appearance/pv_test_walker_painted.sat')!;
    ok(!torn.has(level(0)) && !torn.has(level(1)) && torn.has(level(2)) && torn.has(level(3)), "the plain AT-RT's two torn levels are passed over, so the finest whole one is what walks");
  }
  ok(inTheCoatOf(vfs, 'appearance/pv_no_such.sat', 'appearance/pv_test_walker_painted.sat') === null, 'nothing is read as anything where the two are not made alike');
}

// ---- the stamp ----------------------------------------------------------------------------------
{
  const index = { sections: [{ id: 'vehicles', items: [{}] }] };
  ok(galleryBodyStatus({}, index).stale && /jetpacks/.test(galleryBodyStatus({}, index).why), 'a gallery converted before says so, and why');
  ok(!galleryBodyStatus({ bodyFormat: GALLERY_BODY_FORMAT }, index).stale && !galleryBodyStatus({}, { sections: [] }).stale && !galleryBodyStatus(null, null).stale, 'one converted since is asked for nothing, nor is one with no vehicles, nor none');
  const cli = readFileSync(new URL('../cli.mjs', import.meta.url), 'utf8');
  ok(cli.includes('const body = own ? vehicleBody(vfs, own) : null;') && cli.includes('convertSat(coat ?? vfs, sat, ') && cli.includes('bodyFormat: galleryBody') && cli.includes("galleryBodyStatus(gallery, readJson(join(dir, 'gallery/gallery.json')))"), 'and the gallery command asks the tables, writes the stamp, and status reads it');
}

// ---- a jetpack, worn and not --------------------------------------------------------------------
await RAPIER.init();
{
  const HALF = [0.25, 0.3, 0.25] as const;
  /** A pack of our own: one box half a metre across, its underside at nought, its wearer's feet 1.2 m under that and their head as high as its top. */
  const pack = (yard: Yard, y = 0.15): Vehicle => {
    const model = new THREE.Group();
    const g = new THREE.BoxGeometry(HALF[0] * 2, HALF[1] * 2, HALF[2] * 2);
    g.translate(0, HALF[1], 0);
    model.add(new THREE.Mesh(g));
    const spec = specFor('flyer', 'jetpack', 'a pack', { min: [-HALF[0], 0, -HALF[2]], max: [HALF[0], HALF[1] * 2, HALF[2]] }, { hoverCar: false });
    spec.worn = { feet: -1.2, head: 0.6, middle: [0, 0.2] };
    spec.hover = SETTLE_LEAST;
    spec.fly = { ...spec.fly!, floor: 0 };
    const v = quiet(() => new Vehicle(spec, model, yard.physics, yard.scene, 0, y, 0, 0));
    yard.vehicles.push(v);
    return v;
  };
  const person = new THREE.Group();
  const big = new THREE.Group();
  big.scale.setScalar(1.2);
  way('new');
  const n = (x: number) => x.toFixed(2);

  const yard = new Yard();
  const v = pack(yard);
  yard.run(1);
  ok(Math.abs(v.pos.y) < 0.05, `with nobody in it a pack lies on the ground (${n(v.pos.y)} m over it)`);
  const parts = inside(v).solids.length;
  v.wear(null);
  ok(inside(v).solids.length === parts, 'told so again it does nothing');

  v.wear(person);
  ok(Math.abs(v.pos.y - 0) < 0.05 && Math.abs(v.body.translation().y - (1.2 + HULL_RULE.packFeet)) < 0.06, `taken, it goes up onto the back at once: ${n(v.body.translation().y)} m, the feet ${n(v.body.translation().y - 1.2)} m over the ground`);
  yard.run(2);
  ok(Math.abs(v.pos.y - 1.2 - HULL_RULE.packFeet) < 0.08, `and stays there with no key held, and with no pilot's hand on it at all (a panel open): ${n(v.pos.y)} m`);
  ok(inside(v).solids.length === parts + 1 && v.hp === v.maxHp, "its wearer's body is one more part of what meets walls, and nothing was hurt by it");
  v.wear(big);
  yard.run(1);
  ok(Math.abs(v.pos.y - 1.44 - HULL_RULE.packFeet) < 0.08, `somebody a fifth taller hangs a fifth lower under it: ${n(v.pos.y)} m`);
  v.wear(person);
  {
    const was = HULL_RULE.packFeet;
    tuneHull({ packFeet: 1 });
    v.wear(person);
    yard.run(1);
    ok(Math.abs(v.pos.y - 2.2) < 0.08, `the slider reaches the one that is worn: feet at a metre stand it at ${n(v.pos.y)} m`);
    tuneHull({ packFeet: was });
    v.wear(person);
    yard.run(1);
    ok(Math.abs(v.pos.y - 1.2 - was) < 0.08, 'and back');
  }

  // Up and away, and left in the air.
  yard.run(1.5, { ...PUSH, throttle: 0, up: true });
  ok(v.pos.y > 10, `it climbs (${n(v.pos.y)} m)`);
  v.wear(null);
  const from = v.body.translation().y;
  yard.step(null);
  ok(Math.abs(v.body.translation().y - from) < 0.5, 'let go of in the air it does not jump');
  yard.run(6);
  ok(Math.abs(v.pos.y) < 0.06 && v.hp === v.maxHp, `it comes down to the ground by itself and lies there unhurt (${n(v.pos.y)} m, ${v.hp} of ${v.maxHp})`);
  v.wear(person);
  v.wear(null);
  yard.run(0.5);
  ok(Math.abs(v.pos.y) < 0.06, 'taken and put down again it lies on the ground');
  yard.free();

  // Over a roof, the legs do not go through it; under nobody, they are not there.
  {
    const y2 = new Yard();
    y2.deck(4, -6, 6, 8, 30);
    const p = pack(y2);
    y2.run(0.5);
    p.wear(person);
    y2.run(0.3, { ...PUSH, throttle: 0, up: true });
    let least = Infinity;
    // Let down onto a deck four metres up with half a metre less than its wearer's legs under it: it is held up by them, where the
    // pack alone would come to rest with its underside on the deck.
    p.body.setTranslation({ x: 0, y: 6, z: 18 }, true);
    (p as unknown as { altitude: number }).altitude = 4.6;
    y2.run(3, { ...PUSH, throttle: 0 }, p, () => {
      least = Math.min(least, p.pos.y - 1.2);
    });
    ok(least > 3.9 && least < 4.1 && p.hp === p.maxHp, `sunk onto a roof the wearer's feet stand on it and do not go through (never under ${n(least)} m, the roof at 4)`);
    const legs = inside(p).solids.at(-1)!;
    ok(legs.isEnabled() && !p.colliderHandles.includes(legs.handle), "the wearer's body is never whose hull a shot strikes");
    p.wear(null);
    ok(!legs.isEnabled() && !inside(p).solids.includes(legs) && !inside(p).ownHull.includes(legs), 'and is gone with the wearer');
    y2.free();
  }

  // Everything else takes no notice.
  {
    const y3 = new Yard();
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4).translate(0, 0.5, 0)));
    const spec = specFor('flyer', 'xj6', 'a car', { min: [-1, 0, -2], max: [1, 1, 2] }, { hoverCar: false });
    const c = quiet(() => new Vehicle(spec, model, y3.physics, y3.scene, 0, 0.5, 0, 0));
    y3.vehicles.push(c);
    y3.run(0.5);
    const before = JSON.stringify([spec.hover, spec.fly, c.body.translation(), inside(c).solids.length]);
    c.wear(person);
    ok(JSON.stringify([spec.hover, spec.fly, c.body.translation(), inside(c).solids.length]) === before, 'a vehicle that is no pack is not changed by being ridden');
    y3.free();
  }
}
console.log(`${checks} checks passed`);
