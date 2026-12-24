import { useMemo } from 'react'
import * as THREE from 'three'
import { CONTAIN, THROUGH_GLASS_MIX, quadField, vortex } from '../../lib/effects'
import { LAMP_LIGHT, WINDOWS } from '../../lib/layout'
import { SoftPoints } from '../SoftPoints'

const vec3 = (p: readonly number[]) => `vec3(${p.map((n) => n.toFixed(3)).join(', ')})`

/** Flakes near the windows and the lantern pick up their warm light at night. */
const WARMTH = /* glsl */ `
  float warm = exp(-2.8 * distance(p, ${vec3(WINDOWS[1])})) + exp(-3.2 * distance(p, ${vec3(LAMP_LIGHT)}));
  vec3 night = mix(vec3(0.66, 0.90, 1.35), vec3(1.15, 0.84, 0.48), clamp(warm * 1.4, 0.0, 0.85));
  color = mix(night, vec3(1.0), uDay);
`

/** Fine, quick grains. */
const TINY = /* glsl */ `
  ${vortex('(1.1 + aSeed.y * 1.1)')}
  size = mix(0.013, 0.026, aSeed.y) * (1.0 + uEnergy * 0.7);
  alpha = fade * 0.85;
  ${WARMTH}
  ${CONTAIN}
`

/** Soft, slower flakes, each with a little glow of its own at night. */
const MEDIUM = /* glsl */ `
  ${vortex('(0.55 + aSeed.y * 0.5)')}
  size = mix(0.030, 0.052, aSeed.y * aSeed.y) * (1.0 + uEnergy * 0.5) * mix(1.25, 0.9, uDay);
  alpha = fade * 0.9;
  ${WARMTH}
  color *= mix(1.25, 1.0, uDay);
  ${CONTAIN}
`

/** Six-sided crystals, tumbling in three dimensions. */
function Crystals() {
  const mesh = useMemo(
    () =>
      quadField({
        count: 130,
        seed: 23,
        renderOrder: 21,
        material: {
          ...THROUGH_GLASS_MIX,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            attribute vec4 aSeed;
            uniform float uTime, uFall, uSwirl, uEnergy, uDay;
            varying vec2 vUv;
            varying vec4 vColor;
            varying float vKind;
            void main() {
              vec3 p = vec3(0.0);
              vec3 color = vec3(1.0);
              ${vortex('(0.34 + aSeed.y * 0.4)')}
              float size = mix(0.07, 0.15, aSeed.y * aSeed.y) * (1.0 + uEnergy * 0.2);
              ${CONTAIN}

              float spin = 1.0 + uEnergy * 3.0;
              float a = aSeed.w * 6.28 + uTime * (0.25 + aSeed.x * 0.5);
              float b = aSeed.x * 6.28 + sin(uTime * (0.35 + aSeed.z * 0.4) + aSeed.y * 9.0) * 1.1;
              float c = aSeed.z * 6.28 + uTime * (aSeed.w - 0.5) * 0.9 + uSwirl * 0.5;
              mat3 rz = mat3(cos(a), sin(a), 0.0, -sin(a), cos(a), 0.0, 0.0, 0.0, 1.0);
              mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
              mat3 ry = mat3(cos(c), 0.0, -sin(c), 0.0, 1.0, 0.0, sin(c), 0.0, cos(c));
              mat3 turn = ry * rx * rz;
              vec4 mv = modelViewMatrix * vec4(p + turn * (position * size), 1.0);
              gl_Position = projectionMatrix * mv;

              // A crystal lying square to the eye flashes like a tiny mirror.
              vec3 n = normalize((modelViewMatrix * vec4(turn * vec3(0.0, 0.0, 1.0), 0.0)).xyz);
              float facing = abs(dot(n, normalize(mv.xyz)));
              float flash = pow(facing, 10.0);
              float breathe = 0.8 + 0.2 * sin(uTime * (0.8 + aSeed.x) * spin + aSeed.y * 30.0);
              vec3 night = mix(vec3(0.55, 1.25, 2.3), vec3(1.5, 1.75, 2.1), step(0.62, aSeed.z)) * (breathe + flash * 0.9);
              vec3 day = vec3(0.97, 0.99, 1.0) + flash * 0.9;
              vColor = vec4(mix(night, day, uDay), fade * mix(0.95, 0.9, uDay) * smoothstep(0.4, 1.1, -mv.z));
              vKind = aSeed.x;
              vUv = uv;
            }`,
          fragmentShader: /* glsl */ `
            uniform float uDay;
            varying vec2 vUv;
            varying vec4 vColor;
            varying float vKind;
            float bar(float d, float w) { return 1.0 - smoothstep(w * 0.55, w, abs(d)); }
            void main() {
              vec2 q = (vUv - 0.5) * 2.0;
              float r = length(q);
              // Fold the plane into one half of one arm: six-fold symmetry for free.
              float sector = 1.0471976;
              float a = mod(atan(q.y, q.x + 1e-5) + sector * 0.5, sector) - sector * 0.5;
              vec2 f = r * vec2(cos(a), abs(sin(a)));
              float ice = bar(f.y, 0.055) * (1.0 - smoothstep(0.82, 0.9, f.x));
              // Side branches at sixty degrees, shorter towards the tip.
              for (int i = 0; i < 3; i++) {
                float at = 0.34 + float(i) * (0.15 + vKind * 0.04);
                float len = (0.30 - float(i) * 0.075) * (0.8 + vKind * 0.4);
                vec2 b = vec2(f.x - at, f.y);
                float along = dot(b, vec2(0.5, 0.8660254));
                float off = dot(b, vec2(-0.8660254, 0.5));
                ice = max(ice, bar(off, 0.042) * step(0.0, along) * (1.0 - smoothstep(len * 0.8, len, along)));
              }
              // Hexagonal plate at the heart, with an etched ring.
              float hexa = f.x;
              ice = max(ice, (1.0 - smoothstep(0.17, 0.2, hexa)) * 0.6);
              ice = max(ice, bar(hexa - 0.2, 0.035));
              float halo = pow(max(0.0, 1.0 - r), 2.2) * mix(0.42, 0.0, uDay);
              float alpha = clamp(ice + halo, 0.0, 1.0) * vColor.a;
              if (alpha < 0.01) discard;
              gl_FragColor = vec4(vColor.rgb, alpha);
            }`,
        },
      }),
    [],
  )
  return <primitive object={mesh} />
}

/** Three depths of snowfall. Crisp by day; by night it glows icy blue. */
export default function GlowingSnowflakes() {
  return (
    <>
      <SoftPoints count={520} motion={TINY} core={0.4} seed={11} />
      <SoftPoints count={190} motion={MEDIUM} core={0.12} seed={29} />
      <Crystals />
    </>
  )
}
