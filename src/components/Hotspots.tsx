import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { notes, type Note } from '../data/notes'
import { byMode } from '../lib/globe'
import Glow from './Glow'

const POSITIONS: Record<Note['id'], [number, number, number]> = {
  cabin: [-1.2, -0.28, 0.78],
  tree: [0.42, 0.22, -0.02],
  sky: [-0.12, 1.16, 0.35],
}

function Orb({ note, index, onOpen }: { note: Note; index: number; onOpen: (n: Note) => void }) {
  const group = useRef<THREE.Group>(null)
  const halo = useRef<THREE.Group>(null)
  const core = useRef<THREE.MeshBasicMaterial>(null)
  const [x, y, z] = POSITIONS[note.id]

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + index * 2.1
    group.current!.position.set(x + Math.sin(t * 0.6) * 0.03, y + Math.sin(t * 1.1) * 0.05, z)
    core.current!.color.setRGB(byMode(2.6, 1.7), byMode(1.75, 0.85), byMode(0.7, 0.14))
    halo.current!.scale.setScalar(1 + 0.22 * Math.sin(t * 2))
  })

  const open = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 10) return // that was a drag, not a tap
    e.stopPropagation()
    onOpen(note)
  }

  return (
    <group ref={group}>
      <mesh>
        <sphereGeometry args={[0.042, 18, 14]} />
        <meshBasicMaterial ref={core} toneMapped={false} transparent />
      </mesh>
      <group ref={halo}>
        <Glow color="#ffc04d" size={0.5} opacity={0.75} overGlass />
        <Glow color="#ff9d1e" size={0.42} opacity={0} dayOpacity={0.95} blending={THREE.NormalBlending} overGlass />
      </group>
      {/* Generous invisible target for fingers */}
      <mesh
        onClick={open}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[0.24, 10, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  )
}

export default function Hotspots({ onOpen }: { onOpen: (n: Note) => void }) {
  return notes.map((note, i) => <Orb key={note.id} note={note} index={i} onOpen={onOpen} />)
}
