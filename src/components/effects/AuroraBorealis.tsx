import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { NOISE, THROUGH_GLASS_ADD } from '../../lib/effects'
import { globe, uniforms } from '../../lib/globe'

interface Curtain {
  radius: number
  base: number
  height: number
  /** Arc covered, and the direction of its middle (0 = front). */
  arc: number
  facing: number
  strength: number
  fold: number
  phase: number
  /** How gradually the lower hem fades in (share of the height). */
  hem: number
  /** Keep every point inside this radius. */
  limit: number
}

const curtain = (c: Curtain, renderOrder: number) => {
  const material = new THREE.ShaderMaterial({
    ...THROUGH_GLASS_ADD,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: uniforms.uTime,
      uDay: uniforms.uDay,
      uShape: { value: new THREE.Vector4(c.radius, c.base, c.height, c.arc) },
      uExtra: { value: new THREE.Vector4(c.facing, c.fold, c.phase, c.limit) },
      uStrength: { value: c.strength },
      uHem: { value: c.hem },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uShape, uExtra;
      varying vec2 vUv;
      varying float vFold;
      void main() {
        vUv = uv;
        float t = uTime * 0.3 + uExtra.z;
        float s = uv.x * uShape.w;
        float a = uExtra.x + (uv.x - 0.5) * uShape.w;
        float wave = sin(s * 2.3 + t) * 0.6 + sin(s * 5.1 - t * 1.7) * 0.28 + sin(s * 11.0 + t * 2.3) * 0.12;
        float slope = cos(s * 2.3 + t) * 1.4 + cos(s * 5.1 - t * 1.7) * 1.4 + cos(s * 11.0 + t * 2.3) * 1.3;
        vFold = clamp(abs(slope) * 0.32, 0.0, 1.0);
        float r = uShape.x * (1.0 + uExtra.y * wave);
        float lift = 0.13 * sin(s * 1.6 - t * 0.9) + 0.06 * sin(s * 4.3 + t * 1.3);
        vec3 p = vec3(sin(a) * r, uShape.y + uShape.z * (lift + uv.y), cos(a) * r);
        // The crown leans inwards, following the curve of the dome.
        p.xz *= 1.0 - uv.y * 0.2;
        p *= min(1.0, uExtra.w / length(p));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDay, uStrength, uHem;
      uniform vec4 uShape, uExtra;
      varying vec2 vUv;
      varying float vFold;
      ${NOISE}
      void main() {
        float s = vUv.x * uShape.w;
        float t = uTime * 0.4 + uExtra.z;
        float v = clamp(vUv.y, 0.0, 1.0);
        // Fine vertical rays, each with its own height, over slow broad surges.
        float rays = noise2(vec2(s * 13.0 + t * 0.8, t * 0.5)) * 0.6 + noise2(vec2(s * 34.0 - t * 1.4, t * 0.8)) * 0.5;
        float surge = 0.35 + 0.95 * noise2(vec2(s * 1.7 - t * 0.6, t * 0.22 + 4.0));
        float reach = 1.0 + 1.5 * noise2(vec2(s * 8.0 + t * 0.6, 3.0));
        float crown = pow(max(0.0, 1.0 - v), reach);
        float hem = smoothstep(0.0, uHem, v);
        float edgeGlow = exp(-v * 13.0) * 0.8;
        float ends = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
        vec3 c = mix(vec3(0.07, 1.00, 0.44), vec3(0.06, 0.74, 0.92), smoothstep(0.14, 0.46, v));
        c = mix(c, vec3(0.60, 0.26, 1.00), smoothstep(0.36, 0.8, v));
        // Seen edge-on, a fold looks through more of the curtain.
        float a = hem * crown * ((0.28 + rays) * surge + edgeGlow * surge) * ends * (0.75 + 0.7 * vFold);
        gl_FragColor = vec4(c * 1.35, a * uStrength * (1.0 - uDay));
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 150, 12), material)
  mesh.frustumCulled = false
  mesh.renderOrder = renderOrder
  return mesh
}

const PI = Math.PI
const INSIDE: Curtain[] = [
  { radius: 1.42, base: 0.42, height: 1.02, arc: 3.9, facing: PI, strength: 0.62, fold: 0.13, phase: 0, hem: 0.09, limit: 1.88 },
  { radius: 1.08, base: 0.62, height: 0.95, arc: 3.4, facing: PI * 0.8, strength: 0.42, fold: 0.2, phase: 9, hem: 0.12, limit: 1.87 },
  { radius: 0.72, base: 0.95, height: 0.8, arc: 3.6, facing: PI * 1.25, strength: 0.3, fold: 0.24, phase: 21, hem: 0.16, limit: 1.86 },
]
const BEHIND: Curtain[] = [
  { radius: 30, base: -4.5, height: 15, arc: PI * 2, facing: PI / 2, strength: 0.14, fold: 0.07, phase: 3, hem: 0.34, limit: 1e4 },
  { radius: 36, base: -2, height: 14, arc: PI * 2, facing: PI * 1.6, strength: 0.1, fold: 0.09, phase: 14, hem: 0.4, limit: 1e4 },
]

/** Emerald, cyan and violet curtains under the dome. Night only. */
export function AuroraBorealis() {
  const meshes = useMemo(() => INSIDE.map((c, i) => curtain(c, 12 + i)), [])
  useFrame(() => meshes.forEach((m) => (m.visible = globe.day < 0.995)))
  return meshes.map((m) => <primitive key={m.uuid} object={m} />)
}

/** The same lights, softer, across the sky behind the globe. */
export function DistantAurora() {
  const meshes = useMemo(() => BEHIND.map((c, i) => curtain(c, -60 + i)), [])
  useFrame(() => meshes.forEach((m) => (m.visible = globe.day < 0.995)))
  return meshes.map((m) => <primitive key={m.uuid} object={m} />)
}
