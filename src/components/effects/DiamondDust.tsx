import { CONTAIN, vortex } from '../../lib/effects'
import { SoftPoints } from '../SoftPoints'

/**
 * Freezing polar air: ice so fine it is invisible until a facet catches the sun.
 * Peaks by day, a faint shimmer at night.
 */
const DUST = /* glsl */ `
  ${vortex('(0.16 + aSeed.y * 0.22)')}
  float turn = uTime * (1.5 + aSeed.y * 3.4) + aSeed.x * 80.0;
  float flash = pow(max(0.0, 0.5 + 0.5 * sin(turn)), mix(16.0, 6.0, uDay));
  flash *= 0.6 + 0.4 * sin(uTime * 21.0 + aSeed.z * 60.0);
  flash = max(flash, 0.05);
  float big = pow(aSeed.w, 5.0);
  size = mix(0.04, 0.15, big) * (0.65 + 0.5 * flash) * mix(0.75, 1.15, uDay);
  alpha = fade * min(1.0, flash * mix(0.55, 1.6, uDay) * (1.0 + uEnergy));
  float hue = fract(aSeed.y * 7.0);
  vec3 sunlit = hue < 0.5 ? vec3(2.6, 2.6, 2.6) : hue < 0.78 ? vec3(1.2, 2.5, 3.0) : vec3(3.0, 2.2, 1.0);
  color = mix(vec3(0.9, 1.5, 2.3), sunlit, uDay);
  ${CONTAIN}
`

/** Larger crystals drifting just inside the glass, out of focus. */
const BOKEH = /* glsl */ `
  float lat = mix(-0.35, 1.15, aSeed.x) + 0.09 * sin(uTime * 0.17 + aSeed.z * 6.28);
  float lon = aSeed.y * 6.2832 + uTime * 0.02 * (aSeed.w + 0.4) + uSwirl * 0.22;
  size = mix(0.04, 0.12, aSeed.z * aSeed.z);
  p = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon)) * (1.86 - size * 0.5 - aSeed.w * 0.1);
  alpha = (0.5 + 0.5 * sin(uTime * 0.4 + aSeed.w * 6.28)) * mix(0.14, 0.32, uDay);
  color = mix(mix(vec3(0.45, 0.75, 1.0), vec3(0.65, 0.6, 1.0), aSeed.w), vec3(1.0), uDay);
`

export default function DiamondDust() {
  return (
    <>
      <SoftPoints count={680} motion={DUST} shape="glint" additive seed={37} renderOrder={22} />
      <SoftPoints count={20} motion={BOKEH} shape="bokeh" seed={71} renderOrder={23} />
    </>
  )
}
