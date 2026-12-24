import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { byMode, seeded } from '../lib/globe'
import { TREE } from '../lib/layout'
import { snowMaterial, snowSlab } from '../lib/materials'
import { spruceBranch, tiled, timber } from '../lib/textures'
import Glow from './Glow'

const HEIGHT = 1.86
const SPARKS = 110

interface Branch {
  matrix: THREE.Matrix4
  tone: number
}

/** Boughs spiral up the trunk: long and sagging below, short and lifted at the crown. */
function growBranches(): Branch[] {
  const rnd = seeded(12)
  const branches: Branch[] = []
  const turn = new THREE.Quaternion()
  const pitch = new THREE.Quaternion()
  const roll = new THREE.Quaternion()
  const count = 290
  for (let i = 0; i < count; i++) {
    // More boughs where the tree is wide.
    const t = 1 - (1 - (i + 0.5) / count) ** 0.84
    const y = 0.2 + t * (HEIGHT - 0.3) + (rnd() - 0.5) * 0.07
    const length = (0.62 * (1 - t) ** 0.9 + 0.07) * (0.78 + rnd() * 0.36)
    const droop = 0.62 - t * 1.0 + (rnd() - 0.5) * 0.28
    turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.39996 + (rnd() - 0.5) * 0.5)
    pitch.setFromAxisAngle(new THREE.Vector3(1, 0, 0), droop)
    roll.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (rnd() - 0.5) * 0.5)
    branches.push({
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(0, y, 0),
        turn.clone().multiply(pitch).multiply(roll),
        new THREE.Vector3(length * 0.9 + 0.05, length, length),
      ),
      tone: 0.7 + rnd() * 0.35,
    })
  }
  // Leader at the very top, nearly upright.
  for (let i = 0; i < 7; i++) {
    turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.39996)
    pitch.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.5 + (i % 2) * 0.2)
    branches.push({
      matrix: new THREE.Matrix4().compose(
        new THREE.Vector3(0, HEIGHT - 0.26 - (i % 3) * 0.04, 0),
        turn.clone().multiply(pitch),
        new THREE.Vector3(0.1, 0.1, 0.22),
      ),
      tone: 0.95,
    })
  }  return branches
}

/** A bough one unit long, arched along its length and folded over its stem. */
function boughGeometry() {
  const g = new THREE.PlaneGeometry(0.72, 1, 4, 6)
  g.rotateX(-Math.PI / 2)
  g.rotateY(Math.PI)
  g.translate(0, 0, 0.5)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    pos.setY(i, -0.2 * z * z - Math.abs(x) * 0.5 - x * x * 0.4)
  }
  g.computeVertexNormals()
  return g
}

/** Frost that glows warm-white and icy blue at night, and flashes in the sun by day. */
function FrostSparks({ branches }: { branches: Branch[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const sparks = useMemo(() => {
    const rnd = seeded(31)
    return Array.from({ length: SPARKS }, (_, i) => {
      const out = 0.62 + rnd() * 0.36
      const at = new THREE.Vector3((rnd() - 0.5) * 0.22, 0.035 - 0.2 * out * out, out)
      return {
        position: at.applyMatrix4(branches[Math.floor(rnd() * branches.length)].matrix),
        scale: 0.55 + rnd() * 0.5,
        night: new THREE.Color(i % 5 < 3 ? '#ffdfa8' : '#86c6ff'),
        speed: 0.7 + rnd() * 1.8,
        phase: rnd() * 6.28,
      }
    })
  }, [branches])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    sparks.forEach((s, i) => mesh.current!.setMatrixAt(i, m.makeScale(s.scale, s.scale, s.scale).setPosition(s.position)))
    mesh.current!.instanceMatrix.needsUpdate = true
  }, [sparks])

  const c = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    sparks.forEach((s, i) => {
      const pulse = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase)
      const night = 0.5 + pulse * pulse * 2.6
      const day = 0.95 + pulse ** 16 * 3
      c.setRGB(byMode(s.night.r * night, day), byMode(s.night.g * night, day), byMode(s.night.b * night, day))
      mesh.current!.setColorAt(i, c)
    })
    mesh.current!.instanceColor!.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, SPARKS]} frustumCulled={false}>
      <sphereGeometry args={[0.0115, 8, 6]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  )
}

export default function PineTree() {
  const light = useRef<THREE.PointLight>(null)
  const boughs = useRef<THREE.InstancedMesh>(null)
  const pads = useRef<THREE.InstancedMesh>(null)
  const branches = useMemo(growBranches, [])
  const bough = useMemo(boughGeometry, [])
  const pad = useMemo(() => snowSlab(0.24, 0.07, 0.5, 3, 1.4, 7), [])
  const snow = useMemo(() => snowMaterial(3), [])
  const bark = useMemo(() => tiled(timber(), 1, 2), [])

  useLayoutEffect(() => {
    const c = new THREE.Color()
    const local = new THREE.Matrix4()
    const tilt = new THREE.Matrix4().makeRotationX(0.22)
    const m = new THREE.Matrix4()
    const rnd = seeded(44)
    branches.forEach((b, i) => {
      boughs.current!.setMatrixAt(i, b.matrix)
      boughs.current!.setColorAt(i, c.setScalar(b.tone))
      // Snow lies thickest over the middle of each bough.
      // Some boughs have shed theirs.
      const s = rnd() < 0.3 ? 0.001 : 0.55 + rnd() * 0.5
      local.makeScale(s, s, s).premultiply(tilt).setPosition((rnd() - 0.5) * 0.06, -0.045, 0.52 + rnd() * 0.14)
      pads.current!.setMatrixAt(i, m.multiplyMatrices(b.matrix, local))
    })
    boughs.current!.instanceMatrix.needsUpdate = true
    boughs.current!.instanceColor!.needsUpdate = true
    pads.current!.instanceMatrix.needsUpdate = true
  }, [branches])

  useFrame(({ clock }) => {
    light.current!.intensity = byMode(0.9 + 0.12 * Math.sin(clock.elapsedTime * 0.9), 0)
  })

  return (
    <group position={[TREE.x, TREE.y, TREE.z]}>
      <mesh position={[0, HEIGHT * 0.46, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.07, HEIGHT * 0.95, 12]} />
        <meshStandardMaterial {...bark} color="#8a7768" />
      </mesh>
      <instancedMesh ref={boughs} args={[bough, undefined, branches.length]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={spruceBranch()} alphaTest={0.42} side={THREE.DoubleSide} roughness={0.82} />
      </instancedMesh>
      <instancedMesh ref={pads} args={[pad, snow, branches.length]} castShadow receiveShadow frustumCulled={false} />
      <FrostSparks branches={branches} />
      <Glow position={[0, 0.85, 0]} color="#9fc8ff" size={2} opacity={0.16} />
      <pointLight ref={light} position={[0.15, 1, 0.85]} color="#cfe2ff" distance={2} decay={1.5} />
    </group>
  )
}
