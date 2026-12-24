import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { byMode, groundHeight, pathMask } from '../lib/globe'
import { LAMP } from '../lib/layout'
import { snowMaterial, snowSlab } from '../lib/materials'
import { tiled, walnut } from '../lib/textures'
import Glow from './Glow'

const SEGMENTS = 200
const RINGS = 100
const SKIRT = 10
const EDGE_Y = -0.95
const SHELL = 1.955
const EDGE_R = Math.sqrt(SHELL * SHELL - EDGE_Y * EDGE_Y)

/** Snow mound whose rim follows the inside of the glass down into the base. */
export function Terrain() {
  const geometry = useMemo(() => {
    const pos: number[] = []
    const col: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const snow = new THREE.Color('#f4f8ff')
    const trodden = new THREE.Color('#b4c0d8')
    const c = new THREE.Color()
    for (let i = 0; i <= RINGS + SKIRT; i++) {
      for (let j = 0; j <= SEGMENTS; j++) {
        const a = (j / SEGMENTS) * Math.PI * 2
        let r: number
        let y: number
        if (i <= RINGS) {
          r = (i / RINGS) * EDGE_R
          y = groundHeight(Math.cos(a) * r, Math.sin(a) * r)
        } else {
          y = EDGE_Y - ((i - RINGS) / SKIRT) * 0.6
          r = Math.sqrt(SHELL * SHELL - y * y)
        }
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        pos.push(x, y, z)
        // Down the side the texture wraps around instead of smearing.
        if (i <= RINGS) uv.push(x, z)
        else uv.push(x * (1 + (EDGE_Y - y)), z * (1 + (EDGE_Y - y)))
        c.copy(snow)
          .lerp(trodden, i <= RINGS ? pathMask(x, z) * 0.6 : 0)
          .toArray(col, col.length)
        if (i < RINGS + SKIRT && j < SEGMENTS) {
          const p = i * (SEGMENTS + 1) + j
          const q = p + SEGMENTS + 1
          idx.push(p, p + 1, q, q, p + 1, q + 1)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }, [])
  const material = useMemo(() => snowMaterial(1.5, { vertexColors: true }), [])
  return <mesh geometry={geometry} material={material} receiveShadow castShadow />
}

/** Vintage lantern on an iron post. */
export function Streetlamp() {
  const light = useRef<THREE.PointLight>(null)
  const flame = useRef<THREE.MeshBasicMaterial>(null)
  const iron = useMemo(() => {
    // Walnut's fine relief doubles as hand-forged hammer marks.
    const { normalMap, roughnessMap } = tiled(walnut(), 1, 2)
    return new THREE.MeshStandardMaterial({ color: '#23262f', metalness: 0.85, roughness: 1.15, normalMap, roughnessMap })
  }, [])
  const snow = useMemo(() => snowMaterial(4), [])
  const cap = useMemo(() => snowSlab(0.13, 0.07, 0.13, 6), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const k = 0.95 + 0.05 * Math.sin(t * 3.1) * Math.sin(t * 1.9)
    light.current!.intensity = byMode(1.7 * k, 0.08)
    flame.current!.color.setRGB(byMode(2.7 * k, 0.75), byMode(1.55 * k, 0.7), byMode(0.6 * k, 0.58))
  })

  return (
    <group position={[LAMP.x, LAMP.y, LAMP.z]}>
      <mesh position={[0, 0.03, 0]} material={iron} castShadow>
        <cylinderGeometry args={[0.032, 0.055, 0.1, 20]} />
      </mesh>
      <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]} material={iron}>
        <torusGeometry args={[0.024, 0.008, 10, 24]} />
      </mesh>
      <mesh position={[0, 0.32, 0]} material={iron} castShadow>
        <cylinderGeometry args={[0.012, 0.018, 0.56, 16]} />
      </mesh>
      <mesh position={[0, 0.54, 0]} rotation={[0, 0, Math.PI / 2]} material={iron}>
        <capsuleGeometry args={[0.007, 0.13, 4, 12]} />
      </mesh>
      <mesh position={[0, 0.605, 0]} material={iron}>
        <cylinderGeometry args={[0.05, 0.026, 0.026, 6]} />
      </mesh>
      <mesh position={[0, 0.67, 0]}>
        <cylinderGeometry args={[0.046, 0.032, 0.11, 6]} />
        <meshBasicMaterial ref={flame} toneMapped={false} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.sin(a) * 0.041, 0.67, Math.cos(a) * 0.041]} material={iron}>
            <boxGeometry args={[0.007, 0.118, 0.007]} />
          </mesh>
        )
      })}
      <mesh position={[0, 0.75, 0]} material={iron} castShadow>
        <coneGeometry args={[0.072, 0.06, 6]} />
      </mesh>
      <mesh position={[0, 0.785, 0]} geometry={cap} material={snow} />
      <Glow position={[0, 0.67, 0]} color="#ffa63d" size={0.85} opacity={0.6} />
      <pointLight ref={light} position={[0, 0.66, 0]} color="#ffb056" distance={2.6} decay={1.6} />
    </group>
  )
}
