import * as THREE from 'three'
import { seeded } from './globe'

/**
 * Every surface is generated on a canvas at startup: nothing is downloaded.
 * `bake` runs one function per pixel and derives matching colour, normal and
 * roughness maps from it, so relief, gloss and colour always line up.
 */

export interface Surface {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function texture(c: HTMLCanvasElement, srgb = false) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Remember the result, so shared surfaces are only generated once. */
function once<T>(make: () => T) {
  let value: T | undefined
  return () => (value ??= make())
}

// ---------------------------------------------------------------- noise

const rndTable = (() => {
  const rnd = seeded(1234)
  return Float32Array.from({ length: 256 }, rnd)
})()
const perm = (() => {
  const rnd = seeded(4321)
  const p = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  return p
})()
const hash = (x: number, y: number) => rndTable[perm[(perm[x & 255] + y) & 255]]
const wrap = (n: number, m: number) => ((n % m) + m) % m

/** Value noise on a grid of fx by fy cells; tiles when u and v run 0..1. */
function noise(u: number, v: number, fx: number, fy: number) {
  const x = u * fx
  const y = v * fy
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  let tx = x - ix
  let ty = y - iy
  tx = tx * tx * (3 - 2 * tx)
  ty = ty * ty * (3 - 2 * ty)
  const x0 = wrap(ix, fx)
  const x1 = wrap(ix + 1, fx)
  const y0 = wrap(iy, fy)
  const y1 = wrap(iy + 1, fy)
  const a = hash(x0, y0)
  const b = hash(x1, y0)
  const c = hash(x0, y1)
  const d = hash(x1, y1)
  return a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty
}

function fbm(u: number, v: number, fx: number, fy: number, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let total = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(u, v, fx, fy)
    total += amp
    amp *= 0.5
    fx *= 2
    fy *= 2
  }
  return sum / total
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const step = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// ---------------------------------------------------------------- baking

/** Writes height, roughness, red, green, blue (colours 0..255) for one pixel. */
type Pixel = (u: number, v: number, out: Float32Array) => void

function normalsFrom(height: Float32Array, w: number, h: number, strength: number) {
  const [c, g] = canvas(w, h)
  const img = g.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const up = wrap(y - 1, h) * w
    const down = wrap(y + 1, h) * w
    for (let x = 0; x < w; x++) {
      const dx = (height[y * w + wrap(x + 1, w)] - height[y * w + wrap(x - 1, w)]) * strength
      const dy = (height[down + x] - height[up + x]) * strength
      const k = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      const i = (y * w + x) * 4
      img.data[i] = (-dx * k * 0.5 + 0.5) * 255
      img.data[i + 1] = (dy * k * 0.5 + 0.5) * 255
      img.data[i + 2] = (k * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

function bake(w: number, h: number, strength: number, pixel: Pixel): Surface {
  const height = new Float32Array(w * h)
  const [mc, mg] = canvas(w, h)
  const [rc, rg] = canvas(w, h)
  const map = mg.createImageData(w, h)
  const rough = rg.createImageData(w, h)
  const out = new Float32Array(5)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      pixel(x / w, 1 - (y + 1) / h, out)
      const i = (y * w + x) * 4
      height[y * w + x] = out[0]
      rough.data[i] = rough.data[i + 1] = rough.data[i + 2] = out[1] * 255
      rough.data[i + 3] = 255
      map.data[i] = out[2]
      map.data[i + 1] = out[3]
      map.data[i + 2] = out[4]
      map.data[i + 3] = 255
    }
  }
  mg.putImageData(map, 0, 0)
  rg.putImageData(rough, 0, 0)
  return {
    map: texture(mc, true),
    normalMap: texture(normalsFrom(height, w, h, strength)),
    roughnessMap: texture(rc),
  }
}

/** The same surface at another scale. The image data is shared, not copied. */
export function tiled(s: Surface, x: number, y: number): Surface {
  const scale = (t: THREE.CanvasTexture) => {
    const c = t.clone()
    c.repeat.set(x, y)
    return c
  }
  return { map: scale(s.map), normalMap: scale(s.normalMap), roughnessMap: scale(s.roughnessMap) }
}

// ---------------------------------------------------------------- surfaces

/** Lacquered walnut. Grain runs around the turned base; roughness 0.25-0.45. */
export const walnut = once(() =>
  bake(1024, 512, 1.6, (u, v, o) => {
    const warp = fbm(u, v, 3, 3, 2) * 0.13 + noise(u, v, 2, 2) * 0.08
    const ring = 0.5 + 0.5 * Math.sin((v + warp) * 62)
    const grain = fbm(u, v + warp * 0.4, 9, 62, 3)
    const pore = step(0.72, 0.9, noise(u, v + warp * 0.12, 62, 250))
    const tone = clamp01(0.16 + ring * 0.36 + (grain - 0.5) * 0.85 + (fbm(u, v, 3, 2, 2) - 0.5) * 0.5)
    const dark = 1 - pore * 0.1
    o[0] = grain * 0.5 + ring * 0.2 - pore * 0.1
    o[1] = 0.25 + 0.2 * clamp01(0.25 + grain * 0.5 + pore * 0.5)
    o[2] = (34 + tone * 92) * dark
    o[3] = (17 + tone * 53) * dark
    o[4] = (9 + tone * 29) * dark
  }),
)

/** Weathered timber with bark remnants, checks and silvered ridges. Grain runs along v. */
export const timber = once(() =>
  bake(512, 512, 3.4, (u, v, o) => {
    const warp = (fbm(u, v, 4, 3, 3) - 0.5) * 0.09
    const grain = fbm(u + warp, v, 34, 4, 4)
    const fine = noise(u + warp, v, 120, 8)
    const check = step(0.71, 0.8, fbm(u + warp, v, 14, 2, 2))
    const bark = step(0.56, 0.72, fbm(u, v, 5, 4, 4))
    const silver = step(0.55, 0.85, grain) * 0.4
    const tone = clamp01(0.2 + grain * 0.72 + (fine - 0.5) * 0.3)
    const dark = (1 - check * 0.75) * (1 - bark * 0.38)
    o[0] = grain * 0.7 + fine * 0.16 - check * 1.1 + bark * (0.3 + 0.5 * fbm(u, v, 22, 18, 2))
    o[1] = clamp01(0.68 + bark * 0.2 + (1 - grain) * 0.16)
    o[2] = (62 + tone * 108 + silver * 34) * dark
    o[3] = (33 + tone * 69 + silver * 46) * dark
    o[4] = (17 + tone * 42 + silver * 56) * dark
  }),
)

/** Field stones set in recessed mortar. */
export const masonry = once(() => {
  const rows = 6
  const across = 4
  return bake(512, 512, 3.6, (u, v, o) => {
    const wob = (fbm(u, v, 12, 12, 3) - 0.5) * 0.2
    const y = v * rows + wob
    const row = Math.floor(y)
    const fy = y - row
    const x = u * across + hash(wrap(row, rows), 9) + wob
    const col = Math.floor(x)
    const fx = x - col
    const id = hash(wrap(col, across) + 17, wrap(row, rows) + 5)
    const id2 = hash(wrap(col, across) + 61, wrap(row, rows) + 33)
    const d = Math.min(Math.min(fx, 1 - fx) * 1.5, Math.min(fy, 1 - fy))
    const stone = step(0.05, 0.19, d)
    const rough = fbm(u, v, 16, 16, 4)
    const speck = noise(u, v, 130, 130)
    const tone = 62 + id * 62 + (rough - 0.5) * 92 + (speck - 0.5) * 24
    const mortar = 112 + (rough - 0.5) * 60
    o[0] = stone * (0.85 + id2 * 0.35) + rough * 0.5 + speck * 0.05
    o[1] = 0.78 + 0.2 * rough
    o[2] = stone * (tone * (1 + id2 * 0.14)) + (1 - stone) * mortar * 0.62
    o[3] = stone * tone + (1 - stone) * mortar * 0.6
    o[4] = stone * (tone * (1.06 - id2 * 0.2)) + (1 - stone) * mortar * 0.6
  })
})

/** Layered, frost-split cliff rock. */
export const cliffRock = once(() =>
  bake(512, 512, 4.2, (u, v, o) => {
    const warp = (fbm(u, v, 3, 3, 4) - 0.5) * 0.24
    const strata = fbm(u, v + warp, 3, 17, 4)
    const ridge = 1 - Math.abs(2 * fbm(u + warp, v, 7, 5, 4) - 1)
    const crack = step(0.9, 0.985, ridge)
    const speck = noise(u, v, 150, 150)
    const rime = step(0.58, 0.8, fbm(u, v, 9, 22, 4))
    const tone = 74 + strata * 104 + (speck - 0.5) * 22
    const dark = 1 - crack * 0.7
    o[0] = strata * 0.9 + fbm(u, v, 18, 26, 3) * 0.35 - crack * 0.5
    o[1] = clamp01(0.86 - rime * 0.3)
    o[2] = tone * dark * 0.95 + rime * 62
    o[3] = tone * dark * 0.99 + rime * 70
    o[4] = tone * dark * 1.08 + rime * 82
  }),
)

/** Wind-packed crystalline snow. */
export const snowGrain = once(() =>
  bake(512, 512, 1.5, (u, v, o) => {
    const drift = fbm(u, v + noise(u, v, 4, 4) * 0.05, 7, 18, 3)
    const clump = fbm(u, v, 34, 34, 3)
    const grain = noise(u, v, 240, 240)
    const white = 226 + drift * 17 + clump * 14 - (grain > 0.9 ? 12 : 0)
    o[0] = drift * 1.2 + clump * 0.75 + grain * 0.5
    o[1] = 0.62 + clump * 0.2 + grain * 0.18
    o[2] = Math.min(255, white - 6)
    o[3] = Math.min(255, white)
    o[4] = Math.min(255, white + 7)
  }),
)

/** Glacial ice: vertical flutes, milky veins and trapped bubbles. */
export const glacierIce = once(() =>
  bake(512, 512, 2.6, (u, v, o) => {
    const warp = (fbm(u, v, 5, 4, 3) - 0.5) * 0.12
    const flute = fbm(u + warp, v, 20, 3, 4)
    const milk = step(0.5, 0.78, fbm(u + warp, v, 9, 5, 4))
    const vein = step(0.93, 0.99, 1 - Math.abs(2 * fbm(u, v + warp, 6, 8, 4) - 1))
    const bubble = step(0.82, 0.95, noise(u, v, 90, 60))
    const white = clamp01(0.3 + milk * 0.6 + vein * 0.5 + bubble * 0.25 + (flute - 0.5) * 0.9)
    o[0] = flute * 1.3 + milk * 0.25 + noise(u, v, 60, 26) * 0.2
    o[1] = clamp01(0.2 + milk * 0.45 + vein * 0.25)
    o[2] = 122 + white * 124
    o[3] = 184 + white * 66
    o[4] = 212 + white * 42
  }),
)

/** Brushed, slightly tarnished brass for the collar and inlay. */
export const brass = once(() =>
  bake(512, 128, 0.7, (u, v, o) => {
    const scratch = noise(u, v, 5, 120) * 0.6 + noise(u, v, 22, 126) * 0.4
    const tarnish = fbm(u, v, 12, 4, 3)
    const k = 0.86 + scratch * 0.16 - step(0.55, 0.85, tarnish) * 0.24
    o[0] = scratch
    o[1] = clamp01(0.2 + scratch * 0.2 + tarnish * 0.16)
    o[2] = 226 * k
    o[3] = 170 * k
    o[4] = 86 * k
  }),
)

/** Frosted pane with firelight behind it. Multiplied by the flicker colour. */
export const frostedPane = once(() => {
  const [c, g] = canvas(256, 256)
  const img = g.createImageData(256, 256)
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = x / 256
      const v = 1 - y / 256
      const fire = Math.exp(-((u - 0.55) ** 2 * 5 + (v - 0.3) ** 2 * 6))
      const edge = Math.min(u, 1 - u, v * 0.75, (1 - v) * 1.3)
      const feather = 1 - Math.abs(2 * fbm(u, v, 9, 9, 4) - 1)
      const frost = 1 - step(0.0, 0.2, edge - feather * 0.13 + 0.05)
      // Curtains frame the glow.
      const drape = step(0.3, 0.48, Math.abs(u - 0.5)) * (0.75 + 0.25 * Math.sin(u * 90))
      const light = (0.45 + fire * 0.75) * (1 - drape * 0.45) * (0.9 + noise(u, v, 30, 30) * 0.14)
      const i = (y * 256 + x) * 4
      img.data[i] = Math.min(255, (light * (1 - frost * 0.25) + frost * 0.1) * 225)
      img.data[i + 1] = Math.min(255, (light * (0.93 - frost * 0.1) + frost * 0.18) * 225)
      img.data[i + 2] = Math.min(255, (light * 0.82 + frost * 0.42) * 225)
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return texture(c, true)
})

/** One snow-laden spruce branch, drawn needle by needle, on transparency. */
export const spruceBranch = once(() => {
  const W = 256
  const H = 512
  const [c, g] = canvas(W, H)
  const rnd = seeded(19)
  g.lineCap = 'round'

  const needles = (x: number, y: number, angle: number, length: number, size: number) => {
    const n = Math.round(length / 1.7)
    for (let i = 0; i < n; i++) {
      const t = i / n
      const px = x + Math.cos(angle) * length * t
      const py = y + Math.sin(angle) * length * t
      for (const side of [-1, 1]) {
        const a = angle + side * (0.5 + rnd() * 0.55)
        const l = size * (0.7 + rnd() * 0.5) * (1 - t * 0.35)
        const lit = rnd()
        g.strokeStyle = `rgb(${18 + lit * 34},${44 + lit * 48},${38 + lit * 34})`
        g.lineWidth = 1.5 + rnd()
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l)
        g.stroke()
      }
    }
  }
  const twigs: [number, number, number, number][] = []
  for (let i = 0; i < 15; i++) {
    const t = i / 15
    const y = H - 24 - t * (H - 90)
    const length = (112 - t * 78) * (0.85 + rnd() * 0.25)
    for (const side of [-1, 1]) twigs.push([W / 2, y, -Math.PI / 2 + side * (0.95 - t * 0.25), length])
  }
  for (const [x, y, a, l] of twigs) needles(x, y, a, l, 17)
  needles(W / 2, H - 6, -Math.PI / 2, H - 46, 19)
  g.strokeStyle = '#3a281b'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(W / 2, H)
  g.lineTo(W / 2, 60)
  g.stroke()

  // Snow settles along the twigs in overlapping, blue-shaded clumps.
  const clump = (x: number, y: number, r: number) => {
    const grad = g.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.65, '#eef4fc')
    grad.addColorStop(1, '#c3d5ec')
    g.fillStyle = grad
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }
  for (const [x, y, a, l] of twigs) {
    for (let t = 0.12; t < 0.82; t += 0.085) {
      if (rnd() < 0.42) continue
      clump(x + Math.cos(a) * l * t + (rnd() - 0.5) * 6, y + Math.sin(a) * l * t + (rnd() - 0.5) * 6, (9.5 - t * 5) * (0.75 + rnd() * 0.5))
    }
  }
  for (let y = H - 20; y > 70; y -= 9) clump(W / 2 + (rnd() - 0.5) * 9, y, 6 + rnd() * 4)

  const t = texture(c, true)
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  return t
})

/** Soft round falloff used for every light halo. */
export const glowTexture = once(() => {
  const [c, g] = canvas(128, 128)
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.14, 'rgba(255,255,255,0.4)')
  grad.addColorStop(0.42, 'rgba(255,255,255,0.07)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
})

// ---------------------------------------------------------------- plaque

function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const n = 2 * r + 1
  for (let y = 0; y < h; y++) {
    let sum = 0
    for (let x = -r; x <= r; x++) sum += src[y * w + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / n
      sum += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

/** Antique brass plaque with the name cut into it: sloped walls, dark patina in the grooves. */
export function plaqueSurface(name: string, aspect: number): Surface {
  const w = 1024
  const h = Math.round(w / aspect)
  const mask = document.createElement('canvas')
  mask.width = w
  mask.height = h
  const mg = mask.getContext('2d', { willReadFrequently: true })!
  const [color, cg] = canvas(w, h)
  const [rough, rg] = canvas(w, h)
  const [normal, ng] = canvas(w, h)
  const surface = { map: texture(color, true), normalMap: texture(normal), roughnessMap: texture(rough) }

  const draw = () => {
    mg.fillStyle = '#000'
    mg.fillRect(0, 0, w, h)
    mg.fillStyle = mg.strokeStyle = '#fff'
    let size = h * 0.78
    const font = () => `600 ${size}px "Cormorant Garamond", Didot, Georgia, serif`
    mg.font = font()
    const width = mg.measureText(name).width
    if (width > w * 0.68) size *= (w * 0.68) / width
    mg.font = font()
    mg.textAlign = 'center'
    const m = mg.measureText(name)
    mg.fillText(name, w / 2, h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
    mg.lineWidth = 5
    mg.beginPath()
    mg.roundRect(30, 30, w - 60, h - 60, 34)
    mg.stroke()
    for (const x of [w * 0.085, w * 0.915]) {
      mg.beginPath()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const r = i % 2 ? 7 : 21
        mg.lineTo(x + Math.cos(a) * r, h / 2 + Math.sin(a) * r)
      }
      mg.fill()
    }

    const cut = new Float32Array(w * h)
    const raw = mg.getImageData(0, 0, w, h).data
    for (let i = 0; i < cut.length; i++) cut[i] = raw[i * 4] / 255
    const slope = boxBlur(boxBlur(cut, w, h, 2), w, h, 2)
    const shade = boxBlur(cut, w, h, 9)

    const ci = cg.createImageData(w, h)
    const ri = rg.createImageData(w, h)
    const height = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x
        const u = x / w
        const v = y / h
        const scratch = noise(u, v, 7, 250) * 0.6 + noise(u, v, 30, 254) * 0.4
        const nick = step(0.955, 0.99, 1 - Math.abs(2 * noise(u + v * 0.3, v, 15, 9) - 1)) * 0.12
        const tarnish = step(0.45, 0.85, fbm(u, v, 5, 3, 4))
        // Grime gathers around the letters and towards the rim.
        const rim = 1 - step(0, 0.1, Math.min(u * 3, (1 - u) * 3, v, 1 - v))
        const grime = clamp01(shade[p] * 0.55 + tarnish * 0.25 + rim * 0.35)
        const k = (0.8 + scratch * 0.26 + nick) * (1 - grime * 0.45) * (1 - slope[p] * 0.9)
        height[p] = scratch * 0.05 - nick * 0.3 - slope[p]
        const i = p * 4
        ci.data[i] = Math.min(255, 240 * k)
        ci.data[i + 1] = Math.min(255, 184 * k)
        ci.data[i + 2] = Math.min(255, 98 * k)
        const r = clamp01(0.2 + scratch * 0.24 + grime * 0.3 + slope[p] * 0.35)
        ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = r * 255
        ci.data[i + 3] = ri.data[i + 3] = 255
      }
    }
    cg.putImageData(ci, 0, 0)
    rg.putImageData(ri, 0, 0)
    ng.drawImage(normalsFrom(height, w, h, 4.5), 0, 0)
    for (const t of [surface.map, surface.normalMap, surface.roughnessMap]) t.needsUpdate = true
  }

  draw()
  // Cut it again once the bundled serif is ready.
  document.fonts?.load('600 64px "Cormorant Garamond"', name).then(draw, () => {})
  return surface
}
