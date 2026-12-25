// A cloud type's height curve as its own page holds it now, for the tests that work a cut beside the game's: full to, and top at.
import { CLOUD_TYPES, type CloudTypeId } from '../../../src/sky/clouds/cloudLayers.ts';
import { SHEET_OF_TYPE, SK, baseOf } from '../../../src/sky/clouds/cloudSheets.ts';

/** The two ends of a type's curve: the share of the cloud's height it is full to, and the share its top is at. */
export function curveOf(type: CloudTypeId): [number, number] {
  const t = SHEET_OF_TYPE[CLOUD_TYPES.indexOf(type)];
  return [baseOf(t, SK.from), baseOf(t, SK.to)];
}
