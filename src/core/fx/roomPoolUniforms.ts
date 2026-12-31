// The ambient occlusion's uniforms for the rooms' pool's spots (Map-maker II's wave of the rooms' lights): those the frame lit,
// into the GTAO program's own arrays (`ssaoGtaoFrag`'s variant, built only where the session built such slots). Out of `ssao.ts`
// so a node test fills the very uniforms from a record the pool filled.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, nothing that touches the
// page at load.

import type { FxRoomLights } from './lights.ts';

/** The GTAO program's uniforms for the rooms' pool's spots. */
export interface RoomPoolUniforms {
  uRoomSpotPos: { value: Float32Array };
  uRoomSpotDir: { value: Float32Array };
  uRoomSpotCone: { value: Float32Array };
  uRoomSpotCount: { value: number };
}

/**
 * The rooms' pool's spots the frame lit (`FxLights.rooms`) with their cones into the GTAO program's own arrays, as many as its
 * text takes (`spots`; nought writes nothing), and only where the rooms' set applies (`useRegion`). Nothing is made.
 */
export function fillRoomPoolUniforms(g: RoomPoolUniforms, R: FxRoomLights, useRegion: boolean, spots: number): void {
  if (spots > 0) {
    const sp = g.uRoomSpotPos.value;
    const sd = g.uRoomSpotDir.value;
    const sc = g.uRoomSpotCone.value;
    let m = 0;
    if (useRegion) {
      for (let i = 0; i < R.spotCount && m < spots; i++, m++) {
        const s = R.spots[i];
        sp[m * 4] = s.position.x;
        sp[m * 4 + 1] = s.position.y;
        sp[m * 4 + 2] = s.position.z;
        sp[m * 4 + 3] = s.distance;
        sd[m * 4] = s.direction.x;
        sd[m * 4 + 1] = s.direction.y;
        sd[m * 4 + 2] = s.direction.z;
        sd[m * 4 + 3] = s.luminance;
        sc[m * 3] = s.coneCos;
        sc[m * 3 + 1] = s.penumbraCos;
        sc[m * 3 + 2] = s.decay;
      }
    }
    g.uRoomSpotCount.value = m;
  }
}
