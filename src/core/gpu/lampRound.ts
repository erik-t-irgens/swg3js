// The lamps' shadow sheet drawn (`src/world/lamps/lampSheet.ts`): every window that is to be drawn again in one round, each thing once and in
// the windows it stands in alone.
//
// Three can draw one round through many cameras, each with its own part of the picture (`ArrayCamera`): it looks a thing up, refreshes and
// binds it once, and makes its draw for each camera that sees the thing's layers. So each window is such a camera, always all of them, since
// their number is part of every program's key; and what a camera answers for its layers says whether the thing now drawn stands in its window
// (`Pane`): a window that is kept says no to everything and stays as it is, to the bit.
//
// What is drawn is no scene that is walked: three asks its drawing pipeline which things a render draws (`StandardDrawingPipeline.begin`,
// `project`), and for the length of this one the pipeline is ours (`SheetList`), which hands over the list that is kept already (`casters.ts`).
//
// The picture is never wiped as a whole. The round's first draw puts the far depth into each window it draws again, by a triangle that covers
// it; a kept window's camera lets that in no more than the rest.
//
// Every thing is drawn with one shadow material, as three draws a light's own map: the faces seen from behind of what is seen from one side,
// a cut-out by its cut, a body by its bones, a blade of grass where its own program puts it.
//
// What of three's it stands on is a row of `patchTable.ts` like the patches': on another three no lamp has a shadow until it is read again.
// WebGPU alone: only `start.ts` and `patches.ts` load this file.
import * as THREE from 'three';
import { ArrayCamera, NodeMaterial, StandardDrawingPipeline } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { mayCast, type Casters, type Thing } from '../../world/lamps/casters.ts';
import type { SheetRound } from '../../world/lamps/keptShadows.ts';
import { ACROSS, PLACE, type LampSheet } from '../../world/lamps/lampSheet.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { cameraIndex, float, positionGeometry, vec4 } = TSL as Any;

/** Whether the round may be drawn on this three (`applyPatches`): with it off or refused no lamp of a room has a shadow. */
export const LAMP_ROUND_PATCH = { on: true, applied: false, why: '' as string };

/** The windows the thing now drawn is drawn into: a bit a window, the first thirty-two and the rest. */
const now = new Int32Array(2);

/** What a window's camera says of its layers: all of them while the thing now drawn stands in the window, none else. */
class Pane {
  private readonly half: number;
  private readonly bit: number;

  constructor(window: number) {
    this.half = window >> 5;
    this.bit = 1 << (window & 31);
  }

  get mask(): number {
    return (now[this.half] & this.bit) !== 0 ? -1 : 0;
  }
}

/** What a render draws, handed over as it stands: no walk, no test against a view. */
class SheetList extends (StandardDrawingPipeline as Any) {
  /** Set by the round for its own length. */
  wipe: THREE.Mesh | null = null;
  casters: Casters | null = null;
  marked = new Int32Array(2);

  begin(): void {
    // Nothing is tested against a camera, so none is worked out.
  }

  project(_scene: Any, _camera: Any, _order: number, list: Any, clip: Any): void {
    const { wipe, casters, marked } = this as unknown as { wipe: THREE.Mesh; casters: Casters; marked: Int32Array };
    list.push(wipe, wipe.geometry, wipe.material, 0, 0, null, clip);
    const { things, n, low, high } = casters;
    for (let i = 0; i < n; i++) {
      if ((low[i] & marked[0]) === 0 && (high[i] & marked[1]) === 0) continue;
      const o = things[i];
      const { geometry, material } = o;
      if (!Array.isArray(material)) {
        list.push(o, geometry, material, 0, 0, null, clip);
        continue;
      }
      const groups = geometry.groups;
      for (let k = 0; k < groups.length; k++) {
        const m = material[groups[k].materialIndex!];
        if (m && m.visible) list.push(o, geometry, m, 0, 0, groups[k], clip);
      }
    }
  }
}

/** What the round draws with (`LampRound.pass`). */
export interface RoundPass {
  readonly target: THREE.RenderTarget;
  readonly camera: THREE.Camera;
  readonly scene: THREE.Scene;
  readonly material: THREE.Material;
  casts(o: Thing): boolean;
  readonly first: THREE.Object3D | null;
}

export class LampRound implements SheetRound {
  /** Holds none of what is drawn: the round's things stand where they hang. Its name and the material it draws all with are what the frame report and the warm-up read. */
  readonly scene = new THREE.Scene();
  readonly material: Any;
  camera: Any = null;
  target: THREE.RenderTarget | null = null;
  /** The sheet there is, told by who keeps it (`PortalRenderer`). */
  sheet: LampSheet | null = null;
  /** What was being drawn last: where a draw throws, the thing to blame. */
  at: THREE.Object3D | null = null;
  /** The cameras are new: nothing has been built for them. */
  private fresh = false;
  private readonly renderer: Any;
  private readonly list: Any;
  private readonly wipe: THREE.Mesh;
  private readonly one: (...a: Any[]) => void;
  private version = -1;
  private owed: Int32Array = new Int32Array(2);
  private seek = 0;
  private readonly way = new Float64Array(10);

  constructor(renderer: Any) {
    this.renderer = renderer;
    this.scene.name = 'lamp sheet';
    this.scene.matrixWorldAutoUpdate = false;
    const m: Any = new NodeMaterial();
    m.name = 'LampShadowMaterial';
    m.colorNode = vec4(0, 0, 0, 1);
    m.isShadowPassMaterial = true;
    m.blending = THREE.NoBlending;
    m.fog = false;
    // The sheet's near is one and its far nought whichever way the page's own depth runs.
    if (renderer.reversedDepthBuffer !== true) m.depthFunc = THREE.GreaterEqualDepth;
    this.material = m;
    const w: Any = new NodeMaterial();
    w.name = 'lamp sheet: wipe';
    // (Three looks for the number of the camera in every program it draws through many of them.)
    w.vertexNode = vec4(positionGeometry.xy, float(cameraIndex).mul(0), 1);
    w.colorNode = vec4(0, 0, 0, 1);
    w.blending = THREE.NoBlending;
    w.fog = false;
    w.side = THREE.DoubleSide;
    w.depthFunc = THREE.AlwaysDepth;
    w.allowOverride = false;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.wipe = new THREE.Mesh(g, w);
    this.wipe.frustumCulled = false;
    this.wipe.matrixAutoUpdate = false;
    this.wipe.castShadow = true;
    this.wipe.layers.enableAll();
    // (In the scene for the warm-up's sake alone, which lets go of what stands in none.)
    this.scene.add(this.wipe);
    this.list = new SheetList();
    this.list.renderer = renderer;
    const info = renderer.info.render;
    this.one = (object, scene, camera, geometry, material, group, lights, clip, pass) => {
      const { marked, casters } = this.list as { marked: Int32Array; casters: Casters };
      now[0] = marked[0];
      now[1] = marked[1];
      if (object !== this.wipe) {
        const { things, n, low, high } = casters;
        let i = this.seek;
        let left = n;
        while (things[i] !== object && left > 0) {
          i = i + 1 < n ? i + 1 : 0;
          left--;
        }
        this.seek = i;
        now[0] &= low[i];
        now[1] &= high[i];
      }
      this.at = object;
      const was = info.drawCalls;
      renderer.renderObject(object, scene, camera, geometry, material, group, lights, clip, pass);
      // Its program is not built yet: those windows lack it, and are drawn again.
      if (info.drawCalls === was) {
        this.owed[0] |= now[0];
        this.owed[1] |= now[1];
      }
    };
  }

  /** Whether three lets it be drawn at all. */
  get may(): boolean {
    return LAMP_ROUND_PATCH.on && LAMP_ROUND_PATCH.applied;
  }

  /**
   * What the round draws with, for the warm-up, which builds a room's things for it beside their own pass: null while no lamp may have a
   * shadow. `first` is a thing of its own to be built with them, once for every number of windows.
   */
  pass(): RoundPass | null {
    if (this.sheet === null || !this.fit(this.sheet)) return null;
    const { target, camera, scene, material, wipe } = this;
    const first = this.fresh ? wipe : null;
    this.fresh = false;
    return { target: target!, camera, scene, material, casts: mayCast, first };
  }

  /** The target made at once over the sheet's picture as it stands: what a picture made again in play needs before anything binds it (`swapSheet`). */
  refit(): void {
    if (this.sheet !== null) this.fit(this.sheet);
  }

  /** The cameras and the target of the sheet as it stands; false where it has no windows. */
  private fit(sheet: LampSheet): boolean {
    if (this.version === sheet.version) return this.target !== null;
    this.version = sheet.version;
    this.target?.dispose();
    this.target = null;
    if (sheet.texture === null) return false;
    this.target = new THREE.RenderTarget(ACROSS * sheet.side, sheet.lines * sheet.side, { count: 0, depthTexture: sheet.texture });
    if (this.camera === null || this.camera.cameras.length !== sheet.windows) this.cameras(sheet.windows);
    for (let w = 0; w < sheet.windows; w++) this.camera.cameras[w].viewport.set((w % ACROSS) * sheet.side, Math.floor(w / ACROSS) * sheet.side, sheet.side, sheet.side);
    return true;
  }

  /** A camera a window. */
  private cameras(windows: number): void {
    const each: THREE.PerspectiveCamera[] = [];
    for (let w = 0; w < windows; w++) {
      const c: Any = new THREE.PerspectiveCamera(90, 1, 0.1, 10);
      c.viewport = new THREE.Vector4();
      c.layers = new Pane(w);
      each.push(c);
    }
    const all: Any = new ArrayCamera(each as Any);
    all.matrixWorldAutoUpdate = false;
    all.perCameraFrustumCulled = false;
    all.layers.enableAll();
    // Their matrices are written here alone: three is told they stand as it would have made them.
    for (const c of [all, ...each] as Any[]) {
      c.coordinateSystem = THREE.WebGPUCoordinateSystem;
      c._reversedDepth = true;
    }
    this.camera = all;
    this.fresh = true;
  }

  /** The cameras of the windows in `marked` stood where their lamps stand. */
  private aim(sheet: LampSheet, marked: Int32Array): void {
    const { way } = this;
    const { at } = sheet;
    for (let p = 0; p < sheet.places; p++) {
      const first = sheet.placeFirst[p];
      const windows = sheet.placeWindows[p];
      const o = p * PLACE.size;
      for (let w = first; w < first + windows; w++) {
        if ((marked[w >> 5] & (1 << (w & 31))) === 0) continue;
        sheet.ways(p, w, way);
        const c = this.camera.cameras[w] as THREE.PerspectiveCamera;
        const m = c.matrixWorld.elements;
        const v = c.matrixWorldInverse.elements;
        for (let i = 0; i < 3; i++) {
          m[i] = way[3 + i];
          m[4 + i] = way[6 + i];
          m[8 + i] = -way[i];
          m[12 + i] = at[o + i];
          v[i * 4] = way[3 + i];
          v[i * 4 + 1] = way[6 + i];
          v[i * 4 + 2] = -way[i];
        }
        for (let i = 0; i < 3; i++) v[12 + i] = -(v[i] * at[o] + v[4 + i] * at[o + 1] + v[8 + i] * at[o + 2]);
        const near = at[o + PLACE.near];
        const far = at[o + PLACE.far];
        const q = c.projectionMatrix.elements;
        q[0] = 1 / way[9];
        q[5] = 1 / way[9];
        q[10] = near / (far - near);
        q[11] = -1;
        q[14] = (near * far) / (far - near);
        q[15] = 0;
        c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      }
    }
  }

  draw(sheet: LampSheet, casters: Casters, marked: Int32Array, owed: Int32Array): void {
    if (!this.fit(sheet)) return;
    this.aim(sheet, marked);
    const r = this.renderer;
    const { list, scene } = this;
    const target = r.getRenderTarget();
    const face = r.getActiveCubeFace();
    const mip = r.getActiveMipmapLevel();
    const each = r.getRenderObjectFunction();
    const pipeline = r.drawingPipeline;
    const { sortObjects, autoClear } = r;
    list.wipe = this.wipe;
    list.casters = casters;
    list.marked = marked;
    this.owed = owed;
    this.seek = 0;
    scene.overrideMaterial = this.material;
    r.setRenderTarget(this.target);
    r.setRenderObjectFunction(this.one);
    r.drawingPipeline = list;
    r.sortObjects = false;
    r.autoClear = false;
    try {
      r.render(scene, this.camera);
      this.at = null;
    } finally {
      r.sortObjects = sortObjects;
      r.autoClear = autoClear;
      r.drawingPipeline = pipeline;
      r.setRenderObjectFunction(each);
      r.setRenderTarget(target, face, mip);
      scene.overrideMaterial = null;
      list.casters = null;
    }
  }
}
