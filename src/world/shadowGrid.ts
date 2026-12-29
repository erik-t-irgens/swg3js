// The sun's shadow maps' dots kept where they lie on the land while the sun moves.
//
// A shadow's edge is steady for as long as the map's dots fall on the same places of the land. Three sees to that by standing each
// cascade's light on whole dots (`CSMShadowNode.updateBefore`), counted across the light from the world's middle: with the sun
// standing still every map drawn has its dots on the same places wherever the eye goes. A sun that moves turns the light's two
// ways across about that middle, so some kilometres out the smallest turn slides the whole grid over the land: at 7 km and a day of
// four hours by three metres a second, six dots of the far map, and every edge is cut anew many times a second.
//
// So the dots are counted from the eye instead: what is kept is where the eye stands on each cascade's grid. An eye that moves is
// moved over the grid by as much, so the dots stay on the same places, as they do from the world's middle; a sun that moves turns the
// grid about the eye, which slides it only by that turn times the distance from the eye, a few hundred metres at the most. Nothing
// else is touched: each light is moved across itself by half a dot at the most, before the holds decide (`heldCsm.ts`), so a held map
// keeps the pose it was drawn from. The first grid laid, and one laid after a map's dots changed size, is three's own.
//
// Pure but for the lights it moves. Nothing is made in a frame: every number is kept in a typed array.
import type * as THREE from 'three';
import { CASCADES_MOST } from './shadowCadence.ts';

/** What is kept of a cascade: where the eye stands on its grid across the light and up (metres, under one dot), and its dot's width and height (0 before the first). */
const KEPT = 4;

export class ShadowGrid {
  private readonly kept = new Float64Array(KEPT * CASCADES_MOST);
  /** Where the eye stood when the grids were last laid. */
  private readonly eye = new Float64Array(3);

  /** Every cascade's light put on the grid that lies on the land, straight after three has fitted it. `camera` is the one it was fitted to. */
  lay(lights: readonly THREE.DirectionalLight[], camera: THREE.Camera): void {
    const e = camera.matrixWorld.elements;
    const eye = this.eye;
    const ex = e[12];
    const ey = e[13];
    const ez = e[14];
    const mx = ex - eye[0];
    const my = ey - eye[1];
    const mz = ez - eye[2];
    eye[0] = ex;
    eye[1] = ey;
    eye[2] = ez;
    const kept = this.kept;
    for (let i = 0; i < lights.length && i < CASCADES_MOST; i++) {
      const l = lights[i];
      const p = l.position;
      const t = l.target.position;
      const c = l.shadow.camera;
      const size = l.shadow.mapSize;
      const w = (c.right - c.left) / size.x;
      const h = (c.top - c.bottom) / size.y;
      if (!(w > 0) || !(h > 0)) continue;
      // the light's two ways across, as three's `lookAt` turns its shadow camera (a light straight overhead is left as three laid it)
      let zx = p.x - t.x;
      let zy = p.y - t.y;
      let zz = p.z - t.z;
      const zl = Math.sqrt(zx * zx + zy * zy + zz * zz);
      zx /= zl;
      zy /= zl;
      zz /= zl;
      const xl = Math.sqrt(zz * zz + zx * zx);
      if (!(xl > 1e-9)) continue;
      const xx = zz / xl;
      const xz = -zx / xl;
      const yx = zy * xz;
      const yy = zz * xx - zx * xz;
      const yz = -zy * xx;
      // the light across from the eye, and the eye on the grid: where it was, moved over it as the eye went
      const k = i * KEPT;
      const lu = (p.x - ex) * xx + (p.z - ez) * xz;
      const lv = (p.x - ex) * yx + (p.y - ey) * yy + (p.z - ez) * yz;
      let u = kept[k] + mx * xx + mz * xz;
      let v = kept[k + 1] + mx * yx + my * yy + mz * yz;
      if (kept[k + 2] !== w || kept[k + 3] !== h || !(u - u === 0) || !(v - v === 0)) {
        u = -lu;
        v = -lv;
      }
      kept[k] = u - Math.floor(u / w) * w;
      kept[k + 1] = v - Math.floor(v / h) * h;
      kept[k + 2] = w;
      kept[k + 3] = h;
      const du = Math.round((u + lu) / w) * w - (u + lu);
      const dv = Math.round((v + lv) / h) * h - (v + lv);
      const dx = xx * du + yx * dv;
      const dy = yy * dv;
      const dz = xz * du + yz * dv;
      p.x += dx;
      p.y += dy;
      p.z += dz;
      t.x += dx;
      t.y += dy;
      t.z += dz;
      l.updateMatrixWorld();
      l.target.updateMatrixWorld();
    }
  }
}
