// The rooms' pool's lights as the effects read them (Map-maker II's wave of the rooms' lights): what `World.fillFxLights` hands
// the ambient occlusion and the room's air of the room lit now -- its ambient, its parallel light, its eight lamps each with the
// cell it came from, and its spots lit (as points the air glows round and as spots with their cones, which the occlusion takes
// as spots where the session built any). Out of `world.ts`, so a node test fills the very record from the very pool the world
// does. A lamp's shadow is no part of it: the occlusion takes a shaded spot's light for direct, as it does every flash's.
//
// Allocates nothing: the record is the effects' own kept one, every light read by its world matrix.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace,
// no constructor parameter properties, nothing that touches the page at load.

import * as THREE from 'three';
import { addPointLight, luminanceOf, setDirectional, setSpotLight, type FxRoomLights } from '../core/fx/lights.ts';
import type { RoomLightPool } from './roomLightPool.ts';

/**
 * The lit room's lights from the pool into the effects' record (`rooms.lit`, its building and cell are the caller's): the
 * ambient, the parallel light, the round lamps with `lampCells` (each lamp's cell, -1 unlit), and the spots, each as a point and
 * as a spot with the cell it came from (`RoomLightPool.cellsOfSpots`).
 */
export function fillRoomLightFx(rooms: FxRoomLights, pool: RoomLightPool, lampCells: readonly number[]): void {
  const a = pool.ambient;
  rooms.ambient.copy(a.color).multiplyScalar(a.intensity);
  rooms.ambientLuminance = luminanceOf(a.color, a.intensity);
  setDirectional(rooms.parallel, pool.parallel);
  const points = pool.points;
  for (let i = 0; i < points.length; i++) rooms.pointCount = addPointLight(rooms.points, rooms.pointCount, points[i], lampCells[i]);
  const spots = pool.spots;
  for (let i = 0; i < spots.length; i++) roomSpot(rooms, spots[i], pool.cellsOfSpots[i]);
}

function roomSpot(rooms: FxRoomLights, l: THREE.SpotLight, cell: number): void {
  if (!(l.intensity > 0)) return;
  rooms.extraCount = addPointLight(rooms.extra, rooms.extraCount, l as unknown as THREE.PointLight, cell);
  if (rooms.spotCount >= rooms.spots.length) return;
  const out = rooms.spots[rooms.spotCount++];
  setSpotLight(out, l);
  out.cell = cell;
}
