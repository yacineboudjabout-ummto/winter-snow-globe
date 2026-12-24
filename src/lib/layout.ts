import { groundHeight } from './globe'

/** Where everything stands inside the globe (x, z) and which way it turns. */
export const CABIN = { x: -0.76, z: -0.16, turn: 0.24, y: groundHeight(-0.76, -0.16) - 0.03 }
export const TREE = { x: 0.3, z: -0.74, y: groundHeight(0.3, -0.74) - 0.03 }
export const LAMP = { x: 0.1, z: 0.86, y: groundHeight(0.1, 0.86) - 0.02 }
export const CLIFF = { x: 1.0, z: -0.22, turn: -0.22, y: groundHeight(1.0, -0.22) - 0.03 }

export type Point = [number, number, number]

const place = (o: { x: number; y: number; z: number; turn?: number }, [x, y, z]: Point): Point => {
  const c = Math.cos(o.turn ?? 0)
  const s = Math.sin(o.turn ?? 0)
  return [o.x + x * c + z * s, o.y + y, o.z - x * s + z * c]
}

/** Cabin or cliff coordinates to globe coordinates. */
export const onCabin = (p: Point) => place(CABIN, p)
export const onCliff = (p: Point) => place(CLIFF, p)

export const CHIMNEY_TOP = onCabin([0.25, 1.13, -0.12])
export const LAMP_LIGHT: Point = [LAMP.x, LAMP.y + 0.67, LAMP.z]
export const WINDOWS = [onCabin([-0.3, 0.3, 0.43]), onCabin([0.3, 0.3, 0.43])]
