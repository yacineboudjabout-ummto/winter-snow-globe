import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded, uniforms } from './globe'
import { glacierIce, snowGrain, tiled } from './textures'

/** Direction of the sun or moon, shared with every shader that glints. */
export const sunDirection = { value: new THREE.Vector3(0.4, 0.6, 0.6).normalize() }

/**
 * Adds what makes snow look like snow: thousands of tiny mirror facets that
 * flash one at a time as the view moves, and blue light scattered back out of
 * the surface at shallow angles.
 */
function crystalline(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uDay = uniforms.uDay
  shader.uniforms.uSun = sunDirection
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;\nuniform float uDay;\nuniform vec3 uSun;')
    .replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      {
        vec3 eye = normalize(vViewPosition);
        vec3 toSun = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
        vec3 cell = floor(vGrain * 62.0);
        vec3 rnd = fract(sin(vec3(
          dot(cell, vec3(127.1, 311.7, 74.7)),
          dot(cell, vec3(269.5, 183.3, 246.1)),
          dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
        vec3 facet = normalize(normal + (rnd - 0.5) * 1.7);
        float flash = pow(max(dot(facet, normalize(eye + toSun)), 0.0), 220.0);
        vec3 inCell = fract(vGrain * 62.0) - 0.5 - (rnd - 0.5) * 0.4;
        flash *= 1.0 - smoothstep(0.12, 0.42, length(inCell));
        outgoingLight += mix(vec3(0.9, 1.2, 1.8) * 1.3, vec3(3.4, 3.2, 2.9), uDay) * flash;
        float grazing = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 2.0);
        outgoingLight += mix(vec3(0.010, 0.022, 0.055), vec3(0.010, 0.045, 0.11), uDay) * grazing;
      }
      #include <opaque_fragment>`,
    )
}

export function snowMaterial(repeat: number, options: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({
    ...tiled(snowGrain(), repeat, repeat),
    normalScale: new THREE.Vector2(0.85, 0.85),
    ...options,
  })
  m.onBeforeCompile = crystalline
  return m
}

/**
 * Refracting ice. Double-sided on purpose: three.js draws the back faces of
 * such objects into the buffer the dome looks through, which is the only way
 * glass seen through glass shows up at all.
 */
function iceMaterial(options: THREE.MeshPhysicalMaterialParameters) {
  return new THREE.MeshPhysicalMaterial({
    ...glacierIce(),
    normalScale: new THREE.Vector2(0.7, 0.7),
    ior: 1.31,
    roughness: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    attenuationColor: new THREE.Color('#6fc4ee'),
    side: THREE.DoubleSide,
    emissive: '#1f7fb5',
    ...options,
  })
}

let ice: { icicle: THREE.MeshPhysicalMaterial; sheet: THREE.MeshPhysicalMaterial } | undefined
/**
 * `icicle` is nearly clear and refracts. `sheet` is the thick, milky ice of the
 * falls: opaque, because only the far side of refracting ice shows through the
 * dome, and the far side of the falls is buried in the cliff.
 */
export const iceMaterials = () =>
  (ice ??= {
    icicle: iceMaterial({ transmission: 0.72, thickness: 0.05, attenuationDistance: 0.12, normalMap: null, emissiveIntensity: 0.1 }),
    sheet: iceMaterial({ emissiveIntensity: 0.07, clearcoat: 0.7, clearcoatRoughness: 0.12 }),
  })

/** Without the dome's refraction pass (slow devices), ice falls back to plain gloss. */
export function setIceRefraction(on: boolean) {
  iceMaterials().icicle.transmission = on ? 0.72 : 0
}

// ---------------------------------------------------------------- geometry

/** [x, y of the root, z, length, radius] */
export type Icicle = [number, number, number, number, number]

/** Hanging icicles with knobbly, slightly bent shafts, merged into one mesh. */
export function icicleGeometry(spots: Icicle[]) {
  return mergeGeometries(
    spots.map(([x, y, z, length, radius], n) => {
      const g = new THREE.ConeGeometry(radius, length, 9, 9, true)
      const pos = g.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const down = 0.5 - pos.getY(i) / length // 0 at the tip of the cone
        const ripple = (1 + 0.07 * Math.sin(down * 26 + n * 1.7) + 0.05 * Math.sin(down * 47 + n)) * (1 - 0.35 * down ** 8)
        const bend = (1 - down) ** 2 * radius * 0.7
        pos.setX(i, pos.getX(i) * ripple * Math.sqrt(Math.max(down, 0)) ** 0.5 + bend * Math.sin(n * 2.4))
        pos.setZ(i, pos.getZ(i) * ripple * Math.sqrt(Math.max(down, 0)) ** 0.5 + bend * Math.cos(n * 2.4))
      }
      g.rotateX(Math.PI)
      g.translate(x, y - length / 2, z)
      g.computeVertexNormals()
      return g
    }),
  )
}

/** A thick, wind-rounded slab of snow with an uneven, sagging lip. */
export function snowSlab(w: number, h: number, d: number, seed: number, bumps = 1, detail = 26) {
  const rnd = seeded(seed)
  const k = [rnd() * 6, rnd() * 6, rnd() * 6]
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(2, 2, 2, detail, Math.min(6, detail), detail)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g, 1e-4)
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i)
    const b = pos.getY(i)
    const c = pos.getZ(i)
    // Superellipsoid: a box whose every edge has melted round.
    const r = 1 / (Math.abs(a) ** 7 + Math.abs(b) ** 3 + Math.abs(c) ** 7) ** (1 / 7)
    const x = a * r
    const z = c * r
    const lumps =
      Math.sin(x * 5.1 + k[0]) * Math.cos(z * 4.3 + k[1]) * 0.16 + Math.sin(x * 11 + z * 9 + k[2]) * 0.07
    const edge = Math.max(Math.abs(x), Math.abs(z)) ** 6
    const sag = edge * (0.28 + 0.22 * Math.sin((x + z) * 9 + k[0]))
    const y = b * r * (b > 0 ? 1 + lumps * bumps : 1) - sag * bumps * (b > 0 ? 0.5 : 0.9)
    const spill = 1 + 0.025 * bumps * Math.sin(z * 13 + k[1]) + 0.02 * bumps * Math.sin(x * 17 + k[2])
    pos.setXYZ(i, (x * spill * w) / 2, (y * h) / 2, (z * spill * d) / 2)
    uv[i * 2] = (x * w) / 2
    uv[i * 2 + 1] = (z * d) / 2
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** Projects UVs along each triangle's dominant axis, so textures never smear. */
export function boxUV(source: THREE.BufferGeometry, scale: number) {
  const g = source.index ? source.toNonIndexed() : source
  const p = g.attributes.position
  const uv = new Float32Array(p.count * 2)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    b.cross(c)
    const [nx, ny, nz] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)]
    for (let j = i; j < i + 3; j++) {
      const u = nx > ny && nx > nz ? p.getZ(j) : p.getX(j)
      const v = ny >= nx && ny >= nz ? p.getZ(j) : p.getY(j)
      uv[j * 2] = u * scale
      uv[j * 2 + 1] = v * scale
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
