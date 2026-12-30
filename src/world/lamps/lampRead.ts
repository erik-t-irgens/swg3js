// What the rooms' lights ask of the sheet of their shadows and read back from it (`lampSheet.ts` is the sheet; a node test hands a small one of its own). Types alone.
import type * as THREE from 'three';

/** The sheet as a program reads it: how it is laid, and the rows as this frame's windows were drawn. */
export interface LampSheetRead {
  /** Windows it holds, eight to a line; 0 while no lamp may cast: then there is no picture and nothing reads it. */
  readonly windows: number;
  readonly lines: number;
  /** A window's side in texels, and the texels round it that belong to its neighbour's view and are drawn for a soft edge alone. */
  readonly side: number;
  readonly edge: number;
  readonly texture: THREE.DepthTexture | null;
  /** Four a row: its first window or -1, how much of its shadow is in (0 to 1), and the two numbers a distance becomes a depth by (`a + b / z`). */
  readonly row: Float32Array;
  /** Four a row: the place its windows were drawn from this frame, and how far they reach. */
  readonly eye: Float32Array;
  /** Sixteen a spot (rows 8 to 11): from the world to the sheet and its depth. */
  readonly spot: Float32Array;
}

/** What the pool tells the sheet as it lights a room. */
export interface LampSheetAsk extends LampSheetRead {
  /** How many lamps may have a shadow at once (0, 2, 4, 8). Only behind a loading screen. */
  setLamps(n: number): void;
  /**
   * Row `row` is lit by `light`, known by `key` from plan to plan: its shadow begins `near` metres from a place `x`, `y`, `z` metres off the light (the world's axes). `late` where
   * the light has already burned without it: the shadow then fades in, where otherwise it is whole as the light comes on.
   */
  ask(row: number, key: string, light: THREE.PointLight | THREE.SpotLight, near: number, x: number, y: number, z: number, late: boolean): void;
  /** No row asks any more: before a new plan is put on. */
  askNone(): void;
}
