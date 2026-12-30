// A street lamp's own glass by the hour (`world/lamps/lampGlass.ts` marks it): a look on the node copy three makes of a classic material
// (`looks.ts`). Dark while the lamps are, and by night as bright as a light one can look into, so that the bloom takes it. Both are numbers the
// card reads once a render off the record of lamps, so evening builds nothing.
import { Vector4 } from 'three';
import * as TSL from 'three/tsl';
import { LAMP_FEED } from '../../sky/air/lampAir.ts';
import { isLampGlass } from '../../world/lamps/lampGlass.ts';
import { LAMP_TUNE } from '../../world/lamps/lampTune.ts';
import type { LookPart } from './looks.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { materialColor, materialEmissive, renderGroup, uniform, vec3, vec4 } = TSL as Any;

export const LAMP_GLASS_NUMBERS = {
  /** How bright burning glass is, times its own picture: past white, as a lamp's own round light is, and less, since a panel of it fills more of the picture. */
  lit: 5,
  /** What glass no light falls on shows of its picture while it does not burn: milky glass by daylight, a middling grey and no light. */
  day: 0.22,
} as const;

/** (what a burning lamp's glass is brighter by, the same for glass no light falls on, nothing, nothing). */
const GLASS: Any = uniform(new Vector4(0.5, 0.5, 0.5, 0.5))
  .setGroup(renderGroup)
  .onRenderUpdate((_f: unknown, self: Any) => {
    const lamps = LAMP_FEED.lamps;
    const lit = (lamps === null ? 1 : lamps.burn) * LAMP_TUNE.lamp * LAMP_GLASS_NUMBERS.lit;
    self.value.x = lit;
    self.value.y = lit > LAMP_GLASS_NUMBERS.day ? lit : LAMP_GLASS_NUMBERS.day;
  });

export const lampGlassPart: LookPart = {
  name: 'lampGlass',
  applies: (m: Any) => isLampGlass(m),
  apply(node: Any, m: Any) {
    if (m.isMeshBasicMaterial === true) {
      const c = vec4(node.colorNode ?? materialColor);
      node.colorNode = vec4(c.rgb.mul(GLASS.y), c.a);
    } else node.emissiveNode = vec3(node.emissiveNode ?? materialEmissive).mul(GLASS.x);
  },
};
