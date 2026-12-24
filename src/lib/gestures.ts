import { useEffect, useRef, type PointerEvent } from 'react'

/** Calls back on a quick double tap that isn't part of a drag or pinch. */
export function useDoubleTap(onDoubleTap: () => void) {
  const down = useRef({ x: 0, y: 0, t: 0 })
  const last = useRef({ x: 0, y: 0, t: 0 })
  return {
    onPointerDown: (e: PointerEvent) => {
      down.current = { x: e.clientX, y: e.clientY, t: e.isPrimary ? e.timeStamp : 0 }
    },
    onPointerUp: (e: PointerEvent) => {
      const d = down.current
      const near = (p: { x: number; y: number }, r: number) => Math.hypot(e.clientX - p.x, e.clientY - p.y) < r
      if (!e.isPrimary || !d.t || e.timeStamp - d.t > 250 || !near(d, 10)) {
        last.current.t = 0
        return
      }
      if (last.current.t && e.timeStamp - last.current.t < 320 && near(last.current, 30)) {
        last.current.t = 0
        onDoubleTap()
      } else {
        last.current = { x: e.clientX, y: e.clientY, t: e.timeStamp }
      }
    },
  }
}

/** Physically shaking the phone shakes the globe, where the browser allows it. */
export function useDeviceShake(onShake: () => void) {
  const callback = useRef(onShake)
  useEffect(() => {
    callback.current = onShake
  }, [onShake])

  useEffect(() => {
    let previous: [number, number, number] | null = null
    let jolts: number[] = []
    let quietUntil = 0
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity
      if (a?.x == null || a.y == null || a.z == null) return
      const now = performance.now()
      const p = previous
      previous = [a.x, a.y, a.z]
      if (!p || now < quietUntil) return
      if (Math.abs(a.x - p[0]) + Math.abs(a.y - p[1]) + Math.abs(a.z - p[2]) < 18) return
      // Several jolts in a row: a real shake, not a bump on the table.
      jolts = [...jolts.filter((t) => now - t < 700), now]
      if (jolts.length >= 3) {
        jolts = []
        quietUntil = now + 1500
        callback.current()
      }
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [])
}

let asked = false
/** iPhones only share motion after a one-time prompt, and only from a tap. */
export function askForMotionAccess() {
  if (asked) return
  asked = true
  const api = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> } | undefined
  api?.requestPermission?.().catch(() => {})
}
