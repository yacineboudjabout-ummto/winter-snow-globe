import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE } from '../lib/effects'
import { POND, seeded, uniforms } from '../lib/globe'
import { CLIFF, LAMP_LIGHT, WINDOWS, onCliff } from '../lib/layout'
import { iceMaterials, icicleGeometry, sunDirection, type Icicle } from '../lib/materials'
import { cliffRock } from '../lib/textures'

/** [x, y, z, half width, half height, half depth] of each rock mass. */
const ROCKS = [
  [-0.36, 0.26, -0.03, 0.2, 0.46, 0.25],
  [0.35, 0.32, -0.05, 0.2, 0.52, 0.26],
  [0, 0.34, -0.19, 0.36, 0.47, 0.22],
  [0, 0.15, 0.08, 0.3, 0.32, 0.17], // the ledge between the two drops
  [-0.27, 0.69, -0.13, 0.17, 0.2, 0.19],
  [0.27, 0.8, -0.15, 0.18, 0.2, 0.2],
  [-0.45, 0.05, 0.2, 0.15, 0.17, 0.16],
  [0.38, 0.08, 0.21, 0.16, 0.2, 0.17],
  [-0.53, 0.04, 0.5, 0.1, 0.1, 0.1],
  [0.37, -0.01, 0.62, 0.1, 0.09, 0.1],
] as const

/** Stratified crag: horizontal beds step in and out, and level ledges hold snow. */
function rockGeometry() {
  const rnd = seeded(52)
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const c = new THREE.Color()
  const stone = new THREE.Color('#c9ccd4')
  const snow = new THREE.Color(2.1, 2.2, 2.35) // lifts dark rock to white
  return mergeGeometries(
    ROCKS.map(([x, y, z, w, h, d]) => {
      let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 11)
      g.deleteAttribute('normal')
      g.deleteAttribute('uv')
      g = mergeVertices(g, 1e-4)
      const pos = g.attributes.position
      const k = rnd() * 20
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i)
        // Squaring off the sphere gives blocky, broken stone.
        const square = 1 / (p.x ** 4 + p.y ** 4 + p.z ** 4) ** 0.25
        p.multiplyScalar(0.45 + 0.55 * square)
        const wy = p.y * h + y
        const bed = wy * 15 + Math.sin(p.x * 2 + k) * 0.5
        const ledge = (bed - Math.floor(bed)) ** 3
        const crag =
          0.1 * Math.sin(p.x * 3.3 + k) * Math.cos(p.y * 2.9 + k) +
          0.05 * Math.sin(p.z * 5.3 + p.x * 4.1 + k) +
          0.018 * Math.sin(p.x * 13 + p.y * 9 + k) * Math.sin(p.z * 14 + k)
        const push = 1 + crag - ledge * 0.17
        pos.setXYZ(i, p.x * push * w + x, p.y * (1 + crag) * h + y, p.z * push * d + z)
      }
      g.computeVertexNormals()
      const normals = g.attributes.normal
      const colors = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) {
        n.fromBufferAttribute(normals, i)
        const drift = 0.12 * Math.sin(pos.getX(i) * 21 + k) + 0.08 * Math.sin(pos.getZ(i) * 33)
        c.copy(stone).lerp(snow, THREE.MathUtils.smoothstep(n.y + drift, 0.34, 0.6))
        c.toArray(colors, i * 3)
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      // One slanted projection for the whole crag: no seams, and the beds stay level.
      const uv = new Float32Array(pos.count * 2)
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) - pos.getZ(i) * 0.75) * 1.25
        uv[i * 2 + 1] = (pos.getY(i) + pos.getZ(i) * 0.35) * 1.25
      }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
      return g
    }),
  )
}

/** Side view of the falls (y, z): over the lip, down to a ledge, and down again. */
const FALLS = new THREE.CatmullRomCurve3(
  [
    [0.82, -0.24],
    [0.845, -0.06],
    [0.8, 0.06],
    [0.66, 0.1],
    [0.52, 0.115],
    [0.465, 0.17],
    [0.445, 0.245],
    [0.37, 0.285],
    [0.22, 0.3],
    [0.09, 0.335],
    [0.005, 0.41],
    [-0.045, 0.52],
  ].map(([y, z]) => new THREE.Vector3(0, y, z)),
)

/**
 * One strip of the falls between `left` and `right` (-1..1 of its width).
 * Fluted strips are ice; the smooth one carries the running water.
 */
function stripGeometry(left: number, right: number, across: number, fluted: boolean, raise: number) {
  const down = 72
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const t = new THREE.Vector3()
  for (let j = 0; j <= down; j++) {
    const v = j / down
    FALLS.getPoint(v, p)
    FALLS.getTangent(v, t)
    for (let i = 0; i <= across; i++) {
      const s = i / across
      const u = left + (right - left) * s
      const spread = 0.17 + 0.085 * v + 0.018 * Math.sin(v * 15 + 1)
      let out = raise
      let x = u * spread
      if (fluted) {
        const drift = u * 13 + Math.sin(v * 6 + u * 3) * 0.6
        const flutes = Math.sqrt(Math.abs(Math.cos(drift))) * 0.042 + Math.abs(Math.sin(drift * 2.3 + v * 4)) * 0.014
        const edge = 1 - (2 * s - 1) ** 6
        // Candle-wax bulges where each drop refroze.
        const bulge = 0.02 * Math.max(0, Math.sin(v * 21 + u * 5)) + 0.022
        out += (flutes + bulge) * edge - 0.05 * (1 - edge)
        x += 0.008 * Math.sin(v * 24 + u * 9)
      }
      pos.push(x, p.y + t.z * out, p.z - t.y * out)
      uv.push(u * 0.5 + 0.5, v)
      if (i < across && j < down) {
        const q = j * (across + 1) + i
        const r = q + across + 1
        idx.push(q, r, q + 1, r, r + 1, q + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const iceSheets = () =>
  mergeGeometries([stripGeometry(-1, 0.02, 34, true, 0.006), stripGeometry(0.4, 1, 24, true, 0.006)])

function fallsIcicles() {
  const rnd = seeded(61)
  const spots: Icicle[] = []
  const inGap = (u: number) => u > 0 && u < 0.42
  for (let i = 0; i < 20; i++) {
    const u = (i / 19) * 2 - 1
    if (inGap(u)) continue
    spots.push([u * 0.19, 0.765 - Math.abs(u) * 0.02, 0.135 + rnd() * 0.02, 0.1 + rnd() * 0.17, 0.011 + rnd() * 0.011])
    spots.push([u * 0.215, 0.425, 0.315 + rnd() * 0.015, 0.1 + rnd() * 0.2, 0.011 + rnd() * 0.011])
  }
  // Longer ones off the shoulders of the cliff.
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1
    spots.push([side * (0.24 + rnd() * 0.18), 0.48 + rnd() * 0.16, 0.2 + rnd() * 0.035, 0.1 + rnd() * 0.22, 0.01 + rnd() * 0.01])
  }
  return icicleGeometry(spots)
}

const shared = { uTime: uniforms.uTime, uDay: uniforms.uDay, uSun: sunDirection }
const vec3 = (p: readonly number[]) => `vec3(${p.map((n) => n.toFixed(3)).join(', ')})`

/** Meltwater running through the gap in the ice: streaked foam over dark, quick water. */
const runningWater = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN, vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDay;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vN, vV;
      ${NOISE}
      float flow(vec2 p) {
        // Two sheets at different speeds, stretched along the fall.
        return noise2(vec2(p.x * 46.0, p.y * 9.0 - uTime * 2.1)) * 0.6
             + noise2(vec2(p.x * 95.0 + 4.0, p.y * 17.0 - uTime * 3.2)) * 0.4;
      }
      void main() {
        float f = flow(vUv);
        vec2 slope = vec2(flow(vUv + vec2(0.006, 0.0)) - f, flow(vUv + vec2(0.0, 0.014)) - f);
        vec3 n = normalize(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0) + vec3(-slope.x, slope.y, 0.0) * 1.5);
        vec3 eye = normalize(vV);
        float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 4.0);
        vec3 sun = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
        float glint = pow(max(dot(n, normalize(sun + eye)), 0.0), 70.0);

        float foam = smoothstep(0.56, 0.80, f);
        // Churned white at the ledge and the foot of the falls.
        foam = max(foam, smoothstep(0.42, 0.7, f) * smoothstep(0.82, 1.0, vUv.y));
        foam = max(foam, smoothstep(0.42, 0.7, f) * (1.0 - smoothstep(0.0, 0.08, abs(vUv.y - 0.53))));

        vec3 deep = mix(vec3(0.010, 0.050, 0.085), vec3(0.035, 0.23, 0.33), uDay);
        vec3 sky = mix(vec3(0.10, 0.19, 0.34), vec3(0.72, 0.87, 1.0), uDay);
        vec3 white = mix(vec3(0.34, 0.50, 0.72), vec3(0.95, 0.98, 1.0), uDay);
        vec3 c = mix(deep, sky, fresnel * 0.85 + f * 0.16);
        c = mix(c, white, foam * 0.88);
        c += mix(vec3(0.55, 0.75, 1.1), vec3(1.5, 1.4, 1.2), uDay) * glint;
        gl_FragColor = vec4(c, 1.0);
      }`,
  })

const FOOT = onCliff([0.05, 0, 0.5])
const CRAG = onCliff([0, 0.4, -0.02])
const ICE_WALL = onCliff([-0.04, 0.36, 0.2])

/**
 * The pond. Reflections are traced against simple stand-ins (the windows, the
 * lantern, the cliff and the sky), which gives mirror-true positions without
 * rendering the whole scene a second time.
 */
const pondSurface = () =>
  new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      varying vec3 vAt, vEye;
      varying vec2 vQ;
      void main() {
        vQ = position.xy;
        // Work in globe space, so reflections stay put while the globe rocks.
        vAt = vec3(position.x * ${(POND.rx * 1.24).toFixed(3)} + ${POND.x.toFixed(3)}, ${POND.y.toFixed(3)}, -position.y * ${(POND.rz * 1.24).toFixed(3)} + ${POND.z.toFixed(3)});
        vec4 world = modelMatrix * vec4(position, 1.0);
        // The mesh is only scaled and laid flat, so undo that to turn the view ray.
        vec3 ray = transpose(mat3(modelMatrix)) * (world.xyz - cameraPosition);
        vec3 k = vec3(${(POND.rx * 1.24).toFixed(3)}, ${(POND.rz * 1.24).toFixed(3)}, 1.0);
        ray /= k;
        vEye = vec3(ray.x, ray.z, -ray.y);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDay;
      varying vec3 vAt, vEye;
      varying vec2 vQ;
      ${NOISE}
      float ripple(vec2 p) {
        float d = length(p - ${vec3(FOOT)}.xz);
        float rings = sin(d * 54.0 - uTime * 3.4) * exp(-d * 2.6);
        return rings * 0.75 + (noise2(p * 15.0 + vec2(uTime * 0.35, uTime * 0.2)) - 0.5) * 0.7
          + (noise2(p * 33.0 - vec2(uTime * 0.3, uTime * 0.45)) - 0.5) * 0.35;
      }
      // x: distance to the nearest crack, y: a random tone per plate.
      vec2 plates(vec2 p) {
        vec2 cell = floor(p), f = fract(p);
        float near1 = 8.0, near2 = 8.0, id = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j));
          vec2 o = vec2(hash21(cell + g), hash21(cell + g + 19.7));
          float d = length(g + o - f);
          if (d < near1) { near2 = near1; near1 = d; id = hash21(cell + g + 3.1); }
          else near2 = min(near2, d);
        }
        return vec2(near2 - near1, id);
      }
      float hitBox(vec3 o, vec3 d, vec3 centre, vec3 halfSize) {
        vec3 a = (centre - halfSize - o) / d, b = (centre + halfSize - o) / d;
        vec3 lo = min(a, b), hi = max(a, b);
        float enter = max(max(lo.x, lo.y), lo.z), leave = min(min(hi.x, hi.y), hi.z);
        return smoothstep(0.0, 0.05, leave - max(enter, 0.0));
      }
      vec3 lampGlow(vec3 o, vec3 d, vec3 at, float tight) {
        vec3 to = at - o;
        vec3 off = to - d * max(dot(to, d), 0.0);
        // Stretched towards the viewer, as lights are on rippled water.
        off *= vec3(0.55, 0.28, 0.55);
        return vec3(1.0, 0.56, 0.20) * exp(-dot(off, off) * tight);
      }
      void main() {
        vec2 p = vAt.xz;
        float e = 0.012;
        float h = ripple(p);
        float open = 1.0 - smoothstep(0.36, 0.58, length(vQ) + (noise2(p * 9.0) - 0.5) * 0.3);
        vec2 slope = vec2(ripple(p + vec2(e, 0.0)) - h, ripple(p + vec2(0.0, e)) - h) * mix(0.05, 0.75, open);
        vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 eye = normalize(vEye);
        vec3 d = reflect(eye, n);
        d.y = max(d.y, 0.02);

        vec3 sky = mix(mix(vec3(0.035, 0.055, 0.13), vec3(0.015, 0.025, 0.07), d.y), mix(vec3(0.80, 0.90, 1.0), vec3(0.40, 0.66, 0.95), d.y), uDay);
        // The aurora hangs at the back of the dome.
        float band = smoothstep(0.15, 0.45, d.y) * (1.0 - smoothstep(0.45, 0.95, d.y)) * smoothstep(0.2, -0.7, d.z);
        sky += vec3(0.05, 0.62, 0.38) * band * (0.5 + 0.5 * noise2(vec2(d.x * 7.0 + uTime * 0.3, 1.0))) * (1.0 - uDay);
        float rock = hitBox(vAt, d, ${vec3(CRAG)}, vec3(0.50, 0.50, 0.20));
        float falls = hitBox(vAt, d, ${vec3(ICE_WALL)}, vec3(0.19, 0.46, 0.10));
        vec3 seen = mix(sky, mix(vec3(0.030, 0.036, 0.052), vec3(0.27, 0.31, 0.37), uDay), rock);
        seen = mix(seen, mix(vec3(0.10, 0.22, 0.34), vec3(0.62, 0.85, 0.96), uDay), falls * 0.9);
        vec3 fire = lampGlow(vAt, d, ${vec3(WINDOWS[0])}, 15.0) + lampGlow(vAt, d, ${vec3(WINDOWS[1])}, 15.0)
          + lampGlow(vAt, d, ${vec3(LAMP_LIGHT)}, 22.0) * 1.3;
        seen += fire * mix(2.6, 0.05, uDay) * (0.9 + 0.1 * sin(uTime * 6.0));

        float facing = clamp(dot(n, -eye), 0.0, 1.0);
        float fresnel = 0.16 + 0.84 * pow(1.0 - facing, 3.0);
        vec3 water = mix(vec3(0.006, 0.030, 0.052), vec3(0.030, 0.20, 0.29), uDay);
        vec3 c = mix(water, seen, clamp(fresnel + 0.28, 0.0, 1.0));

        // Broken plates of ice crowd the shore, thinning towards open water.
        vec2 plate = plates(p * 11.0 + (noise2(p * 14.0) - 0.5) * 0.35);
        float crack = 1.0 - smoothstep(0.008, 0.06, plate.x);
        float frozen = (1.0 - open) * smoothstep(0.34, 0.46, plate.y * 0.45 + length(vQ) * 0.62);
        vec3 ice = mix(vec3(0.15, 0.26, 0.42), vec3(0.74, 0.90, 0.98), uDay) * (0.78 + plate.y * 0.34 + noise2(p * 60.0) * 0.1);
        ice = mix(ice, seen, 0.26) + fire * mix(0.28, 0.0, uDay);
        c = mix(c, ice, frozen * (1.0 - crack) * 0.9);
        c = mix(c, mix(vec3(0.015, 0.05, 0.09), vec3(0.10, 0.36, 0.48), uDay), frozen * crack * 0.5);

        // Froth where the falls come in.
        float froth = exp(-length((p - ${vec3(FOOT)}.xz) * vec2(1.0, 1.4)) * 13.0) * smoothstep(0.35, 0.75, noise2(p * 42.0 + uTime * vec2(0.6, 1.5)) + 0.22);
        c = mix(c, mix(vec3(0.38, 0.54, 0.74), vec3(0.97, 0.99, 1.0), uDay), clamp(froth, 0.0, 0.9));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })

export default function Waterfall() {
  const rocks = useMemo(rockGeometry, [])
  const rock = useMemo(cliffRock, [])
  const sheets = useMemo(iceSheets, [])
  const icicles = useMemo(fallsIcicles, [])
  const stream = useMemo(() => stripGeometry(-0.08, 0.5, 10, false, 0.012), [])
  const water = useMemo(runningWater, [])
  const pond = useMemo(pondSurface, [])
  const ice = iceMaterials()
  return (
    <>
      <group position={[CLIFF.x, CLIFF.y, CLIFF.z]} rotation={[0, CLIFF.turn, 0]}>
        <mesh geometry={rocks} castShadow receiveShadow>
          <meshStandardMaterial {...rock} vertexColors normalScale={[0.85, 0.85]} />
        </mesh>
        <mesh geometry={stream} material={water} />
        <mesh geometry={sheets} material={ice.sheet} castShadow receiveShadow />
        <mesh geometry={icicles} material={ice.icicle} />
      </group>
      {/* Reaches under its banks, so the snow itself draws the shoreline */}
      <mesh
        material={pond}
        position={[POND.x, POND.y, POND.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[POND.rx * 1.24, POND.rz * 1.24, 1]}
      >
        <circleGeometry args={[1, 64]} />
      </mesh>
    </>
  )
}
