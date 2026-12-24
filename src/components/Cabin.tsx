import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { byMode, seeded } from '../lib/globe'
import { CABIN } from '../lib/layout'
import { boxUV, iceMaterials, icicleGeometry, snowMaterial, snowSlab, type Icicle } from '../lib/materials'
import { brass, frostedPane, masonry, tiled, timber } from '../lib/textures'

const W = 0.95
const D = 0.75
const FOOT = 0.1 // height of the stone foundation
const WALL = 0.52
const RISE = 0.42
const PITCH = Math.atan(RISE / (W / 2))
const OVERHANG = 0.14
const SLOPE = (W / 2 + OVERHANG) / Math.cos(PITCH)
const LOG = 0.042
const RIDGE = WALL + RISE
const FRONT = D / 2 + LOG

/** Stacked round logs, notched past each other at the corners, with sawn ends. */
function logGeometry() {
  const rnd = seeded(8)
  const bark: THREE.BufferGeometry[] = []
  const ends: THREE.BufferGeometry[] = []
  const add = (length: number, x: number, y: number, z: number, alongX: boolean) => {
    const r = LOG * (0.97 + rnd() * 0.1)
    const g = new THREE.CylinderGeometry(r, r * (0.96 + rnd() * 0.06), length, 18, 10, true)
    const pos = g.attributes.position
    const uv = g.attributes.uv
    const turn = rnd()
    const bow = (rnd() - 0.5) * 0.006
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) / length
      pos.setX(i, pos.getX(i) + bow * Math.cos(t * Math.PI))
      uv.setXY(i, uv.getX(i) + turn, uv.getY(i) * length * 1.5 + turn * 3)
    }
    const cap = (top: boolean) => {
      const c = new THREE.CircleGeometry(r, 18)
      c.rotateX(top ? -Math.PI / 2 : Math.PI / 2)
      c.translate(0, (top ? 1 : -1) * (length / 2), 0)
      return c
    }
    const caps = mergeGeometries([cap(true), cap(false)])
    for (const part of [g, caps]) {
      if (alongX) part.rotateZ(Math.PI / 2)
      else part.rotateX(Math.PI / 2)
      part.translate(x, y, z)
    }
    g.computeVertexNormals()
    bark.push(g)
    ends.push(caps)
  }
  for (let i = 0; i < 5; i++) {
    const y = FOOT + LOG + i * LOG * 2
    const over = 0.13 + rnd() * 0.05
    add(W + over, (rnd() - 0.5) * 0.02, y, D / 2, true)
    add(W + over, (rnd() - 0.5) * 0.02, y, -D / 2, true)
    add(D + over, W / 2, y + LOG * 0.6, (rnd() - 0.5) * 0.02, false)
    add(D + over, -W / 2, y + LOG * 0.6, (rnd() - 0.5) * 0.02, false)
  }
  return { bark: mergeGeometries(bark), ends: mergeGeometries(ends) }
}

/** Vertical boards filling the gables, with visible gaps. */
function gableGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const boards = 13
  for (const z of [D / 2 - 0.015, -D / 2 + 0.015]) {
    for (let i = 0; i < boards; i++) {
      const x = ((i + 0.5) / boards - 0.5) * W
      const tall = RISE * (1 - (Math.abs(x) * 2) / W) + 0.03
      if (tall < 0.035) continue
      const g = new THREE.BoxGeometry(W / boards - 0.006, tall, 0.045 + (i % 2) * 0.008)
      const uv = g.attributes.uv
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.17 + i * 0.23, uv.getY(k) * tall * 2)
      g.translate(x, WALL - 0.03 + tall / 2, z)
      parts.push(g)
    }
  }
  return mergeGeometries(parts)
}

/** Icicles along both eaves and up the front edge of the roof. */
function roofIcicles() {
  const rnd = seeded(40)
  const spots: Icicle[] = []
  const edge = W / 2 + OVERHANG
  const drop = Math.tan(PITCH)
  for (const s of [1, -1]) {
    for (let i = 0; i < 26; i++) {
      const z = -0.49 + (i / 25) * 0.98
      spots.push([s * (edge + 0.005), RIDGE - edge * drop + 0.015, z, 0.045 + rnd() ** 2 * 0.16, 0.008 + rnd() * 0.008])
    }
    for (let i = 1; i < 12; i++) {
      const x = (i / 12) * edge
      spots.push([s * x, RIDGE - x * drop + 0.012, D / 2 + 0.135, 0.03 + rnd() ** 2 * 0.1, 0.006 + rnd() * 0.006])
    }
  }
  return icicleGeometry(spots)
}

interface WindowProps {
  position: [number, number, number]
  turn?: number
  glass: THREE.Material
  wood: THREE.Material
  sill: THREE.BufferGeometry
  snow: THREE.Material
}

/** Three panes by two, with a proud frame and a cushion of snow on the sill. */
function Window({ position, turn = 0, glass, wood, sill, snow }: WindowProps) {
  return (
    <group position={position} rotation={[0, turn, 0]}>
      <mesh material={glass}>
        <boxGeometry args={[0.19, 0.2, 0.014]} />
      </mesh>
      {[-0.104, -0.0335, 0.0335, 0.104].map((x) => (
        <mesh key={x} position={[x, 0, 0.012]} material={wood} castShadow>
          <boxGeometry args={[Math.abs(x) > 0.1 ? 0.026 : 0.009, 0.236, Math.abs(x) > 0.1 ? 0.034 : 0.02]} />
        </mesh>
      ))}
      {[-0.108, 0, 0.108].map((y) => (
        <mesh key={y} position={[0, y, 0.012]} material={wood} castShadow>
          <boxGeometry args={[0.232, y ? 0.026 : 0.009, y ? 0.036 : 0.02]} />
        </mesh>
      ))}
      <mesh geometry={sill} material={snow} position={[0, -0.108, 0.035]} />
    </group>
  )
}

export default function Cabin() {
  const light = useRef<THREE.PointLight>(null)
  const side = useRef<THREE.PointLight>(null)
  const ice = iceMaterials()

  const g = useMemo(() => {
    const logs = logGeometry()
    return {
      ...logs,
      gable: gableGeometry(),
      icicles: roofIcicles(),
      foundation: boxUV(new THREE.BoxGeometry(W + 0.13, FOOT + 0.1, D + 0.13, 1, 1, 1), 2.1),
      step: boxUV(new THREE.BoxGeometry(0.32, 0.07, 0.14), 2.4),
      chimney: boxUV(new THREE.BoxGeometry(0.2, 0.6, 0.2), 2.3),
      crown: boxUV(new THREE.BoxGeometry(0.245, 0.055, 0.245), 2.3),
      roofSnow: [1, -1].map((s) => snowSlab(SLOPE + 0.06, 0.15, D + 0.34, 30 + s)),
      ridgeSnow: snowSlab(0.2, 0.13, D + 0.3, 5),
      crownSnow: snowSlab(0.26, 0.07, 0.1, 9),
      sill: snowSlab(0.25, 0.05, 0.075, 14),
      drift: snowSlab(1.36, 0.17, 1.18, 21, 0.7),
    }
  }, [])

  const m = useMemo(() => {
    const wood = timber()
    const stone = masonry()
    return {
      log: new THREE.MeshStandardMaterial({ ...tiled(wood, 1, 1), normalScale: new THREE.Vector2(1.5, 1.5), color: '#f0dcc8' }),
      end: new THREE.MeshStandardMaterial({ ...tiled(wood, 0.5, 0.12), color: '#ffe2bd' }),
      board: new THREE.MeshStandardMaterial({ ...tiled(wood, 1, 1), normalScale: new THREE.Vector2(1.3, 1.3), color: '#d8bfa8' }),
      trim: new THREE.MeshStandardMaterial({ ...tiled(wood, 0.3, 0.8), color: '#8d7460' }),
      door: new THREE.MeshStandardMaterial({ ...tiled(wood, 0.8, 0.8), color: '#7fa6b8' }),
      stone: new THREE.MeshStandardMaterial({ ...tiled(stone, 1, 1), normalScale: new THREE.Vector2(1.5, 1.5) }),
      soot: new THREE.MeshStandardMaterial({ ...tiled(stone, 1, 1), color: '#15110f' }),
      brass: new THREE.MeshStandardMaterial({ ...tiled(brass(), 0.3, 0.3), metalness: 1 }),
      snow: snowMaterial(2.2),
      glass: new THREE.MeshBasicMaterial({ map: frostedPane(), toneMapped: false }),
    }
  }, [])

  useFrame(({ clock }) => {
    // Layered sines read as firelight: mostly steady, with quick irregular dips.
    const t = clock.elapsedTime
    const flicker =
      0.88 + 0.08 * Math.sin(t * 6.1) + 0.05 * Math.sin(t * 13.7 + 1.3) + 0.06 * Math.sin(t * 23.3) * Math.sin(t * 1.7)
    const k = flicker * 1.3
    m.glass.color.setRGB(byMode(2.5 * k, 0.8 * flicker), byMode(1.22 * k, 0.6 * flicker), byMode(0.4 * k, 0.42 * flicker))
    light.current!.intensity = byMode(2.5 * k, 0.22 * flicker)
    side.current!.intensity = byMode(0.7 * k, 0.05)
  })

  const window = { glass: m.glass, wood: m.trim, sill: g.sill, snow: m.snow }
  const sideX = W / 2 + LOG - 0.004
  return (
    <group position={[CABIN.x, CABIN.y, CABIN.z]} rotation={[0, CABIN.turn, 0]}>
      {/* Snow banked against the walls */}
      <mesh geometry={g.drift} material={m.snow} position={[0, 0.005, -0.04]} receiveShadow />
      <mesh geometry={g.foundation} material={m.stone} position={[0, FOOT / 2 - 0.03, 0]} castShadow receiveShadow />
      <mesh geometry={g.step} material={m.stone} position={[0, 0.065, D / 2 + 0.13]} castShadow receiveShadow />
      <mesh position={[0, (FOOT + WALL) / 2, 0]} material={m.trim} castShadow>
        <boxGeometry args={[W - 0.02, WALL - FOOT, D - 0.02]} />
      </mesh>
      <mesh geometry={g.bark} material={m.log} castShadow receiveShadow />
      <mesh geometry={g.ends} material={m.end} receiveShadow />
      <mesh geometry={g.gable} material={m.board} castShadow receiveShadow />

      {/* Roof: timber deck and rafters below, a deep packed layer of snow above */}
      {[1, -1].map((s, n) => (
        <group key={s} position={[0, RIDGE, 0]} rotation={[0, 0, -s * PITCH]}>
          <mesh position={[(s * SLOPE) / 2, 0.018, 0]} material={m.trim} castShadow>
            <boxGeometry args={[SLOPE, 0.036, D + 0.25]} />
          </mesh>
          {[-1, 1].map((e) => (
            <mesh key={e} position={[(s * SLOPE) / 2, 0.01, e * (D / 2 + 0.115)]} material={m.trim} castShadow>
              <boxGeometry args={[SLOPE, 0.062, 0.028]} />
            </mesh>
          ))}
          <mesh
            geometry={g.roofSnow[n]}
            material={m.snow}
            position={[(s * SLOPE) / 2 - s * 0.01, 0.092, 0]}
            castShadow
            receiveShadow
          />
        </group>
      ))}
      <mesh geometry={g.ridgeSnow} material={m.snow} position={[0, RIDGE + 0.1, 0]} castShadow receiveShadow />
      <mesh geometry={g.icicles} material={ice.icicle} />

      {/* Plank door with iron-dark frame and a brass knob */}
      <group position={[0, FOOT + 0.185, FRONT - 0.005]}>
        {[-0.08, -0.027, 0.027, 0.08].map((x) => (
          <mesh key={x} position={[x, 0, 0]} material={m.door} castShadow>
            <boxGeometry args={[0.051, 0.36, 0.03]} />
          </mesh>
        ))}
        {[-0.12, 0.12].map((y) => (
          <mesh key={y} position={[0, y, 0.018]} material={m.trim}>
            <boxGeometry args={[0.2, 0.026, 0.012]} />
          </mesh>
        ))}
        {[-0.12, 0.12].map((x) => (
          <mesh key={x} position={[x, 0.008, 0.008]} material={m.trim} castShadow>
            <boxGeometry args={[0.03, 0.39, 0.046]} />
          </mesh>
        ))}
        <mesh position={[0, 0.2, 0.008]} material={m.trim} castShadow>
          <boxGeometry args={[0.28, 0.034, 0.052]} />
        </mesh>
        <mesh position={[0.078, -0.02, 0.032]} material={m.brass}>
          <sphereGeometry args={[0.012, 16, 12]} />
        </mesh>
      </group>

      <Window position={[-0.3, 0.315, FRONT - 0.002]} {...window} />
      <Window position={[0.3, 0.315, FRONT - 0.002]} {...window} />
      <Window position={[sideX, 0.315, 0]} turn={Math.PI / 2} {...window} />
      <Window position={[-sideX, 0.315, 0]} turn={-Math.PI / 2} {...window} />
      <Window position={[0, 0.315, -FRONT + 0.002]} turn={Math.PI} {...window} />

      {/* Round loft window */}
      <group position={[0, WALL + 0.16, D / 2 + 0.016]}>
        <mesh material={m.glass} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.062, 0.062, 0.018, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.012]} material={m.trim}>
          <torusGeometry args={[0.066, 0.014, 10, 36]} />
        </mesh>
        <mesh position={[0, 0, 0.012]} material={m.trim}>
          <boxGeometry args={[0.008, 0.13, 0.014]} />
        </mesh>
        <mesh position={[0, 0, 0.012]} material={m.trim}>
          <boxGeometry args={[0.13, 0.008, 0.014]} />
        </mesh>
      </group>

      {/* Chimney: mortared stone, a crown, a sooty flue and a rim of snow */}
      <group position={[0.25, 0.78, -0.12]}>
        <mesh geometry={g.chimney} material={m.stone} castShadow receiveShadow />
        <mesh geometry={g.crown} material={m.stone} position={[0, 0.315, 0]} castShadow />
        <mesh position={[0, 0.318, 0]} material={m.soot}>
          <boxGeometry args={[0.12, 0.06, 0.12]} />
        </mesh>
        {[0, 1].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <mesh geometry={g.crownSnow} material={m.snow} position={[0, 0.355, 0.092]} castShadow />
            <mesh geometry={g.crownSnow} material={m.snow} position={[0, 0.355, -0.092]} castShadow />
          </group>
        ))}
      </group>

      <pointLight ref={light} position={[0, 0.32, D / 2 + 0.3]} color="#ff9233" distance={2.6} decay={1.7} />
      <pointLight ref={side} position={[W / 2 + 0.28, 0.32, 0]} color="#ff9233" distance={1.5} decay={1.8} />
    </group>
  )
}
