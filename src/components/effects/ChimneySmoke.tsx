import { useMemo } from 'react'
import * as THREE from 'three'
import { NOISE, THROUGH_GLASS_MIX, quadField } from '../../lib/effects'
import { CHIMNEY_TOP } from '../../lib/layout'

/** Wood smoke: curls out of the flue, swells, then slides along under the dome. */
export default function ChimneySmoke() {
  const mesh = useMemo(
    () =>
      quadField({
        count: 44,
        seed: 17,
        renderOrder: 16,
        material: {
          ...THROUGH_GLASS_MIX,
          uniforms: { uFrom: { value: new THREE.Vector3(...CHIMNEY_TOP) } },
          vertexShader: /* glsl */ `
            attribute vec4 aSeed;
            uniform float uTime, uEnergy, uSwirl;
            uniform vec3 uFrom;
            varying vec2 vUv;
            varying float vLife, vSpin, vSeed;
            void main() {
              vUv = uv;
              float t = fract(uTime * 0.062 + aSeed.x);
              vLife = t;
              vSeed = aSeed.y;
              vSpin = aSeed.w * 6.28 + uTime * (aSeed.z - 0.5) * 0.7 + t * 2.5;
              float size = mix(0.085, 0.62, pow(t, 0.75));
              // Every puff follows the same slow snaking column, loosening as it climbs.
              float snake = uTime * 0.55 - t * 6.5;
              vec3 p = uFrom;
              p.y += 1.45 * t - 0.25 * t * t;
              p.x += sin(snake) * 0.11 * t + t * t * 0.55 + (aSeed.y - 0.5) * 0.22 * t;
              p.z += cos(snake * 0.8 + 1.0) * 0.10 * t + (aSeed.z - 0.5) * 0.22 * t;
              p.x += uEnergy * t * 0.25 * sin(uTime * 5.0 + aSeed.z * 6.28);
              // Against the glass it cannot rise further, so it spreads along the curve.
              p *= min(1.0, (1.86 - size * 0.5) / length(p));
              vec4 mv = modelViewMatrix * vec4(p, 1.0);
              mv.xy += position.xy * size;
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: /* glsl */ `
            uniform float uTime, uDay;
            varying vec2 vUv;
            varying float vLife, vSpin, vSeed;
            ${NOISE}
            void main() {
              vec2 q = (vUv - 0.5) * 2.0;
              float s = sin(vSpin), c = cos(vSpin);
              vec2 turned = mat2(c, -s, s, c) * q;
              float curl = fbm2(turned * 1.7 + vSeed * 30.0 + uTime * 0.12);
              float soft = clamp(1.0 - length(q) * (0.85 + curl * 0.45), 0.0, 1.0);
              float a = soft * soft * (3.0 - 2.0 * soft) * (0.35 + curl * 0.95);
              a *= smoothstep(0.0, 0.06, vLife) * pow(max(0.0, 1.0 - vLife), 1.2) * mix(0.42, 0.5, uDay);
              // Firelit at the flue, cooling to blue-grey; golden where the sun comes through.
              vec3 night = mix(vec3(0.95, 0.52, 0.22), vec3(0.30, 0.36, 0.50), smoothstep(0.0, 0.28, vLife));
              vec3 day = mix(vec3(0.98, 0.80, 0.56), vec3(0.90, 0.88, 0.88), smoothstep(0.0, 0.6, vLife));
              day *= 0.82 + 0.26 * smoothstep(-0.6, 0.6, q.y + q.x * 0.5 + (curl - 0.5));
              gl_FragColor = vec4(mix(night, day, uDay), a);
            }`,
        },
      }),
    [],
  )
  return <primitive object={mesh} />
}
