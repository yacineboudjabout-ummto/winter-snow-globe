import { Environment, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import * as THREE from 'three'
import type { Note } from '../data/notes'
import { byMode, globe, stepGlobe, uniforms } from '../lib/globe'
import { onlyThroughGlass } from '../lib/effects'
import { sunDirection } from '../lib/materials'
import Cabin from './Cabin'
import { BASE_BOTTOM, BASE_RADIUS, Glass, WoodenBase } from './GlobeShell'
import { AuroraBorealis, DistantAurora } from './effects/AuroraBorealis'
import ChimneySmoke from './effects/ChimneySmoke'
import DiamondDust from './effects/DiamondDust'
import GlowingSnowflakes from './effects/GlowingSnowflakes'
import { HorizonPillars, LightPillars } from './effects/LightPillars'
import SunHalo from './effects/SunHalo'
import WinterMist from './effects/WinterMist'
import Grade from './Grade'
import Hotspots from './Hotspots'
import { Streetlamp, Terrain } from './Landscape'
import PineTree from './PineTree'
import Sky from './Sky'
import Waterfall from './Waterfall'

const TARGET = new THREE.Vector3(0, -0.22, 0)
const FOV = 32

/** Rocks the whole globe on its base with damped springs. */
function Wobble({ children }: { children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const spring = useRef({ kicks: 0, x: 0, vx: 0, z: 0, vz: 0, twist: 0, vt: 0 }).current

  useFrame(({ gl, camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    stepGlobe(dt, Math.min(delta, 0.5))
    uniforms.uScale.value = gl.domElement.height * 0.5 * camera.projectionMatrix.elements[5]

    if (spring.kicks !== globe.shakes) {
      spring.kicks = globe.shakes
      const side = globe.shakes % 2 ? 1 : -1
      spring.vz += side * 1.75
      spring.vx += 0.85
      spring.vt += side * 1.3
    }
    // Small fixed sub-steps stay stable on slow frames.
    const steps = Math.ceil(dt / 0.01)
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      spring.vx += (-95 * spring.x - 3.6 * spring.vx) * h
      spring.vz += (-82 * spring.z - 3.2 * spring.vz) * h
      spring.vt += (-60 * spring.twist - 4.2 * spring.vt) * h
      spring.x += spring.vx * h
      spring.z += spring.vz * h
      spring.twist += spring.vt * h
    }
    const g = group.current!
    g.rotation.set(spring.x, spring.twist, spring.z)
    // Lift so it tips onto the rim of its base instead of sinking into the floor.
    const tilt = Math.hypot(spring.x, spring.z)
    g.position.y = BASE_BOTTOM + Math.sin(tilt) * BASE_RADIUS

    // The scene is static at rest, so shadows only need redrawing while it moves.
    if (tilt > 0.0005) gl.shadowMap.needsUpdate = true
  })

  return (
    <group ref={group} position={[0, BASE_BOTTOM, 0]}>
      <group position={[0, -BASE_BOTTOM, 0]}>{children}</group>
    </group>
  )
}

/** Everything under the glass. */
function Interior({ children }: { children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useLayoutEffect(() => onlyThroughGlass(group.current!), [])
  return <group ref={group}>{children}</group>
}

function Controls({ paused, onInteract }: { paused: boolean; onInteract: () => void }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const camera = useThree((s) => s.camera)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const fitted = useRef(0)
  const [idle, setIdle] = useState(true)
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const timer = useRef<number>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Frame the globe for this screen shape. Small changes (a collapsing address
  // bar) are ignored so they never undo her zoom.
  useEffect(() => {
    if (Math.abs(aspect / (fitted.current || 1e-6) - 1) < 0.2) return
    fitted.current = aspect
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const distance = Math.max(2.18 / (tan * aspect), 3.5 / tan)
    camera.position.sub(TARGET).setLength(distance).add(TARGET)
    if (controls.current) {
      controls.current.maxDistance = distance * 1.25
      controls.current.update()
    }
  }, [aspect, camera])

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={TARGET}
      enablePan={false}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={0.7}
      zoomSpeed={0.8}
      minDistance={2.7}
      minPolarAngle={0.45}
      maxPolarAngle={Math.PI / 2 - 0.02}
      autoRotate={idle && !paused && !still}
      autoRotateSpeed={0.22}
      onStart={() => {
        clearTimeout(timer.current)
        setIdle(false)
        onInteract()
      }}
      onEnd={() => {
        timer.current = window.setTimeout(() => setIdle(true), 3500)
      }}
    />
  )
}

/**
 * What the glass, brass and lacquer reflect: a soft-edged studio under a cold
 * sky. Painted on a sphere, so there are no hard light cards to give it away.
 */
function Reflections() {
  const studio = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vD;
          void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vD;
          float blob(vec3 d, vec3 at, float tight) { return exp((dot(d, normalize(at)) - 1.0) * tight); }
          void main() {
            vec3 d = normalize(vD);
            vec3 c = mix(vec3(0.07, 0.08, 0.11), vec3(0.16, 0.24, 0.40), smoothstep(-0.2, 0.9, d.y));
            c += vec3(0.30, 0.26, 0.24) * exp(-d.y * d.y * 26.0);
            c += vec3(1.0, 0.80, 0.56) * blob(d, vec3(-4.0, 2.2, 4.0), 22.0) * 6.0;
            c += vec3(0.62, 0.80, 1.0) * blob(d, vec3(5.0, 2.0, 1.4), 13.0) * 2.6;
            c += vec3(0.50, 0.68, 1.0) * blob(d, vec3(0.5, 5.0, -2.0), 6.0) * 1.2;
            c += vec3(1.0, 0.76, 0.50) * blob(d, vec3(0.6, 0.1, 7.0), 9.0) * 0.8;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  )
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.55}>
      <mesh material={studio}>
        <sphereGeometry args={[50, 48, 32]} />
      </mesh>
    </Environment>
  )
}

const MOON_AT = new THREE.Vector3(4.5, 6.2, 3)
// Low, behind and to the right, matching the halo: long shadows reach forward.
const SUN_AT = new THREE.Vector3(5.6, 3.7, -2.9)

const MOOD = {
  moon: new THREE.Color('#a3c0ff'),
  sun: new THREE.Color('#fff0d8'),
  nightSky: new THREE.Color('#a8c4ff'),
  daySky: new THREE.Color('#d3e6ff'),
  nightGround: new THREE.Color('#1c2036'),
  dayGround: new THREE.Color('#a9bdd6'),
  lamplight: new THREE.Color('#ffc27a'),
  daylight: new THREE.Color('#ffeedb'),
}

function Lights() {
  const key = useRef<THREE.SpotLight>(null)
  const fill = useRef<THREE.HemisphereLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const lit = useRef(-1)
  const { gl } = useThree()

  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])

  useFrame(({ scene, gl }) => {
    const d = globe.day
    if (d !== lit.current) {
      lit.current = d
      gl.shadowMap.needsUpdate = true
      sun.current!.position.lerpVectors(MOON_AT, SUN_AT, d)
      sunDirection.value.copy(sun.current!.position).normalize()
    }
    sun.current!.color.lerpColors(MOOD.moon, MOOD.sun, d)
    sun.current!.intensity = byMode(1.15, 3.3)
    fill.current!.color.lerpColors(MOOD.nightSky, MOOD.daySky, d)
    fill.current!.groundColor.lerpColors(MOOD.nightGround, MOOD.dayGround, d)
    fill.current!.intensity = byMode(0.34, 0.72)
    key.current!.color.lerpColors(MOOD.lamplight, MOOD.daylight, d)
    key.current!.intensity = byMode(15, 11)
    scene.environmentIntensity = byMode(0.5, 0.62)
  })

  return (
    <>
      <hemisphereLight ref={fill} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={3.5}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
        shadow-camera-left={-2.4}
        shadow-camera-right={2.4}
        shadow-camera-top={2.4}
        shadow-camera-bottom={-2.8}
        shadow-camera-near={2}
        shadow-camera-far={14}
      />
      <spotLight ref={key} position={[-3.2, 1.2, 6]} angle={0.5} penumbra={1} decay={1.6} />
    </>
  )
}

/** Add ?quality=0, 1 or 2 to the address to pin a quality level for testing. */
const FORCED = (() => {
  const q = new URLSearchParams(location.search).get('quality')
  return q === null ? null : Math.min(2, Math.max(0, Number(q) || 0))
})()

interface Props {
  paused: boolean
  onInteract: () => void
  onOpenNote: (note: Note) => void
  onReady: () => void
}

function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 3) onReady()
  })
  return null
}

export default function SnowGlobe({ paused, onInteract, onOpenNote, onReady }: Props) {
  // 0 = full quality, 1 = lower resolution, 2 = also without refraction.
  const [tier, setTier] = useState(FORCED ?? 0)
  const [monitoring, setMonitoring] = useState(false)
  useEffect(() => {
    if (FORCED !== null) return
    // Skip the start-up stutter while shaders compile.
    const t = setTimeout(() => setMonitoring(true), 5000)
    return () => clearTimeout(t)
  }, [])

  return (
    <Canvas
      data-quality={tier}
      dpr={tier === 0 ? [1, 2] : tier === 1 ? [1, 1.5] : [1, 1.25]}
      shadows="percentage"
      camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 2.6, 13] }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
    >
      {monitoring && tier < 2 && (
        <PerformanceMonitor
          key={tier}
          bounds={() => [27, 200]}
          onDecline={() => setTier((t) => Math.min(2, t + 1))}
        />
      )}
      <Ready onReady={onReady} />
      <Controls paused={paused} onInteract={onInteract} />
      <Reflections />
      <Lights />
      <Sky />
      <SunHalo />
      <DistantAurora />
      <HorizonPillars />

      <Wobble>
        <WoodenBase />
        <Interior>
        <Terrain />
        <Cabin />
        <PineTree />
        <Streetlamp />
        <Waterfall />

        <AuroraBorealis />
        <LightPillars />
        <WinterMist />
        <ChimneySmoke />
        <GlowingSnowflakes />
        <DiamondDust />
        </Interior>

        <Hotspots onOpen={onOpenNote} />
        <Glass light={tier === 2} />
      </Wobble>

      <Grade />
    </Canvas>
  )
}
