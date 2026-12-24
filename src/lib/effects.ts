import * as THREE from 'three'
import { INNER_RADIUS, seeded, uniforms } from './globe'

const R = INNER_RADIUS.toFixed(2)

/** GLSL value noise shared by the effects. */
export const NOISE = /* glsl */ `
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm2(vec2 p) {
    return noise2(p) * 0.55 + noise2(p * 2.1 + 7.3) * 0.28 + noise2(p * 4.3 + 1.7) * 0.17;
  }
`

/**
 * The shared snow vortex. Each particle owns a height (`h`) that wraps, and a
 * share (`rho`) of whatever horizontal room the sphere has there. Its radius is
 * always a fraction of the sphere's own, so nothing can leave the glass.
 * Shaking drives every layer through the same three uniforms.
 */
export const vortex = (fall: string) => /* glsl */ `
  float h = fract(aSeed.x - uFall * ${fall});
  float y = mix(-0.98, ${R} * 0.95, h);
  y += uEnergy * 0.3 * sin(uTime * (3.0 + aSeed.z * 4.0) + aSeed.w * 6.28) * h * (1.0 - h) * 4.0;
  float room = sqrt(max(0.0, ${R} * ${R} - y * y)) * 0.95;

  float rho = sqrt(aSeed.z);
  rho += 0.07 * sin(uTime * (0.5 + aSeed.y) + aSeed.x * 40.0);
  rho += 0.03 * sin(uTime * 1.7 + y * 4.0 + aSeed.w * 6.28);
  rho += uEnergy * 0.16 * sin(uTime * 2.6 + aSeed.x * 30.0);
  rho = clamp(abs(rho), 0.0, 1.0);

  float angle = aSeed.w * 6.2832 + uSwirl * (0.65 + 0.7 * (1.0 - rho) + aSeed.y * 0.3);
  angle += 0.16 * sin(uTime * (0.4 + aSeed.z * 0.6) + aSeed.y * 20.0);
  p = vec3(cos(angle) * rho * room, y, sin(angle) * rho * room);

  // Fade at the wrap so particles appear and melt away softly.
  float fade = smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.9, 1.0, h));
`

/** Pulls a sprite back so that even its edge stays behind the glass. */
export const CONTAIN = /* glsl */ `
  p *= min(1.0, (${R} - size * 0.5) / max(length(p), 0.001));
`

/**
 * Blending for effects that should be seen *through* the dome. Leaving
 * `transparent` off puts them in the pass the glass refracts, so they bend with
 * the scenery instead of lying on top of it; custom blending still applies.
 */
export const THROUGH_GLASS_ADD = {
  transparent: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
} as const
export const THROUGH_GLASS_MIX = {
  transparent: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const

/** Whether the dome currently refracts (it stops doing so on slow devices). */
export const dome = { refracts: true }

/**
 * The glass redraws everything inside the dome from its own buffer, so drawing
 * it in the main pass as well would be wasted. This skips that second draw for a
 * whole group, which roughly halves the cost of a frame. The range is restored
 * straight after, because the shadow pass uses the same geometry.
 */
export function onlyThroughGlass(group: THREE.Object3D) {
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
    const geometry = o.geometry as THREE.BufferGeometry
    o.onBeforeRender = (renderer) => {
      const target = renderer.getRenderTarget() as THREE.WebGLRenderTarget | null
      if (dome.refracts && !target?.texture.generateMipmaps) geometry.setDrawRange(0, 0)
    }
    o.onAfterRender = () => geometry.setDrawRange(0, Infinity)
  })
}

interface Field {
  count: number
  seed: number
  /** Extra per-instance vec4 data. */
  data?: Record<string, (i: number, rnd: () => number) => number[]>
  material: THREE.ShaderMaterialParameters
  renderOrder: number
}

/** Many quads in one draw call. Each carries `aSeed` (four randoms, 0..1). */
export function quadField({ count, seed, data = {}, material, renderOrder }: Field) {
  const rnd = seeded(seed)
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const seeds = Float32Array.from({ length: count * 4 }, rnd)
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4))
  for (const [name, make] of Object.entries(data)) {
    const values = Float32Array.from(Array.from({ length: count }, (_, i) => make(i, rnd)).flat())
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(values, 4))
  }
  geometry.instanceCount = count
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({ ...material, uniforms: { ...uniforms, ...material.uniforms } }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = renderOrder
  mesh.raycast = () => {}
  return mesh
}
