/**
 * Shared animation state, read inside the render loop.
 * Kept outside React on purpose: it changes every frame and must not re-render.
 */
export const globe = {
  /** 0 = calm snowfall, 1 = full blizzard. */
  energy: 0,
  /** Seconds since the last shake. */
  shakeAge: Infinity,
  /** Incremented per shake so the wobble spring knows to kick. */
  shakes: 0,
  /** 0 = night, 1 = day (eased towards dayTarget). */
  day: 0,
  dayTarget: 0,
  /** Linear progress of the change, 0..1; `day` is its eased value. */
  dayProgress: 0,
}

/**
 * Uniforms shared by reference between every custom shader, so the whole scene
 * changes light, swirls and settles together.
 */
export const uniforms = {
  uTime: { value: 0 },
  uDay: { value: 0 },
  uEnergy: { value: 0 },
  /** Accumulated fall and swirl: changing speed never makes a particle jump. */
  uFall: { value: 0 },
  uSwirl: { value: 0 },
  /** World size to pixels for point sprites. */
  uScale: { value: 1 },
}

export function shakeGlobe() {
  globe.shakeAge = 0
  globe.shakes++
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** How long night takes to become day. */
const MODE_SECONDS = 1.5

/**
 * Advance shared state. Call exactly once per frame. `dt` is capped so motion
 * stays smooth; `elapsed` is real time, so day and night take the same 1.5 s
 * on every device.
 */
export function stepGlobe(dt: number, elapsed = dt) {
  globe.shakeAge += dt
  // Erupt quickly, hold briefly, settle by ~6 seconds.
  const target = 1 - smoothstep(1.3, 5.6, globe.shakeAge)
  globe.energy += (target - globe.energy) * (1 - Math.exp(-dt * 6))
  const step = elapsed / MODE_SECONDS
  globe.dayProgress += Math.max(-step, Math.min(step, globe.dayTarget - globe.dayProgress))
  globe.day = smoothstep(0, 1, globe.dayProgress)

  const e = globe.energy
  uniforms.uTime.value += dt
  uniforms.uDay.value = globe.day
  uniforms.uEnergy.value = e
  // In a blizzard the flakes are thrown upwards before they drift down again.
  uniforms.uFall.value += dt * (0.055 * (1 - e) - 0.5 * e)
  uniforms.uSwirl.value += dt * (0.07 + 5.2 * e * e)
}

/** Blend a night value into a day value. */
export const byMode = (night: number, day: number) => night + (day - night) * globe.day

/** Interior radius that everything inside the glass must respect. */
export const GLASS_RADIUS = 2
export const INNER_RADIUS = 1.93

/** Winding footpath from the cabin door to the front of the globe. */
export const pathX = (z: number) => -0.56 + 0.34 * Math.sin((z - 0.15) * 1.7)

/** The frozen pond at the foot of the waterfall. */
export const POND = { x: 0.82, z: 0.56, rx: 0.5, rz: 0.42, y: -0.855 }

/** 1 inside the pond basin, easing to 0 across its bank. */
export function pondMask(x: number, z: number) {
  const a = Math.atan2(z - POND.z, x - POND.x)
  const wobble = 1 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5)
  const d = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) / wobble
  return 1 - smoothstep(0.86, 1.3, d)
}

/** Height of the snow at a point inside the globe. */
export function groundHeight(x: number, z: number) {
  const r = Math.hypot(x, z) / 1.72
  const falloff = Math.max(0, 1 - r * r)
  const bumps =
    Math.sin(x * 3.1 + 0.6) * Math.cos(z * 2.7) * 0.05 + Math.sin(x * 6.3 - z * 4.1) * 0.016 +
    Math.sin(x * 10.5 + z * 5.2) * Math.cos(z * 12.5 - x * 3.4) * 0.012 +
    Math.sin(z * 23 + Math.sin(x * 7) * 2) * 0.004
  const snow = -0.95 + falloff * (0.2 + bumps) - pathMask(x, z) * 0.035
  const basin = pondMask(x, z)
  // A low drift of wind-blown snow rings the pond.
  const bank = 0.055 * Math.sin(Math.PI * Math.min(1, basin * 2.2)) * (basin < 0.4545 ? 1 : 0)
  return snow + bank + (POND.y - 0.06 - snow) * basin
}

/** 1 on the footpath, 0 away from it. */
export function pathMask(x: number, z: number) {
  if (z < 0.1) return 0
  const d = (x - pathX(z)) / 0.13
  return Math.exp(-d * d) * (1 - smoothstep(1.2, 1.6, Math.hypot(x, z)))
}

/** Deterministic random generator, so the scene looks the same on every visit. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
