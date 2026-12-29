// Types for `looks.js` (the space body viewer's looks: the slots, the layers' starts, the shipped half and the private table's
// seam), the little the game's TypeScript reads (the GPU port's pass 2, wave 5, maker L: `privateSky.ts`). The module is the
// viewer's plain JavaScript and stays as it is.
/* eslint-disable @typescript-eslint/no-explicit-any */

/** A complete look from a partial description: every slot and setting present. */
export function makeLook(part: Record<string, any>): Record<string, any>;
/** The looks that are a model of ours, by id: built in, never saved. */
export const MODEL_LOOKS: Readonly<Record<string, Record<string, any>>>;
/** Whether an id is a model's look. */
export function isModelLook(id: unknown): id is string;
/** A model's look by its id, or null. */
export function modelLook(id: unknown): Record<string, any> | null;
/** The owner's station drawn from layers: its id, the name it was saved under and its name beside the model. */
export const DRAWN_STATION: { readonly id: string; readonly was: string; readonly name: string };
/** The places of a file of choices (its looks, its uses) that name the drawn station as nobody's choice: the model hangs there. */
export function drawnStationUnchosen(looks: Readonly<Record<string, any>> | null | undefined, uses: Readonly<Record<string, unknown>> | null | undefined): string[];
/** His private table handed in (`{ meshes, halos, rings, parts }`): false where it is not of that shape. */
export function usePrivateLooks(table: unknown, from?: string): boolean;
/** Where the private table came from and how many looks it made. */
export function privateLooks(): { from: string; looks: number };
export const MESHES: Record<string, any>;
export const HALOS: Record<string, any>;
export const RINGS: Record<string, any>;
