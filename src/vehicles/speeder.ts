// The placeholder speeder bike: the stand-in model the game spawns beside you on every world, as
// a speeder-bike vehicle. The rack of real vehicles lives in the garage (B).
import * as THREE from 'three';
import type { Physics } from '../core/physics';
import { Vehicle, specFor, type DriveInput } from './vehicle';
import { NozzleTable } from './nozzles.ts';
import { runEngines, standEngines } from './engineThrust.ts';

export type { DriveInput };
export type Speeder = Vehicle;

/** The stand-in bike: a hull, a nose, a seat, two vanes and two engines, their points named as the game names its own. */
export function placeholderBike(): THREE.Group {
  const model = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0xb35a2a, roughness: 0.6, metalness: 0.3, flatShading: true });
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.5, metalness: 0.7, flatShading: true });
  const main = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 2.6), hull);
  main.position.y = 0.5;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 6).rotateX(Math.PI / 2), hull);
  nose.position.set(0, 0.5, 1.9);
  const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.9), metal);
  seatMesh.position.set(0, 0.8, -0.4);
  const bars = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.06), metal);
  bars.position.set(0, 0.95, 0.5);
  model.add(main, nose, seatMesh, bars);
  for (const sx of [-1, 1]) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.5), hull);
    vane.position.set(sx * 0.75, 0.42, 1.4);
    vane.rotation.z = sx * 0.15;
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.9, 8).rotateX(Math.PI / 2), metal);
    engine.position.set(sx * 0.38, 0.45, -1.55);
    const point = new THREE.Object3D();
    point.name = `hp:exhaust${sx < 0 ? 1 : 2}`;
    point.userData.name = point.name;
    point.position.set(sx * 0.38, 0.45, -2.01);
    point.rotation.y = Math.PI;
    model.add(vane, engine, point);
  }
  model.traverse((o) => {
    // It takes the sun's shade as the garage's machines do.
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return model;
}

/** The placeholder bike as a vehicle, with the handling of a speeder bike and its seat where it was. */
export function createPlaceholderSpeeder(physics: Physics, scene: THREE.Scene, x: number, y: number, z: number, heading: number): Vehicle {
  const model = placeholderBike();
  const spec = specFor('speederbike', 'placeholder_speeder', 'Placeholder speeder', { min: [-0.55, 0.1, -1.5], max: [0.55, 0.8, 1.5] });
  spec.seat = [0, 0.86, -0.35];
  const v = new Vehicle(spec, model, physics, scene, x, y, z, heading);
  standEngines(v, new NozzleTable().hang(model, { id: 'placeholder_speeder', kind: 'speederbike', source: 'gallery' }));
  v.onUpdate = (dt, self, drive) => runEngines(self, dt, drive);
  return v;
}
