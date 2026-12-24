import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { THROUGH_GLASS_ADD, quadField } from '../../lib/effects'
import { globe } from '../../lib/globe'
import { LAMP_LIGHT, WINDOWS, onCabin, type Point } from '../../lib/layout'

const VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  attribute vec4 aAt;
  attribute vec4 aLook;
  varying vec2 vUv;
  varying vec4 vLook;
  varying float vPhase;
  void main() {
    vUv = uv;
    vLook = aLook;
    vPhase = aSeed.x * 40.0;
    // Upright in the world, but always turned to face the camera.
    vec4 mv = modelViewMatrix * vec4(aAt.x, aAt.y + uv.y * aAt.w, aAt.z, 1.0);
    mv.x += position.x * aLook.w;
    gl_Position = projectionMatrix * mv;
  }`

const FRAGMENT = /* glsl */ `
  uniform float uTime, uDay, uGain, uFoot;
  varying vec2 vUv;
  varying vec4 vLook;
  varying float vPhase;
  void main() {
    float x = abs(vUv.x - 0.5) * 2.0;
    float v = clamp(vUv.y, 0.0, 1.0);
    // A thin bright core inside a wide, soft column.
    float column = exp(-x * x * 55.0) * 0.75 + exp(-x * x * 7.0) * 0.42;
    column *= 1.0 - smoothstep(0.7, 1.0, x);
    float rise = smoothstep(0.0, uFoot, v) * pow(1.0 - v, 1.25);
    // Drifting ice plates make the light crawl upwards in faint bands.
    float shimmer = 0.78 + 0.14 * sin(v * 21.0 - uTime * 1.9 + vPhase)
      + 0.10 * sin(v * 47.0 - uTime * 3.3 + vPhase * 1.7) + 0.08 * sin(uTime * 1.1 + vPhase);
    float a = column * rise * shimmer * uGain * mix(1.0, 0.045, uDay);
    gl_FragColor = vec4(vLook.rgb * 1.35, a);
  }`

const AMBER = [1, 0.62, 0.26]
const GOLD = [1, 0.74, 0.4]

/** Stops each pillar short of the dome above it. */
const headroom = ([x, y, z]: Point, half: number) => {
  const r = Math.hypot(x, z) + half
  return Math.sqrt(Math.max(0, 1.88 * 1.88 - r * r)) - y
}

const SOURCES: { at: Point; width: number; color: number[]; tall: number }[] = [
  { at: LAMP_LIGHT, width: 0.3, color: GOLD, tall: 1 },
  { at: WINDOWS[0], width: 0.26, color: AMBER, tall: 0.88 },
  { at: WINDOWS[1], width: 0.26, color: AMBER, tall: 0.95 },
  { at: onCabin([0.56, 0.3, 0]), width: 0.2, color: AMBER, tall: 0.75 },
]

/** Columns of light standing over the lantern and the cabin windows. */
export function LightPillars() {
  const mesh = useMemo(
    () =>
      quadField({
        count: SOURCES.length,
        seed: 5,
        renderOrder: 15,
        data: {
          aAt: (i) => {
            const { at, width, tall } = SOURCES[i]
            return [...at, headroom(at, width / 2) * tall]
          },
          aLook: (i) => [...SOURCES[i].color, SOURCES[i].width],
        },
        material: {
          ...THROUGH_GLASS_ADD,
          uniforms: { uGain: { value: 0.95 }, uFoot: { value: 0.05 } },
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          side: THREE.DoubleSide,
        },
      }),
    [],
  )
  return <primitive object={mesh} />
}

const HORIZON = [AMBER, [0.55, 0.78, 1], [1, 0.5, 0.42], GOLD, [0.72, 0.6, 1]]

/** The lights of a far-off town, drawn up into the sky along the horizon. */
export function HorizonPillars() {
  const mesh = useMemo(
    () =>
      quadField({
        count: 64,
        seed: 18,
        renderOrder: -55,
        data: {
          aAt: (i, rnd) => {
            const a = ((i + rnd() * 0.8) / 64) * Math.PI * 2
            return [Math.sin(a) * 31, -6.5, Math.cos(a) * 31, 6 + rnd() * 6]
          },
          aLook: (_, rnd) => [...HORIZON[Math.floor(rnd() * HORIZON.length)], 0.6 + rnd() * 0.9],
        },
        material: {
          ...THROUGH_GLASS_ADD,
          uniforms: { uGain: { value: 0.42 }, uFoot: { value: 0.4 } },
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          side: THREE.DoubleSide,
        },
      }),
    [],
  )
  useFrame(() => {
    mesh.visible = globe.day < 0.995
  })
  return <primitive object={mesh} />
}
