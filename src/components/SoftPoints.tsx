import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { THROUGH_GLASS_ADD, THROUGH_GLASS_MIX } from '../lib/effects'
import { seeded, uniforms } from '../lib/globe'

/** Fragment snippets: read `q` (-1..1 across the sprite) and write `a`, optionally tinting `color`. */
const SHAPES = {
  soft: /* glsl */ `
    a = 1.0 - smoothstep(mix(uCore, max(uCore, 0.62), uDay * step(0.2, uCore)), 1.0, length(q));`,
  // Six-armed crystal with side branches, wrapped in a faint halo.
  flake: /* glsl */ `
    float s = sin(vSpin), c = cos(vSpin);
    q = mat2(c, -s, s, c) * q;
    float r = length(q);
    float sector = 1.0471976;
    float ang = mod(atan(q.y, q.x) + sector * 0.5, sector) - sector * 0.5;
    vec2 f = r * vec2(cos(ang), abs(sin(ang)));
    float arm = 1.0 - smoothstep(0.035, 0.11, f.y);
    float twig = 1.0 - smoothstep(0.03, 0.09, abs(f.y - (f.x - 0.36) * 0.8));
    twig *= step(0.36, f.x) * (1.0 - smoothstep(0.16, 0.24, f.y));
    float crystal = max(arm, twig) * (1.0 - smoothstep(0.78, 0.92, r));
    float halo = pow(max(0.0, 1.0 - r), 2.0) * mix(0.55, 0.12, uDay);
    a = clamp(crystal + halo, 0.0, 1.0);`,
  // Needle-sharp four-point sparkle.
  glint: /* glsl */ `
    vec2 b = abs(q);
    float cross4 = exp(-b.x * 22.0 - b.y * 4.5) + exp(-b.y * 22.0 - b.x * 4.5);
    a = min(1.0, cross4 + exp(-dot(q, q) * 45.0)) * (1.0 - smoothstep(0.8, 1.0, length(q)));`,
  // Out-of-focus droplet: thin centre, brighter rim.
  bokeh: /* glsl */ `
    float r = length(q);
    a = (0.45 + 0.55 * smoothstep(0.55, 0.88, r)) * (1.0 - smoothstep(0.88, 1.0, r));`,
}

interface Props {
  count: number
  /**
   * GLSL that moves one particle. It may read `position`, `aSeed` (4 randoms,
   * 0..1) and the shared uniforms, and writes `p`, `size` (world units),
   * `alpha`, `color` and `spin`.
   */
  motion: string
  /** Optional fixed starting positions. */
  place?: (i: number, rnd: () => number) => [number, number, number]
  shape?: keyof typeof SHAPES
  additive?: boolean
  /** For `soft`: where the soft edge starts. 0 = all blur, 1 = hard disc. */
  core?: number
  seed?: number
  renderOrder?: number
  /** Not inside the dome (the stars). */
  outside?: boolean
}

/** Particles animated entirely on the GPU. */
export function SoftPoints({
  count,
  motion,
  place,
  shape = 'soft',
  additive,
  core = 0,
  seed = 1,
  renderOrder = 20,
  outside = false,
}: Props) {
  const points = useMemo(() => {
    const rnd = seeded(seed)
    const pos = new Float32Array(count * 3)
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      if (place) pos.set(place(i, rnd), i * 3)
      for (let k = 0; k < 4; k++) seeds[i * 4 + k] = rnd()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))

    const material = new THREE.ShaderMaterial({
      ...(outside
        ? { transparent: true, depthWrite: false }
        : additive
          ? THROUGH_GLASS_ADD
          : THROUGH_GLASS_MIX),
      uniforms: { ...uniforms, uCore: { value: core } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uFall, uSwirl, uEnergy, uDay, uScale;
        varying vec4 vColor;
        varying float vSpin;
        void main() {
          vec3 p = position;
          vec3 color = vec3(1.0);
          float size = 0.03;
          float alpha = 1.0;
          float spin = 0.0;
          ${motion}
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(size * uScale / -mv.z, 1.5);
          // Anything right against the lens fades instead of filling the view.
          vColor = vec4(color, alpha * smoothstep(0.6, 1.7, -mv.z));
          vSpin = spin;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uCore, uDay;
        varying vec4 vColor;
        varying float vSpin;
        void main() {
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          float a = 0.0;
          ${SHAPES[shape]}
          a *= vColor.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vColor.rgb, a);
        }`,
    })

    const object = new THREE.Points(geometry, material)
    object.frustumCulled = false
    object.renderOrder = renderOrder
    object.raycast = () => {}
    return object
  }, [count, motion, place, shape, additive, core, seed, renderOrder, outside])

  useEffect(
    () => () => {
      points.geometry.dispose()
      points.material.dispose()
    },
    [points],
  )

  return <primitive object={points} />
}
