// How every picture that the haze's computes write is kept: its volume and what stands beside it (`airTables.ts`), and the two fans' own
// (`thinFan.ts`, `longFan.ts`).
import * as THREE from 'three';

/** The picture `t`, called `name`: half floats, filtered, held at every edge, no mips. */
export function halfPicture<T extends THREE.Texture>(t: T, name: string): T {
  t.type = THREE.HalfFloatType;
  t.format = THREE.RGBAFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = (t as unknown as { wrapR: THREE.Wrapping }).wrapR = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.name = name;
  return t;
}
