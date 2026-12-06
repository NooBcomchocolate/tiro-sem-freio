export interface Vec3 {
  x: number
  y: number
  z: number
}
export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
export const horizontal = (v: Vec3) => Math.hypot(v.x, v.z)
export function unitXZ(x: number, z: number) {
  const length = Math.hypot(x, z)
  return length > 0 ? vec(x / length, 0, z / length) : vec()
}
export function capHorizontal(v: Vec3, limit: number) {
  const speed = horizontal(v)
  if (speed > limit) {
    v.x *= limit / speed
    v.z *= limit / speed
  }
}
export const radians = (degrees: number) => (degrees * Math.PI) / 180
