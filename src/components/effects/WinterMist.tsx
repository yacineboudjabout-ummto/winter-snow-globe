import { useMemo } from 'react'
import { NOISE, THROUGH_GLASS_MIX, quadField } from '../../lib/effects'
import { POND, groundHeight, pathX } from '../../lib/globe'
import { onCliff } from '../../lib/layout'

const COUNT = 40

/** Low fog that pools over the pond, boils up at the falls and crosses the path. */
export default function WinterMist() {
  const mesh = useMemo(
    () =>
      quadField({
        count: COUNT,
        seed: 77,
        renderOrder: 13,
        data: {
          aAt: (i, rnd) => {
            const a = rnd() * Math.PI * 2
            let x: number
            let z: number
            let grow = 1
            if (i % 5 < 2) {
              const r = Math.sqrt(rnd()) * 0.5
              x = POND.x - 0.06 + Math.cos(a) * r
              z = POND.z + Math.sin(a) * r * 0.85
            } else if (i % 5 === 2) {
              const foot = onCliff([(rnd() - 0.5) * 0.5, 0, 0.42 + rnd() * 0.16])
              x = foot[0]
              z = foot[2]
              grow = 0.85
            } else if (i % 5 === 3) {
              z = 0.35 + rnd() * 1
              x = pathX(z) + (rnd() - 0.5) * 0.3
            } else {
              const r = 0.5 + rnd() * 0.85
              x = Math.cos(a) * r
              z = Math.sin(a) * r
              grow = 1.15
            }
            return [x, groundHeight(x, z), z, grow]
          },
        },
        material: {
          ...THROUGH_GLASS_MIX,
          vertexShader: /* glsl */ `
            attribute vec4 aSeed;
            attribute vec4 aAt;
            uniform float uTime, uEnergy;
            varying vec2 vUv;
            varying vec4 vSeed;
            varying float vLife;
            void main() {
              vUv = uv;
              vSeed = aSeed;
              // Each wisp forms, drifts and dissolves; it is invisible when it restarts.
              float life = fract(uTime * (0.028 + aSeed.w * 0.018) + aSeed.x);
              vLife = smoothstep(0.0, 0.3, life) * (1.0 - smoothstep(0.65, 1.0, life));
              float s = aSeed.y * 6.28;
              vec2 size = vec2(0.72 + aSeed.y * 0.42, 0.24 + aSeed.z * 0.15) * aAt.w * (0.8 + life * 0.4);
              vec3 at = aAt.xyz;
              at.x += (life - 0.5) * 0.42 * cos(s) + 0.05 * sin(uTime * 0.2 + s);
              at.z += (life - 0.5) * 0.42 * sin(s);
              at.y += size.y * 0.3 + life * 0.05 + uEnergy * 0.12;
              // Leave room for the wisp's own width, so it never crosses the glass.
              float room = sqrt(max(0.0, 1.88 * 1.88 - at.y * at.y)) - size.x * 0.5;
              at.xz *= min(1.0, room / max(length(at.xz), 0.001));
              vec4 mv = modelViewMatrix * vec4(at, 1.0);
              mv.xy += position.xy * size;
              // Nudged towards the eye, so the ground doesn't slice it in a hard line.
              mv.z += 0.10;
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: /* glsl */ `
            uniform float uTime, uDay, uEnergy;
            varying vec2 vUv;
            varying vec4 vSeed;
            varying float vLife;
            ${NOISE}
            void main() {
              vec2 q = (vUv - 0.5) * 2.0;
              float soft = clamp(1.0 - dot(q, q), 0.0, 1.0);
              vec2 flow = vUv * vec2(3.2, 1.7) + vec2(uTime * 0.09 + vSeed.x * 20.0, vSeed.y * 20.0 - uTime * 0.02);
              flow += (fbm2(flow * 0.8 + uTime * 0.04) - 0.5) * 1.3;
              float wisp = smoothstep(0.18, 0.82, fbm2(flow));
              float a = soft * soft * (0.25 + 0.75 * wisp) * vLife;
              a *= mix(0.52, 0.30, uDay) * (1.0 - uEnergy * 0.45);
              vec3 c = mix(vec3(0.36, 0.49, 0.74), vec3(0.96, 0.985, 1.0), uDay);
              // Lit from above, shaded below: enough to read as volume.
              c *= 0.84 + 0.22 * smoothstep(-0.7, 0.7, q.y + (wisp - 0.5) * 0.8);
              gl_FragColor = vec4(c, a);
            }`,
        },
      }),
    [],
  )
  return <primitive object={mesh} />
}
