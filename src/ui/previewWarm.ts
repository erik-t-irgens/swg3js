// What a preview's own drawing surface needs before it draws a model for the first time -- its pictures, its programs -- made a
// little at a time, so that the page goes on meanwhile. Drawn without it, the first frame does all of that at once and the whole
// picture stands still for it. The wardrobe's doll and its like (`characterPreview.ts`) and the ship's edit page
// (`shipPreview.ts`) both make a model ready this way.
import * as THREE from 'three';

/** A mesh, sprite, points or line with a material: what the renderer draws and compiles. */
export function isDrawable(o: THREE.Object3D): boolean {
  const m = o as THREE.Mesh;
  return (m.isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) === true && !!m.material;
}

export function materialsOf(o: THREE.Object3D): THREE.Material[] {
  const mat = (o as THREE.Mesh).material;
  return Array.isArray(mat) ? mat : mat ? [mat] : [];
}

/** A stand-in root the renderer walks as just this one drawable (its children are compiled on their own turn, and hidden ones never). */
export function soloRoot(o: THREE.Object3D): THREE.Object3D {
  const root = new THREE.Object3D();
  root.traverse = (cb: (x: THREE.Object3D) => void) => {
    cb(o);
  };
  root.traverseVisible = () => {};
  return root;
}

/** A yield between two pieces of work: a zero timer, so a frame can fall between; a message to itself in a hidden tab, whose timers are throttled. */
export function breath(): Promise<void> {
  return new Promise((resolve) => {
    if (!document.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      resolve();
    };
    ch.port2.postMessage(0);
  });
}
