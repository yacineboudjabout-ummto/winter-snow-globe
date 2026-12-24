import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { globe, uniforms } from '../../lib/globe'

/** Where the winter sun sits in the sky behind the globe. */
export const SUN_IN_SKY = new THREE.Vector3(5.6, 0.7, -30)

/**
 * A 22 degree ice halo with its sun dogs, parhelic circle and upper tangent arc:
 * what low sun does in air full of ice crystals. Day only.
 */
export default function SunHalo() {
  const mesh = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: false,
      // Premultiplied: lets the halo both add light and darken the sky inside it.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: uniforms.uTime, uDay: uniforms.uDay },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() {
          vP = position.xy;
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDay;
        varying vec2 vP;
        float bell(float x, float w) { x /= w; return exp(-x * x); }
        // Ice bends red least, so it lines the inner edge.
        vec3 spectrum(float d, float w) {
          return vec3(bell(d + w * 0.55, w), bell(d, w) * 0.9, bell(d - w * 0.6, w * 1.15));
        }
        void main() {
          const float RING = 5.7;
          float d = length(vP);
          float shimmer = 0.92 + 0.08 * sin(uTime * 0.7 + vP.x * 0.6);

          vec3 light = vec3(1.0, 0.93, 0.80) * (bell(d, 0.30) * 2.4 + exp(-d * 2.2) * 0.55 + exp(-d * 0.75) * 0.28);
          light += spectrum(d - RING, 0.30) * vec3(0.30, 0.22, 0.20) * shimmer;
          light += vec3(0.10) * exp(-max(d - RING, 0.0) * 1.0) * smoothstep(-0.3, 0.3, d - RING);

          // Sun dogs: bright, coloured, with tails pointing away from the sun.
          float out1 = abs(vP.x) - RING - 0.12;
          float dog = bell(vP.y, 0.46 + 0.10 * max(out1, 0.0));
          light += spectrum(out1, 0.34) * dog * vec3(0.62, 0.46, 0.38) * shimmer;
          light += vec3(0.30) * dog * exp(-max(out1, 0.0) * 1.5) * smoothstep(-0.1, 0.25, out1);

          // Parhelic circle, and the arc resting on top of the ring.
          light += vec3(0.11) * bell(vP.y, 0.14) * smoothstep(0.6, 1.8, d) * exp(-d * 0.10);
          float arc = vP.y - RING - 0.10 * vP.x * vP.x;
          light += spectrum(arc, 0.28) * 0.26 * bell(vP.x, 1.5);

          float edge = 1.0 - smoothstep(7.4, 9.0, d);
          // The sky is visibly darker inside a real halo.
          float shade = (1.0 - smoothstep(RING - 0.5, RING, d)) * 0.15 * smoothstep(0.6, 3.4, d);
          gl_FragColor = vec4((light + shade * vec3(0.36, 0.58, 0.82)) * edge, shade * edge) * uDay;
        }`,
    })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), material)
    m.position.copy(SUN_IN_SKY)
    m.frustumCulled = false
    m.renderOrder = -58
    return m
  }, [])
  useFrame(() => {
    mesh.visible = globe.day > 0.005
  })
  return <primitive object={mesh} />
}
