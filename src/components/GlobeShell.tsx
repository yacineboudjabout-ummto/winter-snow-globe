import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { ENGRAVING } from '../data/notes'
import { dome } from '../lib/effects'
import { GLASS_RADIUS, uniforms } from '../lib/globe'
import { setIceRefraction } from '../lib/materials'
import { brass, plaqueSurface, tiled, walnut } from '../lib/textures'

/** Underside of the felt pads: the globe rocks around it. */
export const BASE_BOTTOM = -2.535
export const BASE_RADIUS = 1.82

const PROFILE: [number, number][] = [
  [0, -1.42],
  [1.46, -1.38],
  [1.58, -1.37],
  [1.65, -1.4],
  [1.67, -1.46],
  [1.65, -1.52],
  [1.59, -1.55],
  [1.585, -1.57],
  [1.585, -1.9],
  [1.585, -2.2],
  [1.6, -2.22],
  [1.7, -2.24],
  [1.79, -2.29],
  [1.82, -2.35],
  [1.82, -2.42],
  [1.78, -2.49],
  [1.72, -2.5],
  [0, -2.5],
]

/**
 * Two corrections to the stock glass shader. Its 4% of untransmitted light is
 * drawn as white paint, which fogs the dome; and even a trace of roughness
 * blurs everything inside, though thin polished glass only softens reflections.
 */
function clearGlass(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <transmission_fragment>", "totalDiffuse = vec3(0.0);\n#include <transmission_fragment>")
    .replace(
      "#include <transmission_pars_fragment>",
      THREE.ShaderChunk.transmission_pars_fragment.replace("log2( transmissionSamplerSize.x )", "0.12 * log2( transmissionSamplerSize.x )"),
    )
}

/** Polished glass. `light` swaps the refraction pass for plain blending on slow devices. */
export function Glass({ light }: { light: boolean }) {
  useLayoutEffect(() => {
    dome.refracts = !light
    setIceRefraction(!light)
  }, [light])

  const rim = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        // Premultiplied: alpha 0 adds light (night), alpha > 0 also covers (frost, day edge).
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uDay: uniforms.uDay },
        vertexShader: /* glsl */ `
          varying vec3 vN, vV, vP;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            vP = normalize(position);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uDay;
          varying vec3 vN, vV, vP;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float noise(vec3 p) {
            vec3 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
              mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
              f.z);
          }
          // Four soft-edged panes between two radii, centred on an angle.
          float pane(vec2 n, float angle, float spread, float inner, float outer) {
            float r = length(n);
            float a = (mod(atan(n.y, n.x) - angle + 3.14159, 6.28318) - 3.14159) / spread;
            float b = (r - inner) / (outer - inner) * 2.0 - 1.0;
            float shape = (1.0 - smoothstep(0.80, 1.0, abs(a))) * (1.0 - smoothstep(0.78, 1.0, abs(b)));
            float bars = smoothstep(0.03, 0.10, abs(a)) * smoothstep(0.04, 0.12, abs(b));
            return shape * bars * (0.55 + 0.45 * a * a + 0.25 * b);
          }
          void main() {
            float f = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
            float edge = pow(f, 3.2);
            // Icy from above, warm where the base lights bounce up.
            vec3 tint = mix(vec3(0.95, 0.62, 0.32), vec3(0.42, 0.62, 1.0), smoothstep(-0.7, 0.1, vP.y));
            vec3 n = normalize(vN);
            // A tall studio window, bent around the upper left of the sphere, and a
            // fainter patch of sky opposite it.
            float arc = pane(n.xy, 2.38, 0.30, 0.64, 0.90) + pane(n.xy, -0.62, 0.17, 0.78, 0.91) * 0.45;
            float glint = exp(-420.0 * dot(n.xy - vec2(0.36, 0.60), n.xy - vec2(0.36, 0.60))) * 0.7;
            vec3 shine = vec3(0.80, 0.90, 1.0) * (arc * 0.11 + glint * 0.28);
            vec3 light = tint * edge * 0.62 + shine;
            float cover = 0.0;
            // By day a clear dome reads by its cool, slightly darker edge.
            vec3 dayLight = vec3(0.80, 0.90, 1.0) * edge * 0.85 + shine * 2.6;
            light = mix(light, dayLight, uDay);
            cover = edge * 0.80 * uDay + (arc * 0.20 + glint * 0.5) * uDay;

            // Condensation frozen to the glass: dense at the seal, then upright needles
            // of ice that thin out into bare glass just above the snow line.
            float n1 = noise(vP * 7.0), n2 = noise(vP * vec3(26.0, 9.0, 26.0)), n3 = noise(vP * 130.0);
            float needle = noise(vP * vec3(88.0, 7.0, 88.0));
            float reach = -0.49 + 0.10 * n1 + 0.07 * n2 + 0.07 * needle;
            float frost = 1.0 - smoothstep(reach - 0.17, reach + 0.03, vP.y);
            frost *= 0.50 + 0.16 * n2 + 0.14 * n3 + 0.12 * needle;
            vec3 frostColor = mix(vec3(0.21, 0.27, 0.40), vec3(0.93, 0.97, 1.0), uDay);
            light = light * (1.0 - frost) + frostColor * frost;
            cover = cover * (1.0 - frost) + frost;
            gl_FragColor = vec4(light, cover);
          }`,
      }),
    [],
  )

  return (
    <>
      <mesh renderOrder={5}>
        <sphereGeometry args={[GLASS_RADIUS, 64, 48]} />
        {light ? (
          <meshPhysicalMaterial
            key="light"
            color="#cfe2ff"
            transparent
            opacity={0.03}
            ior={1.1}
            roughness={0.04}
            depthWrite={false}
          />
        ) : (
          <meshPhysicalMaterial
            key="full"
            onBeforeCompile={clearGlass}
            color="#ffffff"
            transmission={0.96}
            ior={1.52}
            thickness={0.6}
            roughness={0.04}
            clearcoat={1}
            clearcoatRoughness={0.03}
            metalness={0}
            attenuationColor="#dcebff"
            attenuationDistance={9}
            specularIntensity={1}
            depthWrite={false}
          />
        )}
      </mesh>
      <mesh renderOrder={30} material={rim}>
        <sphereGeometry args={[GLASS_RADIUS * 1.002, 64, 48]} />
      </mesh>
    </>
  )
}

const PLAQUE = { halfWidth: 0.8, halfHeight: 0.245, corner: 0.09, inner: 1.57, outer: 1.645, bevel: 0.018 }

/** Rounded plate with a bevelled lip, bent to the curve of the base. */
function plaqueGeometry() {
  const { halfWidth: w, halfHeight: h, corner: c, inner, outer, bevel } = PLAQUE
  const xs: number[] = []
  for (let i = 0; i <= 10; i++) xs.push(-w + c * (1 - Math.cos((i / 10) * (Math.PI / 2))))
  for (let i = 1; i < 40; i++) xs.push(-w + c + (i / 40) * 2 * (w - c))
  for (let i = 10; i >= 0; i--) xs.push(w - c * (1 - Math.cos((i / 10) * (Math.PI / 2))))

  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const rows = 8
  const columns = [{ x: -w, r: inner }, ...xs.map((x) => ({ x, r: 0 })), { x: w, r: inner }]
  for (const { x, r } of columns) {
    const over = Math.max(0, Math.abs(x) - (w - c))
    const half = h - c + Math.sqrt(Math.max(0, c * c - over * over))
    const lip = Math.max(0.001, Math.min(1, (w - Math.abs(x)) / bevel))
    const face = r || outer - bevel * (1 - lip)
    const profile: [number, number][] = [
      [-half, inner],
      [-half, Math.min(face, outer - bevel)],
      [-half + bevel, face],
      [-half + bevel * 1.6, face],
      [half - bevel * 1.6, face],
      [half - bevel, face],
      [half, Math.min(face, outer - bevel)],
      [half, inner],
    ]
    for (const [y, radius] of profile) {
      const a = x / outer
      pos.push(Math.sin(a) * radius, y, Math.cos(a) * radius)
      uv.push(0.5 + x / (2 * w), 0.5 + y / (2 * h))
    }
  }
  for (let i = 0; i < columns.length - 1; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const p = i * rows + j
      const q = p + rows
      idx.push(p, q, p + 1, q, q + 1, p + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function WoodenBase() {
  const wood = useMemo(() => tiled(walnut(), 2, 1), [])
  const metal = useMemo(() => tiled(brass(), 8, 1), [])
  const points = useMemo(() => {
    // Resampled so the turned mouldings curve instead of faceting.
    const curve = new THREE.CatmullRomCurve3(
      PROFILE.map(([r, y]) => new THREE.Vector3(r, y, 0)).reverse(),
      false,
      "catmullrom",
      0.12,
    )
    return curve.getPoints(110).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y))
  }, [])
  const plate = useMemo(plaqueGeometry, [])
  const art = useMemo(() => plaqueSurface(ENGRAVING, PLAQUE.halfWidth / PLAQUE.halfHeight), [])

  return (
    <>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[points, 128]} />
        <meshPhysicalMaterial {...wood} normalScale={[0.38, 0.38]} clearcoat={0.7} clearcoatRoughness={0.2} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.5
        return (
          <mesh key={i} position={[Math.cos(a) * 1.55, -2.517, Math.sin(a) * 1.55]}>
            <cylinderGeometry args={[0.16, 0.16, 0.036, 24]} />
            <meshStandardMaterial color="#1c2a24" roughness={1} />
          </mesh>
        )
      })}
      {/* Brass collar where the glass meets the wood, and a thin inlay below */}
      <mesh position={[0, -1.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.5, 0.035, 16, 128]} />
        <meshStandardMaterial {...metal} metalness={1} />
      </mesh>
      <mesh position={[0, -2.215, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.6, 0.014, 10, 128]} />
        <meshStandardMaterial {...metal} metalness={1} />
      </mesh>
      <mesh geometry={plate} position={[0, -1.882, 0]}>
        <meshStandardMaterial
          {...art}
          normalScale={[1.4, 1.4]}
          metalness={0.9}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  )
}
