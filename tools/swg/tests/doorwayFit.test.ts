// A building's ways out show what lies on the other side through their openings and nowhere else (`src/world/doorwayFit.ts`, `PortalRenderer`).
//   1. a made-up hall whose frame stands a hand's breadth behind its doorway's polygon, seen from the street, and a made-up bar whose own
//      frame stands so from the room: what the renderer draws for the doorway covers the opening from near and far, straight and aslant, and
//      no longer the frame; drawn by the file's polygon, as it was, it covers the frame too;
//   2. what is asked of a model: nothing where nothing stands close behind, a wall's back or an invisible piece counts for nothing, a wall a
//      metre behind is the building's next wall, and a doorway a box would cost its opening is left as it is; and it is asked in small pieces;
//   3. the box itself: closed but for its mouth, seen from its inside alone; and a doorway of several panes, a freighter's nose;
//   4. the renderer: which of a doorway's shapes an eye is given, in the street, in the room and on the wrong side of the plane;
//   5. a room far from its building's own origin is found (`roomReachOf`);
//   6. what stands in a room that shows through none of its building's ways out, for an eye in the street (`PortalRenderer.roomUnseen`);
//   7. one opening for the drawing, the walking, the flying and the camera: a polygon cut to it in the pack's record, panes crossed by their own
//      planes, and a way out in the middle of its room that no camera passes;
//   8. the real packs, where they are converted: the city halls, the cantinas, Nym's stronghold, Echo Base's hangar and the houses with a ship's or a
//      tower's windows, before and after.
//
// Run: node tools/swg/tests/doorwayFit.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { cutDoorways, DOORWAY_CUTS, doorwayShape, fitDoorways, isBent, SHUT_INSIDE, SHUT_STREET, standsBefore, STREET_SIDE, type DoorwayFit, type DoorwayModel } from '../../../src/world/doorwayFit.ts';
import { PortalRenderer } from '../../../src/world/portalRender.ts';
import { PortalVisibility, walkCameraCell } from '../../../src/world/portalVis.ts';
import { buildingWithRoomIn, roomReachOf } from '../../../src/world/roomOf.ts';
import { makeStreamer } from './streamHarness.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type V = [number, number, number];
type Piece = DoorwayModel['primitives'][number];
type Way = DoorwayModel['portals'][number] & { d: number; bent?: true; passable: boolean };
type Model = { primitives: Piece[]; portals: Way[]; def: { id?: string; cells?: { index: number; bounds: { min: V; max: V } }[] }; doorways: DoorwayFit | null };

/** Upright walls facing `to` along z (1 or -1), each as x0, x1, y0, y1, z. */
function walls(cell: number, to: number, list: number[][], o: { both?: boolean; clear?: boolean; hidden?: boolean; holes?: boolean } = {}): Piece {
  const at: number[] = [];
  for (const [x0, x1, y0, y1, z] of list) {
    const q: V[] = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    for (const k of to > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) at.push(...q[k]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  const material = new THREE.MeshBasicMaterial({ side: o.both ? THREE.DoubleSide : THREE.FrontSide });
  material.transparent = o.clear === true;
  if (o.hidden) material.userData.invisible = true;
  if (o.holes) material.alphaTest = 0.5;
  return { geometry, material, cell };
}
/** A doorway as `AssetPack.model` makes it of a file's corners and triangles. */
function wayOf(v: readonly (readonly number[])[], i: number[], links: Way['links']): Way {
  const verts = v.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const normal = new THREE.Vector3().subVectors(verts[i[1]], verts[i[0]]).cross(new THREE.Vector3().subVectors(verts[i[2]], verts[i[0]])).normalize();
  const own: Way = { verts, indices: i, normal, d: normal.dot(verts[i[0]]), links, passable: true };
  if (isBent(own)) own.bent = true;
  return own;
}
/** One in the plane z = `z`, its normal into the room (toward -z): the street lies at +z. */
const way = (x0: number, x1: number, y0: number, y1: number, z: number, room = 1): Way => wayOf([[x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]], [0, 1, 2, 0, 2, 3], [{ from: 0, to: room }, { from: room, to: 0 }]);
/** The whole of `fitDoorways`, and how many times it paused. */
let pauses = 0;
function fitOf(model: DoorwayModel): DoorwayFit | null {
  const work = fitDoorways(model);
  for (pauses = 0; ; pauses++) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
const fitted = (primitives: Piece[], portals: Way[]): Model => ({ primitives, portals, def: {}, doorways: fitOf({ primitives, portals }) });

/** What the renderer hands the card for a building's ways out, for an eye there: its own code, over a building standing anywhere at x > 0 (its view, which no camera has set here, holds that half of the world). */
function drawn(model: Model, matrix: THREE.Matrix4, eye: THREE.Vector3, within: boolean): THREE.Mesh[] {
  const r = Object.create(PortalRenderer.prototype) as Record<string, unknown>;
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  Object.assign(r, { portalMeshes: new WeakMap(), portalMat: mat, boxMat: Object.assign(mat.clone(), { side: THREE.FrontSide }), vis: new PortalVisibility(), exitList: [] });
  const e = matrix.elements;
  const b = { model, matrix, inverse: matrix.clone().invert(), x: e[12], z: e[14], radius: 900, roomReach: 900 };
  const n = (r as { exitPortals: (b: unknown, c: unknown, within: boolean) => number }).exitPortals(b, { position: eye }, within);
  return (r.exitList as THREE.Mesh[]).slice(0, n);
}

/** Every triangle of these pieces as one mesh's nearest hit along a look, each face as the card draws it. */
const ray = new THREE.Raycaster();
const nearest = (meshes: THREE.Mesh[], o: THREE.Vector3, d: THREE.Vector3): number => {
  ray.set(o, d);
  let best = Infinity;
  for (const m of meshes) for (const h of ray.intersectObject(m, false)) if (h.distance < best) best = h.distance;
  return best;
};
const meshOf = (p: Piece, matrix: THREE.Matrix4): THREE.Mesh => {
  const m = new THREE.Mesh(p.geometry, p.material);
  m.matrixAutoUpdate = false;
  m.matrix.copy(matrix);
  m.matrixWorld.copy(matrix);
  return m;
};

/**
 * Looks at doorway `k` from near and far, straight and aslant, and what the card shows of them: `over`, the far side painted over a wall or
 * frame of the eye's own side that stands before it; `lost`, an open look that no longer shows the far side. Shares of the looks that pass the polygon.
 */
function looks(model: Model, k: number, within: boolean, n = 24): { over: number; lost: number } {
  const matrix = new THREE.Matrix4().makeRotationY(0.6).setPosition(900, 2, -4);
  const P = model.portals[k];
  const side = within ? -STREET_SIDE : STREET_SIDE;
  const room = P.links[0].from || P.links[0].to;
  const mine = model.primitives.filter((p) => (within ? p.cell === room : p.cell === 0) && !p.material.transparent && !p.material.userData.invisible).map((p) => meshOf(p, matrix));
  const far = model.primitives.filter((p) => (within ? p.cell === 0 : p.cell > 0) && !p.material.transparent && !p.material.userData.invisible).map((p) => meshOf(p, matrix));
  const own = { portals: [P], primitives: [], def: {}, doorways: null } as Model;
  const mid = new THREE.Vector3();
  for (const v of P.verts) mid.addScaledVector(v, 1 / P.verts.length);
  const size = Math.max(...P.verts.map((v) => v.distanceTo(mid)));
  const u = new THREE.Vector3(P.normal.z, 0, -P.normal.x).normalize();
  const w = new THREE.Vector3().crossVectors(P.normal, u);
  let all = 0;
  let over = 0;
  let lost = 0;
  const q = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (const [out, aside, up] of [[2, 0, 0.1], [2, 1.5, 0.2], [2, -1.5, 0.2], [5, 2, 0.5], [0.25, 0, 0], [0.25, 0.5, 0], [0.25, -0.5, 0]]) {
    // (Close before the middle of a nose is inside it.)
    if (P.bent && out < 1) continue;
    const eye = mid.clone().addScaledVector(P.normal, side * size * out).addScaledVector(u, size * aside);
    eye.y += size * up;
    eye.applyMatrix4(matrix);
    const now = drawn({ ...model, portals: [P], doorways: model.doorways && { street: model.doorways.street.slice(k, k + 1), room: model.doorways.room.slice(k, k + 1), shut: model.doorways.shut.slice(k, k + 1) } }, matrix, eye, within);
    const plain = drawn(own, matrix, eye, within);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        q.copy(mid).addScaledVector(u, (((i + 0.5) / n) * 2 - 1) * size).addScaledVector(w, (((j + 0.5) / n) * 2 - 1) * size).applyMatrix4(matrix);
        d.copy(q).sub(eye).normalize();
        const p = nearest(plain, eye, d);
        if (p === Infinity) continue;
        const wall = nearest(mine, eye, d);
        if (wall < p - 2e-3) continue;
        all++;
        const shown = nearest(now, eye, d) < wall;
        const beyond = nearest(far, eye, d);
        if (wall < beyond) {
          if (wall < Infinity && shown) over++;
        } else if (!shown && beyond < wall - 0.01) lost++;
      }
  }
  return { over: (100 * over) / all, lost: (100 * lost) / all };
}
const as = (m: Model): Model => ({ ...m, doorways: null });
/** A streamer whose buildings are put in by hand, for its own answers about the rooms. */
const { stream, s: inner } = await makeStreamer([]);

// ------------------------------------------------------------------------------------------------ 1. a hall and a bar
// The street at +z. The hall's polygon is 8 m by 4 in the plane z = 0, flush with the face of its wall; its frame, `z` from there, is open from -3 to 3 and up to 3.
const frame = (z: number): number[][] => [[-12, -4, 0, 6, 0], [4, 12, 0, 6, 0], [-4, 4, 4, 6, 0], [-4, -3, 0, 4, z], [3, 4, 0, 4, z], [-3, 3, 3, 4, z]];
const inside = (cell: number): Piece => walls(cell, 1, [[-6, 6, 0, 4.5, -8]]);
const hall = fitted([walls(0, 1, frame(-0.14)), inside(1)], [way(-4, 4, 0, 4, 0)]);
{
  const was = looks(as(hall), 0, false);
  const now = looks(hall, 0, false);
  ok(was.over > 10 && now.over === 0 && now.lost === 0, `the room is seen through the hall's opening and not over its frame (${was.over.toFixed(0)} % of the doorway before, ${now.over.toFixed(0)} now, none of the opening lost)`);
  ok(Math.abs(hall.doorways!.street[0] - 0.17) < 0.005 && hall.doorways!.room[0] === 0, 'the box is as deep as the frame stands behind, and no more; from the room, where nothing stands in the way, the polygon is as it was');
  // The bar: the room's own frame stands a quarter of a metre outside the polygon, toward the street.
  const bar = fitted([walls(1, -1, frame(0.25)), walls(0, 1, [[-40, 40, -1, 20, 60]])], [way(-4, 4, 0, 4, 0)]);
  const from = looks(as(bar), 0, true);
  const then = looks(bar, 0, true);
  ok(from.over > 10 && then.over === 0 && then.lost === 0 && bar.doorways!.street[0] === 0, `and the street through the bar's door and not round its frame (${from.over.toFixed(0)} % before, ${then.over.toFixed(0)} now)`);
}

// ------------------------------------------------------------------------------------------------ 2. what is asked
{
  const none = (p: Piece[], what: string): void => ok(fitOf({ primitives: p, portals: [way(-4, 4, 0, 4, 0)] }) === null, what);
  none([walls(0, 1, [[-12, -4.1, 0, 6, -0.14], [4.1, 12, 0, 6, -0.14], [-4.1, 4.1, 4.1, 6, -0.14]]), inside(1)], 'a wall open as far as the polygon reaches asks for nothing');
  none([walls(0, -1, frame(-0.14)), inside(1)], 'nor does a wall that shows the eye its back alone, which is not drawn');
  none([walls(0, 1, frame(-0.14), { hidden: true }), walls(0, 1, frame(-0.14), { clear: true }), inside(1)], 'nor an invisible piece, nor glass');
  none([walls(0, 1, frame(-1.2)), inside(1)], "nor one a metre and more behind, which is the building's next wall");
  none([walls(0, 1, [[-4, 4, 0, 4, -0.14]]), walls(1, 1, [[-4, 4, 0, 4, -0.02]])], 'nor one behind the room itself, which a box would show in its stead');
  ok(fitOf({ primitives: [walls(0, 1, frame(-0.14)), inside(1)], portals: [way(-4, 4, 0, 4, 0)] }) !== null && pauses > 20, `one doorway is asked in ${pauses} pieces`);
  const pack = readFileSync(new URL('../../../src/world/assetPack.ts', import.meta.url), 'utf8').replace(/\r/g, '');
  ok(/const fitting = fitDoorways\(\{ primitives, portals \}\);\n\s*let fitted = fitting\.next\(\);\n\s*for \(let since = performance\.now\(\); !fitted\.done; fitted = fitting\.next\(\)\)\n\s*if \(performance\.now\(\) - since > FIT_SLICE_MS\) \{\n\s*await browserBreath\(\);/.test(pack), 'and a model as it loads lets a frame through between them');
  const sliver = [[-12, -3.96, 0, 6, 0], [3.96, 12, 0, 6, 0], [-3.96, 3.96, 3.96, 6, 0]];
  ok(fitOf({ primitives: [walls(0, 1, sliver), inside(1)], portals: [way(-4, 4, 0, 4, 0)] })!.street[0] > 0.02, 'four centimetres of wall under its edge are found, which a count over the whole would miss');
  ok(fitOf({ primitives: [walls(0, 1, frame(0)), inside(1)], portals: [way(-4, 4, 0, 4, 0)] })!.street[0] > 0.02, "a wall in the polygon's own plane, which would flicker, stands before its box");
  none([walls(0, 1, frame(-0.14)), walls(0, 1, [[-4, 4, 0, 4, -0.05]], { holes: true }), inside(1)], 'nor one with a pane of glass before it whose picture is cut out, which the box would bring to light in patches');
  const middle = fitted([walls(1, 1, [[-60, 60, -60, 60, -30]]), walls(1, -1, [[-60, 60, -60, 60, 30]])], [way(-4, 4, 0, 4, 0)]);
  const eye = new THREE.Vector3(900, 1.7, -6);
  const here = new THREE.Matrix4().setPosition(900, 0, 0);
  ok(middle.doorways!.shut[0] === SHUT_INSIDE && drawn(middle, here, eye, true).length === 0 && drawn(middle, here, eye, false).length === 1 && drawn(as(middle), here, eye, true).length === 1, 'a way out in the middle of its room is no opening from inside, and is one from the street');
  ok(fitOf({ primitives: [walls(0, -1, [[-60, 60, -60, 60, 20]]), walls(1, -1, [[-60, 60, -60, 60, 30]])], portals: [way(-4, 4, 0, 4, 0)] }) === null, 'nor is one shut by a piece of its room beyond a wall of the street');
  ok(fitOf({ primitives: [walls(0, 1, frame(-0.14)), inside(1)], portals: [{ ...way(-4, 4, 0, 4, 0), links: [{ from: 1, to: 2 }] }] }) === null, 'a doorway between two rooms is nobody\'s business here');
}

// ------------------------------------------------------------------------------------------------ 3. the box
{
  const P = way(-4, 4, 0, 4, 0);
  for (const [s, name] of [[STREET_SIDE, 'the street'], [-STREET_SIDE, 'the room']] as const) {
    const at = doorwayShape(P, 0.3, s);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    const z = -s;
    const hit = (o: V, d: V): number => nearest([m], new THREE.Vector3(...o), new THREE.Vector3(...d).normalize());
    let open = 0;
    for (let i = 0; i < 400; i++) {
      const a = ((i * 0.61803) % 1) * 7.98 - 3.99;
      const b = ((i * 0.41421) % 1) * 3.98 + 0.01;
      const t = (i / 400) * 1.5;
      const c = i * 2.4;
      if (hit([a - Math.sin(t) * Math.cos(c), b - Math.sin(t) * Math.sin(c), z * Math.cos(t)], [Math.sin(t) * Math.cos(c), Math.sin(t) * Math.sin(c), -z * Math.cos(t)]) < Infinity) open++;
    }
    ok(at.length === 9 * 10 && open === 400, `seen from ${name} every look through the polygon meets the box, however aslant`);
    ok(hit([6, 2, z * 0.01 - z * 0.15], [-1, 0, 0]) > 6 && hit([0, 2, -z * 2], [0, 0, z]) === Infinity, 'its outside is not there, from beside it or from behind');
  }
  // A nose of three panes, the middle one level across and the two beside it leaning back, the hull a hand's breadth behind each with a slit open in the middle.
  const nose = wayOf([[-3, 0, -2], [-3, 2, -2], [-1, 2, 0], [-1, 0, 0], [1, 2, 0], [1, 0, 0], [3, 2, -2], [3, 0, -2]], [3, 0, 1, 3, 1, 2, 5, 3, 2, 5, 2, 4, 7, 5, 4, 7, 4, 6], [{ from: 0, to: 1 }, { from: 1, to: 0 }]);
  ok(nose.bent === true && !way(-4, 4, 0, 4, 0).bent && nose.normal.x > 0.6, 'a doorway of three panes is told from a flat one');
  const sheet = (x0: number, z0: number, x1: number, z1: number): number[] => ([[x0, 0, z0], [x1, 0, z1], [x1, 2, z1], [x0, 0, z0], [x1, 2, z1], [x0, 2, z0]] as V[]).flat();
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute([...sheet(-3, -2.2, -1, -0.2), ...sheet(-1, -0.2, -0.5, -0.2), ...sheet(0.5, -0.2, 1, -0.2), ...sheet(1, -0.2, 3, -2.2)], 3));
  const ship = fitted([{ geometry: hull, material: new THREE.MeshBasicMaterial(), cell: 0 }, walls(1, 1, [[-6, 6, -1, 4, -6]])], [nose]);
  // The same as a window nobody walks through: with the slit it is an opening, and with the hull whole behind it none from the street, and one from inside.
  // (A hull larger than the window all round, or looks aslant pass its edge.)
  const tall = (x0: number, z0: number, x1: number, z1: number): number[] => ([[x0, -3, z0], [x1, -3, z1], [x1, 5, z1], [x0, -3, z0], [x1, 5, z1], [x0, 5, z0]] as V[]).flat();
  const skin = (...sheets: number[][]): Piece => ({ geometry: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sheets.flat(), 3)), material: new THREE.MeshBasicMaterial(), cell: 0 });
  const flanks = [tall(-6, -5.2, -1, -0.2), tall(1, -0.2, 6, -5.2)];
  const cabin = walls(1, 1, [[-6, 6, -1, 4, -6]]);
  const slit = fitted([skin(...flanks, tall(-1, -0.2, -0.3, -0.2), tall(0.3, -0.2, 1, -0.2)), cabin], [{ ...nose, passable: false }]);
  const whole = fitted([skin(...flanks, tall(-1, -0.2, 1, -0.2)), cabin], [{ ...nose, passable: false }]);
  const place = new THREE.Matrix4().setPosition(900, 0, 0);
  const seen = (m0: Model, z: number, within: boolean): number => drawn(m0, place, new THREE.Vector3(900, 1, z), within).length;
  ok(slit.doorways!.shut[0] === 0 && seen(slit, 6, false) === 1 && whole.doorways!.shut[0] === SHUT_STREET && seen(whole, 6, false) === 0 && seen(whole, -4, true) === 1, 'a window in a hull that is whole behind it shows nothing of the ship from the street, and the street from the ship');
  const back = ship.doorways!.street[0];
  ok(back > 0.2 && back < 0.5, `its box is as deep as the hull stands behind its panes for looks aslant (${back.toFixed(2)} m)`);
  const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(doorwayShape(nose, back, STREET_SIDE), 3)), new THREE.MeshBasicMaterial());
  const plates = new THREE.Mesh(hull, new THREE.MeshBasicMaterial());
  let asked = 0;
  let wrong = 0;
  for (const [x, y, z] of [[0, 1, 5], [4, 1.5, 3], [-5, 0.5, 2], [0.3, 1, 0.5], [6, 1, -0.5]] as V[])
    for (let i = 0; i < 300; i++) {
      // Through a place on the front pane and the two beside it.
      const t = ((i * 0.61803) % 1) * 5.9 - 2.95;
      const on = new THREE.Vector3(t, 0.02 + ((i * 0.41421) % 1) * 1.96, Math.abs(t) < 1 ? 0 : 1 - Math.abs(t));
      const from = new THREE.Vector3(x, y, z);
      const d = on.clone().sub(from).normalize();
      if (!standsBefore(nose, from, STREET_SIDE) || nearest([plates], from, d) < from.distanceTo(on)) continue;
      const shown = nearest([m], from, d) < nearest([plates], from, d);
      const open = nearest([plates], from, d) === Infinity;
      // (A look that grazes a pane's corner leaves by the next pane, and meets neither hull nor room.)
      if (open && !shown && nearest([m], from, d) === Infinity) continue;
      asked++;
      if (shown !== open) wrong++;
    }
  ok(asked > 700 && wrong <= asked * 0.01, `the hull beside the slit is before the box and the slit is not, from ahead and from either flank (${asked - wrong} of ${asked} looks)`);
  ok(standsBefore(nose, new THREE.Vector3(5, 1, -2), STREET_SIDE) && !standsBefore(nose, new THREE.Vector3(0, 1, -3), STREET_SIDE) && standsBefore(nose, new THREE.Vector3(0, 1, -3), -STREET_SIDE), 'an eye on its flank stands before one of its panes, and one in the ship before none');
}

// ------------------------------------------------------------------------------------------------ 4. which shape an eye is given
{
  const matrix = new THREE.Matrix4().makeRotationY(-1.1).setPosition(30, 5, 12);
  const both = fitted([walls(0, 1, frame(-0.14)), walls(1, -1, frame(0.2))], [way(-4, 4, 0, 4, 0)]);
  const given = (x: number, y: number, z: number, within: boolean): string => {
    const [m] = drawn(both, matrix, new THREE.Vector3(x, y, z).applyMatrix4(matrix), within);
    assert.ok(m.matrixWorld.equals(matrix), 'it stands where the building stands');
    const g = m.geometry;
    g.computeBoundingBox();
    const b = g.boundingBox!;
    return g.index ? 'polygon' : b.min.z < -0.1 ? 'box into the room' : 'box into the street';
  };
  ok(given(0, 1.7, 6, false) === 'box into the room' && given(0, 1.7, -3, true) === 'box into the street', "an eye in the street is given the box into the room, one in the room the box into the street");
  ok(given(3, 9, -5, false) === 'polygon' && given(0, 1.7, 2, true) === 'polygon', "and an eye on the other side of the doorway's plane, over the wall or in a room that reaches round, the polygon");
  const src = readFileSync(new URL('../../../src/world/portalRender.ts', import.meta.url), 'utf8');
  ok(/this\.exitPortals\(view, camera, true\)/.test(src) && /this\.exitPortals\(b, camera, false\)/.test(src) && (src.match(/this\.exitPortals\(/g) ?? []).length === 2, 'the two places that ask say which');
  ok(/this\.gpuDoorways = \[this\.portalMat, this\.portalMat, this\.boxMat, this\.boxMat\]\.map/.test(src), "the boxes' two ways of being drawn are built behind the loading screen with the polygons'");
}

// ------------------------------------------------------------------------------------------------ 5. a room far out
{
  // A base whose box runs from 100 to 700 m one way from its origin: half its width is 300, and its hangar stands at 650.
  const cells = [{ index: 0, bounds: { min: [100, 0, -50] as V, max: [700, 30, 50] as V } }, { index: 1, bounds: { min: [100, 0, -50] as V, max: [600, 10, 50] as V } }, { index: 2, bounds: { min: [700, 30, 50] as V, max: [600, 0, -50] as V } }];
  const reach = roomReachOf(300, cells);
  ok(Math.abs(reach - Math.hypot(700, 50)) < 1e-9 && roomReachOf(40, [cells[0]]) === 40 && roomReachOf(40, undefined) === 40, "a building's rooms reach as far as the farthest corner of any, whichever corner the file wrote first, and never less than its radius");
  for (const turn of [0, 0.8, 2.3, 4.1]) {
    const matrix = new THREE.Matrix4().makeRotationY(turn).setPosition(1000, 0, -500);
    const door = { ...way(-2, 2, 0, 3, 0, 2), d: 0, passable: true };
    const b = { x: 1000, z: -500, radius: 300, roomReach: reach, matrix, inverse: matrix.clone().invert(), model: { portals: [door], def: { cells } } };
    const at = new THREE.Vector3(650, 2, 0).applyMatrix4(matrix);
    if (buildingWithRoomIn([b], at, 2) !== b || buildingWithRoomIn([{ ...b, roomReach: 300 }], at, 2) !== null) assert.fail(`turned ${turn}`);
    door.verts = ([[645, 0, -2], [645, 3, -2], [645, 3, 2], [645, 0, 2]] as V[]).map((v) => new THREE.Vector3(...v));
    door.normal = new THREE.Vector3(1, 0, 0);
    door.d = 645;
    const cam = walkCameraCell(null, 0, new THREE.Vector3(640, 1, 0).applyMatrix4(matrix), at, [b], { building: null, cell: 0 }, []);
    if (cam.building !== b || cam.cell !== 2) assert.fail(`the camera, turned ${turn}`);
  }
  ok(true, 'a body and a camera in the hangar are in the hangar however the base is turned, where its radius alone found them nowhere');
  const stream = readFileSync(new URL('../../../src/world/layoutStream.ts', import.meta.url), 'utf8');
  ok((stream.match(/Math\.abs\(b\.x - pos\.x\) > b\.roomReach \+ 4 \|\| Math\.abs\(b\.z - pos\.z\) > b\.roomReach \+ 4/g) ?? []).length === 4 && !/Math\.abs\(b\.x - pos\.x\) > b\.radius/.test(stream), 'and every question of which room holds a place goes by that reach');
}

// ------------------------------------------------------------------------------------------------ 6. a room nobody sees
{
  // A hall behind the street door and a side room off its right wall.
  const box = (x0: number, x1: number): { min: V; max: V } => ({ min: [x0, 0, -5], max: [x1, 3, 0] });
  const cells = [{ index: 0, bounds: box(-5, 10) }, { index: 1, bounds: box(-5, 5) }, { index: 2, bounds: box(5, 10) }];
  const side: Way = { verts: ([[5, 0, -4], [5, 2.5, -4], [5, 2.5, -2], [5, 0, -2]] as V[]).map((v) => new THREE.Vector3(...v)), indices: [0, 1, 2, 0, 2, 3], normal: new THREE.Vector3(1, 0, 0), links: [{ from: 1, to: 2 }, { from: 2, to: 1 }] };
  const house = { name: 'a house as it was placed' };
  const matrix = new THREE.Matrix4();
  const b = { object: house, x: 0, z: 0, radius: 12, roomReach: 12, matrix, inverse: matrix.clone(), model: { portals: [way(-1, 1, 0, 2.5, 0), side], def: { cells } } };
  const vis = new PortalVisibility();
  const r = Object.assign(Object.create(PortalRenderer.prototype) as PortalRenderer, { vis, near: [b, null, null, null, null, null] });
  const lamp = { host: house };
  const look = (x: number, z: number, toX: number, toZ: number, within = 0): string => {
    const cam = new THREE.PerspectiveCamera(70, 1.6, 0.05, 500);
    cam.position.set(x, 1.7, z);
    cam.lookAt(toX, 1.7, toZ);
    cam.updateMatrixWorld(true);
    vis.compute(cam, (within ? b : null) as never, within, [b] as never, 1, 1600, 1000);
    return [1, 2].map((c) => (r.roomUnseen(lamp, c) ? '-' : c)).join('');
  };
  ok(look(0, 10, 0, 0) === '1-' && look(-3, 1.2, 5, -3) === '12' && look(0, 10, 0, 20) === '--', 'from the street the hall behind its door is seen and the room round the corner is not, until one stands where the door shows it; with one\'s back to the house neither is');
  ok(look(0, -2, -5, -2, 1) === '12', 'an eye in a room is told of none that it is unseen');
  look(0, 10, 0, 20);
  ok(r.roomUnseen(house, 2) && !r.roomUnseen({ host: {} }, 2) && !r.roomUnseen({}, 2) && !r.roomUnseen(lamp, 40), "the building's own lamps are its rooms' too; of a building whose rooms were not asked, and of a room it has not, nothing is known");
  vis.invalidate();
  ok(!r.roomUnseen(lamp, 2), 'nor with the rooms\' cull off');
}

// ------------------------------------------------------------------------------------------------ 7. one opening for all of them
{
  // The hangar's own corners, and a polygon round them as the file has one: ten metres wider to each side and twenty higher.
  const corners = DOORWAY_CUTS.echo_base_pob[1];
  const [a, b] = [new THREE.Vector3(...corners[0]), new THREE.Vector3(...corners[1])];
  const along = b.clone().sub(a).normalize();
  const wide = (v: THREE.Vector3, by: number, up: number): number[] => [v.x + along.x * by, v.y + up, v.z + along.z * by];
  const large = [wide(b, 10, -2), wide(b, 10, 36), wide(a, -10, 36), wide(a, -10, -2)];
  const other = { v: [[0, 0, 0], [0, 2, 0], [2, 2, 0]], i: [0, 1, 2] };
  const record = { id: 'echo_base_pob', portals: [other, { v: large, i: [3, 0, 1, 3, 1, 2] }] };
  const file = wayOf(large, record.portals[1].i, [{ from: 0, to: 1 }, { from: 1, to: 0 }]);
  cutDoorways(record);
  const own = wayOf(record.portals[1].v, record.portals[1].i, file.links);
  ok(own.verts.length === 4 && own.verts.every((v, k) => v.toArray().every((x, q) => x === corners[k][q])) && own.normal.dot(file.normal) > 0.9999 && record.portals[0] === other, "the record's polygon is the opening, turned the way the file's was, and no other doorway of it is touched");
  const moved = { id: 'echo_base_pob', portals: [other, { v: large.map(([x, y, z]) => [x + 5, y, z]), i: [3, 0, 1, 3, 1, 2] }] };
  const else_ = { id: 'a_house', portals: [other, { v: large, i: [3, 0, 1, 3, 1, 2] }] };
  cutDoorways(moved);
  cutDoorways(else_);
  cutDoorways({ id: 'echo_base_pob' });
  ok(moved.portals[1].v.length === 4 && moved.portals[1].v[0][0] === large[0][0] + 5 && else_.portals[1].v === large, 'a doorway that is not the one the cut was drawn for keeps its own');
  const pack = readFileSync(new URL('../../../src/world/assetPack.ts', import.meta.url), 'utf8').replace(/\r/g, '');
  ok(/private constructor\(manifest: PackManifest, baseUrl: string\) \{\n\s*this\.manifest = manifest;\n\s*this\.baseUrl = baseUrl;\n\s*for \(const list of Object\.values\(manifest\.categories\)\) for \(const def of list\) cutDoorways\(def\);/.test(pack), 'and every pack is cut so before anything reads it');

  // In and out at the plane, on foot and by ship, and the camera behind somebody: by the file's polygon beside the opening one was in the room.
  const into = own.normal;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const room = new THREE.Box3().setFromPoints([...large.map(([x, y, z]) => new THREE.Vector3(x, y, z)), mid.clone().addScaledVector(into, 60)]).expandByScalar(5);
  const base = (p: Way): object => ({ x: 0, z: 0, radius: 900, roomReach: 900, matrix: new THREE.Matrix4(), inverse: new THREE.Matrix4(), model: { portals: [p], bounds: room, interiorBoxes: [room], def: { cells: [{ index: 0, bounds: room }, { index: 1, bounds: room }] } } });
  const cross = (p: Way, side: number, up: number, how: 'foot' | 'ship' | 'camera'): number => {
    const b0 = base(p);
    const at = (k: number): THREE.Vector3 => mid.clone().addScaledVector(along, side).addScaledVector(into, k).setY(a.y + up);
    if (how === 'camera') return walkCameraCell(null, 0, at(-6), at(4), [b0] as never, { building: null, cell: 0 }, []).cell;
    inner.buildings.clear();
    inner.buildings.add(b0);
    let state: { cell: number } | null = null;
    for (let k = -6.07; k < 6; k += 0.2) state = (how === 'foot' ? stream.trackCell(state as never, at(k), at(k + 0.2)) : stream.trackVehicleCell(state as never, at(k), at(k + 0.2), 6)) as never;
    inner.buildings.clear();
    return state?.cell ?? 0;
  };
  for (const how of ['foot', 'ship', 'camera'] as const) {
    const up = how === 'foot' ? 0.1 : 3;
    const beside = [-28, -24, -22, 22, 24, 28];
    const through = [-20, -12, 0, 12, 20];
    ok(beside.every((x) => cross(file, x, up, how) === 1 && cross(own, x, up, how) === 0) && through.every((x) => cross(own, x, up, how) === 1), `${how === 'foot' ? 'on foot' : how === 'ship' ? 'flying' : 'a camera'} beside the opening stays out of doors, where the file's polygon had it in the hangar, and through the opening comes in`);
  }
  ok(cross(file, 0, 22, 'ship') === 1 && cross(own, 0, 22, 'ship') === 0, 'nor is a ship over the opening in the hangar');

  // A freighter's nose again: looked along its flank from beside it, the first pane's plane is crossed and no pane is.
  const nose = wayOf([[-3, 0, -2], [-3, 2, -2], [-1, 2, 0], [-1, 0, 0], [1, 2, 0], [1, 0, 0], [3, 2, -2], [3, 0, -2]], [5, 3, 2, 5, 2, 4, 3, 0, 1, 3, 1, 2, 7, 5, 4, 7, 4, 6], [{ from: 0, to: 1 }, { from: 1, to: 0 }]);
  const box = new THREE.Box3(new THREE.Vector3(-4, -1, -8), new THREE.Vector3(4, 3, 1));
  const craft = { x: 0, z: 0, radius: 9, roomReach: 9, matrix: new THREE.Matrix4(), inverse: new THREE.Matrix4(), model: { portals: [nose], def: { cells: [{ index: 1, bounds: box }] } } };
  const see = (from: V, to: V, within = false): number => walkCameraCell(within ? craft : null, within ? 1 : 0, new THREE.Vector3(...from), new THREE.Vector3(...to), [craft] as never, { building: null, cell: 0 }, []).cell;
  ok(see([3.5, 1, 3], [3.5, 1, -4]) === 0 && see([3.5, 3, 3], [0.5, 3, -4]) === 0, "a camera that passes beside a ship's nose, or over it, is not in its cockpit");
  ok(see([0, 1, 3], [0, 1, -4]) === 1 && see([5, 1, -1], [0, 1, -3]) === 1 && see([0, 1, -3], [5, 1, -1], true) === 0, 'one that goes in or out by any of its panes is, or is no more');

  // A way out in the middle of its room: nobody's camera leaves the room by it, and one from the street comes in by it.
  const hall2 = { ...craft, model: { portals: [way(-4, 4, 0, 4, 0)], doorways: { shut: Uint8Array.of(SHUT_INSIDE) }, def: craft.model.def } };
  const open = { ...hall2, model: { ...hall2.model, doorways: { shut: Uint8Array.of(0) } } };
  const behind = (b0: typeof hall2): number => walkCameraCell(b0 as never, 1, new THREE.Vector3(0, 1.6, -2), new THREE.Vector3(0, 2, 2), [b0] as never, { building: null, cell: 0 }, []).cell;
  ok(behind(hall2) === 1 && behind(open) === 0 && walkCameraCell(null, 0, new THREE.Vector3(0, 1.6, 2), new THREE.Vector3(0, 2, -2), [hall2] as never, { building: null, cell: 0 }, []).cell === 1, 'a camera behind somebody who has walked past a way out in the middle of its room stays in the room');
  const painted = { ...hall2, model: { ...hall2.model, doorways: { shut: Uint8Array.of(SHUT_STREET) } } };
  ok(behind(painted) === 0 && walkCameraCell(null, 0, new THREE.Vector3(0, 1.6, 2), new THREE.Vector3(0, 2, -2), [painted] as never, { building: null, cell: 0 }, []).cell === 0, 'and one in the street does not come in by a window that is none from there');
}

// ------------------------------------------------------------------------------------------------ 8. the real packs
interface Def {
  id: string;
  file: string;
  cells?: { index: number; name: string; bounds: { min: V; max: V }; portals?: { geometry: number; target: number; passable: boolean }[] }[];
  portals?: { v: V[]; i: number[] }[];
}
const root = new URL('../../../assets-private/', import.meta.url);

/** A converted building as `AssetPack.model` hands it over: its pieces and its doorways, out of its own file, cut to their openings or as the file has them. */
function modelOf(pack: string, id: string, cut = true): Model | null {
  const manifest = new URL(`${pack}/manifest.json`, root);
  if (!existsSync(manifest)) return null;
  const def = Object.values((JSON.parse(readFileSync(manifest, 'utf8')) as { categories: Record<string, Def[]> }).categories).flat().find((d) => d.id === id);
  const file = def && new URL(`${pack}/${def.file}`, root);
  if (!def || !file || !existsSync(file)) return null;
  const b = readFileSync(file);
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const bin = b.subarray(20 + n + 8);
  const wide: Record<number, number> = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 };
  const read = (k: number, size: number): number[] => {
    const a = g.accessors[k];
    const v = g.bufferViews[a.bufferView];
    const w = wide[a.componentType];
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const step = v.byteStride ?? w * size;
    const out: number[] = [];
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < size; c++) {
        const q = off + i * step + c * w;
        out.push(a.componentType === 5126 ? bin.readFloatLE(q) : w === 4 ? bin.readUInt32LE(q) : w === 2 ? bin.readUInt16LE(q) : bin[q]);
      }
    return out;
  };
  const primitives: Piece[] = [];
  for (const node of g.nodes) {
    const m = /^cell:(\d+)/.exec(node.name ?? '');
    if (!m || node.mesh === undefined) continue;
    for (const p of g.meshes[node.mesh].primitives) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(read(p.attributes.POSITION, 3)), 3));
      if (p.indices !== undefined) geometry.setIndex(read(p.indices, 1));
      const own = g.materials[p.material];
      const material = new THREE.MeshBasicMaterial({ side: own?.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
      material.transparent = own?.alphaMode === 'BLEND';
      if (own?.alphaMode === 'MASK') material.alphaTest = own.alphaCutoff ?? 0.5;
      if (own?.extras?.invisible || /invisible/i.test(own?.name ?? '')) material.userData.invisible = true;
      primitives.push({ geometry, material, cell: Number(m[1]) });
    }
  }
  if (cut) cutDoorways(def);
  const portals: Way[] = (def.portals ?? []).map((p) => wayOf(p.v, p.i, []));
  for (const c of def.cells ?? [])
    for (const l of c.portals ?? []) {
      const p = portals[l.geometry];
      if (!p) continue;
      p.links.push({ from: c.index, to: l.target });
      if (!l.passable) p.passable = false;
    }
  return { primitives, portals, def, doorways: null };
}

/** Pack, building, doorway, seen from the room (or the street), its name, and the least share painted over by the file's own polygon. */
const REAL: [string, string, number, boolean, string, number][] = [
  ['naboo', 'mun_nboo_capitol_s01', 0, false, "Naboo's city hall from the street", 5],
  ['tatooine', 'mun_tato_capitol_s01', 0, false, "Tatooine's city hall from the street", 5],
  ['lok', 'thm_lok_nyms_stronghold', 0, false, "Nym's stronghold from outside", 5],
  ['tatooine', 'thm_tato_cantina', 0, true, "Mos Eisley's cantina from its foyer", 5],
  ['tatooine', 'thm_tato_cantina', 1, true, "Mos Eisley's cantina from its back door", 5],
  ['corellia', 'thm_corl_cantina', 0, true, "Coronet's cantina from its foyer", 5],
  ['naboo', 'thm_nboo_cantina', 0, true, "Naboo's cantina from its foyer", 5],
  ['adventure2', 'echo_base_pob', 1, false, "Echo Base's hangar mouth from the snow", 5],
  ['adventure2', 'echo_base_pob', 1, true, "Echo Base's hangar mouth from the hangar", 1],
];
/** Ways out of several panes: a house's that was a freighter, a tower's round windows, a wreck's bridge. */
const PANES: [string, string, number, boolean, string, number][] = [
  ['gallery', 'ply_yt1300_house', 1, false, "the freighter house's cockpit from outside", 50],
  ['gallery', 'ply_all_rebel_spire', 6, true, "a window of the Rebels' tower from inside", 5],
  ['mustafar', 'poi_must_crashed_republic_ship', 1, false, "the crashed ship's bridge from ahead", 50],
];
/** Ways out whose polygon lies in the room's own wall and reaches past the frame, where the two flicker. */
const EDGES: [string, string, string][] = [
  ['naboo', 'mun_nboo_guild_theater_s01', "Theed's theatre"],
  ['corellia', 'mun_corl_guild_theater_s01', "Coronet's theatre"],
  ['tatooine', 'mun_tato_guild_theater_s01', "Tatooine's theatre"],
];
/** Ways out that are right as their files have them, the players' theatres among them, and are drawn so. */
const RIGHT: [string, string, string][] = [
  ['gallery', 'ply_nboo_theater_s01', "a player's theatre of Naboo"],
  ['gallery', 'ply_corl_theater_s01', "a player's theatre of Corellia"],
  ['gallery', 'ply_tato_theater_s01', "a player's theatre of Tatooine"],
  ['naboo', 'thm_nboo_thed_theed_palace', "Theed's palace"],
];
/** Dungeons whose way out stands in the middle of the first room: no opening from inside. */
const SHUT: [string, string, string][] = [
  ['dungeon1', 'exar_kun_heroic', "Exar Kun's tomb"],
  ['dungeon1', 'heroic_ig_88_dungeon', "IG-88's hall"],
];
let real = 0;
const cost: string[] = [];
for (const [pack, id, k, within, name, least] of REAL) {
  const m = modelOf(pack, id);
  if (!m) {
    console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
    continue;
  }
  real++;
  const t0 = performance.now();
  const now = { ...m, doorways: fitOf(m) };
  cost.push(`${id} ${(performance.now() - t0).toFixed(1)}`);
  const was = looks(modelOf(pack, id, false)!, k, within, 16);
  const is = looks(now, k, within, 16);
  ok(was.over > least && is.over < 0.5 && is.lost < 5, `${name}: ${was.over.toFixed(1)} % of the doorway painted over its own wall or frame by the file's polygon, ${is.over.toFixed(1)} now (${is.lost.toFixed(1)} % shows that frame where the far side's own stands a hair before it)`);
}
for (const [pack, id, name] of EDGES) {
  const m = modelOf(pack, id);
  if (!m) {
    console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
    continue;
  }
  real++;
  const fit = fitOf(m);
  for (const [k, way] of [[0, 'front'], [1, "performers' door"]] as const) {
    const was = looks(m, k, true, 60);
    const is = looks({ ...m, doorways: fit }, k, true, 60);
    ok(fit!.room[k] > 0.02 && (k > 0 || was.over > 1) && is.over === 0 && is.lost === 0, `${name}, its ${way} from inside: the edge of the doorway lies in the wall beside its frame (${was.over.toFixed(1)} % of it showed the world there in this count) and is drawn behind it now (${is.over.toFixed(1)})`);
  }
}
for (const [pack, id, k, within, name, least] of PANES) {
  const m = modelOf(pack, id);
  if (!m) {
    console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
    continue;
  }
  real++;
  const was = looks(m, k, within, 20);
  const is = looks({ ...m, doorways: fitOf(m) }, k, within, 20);
  ok(m.portals[k].bent === true && was.over > least && is.over < was.over / 6 && is.lost < 2.5, `${name}: ${was.over.toFixed(1)} % of it painted over its own hull or frame before, ${is.over.toFixed(1)} now (${is.lost.toFixed(1)} % shows that frame where the far side's own stands a hair before it)`);
}
for (const [pack, id, name] of RIGHT) {
  const m = modelOf(pack, id);
  if (!m) console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
  else {
    real++;
    ok(fitOf(m) === null, `${name}: every way out is drawn as its file has it`);
  }
}
for (const [pack, id, name] of SHUT) {
  const m = modelOf(pack, id);
  if (!m) console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
  else {
    real++;
    const was = looks(m, 0, true, 12);
    const is = looks({ ...m, doorways: fitOf(m) }, 0, true, 12);
    ok(was.over > 40 && is.over === 0, `${name}: ${was.over.toFixed(0)} % of its way out showed bare sky across the room from inside, ${is.over.toFixed(0)} now`);
  }
}
{
  const [file, m] = [modelOf('adventure2', 'echo_base_pob', false), modelOf('adventure2', 'echo_base_pob')];
  if (file && m) {
    const [p, q] = [file.portals[1], m.portals[1]];
    ok(Object.keys(DOORWAY_CUTS).length === 1 && q.verts.length === 4 && p.verts.some((v) => q.verts.every((w) => v.distanceTo(w) > 1)) && q.normal.dot(p.normal) > 0.9999 && Math.abs(q.d - p.d) < 0.3, "the hangar's cut is laid in the plane of the file's own doorway, turned the way it is");
  }
}
if (!real) console.log('skip the converted packs are not here (assets-private/<planet>/manifest.json)');
else console.log(`     worked out once a model, in ms: ${cost.join(', ')}`);

console.log(`\ndoorwayFit: ${checks} checks passed`);
