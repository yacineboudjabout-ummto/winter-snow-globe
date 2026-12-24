import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { BlendFunction, Effect, type BloomEffect } from 'postprocessing'
import { useMemo, useRef } from 'react'
import type { Uniform } from 'three'
import { byMode, uniforms } from '../lib/globe'

/**
 * Final colour. Night uses a filmic curve for deep, rich contrast; day keeps
 * colours as authored (pale sky, white snow) and only softens the highlights.
 */
const GRADE = /* glsl */ `
  uniform float uDay;
  vec3 filmic(vec3 c) {
    const mat3 inMat = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 outMat = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    c = inMat * (c / 0.6);
    c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
    return clamp(outMat * c, 0.0, 1.0);
  }
  vec3 daylight(vec3 c) {
    vec3 over = max(c - 0.82, 0.0);
    return min(c, vec3(0.82)) + 0.18 * (1.0 - exp(-over / 0.18));
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = max(inputColor.rgb, 0.0);
    outputColor = vec4(mix(filmic(c), daylight(c), uDay), 1.0);
  }
`

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', GRADE, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map([['uDay', uniforms.uDay as Uniform]]),
    })
  }
}

export default function Grade() {
  const bloom = useRef<BloomEffect>(null)
  const grade = useMemo(() => new GradeEffect(), [])
  useFrame(() => {
    if (!bloom.current) return
    bloom.current.intensity = byMode(1, 0.4)
    bloom.current.luminanceMaterial.threshold = byMode(0.92, 1.35)
  })
  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.15} radius={0.74} />
      <primitive object={grade} />
    </EffectComposer>
  )
}
