import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { byMode } from '../lib/globe'
import { glowTexture } from '../lib/textures'

type Props = ThreeElements['sprite'] & {
  color: THREE.ColorRepresentation
  size: number
  /** Strength at night. */
  opacity?: number
  /** Strength by day. */
  dayOpacity?: number
  blending?: THREE.Blending
  /** Draw on top of the glass instead of through it. */
  overGlass?: boolean
}

/** Soft camera-facing halo. */
export default function Glow({
  color,
  size,
  opacity = 0.5,
  dayOpacity = 0,
  blending = THREE.AdditiveBlending,
  overGlass = false,
  ...props
}: Props) {
  const material = useRef<THREE.SpriteMaterial>(null)
  useFrame(() => {
    material.current!.opacity = byMode(opacity, dayOpacity)
  })
  return (
    <sprite scale={size} renderOrder={15} raycast={() => {}} {...props}>
      <spriteMaterial
        ref={material}
        map={glowTexture()}
        color={color}
        transparent={overGlass}
        depthWrite={false}
        blending={blending}
      />
    </sprite>
  )
}
