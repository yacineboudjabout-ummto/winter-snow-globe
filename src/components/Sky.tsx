import { useMemo } from 'react'
import * as THREE from 'three'
import { uniforms } from '../lib/globe'
import { BASE_BOTTOM } from './GlobeShell'
import { SoftPoints } from './SoftPoints'

const STARS = /* glsl */ `
  float twinkle = 0.5 + 0.5 * sin(uTime * (0.5 + aSeed.x * 1.8) + aSeed.y * 6.28);
  size = mix(0.05, 0.26, pow(aSeed.z, 9.0));
  alpha = mix(0.25, 0.95, twinkle * twinkle) * mix(0.45, 1.0, aSeed.z) * (1.0 - uDay) * (1.0 - uDay);
  color = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.88, 0.68), step(0.78, aSeed.w));
`
const onSky = (_: number, rnd: () => number): [number, number, number] => {
  const y = rnd() * 1.7 - 0.7
  const a = rnd() * Math.PI * 2
  const r = Math.sqrt(Math.max(0, 1 - y * y))
  return [Math.cos(a) * r * 45, y * 45, Math.sin(a) * r * 45]
}

/** The sky in both moods, the stars, and the ground under the globe. */
export default function Sky() {
  const backdrop = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uDay: uniforms.uDay,
          uNightInner: { value: new THREE.Color('#0c1428') },
          uNightOuter: { value: new THREE.Color('#040711') },
          uDayTop: { value: new THREE.Color('#6fabe6') },
          uDayMid: { value: new THREE.Color('#a6cff3') },
          uDayLow: { value: new THREE.Color('#e3effa') },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uNightInner, uNightOuter, uDayTop, uDayMid, uDayLow;
          uniform float uDay;
          varying vec2 vUv;
          void main() {
            float d = distance(vUv, vec2(0.5, 0.5));
            // Night colours are lifted to offset the filmic curve in Grade.tsx.
            vec3 night = mix(uNightInner * 2.9, uNightOuter * 2.1, smoothstep(0.0, 0.68, d));
            vec3 day = mix(uDayLow, uDayMid, smoothstep(0.10, 0.50, vUv.y));
            day = mix(day, uDayTop, smoothstep(0.45, 1.0, vUv.y));
            // A touch of noise hides banding in the gradients.
            float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
            gl_FragColor = vec4(mix(night, day, uDay) + n * mix(0.0012, 0.006, uDay), 1.0);
          }`,
      }),
    [],
  )

  const floor = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uDay: uniforms.uDay },
        vertexShader: /* glsl */ `
          varying vec2 vP;
          void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uDay;
          varying vec2 vP;
          void main() {
            float r = length(vP);
            float shadow = 1.0 - smoothstep(1.55, 2.35, r);
            float pool = exp(-r * r * 0.11) * (1.0 - smoothstep(3.0, 5.0, r));
            vec4 night = vec4(vec3(0.07, 0.085, 0.16) * (1.0 - shadow * 0.96), max(pool * 0.75, shadow * 0.85));
            // The low sun is behind and to the right: the shadow stretches forward and left.
            vec2 axis = normalize(vec2(-0.80, -0.60));
            vec2 q = vec2(dot(vP, axis), dot(vP, vec2(-axis.y, axis.x)));
            float longShadow = 1.0 - smoothstep(0.9, 2.1, length(vec2((q.x - 1.0) * 0.62, q.y)));
            float contact = 1.0 - smoothstep(1.7, 2.0, r);
            float dark = max(longShadow * 0.55, contact * 0.8);
            vec4 day = vec4(mix(vec3(0.93, 0.965, 1.0), vec3(0.30, 0.45, 0.67), dark), max(pool * 0.7, dark) * (1.0 - smoothstep(4.0, 5.0, r)));
            gl_FragColor = mix(night, day, uDay);
          }`,
      }),
    [],
  )

  return (
    <>
      <mesh material={backdrop} frustumCulled={false} renderOrder={-100}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <SoftPoints count={5000} motion={STARS} place={onSky} core={0.1} seed={2} renderOrder={-50} outside />
      <mesh
        material={floor}
        position={[0, BASE_BOTTOM - 0.01, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={-40}
      >
        <circleGeometry args={[5, 64]} />
      </mesh>
    </>
  )
}
